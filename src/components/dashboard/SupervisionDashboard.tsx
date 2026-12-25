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
import { CLOUD_SYNC_EVENT } from "@/lib/cloud-sync";
import { computeNoteStreakDays } from "@/lib/notes-helpers";
import { evaluateAppointments, formatShortDate } from "@/lib/session-logic";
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
    const load = () => {
      setAppointments(applyLocalOverridesToAppointments(seedAppointments));
      setSessionStates(loadAllSessionStates());
      setPracticeSetups(loadAllPracticeSetups());
      setNotes(loadAllSessionNotes());
      setHydrated(true);
    };
    load();
    window.addEventListener(CLOUD_SYNC_EVENT, load);
    return () => window.removeEventListener(CLOUD_SYNC_EVENT, load);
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

  const trustChartData = useMemo(() => {
    const stateMap = new Map(sessionStates.map((s) => [s.appointmentId, s]));
    return [1, 2, 3, 4].map((sessionNum) => {
      const point: Record<string, string | number | null> = {
        session: `S${sessionNum}`,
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

  const roomChartData = useMemo(
    () =>
      clients.map((client) => {
        const setup = practiceByClient.get(client.id);
        return {
          client: client.name,
          Overall: setup?.evaluation.overallScore ?? 0,
          Room: setup?.evaluation.environmentScore ?? 0,
          Attire: setup?.evaluation.attireScore ?? 0,
        };
      }),
    [clients, practiceByClient]
  );

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {completedCount}
            <span className="ml-1 font-sans text-sm font-normal text-ink-muted">
              / {evaluated.length}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Room Score</span>
            <Compass className="h-4 w-4 text-slatec-500" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {averageRoomScore !== null ? averageRoomScore : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Note Streak</span>
            <Flame className="h-4 w-4 text-amberc-500" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {noteStreak}d
            <span className="ml-1.5 font-sans text-xs font-normal text-ink-muted">
              ({notes.length} notes)
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Clients</span>
            <Users className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {clients.length}
          </p>
        </div>
      </section>

      {/* Charts */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-serif text-base font-semibold text-ink">
              Trust Growth
            </h2>
            <Link
              href="/session"
              className="focus-ring text-xs font-semibold text-sage-700 hover:underline"
            >
              Open →
            </Link>
          </div>
          <div className="h-60 w-full">
            {hydrated ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trustChartData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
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
                  <ReferenceLine y={40} stroke="#B87D4B" strokeDasharray="4 4" />
                  <ReferenceLine y={75} stroke="#5A7D6C" strokeDasharray="4 4" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E4DDD2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  {clients.map((client, idx) => {
                    const palette = ["#5A7D6C", "#526675", "#B87D4B", "#7FA087", "#A85E4E"];
                    const stroke = palette[idx % palette.length];
                    return (
                      <Line
                        key={client.id}
                        type="monotone"
                        dataKey={client.name}
                        stroke={stroke}
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: stroke }}
                        connectNulls
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-xl bg-canvas" />
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-serif text-base font-semibold text-ink">
              Room Readiness
            </h2>
            <Link
              href="/practice"
              className="focus-ring text-xs font-semibold text-sage-700 hover:underline"
            >
              Practice →
            </Link>
          </div>
          <div className="h-60 w-full">
            {!hydrated ? (
              <div className="h-full rounded-xl bg-canvas" />
            ) : practiceSetups.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-canvas text-center">
                <Compass className="h-6 w-6 text-ink-muted" />
                <Link
                  href="/practice"
                  className="focus-ring mt-3 rounded-xl bg-sage-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sage-700"
                >
                  Grade Setup
                </Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={roomChartData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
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
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Overall" fill="#476556" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Room" fill="#7FA087" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Attire" fill="#526675" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Clients & Next Up */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {clients.map((client) => {
            const latestSession = sessionStates
              .filter((s) => s.clientId === client.id)
              .sort((a, b) => b.sessionNumber - a.sessionNumber)[0];
            const activeTrust =
              latestSession?.trustScore ?? client.startingTrustScore;
            const roomSetup = practiceByClient.get(client.id);

            return (
              <Link
                key={client.id}
                href={`/clients/${client.slug}`}
                className="focus-ring group flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-card transition-all hover:border-sage-300 hover:shadow-soft"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <AvatarMark
                      initials={client.avatarInitials}
                      tone={client.accentTone}
                    />
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-ink group-hover:text-sage-700">
                        {client.name}
                      </h3>
                      <p className="text-xs text-ink-muted">
                        {client.archetype}
                      </p>
                    </div>
                  </div>
                  {roomSetup && (
                    <Badge variant="sage">
                      {roomSetup.evaluation.overallScore}
                    </Badge>
                  )}
                </div>

                <div className="mt-5">
                  <TrustMeter
                    score={activeTrust}
                    label="Trust"
                    showTierTicks={false}
                    tone={client.accentTone}
                  />
                </div>
              </Link>
            );
          })}
        </div>

        <div className="space-y-2.5 rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="mb-1 flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Up Next
            </h2>
            <Link
              href="/calendar"
              className="focus-ring text-xs text-sage-700 hover:underline"
            >
              <CalendarDays className="h-3.5 w-3.5" />
            </Link>
          </div>

          {openSlots.slice(0, 2).map((slot) => {
            const client = clientById.get(slot.clientId);
            return (
              <Link
                key={slot.id}
                href={`/session/${slot.id}`}
                className="focus-ring flex items-center justify-between rounded-xl border border-border bg-canvas px-3.5 py-2.5 hover:border-sage-300"
              >
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <MessageSquare className="h-3.5 w-3.5 text-sage-600" />
                    {client?.name} · S{slot.sessionNumber}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {slot.dayOfWeek}, {formatShortDate(slot.dateISO)}
                  </p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
              </Link>
            );
          })}

          <Link
            href="/notes"
            className="focus-ring flex items-center justify-between rounded-xl border border-sage-200 bg-sage-50/60 px-3.5 py-2.5 text-xs font-semibold text-sage-700 hover:bg-sage-100/70"
          >
            <span className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5" />
              Upload Note
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          {lockedCount > 0 && (
            <p className="flex items-center gap-1.5 px-1 pt-1 text-[11px] text-ink-muted">
              <Lock className="h-3 w-3 text-amberc-600" />
              {lockedCount} locked
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
