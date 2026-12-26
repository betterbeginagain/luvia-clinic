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
/** Fast, high-quota Flash-Lite model recommended for structured JSON turns. */
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const LLM_TIMEOUT_MS = 12_000;

export type FallbackReason =
  | "guest"
  | "no_key"
  | "rate_limit"
  | "timeout"
  | "error";

export interface GenerationOptions {
  /** Set false for Guest Preview sessions so they never consume LLM API quota. */
  allowLiveLlm?: boolean;
}

const AI_TURN_JSON_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description:
        "Natural, in-character spoken reply from the client (1-4 sentences).",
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
      description:
        "2-4 short bullet items capturing what the client actually shared.",
    },
  },
  required: ["summaryText", "keyDisclosures"],
};

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "have", "has", "had", "you",
  "your", "yours", "are", "was", "were", "been", "being", "from", "into",
  "about", "what", "when", "where", "which", "while", "who", "whom", "why",
  "how", "could", "would", "should", "shall", "can", "will", "just", "very",
  "really", "maybe", "might", "also", "then", "than", "them", "they", "their",
  "there", "here", "some", "more", "most", "much", "many", "only", "even",
  "like", "feel", "feels", "feeling", "felt", "think", "thought", "know",
  "want", "wanted", "need", "needs", "make", "makes", "made", "take", "takes",
  "tell", "told", "said", "says", "saying", "talk", "talking", "share",
  "sharing", "something", "anything", "nothing", "everything", "today", "okay",
  "yeah", "sure", "good", "well", "right", "time", "going", "been", "doing",
  "does", "didn", "don", "isn", "aren", "won", "wouldn", "couldn", "shouldn",
  "let", "our", "but", "not", "all", "out", "now", "any", "its", "it's",
  "you're", "i'm", "we're", "that's", "sounds", "seems", "looks", "kind",
  "sort", "bit", "little", "lot", "please", "thank", "thanks", "hello", "hey",
]);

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

  const stateCandidate = String(
    raw.emotionalState ?? "guarded"
  ) as EmotionalState;
  const emotionalState: EmotionalState = VALID_EMOTIONAL_STATES.has(
    stateCandidate
  )
    ? stateCandidate
    : "guarded";

  const unlockedTier = resolveTierLevel(newTrustScore);

  const internalThought =
    typeof raw.internalThought === "string" &&
    raw.internalThought.trim().length > 0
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
    positiveTriggers || "- Warm validation, open-ended questions, calm pacing",
    "",
    "TRUST-LOWERING TRIGGERS:",
    negativeTriggers || "- Harsh labels, premature advice, rushing or confrontation",
    "",
    "Respond directly to what the trainee actually said in 1-4 concise, natural sentences.",
    "Never break character, never repeat previous replies, and never mention trust scores or tiers in `reply`.",
    "Return ONLY valid JSON matching the requested schema.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

function extractInteractionJson(
  payload: unknown
): Record<string, unknown> | null {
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

  // Strip optional markdown code fences if a model wraps JSON
  const cleaned = textCandidate
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

type GeminiCallResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; reason: Exclude<FallbackReason, "guest"> };

async function callGeminiInteractions(
  prompt: string,
  schema: Record<string, unknown>
): Promise<GeminiCallResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, reason: "no_key" };
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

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
      signal: controller.signal,
    });

    if (response.status === 429) {
      console.warn("[session-engine] Gemini 429 rate limit; using local fallback.");
      return { ok: false, reason: "rate_limit" };
    }

    if (!response.ok) {
      console.warn(
        `[session-engine] Gemini HTTP ${response.status}; using local fallback.`
      );
      return { ok: false, reason: "error" };
    }

    const data: unknown = await response.json();
    const parsed = extractInteractionJson(data);
    if (!parsed) {
      console.warn("[session-engine] Gemini returned unparseable JSON; using local fallback.");
      return { ok: false, reason: "error" };
    }

    return { ok: true, data: parsed };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.message.toLowerCase().includes("abort"));
    if (isAbort) {
      console.warn("[session-engine] Gemini request timed out; using local fallback.");
      return { ok: false, reason: "timeout" };
    }
    console.warn("[session-engine] Gemini request failed; using local fallback.");
    return { ok: false, reason: "error" };
  } finally {
    clearTimeout(timeout);
  }
}

