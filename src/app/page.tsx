import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Unlock,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import { TrustMeter } from "@/components/ui/TrustMeter";
import {
  getClients,
  getEvaluatedAppointments,
} from "@/lib/clinic-repository";
import {
  computeClinicOverviewStats,
  formatShortDate,
  getTierForTrustScore,
} from "@/lib/session-logic";

const MILESTONE_STATUS = [
  {
    id: "M1",
    title: "App Shell, Roster, Calendar & Schemas",
    description:
      "Navigation, Nethmi & Liam personas, weekly lock/unlock calendar, and TypeScript schemas.",
    active: true,
  },
  {
    id: "M2",
    title: "Therapy Session Room & AI Contract",
    description:
      "Expressive 2D avatar states, structured JSON client turns, and cross-session memory.",
    active: false,
  },
  {
    id: "M3",
    title: "Practice Room (Environment & Attire)",
    description:
      "2D seating arrangement, desk barrier tracking, and deterministic attire grading.",
    active: false,
  },
  {
    id: "M4",
    title: "Session Notes & Clinical Debrief",
    description:
      "Handwritten notebook photo uploads (SOAP/DAP tags) paired with reflection checklists.",
    active: false,
  },
];

export default function HomePage() {
  const clients = getClients();
  const appointments = getEvaluatedAppointments();
  const stats = computeClinicOverviewStats(clients, appointments);

  const clientById = new Map(clients.map((c) => [c.id, c]));
  const openSlots = appointments.filter((a) => a.isUnlocked);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Luvia Clinic • By Pegasus Canopy"
        title="Clinical Readiness Workspace"
        description="Practice clinical intuition before your first real patient. Milestone 1 establishes the calm app shell, longitudinal client personas, appointment lock logic, and TypeScript data schemas."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/clients"
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            >
              Client Roster
            </Link>
            <Link
              href="/calendar"
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
            >
              Open Calendar
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />

      {/* Key Baseline Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Active Personas
            </span>
            <Users className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {stats.totalClients}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Nethmi &amp; Liam seeded
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Ready / Scheduled
            </span>
            <Unlock className="h-4 w-4 text-slatec-500" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {stats.unlockedSessions + stats.scheduledSessions}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {stats.scheduledSessions} scheduled · {stats.unlockedSessions}{" "}
            available
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Locked Sessions
            </span>
            <Lock className="h-4 w-4 text-amberc-500" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {stats.lockedSessions}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Awaiting prior session + note
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              Avg. Starting Trust
            </span>
            <ShieldCheck className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-3 font-serif text-3xl font-semibold text-ink">
            {stats.averageStartingTrust}
            <span className="ml-1 font-sans text-sm font-normal text-ink-muted">
              / 100
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Tier 1 · Guarded baseline
          </p>
        </div>
      </section>

      {/* Main Content Split */}
      <section className="grid gap-6 lg:grid-cols-3">
        {/* Client Preview */}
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
              const tier = getTierForTrustScore(
                client,
                client.currentTrustScore
              );
              const clientSlots = appointments.filter(
                (a) => a.clientId === client.id
              );
              const unlockedCount = clientSlots.filter(
                (a) => a.isUnlocked
              ).length;

              return (
                <Link
                  key={client.id}
                  href={`/clients/${client.slug}`}
                  className="focus-ring group flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-card transition-all hover:border-sage-300 hover:shadow-soft"
                >
                  <div>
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

                    <div className="mt-4">
                      <TrustMeter
                        score={client.currentTrustScore}
                        label="Starting trust"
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

        {/* Unlocked Upcoming Sessions */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Open Sessions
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
            {openSlots.map((slot) => {
              const client = clientById.get(slot.clientId);
              return (
                <Link
                  key={slot.id}
                  href={`/calendar?client=${client?.slug ?? ""}`}
                  className="focus-ring block rounded-xl border border-border bg-canvas p-3.5 transition-colors hover:border-sage-300 hover:bg-sage-50/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {client?.name} · Session {slot.sessionNumber}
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
                  <p className="mt-1.5 text-[11px] font-medium text-ink-muted">
                    {slot.dayOfWeek}, {formatShortDate(slot.dateISO)} ·{" "}
                    {slot.startTime}–{slot.endTime}
                  </p>
                </Link>
              );
            })}

            <div className="rounded-xl border border-amberc-200/80 bg-amberc-50/50 p-3 text-xs text-amberc-600">
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {stats.lockedSessions} future sessions remain locked until
                  each preceding appointment and post-session SOAP/DAP note are
                  completed.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Milestone Scope Tracker */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">
              Build Roadmap
            </h2>
            <p className="text-xs text-ink-secondary">
              Built one milestone at a time — AI chat logic is intentionally
              deferred to Milestone 2.
            </p>
          </div>
          <Badge variant="sage">Milestone 1 Active</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {MILESTONE_STATUS.map((milestone) => (
            <div
              key={milestone.id}
              className={`rounded-xl border p-4 ${
                milestone.active
                  ? "border-sage-300 bg-sage-50/60"
                  : "border-border bg-canvas"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] font-bold uppercase tracking-[0.12em] ${
                    milestone.active ? "text-sage-700" : "text-ink-muted"
                  }`}
                >
                  {milestone.id}
                </span>
                {milestone.active ? (
                  <CheckCircle2 className="h-4 w-4 text-sage-600" />
                ) : (
                  <span className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                    Pending
                  </span>
                )}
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
