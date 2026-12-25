"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { speakClientText, stopSpeaking } from "@/lib/voice";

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
import type {
  AITurnResponse,
  AppointmentSlot,
  ChatMessage,
  ClientPersona,
  ClinicalSessionSummary,
  DisclosureTierLevel,
  EmotionalState,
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
import { ClientAvatar2D } from "@/components/session/ClientAvatar2D";
import { SessionTimer } from "@/components/session/SessionTimer";
import { Badge } from "@/components/ui/Badge";
import { TrustMeter } from "@/components/ui/TrustMeter";

interface SessionRoomViewProps {
  client: ClientPersona;
  appointment: AppointmentSlot;
  allAppointments: AppointmentSlot[];
}

function createOpeningLine(
  client: ClientPersona,
  sessionNumber: number,
  priorSummaries: ClinicalSessionSummary[]
): string {
  if (priorSummaries.length > 0) {
    if (client.slug === "nethmi") {
      return `Hi again... thank you for making time for Session ${sessionNumber}. I've been thinking about what we talked about last time.`;
    }
    return `Good to see you again. Made it back for Session ${sessionNumber}.`;
  }

  if (client.slug === "nethmi") {
    return "Hi... campus wellness suggested I come in because of sleep and exam stress. I'm not sure where to start.";
  }
  return "Afternoon. My partner pushed me to book this. Mostly just stretched thin with work and the kids.";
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

  // Clean toggles — collapsed/hidden by default so the room stays quiet
  const [showEmotionalHint, setShowEmotionalHint] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [debriefExpanded, setDebriefExpanded] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [isListening, setIsListening] = useState(false);

  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const stopSpeechRef = useRef<(() => void) | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Tear down voice synthesis and mic recognition cleanly on unmount
  useEffect(() => {
    return () => {
      stopSpeechRef.current?.();
      stopSpeaking();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore teardown errors.
      }
    };
  }, []);

  const cancelActiveSpeech = () => {
    stopSpeechRef.current?.();
    stopSpeechRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setMouthOpen(0);
  };

  const speakReply = (replyText: string) => {
    if (!voiceEnabled) return;
    cancelActiveSpeech();
    stopSpeechRef.current = speakClientText(replyText, {
      clientSlug: client.slug,
      onStart: () => setIsSpeaking(true),
      onBoundary: (openness) => setMouthOpen(openness),
      onEnd: () => {
        setIsSpeaking(false);
        setMouthOpen(0);
      },
    });
  };

  const handleToggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        cancelActiveSpeech();
      }
      return next;
    });
  };

  const handleToggleMic = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors.
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMessage("Voice input isn't supported in this browser.");
      return;
    }

    cancelActiveSpeech();
    setErrorMessage(null);

    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseDraft = draft.trim();
    recognition.onresult = (event) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i += 1) {
        spoken += event.results[i][0].transcript;
      }
      const combined = baseDraft ? `${baseDraft} ${spoken.trim()}` : spoken.trim();
      setDraft(combined);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "not-allowed") {
        setErrorMessage("Microphone permission denied.");
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        setErrorMessage("Could not capture audio. Try again.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setErrorMessage("Could not start microphone.");
    }
  };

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
      setMessages([
        {
          id: `open-${appointment.id}`,
          role: "client",
          content: createOpeningLine(client, appointment.sessionNumber, summaries),
          timestamp: new Date().toISOString(),
          emotionalState: openingState,
          trustScoreAfter: inheritedTrust,
          unlockedTier: getTierForTrustScore(client, inheritedTrust).level,
          internalThought:
            summaries.length > 0
              ? `Opened Session ${appointment.sessionNumber} with prior memory (trust ${inheritedTrust}).`
              : `Initial intake at trust ${inheritedTrust}.`,
        },
      ]);
    }

    setHydrated(true);
  }, [
    allAppointments,
    appointment.id,
    appointment.prerequisiteSessionId,
    appointment.sessionNumber,
    client,
  ]);

  useEffect(() => {
    if (!hydrated || !isUnlocked || !timerRunning || status === "completed") {
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [hydrated, isUnlocked, timerRunning, status]);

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
  }, [messages.length, isSending]);

  const debriefTurns = useMemo(
    () => messages.filter((m) => m.role === "client" && m.internalThought),
    [messages]
  );

  const activeTierMeta = getTierForTrustScore(client, trustScore);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || isSending || status === "completed") return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore.
      }
      setIsListening(false);
    }
    cancelActiveSpeech();
    setErrorMessage(null);
    const therapistMessage: ChatMessage = {
      id: `msg-t-${Date.now()}`,
      role: "therapist",
      content,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, therapistMessage];
    setMessages(nextHistory);
    if (!textOverride) {
      setDraft("");
    }
    setIsSending(true);

    try {
      const response = await fetch("/api/session/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: appointment.id,
          clientId: client.id,
          sessionNumber: appointment.sessionNumber,
          currentTrustScore: trustScore,
          currentEmotionalState: emotionalState,
          message: content,
          history: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          priorSummaries,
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
      speakReply(turn.reply);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to send message."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleEndSession = async () => {
    if (isSummarizing || status === "completed") return;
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
    setErrorMessage(null);
    setMessages([
      {
        id: `open-${appointment.id}-${Date.now()}`,
        role: "client",
        content: createOpeningLine(
          client,
          appointment.sessionNumber,
          priorSummaries
        ),
        timestamp: new Date().toISOString(),
        emotionalState: openingState,
        trustScoreAfter: inheritedTrust,
        unlockedTier: getTierForTrustScore(client, inheritedTrust).level,
        internalThought: `Restarted at trust ${inheritedTrust}.`,
      },
    ]);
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
            </div>
          )}
        </section>

        {/* Chat Stream */}
        <section className="flex h-[540px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
          <div className="flex-1 space-y-4 overflow-y-auto bg-canvas/45 px-5 py-5">
            {messages.map((msg) => {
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
            })}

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
                void sendMessage();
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
                onClick={handleToggleMic}
                disabled={isSending}
                aria-pressed={isListening}
                className={`focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
                  isListening
                    ? "border-terracotta-200 bg-terracotta-50 text-terracotta-600 ring-2 ring-terracotta-200/80 animate-pulse"
                    : "border-border bg-canvas text-ink-secondary hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700"
                }`}
                title={isListening ? "Stop listening" : "Push to talk"}
                aria-label={isListening ? "Stop listening" : "Push to talk"}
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
                  isListening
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
