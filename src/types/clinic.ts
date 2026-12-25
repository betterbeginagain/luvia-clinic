/**
 * Luvia Clinic • By Pegasus Canopy
 * Core TypeScript Data Schemas (Milestone 1)
 *
 * Structured to match a relational/document backend (e.g. Supabase or Firebase)
 * so the local seed repository can be swapped without changing UI components.
 */

/** Expressive avatar emotional states defined in the clinic specification. */
export type EmotionalState =
  | "guarded"
  | "neutral"
  | "tense"
  | "open"
  | "distressed";

/** Progressive disclosure tier driven by the client's trust score. */
export type DisclosureTierLevel = 1 | 2 | 3;

export type TriggerCategory =
  | "environment"
  | "attire"
  | "communication"
  | "pacing"
  | "boundaries";

export type TriggerEffect = "positive" | "negative";

export type AttirePresetId =
  | "formal"
  | "smart_casual"
  | "too_casual"
  | "overly_flashy";

export type SessionNoteFormat = "SOAP" | "DAP";

/**
 * Appointment lifecycle state.
 * - `locked`: Prerequisite session and/or post-session note not yet completed.
 * - `unlocked`: Ready to be scheduled by the student.
 * - `scheduled`: Booked into a weekly slot; ready for session start (M2).
 * - `in_progress`: Active therapy session room (M2).
 * - `completed`: Session ended; note completion controls next session unlock.
 */
export type AppointmentStatus =
  | "locked"
  | "unlocked"
  | "scheduled"
  | "in_progress"
  | "completed";

export interface DisclosureTier {
  level: DisclosureTierLevel;
  label: "Guarded" | "Partial" | "Core Issue";
  minTrust: number;
  maxTrust: number;
  summary: string;
  keyThemes: string[];
}

export interface ClientTrigger {
  id: string;
  label: string;
  category: TriggerCategory;
  effect: TriggerEffect;
  description: string;
  estimatedTrustImpact: number;
}

export interface ClientPersona {
  id: string;
  slug: string;
  name: string;
  age: number;
  archetype: string;
  roleSummary: string;
  intakeSummary: string;
  avatarInitials: string;
  accentTone: "sage" | "slate";
  startingTrustScore: number;
  currentTrustScore: number;
  defaultEmotionalState: EmotionalState;
  presentingConcerns: string[];
  disclosureTiers: [DisclosureTier, DisclosureTier, DisclosureTier];
  triggers: ClientTrigger[];
  preferredAttire: AttirePresetId[];
  sensitiveAttire: AttirePresetId[];
  idealChairAngleDegrees: number;
  prefersNoDeskBarrier: boolean;
  plannedSessions: number;
}

/**
 * Appointment record for the longitudinal weekly calendar.
 * Uses explicit prerequisite links so Session 2+ stays locked until the prior
 * session and its post-session note are both marked complete.
 */
export interface AppointmentSlot {
  id: string;
  clientId: string;
  sessionNumber: number;
  sessionTitle: string;
  sessionFocus: string;
  weekNumber: number;
  dayOfWeek: "Mon" | "Tue" | "Wed" | "Thu" | "Fri";
  dateISO: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  baseStatus: Exclude<AppointmentStatus, "locked">;
  /** Optional explicit initial open status for seed appointments. */
  isInitiallyScheduled?: boolean;
  prerequisiteSessionId: string | null;
  requiresPostSessionNote: boolean;
  noteCompleted: boolean;
  trustScoreSnapshot: {
    start: number;
    end: number | null;
  };
  roomSetupId: string | null;
  noteId: string | null;
  summaryId: string | null;
}

/** Evaluated view model returned after applying unlock rules to a slot. */
export interface EvaluatedAppointment extends AppointmentSlot {
  status: AppointmentStatus;
  isUnlocked: boolean;
  prerequisiteSessionCompleted: boolean;
  prerequisiteNoteCompleted: boolean;
  lockReasons: string[];
}

/** Future-ready schema for Practice Room (Milestone 3). No UI built in M1. */
export interface RoomSetup {
  id: string;
  appointmentId: string;
  therapistChairPosition: { x: number; y: number };
  clientChairPosition: { x: number; y: number };
  chairAngleDegrees: number;
  hasDeskBarrier: boolean;
  hasPlant: boolean;
  doorVisibleFromClientSeat: boolean;
  attirePreset: AttirePresetId;
  environmentScore: number;
  attireScore: number;
  updatedAt: string;
}

/** Future-ready schema for Handwritten Session Notes (Milestone 4). No OCR. */
export interface SessionNote {
  id: string;
  appointmentId: string;
  clientId: string;
  format: SessionNoteFormat;
  attachmentStorageKey: string;
  reflectionChecklist: {
    id: string;
    prompt: string;
    checked: boolean;
  }[];
  studentReflection: string;
  uploadedAt: string;
}

/**
 * Milestone 2 AI response contract schema.
 * Type definition only — no AI chat logic is implemented in Milestone 1.
 */
export interface AITurnResponse {
  reply: string;
  trustDelta: number;
  newTrustScore: number;
  emotionalState: EmotionalState;
  unlockedTier: DisclosureTierLevel;
  internalThought: string;
}

/**
 * Milestone 2 longitudinal memory artifact injected into subsequent sessions.
 * Type definition only.
 */
export interface ClinicalSessionSummary {
  id: string;
  appointmentId: string;
  clientId: string;
  sessionNumber: number;
  summaryText: string;
  keyDisclosures: string[];
  trustScoreAtClose: number;
  emotionalStateAtClose: EmotionalState;
  createdAt: string;
}

