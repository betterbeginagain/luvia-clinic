import { getTierForTrustScore } from "@/lib/session-logic";
import type {
  AITurnResponse,
  ClientPersona,
  ClinicalSessionSummary,
  DisclosureTierLevel,
  EmotionalState,
  SessionSummaryRequest,
  SessionTurnRequest,
} from "@/types/clinic";

const VALID_EMOTIONAL_STATES: ReadonlySet<EmotionalState> = new Set([
  "guarded",
  "neutral",
  "tense",
  "open",
  "distressed",
]);

const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

const AI_TURN_JSON_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description: "Natural, in-character spoken reply from the client (1-4 sentences).",
    },
    trustDelta: {
      type: "integer",
      description: "Trust score change for this turn between -15 and +15.",
    },
    newTrustScore: {
      type: "integer",
      description: "Resulting trust score clamped to 0..100.",
    },
    emotionalState: {
      type: "string",
      enum: ["guarded", "neutral", "tense", "open", "distressed"],
    },
    unlockedTier: {
      type: "integer",
      enum: [1, 2, 3],
    },
    internalThought: {
      type: "string",
      description:
        "Brief hidden clinical reasoning explaining why trust shifted or held steady, for post-session debrief.",
    },
  },
  required: [
    "reply",
    "trustDelta",
    "newTrustScore",
    "emotionalState",
    "unlockedTier",
    "internalThought",
  ],
};

const SUMMARY_JSON_SCHEMA = {
  type: "object",
  properties: {
    summaryText: {
      type: "string",
      description:
        "Concise 2-4 sentence Clinical Session Summary capturing rapport, themes, and continuity notes for the next appointment.",
    },
    keyDisclosures: {
      type: "array",
      items: { type: "string" },
      description: "2-4 short bullet items capturing what the client actually shared.",
    },
  },
  required: ["summaryText", "keyDisclosures"],
};

