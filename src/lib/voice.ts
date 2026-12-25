import type { EmotionalState } from "@/types/clinic";

/**
 * TTS provider seam for Luvia Clinic.
 * Defaults to browser Web Speech Synthesis with emotional rate/pitch/pause
 * modulation. Set NEXT_PUBLIC_TTS_PROVIDER to swap in ElevenLabs or Gemini Audio
 * once configured.
 */
export type TtsProviderId = "browser" | "elevenlabs" | "gemini-audio";

export interface SpeechProfile {
  baseRate: number;
  basePitch: number;
  preferredPatterns: RegExp[];
}

export interface EmotionProsody {
  rateDelta: number;
  pitchDelta: number;
  clausePauseMs: number;
}

export interface SpeakOptions {
  clientSlug: string;
  emotionalState?: EmotionalState;
  onStart?: () => void;
  onBoundary?: (openness: number) => void;
  onEnd?: () => void;
}

export interface TtsProvider {
  id: TtsProviderId;
  speak: (text: string, options: SpeakOptions) => () => void;
  stop: () => void;
}

const CLIENT_VOICE_PROFILES: Record<string, SpeechProfile> = {
  nethmi: {
    baseRate: 0.94,
    basePitch: 1.07,
    preferredPatterns: [
      /aria|jenny|sonia|libby|ava|samantha|karen|zira|hazel|susan/i,
      /google uk english female/i,
      /female|woman/i,
    ],
  },
  liam: {
    baseRate: 0.91,
    basePitch: 0.87,
    preferredPatterns: [
      /guy|ryan|andrew|daniel|david|george|mark|oliver|thomas/i,
      /google uk english male/i,
      /male|man/i,
    ],
  },
};