export interface ClinicOverviewStats {
  totalClients: number;
  totalSessions: number;
  unlockedSessions: number;
  scheduledSessions: number;
  completedSessions: number;
  lockedSessions: number;
  averageStartingTrust: number;
}

/** Detected vocal delivery tone from the trainee's live microphone audio. */
export type VocalTone = "calm" | "warm" | "rushed" | "raised";

export interface VocalToneMetrics {
  tone: VocalTone;
  wordsPerMinute: number;
  avgEnergy: number;
  pauseCount: number;
}

/** Individual chat turn stored inside the Therapy Session Room (Milestone 2). */
export interface ChatMessage {
  id: string;
  role: "therapist" | "client";
  content: string;
  timestamp: string;
  /** Optional detected delivery tone for spoken trainee turns. */
  vocalTone?: VocalTone;
  /** Metadata attached to client turns for debrief & optional hint display. */
  trustDelta?: number;
  trustScoreAfter?: number;
  emotionalState?: EmotionalState;
  unlockedTier?: DisclosureTierLevel;
  internalThought?: string;
}

export interface SessionTurnRequest {
  appointmentId: string;
  clientId: string;
  sessionNumber: number;
  currentTrustScore: number;
  currentEmotionalState: EmotionalState;
  message: string;
  vocalTone?: VocalTone;
  vocalMetrics?: VocalToneMetrics;
  history: Pick<ChatMessage, "role" | "content">[];
  priorSummaries: ClinicalSessionSummary[];
}

export interface SessionSummaryRequest {
  appointmentId: string;
  clientId: string;
  sessionNumber: number;
  startingTrustScore: number;
  endingTrustScore: number;
  endingEmotionalState: EmotionalState;
  durationSeconds: number;
  transcript: Pick<ChatMessage, "role" | "content" | "internalThought" | "emotionalState" | "trustDelta">[];
  priorSummaries: ClinicalSessionSummary[];
}

/** Local persisted state per appointment (seam for Supabase/Firebase swap). */
export interface PersistedSessionState {
  appointmentId: string;
  clientId: string;
  sessionNumber: number;
  messages: ChatMessage[];
  trustScore: number;
  emotionalState: EmotionalState;
  unlockedTier: DisclosureTierLevel;
  elapsedSeconds: number;
  status: "in_progress" | "completed";
  summary: ClinicalSessionSummary | null;
  providerUsed: "gemini" | "simulated";
  updatedAt: string;
}

/** Practice Room (Milestone 3) geometry & deterministic feedback types. */
export type RoomItemId =
  | "therapistChair"
  | "clientChair"
  | "desk"
  | "door"
  | "plant";

export interface RoomPoint {
  x: number;
  y: number;
}

export interface RoomChairNode extends RoomPoint {
  /** Facing angle in degrees (0 = right, 90 = down, 180 = left, 270 = up). */
  rotation: number;
}

export interface RoomDeskNode extends RoomPoint {
  width: number;
  height: number;
  rotation: number;
}

export type RoomWall = "top" | "right" | "bottom" | "left";

export interface RoomDoorNode extends RoomPoint {
  wall: RoomWall;
}

export interface PracticeRoomLayout {
  therapistChair: RoomChairNode;
  clientChair: RoomChairNode;
  desk: RoomDeskNode;
  door: RoomDoorNode;
  plant: RoomPoint;
}

export interface PracticeRoomMetrics {
  /** Offset from direct eye-contact alignment (0° = face-to-face confrontational, 45° = open, 90° = side-by-side). */
  seatingAngleDegrees: number;
  /** Semantic angle between chair facing vectors: 180° = face-to-face, 90°–135° = open angled, 0° = parallel. */
  facingAlignmentDegrees: number;
  distanceMeters: number;
  hasDeskBarrier: boolean;
  doorVisibleFromClientSeat: boolean;
  plantNearSeating: boolean;
}

export type AttireCueLevel = "low" | "balanced" | "high" | "excessive";

export interface PracticeAttireOption {
  id: AttirePresetId;
  label: string;
  subtitle: string;
  description: string;
  professionalism: AttireCueLevel;
  warmth: AttireCueLevel;
  boundaries: AttireCueLevel;
  cueSummary: string;
}

export interface PracticeFeedbackItem {
  id: string;
  category:
    | "seating"
    | "distance"
    | "barrier"
    | "sightline"
    | "attire"
    | "atmosphere";
  status: "strength" | "watch" | "risk";
  title: string;
  explanation: string;
  impactLabel: string;
}

export interface PracticeSetupEvaluation {
  clientId: string;
  environmentScore: number;
  attireScore: number;
  overallScore: number;
  readinessLabel: "Strong Fit" | "Needs Adjustment" | "High Guard Risk";
  metrics: PracticeRoomMetrics;
  items: PracticeFeedbackItem[];
  evaluatedAt: string;
}

/** Saved latest room setup score per client in session-storage.ts. */
export interface PersistedPracticeSetup {
  clientId: string;
  layout: PracticeRoomLayout;
  attirePreset: AttirePresetId;
  evaluation: PracticeSetupEvaluation;
  updatedAt: string;
}

/**
 * Stored handwritten notebook portfolio note (Milestone 4).
 * Stored as image data URL + format tag + self-reflection checklist. No OCR grading.
 */
export interface StoredSessionNote {
  id: string;
  appointmentId: string;
  clientId: string;
  sessionNumber: number;
  format: SessionNoteFormat;
  fileName: string;
  imageDataUrl: string;
  reflectionChecklist: {
    id: string;
    prompt: string;
    checked: boolean;
  }[];
  studentReflection: string;
  uploadedAt: string;
}