function clampTrust(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function clampDelta(value: number): number {
  return Math.max(-15, Math.min(15, Math.round(value)));
}

function resolveTierLevel(trustScore: number): DisclosureTierLevel {
  if (trustScore >= 75) return 3;
  if (trustScore >= 40) return 2;
  return 1;
}

/** Validate and normalize any parsed JSON turn payload against the M2 contract. */
export function normalizeTurnResponse(
  raw: Record<string, unknown>,
  previousTrustScore: number
): AITurnResponse {
  const reply =
    typeof raw.reply === "string" && raw.reply.trim().length > 0
      ? raw.reply.trim()
      : "I need a second to think about how to answer that.";

  const rawDelta =
    typeof raw.trustDelta === "number" && Number.isFinite(raw.trustDelta)
      ? raw.trustDelta
      : 0;
  const trustDelta = clampDelta(rawDelta);

  const newTrustScore =
    typeof raw.newTrustScore === "number" && Number.isFinite(raw.newTrustScore)
      ? clampTrust(raw.newTrustScore)
      : clampTrust(previousTrustScore + trustDelta);

  const stateCandidate = String(raw.emotionalState ?? "guarded") as EmotionalState;
  const emotionalState: EmotionalState = VALID_EMOTIONAL_STATES.has(stateCandidate)
    ? stateCandidate
    : "guarded";

  const unlockedTier = resolveTierLevel(newTrustScore);

  const internalThought =
    typeof raw.internalThought === "string" && raw.internalThought.trim().length > 0
      ? raw.internalThought.trim()
      : "Trust score updated based on clinical pacing and tone.";

  return {
    reply,
    trustDelta: newTrustScore - previousTrustScore,
    newTrustScore,
    emotionalState,
    unlockedTier,
    internalThought,
  };
}

/** Build the system instruction injecting persona, tier guardrails, and prior summaries. */
export function buildClientSystemPrompt(
  client: ClientPersona,
  request: SessionTurnRequest
): string {
  const activeTier = getTierForTrustScore(client, request.currentTrustScore);
  const memoryBlock =
    request.priorSummaries.length > 0
      ? request.priorSummaries
          .map(
            (s) =>
              `Session ${s.sessionNumber} Summary (closed at trust ${s.trustScoreAtClose}, state ${s.emotionalStateAtClose}): ${s.summaryText} Key disclosures: ${s.keyDisclosures.join("; ")}.`
          )
          .join("\n")
      : "None yet. This is the first recorded appointment.";

  const positiveTriggers = client.triggers
    .filter((t) => t.effect === "positive")
    .map((t) => `- ${t.label}: ${t.description}`)
    .join("\n");

  const negativeTriggers = client.triggers
    .filter((t) => t.effect === "negative")
    .map((t) => `- ${t.label}: ${t.description}`)
    .join("\n");

  const tierRules = client.disclosureTiers
    .map(
      (t) =>
        `Tier ${t.level} (${t.minTrust}-${t.maxTrust}, ${t.label}): ${t.summary}`
    )
    .join("\n");

  return [
    `You are roleplaying as ${client.name}, age ${client.age}, in Luvia Clinic.`,
    `Archetype: ${client.archetype}. Role: ${client.roleSummary}.`,
    `Intake background: ${client.intakeSummary}`,
    `Current session number: ${request.sessionNumber}.`,
    `Current trust score: ${request.currentTrustScore}/100 (Active tier: Tier ${activeTier.level} - ${activeTier.label}).`,
    `Current emotional state: ${request.currentEmotionalState}.`,
    "",
    "PRIOR SESSION MEMORY (reference naturally if relevant; do not recite verbatim):",
    memoryBlock,
    "",
    "PROGRESSIVE DISCLOSURE RULES (STRICT):",
    tierRules,
    "Never reveal Tier 2 content while trust < 40. Never reveal Tier 3 content while trust < 75.",
    "",
    "TRUST-BUILDING TRIGGERS:",
    positiveTriggers,
    "",
    "TRUST-LOWERING TRIGGERS:",
    negativeTriggers,
    "",
    "Return ONLY valid JSON matching the requested schema.",
    "Speak concisely and naturally (1-4 sentences), never breaking character and never mentioning trust scores or tiers in `reply`.",
  ].join("\n");
}

function extractInteractionJson(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;

  let textCandidate: string | null = null;
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    textCandidate = obj.output_text.trim();
  } else if (Array.isArray(obj.outputs)) {
    for (let i = obj.outputs.length - 1; i >= 0; i -= 1) {
      const item = obj.outputs[i];
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        if (typeof rec.text === "string" && rec.text.trim()) {
          textCandidate = rec.text.trim();
          break;
        }
      }
    }
  }

  if (!textCandidate) return null;

  try {
    const parsed = JSON.parse(textCandidate);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function callGeminiInteractions(
  prompt: string,
  schema: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

  try {
    const response = await fetch(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model,
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
      }),
    });

    if (!response.ok) return null;
    const data: unknown = await response.json();
    return extractInteractionJson(data);
  } catch {
    return null;
  }
}

interface ClinicalSignalAnalysis {
  delta: number;
  positiveHits: string[];
  negativeHits: string[];
  isSilence: boolean;
  mentionsMemory: boolean;
  tone: "warm" | "neutral" | "harsh";
}

