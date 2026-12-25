import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  AppointmentSlot,
  AttirePresetId,
  ChatMessage,
  ClinicalSessionSummary,
  DisclosureTierLevel,
  EmotionalState,
  PersistedPracticeSetup,
  PersistedSessionState,
  PracticeRoomLayout,
  PracticeSetupEvaluation,
  SessionNoteFormat,
  StoredSessionNote,
} from "@/types/clinic";

export const CLOUD_SYNC_EVENT = "luvia:cloud-synced";

const STORAGE_PREFIX = "luvia-clinic:session:v1:";
const CALENDAR_OVERRIDES_KEY = "luvia-clinic:calendar-overrides:v1";
const PRACTICE_PREFIX = "luvia-clinic:practice:v1:";
const NOTES_PREFIX = "luvia-clinic:note:v1:";
const NOTE_BUCKET = "session-notes";

function dispatchSynced() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CLOUD_SYNC_EVENT));
  }
}

async function getSignedInUserId(): Promise<{
  supabase: NonNullable<ReturnType<typeof createSupabaseBrowserClient>>;
  userId: string;
} | null> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return { supabase, userId: user.id };
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [meta, base64] = dataUrl.split(",");
    if (!meta || !base64) return null;
    const mimeMatch = meta.match(/data:(.*?);base64/);
    const mime = mimeMatch?.[1] ?? "image/jpeg";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export async function syncSessionToCloud(
  state: PersistedSessionState
): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    await ctx.supabase.from("sessions").upsert(
      {
        user_id: ctx.userId,
        appointment_id: state.appointmentId,
        client_id: state.clientId,
        session_number: state.sessionNumber,
        messages: state.messages,
        trust_score: state.trustScore,
        emotional_state: state.emotionalState,
        unlocked_tier: state.unlockedTier,
        elapsed_seconds: state.elapsedSeconds,
        status: state.status,
        summary: state.summary,
        provider_used: state.providerUsed,
        updated_at: state.updatedAt,
      },
      { onConflict: "user_id,appointment_id" }
    );
  } catch {
    // Keep local state resilient if offline.
  }
}

export async function deleteSessionFromCloud(
  appointmentId: string
): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    await ctx.supabase
      .from("sessions")
      .delete()
      .eq("user_id", ctx.userId)
      .eq("appointment_id", appointmentId);
  } catch {
    // Ignore network failures in background sync.
  }
}

export async function syncPracticeSetupToCloud(
  record: PersistedPracticeSetup
): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    await ctx.supabase.from("practice_setups").upsert(
      {
        user_id: ctx.userId,
        client_id: record.clientId,
        layout: record.layout,
        attire_preset: record.attirePreset,
        evaluation: record.evaluation,
        updated_at: record.updatedAt,
      },
      { onConflict: "user_id,client_id" }
    );
  } catch {
    // Ignore offline errors.
  }
}

export async function syncCalendarOverrideToCloud(
  appointmentId: string,
  override: {
    baseStatus?: AppointmentSlot["baseStatus"];
    noteCompleted?: boolean;
  }
): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    await ctx.supabase.from("appointment_overrides").upsert(
      {
        user_id: ctx.userId,
        appointment_id: appointmentId,
        base_status: override.baseStatus ?? null,
        note_completed:
          typeof override.noteCompleted === "boolean"
            ? override.noteCompleted
            : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,appointment_id" }
    );
  } catch {
    // Ignore offline errors.
  }
}

export async function clearCalendarOverridesInCloud(): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    await ctx.supabase
      .from("appointment_overrides")
      .delete()
      .eq("user_id", ctx.userId);
  } catch {
    // Ignore offline errors.
  }
}

export async function syncSessionNoteToCloud(
  note: StoredSessionNote
): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    const storagePath = `${ctx.userId}/${note.appointmentId}.jpg`;
    const blob = dataUrlToBlob(note.imageDataUrl);
    if (blob) {
      await ctx.supabase.storage
        .from(NOTE_BUCKET)
        .upload(storagePath, blob, {
          contentType: blob.type || "image/jpeg",
          upsert: true,
        });
    }

    await ctx.supabase.from("session_notes").upsert(
      {
        user_id: ctx.userId,
        appointment_id: note.appointmentId,
        client_id: note.clientId,
        session_number: note.sessionNumber,
        format: note.format,
        file_name: note.fileName,
        storage_path: storagePath,
        reflection_checklist: note.reflectionChecklist,
        student_reflection: note.studentReflection,
        uploaded_at: note.uploadedAt,
      },
      { onConflict: "user_id,appointment_id" }
    );
  } catch {
    // Keep local note intact if cloud upload fails.
  }
}

