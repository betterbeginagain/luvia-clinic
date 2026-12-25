"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  FileText,
  Flame,
  Lock,
  MessageSquare,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { computeNoteStreakDays } from "@/lib/notes-helpers";
import {
  evaluateAppointments,
  formatShortDate,
  getTierForTrustScore,
} from "@/lib/session-logic";
import {
  applyLocalOverridesToAppointments,
  loadAllPracticeSetups,
  loadAllSessionNotes,
  loadAllSessionStates,
} from "@/lib/session-storage";
import type {
  AppointmentSlot,
  ClientPersona,
  PersistedPracticeSetup,
  PersistedSessionState,
  StoredSessionNote,
} from "@/types/clinic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import { TrustMeter } from "@/components/ui/TrustMeter";

interface SupervisionDashboardProps {
  clients: ClientPersona[];
  seedAppointments: AppointmentSlot[];
}

const MILESTONE_STATUS = [
  {
    id: "M1",
    title: "App Shell, Roster, Calendar & Schemas",
    description:
      "Navigation, Nethmi & Liam personas, weekly lock/unlock calendar, and TypeScript schemas.",
  },
  {
    id: "M2",
    title: "Therapy Session Room & AI Contract",
    description:
      "Expressive 2D avatar states, structured JSON client turns, and cross-session memory.",
  },
  {
    id: "M3",
    title: "Practice Room (Environment & Attire)",
    description:
      "2D seating arrangement, desk barrier tracking, and deterministic attire grading.",
  },
  {
    id: "M4",
    title: "Session Notes & Supervision Dashboard",
    description:
      "Handwritten SOAP/DAP uploads, automatic unlock sync, and Recharts progress visuals.",
  },
];

