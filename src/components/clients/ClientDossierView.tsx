import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Compass,
  Lock,
  ShieldCheck,
  Shirt,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { ClientPersona, EvaluatedAppointment } from "@/types/clinic";
import {
  formatAttireLabel,
  formatShortDate,
  getTierForTrustScore,
} from "@/lib/session-logic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import { TrustMeter } from "@/components/ui/TrustMeter";

interface ClientDossierViewProps {
  client: ClientPersona;
  appointments: EvaluatedAppointment[];
}

export function ClientDossierView({
  client,
  appointments,
}: ClientDossierViewProps) {
  const currentTier = getTierForTrustScore(client, client.currentTrustScore);
  const positiveTriggers = client.triggers.filter(
    (t) => t.effect === "positive"
  );
  const negativeTriggers = client.triggers.filter(
    (t) => t.effect === "negative"
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/clients"
          className="focus-ring inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Client Roster
        </Link>

        <Link
          href={`/calendar?client=${client.slug}`}
          className="focus-ring inline-flex items-center gap-2 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Open {client.name}&rsquo;s Calendar
        </Link>
      </div>

      {/* Hero Summary Card */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-soft sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-5">
            <AvatarMark
              initials={client.avatarInitials}
              tone={client.accentTone}
              size="lg"
            />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sage-600">
                Client Clinical Dossier
              </p>
              <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">
                {client.name}{" "}
                <span className="font-sans text-lg font-normal text-ink-muted">
                  · Age {client.age}
                </span>
              </h1>
              <p className="mt-1 text-sm font-medium text-ink-secondary">
                {client.archetype} — {client.roleSummary}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant={client.accentTone === "sage" ? "sage" : "slate"}>
                  <ShieldCheck className="h-3 w-3" />
                  Tier {currentTier.level} · {currentTier.label}
                </Badge>
                <Badge variant="neutral" className="capitalize">
                  Baseline State: {client.defaultEmotionalState}
                </Badge>
                <Badge variant="neutral">
                  {client.plannedSessions} Planned Sessions
                </Badge>
              </div>
            </div>
          </div>

          <div className="w-full rounded-xl border border-border bg-canvas p-4 md:w-72">
            <TrustMeter
              score={client.currentTrustScore}
              label="Baseline trust score"
              tone={client.accentTone}
            />
          </div>
        </div>

        <div className="mt-6 grid gap-6 border-t border-border/80 pt-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Intake Background
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              {client.intakeSummary}
            </p>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Presenting Concerns
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm text-ink-secondary">
              {client.presentingConcerns.map((concern) => (
                <li key={concern} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sage-500" />
                  <span>{concern}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Progressive Disclosure Ladder */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            Progressive Disclosure Ladder
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Disclosure evolves across appointments as trust builds. AI dialogue
            enforcement activates in Milestone 2.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {client.disclosureTiers.map((tier) => {
            const unlocked = client.currentTrustScore >= tier.minTrust;
            return (
              <div
                key={tier.level}
                className={`rounded-2xl border p-5 shadow-card ${
                  unlocked
                    ? "border-sage-200 bg-sage-50/40"
                    : "border-border bg-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
                    Tier {tier.level} · {tier.minTrust}–{tier.maxTrust}
                  </span>
                  {unlocked ? (
                    <Badge variant="sage">
                      <CheckCircle2 className="h-3 w-3" />
                      Unlocked
                    </Badge>
                  ) : (
                    <Badge variant="amber">
                      <Lock className="h-3 w-3" />
                      Gated
                    </Badge>
                  )}
                </div>
                <h3 className="mt-2 font-serif text-lg font-semibold text-ink">
                  {tier.label}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  {tier.summary}
                </p>
                <ul className="mt-4 space-y-1.5 border-t border-border/70 pt-3 text-xs text-ink-secondary">
                  {tier.keyThemes.map((theme) => (
                    <li key={theme} className="flex items-start gap-2">
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          unlocked ? "bg-sage-500" : "bg-border-strong"
                        }`}
                      />
                      <span>{theme}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Triggers + Environment Baseline Schema Preview */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
          <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-ink">
            <TrendingUp className="h-4 w-4 text-sage-600" />
            Trust-Building Factors
          </h2>
          <ul className="mt-4 space-y-3">
            {positiveTriggers.map((trigger) => (
              <li
                key={trigger.id}
                className="rounded-xl border border-sage-200/70 bg-sage-50/40 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    {trigger.label}
                  </span>
                  <Badge variant="sage">+{trigger.estimatedTrustImpact}</Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {trigger.description}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
          <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-ink">
            <TrendingDown className="h-4 w-4 text-terracotta-500" />
            Trust-Lowering Triggers
          </h2>
          <ul className="mt-4 space-y-3">
            {negativeTriggers.map((trigger) => (
              <li
                key={trigger.id}
                className="rounded-xl border border-terracotta-200/70 bg-terracotta-50/40 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    {trigger.label}
                  </span>
                  <Badge variant="terracotta">
                    {trigger.estimatedTrustImpact}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {trigger.description}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Practice Room Readiness Metadata (Schema only for M3) */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-semibold text-ink">
            Environment &amp; Attire Profile
          </h2>
          <Badge variant="neutral">Used in Practice Room · M3</Badge>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-border bg-canvas p-4">
            <Compass className="mt-0.5 h-4 w-4 text-sage-600" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Seating Preference
              </p>
              <p className="mt-1 text-sm font-medium text-ink">
                ~{client.idealChairAngleDegrees}° angled seating ·{" "}
                {client.prefersNoDeskBarrier
                  ? "No desk barrier"
                  : "Optional desk"}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-border bg-canvas p-4">
            <Shirt className="mt-0.5 h-4 w-4 text-slatec-500" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Attire Sensitivity
              </p>
              <p className="mt-1 text-sm font-medium text-ink">
                Preferred:{" "}
                {client.preferredAttire.map(formatAttireLabel).join(", ")}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Avoid:{" "}
                {client.sensitiveAttire.map(formatAttireLabel).join(", ")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Client Session Sequence */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">
              Longitudinal Session Sequence
            </h2>
            <p className="text-xs text-ink-secondary">
              Sessions 2–4 remain locked until the prior session and SOAP/DAP
              post-session note are completed.
            </p>
          </div>
          <Link
            href={`/calendar?client=${client.slug}`}
            className="focus-ring text-xs font-semibold text-sage-700 hover:underline"
          >
            Manage in Calendar
          </Link>
        </div>

        <ol className="divide-y divide-border/80">
          {appointments.map((slot) => (
            <li
              key={slot.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${
                    slot.isUnlocked
                      ? "border-sage-200 bg-sage-50 text-sage-700"
                      : "border-amberc-200 bg-amberc-50 text-amberc-600"
                  }`}
                >
                  {slot.isUnlocked ? `S${slot.sessionNumber}` : <Lock className="h-3.5 w-3.5" />}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Session {slot.sessionNumber}: {slot.sessionTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {slot.dayOfWeek}, {formatShortDate(slot.dateISO)} ·{" "}
                    {slot.startTime}–{slot.endTime} ({slot.durationMinutes} min)
                  </p>
                  {!slot.isUnlocked && slot.lockReasons.length > 0 && (
                    <p className="mt-1 text-xs text-amberc-600">
                      {slot.lockReasons.join(" ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:text-right">
                {slot.status === "scheduled" && (
                  <Badge variant="sage">Scheduled</Badge>
                )}
                {slot.status === "unlocked" && (
                  <Badge variant="slate">Unlocked</Badge>
                )}
                {slot.status === "completed" && (
                  <Badge variant="sage">Completed</Badge>
                )}
                {slot.status === "locked" && (
                  <Badge variant="amber">
                    <Lock className="h-3 w-3" />
                    Locked
                  </Badge>
                )}
                {slot.isUnlocked && (
                  <Link
                    href={`/session/${slot.id}`}
                    className="focus-ring rounded-lg border border-border bg-canvas px-2.5 py-1 text-[11px] font-semibold text-sage-700 transition-colors hover:border-sage-300 hover:bg-sage-50"
                  >
                    Enter Room
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
