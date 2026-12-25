import type { VocalTone, VocalToneMetrics } from "@/types/clinic";

/**
 * Free client-side trainee vocal-delivery analyzer using Web Audio API
 * (AudioContext + AnalyserNode). Estimates RMS volume energy, pause count,
 * and speaking rate (words/min) to classify delivery tone as calm, warm,
 * rushed, or raised.
 */
export interface VocalAnalyzerHandle {
  /** Stop mic analysis and compute the tone classification for the spoken transcript. */
  finish: (transcript: string) => VocalToneMetrics;
  /** Current live RMS energy (0..1) for subtle UI feedback. */
  getLiveEnergy: () => number;
  /** Immediately tear down audio context and media stream without scoring. */
  dispose: () => void;
}

export function classifyVocalTone(
  wordsPerMinute: number,
  avgEnergy: number,
  peakEnergy: number,
  pauseCount: number
): VocalTone {
  // Raised / harsh volume spikes
  if (avgEnergy >= 0.22 || peakEnergy >= 0.52) {
    return "raised";
  }

  // Fast, pressured pace with few pauses
  if (wordsPerMinute >= 172 || (wordsPerMinute >= 155 && pauseCount === 0)) {
    return "rushed";
  }

  // Warm, engaged, steady cadence
  if (
    avgEnergy >= 0.055 &&
    avgEnergy < 0.18 &&
    wordsPerMinute >= 92 &&
    wordsPerMinute <= 155
  ) {
    return "warm";
  }

  return "calm";
}

export async function startVocalAnalyzer(): Promise<VocalAnalyzerHandle | null> {
  if (
    typeof window === "undefined" ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) return null;

  let stream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let sampleTimer: number | null = null;

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioContext = new AudioCtx();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);

    const data = new Uint8Array(analyser.fftSize);
    const startedAt = Date.now();
    let activeEnergySum = 0;
    let activeSamples = 0;
    let peakEnergy = 0;
    let latestEnergy = 0;
    let silentMs = 0;
    let hadSpeech = false;
    let pauseCount = 0;
    let disposed = false;

    const SAMPLE_MS = 80;
    const SPEECH_THRESHOLD = 0.03;

    sampleTimer = window.setInterval(() => {
      if (disposed) return;
      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i += 1) {
        const normalized = (data[i] - 128) / 128;
        sumSq += normalized * normalized;
      }
      const rms = Math.sqrt(sumSq / data.length);
      latestEnergy = rms;

      if (rms >= SPEECH_THRESHOLD) {
        if (hadSpeech && silentMs >= 360) {
          pauseCount += 1;
        }
        hadSpeech = true;
        silentMs = 0;
        activeEnergySum += rms;
        activeSamples += 1;
        if (rms > peakEnergy) peakEnergy = rms;
      } else if (hadSpeech) {
        silentMs += SAMPLE_MS;
      }
    }, SAMPLE_MS);

    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      if (sampleTimer !== null) {
        window.clearInterval(sampleTimer);
        sampleTimer = null;
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close().catch(() => {});
        audioContext = null;
      }
    };

    return {
      getLiveEnergy: () => latestEnergy,
      dispose: cleanup,
      finish: (transcript: string): VocalToneMetrics => {
        const elapsedMinutes = Math.max(
          0.03,
          (Date.now() - startedAt) / 60000
        );
        const wordCount = transcript
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;
        const wordsPerMinute = Math.round(wordCount / elapsedMinutes);
        const avgEnergy =
          activeSamples > 0
            ? Math.round((activeEnergySum / activeSamples) * 1000) / 1000
            : 0;
        const tone = classifyVocalTone(
          wordsPerMinute,
          avgEnergy,
          peakEnergy,
          pauseCount
        );
        cleanup();
        return {
          tone,
          wordsPerMinute,
          avgEnergy,
          pauseCount,
        };
      },
    };
  } catch {
    if (sampleTimer !== null) window.clearInterval(sampleTimer);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (audioContext && audioContext.state !== "closed") {
      void audioContext.close().catch(() => {});
    }
    return null;
  }
}
