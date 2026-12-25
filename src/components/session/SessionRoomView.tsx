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
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import type {
  AITurnResponse,
  AppointmentSlot,
  ChatMessage,
  ClientPersona,
  ClinicalSessionSummary,
  DisclosureTierLevel,
  EmotionalState,
} from "@/types/clinic";
import { evaluateAppointments, formatShortDate, getTierForTrustScore } from "@/lib/session-logic";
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
      return `Hi again... thank you for making time for Session ${sessionNumber}. I thought a bit about what we spoke about last time, though I'm still figuring out how to put things into words.`;
    }
    return `Good to see you again. Made it back for Session ${sessionNumber}—been another packed week, but I figured it was worth checking back in.`;
  }

  if (client.slug === "nethmi") {
    return "Hi... sorry if I'm a little quiet. Campus wellness suggested I come in because of my sleep and exam stress lately. I'm not totally sure where to start.";
  }
  return "Afternoon. My partner pushed me to book this. Honestly, I'm mostly just stretched thin with work and the kids, so we'll see how helpful this is.";
}

function getStarterPrompts(client: ClientPersona, hasPriorMemory: boolean): string[] {
  if (hasPriorMemory) {
    return client.slug === "nethmi"
      ? [
          "It's good to see you again. Last time you mentioned how exhausting things felt—how has your week been since?",
          "Take your time. What feels most manageable to talk about today?",
          "[Allow unhurried silence]",
        ]
      : [
          "Glad you came back. Reflecting on our last session, what stood out most for you this week?",
          "We'll go at your pace—no pressure to rush into anything. What's been taking the most energy lately?",
          "[Allow unhurried silence]",
        ];
  }

  return client.slug === "nethmi"
    ? [
        "Thank you for coming in today. It makes sense to feel unsure where to start—what has the week been like for you?",
        "That sounds exhausting to carry before exams. Take your time and share whatever feels comfortable.",
        "[Allow unhurried silence]",
      ]
    : [
        "I appreciate you coming in even with a full schedule. We'll keep clear boundaries and follow your pace—what's been busiest lately?",
        "No rush at all. When you're ready, tell me a bit about what a typical week looks like right now.",
        "[Allow unhurried silence]",
      ];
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

  const [priorSummaries, setPriorSummaries] = useState<ClinicalSessionSummary[]>([]);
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
  const [status, setStatus] = useState<"in_progress" | "completed">("in_progress");
  const [summary, setSummary] = useState<ClinicalSessionSummary | null>(null);
  const [providerUsed, setProviderUsed] = useState<"gemini" | "simulated">(
    "simulated"
  );

  // Emotional-state hint toggle is OFF by default so students read non-verbal cues first.
  const [showEmotionalHint, setShowEmotionalHint] = useState(false);
  const [memoryExpanded, setMemoryExpanded] = useState(false);
  const [debriefExpanded, setDebriefExpanded] = useState(true);

  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Hydrate unlock status, prior session memory, and any saved run on the client.
  useEffect(() => {
    const mergedAppointments = applyLocalOverridesToAppointments(allAppointments);
    const evaluated = evaluateAppointments(mergedAppointments);
    const currentEvaluated = evaluated.find((a) => a.id === appointment.id);

    setIsUnlocked(currentEvaluated?.isUnlocked ?? !appointment.prerequisiteSessionId);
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
              ? `Opened Session ${appointment.sessionNumber} carrying forward prior memory (starting trust ${inheritedTrust}/100).`
              : `Initial intake greeting at starting baseline trust ${inheritedTrust}/100.`,
        },
      ]);
    }

    setHydrated(true);
  }, [allAppointments, appointment.id, appointment.prerequisiteSessionId, appointment.sessionNumber, client]);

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

  // Persist session state whenever dialogue, trust, timer checkpoint, or summary updates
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

  // Auto-scroll chat transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const starterPrompts = useMemo(
    () => getStarterPrompts(client, priorSummaries.length > 0),
    [client, priorSummaries.length]
  );

  const debriefTurns = useMemo(
    () => messages.filter((m) => m.role === "client" && m.internalThought),
    [messages]
  );

  const activeTierMeta = getTierForTrustScore(client, trustScore);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || isSending || status === "completed") return;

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
        throw new Error(errBody?.error ?? "Unable to reach the session API.");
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
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong sending your message."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleEndSession = async () => {
    if (isSummarizing || status === "completed") return;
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
        const errBody = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errBody?.error ?? "Unable to generate Clinical Session Summary."
        );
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
        error instanceof Error
          ? error.message
          : "Could not finalize the session summary."
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleRestartSession = () => {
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
        internalThought: `Session restarted at trust ${inheritedTrust}/100.`,
      },
    ]);
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-border bg-surface p-8 text-sm text-ink-muted shadow-card">
        Preparing therapy session room...
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-amberc-200 bg-surface p-8 text-center shadow-soft">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amberc-200 bg-amberc-50 text-amberc-600">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-serif text-2xl font-semibold text-ink">
          Session {appointment.sessionNumber} Is Locked
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          {client.name}&rsquo;s appointment &ldquo;{appointment.sessionTitle}
          &rdquo; requires prior longitudinal prerequisites before starting.
        </p>
        {lockReasons.length > 0 && (
          <ul className="mt-4 space-y-1.5 rounded-xl border border-amberc-200/80 bg-amberc-50/50 p-4 text-left text-xs text-amberc-600">
            {lockReasons.map((reason) => (
              <li key={reason} className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={`/calendar?client=${client.slug}`}
            className="focus-ring inline-flex items-center gap-2 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Return to Appointment Calendar
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Room Top Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/calendar?client=${client.slug}`}
            className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-canvas text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
            aria-label="Back to calendar"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-600">
                Therapy Session Room · Session {appointment.sessionNumber}
              </p>
              <Badge variant={providerUsed === "gemini" ? "sage" : "neutral"}>
                {providerUsed === "gemini"
                  ? "Live Gemini API"
                  : "Simulated Client"}
              </Badge>
            </div>
            <h1 className="font-serif text-xl font-semibold text-ink">
              {client.name} — {appointment.sessionTitle}
            </h1>
            <p className="text-xs text-ink-muted">
              {appointment.dayOfWeek}, {formatShortDate(appointment.dateISO)} ·{" "}
              {appointment.startTime}–{appointment.endTime}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SessionTimer
            elapsedSeconds={elapsedSeconds}
            isRunning={timerRunning}
            isCompleted={status === "completed"}
            onToggleRunning={() => setTimerRunning((r) => !r)}
          />

          <button
            type="button"
            onClick={() => setShowEmotionalHint((v) => !v)}
            aria-pressed={showEmotionalHint}
            className={`focus-ring inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
              showEmotionalHint
                ? "border-sage-300 bg-sage-50 text-sage-700"
                : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink"
            }`}
          >
            {showEmotionalHint ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            {showEmotionalHint ? "Hints On" : "Emotional Hints"}
          </button>

          {status === "in_progress" ? (
            <button
              type="button"
              onClick={handleEndSession}
              disabled={isSummarizing}
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isSummarizing ? "Summarizing..." : "End Session"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRestartSession}
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-canvas px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart Run
            </button>
          )}
        </div>
      </div>

      {/* Main Two-Column Session Room */}
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        {/* Left Stage: Expressive 2D Avatar & Context */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-soft">
            <ClientAvatar2D
              client={client}
              emotionalState={emotionalState}
              showHint={showEmotionalHint}
              isThinking={isSending}
            />

            {/* Optional trust telemetry (visible with Hints ON or after session completes) */}
            {(showEmotionalHint || status === "completed") && (
              <div className="mt-5 space-y-2 border-t border-border/80 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    Live Clinical Signal
                  </span>
                  <Badge variant={client.accentTone === "sage" ? "sage" : "slate"}>
                    Tier {unlockedTier} · {activeTierMeta.label}
                  </Badge>
                </div>
                <TrustMeter
                  score={trustScore}
                  label="Current trust level"
                  tone={client.accentTone}
                />
              </div>
            )}
          </div>

          {/* Prior Session Memory Panel (Cross-Session Continuity) */}
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
            <button
              type="button"
              onClick={() => setMemoryExpanded((v) => !v)}
              className="focus-ring flex w-full items-center justify-between rounded-lg text-left"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Brain className="h-4 w-4 text-sage-600" />
                Prior Session Memory
                <Badge variant={priorSummaries.length > 0 ? "sage" : "neutral"}>
                  {priorSummaries.length}
                </Badge>
              </span>
              {memoryExpanded ? (
                <ChevronUp className="h-4 w-4 text-ink-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 text-ink-muted" />
              )}
            </button>

            {memoryExpanded && (
              <div className="mt-3 space-y-2.5 border-t border-border/70 pt-3">
                {priorSummaries.length === 0 ? (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    No prior Clinical Session Summaries yet. Ending this
                    appointment will generate a summary injected automatically
                    into Session {appointment.sessionNumber + 1}.
                  </p>
                ) : (
                  priorSummaries.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-sage-200/80 bg-sage-50/40 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-sage-700">
                          Session {item.sessionNumber} Memory
                        </span>
                        <span className="text-ink-muted">
                          Trust {item.trustScoreAtClose}/100
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                        {item.summaryText}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Dialogue Stream or Completed Summary */}
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
          {/* Transcript Header */}
          <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5">
            <div>
              <p className="text-xs font-semibold text-ink">
                Session Dialogue
              </p>
              <p className="text-[11px] text-ink-muted">
                {appointment.sessionFocus}
              </p>
            </div>
            {status === "completed" && (
              <Badge variant="sage">
                <CheckCircle2 className="h-3 w-3" />
                Session Closed
              </Badge>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-canvas/55 px-5 py-5">
            {messages.map((msg) => {
              const isClient = msg.role === "client";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isClient ? "items-start" : "items-end"
                  }`}
                >
                  <span className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                    {isClient ? client.name : "You (Trainee)"}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-card ${
                      isClient
                        ? "rounded-tl-md border border-border bg-surface text-ink"
                        : "rounded-tr-md bg-sage-600 text-white"
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* Optional per-turn hint metadata when Emotional Hints toggle is ON */}
                  {isClient && showEmotionalHint && msg.emotionalState && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1">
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
                          {msg.trustDelta > 0 ? `+${msg.trustDelta}` : msg.trustDelta}{" "}
                          trust
                        </Badge>
                      )}
                      {typeof msg.unlockedTier === "number" && (
                        <Badge variant="slate">T{msg.unlockedTier}</Badge>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-tl-md border border-border bg-surface px-4 py-3 text-xs text-ink-muted shadow-card">
                  {client.name} is pausing to respond...
                </div>
              </div>
            )}

            <div ref={transcriptEndRef} />
          </div>

          {errorMessage && (
            <div className="flex items-center gap-2 border-t border-terracotta-200 bg-terracotta-50 px-5 py-2.5 text-xs text-terracotta-600">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Composer (Active Session) */}
          {status === "in_progress" ? (
            <div className="border-t border-border/80 bg-surface p-4">
              {messages.length <= 2 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      disabled={isSending}
                      className="focus-ring rounded-full border border-border bg-canvas px-3 py-1.5 text-left text-[11px] font-medium text-ink-secondary transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700 disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex items-end gap-2.5"
              >
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  rows={2}
                  placeholder={`Respond to ${client.name}... (Shift+Enter for new line)`}
                  disabled={isSending}
                  className="focus-ring max-h-32 flex-1 resize-none rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isSending || !draft.trim()}
                  className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sage-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          ) : (
            <div className="border-t border-border/80 bg-canvas px-5 py-3 text-center text-xs text-ink-secondary">
              Session completed. Review the Clinical Session Summary and debrief
              below, or return to the{" "}
              <Link
                href={`/calendar?client=${client.slug}`}
                className="font-semibold text-sage-700 hover:underline"
              >
                Appointment Calendar
              </Link>
              .
            </div>
          )}
        </section>
      </div>

      {/* Session-End Clinical Session Summary & Hidden Reasoning Debrief */}
      {status === "completed" && summary && (
        <section className="space-y-5 rounded-2xl border border-sage-200 bg-surface p-6 shadow-soft">
          <div className="flex flex-col gap-3 border-b border-border/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-sage-600">
                <Sparkles className="h-3.5 w-3.5" />
                Clinical Session Summary Generated
              </p>
              <h2 className="mt-1 font-serif text-xl font-semibold text-ink">
                {client.name} · Session {summary.sessionNumber} Memory Saved
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="sage">
                Trust {startingTrust} → {summary.trustScoreAtClose} / 100
              </Badge>
              <Badge variant="neutral" className="capitalize">
                Closed: {summary.emotionalStateAtClose}
              </Badge>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-ink-secondary">
            {summary.summaryText}
          </p>

          <div className="rounded-xl border border-border bg-canvas p-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Key Disclosures &amp; Continuity Notes
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-ink-secondary">
              {summary.keyDisclosures.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-sage-200 bg-sage-50/55 p-4 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between">
            <p>
              This summary is saved locally and will automatically inject into{" "}
              <strong className="font-semibold text-ink">
                Session {summary.sessionNumber + 1}
              </strong>
              &rsquo;s prompt. Upload your handwritten SOAP/DAP note next to
              automatically unlock Session {summary.sessionNumber + 1}.
            </p>
            <Link
              href={`/notes?client=${client.slug}&appointment=${appointment.id}`}
              className="focus-ring inline-flex shrink-0 items-center justify-center rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
            >
              Upload Session Note
            </Link>
          </div>

          {/* Internal Thought Debrief Accordion */}
          <div className="rounded-xl border border-border bg-canvas">
            <button
              type="button"
              onClick={() => setDebriefExpanded((v) => !v)}
              className="focus-ring flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-ink"
            >
              <span>
                Turn-by-Turn Hidden Reasoning Debrief ({debriefTurns.length}{" "}
                turns)
              </span>
              {debriefExpanded ? (
                <ChevronUp className="h-4 w-4 text-ink-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 text-ink-muted" />
              )}
            </button>

            {debriefExpanded && (
              <ol className="divide-y divide-border/70 border-t border-border/70 px-4">
                {debriefTurns.map((turn, idx) => (
                  <li key={turn.id} className="py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        Turn {idx + 1} · {turn.emotionalState}
                      </span>
                      <div className="flex items-center gap-1.5">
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
                        {typeof turn.trustScoreAfter === "number" && (
                          <span className="text-[11px] font-medium text-ink-muted">
                            → {turn.trustScoreAfter}/100
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 italic text-ink-secondary">
                      &ldquo;{turn.internalThought}&rdquo;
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
