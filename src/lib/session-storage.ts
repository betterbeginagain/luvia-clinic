import {
  clearCalendarOverridesInCloud,
  deleteSessionFromCloud,
  deleteSessionNoteFromCloud,
  syncCalendarOverrideToCloud,
  syncPracticeSetupToCloud,
  syncSessionNoteToCloud,
  syncSessionToCloud,
} from "@/lib/cloud-sync";
import type {
  AppointmentSlot,
  ClinicalSessionSummary,
  PersistedPracticeSetup,
  PersistedSessionState,
  StoredSessionNote,
} from "@/types/clinic";

const STORAGE_PREFIX = "luvia-clinic:session:v1:";
const CALENDAR_OVERRIDES_KEY = "luvia-clinic:calendar-overrides:v1";
const PRACTICE_PREFIX = "luvia-clinic:practice:v1:";
const NOTES_PREFIX = "luvia-clinic:note:v1:";

export interface CalendarOverride {
  baseStatus?: AppointmentSlot["baseStatus"];
  noteCompleted?: boolean;
}

export type CalendarOverrideMap = Record<string, CalendarOverride>;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** Read a single persisted Therapy Session Room state from localStorage. */
export function loadSessionState(
  appointmentId: string
): PersistedSessionState | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${appointmentId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSessionState;
    return parsed && parsed.appointmentId === appointmentId ? parsed : null;
  } catch {
    return null;
  }
}

/** Save Therapy Session Room state (localStorage + background Supabase sync). */
export function saveSessionState(state: PersistedSessionState): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${state.appointmentId}`,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota errors in local preview mode.
  }
  void syncSessionToCloud(state);
}

/** Clear a single session state (e.g. for restarting a practice run). */
export function clearSessionState(appointmentId: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${appointmentId}`);
  } catch {
    // Ignore storage errors.
  }
  void deleteSessionFromCloud(appointmentId);
}

/** List all persisted session states across appointments. */
export function loadAllSessionStates(): PersistedSessionState[] {
  if (!isBrowser()) return [];
  const results: PersistedSessionState[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as PersistedSessionState;
      if (parsed && parsed.appointmentId) {
        results.push(parsed);
      }
    }
  } catch {
    return [];
  }
  return results;
}

/**
 * Retrieve all Clinical Session Summaries from earlier appointments for the
 * same client so memory persists into Session 2+.
 */
export function getPriorSummariesForClient(
  clientId: string,
  beforeSessionNumber: number
): ClinicalSessionSummary[] {
  return loadAllSessionStates()
    .filter(
      (state) =>
        state.clientId === clientId &&
        state.sessionNumber < beforeSessionNumber &&
        state.summary !== null
    )
    .sort((a, b) => a.sessionNumber - b.sessionNumber)
    .map((state) => state.summary as ClinicalSessionSummary);
}

