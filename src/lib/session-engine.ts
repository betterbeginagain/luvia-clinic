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

  const toneInstruction = request.vocalTone
    ? `Trainee vocal delivery tone (from mic analysis): ${request.vocalTone}${
        request.vocalMetrics
          ? ` (${request.vocalMetrics.wordsPerMinute} wpm, ${request.vocalMetrics.pauseCount} pauses)`
          : ""
      }. React naturally to BOTH words and tone (calm/warm helps safety; rushed/raised increases guard).`
    : "";

  return [
    `You are roleplaying as ${client.name}, age ${client.age}, in Luvia Clinic.`,
    `Archetype: ${client.archetype}. Role: ${client.roleSummary}.`,
    `Intake background: ${client.intakeSummary}`,
    `Current session number: ${request.sessionNumber}.`,
    `Current trust score: ${request.currentTrustScore}/100 (Active tier: Tier ${activeTier.level} - ${activeTier.label}).`,
    `Current emotional state: ${request.currentEmotionalState}.`,
    toneInstruction,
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
  isHarshDiagnostic: boolean;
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
    lower.includes("[silence]") ||
    lower.includes("take your time") ||
    lower.includes("no rush") ||
    lower.includes("whenever you're ready") ||
    lower.includes("whenever you are ready") ||
    lower.includes("quiet moment");

  const hasOpenQuestion =
    lower.includes("what ") ||
    lower.includes("how ") ||
    lower.includes("tell me more") ||
    lower.includes("could you share") ||
    lower.includes("what feels") ||
    lower.includes("what has been") ||
    lower.includes("walk me through") ||
    lower.includes("what's been");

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
    lower.includes("valid") ||
    lower.includes("must be") ||
    lower.includes("here with you");

  const hasBoundaries =
    lower.includes("confidential") ||
    lower.includes("safe space") ||
    lower.includes("your pace") ||
    lower.includes("you decide") ||
    lower.includes("up to you") ||
    lower.includes("no pressure") ||
    lower.includes("boundary") ||
    lower.includes("boundaries") ||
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

  // Stigmatizing, diagnostic, or directive medication language
  const harshDiagnosticPatterns = [
    "mental issue",
    "mental illness",
    "mental problem",
    "mental disorder",
    "mentally ill",
    "take drugs",
    "take meds",
    "take pills",
    "medication",
    "antidepressant",
    "prescription",
    "crazy",
    "insane",
    "psycho",
    "broken",
    "wrong with you",
    "diagnos",
    "weak",
    "lazy",
    "drama",
    "attention seeking",
    "just get over",
    "get over it",
    "snap out",
    "toughen up",
    "man up",
    "shut up",
    "stupid",
    "useless",
    "weird",
    "pathetic",
  ];
  const isHarshDiagnostic = harshDiagnosticPatterns.some((p) =>
    lower.includes(p)
  );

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
    lower.includes("just sleep") ||
    lower.includes("easy solution") ||
    lower.includes("what you have to do") ||
    lower.includes("just do ");

  const hasDismissal =
    lower.includes("not a big deal") ||
    lower.includes("overreacting") ||
    lower.includes("calm down") ||
    lower.includes("everyone deals with") ||
    lower.includes("move on") ||
    lower.includes("stop worrying") ||
    lower.includes("not that bad") ||
    lower.includes("fine");

  let delta = 0;

  if (isHarshDiagnostic) {
    delta -= 14;
    negativeHits.push("harsh, stigmatizing, or directive diagnostic language");
  }
  if (hasConfrontation) {
    delta += client.slug === "nethmi" ? -12 : -8;
    negativeHits.push("direct confrontation");
  }
  if (hasRushedAdvice) {
    delta += client.slug === "liam" ? -11 : -6;
    negativeHits.push("rushed or prescriptive advice");
  }
  if (hasDismissal && !hasValidation) {
    delta -= 9;
    negativeHits.push("minimizing client experience");
  }

  // Only credit positive signals when message is not harsh/diagnostic
  if (!isHarshDiagnostic) {
    if (hasValidation) {
      delta += client.slug === "nethmi" ? 7 : 5;
      positiveHits.push("warm validation");
    }
    if (hasOpenQuestion && !hasConfrontation) {
      delta += client.slug === "nethmi" ? 5 : 4;
      positiveHits.push("open-ended inquiry");
    }
    if (isSilence) {
      delta += client.slug === "liam" ? 8 : 5;
      positiveHits.push("unhurried pacing & silence");
    }
    if (hasBoundaries) {
      delta += client.slug === "liam" ? 8 : 4;
      positiveHits.push("clear, respectful boundaries");
    }
    if (mentionsMemory) {
      delta += 6;
      positiveHits.push("continuity with prior session memory");
    }
  }

  // Neutral filler receives strictly 0 delta (no artificial +3 boost).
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
    isHarshDiagnostic,
    mentionsMemory,
    tone,
  };
}

