"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Brain,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Mic,
  MicOff,
  PauseCircle,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  AITurnResponse,
  AppointmentSlot,
  ChatMessage,
  ClientPersona,
  ClinicalSessionSummary,
  DisclosureTierLevel,
  EmotionalState,
  VocalTone,
  VocalToneMetrics,
} from "@/types/clinic";
import {
  evaluateAppointments,
  getTierForTrustScore,
} from "@/lib/session-logic";
import {
  applyLocalOverridesToAppointments,
  clearSessionState,
  getPriorSummariesForClient,
  loadSessionState,
  saveCalendarOverride,
  saveSessionState,
} from "@/lib/session-storage";
import {
  startVocalAnalyzer,
  type VocalAnalyzerHandle,
} from "@/lib/vocal-analysis";
import { speakClientText, stopSpeaking } from "@/lib/voice";
import { ClientAvatar2D } from "@/components/session/ClientAvatar2D";
import { SessionTimer } from "@/components/session/SessionTimer";
import { Badge } from "@/components/ui/Badge";
import { TrustMeter } from "@/components/ui/TrustMeter";

/** Minimal local Web Speech Recognition typings for strict TS compilation. */
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const SILENCE_AUTO_SEND_MS = 1600;

interface SessionRoomViewProps {
  client: ClientPersona;
  appointment: AppointmentSlot;
  allAppointments: AppointmentSlot[];
}

