/**
 * Lightweight browser Web Speech Synthesis helper for Luvia Clinic.
 * Picks distinct, natural English voices for Nethmi and Liam and fires
 * word-boundary lip-sync pulses (with a soft cadence fallback if a voice
 * does not emit `onboundary` events).
 */

export interface SpeechProfile {
  rate: number;
  pitch: number;
  preferredPatterns: RegExp[];
}

const CLIENT_VOICE_PROFILES: Record<string, SpeechProfile> = {
  nethmi: {
    rate: 0.94,
    pitch: 1.07,
    preferredPatterns: [
      /aria|jenny|sonia|libby|ava|samantha|karen|zira|hazel|susan/i,
      /google uk english female/i,
      /female|woman/i,
    ],
  },
  liam: {
    rate: 0.92,
    pitch: 0.87,
    preferredPatterns: [
      /guy|ryan|andrew|daniel|david|george|mark|oliver|thomas/i,
      /google uk english male/i,
      /male|man/i,
    ],
  },
};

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

  // Deterministic fallback so Nethmi and Liam still tend to sound distinct
  if (clientSlug === "liam" && pool.length > 1) {
    return pool[pool.length - 1];
  }
  return pool[0];
}

export interface SpeakOptions {
  clientSlug: string;
  onStart?: () => void;
  onBoundary?: (openness: number) => void;
  onEnd?: () => void;
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synth errors during teardown.
  }
}

export function speakClientText(
  text: string,
  options: SpeakOptions
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return () => {};
  }

  const synth = window.speechSynthesis;
  const profile =
    CLIENT_VOICE_PROFILES[options.clientSlug] ?? CLIENT_VOICE_PROFILES.nethmi;

  let cancelled = false;
  let sawBoundary = false;
  let fallbackTimer: number | null = null;
  let pulseResetTimer: number | null = null;

  const clearTimers = () => {
    if (fallbackTimer !== null) {
      window.clearInterval(fallbackTimer);
      fallbackTimer = null;
    }
    if (pulseResetTimer !== null) {
      window.clearTimeout(pulseResetTimer);
      pulseResetTimer = null;
    }
  };

  const triggerPulse = (openness: number, holdMs = 135) => {
    if (cancelled) return;
    options.onBoundary?.(openness);
    if (pulseResetTimer !== null) {
      window.clearTimeout(pulseResetTimer);
    }
    pulseResetTimer = window.setTimeout(() => {
      if (!cancelled) {
        options.onBoundary?.(0.12);
      }
    }, holdMs);
  };

  const startUtterance = () => {
    if (cancelled) return;
    try {
      synth.cancel();
    } catch {
      // Ignore cancel errors.
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const chosenVoice = selectVoice(options.clientSlug, synth.getVoices());
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = "en-US";
    }
    utterance.rate = profile.rate;
    utterance.pitch = profile.pitch;
    utterance.volume = 0.95;

    utterance.onstart = () => {
      if (cancelled) return;
      options.onStart?.();
      triggerPulse(0.55, 140);

      // Gentle fallback syllable cadence for browsers/voices that omit onboundary
      let tick = 0;
      fallbackTimer = window.setInterval(() => {
        if (cancelled || sawBoundary) return;
        const pattern = [0.68, 0.25, 0.85, 0.35, 0.55, 0.15];
        options.onBoundary?.(pattern[tick % pattern.length]);
        tick += 1;
      }, 155);
    };

    utterance.onboundary = (event) => {
      if (cancelled) return;
      sawBoundary = true;
      const charIndex = event.charIndex ?? 0;
      const charCode = text.charCodeAt(charIndex) || 65;
      // Vary mouth aperture naturally between mid-open and wide vowels
      const openness = 0.42 + ((charCode % 5) * 0.13);
      triggerPulse(Math.min(0.96, openness), 130);
    };

    const finish = () => {
      clearTimers();
      if (!cancelled) {
        options.onBoundary?.(0);
        options.onEnd?.();
      }
    };

    utterance.onend = finish;
    utterance.onerror = finish;

    try {
      synth.speak(utterance);
    } catch {
      finish();
    }
  };

  if (synth.getVoices().length > 0) {
    startUtterance();
  } else {
    let started = false;
    const handleVoices = () => {
      if (started) return;
      started = true;
      synth.removeEventListener("voiceschanged", handleVoices);
      startUtterance();
    };
    synth.addEventListener("voiceschanged", handleVoices);
    // Fallback if voiceschanged never fires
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
}