export async function deleteSessionNoteFromCloud(
  appointmentId: string
): Promise<void> {
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return;

    const storagePath = `${ctx.userId}/${appointmentId}.jpg`;
    await ctx.supabase.storage.from(NOTE_BUCKET).remove([storagePath]);
    await ctx.supabase
      .from("session_notes")
      .delete()
      .eq("user_id", ctx.userId)
      .eq("appointment_id", appointmentId);
  } catch {
    // Ignore offline errors.
  }
}

/**
 * Pull all records for the authenticated user from Supabase and cache them
 * into localStorage so existing screens stay fast and work cross-device.
 */
export async function hydrateCloudDataToLocal(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const ctx = await getSignedInUserId();
    if (!ctx) return false;

    const [sessionsRes, practiceRes, overridesRes, notesRes] = await Promise.all([
      ctx.supabase
        .from("sessions")
        .select("*")
        .eq("user_id", ctx.userId),
      ctx.supabase
        .from("practice_setups")
        .select("*")
        .eq("user_id", ctx.userId),
      ctx.supabase
        .from("appointment_overrides")
        .select("*")
        .eq("user_id", ctx.userId),
      ctx.supabase
        .from("session_notes")
        .select("*")
        .eq("user_id", ctx.userId),
    ]);

    if (sessionsRes.data) {
      for (const row of sessionsRes.data) {
        const record: PersistedSessionState = {
          appointmentId: String(row.appointment_id),
          clientId: String(row.client_id),
          sessionNumber: Number(row.session_number),
          messages: (row.messages ?? []) as ChatMessage[],
          trustScore: Number(row.trust_score),
          emotionalState: row.emotional_state as EmotionalState,
          unlockedTier: Number(row.unlocked_tier) as DisclosureTierLevel,
          elapsedSeconds: Number(row.elapsed_seconds ?? 0),
          status: row.status as "in_progress" | "completed",
          summary: (row.summary ?? null) as ClinicalSessionSummary | null,
          providerUsed:
            row.provider_used === "gemini" ? "gemini" : "simulated",
          updatedAt: String(row.updated_at),
        };
        window.localStorage.setItem(
          `${STORAGE_PREFIX}${record.appointmentId}`,
          JSON.stringify(record)
        );
      }
    }

    if (practiceRes.data) {
      for (const row of practiceRes.data) {
        const record: PersistedPracticeSetup = {
          clientId: String(row.client_id),
          layout: row.layout as PracticeRoomLayout,
          attirePreset: row.attire_preset as AttirePresetId,
          evaluation: row.evaluation as PracticeSetupEvaluation,
          updatedAt: String(row.updated_at),
        };
        window.localStorage.setItem(
          `${PRACTICE_PREFIX}${record.clientId}`,
          JSON.stringify(record)
        );
      }
    }

    if (overridesRes.data && overridesRes.data.length > 0) {
      const merged: Record<
        string,
        {
          baseStatus?: AppointmentSlot["baseStatus"];
          noteCompleted?: boolean;
        }
      > = {};
      try {
        const existingRaw = window.localStorage.getItem(CALENDAR_OVERRIDES_KEY);
        if (existingRaw) {
          Object.assign(merged, JSON.parse(existingRaw));
        }
      } catch {
        // Ignore parse issues.
      }
      for (const row of overridesRes.data) {
        const id = String(row.appointment_id);
        merged[id] = {
          ...merged[id],
          ...(row.base_status
            ? { baseStatus: row.base_status as AppointmentSlot["baseStatus"] }
            : {}),
          ...(typeof row.note_completed === "boolean"
            ? { noteCompleted: row.note_completed }
            : {}),
        };
      }
      window.localStorage.setItem(
        CALENDAR_OVERRIDES_KEY,
        JSON.stringify(merged)
      );
    }

    if (notesRes.data) {
      for (const row of notesRes.data) {
        const storagePath = String(row.storage_path);
        const signed = await ctx.supabase.storage
          .from(NOTE_BUCKET)
          .createSignedUrl(storagePath, 60 * 60 * 24);
        const imageUrl = signed.data?.signedUrl ?? "";
        if (!imageUrl) continue;

        const note: StoredSessionNote = {
          id: String(row.id),
          appointmentId: String(row.appointment_id),
          clientId: String(row.client_id),
          sessionNumber: Number(row.session_number),
          format: row.format as SessionNoteFormat,
          fileName: String(row.file_name),
          imageDataUrl: imageUrl,
          reflectionChecklist: (row.reflection_checklist ?? []) as StoredSessionNote["reflectionChecklist"],
          studentReflection: String(row.student_reflection ?? ""),
          uploadedAt: String(row.uploaded_at),
        };
        window.localStorage.setItem(
          `${NOTES_PREFIX}${note.appointmentId}`,
          JSON.stringify(note)
        );
      }
    }

    dispatchSynced();
    return true;
  } catch {
    return false;
  }
}