type TopicKey =
  | "greeting"
  | "sleep"
  | "exams"
  | "family"
  | "work"
  | "isolation"
  | "grief"
  | "stress"
  | "anger"
  | "general";

interface ClinicalSignalAnalysis {
  delta: number;
  positiveHits: string[];
  negativeHits: string[];
  isSilence: boolean;
  isGreeting: boolean;
  isHarshDiagnostic: boolean;
  isOpenQuestion: boolean;
  isClosedQuestion: boolean;
  isPrematureAdvice: boolean;
  hasEmpathy: boolean;
  mentionsMemory: boolean;
  topic: TopicKey;
  reflectedWords: string[];
  tone: "warm" | "neutral" | "harsh";
}

function extractKeywords(message: string): string[] {
  const words = message
    .toLowerCase()
    .replace(/[^a-z'\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

  return Array.from(new Set(words)).slice(0, 3);
}

function detectTopic(lower: string): TopicKey {
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|welcome)\b/.test(lower) && lower.split(/\s+/).length <= 8) {
    return "greeting";
  }
  if (/(sleep|insomnia|awake|night|tired|exhaust|fatigue|rest|bed|dream|nap)/.test(lower)) {
    return "sleep";
  }
  if (/(exam|study|studies|class|lecture|course|deadline|grade|fail|university|campus|tutorial|school|module|revision)/.test(lower)) {
    return "exams";
  }
  if (/(grief|loss|lost|died|death|uncle|funeral|guilt|regret|sacrifice)/.test(lower)) {
    return "grief";
  }
  if (/(family|parent|parents|kid|kids|child|children|son|daughter|partner|wife|husband|home|protect|house)/.test(lower)) {
    return "family";
  }
  if (/(work|shift|shifts|job|boss|warehouse|schedule|career|busy|grind|office|overtime)/.test(lower)) {
    return "work";
  }
  if (/(alone|lonely|isolated|isolation|friend|friends|group|withdraw|avoid|hide|nobody)/.test(lower)) {
    return "isolation";
  }
  if (/(angry|anger|irritab|snap|temper|frustrat|annoy|edge|on edge)/.test(lower)) {
    return "anger";
  }
  if (/(stress|anxiet|anxious|worry|worried|panic|overwhelm|pressure|scared|afraid|fear|tense|shak)/.test(lower)) {
    return "stress";
  }
  return "general";
}