function analyzeTherapistTurn(
  message: string,
  client: ClientPersona,
  hasPriorMemory: boolean
): ClinicalSignalAnalysis {
  const lower = message.toLowerCase().trim();
  const positiveHits: string[] = [];
  const negativeHits: string[] = [];

  const isSilence =
    lower.includes("[allow unhurried silence]") ||
    lower.includes("take your time") ||
    lower.includes("no rush") ||
    lower.includes("silence") ||
    lower.includes("whenever you're ready") ||
    lower.includes("whenever you are ready");

  const hasOpenQuestion =
    lower.includes("what ") ||
    lower.includes("how ") ||
    lower.includes("tell me more") ||
    lower.includes("could you share") ||
    lower.includes("what feels") ||
    lower.includes("what has been") ||
    lower.includes("?");

  const hasValidation =
    lower.includes("sounds") ||
    lower.includes("makes sense") ||
    lower.includes("understand") ||
    lower.includes("heavy") ||
    lower.includes("exhausting") ||
    lower.includes("difficult") ||
    lower.includes("hard") ||
    lower.includes("appreciate") ||
    lower.includes("thank you for sharing") ||
    lower.includes("fair to feel") ||
    lower.includes("valid");

  const hasBoundaries =
    lower.includes("confidential") ||
    lower.includes("safe space") ||
    lower.includes("your pace") ||
    lower.includes("you decide") ||
    lower.includes("up to you") ||
    lower.includes("no pressure") ||
    lower.includes("boundary") ||
    lower.includes("structure") ||
    lower.includes("50 minutes");

  const mentionsMemory =
    hasPriorMemory &&
    (lower.includes("last time") ||
      lower.includes("last session") ||
      lower.includes("previous") ||
      lower.includes("remember") ||
      lower.includes("you mentioned before") ||
      lower.includes("since we last met") ||
      lower.includes("follow up"));

  const hasConfrontation =
    lower.includes("you're lying") ||
    lower.includes("you are lying") ||
    lower.includes("be honest") ||
    lower.includes("stop hiding") ||
    lower.includes("you're avoiding") ||
    lower.includes("you are avoiding") ||
    lower.includes("why won't you") ||
    lower.includes("admit") ||
    lower.includes("clearly there's more") ||
    lower.includes("stop deflecting") ||
    lower.includes("just tell me");

  const hasRushedAdvice =
    lower.includes("you should") ||
    lower.includes("you need to") ||
    lower.includes("just try") ||
    lower.includes("have you tried") ||
    lower.includes("simply ") ||
    lower.includes("fix ") ||
    lower.includes("just sleep") ||
    lower.includes("easy solution") ||
    lower.includes("what you have to do");

  const hasDismissal =
    lower.includes("not a big deal") ||
    lower.includes("overreacting") ||
    lower.includes("calm down") ||
    lower.includes("everyone deals with") ||
    lower.includes("move on") ||
    lower.includes("stop worrying");

  let delta = 0;

  if (hasValidation) {
    delta += client.slug === "nethmi" ? 8 : 5;
    positiveHits.push("warm validation");
  }
  if (hasOpenQuestion && !hasConfrontation) {
    delta += client.slug === "nethmi" ? 6 : 5;
    positiveHits.push("open-ended inquiry");
  }
  if (isSilence) {
    delta += client.slug === "liam" ? 9 : 6;
    positiveHits.push("unhurried pacing & silence");
  }
  if (hasBoundaries) {
    delta += client.slug === "liam" ? 9 : 5;
    positiveHits.push("clear, respectful boundaries");
  }
  if (mentionsMemory) {
    delta += 7;
    positiveHits.push("continuity with prior session memory");
  }

  if (hasConfrontation) {
    delta += client.slug === "nethmi" ? -12 : -8;
    negativeHits.push("direct confrontation");
  }
  if (hasRushedAdvice) {
    delta += client.slug === "liam" ? -11 : -6;
    negativeHits.push("rushed or prescriptive advice");
  }
  if (hasDismissal) {
    delta -= 10;
    negativeHits.push("minimizing client experience");
  }

  // Slight natural floor/ceiling per turn so progression feels earned across sessions.
  if (positiveHits.length === 0 && negativeHits.length === 0) {
    if (lower.length >= 20) {
      delta = 3;
      positiveHits.push("steady attentive presence");
    } else {
      delta = 0;
    }
  }

  const clampedDelta = clampDelta(delta);
  const tone: ClinicalSignalAnalysis["tone"] =
    negativeHits.length > 0 && clampedDelta < 0
      ? "harsh"
      : positiveHits.length > 0 && clampedDelta > 0
      ? "warm"
      : "neutral";

  return {
    delta: clampedDelta,
    positiveHits,
    negativeHits,
    isSilence,
    mentionsMemory,
    tone,
  };
}

function pickLine(options: string[], seed: number): string {
  return options[Math.abs(seed) % options.length];
}