/** Read calendar status/note preview overrides stored locally. */
export function loadCalendarOverrides(): CalendarOverrideMap {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(CALENDAR_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CalendarOverrideMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Update a single appointment's local status/note override and sync to cloud. */
export function saveCalendarOverride(
  appointmentId: string,
  patch: CalendarOverride
): void {
  if (!isBrowser()) return;
  let merged: CalendarOverride = patch;
  try {
    const current = loadCalendarOverrides();
    merged = {
      ...current[appointmentId],
      ...patch,
    };
    current[appointmentId] = merged;
    window.localStorage.setItem(CALENDAR_OVERRIDES_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors in local preview mode.
  }
  void syncCalendarOverrideToCloud(appointmentId, merged);
}

/** Reset all calendar preview overrides back to seed defaults. */
export function clearCalendarOverrides(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(CALENDAR_OVERRIDES_KEY);
  } catch {
    // Ignore storage errors.
  }
  void clearCalendarOverridesInCloud();
}

/** Merge seed appointments with local preview overrides, completed runs, and saved notes. */
export function applyLocalOverridesToAppointments(
  seedAppointments: AppointmentSlot[]
): AppointmentSlot[] {
  const overrides = loadCalendarOverrides();
  const completedSessions = new Map(
    loadAllSessionStates().map((s) => [s.appointmentId, s])
  );
  const notesByAppointment = new Map(
    loadAllSessionNotes().map((n) => [n.appointmentId, n])
  );

  return seedAppointments.map((slot) => {
    const override = overrides[slot.id];
    const session = completedSessions.get(slot.id);
    const note = notesByAppointment.get(slot.id);
    return {
      ...slot,
      baseStatus:
        override?.baseStatus ??
        (session?.status === "completed" ? "completed" : slot.baseStatus),
      noteCompleted: note ? true : override?.noteCompleted ?? slot.noteCompleted,
      noteId: note?.id ?? slot.noteId,
      trustScoreSnapshot: {
        start: slot.trustScoreSnapshot.start,
        end: session?.trustScore ?? slot.trustScoreSnapshot.end,
      },
      summaryId: session?.summary?.id ?? slot.summaryId,
    };
  });
}

/** Save latest Practice Room setup score and layout per client. */
export function savePracticeSetup(record: PersistedPracticeSetup): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(
      `${PRACTICE_PREFIX}${record.clientId}`,
      JSON.stringify(record)
    );
  } catch {
    // Ignore storage quota errors in local preview mode.
  }
  void syncPracticeSetupToCloud(record);
}

/** Load latest Practice Room setup and score for a specific client. */
export function loadPracticeSetup(
  clientId: string
): PersistedPracticeSetup | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(`${PRACTICE_PREFIX}${clientId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedPracticeSetup;
    return parsed && parsed.clientId === clientId ? parsed : null;
  } catch {
    return null;
  }
}

/** Load all saved Practice Room setups (for Overview/Dashboard metrics). */
export function loadAllPracticeSetups(): PersistedPracticeSetup[] {
  if (!isBrowser()) return [];
  const results: PersistedPracticeSetup[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(PRACTICE_PREFIX)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as PersistedPracticeSetup;
      if (parsed && parsed.clientId) {
        results.push(parsed);
      }
    }
  } catch {
    return [];
  }
  return results;
}

/** Clear saved Practice Room setup for a client. */
export function clearPracticeSetup(clientId: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(`${PRACTICE_PREFIX}${clientId}`);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Save a handwritten session note portfolio item and automatically mark
 * the linked appointment's noteCompleted flag true so Session N+1 unlocks.
 */
export function saveSessionNote(note: StoredSessionNote): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(
    `${NOTES_PREFIX}${note.appointmentId}`,
    JSON.stringify(note)
  );
  saveCalendarOverride(note.appointmentId, { noteCompleted: true });
  void syncSessionNoteToCloud(note);
}

/** Load the stored handwritten note for a specific appointment. */
export function loadSessionNote(
  appointmentId: string
): StoredSessionNote | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(`${NOTES_PREFIX}${appointmentId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSessionNote;
    return parsed && parsed.appointmentId === appointmentId ? parsed : null;
  } catch {
    return null;
  }
}

/** List all stored handwritten session notes, newest first. */
export function loadAllSessionNotes(): StoredSessionNote[] {
  if (!isBrowser()) return [];
  const results: StoredSessionNote[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(NOTES_PREFIX)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredSessionNote;
      if (parsed && parsed.appointmentId) {
        results.push(parsed);
      }
    }
  } catch {
    return [];
  }
  return results.sort(
    (a, b) =>
      new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
  );
}

/** Delete a stored handwritten session note and update its appointment flag. */
export function deleteSessionNote(appointmentId: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(`${NOTES_PREFIX}${appointmentId}`);
    saveCalendarOverride(appointmentId, { noteCompleted: false });
  } catch {
    // Ignore storage errors.
  }
  void deleteSessionNoteFromCloud(appointmentId);
}