function pickUniqueLine(
  options: string[],
  seed: number,
  usedReplies: ReadonlySet<string>
): string {
  const unused = options.filter((line) => !usedReplies.has(line.trim()));
  if (unused.length > 0) {
    return unused[Math.abs(seed) % unused.length];
  }
  // If every candidate line has already been used in this session, add a quiet variation
  const base = options[Math.abs(seed) % options.length];
  const suffixes = [
    " That's honestly all I have words for right now.",
    " I'm still sitting with it.",
    " Sorry if that repeats myself a bit.",
    " I'm trying to stay steady with it.",
  ];
  return `${base}${suffixes[Math.abs(seed) % suffixes.length]}`;
}

function simulateClientTurn(
  client: ClientPersona,
  request: SessionTurnRequest
): AITurnResponse {
  // Handle optional "Let client start" anxious/urgent opener cleanly
  if (request.message.trim() === "[Let client start the session]") {
    const openingLine =
      request.priorSummaries.length > 0
        ? client.slug === "nethmi"
          ? "Hi... I hope it's okay if I jump right in. I kept replaying what we talked about last time all week."
          : "Look, before we get into small talk—it's been a rough week since last session and sleep barely happened."
        : client.slug === "nethmi"
        ? "Hi... sorry to rush in, I just couldn't stop shaking before class today and didn't know where else to go."
        : "Sorry to jump straight in, my head's been spinning since last night's shift and I figured I'd better say it before I talk myself out of it.";

    return {
      reply: openingLine,
      trustDelta: 0,
      newTrustScore: request.currentTrustScore,
      emotionalState: client.slug === "nethmi" ? "tense" : "guarded",
      unlockedTier: resolveTierLevel(request.currentTrustScore),
      internalThought: "Client initiated the session due to urgency/anxiety.",
    };
  }

  const analysis = analyzeTherapistTurn(
    request.message,
    client,
    request.priorSummaries.length > 0
  );

  // Layer in trainee live vocal tone when spoken through microphone
  let vocalDelta = 0;
  let vocalNote = "";
  if (request.vocalTone === "raised") {
    vocalDelta = -7;
    vocalNote = "Raised/harsh vocal delivery lowered perceived safety.";
    analysis.negativeHits.push("raised vocal tone");
  } else if (request.vocalTone === "rushed") {
    vocalDelta = client.slug === "liam" ? -5 : -4;
    vocalNote = "Rushed speaking pace felt pressured.";
    analysis.negativeHits.push("rushed vocal pace");
  } else if (request.vocalTone === "warm") {
    vocalDelta = client.slug === "nethmi" ? 4 : 3;
    vocalNote = "Warm vocal tone reinforced safety.";
    analysis.positiveHits.push("warm vocal delivery");
  } else if (request.vocalTone === "calm") {
    vocalDelta = client.slug === "liam" ? 4 : 3;
    vocalNote = "Calm vocal cadence supported regulation.";
    analysis.positiveHits.push("calm vocal delivery");
  }

  const combinedDelta = clampDelta(analysis.delta + vocalDelta);
  const newTrustScore = clampTrust(request.currentTrustScore + combinedDelta);
  const unlockedTier = resolveTierLevel(newTrustScore);
  const effectiveTone: ClinicalSignalAnalysis["tone"] =
    combinedDelta < 0
      ? "harsh"
      : combinedDelta > 0
      ? "warm"
      : "neutral";
  const turnSeed = request.history.length + request.sessionNumber * 3 + request.message.length;
  const usedReplies = new Set(
    request.history
      .filter((m) => m.role === "client")
      .map((m) => m.content.trim())
  );
  const previousSummary =
    request.priorSummaries[request.priorSummaries.length - 1] ?? null;

  let emotionalState: EmotionalState = "neutral";
  if (effectiveTone === "harsh") {
    emotionalState =
      analysis.isHarshDiagnostic ||
      request.vocalTone === "raised" ||
      (analysis.negativeHits.includes("direct confrontation") && client.slug === "nethmi")
        ? "distressed"
        : newTrustScore < 30
        ? "distressed"
        : "tense";
    if (client.slug === "liam" && !analysis.isHarshDiagnostic && request.vocalTone !== "raised" && newTrustScore >= 20) {
      emotionalState = "tense";
    }
  } else if (newTrustScore >= 75) {
    emotionalState = "open";
  } else if (newTrustScore >= 40) {
    emotionalState = effectiveTone === "warm" ? "open" : "neutral";
  } else if (effectiveTone === "warm") {
    emotionalState = "neutral";
  } else {
    emotionalState = "guarded";
  }

  let reply = "";

  if (client.slug === "nethmi") {
    if (analysis.isHarshDiagnostic) {
      reply = pickUniqueLine(
        [
          "Wait... hearing it put like that makes me want to shut down. I didn't come in to be labeled or told to just take medication.",
          "That felt really harsh. I'm not broken—I'm overwhelmed and exhausted, and now I feel even more alone saying anything.",
          "...Okay, maybe this was a mistake. Calling it a 'mental issue' or jumping straight to drugs doesn't feel safe to me at all.",
          "I just wanted someone to listen before throwing labels or prescriptions at me. Can we slow down?",
        ],
        turnSeed,
        usedReplies
      );
    } else if (effectiveTone === "harsh") {
      reply = pickUniqueLine(
        [
          "...I'm not trying to hide anything. Maybe I shouldn't have come in today if it sounds like I'm making excuses.",
          "It feels like you already decided what's wrong with me. It's really just exams and bad sleep.",
          "Please don't push me like that. I came here hoping for somewhere quiet to think, not to be interrogated.",
          "I go blank when I feel pressured like this. I'd rather step back for a second.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (effectiveTone === "neutral") {
      reply = pickUniqueLine(
        [
          "Yeah... I'm not really sure what else to add right now.",
          "Mhm. It's just been a long stretch with deadlines piling up.",
          "I guess I'm still figuring out what feels worth bringing up here.",
          "Right. Most days just blur together between lectures and late nights.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (analysis.mentionsMemory && previousSummary) {
      reply = pickUniqueLine(
        unlockedTier >= 2
          ? [
              "Thank you for remembering how heavy things felt last time. Since we spoke, I realized I still haven't told anyone on campus how alone I've been feeling.",
              "You really held onto what I shared before. Honestly, the fear of falling behind hasn't eased much this week.",
            ]
          : [
              "I'm honestly surprised you remembered what I said last time. Sleep was a bit steadier for two nights, though the exam pressure crept right back in.",
              "It helps that I don't have to start completely from zero today. Mostly the same fatigue, just quieter knowing you remembered.",
            ],
        turnSeed,
        usedReplies
      );
    } else if (unlockedTier === 3) {
      reply = pickUniqueLine(
        [
          "I haven't said this out loud since I moved to campus... when we lost my uncle last year, I left home anyway for exams. Part of me feels guilty every time I open a textbook.",
          "If I'm being real, failing these modules scares me because it would feel like all the grief and sacrifice my family carried was for nothing.",
          "Thank you for sitting with me without rushing. Carrying family grief while pretending everything is fine at university has been exhausting.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (unlockedTier === 2) {
      reply = pickUniqueLine(
        [
          "Honestly, it isn't only the workload. I've been skipping study groups and eating alone because I'm terrified everyone else can see I'm falling behind.",
          "I keep thinking that if I fail this semester, I won't know how to face anyone. It feels isolating even when the lecture hall is full.",
          "When you put it gently like that... yes, I've been pulling away from friends because pretending I'm okay takes too much energy.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (analysis.isSilence) {
      reply = pickUniqueLine(
        [
          "...Thank you for not jumping straight into advice. Usually I stare at my revision notes at 2 a.m. and my mind just loops until morning.",
          "The quiet feels nice, actually. Most days I'm bracing for the next question or deadline.",
        ],
        turnSeed,
        usedReplies
      );
    } else {
      reply = pickUniqueLine(
        [
          "It's mostly just exam stress, I think. I stay up late reviewing slides and then feel completely drained in tutorials.",
          "I'm getting maybe four hours of sleep before deadlines. I keep telling myself once this week passes things will settle down.",
          "Sorry, I'm probably overthinking normal university stress. Everything just feels louder late at night when I'm tired.",
          "I tell myself to just study harder, even when my eyes won't focus anymore.",
        ],
        turnSeed,
        usedReplies
      );
    }
  } else {
    // Liam
    if (analysis.isHarshDiagnostic) {
      reply = pickUniqueLine(
        [
          "Easy there. Throwing labels like that or telling me to just take pills isn't how you earn trust in this room.",
          "I walked in expecting a grounded conversation, not someone writing me off as broken or pushing drugs.",
          "Yeah, no thanks. I've had enough people jump straight to labels without listening for five minutes.",
          "If your answer is just slapping a label on it and handing over meds, we're going to hit a wall fast.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (effectiveTone === "harsh") {
      reply = pickUniqueLine(
        [
          "Right, well, if it were as simple as following a quick checklist, I probably wouldn't be sitting in this chair.",
          "Look, I appreciate the enthusiasm, but don't hand me a canned solution before you actually know what my week looks like.",
          "Yeah, heard that one before. Maybe we stick to plain facts instead of telling me how to run my routine.",
          "No offense, but quick fixes from outside the arena rarely hold up at 6 a.m.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (effectiveTone === "neutral") {
      reply = pickUniqueLine(
        [
          "Sure. Not much else to report on that front.",
          "Yeah, pretty much the same routine as last week.",
          "Okay. What specifically did you want to look at?",
          "Right. I just keep my head down and get through the shifts.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (analysis.mentionsMemory && previousSummary) {
      reply = pickUniqueLine(
        unlockedTier >= 2
          ? [
              "Fair enough—you actually pay attention. Since last session, I noticed the irritability really spikes right after crowded warehouse shifts before I get home.",
              "Appreciate you remembering that. Sleep stayed rough, and my patience at home felt pretty thin by Thursday.",
            ]
          : [
              "Appreciate you keeping track from last time. Still a packed schedule, though I guess I didn't brush off the lack of sleep quite as fast this week.",
              "Good memory. Nothing dramatic changed, just been noticing the grind a bit more.",
            ],
        turnSeed,
        usedReplies
      );
    } else if (unlockedTier === 3) {
      reply = pickUniqueLine(
        [
          "If I'm honest... it isn't just being tired. I lie awake checking the locks because I'm scared I'll slip up and fail to protect my family the way they count on me to.",
          "My kids think I've got everything handled. The part I never say out loud is how anxious I get thinking one mistake on my watch could hurt them.",
          "I respect that you never tried to rush me here. Holding down the role of protector twenty-four seven wears a guy down quietly.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (unlockedTier === 2) {
      reply = pickUniqueLine(
        [
          "Okay, cutting the jokes for a minute—I still sit facing the door at restaurants. And I snap at home over small stuff when I haven't slept right.",
          "I'm running on edge most days. Every loud bang or sudden schedule change sets my shoulders straight up, and sleep comes in broken two-hour stretches.",
          "Irritability is probably the honest word for it. My partner notices it before I do, mostly because my mind doesn't know how to stand down after a shift.",
        ],
        turnSeed,
        usedReplies
      );
    } else if (analysis.isSilence) {
      reply = pickUniqueLine(
        [
          "...Appreciate the quiet. Most folks rush to fill the air. Truth is, juggling double shifts and two kids leaves me running pretty thin.",
          "Good silence is rare. Makes it easier not to jump straight to a joke.",
        ],
        turnSeed,
        usedReplies
      );
    } else {
      reply = pickUniqueLine(
        [
          "Ha, mostly just busy—work's been relentless and the kids' schedule runs the house. Nothing a stronger pot of coffee doesn't usually handle.",
          "Hard to say. Long shifts, traffic, the usual grind. My partner thought checking in here couldn't hurt.",
          "Short answer? I'm just stretched thin. I handle things, keep moving, and figure sleep will catch up eventually.",
          "Probably just normal tired. Plenty of folks carry more than I do.",
        ],
        turnSeed,
        usedReplies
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
    trustDelta: combinedDelta,
    newTrustScore,
    emotionalState,
    unlockedTier,
    internalThought: `${reasons.join(" ")}${vocalNote ? ` ${vocalNote}` : ""}${tierTransitionNote}`,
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