function simulateClientTurn(
  client: ClientPersona,
  request: SessionTurnRequest
): AITurnResponse {
  const analysis = analyzeTherapistTurn(
    request.message,
    client,
    request.priorSummaries.length > 0
  );
  const newTrustScore = clampTrust(request.currentTrustScore + analysis.delta);
  const unlockedTier = resolveTierLevel(newTrustScore);
  const turnSeed = request.history.length + request.sessionNumber * 3;
  const previousSummary =
    request.priorSummaries[request.priorSummaries.length - 1] ?? null;

  let emotionalState: EmotionalState = "neutral";
  if (analysis.tone === "harsh") {
    emotionalState = newTrustScore < 30 ? "distressed" : "tense";
    if (client.slug === "liam" && newTrustScore >= 20) {
      emotionalState = "tense";
    }
    if (analysis.negativeHits.includes("direct confrontation") && client.slug === "nethmi") {
      emotionalState = "distressed";
    }
  } else if (newTrustScore >= 75) {
    emotionalState = "open";
  } else if (newTrustScore >= 40) {
    emotionalState = analysis.tone === "warm" ? "open" : "neutral";
  } else if (analysis.tone === "warm") {
    emotionalState = "neutral";
  } else {
    emotionalState = "guarded";
  }

  let reply = "";

  if (client.slug === "nethmi") {
    if (analysis.tone === "harsh") {
      reply = pickLine(
        [
          "...I'm not trying to hide anything. Maybe I shouldn't have come in today if it sounds like I'm making excuses.",
          "It feels like you already decided what's wrong with me. It's really just exams and bad sleep.",
          "Please don't push me like that. I came here hoping for somewhere quiet to think, not to be interrogated.",
        ],
        turnSeed
      );
    } else if (analysis.mentionsMemory && previousSummary) {
      reply =
        unlockedTier >= 2
          ? "Thank you for remembering how heavy things felt last time. Since we spoke, I realized I still haven't told anyone on campus how alone I've been feeling."
          : "I'm honestly surprised you remembered what I said last time. Sleep was a bit steadier for two nights, though the exam pressure crept right back in.";
    } else if (unlockedTier === 3) {
      reply = pickLine(
        [
          "I haven't said this out loud since I moved to campus... when we lost my uncle last year, I left home anyway for exams. Part of me feels guilty every time I open a textbook.",
          "If I'm being real, failing these modules scares me because it would feel like all the grief and sacrifice my family carried was for nothing.",
          "Thank you for sitting with me without rushing. Carrying family grief while pretending everything is fine at university has been exhausting.",
        ],
        turnSeed
      );
    } else if (unlockedTier === 2) {
      reply = pickLine(
        [
          "Honestly, it isn't only the workload. I've been skipping study groups and eating alone because I'm terrified everyone else can see I'm falling behind.",
          "I keep thinking that if I fail this semester, I won't know how to face anyone. It feels isolating even when the lecture hall is full.",
          "When you put it gently like that... yes, I've been pulling away from friends because pretending I'm okay takes too much energy.",
        ],
        turnSeed
      );
    } else if (analysis.isSilence) {
      reply =
        "...Thank you for not jumping straight into advice. Usually I stare at my revision notes at 2 a.m. and my mind just loops until morning.";
    } else {
      reply = pickLine(
        [
          "It's mostly just exam stress, I think. I stay up late reviewing slides and then feel completely drained in tutorials.",
          "I'm getting maybe four hours of sleep before deadlines. I keep telling myself once this week passes things will settle down.",
          "Sorry, I'm probably overthinking normal university stress. Everything just feels louder late at night when I'm tired.",
        ],
        turnSeed
      );
    }
  } else {
    // Liam
    if (analysis.tone === "harsh") {
      reply = pickLine(
        [
          "Right, well, if it were as simple as following a quick checklist, I probably wouldn't be sitting in this chair.",
          "Look, I appreciate the enthusiasm, but don't hand me a canned solution before you actually know what my week looks like.",
          "Yeah, heard that one before. Maybe we stick to plain facts instead of telling me how to run my routine.",
        ],
        turnSeed
      );
    } else if (analysis.mentionsMemory && previousSummary) {
      reply =
        unlockedTier >= 2
          ? "Fair enough—you actually pay attention. Since last session, I noticed the irritability really spikes right after crowded warehouse shifts before I get home."
          : "Appreciate you keeping track from last time. Still a packed schedule, though I guess I didn't brush off the lack of sleep quite as fast this week.";
    } else if (unlockedTier === 3) {
      reply = pickLine(
        [
          "If I'm honest... it isn't just being tired. I lie awake checking the locks because I'm scared I'll slip up and fail to protect my family the way they count on me to.",
          "My kids think I've got everything handled. The part I never say out loud is how anxious I get thinking one mistake on my watch could hurt them.",
          "I respect that you never tried to rush me here. Holding down the role of protector twenty-four seven wears a guy down quietly.",
        ],
        turnSeed
      );
    } else if (unlockedTier === 2) {
      reply = pickLine(
        [
          "Okay, cutting the jokes for a minute—I still sit facing the door at restaurants. And I snap at home over small stuff when I haven't slept right.",
          "I'm running on edge most days. Every loud bang or sudden schedule change sets my shoulders straight up, and sleep comes in broken two-hour stretches.",
          "Irritability is probably the honest word for it. My partner notices it before I do, mostly because my mind doesn't know how to stand down after a shift.",
        ],
        turnSeed
      );
    } else if (analysis.isSilence) {
      reply =
        "...Appreciate the quiet. Most folks rush to fill the air. Truth is, juggling double shifts and two kids leaves me running pretty thin.";
    } else {
      reply = pickLine(
        [
          "Ha, mostly just busy—work's been relentless and the kids' schedule runs the house. Nothing a stronger pot of coffee doesn't usually handle.",
          "Hard to say. Long shifts, traffic, the usual grind. My partner thought checking in here couldn't hurt.",
          "Short answer? I'm just stretched thin. I handle things, keep moving, and figure sleep will catch up eventually.",
        ],
        turnSeed
      );
    }
  }

  const reasons: string[] = [];
  if (analysis.positiveHits.length > 0) {
    reasons.push(`Built rapport via ${analysis.positiveHits.join(", ")}.`);
  }
  if (analysis.negativeHits.length > 0) {
    reasons.push(`Reduced safety due to ${analysis.negativeHits.join(", ")}.`);
  }
  if (reasons.length === 0) {
    reasons.push("Neutral phrasing kept the exchange steady with minimal shift.");
  }

  const tierTransitionNote =
    unlockedTier > resolveTierLevel(request.currentTrustScore)
      ? ` Unlocked Tier ${unlockedTier} disclosure.`
      : unlockedTier < resolveTierLevel(request.currentTrustScore)
      ? ` Regressed to Tier ${unlockedTier} guarded boundary.`
      : ` Remained in Tier ${unlockedTier}.`;

  return {
    reply,
    trustDelta: analysis.delta,
    newTrustScore,
    emotionalState,
    unlockedTier,
    internalThought: `${reasons.join(" ")}${tierTransitionNote}`,
  };
}