function analyzeTherapistTurn(
  message: string,
  client: ClientPersona,
  hasPriorMemory: boolean
): ClinicalSignalAnalysis {
  const lower = message.toLowerCase().trim();
  const positiveHits: string[] = [];
  const negativeHits: string[] = [];

  const topic = detectTopic(lower);
  const reflectedWords = extractKeywords(message);
  const isGreeting = topic === "greeting";

  const isSilence =
    lower.includes("[allow unhurried silence]") ||
    lower.includes("[silence]") ||
    /(take your time|no rush|whenever you(?:'re| are) ready|quiet moment|sit with that)/.test(
      lower
    );

  const hasQuestionMark = lower.includes("?");
  const hasOpenStem =
    /(?:^|[.!?]\s*|\s)(what|how|tell me|walk me through|describe|could you share|in what way|say more|help me understand)\b/.test(
      lower
    );
  const hasClosedStem =
    /(?:^|[.!?]\s*)(do you|did you|are you|were you|is it|was it|is there|are there|have you|has it|can you|could you|will you|would you|does )\b/.test(
      lower
    );

  const isOpenQuestion = hasOpenStem && (hasQuestionMark || lower.includes("tell me") || lower.includes("walk me through") || lower.includes("describe"));
  const isClosedQuestion = hasQuestionMark && hasClosedStem && !isOpenQuestion;

  const hasEmpathy =
    /(sounds|makes sense|understand|must be|heavy|exhausting|tough|difficult|hard|overwhelming|lonely|scary|appreciate|thank you for sharing|fair to feel|valid|here with you|hear you|glad you came|welcome)/.test(
      lower
    );

  const hasBoundaries =
    /(confidential|safe space|your pace|you decide|up to you|no pressure|boundar|structure|50 minutes|privacy)/.test(
      lower
    );

  const mentionsMemory =
    hasPriorMemory &&
    /(last time|last session|previous|remember|you mentioned before|since we last met|follow up)/.test(
      lower
    );

  const isHarshDiagnostic =
    /(mental issue|mental illness|mental problem|mental disorder|mentally ill|take drugs|take meds|take pills|medication|antidepressant|prescription|crazy|insane|psycho|broken|wrong with you|diagnos|weak|lazy|drama|attention seeking|just get over|get over it|snap out|toughen up|man up|shut up|stupid|useless|weird|pathetic)/.test(
      lower
    );

  const hasConfrontation =
    /(you(?:'re| are) lying|be honest|stop hiding|you(?:'re| are) avoiding|why won't you|admit it|clearly there's more|stop deflecting|just tell me)/.test(
      lower
    );

  const isPrematureAdvice =
    /(you should|you need to|just try|have you tried|why don't you|simply |just sleep|easy solution|what you have to do|just do |all you have to|make sure you|best thing is|fix it)/.test(
      lower
    );

  const hasDismissal =
    /(not a big deal|overreacting|calm down|everyone deals with|move on|stop worrying|not that bad|you(?:'re| are) fine)/.test(
      lower
    );

  let delta = 0;

  if (isHarshDiagnostic) {
    delta -= 14;
    negativeHits.push("harsh diagnostic/stigmatizing language");
  }
  if (hasConfrontation) {
    delta += client.slug === "nethmi" ? -12 : -8;
    negativeHits.push("direct confrontation");
  }
  if (isPrematureAdvice) {
    delta += client.slug === "liam" ? -10 : -6;
    negativeHits.push("premature advice");
  }
  if (hasDismissal && !hasEmpathy) {
    delta -= 9;
    negativeHits.push("minimizing client experience");
  }

  if (!isHarshDiagnostic) {
    if (hasEmpathy) {
      delta += client.slug === "nethmi" ? 7 : 5;
      positiveHits.push("empathy & validation");
    }
    if (isOpenQuestion && !hasConfrontation) {
      delta += client.slug === "nethmi" ? 5 : 4;
      positiveHits.push("open-ended question");
    } else if (isClosedQuestion && !hasEmpathy) {
      delta -= 1;
      negativeHits.push("closed yes/no question");
    }
    if (isSilence) {
      delta += client.slug === "liam" ? 8 : 5;
      positiveHits.push("unhurried silence & pacing");
    }
    if (hasBoundaries) {
      delta += client.slug === "liam" ? 8 : 4;
      positiveHits.push("clear boundaries");
    }
    if (mentionsMemory) {
      delta += 6;
      positiveHits.push("prior session continuity");
    }
    if (isGreeting && delta === 0 && hasEmpathy) {
      delta += 3;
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
    isGreeting,
    isHarshDiagnostic,
    isOpenQuestion,
    isClosedQuestion,
    isPrematureAdvice,
    hasEmpathy,
    mentionsMemory,
    topic,
    reflectedWords,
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
  const base = options[Math.abs(seed) % options.length];
  const suffixes = [
    " I'm still trying to make sense of it.",
    " That's about as plainly as I can put it right now.",
    " Sorry if I'm circling back to it.",
  ];
  return `${base}${suffixes[Math.abs(seed) % suffixes.length]}`;
}

function buildTopicReply(
  client: ClientPersona,
  analysis: ClinicalSignalAnalysis,
  unlockedTier: DisclosureTierLevel,
  seed: number,
  usedReplies: ReadonlySet<string>
): string {
  const echo = analysis.reflectedWords[0];
  const echoPhrase = echo ? `the "${echo}" part` : "that";
  const isNethmi = client.slug === "nethmi";
  const isLiam = client.slug === "liam";

  // 1. Harsh diagnostic or stigmatizing statements
  if (analysis.isHarshDiagnostic) {
    return pickUniqueLine(
      isNethmi
        ? [
            `Hearing you bring up ${echoPhrase} like that makes me want to shut down. I'm exhausted—not broken.`,
            "Jumping straight to labels or pills doesn't feel safe to me. I just needed someone to listen first.",
            "Maybe this was a mistake... calling it a mental issue makes me feel even more alone saying anything.",
          ]
        : [
            `Easy there. Calling it ${echoPhrase} or jumping straight to meds isn't how you earn trust here.`,
            "I came in for a grounded conversation, not someone slapping a label on me after two minutes.",
            "If the answer is just telling me to take something and move on, we're going to hit a wall fast.",
          ],
      seed,
      usedReplies
    );
  }

  // 2. Premature advice
  if (analysis.isPrematureAdvice) {
    return pickUniqueLine(
      isNethmi
        ? [
            `I know you're trying to help with ${echoPhrase}, I've just tried checklists before and my head still spins at night.`,
            "When I get told what I should do right away, I just feel guilty that I can't follow through cleanly.",
            "Could we pause before fixing anything? Saying it out loud is already taking a lot of energy.",
          ]
        : [
            `If fixing ${echoPhrase} were just a checklist, I wouldn't be sitting in this chair.`,
            "Appreciate the effort, but quick advice doesn't hold up when you're running on four hours of sleep.",
            "Don't hand me a solution before you've actually heard what the week looks like.",
          ],
      seed,
      usedReplies
    );
  }

  // 3. Direct confrontation / raised vocal tone
  if (analysis.tone === "harsh") {
    return pickUniqueLine(
      isNethmi
        ? [
            `Please slow down... when you press me on ${echoPhrase}, I completely blank out.`,
            "It feels like you already decided I'm holding something back. Can we take a breath?",
            "I didn't come in to feel interrogated. I'm just tired.",
          ]
        : [
            `Dial it back a notch. Pressing me on ${echoPhrase} just makes me shut the door.`,
            "Look, I'm here on my own time—let's keep the tone steady and stick to plain facts.",
            "You're coming in hot. That doesn't make it easier to talk straight.",
          ],
      seed,
      usedReplies
    );
  }

  // 4. Greeting when trainee opens the session
  if (analysis.isGreeting) {
    return pickUniqueLine(
      isNethmi
        ? [
            "Hi... thanks for welcoming me in. Campus wellness suggested I come by because of exams and sleep.",
            "Hello. Sorry if I'm a little quiet—just trying to figure out where to start.",
          ]
        : [
            "Afternoon. My partner encouraged me to book this. Mostly just stretched thin lately.",
            "Hey—thanks for seeing me. Let's see how this goes.",
          ],
      seed,
      usedReplies
    );
  }

  // 5. Unhurried silence
  if (analysis.isSilence) {
    return pickUniqueLine(
      isNethmi
        ? [
            "...Thanks for giving me space instead of rushing. Late nights before deadlines are usually when everything feels loudest.",
            "The quiet helps. I'm used to bracing for the next question.",
          ]
        : [
            "...Appreciate the quiet. Most folks rush straight to filling the air.",
            "Good silence is rare. Truth is, juggling double shifts and home leaves me running thin.",
          ],
      seed,
      usedReplies
    );
  }

  // 6. Closed yes/no question without empathy
  if (analysis.isClosedQuestion && !analysis.hasEmpathy) {
    return pickUniqueLine(
      isNethmi
        ? [
            echo ? `About ${echo}... I guess sometimes, yeah. Mostly just depends on the week.` : "Sort of, yeah. Hard to explain with a simple yes or no.",
            "Maybe a little. I usually just brush it off until the deadline passes.",
          ]
        : [
            echo ? `${echo.charAt(0).toUpperCase() + echo.slice(1)}? Depends on the day. Mostly I just handle it.` : "Yeah, I guess. Doesn't change what needs doing tomorrow.",
            "Short answer is sometimes. Not sure that tells you much though.",
          ],
      seed,
      usedReplies
    );
  }

  // 7. Topic-aware dynamic replies anchored to what the trainee actually said
  if (isNethmi) {
    if (analysis.topic === "grief" && unlockedTier === 3) {
      return pickUniqueLine(
        [
          "I haven't said this out loud since moving to campus... losing my uncle last year left me carrying guilt every time I open a textbook.",
          "It feels scary admitting that family grief sits right underneath every exam I take.",
        ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "isolation" && unlockedTier >= 2) {
      return pickUniqueLine(
        [
          "Honestly, I've been skipping study groups and eating alone because I'm terrified people will see I'm falling behind.",
          "Even in a packed lecture hall, pretending I'm holding it together feels really isolating.",
        ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "sleep") {
      return pickUniqueLine(
        [
          "Most nights I lie staring at revision slides until 2 or 3 a.m. and wake up drained before tutorials.",
          "Getting maybe four hours before deadlines leaves everything feeling heavier the next day.",
        ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "exams") {
      return pickUniqueLine(
        unlockedTier >= 2
          ? [
              "It's not just the coursework—I keep panicking that failing a module would disappoint everyone who sacrificed for me to be here.",
              "Every deadline makes me feel like an imposter trying to catch up.",
            ]
          : [
              "It's mostly exam load right now. I review the same chapter three times and nothing sticks.",
              "Deadlines keep stacking up and I tell myself I just need to push harder.",
            ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "family" && unlockedTier >= 2) {
      return pickUniqueLine(
        [
          unlockedTier === 3
            ? "Leaving home after what my family went through still makes me feel guilty whenever things get hard here."
            : "I don't tell my family how stressed I am because I hate adding worry to their plate.",
          "Home feels far away when I'm barely holding university together.",
        ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "stress") {
      return pickUniqueLine(
        [
          `When you ask about ${echoPhrase}... it mostly hits late at night when everything gets quiet.`,
          "The pressure builds quietly until I can't focus on a single paragraph.",
        ],
        seed,
        usedReplies
      );
    }
    if (echo && analysis.tone === "warm") {
      return pickUniqueLine(
        unlockedTier >= 2
          ? [
              `It helps that you noticed ${echoPhrase}. Lately I've mostly been keeping that to myself so nobody sees me slipping.`,
              `Yeah... ${echoPhrase} hits closer than I usually admit. Feeling isolated makes every week heavier.`,
            ]
          : [
              `Thanks for asking gently about ${echoPhrase}. Right now it mostly shows up as exhaustion and rough sleep.`,
              `With ${echoPhrase}, I keep telling myself it'll calm down once this exam block finishes.`,
            ],
        seed,
        usedReplies
      );
    }
  } else if (isLiam) {
    if (analysis.topic === "family" && unlockedTier === 3) {
      return pickUniqueLine(
        [
          "Truth is, I lie awake checking the locks because I'm terrified I'll slip up and fail to protect my family.",
          "My kids think I've got everything handled. The part I never voice is how anxious I get thinking one mistake could hurt them.",
        ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "anger" && unlockedTier >= 2) {
      return pickUniqueLine(
        [
          "Irritability is the honest word. I snap over small stuff at home because my mind never fully stands down after a shift.",
          "My partner spots the tension before I do—my shoulders just stay locked halfway up.",
        ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "sleep") {
      return pickUniqueLine(
        unlockedTier >= 2
          ? [
              "Sleep comes in broken two-hour stretches. Every odd noise outside puts me right back on alert.",
              "I run on edge half the night and then wonder why my patience disappears by noon.",
            ]
          : [
              "Sleep's been patchy, sure. Coffee and habit usually drag me through morning shifts.",
              "Four or five hours most nights—figured it's just part of raising two kids and working full-time.",
            ],
        seed,
        usedReplies
      );
    }
    if (analysis.topic === "work") {
      return pickUniqueLine(
        [
          "Warehouse shifts run nonstop, then I'm straight into family logistics. Hard to find an off switch.",
          "Busy is the easy explanation. Most days I just keep moving so I don't have to sit with it.",
        ],
        seed,
        usedReplies
      );
    }
    if (echo && analysis.tone === "warm") {
      return pickUniqueLine(
        unlockedTier >= 2
          ? [
              `Fair question about ${echoPhrase}. Once you stop rushing past it, yeah—being constantly on guard wears you down.`,
              `Appreciate how you put ${echoPhrase}. I still sit facing the door without even thinking about it.`,
            ]
          : [
              `Respect that you actually asked about ${echoPhrase} without lecturing. Mostly just stretched thin between shifts and home.`,
              `With ${echoPhrase}, I usually shrug it off with a joke, though I guess it's been building lately.`,
            ],
        seed,
        usedReplies
      );
    }
  } else {
    // Dynamic admin-created client persona
    const tier = client.disclosureTiers[unlockedTier - 1] ?? client.disclosureTiers[0];
    if (echo && analysis.tone === "warm") {
      return pickUniqueLine(
        [
          `I appreciate how calmly you brought up ${echoPhrase}. ${tier.summary}`,
          `Talking about ${echoPhrase} feels a bit easier when I'm not rushed. ${tier.summary}`,
        ],
        seed,
        usedReplies
      );
    }
    return pickUniqueLine(
      [
        tier.summary,
        `I'm still weighing how much to share about ${echoPhrase}.`,
      ],
      seed,
      usedReplies
    );
  }

  // Neutral filler / uncategorized fallback (reflects actual word if available, delta stays 0)
  return pickUniqueLine(
    echo
      ? [
          `Not totally sure what to make of ${echoPhrase} yet.`,
          `Hmm, about ${echoPhrase}—I'm still figuring out how I feel on that.`,
        ]
      : [
          "Yeah... I'm not sure what else to add right now.",
          "Okay. What part did you want to focus on?",
          "Right. Just taking it one day at a time.",
        ],
    seed,
    usedReplies
  );
}

function simulateClientTurn(
  client: ClientPersona,
  request: SessionTurnRequest
): AITurnResponse {
  if (request.message.trim() === "[Let client start the session]") {
    const openingLine =
      request.priorSummaries.length > 0
        ? client.slug === "nethmi"
          ? "Hi... I hope it's okay if I jump right in. I kept replaying what we talked about last time all week."
          : "Look, before we get into small talk—it's been a rough week since last session and sleep barely happened."
        : client.slug === "nethmi"
        ? "Hi... sorry to rush in, I just couldn't stop shaking before class today and didn't know where else to go."
        : `Hi... sorry to start abruptly. I've been holding a lot in this week and didn't want to talk myself out of coming.`;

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
    combinedDelta < 0 ? "harsh" : combinedDelta > 0 ? "warm" : "neutral";
  const effectiveAnalysis: ClinicalSignalAnalysis = {
    ...analysis,
    tone: effectiveTone,
  };

  let emotionalState: EmotionalState = "neutral";
  if (effectiveTone === "harsh") {
    emotionalState =
      analysis.isHarshDiagnostic ||
      request.vocalTone === "raised" ||
      (analysis.negativeHits.includes("direct confrontation") &&
        client.slug === "nethmi")
        ? "distressed"
        : newTrustScore < 30
        ? "distressed"
        : "tense";
    if (
      client.slug === "liam" &&
      !analysis.isHarshDiagnostic &&
      request.vocalTone !== "raised" &&
      newTrustScore >= 20
    ) {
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

  const usedReplies = new Set(
    request.history
      .filter((m) => m.role === "client")
      .map((m) => m.content.trim())
  );
  const turnSeed =
    request.history.length +
    request.sessionNumber * 7 +
    request.message.length;

  const reply = buildTopicReply(
    client,
    effectiveAnalysis,
    unlockedTier,
    turnSeed,
    usedReplies
  );

  const reasons: string[] = [];
  if (analysis.positiveHits.length > 0) {
    reasons.push(`Built rapport via ${analysis.positiveHits.join(", ")}.`);
  }
  if (analysis.negativeHits.length > 0) {
    reasons.push(`Reduced safety due to ${analysis.negativeHits.join(", ")}.`);
  }
  if (reasons.length === 0) {
    reasons.push("Neutral phrasing kept trust steady with no shift.");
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

/**
 * Generate a single structured AI client turn with safe hybrid routing:
 * - Guest Preview (`allowLiveLlm: false`): always uses the local simulator.
 * - Signed-in user + `GEMINI_API_KEY`: calls Gemini Flash-Lite with automatic
 *   429 / timeout / error fallback into the local simulator.
 */
export async function generateClientTurn(
  client: ClientPersona,
  request: SessionTurnRequest,
  options: GenerationOptions = {}
): Promise<{
  turn: AITurnResponse;
  provider: "gemini" | "simulated";
  fallbackReason?: FallbackReason;
}> {
  if (options.allowLiveLlm === false) {
    return {
      turn: simulateClientTurn(client, request),
      provider: "simulated",
      fallbackReason: "guest",
    };
  }

  const systemPrompt = buildClientSystemPrompt(client, request);
  const recentHistory = request.history
    .slice(-12)
    .map(
      (m) => `${m.role === "therapist" ? "Therapist" : client.name}: ${m.content}`
    )
    .join("\n");

  const fullPrompt = [
    systemPrompt,
    "",
    recentHistory ? `CONVERSATION SO FAR:\n${recentHistory}\n` : "",
    `Therapist: ${request.message}`,
  ]
    .filter(Boolean)
    .join("\n");

  const geminiResult = await callGeminiInteractions(
    fullPrompt,
    AI_TURN_JSON_SCHEMA
  );

  if (geminiResult.ok) {
    return {
      turn: normalizeTurnResponse(geminiResult.data, request.currentTrustScore),
      provider: "gemini",
    };
  }

  return {
    turn: simulateClientTurn(client, request),
    provider: "simulated",
    fallbackReason: geminiResult.reason,
  };
}

/** Generate a concise Clinical Session Summary for cross-session memory persistence. */
export async function generateClinicalSummary(
  client: ClientPersona,
  request: SessionSummaryRequest,
  options: GenerationOptions = {}
): Promise<{
  summary: ClinicalSessionSummary;
  provider: "gemini" | "simulated";
  fallbackReason?: FallbackReason;
}> {
  const tierAtClose = getTierForTrustScore(client, request.endingTrustScore);
  let summaryText = "";
  let keyDisclosures: string[] = [];
  let provider: "gemini" | "simulated" = "simulated";
  let fallbackReason: FallbackReason | undefined =
    options.allowLiveLlm === false ? "guest" : undefined;

  if (options.allowLiveLlm !== false) {
    const transcriptText = request.transcript
      .map(
        (m) =>
          `${m.role === "therapist" ? "Therapist" : client.name}: ${m.content}`
      )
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

    const geminiResult = await callGeminiInteractions(
      prompt,
      SUMMARY_JSON_SCHEMA
    );

    if (
      geminiResult.ok &&
      typeof geminiResult.data.summaryText === "string" &&
      Array.isArray(geminiResult.data.keyDisclosures)
    ) {
      summaryText = geminiResult.data.summaryText.trim();
      keyDisclosures = geminiResult.data.keyDisclosures
        .map((item) => String(item).trim())
        .filter(Boolean)
        .slice(0, 4);
      provider = "gemini";
      fallbackReason = undefined;
    } else if (!geminiResult.ok) {
      fallbackReason = geminiResult.reason;
    }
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
        ? `Core themes surfaced: ${tierAtClose.summary.toLowerCase()}`
        : tierAtClose.level === 2
        ? `Partial disclosure reached: ${tierAtClose.summary.toLowerCase()} Continue steady pacing before exploring deeper themes.`
        : `Dialogue stayed guarded (${tierAtClose.summary.toLowerCase()}). Prioritize empathy and open-ended inquiry next session.`
    }`;

    keyDisclosures = [
      `Reached Tier ${tierAtClose.level} (${tierAtClose.label}): ${tierAtClose.summary}`,
      `Completed ${clientTurns.length} client turn${clientTurns.length === 1 ? "" : "s"} ending in "${request.endingEmotionalState}" state`,
      request.priorSummaries.length > 0
        ? `Continued context from ${request.priorSummaries.length} prior session${request.priorSummaries.length === 1 ? "" : "s"}`
        : "Established intake baseline for future session memory",
    ];
  }

  return {
    provider,
    fallbackReason,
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
