import type {
  AppointmentSlot,
  ClinicOverviewStats,
  ClientPersona,
  DisclosureTier,
  EvaluatedAppointment,
} from "@/types/clinic";

/**
 * Resolve which progressive disclosure tier corresponds to a trust score (0–100).
 */
export function getTierForTrustScore(
  client: ClientPersona,
  trustScore: number
): DisclosureTier {
  const clamped = Math.max(0, Math.min(100, trustScore));
  return (
    client.disclosureTiers.find(
      (tier) => clamped >= tier.minTrust && clamped <= tier.maxTrust
    ) ?? client.disclosureTiers[0]
  );
}

/**
 * Evaluate lock/unlock state for a single appointment slot.
 * Rule from PROJECT_BRIEF.md:
 * Session 2+ stays locked until the prior session AND its post-session note are completed.
 */
export function evaluateAppointment(
  slot: AppointmentSlot,
  allSlots: AppointmentSlot[]
): EvaluatedAppointment {
  if (!slot.prerequisiteSessionId) {
    return {
      ...slot,
      status: slot.baseStatus,
      isUnlocked: true,
      prerequisiteSessionCompleted: true,
      prerequisiteNoteCompleted: true,
      lockReasons: [],
    };
  }

  const previous = allSlots.find((s) => s.id === slot.prerequisiteSessionId);

  if (!previous) {
    return {
      ...slot,
      status: "locked",
      isUnlocked: false,
      prerequisiteSessionCompleted: false,
      prerequisiteNoteCompleted: false,
      lockReasons: ["Previous session record could not be located."],
    };
  }

  const prerequisiteSessionCompleted = previous.baseStatus === "completed";
  const prerequisiteNoteCompleted =
    !slot.requiresPostSessionNote || previous.noteCompleted;

  const lockReasons: string[] = [];

  if (!prerequisiteSessionCompleted) {
    lockReasons.push(`Complete Session ${previous.sessionNumber} first.`);
  }
  if (slot.requiresPostSessionNote && !previous.noteCompleted) {
    lockReasons.push(
      `Upload Session ${previous.sessionNumber} post-session note (SOAP/DAP).`
    );
  }

  const isUnlocked = lockReasons.length === 0;

  return {
    ...slot,
    status: isUnlocked ? slot.baseStatus : "locked",
    isUnlocked,
    prerequisiteSessionCompleted,
    prerequisiteNoteCompleted,
    lockReasons,
  };
}

/** Evaluate lock/unlock state across the full appointment list. */
export function evaluateAppointments(
  slots: AppointmentSlot[]
): EvaluatedAppointment[] {
  return slots.map((slot) => evaluateAppointment(slot, slots));
}

/** Compute high-level summary counts for the Milestone 1 clinic overview. */
export function computeClinicOverviewStats(
  clients: ClientPersona[],
  appointments: EvaluatedAppointment[]
): ClinicOverviewStats {
  const totalTrust = clients.reduce((sum, c) => sum + c.startingTrustScore, 0);

  return {
    totalClients: clients.length,
    totalSessions: appointments.length,
    unlockedSessions: appointments.filter((a) => a.status === "unlocked").length,
    scheduledSessions: appointments.filter((a) => a.status === "scheduled").length,
    completedSessions: appointments.filter((a) => a.status === "completed").length,
    lockedSessions: appointments.filter((a) => a.status === "locked").length,
    averageStartingTrust:
      clients.length > 0 ? Math.round(totalTrust / clients.length) : 0,
  };
}

/** Format an ISO calendar date string (YYYY-MM-DD) safely without timezone shift. */
export function formatShortDate(dateISO: string): string {
  const [year, month, day] = dateISO.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Human-readable attire preset labels for client dossier previews. */
export function formatAttireLabel(preset: string): string {
  switch (preset) {
    case "formal":
      return "Formal";
    case "smart_casual":
      return "Smart Casual";
    case "too_casual":
      return "Too Casual";
    case "overly_flashy":
      return "Overly Flashy";
    default:
      return preset;
  }
}