export function SessionRoomView({
  client,
  appointment,
  allAppointments,
}: SessionRoomViewProps) {
  const [hydrated, setHydrated] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(
    !appointment.prerequisiteSessionId
  );
  const [lockReasons, setLockReasons] = useState<string[]>([]);

  const [priorSummaries, setPriorSummaries] = useState<ClinicalSessionSummary[]>(
    []
  );
  // Counsellor opens the session: starts empty unless resuming a saved run.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [startingTrust, setStartingTrust] = useState(client.startingTrustScore);
  const [trustScore, setTrustScore] = useState(client.startingTrustScore);
  const [emotionalState, setEmotionalState] = useState<EmotionalState>(
    client.defaultEmotionalState
  );
  const [unlockedTier, setUnlockedTier] = useState<DisclosureTierLevel>(
    getTierForTrustScore(client, client.startingTrustScore).level
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [status, setStatus] = useState<"in_progress" | "completed">(
    "in_progress"
  );
  const [summary, setSummary] = useState<ClinicalSessionSummary | null>(null);
  const [providerUsed, setProviderUsed] = useState<"gemini" | "simulated">(
    "simulated"
  );

  // Clean toggles
  const [showEmotionalHint, setShowEmotionalHint] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [debriefExpanded, setDebriefExpanded] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [liveCallEnabled, setLiveCallEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [lastVocalTone, setLastVocalTone] = useState<VocalTone | null>(null);

  const [draft, setDraft] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const stopSpeechRef = useRef<(() => void) | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const analyzerRef = useRef<VocalAnalyzerHandle | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const spokenBufferRef = useRef("");
  const autoSendInProgressRef = useRef(false);

  // Keep latest values accessible inside Web Speech event callbacks
  const liveCallRef = useRef(liveCallEnabled);
  const voiceEnabledRef = useRef(voiceEnabled);
  const statusRef = useRef(status);
  const isSendingRef = useRef(isSending);
  const trustScoreRef = useRef(trustScore);
  const emotionalStateRef = useRef(emotionalState);
  const messagesRef = useRef(messages);
  const priorSummariesRef = useRef(priorSummaries);

  liveCallRef.current = liveCallEnabled;
  voiceEnabledRef.current = voiceEnabled;
  statusRef.current = status;
  isSendingRef.current = isSending;
  trustScoreRef.current = trustScore;
  emotionalStateRef.current = emotionalState;
  messagesRef.current = messages;
  priorSummariesRef.current = priorSummaries;

  const clearSilenceTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(
    (discardAudio = true) => {
      clearSilenceTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors.
        }
        recognitionRef.current = null;
      }
      if (discardAudio && analyzerRef.current) {
        analyzerRef.current.dispose();
        analyzerRef.current = null;
      }
      setIsListening(false);
    },
    [clearSilenceTimers]
  );

  const cancelActiveSpeech = useCallback(() => {
    stopSpeechRef.current?.();
    stopSpeechRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setMouthOpen(0);
  }, []);

  // Hydrate saved state cleanly after mount
  useEffect(() => {
    const mergedAppointments = applyLocalOverridesToAppointments(allAppointments);
    const evaluated = evaluateAppointments(mergedAppointments);
    const currentEvaluated = evaluated.find((a) => a.id === appointment.id);

    setIsUnlocked(
      currentEvaluated?.isUnlocked ?? !appointment.prerequisiteSessionId
    );
    setLockReasons(currentEvaluated?.lockReasons ?? []);

    const summaries = getPriorSummariesForClient(
      client.id,
      appointment.sessionNumber
    );
    setPriorSummaries(summaries);

    const saved = loadSessionState(appointment.id);
    if (saved) {
      setMessages(saved.messages);
      setTrustScore(saved.trustScore);
      setEmotionalState(saved.emotionalState);
      setUnlockedTier(saved.unlockedTier);
      setElapsedSeconds(saved.elapsedSeconds);
      setStatus(saved.status);
      setSummary(saved.summary);
      setProviderUsed(saved.providerUsed);
      setTimerRunning(saved.status === "in_progress");
      const inheritedStart =
        summaries.length > 0
          ? summaries[summaries.length - 1].trustScoreAtClose
          : client.startingTrustScore;
      setStartingTrust(inheritedStart);
    } else {
      const inheritedTrust =
        summaries.length > 0
          ? summaries[summaries.length - 1].trustScoreAtClose
          : client.startingTrustScore;
      const openingState: EmotionalState =
        inheritedTrust >= 75
          ? "open"
          : inheritedTrust >= 40
          ? "neutral"
          : client.defaultEmotionalState;

      setStartingTrust(inheritedTrust);
      setTrustScore(inheritedTrust);
      setEmotionalState(openingState);
      setUnlockedTier(getTierForTrustScore(client, inheritedTrust).level);
      setMessages([]);
    }

    setHydrated(true);
  }, [
    allAppointments,
    appointment.id,
    appointment.prerequisiteSessionId,
    appointment.sessionNumber,
    client,
  ]);

  // Teardown on unmount
  useEffect(() => {
    return () => {
      stopListening(true);
      cancelActiveSpeech();
    };
  }, [stopListening, cancelActiveSpeech]);

  // Live session timer
  useEffect(() => {
    if (!hydrated || !isUnlocked || !timerRunning || status === "completed") {
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [hydrated, isUnlocked, timerRunning, status]);

  // Persist session state once conversation begins
  useEffect(() => {
    if (!hydrated || !isUnlocked || messages.length === 0) return;

    saveSessionState({
      appointmentId: appointment.id,
      clientId: client.id,
      sessionNumber: appointment.sessionNumber,
      messages,
      trustScore,
      emotionalState,
      unlockedTier,
      elapsedSeconds,
      status,
      summary,
      providerUsed,
      updatedAt: new Date().toISOString(),
    });
  }, [
    hydrated,
    isUnlocked,
    appointment.id,
    appointment.sessionNumber,
    client.id,
    messages,
    trustScore,
    emotionalState,
    unlockedTier,
    elapsedSeconds,
    status,
    summary,
    providerUsed,
  ]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending, liveTranscript]);

  // Forward ref so startListening and speakReply can coordinate smoothly
  const startListeningRef = useRef<(handsFree: boolean) => void>(() => {});

  const speakReply = useCallback(
    (replyText: string, replyState: EmotionalState) => {
      const shouldResumeLive = () =>
        liveCallRef.current && statusRef.current === "in_progress";

      if (!voiceEnabledRef.current) {
        if (shouldResumeLive()) {
          resumeTimerRef.current = window.setTimeout(
            () => startListeningRef.current(true),
            250
          );
        }
        return;
      }

      cancelActiveSpeech();
      stopSpeechRef.current = speakClientText(replyText, {
        clientSlug: client.slug,
        emotionalState: replyState,
        onStart: () => setIsSpeaking(true),
        onBoundary: (openness) => setMouthOpen(openness),
        onEnd: () => {
          setIsSpeaking(false);
          setMouthOpen(0);
          stopSpeechRef.current = null;
          if (shouldResumeLive()) {
            resumeTimerRef.current = window.setTimeout(
              () => startListeningRef.current(true),
              280
            );
          }
        },
      });
    },
    [cancelActiveSpeech, client.slug]
  );

  const sendMessage = useCallback(
    async (
      textOverride?: string,
      options?: {
        vocalMetrics?: VocalToneMetrics | null;
        hideTherapistBubble?: boolean;
      }
    ) => {
      const content = (textOverride ?? draft).trim();
      if (!content || isSendingRef.current || statusRef.current === "completed") {
        return;
      }

      cancelActiveSpeech();
      setErrorMessage(null);
      setLiveTranscript("");
      spokenBufferRef.current = "";

      const vocalMetrics = options?.vocalMetrics ?? null;
      if (vocalMetrics) {
        setLastVocalTone(vocalMetrics.tone);
      }

      const nextHistory = options?.hideTherapistBubble
        ? [...messagesRef.current]
        : [
            ...messagesRef.current,
            {
              id: `msg-t-${Date.now()}`,
              role: "therapist" as const,
              content,
              timestamp: new Date().toISOString(),
              vocalTone: vocalMetrics?.tone,
            },
          ];

      if (!options?.hideTherapistBubble) {
        setMessages(nextHistory);
      }
      if (!textOverride) {
        setDraft("");
      }
      setIsSending(true);
      isSendingRef.current = true;

      try {
        const response = await fetch("/api/session/turn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: appointment.id,
            clientId: client.id,
            sessionNumber: appointment.sessionNumber,
            currentTrustScore: trustScoreRef.current,
            currentEmotionalState: emotionalStateRef.current,
            message: content,
            vocalTone: vocalMetrics?.tone,
            vocalMetrics: vocalMetrics ?? undefined,
            history: nextHistory.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            priorSummaries: priorSummariesRef.current,
          }),
        });

        if (!response.ok) {
          const errBody = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errBody?.error ?? "Unable to reach session API.");
        }

        const providerHeader = response.headers.get("X-Luvia-Provider");
        if (providerHeader === "gemini" || providerHeader === "simulated") {
          setProviderUsed(providerHeader);
        }

        const turn = (await response.json()) as AITurnResponse;

        const clientMessage: ChatMessage = {
          id: `msg-c-${Date.now()}`,
          role: "client",
          content: turn.reply,
          timestamp: new Date().toISOString(),
          trustDelta: turn.trustDelta,
          trustScoreAfter: turn.newTrustScore,
          emotionalState: turn.emotionalState,
          unlockedTier: turn.unlockedTier,
          internalThought: turn.internalThought,
        };

        setMessages((prev) => [...prev, clientMessage]);
        setTrustScore(turn.newTrustScore);
        setEmotionalState(turn.emotionalState);
        setUnlockedTier(turn.unlockedTier);
        setIsSending(false);
        isSendingRef.current = false;

        speakReply(turn.reply, turn.emotionalState);
      } catch (error) {
        setIsSending(false);
        isSendingRef.current = false;
        setErrorMessage(
          error instanceof Error ? error.message : "Failed to send message."
        );
      }
    },
    [
      appointment.id,
      appointment.sessionNumber,
      cancelActiveSpeech,
      client.id,
      draft,
      speakReply,
    ]
  );

  const startListening = useCallback(
    (handsFree: boolean) => {
      if (statusRef.current !== "in_progress" || isSendingRef.current) return;

      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setErrorMessage("Voice input isn't supported in this browser.");
        setLiveCallEnabled(false);
        return;
      }

      stopListening(true);
      cancelActiveSpeech();
      setErrorMessage(null);
      spokenBufferRef.current = "";
      autoSendInProgressRef.current = false;
      setLiveTranscript("");

      // Start free Web Audio API vocal tone analyzer in parallel
      void startVocalAnalyzer().then((handle) => {
        if (recognitionRef.current && handle) {
          analyzerRef.current = handle;
        } else {
          handle?.dispose();
        }
      });

      const recognition = new Ctor();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.continuous = handsFree;

      const finalizeAndAutoSend = () => {
        if (autoSendInProgressRef.current) return;
        const spoken = spokenBufferRef.current.trim();
        if (!spoken) return;
        autoSendInProgressRef.current = true;
        clearSilenceTimers();

        const analyzer = analyzerRef.current;
        analyzerRef.current = null;
        const vocalMetrics = analyzer ? analyzer.finish(spoken) : null;

        stopListening(false);
        void sendMessage(spoken, { vocalMetrics });
      };

      recognition.onresult = (event) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0].transcript;
        }
        const trimmed = combined.trim();
        spokenBufferRef.current = trimmed;
        setLiveTranscript(trimmed);
        if (!handsFree) {
          setDraft(trimmed);
        }

        // Auto-send after natural ~1.6s silence pause in Live Call mode
        if (handsFree && trimmed.length > 0) {
          if (silenceTimerRef.current !== null) {
            window.clearTimeout(silenceTimerRef.current);
          }
          silenceTimerRef.current = window.setTimeout(
            finalizeAndAutoSend,
            SILENCE_AUTO_SEND_MS
          );
        }
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed") {
          setErrorMessage("Microphone permission denied.");
          setLiveCallEnabled(false);
          stopListening(true);
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          setErrorMessage("Could not capture audio. Try again.");
        }
      };

      recognition.onend = () => {
        if (autoSendInProgressRef.current) return;

        const spoken = spokenBufferRef.current.trim();
        const analyzer = analyzerRef.current;
        analyzerRef.current = null;

        if (!handsFree) {
          setIsListening(false);
          if (spoken && analyzer) {
            const metrics = analyzer.finish(spoken);
            setLastVocalTone(metrics.tone);
            analyzerRef.current = null;
            // Preserve computed metrics for when user hits Enter/Send
            pendingManualMetricsRef.current = metrics;
          } else {
            analyzer?.dispose();
          }
          return;
        }

        // Hands-free mode ended naturally: send buffered utterance if present
        if (spoken) {
          const vocalMetrics = analyzer ? analyzer.finish(spoken) : null;
          recognitionRef.current = null;
          setIsListening(false);
          void sendMessage(spoken, { vocalMetrics });
        } else {
          analyzer?.dispose();
          recognitionRef.current = null;
          setIsListening(false);
          if (liveCallRef.current && statusRef.current === "in_progress") {
            resumeTimerRef.current = window.setTimeout(
              () => startListeningRef.current(true),
              350
            );
          }
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsListening(true);
      } catch {
        analyzerRef.current?.dispose();
        analyzerRef.current = null;
        recognitionRef.current = null;
        setIsListening(false);
        setErrorMessage("Could not start microphone.");
      }
    },
    [cancelActiveSpeech, clearSilenceTimers, sendMessage, stopListening]
  );

  startListeningRef.current = startListening;

  const pendingManualMetricsRef = useRef<VocalToneMetrics | null>(null);

  const handleToggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        cancelActiveSpeech();
      }
      return next;
    });
  };

  const handleToggleLiveCall = () => {
    if (liveCallEnabled) {
      setLiveCallEnabled(false);
      liveCallRef.current = false;
      stopListening(true);
      cancelActiveSpeech();
      setLiveTranscript("");
      return;
    }

    if (!getSpeechRecognitionCtor()) {
      setErrorMessage("Live Call requires SpeechRecognition (Chrome/Edge).");
      return;
    }

    setVoiceEnabled(true);
    voiceEnabledRef.current = true;
    setLiveCallEnabled(true);
    liveCallRef.current = true;
    startListening(true);
  };

  const handleToggleManualMic = () => {
    if (liveCallEnabled) {
      handleToggleLiveCall();
      return;
    }
    if (isListening) {
      const spoken = spokenBufferRef.current.trim();
      const analyzer = analyzerRef.current;
      analyzerRef.current = null;
      if (spoken && analyzer) {
        const metrics = analyzer.finish(spoken);
        pendingManualMetricsRef.current = metrics;
        setLastVocalTone(metrics.tone);
      } else {
        analyzer?.dispose();
      }
      stopListening(false);
      return;
    }
    pendingManualMetricsRef.current = null;
    startListening(false);
  };

  const handleComposerSubmit = () => {
    if (isListening) {
      stopListening(true);
    }
    const metrics = pendingManualMetricsRef.current;
    pendingManualMetricsRef.current = null;
    void sendMessage(undefined, { vocalMetrics: metrics });
  };

  const handleLetClientStart = () => {
    void sendMessage("[Let client start the session]", {
      hideTherapistBubble: true,
    });
  };

  const handleEndSession = async () => {
    if (isSummarizing || status === "completed") return;
    setLiveCallEnabled(false);
    liveCallRef.current = false;
    stopListening(true);
    cancelActiveSpeech();
    setErrorMessage(null);
    setIsSummarizing(true);
    setTimerRunning(false);

    try {
      const response = await fetch("/api/session/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: appointment.id,
          clientId: client.id,
          sessionNumber: appointment.sessionNumber,
          startingTrustScore: startingTrust,
          endingTrustScore: trustScore,
          endingEmotionalState: emotionalState,
          durationSeconds: elapsedSeconds,
          transcript: messages.map((m) => ({
            role: m.role,
            content: m.content,
            internalThought: m.internalThought,
            emotionalState: m.emotionalState,
            trustDelta: m.trustDelta,
          })),
          priorSummaries,
        }),
      });

      if (!response.ok) {
        throw new Error("Could not generate summary.");
      }

      const providerHeader = response.headers.get("X-Luvia-Provider");
      if (providerHeader === "gemini" || providerHeader === "simulated") {
        setProviderUsed(providerHeader);
      }

      const generated = (await response.json()) as ClinicalSessionSummary;
      setSummary(generated);
      setStatus("completed");
      saveCalendarOverride(appointment.id, { baseStatus: "completed" });
    } catch (error) {
      setTimerRunning(true);
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to close session."
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleRestartSession = () => {
    setLiveCallEnabled(false);
    liveCallRef.current = false;
    stopListening(true);
    cancelActiveSpeech();
    clearSessionState(appointment.id);
    saveCalendarOverride(appointment.id, { baseStatus: "scheduled" });

    const inheritedTrust =
      priorSummaries.length > 0
        ? priorSummaries[priorSummaries.length - 1].trustScoreAtClose
        : client.startingTrustScore;
    const openingState: EmotionalState =
      inheritedTrust >= 75
        ? "open"
        : inheritedTrust >= 40
        ? "neutral"
        : client.defaultEmotionalState;

    setStartingTrust(inheritedTrust);
    setTrustScore(inheritedTrust);
    setEmotionalState(openingState);
    setUnlockedTier(getTierForTrustScore(client, inheritedTrust).level);
    setElapsedSeconds(0);
    setTimerRunning(true);
    setStatus("in_progress");
    setSummary(null);
    setLastVocalTone(null);
    setLiveTranscript("");
    setDraft("");
    setErrorMessage(null);
    setMessages([]);
  };

  const debriefTurns = useMemo(
    () => messages.filter((m) => m.role === "client" && m.internalThought),
    [messages]
  );

  const activeTierMeta = getTierForTrustScore(client, trustScore);

  const toneBadgeVariant = (tone: VocalTone) => {
    if (tone === "warm" || tone === "calm") return "sage";
    if (tone === "rushed") return "amber";
    return "terracotta";
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-border bg-surface text-sm text-ink-muted">
        Loading...
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-amberc-200 bg-surface p-8 text-center shadow-soft">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amberc-200 bg-amberc-50 text-amberc-600">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-serif text-xl font-semibold text-ink">
          Session {appointment.sessionNumber} locked
        </h1>
        {lockReasons.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-left text-xs text-amberc-600">
            {lockReasons.map((reason) => (
              <li key={reason} className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        )}
        <Link
          href={`/calendar?client=${client.slug}`}
          className="focus-ring mt-6 inline-flex items-center gap-2 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sage-700"
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Calendar
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Minimal Session Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-card">
        <div className="flex items-center gap-3">
          <Link
            href={`/calendar?client=${client.slug}`}
            className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink"
            aria-label="Back to calendar"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-lg font-semibold text-ink">
              {client.name}
              <span className="ml-1.5 font-sans text-xs font-normal text-ink-muted">
                · Session {appointment.sessionNumber}
              </span>
            </h1>
            <span
              className={`h-2 w-2 rounded-full ${
                providerUsed === "gemini" ? "bg-sage-500" : "bg-slatec-500"
              }`}
              title={providerUsed === "gemini" ? "Live AI" : "Local sim"}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SessionTimer
            elapsedSeconds={elapsedSeconds}
            isRunning={timerRunning}
            isCompleted={status === "completed"}
            onToggleRunning={() => setTimerRunning((r) => !r)}
          />

          {status === "in_progress" && (
            <button
              type="button"
              onClick={handleToggleLiveCall}
              aria-pressed={liveCallEnabled}
              className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                liveCallEnabled
                  ? "border-terracotta-200 bg-terracotta-50 text-terracotta-600 ring-1 ring-terracotta-200"
                  : "border-sage-200 bg-sage-50 text-sage-700 hover:bg-sage-100"
              }`}
              title="Hands-free live call"
            >
              {liveCallEnabled ? (
                <PhoneOff className="h-3.5 w-3.5" />
              ) : (
                <PhoneCall className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {liveCallEnabled ? "End Call" : "Live Call"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleVoice}
            aria-pressed={voiceEnabled}
            className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
              voiceEnabled
                ? "border-sage-300 bg-sage-50 text-sage-700"
                : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted"
            }`}
            title={voiceEnabled ? "Mute client voice" : "Enable client voice"}
          >
            {voiceEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Voice</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMemory((v) => !v)}
            aria-pressed={showMemory}
            className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
              showMemory
                ? "border-sage-300 bg-sage-50 text-sage-700"
                : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted"
            }`}
            title="Prior session memory"
          >
            <Brain className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Memory</span>
            {priorSummaries.length > 0 && (
              <span className="rounded-full bg-sage-100 px-1.5 text-[10px] font-semibold text-sage-700">
                {priorSummaries.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowEmotionalHint((v) => !v)}
            aria-pressed={showEmotionalHint}
            className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
              showEmotionalHint
                ? "border-sage-300 bg-sage-50 text-sage-700"
                : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted"
            }`}
            title="Toggle emotional hints"
          >
            {showEmotionalHint ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Hints</span>
          </button>

          {status === "in_progress" ? (
            <button
              type="button"
              onClick={handleEndSession}
              disabled={isSummarizing}
              className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl bg-sage-600 px-3.5 text-xs font-semibold text-white hover:bg-sage-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isSummarizing ? "Saving..." : "End"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRestartSession}
              className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-canvas px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Prior Session Memory drawer */}
      {showMemory && (
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          {priorSummaries.length === 0 ? (
            <p className="text-xs text-ink-muted">No prior summaries yet.</p>
          ) : (
            <div className="space-y-2">
              {priorSummaries.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-sage-200/80 bg-sage-50/40 p-3 text-xs"
                >
                  <div className="mb-1 flex items-center justify-between font-semibold text-sage-700">
                    <span>Session {item.sessionNumber}</span>
                    <span className="text-ink-muted">
                      Trust {item.trustScoreAtClose}
                    </span>
                  </div>
                  <p className="leading-relaxed text-ink-secondary">
                    {item.summaryText}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Calm Front-and-Center Video/Therapy Layout */}
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Avatar Stage */}
        <section className="flex flex-col justify-center rounded-2xl border border-border bg-surface p-6 shadow-soft">
          <ClientAvatar2D
            client={client}
            emotionalState={emotionalState}
            showHint={showEmotionalHint}
            isThinking={isSending}
            isSpeaking={isSpeaking}
            mouthOpen={mouthOpen}
          />

          {(showEmotionalHint || status === "completed") && (
            <div className="mt-5 space-y-2 border-t border-border/70 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-ink-secondary">Signal</span>
                <Badge variant={client.accentTone === "sage" ? "sage" : "slate"}>
                  T{unlockedTier} · {activeTierMeta.label}
                </Badge>
              </div>
              <TrustMeter
                score={trustScore}
                label="Trust"
                tone={client.accentTone}
              />
              {lastVocalTone && (
                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <span className="text-ink-muted">Your tone</span>
                  <Badge
                    variant={toneBadgeVariant(lastVocalTone)}
                    className="capitalize"
                  >
                    {lastVocalTone}
                  </Badge>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Chat Stream */}
        <section className="flex h-[540px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
          <div className="flex-1 space-y-4 overflow-y-auto bg-canvas/45 px-5 py-5">
            {messages.length === 0 && !isSending ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="font-serif text-lg font-medium text-ink">
                  Open the session
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Speak or type first to welcome {client.name}
                </p>
                <button
                  type="button"
                  onClick={handleLetClientStart}
                  className="focus-ring mt-4 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700"
                >
                  Let client start
                </button>
              </div>
            ) : (
              messages.map((msg) => {
                const isClient = msg.role === "client";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isClient ? "items-start" : "items-end"
                    }`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-card ${
                        isClient
                          ? "rounded-tl-sm border border-border bg-surface text-ink"
                          : "rounded-tr-sm bg-sage-600 text-white"
                      }`}
                    >
                      {msg.content}
                    </div>

                    {!isClient && showEmotionalHint && msg.vocalTone && (
                      <div className="mt-1 px-1">
                        <Badge
                          variant={toneBadgeVariant(msg.vocalTone)}
                          className="capitalize"
                        >
                          Tone: {msg.vocalTone}
                        </Badge>
                      </div>
                    )}

                    {isClient && showEmotionalHint && msg.emotionalState && (
                      <div className="mt-1 flex items-center gap-1.5 px-1">
                        <Badge variant="neutral" className="capitalize">
                          {msg.emotionalState}
                        </Badge>
                        {typeof msg.trustDelta === "number" && (
                          <Badge
                            variant={
                              msg.trustDelta > 0
                                ? "sage"
                                : msg.trustDelta < 0
                                ? "terracotta"
                                : "neutral"
                            }
                          >
                            {msg.trustDelta > 0
                              ? `+${msg.trustDelta}`
                              : msg.trustDelta}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Instant live transcription caption while Live Call listens */}
            {liveCallEnabled && isListening && (
              <div className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl rounded-tr-sm border border-dashed border-sage-300 bg-sage-50/70 px-4 py-2 text-xs italic text-sage-700">
                  {liveTranscript || "Listening..."}
                </div>
              </div>
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-2.5 text-xs text-ink-muted shadow-card">
                  ...
                </div>
              </div>
            )}

            <div ref={transcriptEndRef} />
          </div>

          {errorMessage && (
            <div className="flex items-center gap-2 border-t border-terracotta-200 bg-terracotta-50 px-4 py-2 text-xs text-terracotta-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {status === "in_progress" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleComposerSubmit();
              }}
              className="flex items-center gap-2 border-t border-border/80 bg-surface p-3"
            >
              <button
                type="button"
                onClick={() => void sendMessage("[Allow unhurried silence]")}
                disabled={isSending}
                className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-canvas text-ink-secondary transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700 disabled:opacity-50"
                title="Allow unhurried silence"
                aria-label="Allow unhurried silence"
              >
                <PauseCircle className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleManualMic}
                disabled={isSending}
                aria-pressed={isListening}
                className={`focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
                  isListening
                    ? "animate-pulse border-terracotta-200 bg-terracotta-50 text-terracotta-600 ring-2 ring-terracotta-200/80"
                    : "border-border bg-canvas text-ink-secondary hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700"
                }`}
                title={isListening ? "Stop listening" : "Speak turn"}
                aria-label={isListening ? "Stop listening" : "Speak turn"}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  liveCallEnabled
                    ? isSpeaking
                      ? `${client.name} speaking...`
                      : "Live Call active..."
                    : isListening
                    ? "Listening..."
                    : `Speak to ${client.name}...`
                }
                disabled={isSending}
                className="focus-ring h-10 flex-1 rounded-xl border border-border bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={isSending || !draft.trim()}
                className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage-600 text-white transition-colors hover:bg-sage-700 disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="border-t border-border/80 bg-canvas px-4 py-3 text-center text-xs text-ink-muted">
              Session ended
            </div>
          )}
        </section>
      </div>

      {/* Compact Post-Session Summary & Debrief */}
      {status === "completed" && summary && (
        <section className="space-y-4 rounded-2xl border border-sage-200 bg-surface p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-sage-600" />
              <h2 className="font-serif text-lg font-semibold text-ink">
                Session Summary
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="sage">
                Trust {startingTrust} → {summary.trustScoreAtClose}
              </Badge>
              <Badge variant="neutral" className="capitalize">
                {summary.emotionalStateAtClose}
              </Badge>
              <Link
                href={`/notes?client=${client.slug}&appointment=${appointment.id}`}
                className="focus-ring rounded-xl bg-sage-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sage-700"
              >
                Add Note
              </Link>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-ink-secondary">
            {summary.summaryText}
          </p>

          <div className="rounded-xl border border-border bg-canvas">
            <button
              type="button"
              onClick={() => setDebriefExpanded((v) => !v)}
              className="focus-ring flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-ink"
            >
              <span>Debrief ({debriefTurns.length} turns)</span>
              {debriefExpanded ? (
                <ChevronUp className="h-4 w-4 text-ink-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 text-ink-muted" />
              )}
            </button>
            {debriefExpanded && (
              <ol className="divide-y divide-border/70 border-t border-border/70 px-4">
                {debriefTurns.map((turn, idx) => (
                  <li key={turn.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium capitalize text-ink">
                        T{idx + 1} · {turn.emotionalState}
                      </span>
                      {typeof turn.trustDelta === "number" && (
                        <Badge
                          variant={
                            turn.trustDelta > 0
                              ? "sage"
                              : turn.trustDelta < 0
                              ? "terracotta"
                              : "neutral"
                          }
                        >
                          {turn.trustDelta > 0
                            ? `+${turn.trustDelta}`
                            : turn.trustDelta}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 italic text-ink-secondary">
                      {turn.internalThought}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