const EMOTION_PROSODY: Record<EmotionalState, EmotionProsody> = {
  guarded: {
    rateDelta: -0.09,
    pitchDelta: -0.04,
    clausePauseMs: 260,
  },
  neutral: {
    rateDelta: 0,
    pitchDelta: 0,
    clausePauseMs: 140,
  },
  tense: {
    rateDelta: 0.08,
    pitchDelta: 0.05,
    clausePauseMs: 180,
  },
  open: {
    rateDelta: -0.02,
    pitchDelta: 0.03,
    clausePauseMs: 120,
  },
  distressed: {
    rateDelta: 0.1,
    pitchDelta: 0.09,
    clausePauseMs: 310,
  },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function selectVoice(
  clientSlug: string,
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length > 0 ? english : voices;
  const profile =
    CLIENT_VOICE_PROFILES[clientSlug] ?? CLIENT_VOICE_PROFILES.nethmi;

  for (const pattern of profile.preferredPatterns) {
    const match = pool.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  if (clientSlug === "liam" && pool.length > 1) {
    return pool[pool.length - 1];
  }
  return pool[0];
}

/**
 * Split text into clause chunks so emotional states can introduce realistic
 * hesitant or shaky silence gaps between phrases.
 */
function splitIntoClauses(text: string, state: EmotionalState): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];

  if (state === "distressed" || state === "guarded") {
    const parts = cleaned
      .split(/(?<=[.!?…]|—|--|\.{3})\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [cleaned];
  }

  return [cleaned];
}

const browserTtsProvider: TtsProvider = {
  id: "browser",
  stop: () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synth errors.
    }
  },
  speak: (text: string, options: SpeakOptions): (() => void) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      options.onEnd?.();
      return () => {};
    }

    const synth = window.speechSynthesis;
    const profile =
      CLIENT_VOICE_PROFILES[options.clientSlug] ?? CLIENT_VOICE_PROFILES.nethmi;
    const state: EmotionalState = options.emotionalState ?? "neutral";
    const prosody = EMOTION_PROSODY[state];
    const clauses = splitIntoClauses(text, state);

    let cancelled = false;
    let startedEmitted = false;
    let fallbackTimer: number | null = null;
    let pulseResetTimer: number | null = null;
    let pauseTimer: number | null = null;

    const clearTimers = () => {
      if (fallbackTimer !== null) {
        window.clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
      if (pulseResetTimer !== null) {
        window.clearTimeout(pulseResetTimer);
        pulseResetTimer = null;
      }
      if (pauseTimer !== null) {
        window.clearTimeout(pauseTimer);
        pauseTimer = null;
      }
    };

    const triggerPulse = (openness: number, holdMs = 135) => {
      if (cancelled) return;
      options.onBoundary?.(openness);
      if (pulseResetTimer !== null) {
        window.clearTimeout(pulseResetTimer);
      }
      pulseResetTimer = window.setTimeout(() => {
        if (!cancelled) options.onBoundary?.(0.1);
      }, holdMs);
    };

    const finishAll = () => {
      clearTimers();
      if (!cancelled) {
        options.onBoundary?.(0);
        options.onEnd?.();
      }
    };

    const speakClause = (index: number) => {
      if (cancelled) return;
      if (index >= clauses.length) {
        finishAll();
        return;
      }

      const chunk = clauses[index];
      let sawBoundary = false;
      const utterance = new SpeechSynthesisUtterance(chunk);
      const chosenVoice = selectVoice(options.clientSlug, synth.getVoices());
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang;
      } else {
        utterance.lang = "en-US";
      }

      // Slight clause-to-clause shakiness when distressed
      const distressJitter =
        state === "distressed" ? (index % 2 === 0 ? 0.03 : -0.025) : 0;
      utterance.rate = clamp(
        profile.baseRate + prosody.rateDelta + distressJitter,
        0.72,
        1.22
      );
      utterance.pitch = clamp(
        profile.basePitch + prosody.pitchDelta + distressJitter,
        0.7,
        1.3
      );
      utterance.volume = state === "guarded" ? 0.85 : 0.96;

      utterance.onstart = () => {
        if (cancelled) return;
        if (!startedEmitted) {
          startedEmitted = true;
          options.onStart?.();
        }
        triggerPulse(0.55, 130);

        if (fallbackTimer !== null) window.clearInterval(fallbackTimer);
        let tick = 0;
        fallbackTimer = window.setInterval(() => {
          if (cancelled || sawBoundary) return;
          const pattern = [0.68, 0.24, 0.82, 0.34, 0.56, 0.14];
          options.onBoundary?.(pattern[tick % pattern.length]);
          tick += 1;
        }, state === "distressed" ? 130 : 155);
      };

      utterance.onboundary = (event) => {
        if (cancelled) return;
        sawBoundary = true;
        const charCode = chunk.charCodeAt(event.charIndex ?? 0) || 65;
        const openness = 0.42 + (charCode % 5) * 0.13;
        triggerPulse(Math.min(0.95, openness), 125);
      };

      const onChunkDone = () => {
        if (fallbackTimer !== null) {
          window.clearInterval(fallbackTimer);
          fallbackTimer = null;
        }
        if (cancelled) return;
        options.onBoundary?.(0);
        if (index + 1 < clauses.length) {
          pauseTimer = window.setTimeout(
            () => speakClause(index + 1),
            prosody.clausePauseMs
          );
        } else {
          finishAll();
        }
      };

      utterance.onend = onChunkDone;
      utterance.onerror = finishAll;

      try {
        synth.speak(utterance);
      } catch {
        finishAll();
      }
    };

    const start = () => {
      if (cancelled) return;
      try {
        synth.cancel();
      } catch {
        // Ignore.
      }
      speakClause(0);
    };

    if (synth.getVoices().length > 0) {
      start();
    } else {
      let fired = false;
      const handleVoices = () => {
        if (fired) return;
        fired = true;
        synth.removeEventListener("voiceschanged", handleVoices);
        start();
      };
      synth.addEventListener("voiceschanged", handleVoices);
      window.setTimeout(handleVoices, 180);
    }

    return () => {
      cancelled = true;
      clearTimers();
      try {
        synth.cancel();
      } catch {
        // Ignore.
      }
      options.onBoundary?.(0);
      options.onEnd?.();
    };
  },
};

/**
 * Resolve the active TTS provider. Future ElevenLabs or Gemini Audio adapters
 * can be registered here and activated with NEXT_PUBLIC_TTS_PROVIDER.
 */
export function getActiveTtsProvider(): TtsProvider {
  const configured = process.env.NEXT_PUBLIC_TTS_PROVIDER as
    | TtsProviderId
    | undefined;
  if (configured === "elevenlabs" || configured === "gemini-audio") {
    // Seam ready: fall back to browser Web Speech until external TTS adapter is wired.
    return browserTtsProvider;
  }
  return browserTtsProvider;
}

export function stopSpeaking(): void {
  getActiveTtsProvider().stop();
}

export function speakClientText(text: string, options: SpeakOptions): () => void {
  return getActiveTtsProvider().speak(text, options);
}