export function SupervisionDashboard({
  clients,
  seedAppointments,
}: SupervisionDashboardProps) {
  const [hydrated, setHydrated] = useState(false);
  const [appointments, setAppointments] =
    useState<AppointmentSlot[]>(seedAppointments);
  const [sessionStates, setSessionStates] = useState<PersistedSessionState[]>(
    []
  );
  const [practiceSetups, setPracticeSetups] = useState<
    PersistedPracticeSetup[]
  >([]);
  const [notes, setNotes] = useState<StoredSessionNote[]>([]);

  useEffect(() => {
    setAppointments(applyLocalOverridesToAppointments(seedAppointments));
    setSessionStates(loadAllSessionStates());
    setPracticeSetups(loadAllPracticeSetups());
    setNotes(loadAllSessionNotes());
    setHydrated(true);
  }, [seedAppointments]);

  const evaluated = useMemo(
    () => evaluateAppointments(appointments),
    [appointments]
  );

  const clientById = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const practiceByClient = useMemo(
    () => new Map(practiceSetups.map((p) => [p.clientId, p])),
    [practiceSetups]
  );

  const completedCount = evaluated.filter((a) => a.status === "completed").length;
  const lockedCount = evaluated.filter((a) => a.status === "locked").length;
  const openSlots = evaluated.filter(
    (a) => a.isUnlocked && a.status !== "completed"
  );
  const noteStreak = useMemo(() => computeNoteStreakDays(notes), [notes]);

  const averageRoomScore = useMemo(() => {
    if (practiceSetups.length === 0) return null;
    const sum = practiceSetups.reduce(
      (acc, p) => acc + p.evaluation.overallScore,
      0
    );
    return Math.round(sum / practiceSetups.length);
  }, [practiceSetups]);

  // Build trust progression chart series across S1..S4 per client
  const trustChartData = useMemo(() => {
    const stateMap = new Map(sessionStates.map((s) => [s.appointmentId, s]));
    const sessions = [1, 2, 3, 4];

    return sessions.map((sessionNum) => {
      const point: Record<string, string | number | null> = {
        session: `Session ${sessionNum}`,
      };

      for (const client of clients) {
        const appt = seedAppointments.find(
          (a) => a.clientId === client.id && a.sessionNumber === sessionNum
        );
        const state = appt ? stateMap.get(appt.id) : undefined;
        if (state) {
          point[client.name] = state.trustScore;
        } else if (sessionNum === 1) {
          point[client.name] = client.startingTrustScore;
        } else {
          point[client.name] = null;
        }
      }

      return point;
    });
  }, [clients, seedAppointments, sessionStates]);

  // Latest room setup chart series
  const roomChartData = useMemo(
    () =>
      clients.map((client) => {
        const setup = practiceByClient.get(client.id);
        return {
          client: client.name,
          Overall: setup?.evaluation.overallScore ?? 0,
          Room: setup?.evaluation.environmentScore ?? 0,
          Attire: setup?.evaluation.attireScore ?? 0,
          hasData: Boolean(setup),
        };
      }),
    [clients, practiceByClient]
  );

  const hasAnyRoomScore = practiceSetups.length > 0;

  return (
    <div className="space-y-8">
      {/* KPI Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Completed Appointments
            </span>
            <CheckCircle2 className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {completedCount}
            <span className="ml-1 font-sans text-sm font-normal text-ink-muted">
              / {evaluated.length}
            </span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
            <div
              className="h-full rounded-full bg-sage-500 transition-all"
              style={{
                width: `${
                  evaluated.length > 0
                    ? Math.round((completedCount / evaluated.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Practice Room Readiness
            </span>
            <Compass className="h-4 w-4 text-slatec-500" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {averageRoomScore !== null ? averageRoomScore : "—"}
            {averageRoomScore !== null && (
              <span className="ml-1 font-sans text-sm font-normal text-ink-muted">
                / 100
              </span>
            )}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {practiceSetups.length} of {clients.length} rooms graded
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Note Upload Streak
            </span>
            <Flame className="h-4 w-4 text-amberc-500" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {noteStreak}
            <span className="ml-1 font-sans text-sm font-normal text-ink-muted">
              {noteStreak === 1 ? "day" : "days"}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {notes.length} handwritten{" "}
            {notes.length === 1 ? "note" : "notes"} archived
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Active Client Roster
            </span>
            <Users className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {clients.length}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {lockedCount} upcoming {lockedCount === 1 ? "session" : "sessions"}{" "}
            locked
          </p>
        </div>
      </section>

      {/* Recharts Longitudinal Progress Visualizations */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Trust Growth Line Chart */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-soft">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink">
                Trust Score Progression
              </h2>
              <p className="text-xs text-ink-secondary">
                Longitudinal trust trajectory per client across Sessions 1–4
                (dashed lines show Tier 2 &amp; Tier 3 thresholds).
              </p>
            </div>
            <Link
              href="/session"
              className="focus-ring text-xs font-semibold text-sage-700 hover:underline"
            >
              Session Room →
            </Link>
          </div>

          <div className="h-64 w-full">
            {hydrated ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trustChartData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD2" />
                  <XAxis
                    dataKey="session"
                    tick={{ fontSize: 11, fill: "#6F7F7B" }}
                    axisLine={{ stroke: "#E4DDD2" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: "#6F7F7B" }}
                    axisLine={{ stroke: "#E4DDD2" }}
                    tickLine={false}
                  />
                  <ReferenceLine
                    y={40}
                    stroke="#B87D4B"
                    strokeDasharray="4 4"
                    label={{
                      value: "T2 (40)",
                      position: "insideTopRight",
                      fill: "#986337",
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={75}
                    stroke="#5A7D6C"
                    strokeDasharray="4 4"
                    label={{
                      value: "T3 (75)",
                      position: "insideTopRight",
                      fill: "#395145",
                      fontSize: 10,
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E4DDD2",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    type="monotone"
                    dataKey="Nethmi"
                    stroke="#5A7D6C"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: "#5A7D6C" }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="Liam"
                    stroke="#526675"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: "#526675" }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl bg-canvas text-xs text-ink-muted">
                Loading progression chart...
              </div>
            )}
          </div>
        </div>

        {/* Practice Room Setup Scores Bar Chart */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-soft">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink">
                Practice Room Setup Scores
              </h2>
              <p className="text-xs text-ink-secondary">
                Latest environment, attire, and overall readiness scores saved
                per client.
              </p>
            </div>
            <Link
              href="/practice"
              className="focus-ring text-xs font-semibold text-sage-700 hover:underline"
            >
              Open Practice Room →
            </Link>
          </div>

          <div className="h-64 w-full">
            {!hydrated ? (
              <div className="flex h-full items-center justify-center rounded-xl bg-canvas text-xs text-ink-muted">
                Loading room scores...
              </div>
            ) : !hasAnyRoomScore ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-canvas px-6 text-center">
                <Compass className="h-7 w-7 text-ink-muted" />
                <p className="mt-2.5 text-sm font-semibold text-ink">
                  No room setups graded yet
                </p>
                <p className="mt-1 max-w-xs text-xs text-ink-secondary">
                  Visit the Practice Room and click{" "}
                  <strong>Check Room Setup</strong> to populate readiness scores
                  here.
                </p>
                <Link
                  href="/practice"
                  className="focus-ring mt-3 rounded-xl bg-sage-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sage-700"
                >
                  Practice Room
                </Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={roomChartData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4DDD2" />
                  <XAxis
                    dataKey="client"
                    tick={{ fontSize: 12, fill: "#4D5D5A" }}
                    axisLine={{ stroke: "#E4DDD2" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: "#6F7F7B" }}
                    axisLine={{ stroke: "#E4DDD2" }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E4DDD2",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="Overall"
                    fill="#476556"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar dataKey="Room" fill="#7FA087" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Attire" fill="#526675" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Client Preview & Open Sessions */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Assigned Client Roster
            </h2>
            <Link
              href="/clients"
              className="focus-ring inline-flex items-center gap-1 text-xs font-semibold text-sage-700 hover:underline"
            >
              Inspect all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {clients.map((client) => {
              const latestSession = sessionStates
                .filter((s) => s.clientId === client.id)
                .sort((a, b) => b.sessionNumber - a.sessionNumber)[0];
              const activeTrust =
                latestSession?.trustScore ?? client.startingTrustScore;
              const tier = getTierForTrustScore(client, activeTrust);
              const clientSlots = evaluated.filter(
                (a) => a.clientId === client.id
              );
              const unlockedCount = clientSlots.filter(
                (a) => a.isUnlocked
              ).length;
              const roomSetup = practiceByClient.get(client.id);

              return (
                <Link
                  key={client.id}
                  href={`/clients/${client.slug}`}
                  className="focus-ring group flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-card transition-all hover:border-sage-300 hover:shadow-soft"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <AvatarMark
                          initials={client.avatarInitials}
                          tone={client.accentTone}
                        />
                        <div>
                          <h3 className="font-serif text-lg font-semibold text-ink group-hover:text-sage-700">
                            {client.name}{" "}
                            <span className="font-sans text-sm font-normal text-ink-muted">
                              · {client.age}
                            </span>
                          </h3>
                          <p className="text-xs font-medium text-ink-secondary">
                            {client.archetype}
                          </p>
                        </div>
                      </div>
                      {roomSetup && (
                        <Badge variant="sage">
                          Room {roomSetup.evaluation.overallScore}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-4">
                      <TrustMeter
                        score={activeTrust}
                        label={
                          latestSession ? "Latest trust" : "Starting trust"
                        }
                        showTierTicks={false}
                        tone={client.accentTone}
                      />
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                      <strong className="font-semibold text-ink">
                        Tier {tier.level} ({tier.label}):
                      </strong>{" "}
                      {tier.summary}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs">
                    <span className="text-ink-muted">
                      {unlockedCount} of {clientSlots.length} sessions unlocked
                    </span>
                    <span className="font-semibold text-sage-700">
                      Open dossier →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Open Sessions & Quick Actions */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Next Actions
            </h2>
            <Link
              href="/calendar"
              className="focus-ring inline-flex items-center gap-1 text-xs font-semibold text-sage-700 hover:underline"
            >
              Calendar
              <CalendarDays className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
            {openSlots.slice(0, 3).map((slot) => {
              const client = clientById.get(slot.clientId);
              return (
                <Link
                  key={slot.id}
                  href={`/session/${slot.id}`}
                  className="focus-ring block rounded-xl border border-border bg-canvas p-3.5 transition-colors hover:border-sage-300 hover:bg-sage-50/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <MessageSquare className="h-3.5 w-3.5 text-sage-600" />
                      {client?.name} · S{slot.sessionNumber}
                    </p>
                    <Badge
                      variant={slot.status === "scheduled" ? "sage" : "slate"}
                    >
                      {slot.status === "scheduled" ? "Scheduled" : "Unlocked"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-secondary">
                    {slot.sessionTitle}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-ink-muted">
                    {slot.dayOfWeek}, {formatShortDate(slot.dateISO)} ·{" "}
                    {slot.startTime}–{slot.endTime}
                  </p>
                </Link>
              );
            })}

            <Link
              href="/notes"
              className="focus-ring flex items-center justify-between rounded-xl border border-sage-200 bg-sage-50/60 p-3 text-xs font-semibold text-sage-700 hover:bg-sage-100/70"
            >
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Upload Handwritten Note
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            {lockedCount > 0 && (
              <div className="rounded-xl border border-amberc-200/80 bg-amberc-50/50 p-3 text-xs text-amberc-600">
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {lockedCount} future{" "}
                    {lockedCount === 1 ? "session remains" : "sessions remain"}{" "}
                    locked until the prior session and SOAP/DAP note are saved.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Complete MVP Roadmap */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">
              MVP Build Roadmap
            </h2>
            <p className="text-xs text-ink-secondary">
              All four MVP milestones are complete — longitudinal training loop
              is live end to end.
            </p>
          </div>
          <Badge variant="sage">Milestones 1–4 Complete</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {MILESTONE_STATUS.map((milestone) => (
            <div
              key={milestone.id}
              className="rounded-xl border border-sage-300 bg-sage-50/60 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-sage-700">
                  {milestone.id}
                </span>
                <CheckCircle2 className="h-4 w-4 text-sage-600" />
              </div>
              <p className="mt-2 text-sm font-semibold text-ink">
                {milestone.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {milestone.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