/** Generate a single structured AI client turn (Gemini if configured, else deterministic simulator). */
export async function generateClientTurn(
  client: ClientPersona,
  request: SessionTurnRequest
): Promise<{ turn: AITurnResponse; provider: "gemini" | "simulated" }> {
  const systemPrompt = buildClientSystemPrompt(client, request);
  const recentHistory = request.history
    .slice(-10)
    .map((m) => `${m.role === "therapist" ? "Therapist" : client.name}: ${m.content}`)
    .join("\n");

  const fullPrompt = [
    systemPrompt,
    "",
    recentHistory ? `CONVERSATION SO FAR:\n${recentHistory}\n` : "",
    `Therapist: ${request.message}`,
  ]
    .filter(Boolean)
    .join("\n");

  const geminiJson = await callGeminiInteractions(fullPrompt, AI_TURN_JSON_SCHEMA);
  if (geminiJson) {
    return {
      turn: normalizeTurnResponse(geminiJson, request.currentTrustScore),
      provider: "gemini",
    };
  }

  return {
    turn: simulateClientTurn(client, request),
    provider: "simulated",
  };
}

/** Generate a concise Clinical Session Summary for cross-session memory persistence. */
export async function generateClinicalSummary(
  client: ClientPersona,
  request: SessionSummaryRequest
): Promise<{ summary: ClinicalSessionSummary; provider: "gemini" | "simulated" }> {
  const tierAtClose = getTierForTrustScore(client, request.endingTrustScore);
  const transcriptText = request.transcript
    .map((m) => `${m.role === "therapist" ? "Therapist" : client.name}: ${m.content}`)
    .join("\n");

  const prompt = [
    `Write a concise Clinical Session Summary for ${client.name} (Session ${request.sessionNumber}).`,
    `Trust moved from ${request.startingTrustScore} to ${request.endingTrustScore}/100 (Tier ${tierAtClose.level} - ${tierAtClose.label}).`,
    `Ending emotional state: ${request.endingEmotionalState}.`,
    "Summarize themes discussed and continuity notes to inject into the next appointment's system prompt.",
    "Do not invent facts absent from the transcript.",
    "",
    transcriptText || "(No dialogue recorded)",
  ].join("\n");

  const geminiJson = await callGeminiInteractions(prompt, SUMMARY_JSON_SCHEMA);

  let summaryText = "";
  let keyDisclosures: string[] = [];
  let provider: "gemini" | "simulated" = "simulated";

  if (
    geminiJson &&
    typeof geminiJson.summaryText === "string" &&
    Array.isArray(geminiJson.keyDisclosures)
  ) {
    summaryText = geminiJson.summaryText.trim();
    keyDisclosures = geminiJson.keyDisclosures
      .map((item) => String(item).trim())
      .filter(Boolean)
      .slice(0, 4);
    provider = "gemini";
  }

  if (!summaryText) {
    const clientTurns = request.transcript.filter((m) => m.role === "client");
    const trustChange = request.endingTrustScore - request.startingTrustScore;
    const trajectory =
      trustChange > 0
        ? `increased by +${trustChange} points`
        : trustChange < 0
        ? `decreased by ${trustChange} points`
        : "remained unchanged";

    const minutes = Math.max(1, Math.round(request.durationSeconds / 60));

    summaryText = `In Session ${request.sessionNumber} (~${minutes} min), ${client.name}'s trust ${trajectory} (from ${request.startingTrustScore} to ${request.endingTrustScore}/100), closing in a ${request.endingEmotionalState} state within Tier ${tierAtClose.level} (${tierAtClose.label}). ${
      tierAtClose.level === 3
        ? `The client opened up on core emotional material: ${tierAtClose.summary.toLowerCase()}`
        : tierAtClose.level === 2
        ? `Rapport reached partial disclosure: ${tierAtClose.summary.toLowerCase()} Continue steady pacing before inviting deeper core themes.`
        : `Dialogue stayed guarded on surface themes (${tierAtClose.summary.toLowerCase()}). Focus the next appointment on calm validation and unhurried pacing.`
    }`;

    keyDisclosures = [
      `Reached Tier ${tierAtClose.level} (${tierAtClose.label}): ${tierAtClose.summary}`,
      `Completed ${clientTurns.length} client turn${clientTurns.length === 1 ? "" : "s"} ending in "${request.endingEmotionalState}" state`,
      request.priorSummaries.length > 0
        ? `Continued longitudinal context from ${request.priorSummaries.length} prior session${request.priorSummaries.length === 1 ? "" : "s"}`
        : "Established initial intake baseline for future session memory",
    ];
  }

  return {
    provider,
    summary: {
      id: `sum-${request.appointmentId}-${Date.now()}`,
      appointmentId: request.appointmentId,
      clientId: request.clientId,
      sessionNumber: request.sessionNumber,
      summaryText,
      keyDisclosures,
      trustScoreAtClose: request.endingTrustScore,
      emotionalStateAtClose: request.endingEmotionalState,
      createdAt: new Date().toISOString(),
    },
  };
}
