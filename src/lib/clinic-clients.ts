import { SEED_APPOINTMENTS } from "@/data/seed";
import type {
  AppointmentSlot,
  AttirePresetId,
  ClientPersona,
  ClientTrigger,
  DisclosureTier,
  EmotionalState,
} from "@/types/clinic";

export interface DbClientRow {
  id: string;
  slug: string;
  name: string;
  age: number;
  archetype: string;
  role_summary?: string | null;
  intake_summary?: string | null;
  avatar_initials?: string | null;
  accent_tone?: string | null;
  starting_trust_score?: number | null;
  default_emotional_state?: string | null;
  presenting_concerns?: unknown;
  disclosure_tiers?: unknown;
  triggers?: unknown;
  preferred_attire?: unknown;
  sensitive_attire?: unknown;
  ideal_chair_angle_degrees?: number | null;
  prefers_no_desk_barrier?: boolean | null;
  planned_sessions?: number | null;
}

export function slugifyClientName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "client";
}

export function makeAvatarInitials(name: string): string {
  const clean = name.trim().replace(/[^a-zA-Z\s]/g, "");
  if (!clean) return "Cl";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}${parts[1][0].toUpperCase()}`;
  }
  return clean.slice(0, 2).replace(/^./, (c) => c.toUpperCase());
}

export function buildDefaultTiers(name: string): [DisclosureTier, DisclosureTier, DisclosureTier] {
  return [
    {
      level: 1,
      label: "Guarded",
      minTrust: 0,
      maxTrust: 39,
      summary: `${name} shares surface concerns while testing rapport.`,
      keyThemes: ["Surface stressors", "Reserved tone"],
    },
    {
      level: 2,
      label: "Partial",
      minTrust: 40,
      maxTrust: 74,
      summary: `${name} opens up about daily strain and hesitation.`,
      keyThemes: ["Emerging vulnerability", "Emotional fatigue"],
    },
    {
      level: 3,
      label: "Core Issue",
      minTrust: 75,
      maxTrust: 100,
      summary: `${name} reveals deeper core fears and relational meaning.`,
      keyThemes: ["Core conflict", "Sustained trust"],
    },
  ];
}

export function mapDbRowToClientPersona(row: DbClientRow): ClientPersona {
  const fallbackTiers = buildDefaultTiers(row.name);
  const rawTiers = Array.isArray(row.disclosure_tiers)
    ? (row.disclosure_tiers as DisclosureTier[])
    : [];
  const tiers: [DisclosureTier, DisclosureTier, DisclosureTier] =
    rawTiers.length === 3
      ? [rawTiers[0], rawTiers[1], rawTiers[2]]
      : fallbackTiers;

  const startingTrust = Math.max(
    0,
    Math.min(100, Number(row.starting_trust_score ?? 15))
  );

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    age: Number(row.age),
    archetype: row.archetype,
    roleSummary: row.role_summary ?? "",
    intakeSummary: row.intake_summary ?? "",
    avatarInitials: row.avatar_initials || makeAvatarInitials(row.name),
    accentTone: row.accent_tone === "slate" ? "slate" : "sage",
    startingTrustScore: startingTrust,
    currentTrustScore: startingTrust,
    defaultEmotionalState: (row.default_emotional_state ??
      "guarded") as EmotionalState,
    presentingConcerns: Array.isArray(row.presenting_concerns)
      ? (row.presenting_concerns as string[])
      : [],
    disclosureTiers: tiers,
    triggers: Array.isArray(row.triggers)
      ? (row.triggers as ClientTrigger[])
      : [],
    preferredAttire: Array.isArray(row.preferred_attire)
      ? (row.preferred_attire as AttirePresetId[])
      : ["smart_casual"],
    sensitiveAttire: Array.isArray(row.sensitive_attire)
      ? (row.sensitive_attire as AttirePresetId[])
      : ["overly_flashy"],
    idealChairAngleDegrees: Number(row.ideal_chair_angle_degrees ?? 45),
    prefersNoDeskBarrier: Boolean(row.prefers_no_desk_barrier ?? true),
    plannedSessions: Math.max(1, Math.min(12, Number(row.planned_sessions ?? 4))),
  };
}

export function mapClientPersonaToDbRow(
  client: ClientPersona
): Record<string, unknown> {
  return {
    id: client.id,
    slug: client.slug,
    name: client.name,
    age: client.age,
    archetype: client.archetype,
    role_summary: client.roleSummary,
    intake_summary: client.intakeSummary,
    avatar_initials: client.avatarInitials,
    accent_tone: client.accentTone,
    starting_trust_score: client.startingTrustScore,
    default_emotional_state: client.defaultEmotionalState,
    presenting_concerns: client.presentingConcerns,
    disclosure_tiers: client.disclosureTiers,
    triggers: client.triggers,
    preferred_attire: client.preferredAttire,
    sensitive_attire: client.sensitiveAttire,
    ideal_chair_angle_degrees: client.idealChairAngleDegrees,
    prefers_no_desk_barrier: client.prefersNoDeskBarrier,
    planned_sessions: client.plannedSessions,
  };
}

const WEEK_DATES: Record<number, Record<"Mon" | "Tue" | "Wed" | "Thu" | "Fri", string>> = {
  1: {
    Mon: "2027-01-04",
    Tue: "2027-01-05",
    Wed: "2027-01-06",
    Thu: "2027-01-07",
    Fri: "2027-01-08",
  },
  2: {
    Mon: "2027-01-11",
    Tue: "2027-01-12",
    Wed: "2027-01-13",
    Thu: "2027-01-14",
    Fri: "2027-01-15",
  },
  3: {
    Mon: "2027-01-18",
    Tue: "2027-01-19",
    Wed: "2027-01-20",
    Thu: "2027-01-21",
    Fri: "2027-01-22",
  },
  4: {
    Mon: "2027-01-25",
    Tue: "2027-01-26",
    Wed: "2027-01-27",
    Thu: "2027-01-28",
    Fri: "2027-01-29",
  },
};

const GENERATED_DAYS: ("Mon" | "Tue" | "Wed" | "Thu" | "Fri")[] = [
  "Tue",
  "Fri",
  "Wed",
  "Thu",
  "Mon",
];

/**
 * Returns the full appointment list across all active clients.
 * Preserves exact seeded slots for Nethmi and Liam, and automatically generates
 * longitudinal locked/unlocked sessions for any admin-created client persona.
 */
export function buildAppointmentsForClients(
  clients: ClientPersona[]
): AppointmentSlot[] {
  const result: AppointmentSlot[] = [];

  clients.forEach((client, index) => {
    const seededForClient = SEED_APPOINTMENTS.filter(
      (a) => a.clientId === client.id
    );
    if (seededForClient.length > 0) {
      result.push(...seededForClient);
      return;
    }

    const total = Math.max(1, Math.min(4, client.plannedSessions));
    const day = GENERATED_DAYS[index % GENERATED_DAYS.length];
    const startHour = 10 + (index % 4);
    const startTime = `${String(startHour).padStart(2, "0")}:00`;
    const endTime = `${String(startHour).padStart(2, "0")}:50`;

    for (let s = 1; s <= total; s += 1) {
      const id = `appt-${client.slug}-${s}`;
      const prevId = s === 1 ? null : `appt-${client.slug}-${s - 1}`;
      const titles = [
        "Intake & Rapport",
        "Exploring Themes",
        "Deepening Trust",
        "Core Reflection",
      ];
      result.push({
        id,
        clientId: client.id,
        sessionNumber: s,
        sessionTitle: titles[(s - 1) % titles.length],
        sessionFocus: `Build steady rapport with ${client.name} at their pace.`,
        weekNumber: s,
        dayOfWeek: day,
        dateISO: WEEK_DATES[s]?.[day] ?? "2027-01-05",
        startTime,
        endTime,
        durationMinutes: 50,
        baseStatus: "unlocked",
        prerequisiteSessionId: prevId,
        requiresPostSessionNote: s > 1,
        noteCompleted: false,
        trustScoreSnapshot: { start: client.startingTrustScore, end: null },
        roomSetupId: null,
        noteId: null,
        summaryId: null,
      });
    }
  });

  return result;
}
