"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Lock,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type {
  ClientPersona,
  DisclosureTierLevel,
  EvaluatedAppointment,
} from "@/types/clinic";
import { getTierForTrustScore } from "@/lib/session-logic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import { TrustMeter } from "@/components/ui/TrustMeter";

interface ClientCardProps {
  client: ClientPersona;
  appointments: EvaluatedAppointment[];
}

export function ClientCard({ client, appointments }: ClientCardProps) {
  const currentTier = getTierForTrustScore(client, client.currentTrustScore);
  const [selectedTierLevel, setSelectedTierLevel] =
    useState<DisclosureTierLevel>(currentTier.level);

  const selectedTier =
    client.disclosureTiers.find((t) => t.level === selectedTierLevel) ??
    currentTier;
  const isSelectedTierUnlocked =
    client.currentTrustScore >= selectedTier.minTrust;

  const unlockedCount = appointments.filter((a) => a.isUnlocked).length;
  const lockedCount = appointments.filter((a) => !a.isUnlocked).length;

  const positiveTriggers = client.triggers.filter(
    (t) => t.effect === "positive"
  );
  const negativeTriggers = client.triggers.filter(
    (t) => t.effect === "negative"
  );

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-soft transition-shadow hover:shadow-md">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-border/80 p-6">
        <div className="flex items-start gap-4">
          <AvatarMark initials={client.avatarInitials} tone={client.accentTone} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-semibold text-ink">
                {client.name}
              </h2>
              <span className="text-sm text-ink-muted">· {client.age}</span>
            </div>
            <p className="mt-0.5 text-sm font-medium text-ink-secondary">
              {client.archetype}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Badge variant={client.accentTone === "sage" ? "sage" : "slate"}>
                <ShieldCheck className="h-3 w-3" />
                Tier {currentTier.level} · {currentTier.label}
              </Badge>
              <Badge variant="neutral" className="capitalize">
                State: {client.defaultEmotionalState}
              </Badge>
            </div>
          </div>
        </div>

        <Link
          href={`/clients/${client.slug}`}
          className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-canvas text-ink-secondary transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700"
          aria-label={`Open full profile for ${client.name}`}
        >
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-5 p-6">
        <p className="text-sm leading-relaxed text-ink-secondary">
          {client.intakeSummary}
        </p>

        <TrustMeter
          score={client.currentTrustScore}
          label="Starting baseline trust"
          tone={client.accentTone}
        />

        {/* Progressive disclosure tier tabs */}
        <div className="rounded-xl border border-border bg-canvas p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Progressive Disclosure Tiers
            </span>
            <div
              className="inline-flex rounded-lg border border-border bg-surface p-0.5"
              role="tablist"
              aria-label={`${client.name} disclosure tiers`}
            >
              {client.disclosureTiers.map((tier) => {
                const active = tier.level === selectedTierLevel;
                const unlocked = client.currentTrustScore >= tier.minTrust;
                return (
                  <button
                    key={tier.level}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedTierLevel(tier.level)}
                    className={`focus-ring inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? "bg-sage-500 text-white shadow-sm"
                        : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                    }`}
                  >
                    {!unlocked && <Lock className="h-2.5 w-2.5 opacity-80" />}
                    T{tier.level}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">
              Tier {selectedTier.level}: {selectedTier.label}
              <span className="ml-1.5 font-normal text-ink-muted">
                ({selectedTier.minTrust}–{selectedTier.maxTrust} trust)
              </span>
            </p>
            {isSelectedTierUnlocked ? (
              <Badge variant="sage">Active</Badge>
            ) : (
              <Badge variant="amber">
                <Lock className="h-2.5 w-2.5" />
                Locked
              </Badge>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            {selectedTier.summary}
          </p>
        </div>

        {/* Trigger preview */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-sage-200/70 bg-sage-50/50 p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-sage-700">
              <TrendingUp className="h-3.5 w-3.5" />
              Builds Trust
            </p>
            <ul className="space-y-1 text-xs text-ink-secondary">
              {positiveTriggers.map((trigger) => (
                <li key={trigger.id} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sage-500" />
                  <span>{trigger.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-terracotta-200/70 bg-terracotta-50/50 p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-terracotta-600">
              <TrendingDown className="h-3.5 w-3.5" />
              Lowers Trust
            </p>
            <ul className="space-y-1 text-xs text-ink-secondary">
              {negativeTriggers.map((trigger) => (
                <li key={trigger.id} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-terracotta-500" />
                  <span>{trigger.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/80 bg-canvas/70 px-6 py-4">
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <CalendarDays className="h-3.5 w-3.5 text-ink-muted" />
          <span>
            <strong className="font-semibold text-ink">{unlockedCount}</strong>{" "}
            unlocked ·{" "}
            <strong className="font-semibold text-ink">{lockedCount}</strong>{" "}
            locked
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/calendar?client=${client.slug}`}
            className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
          >
            Schedule
          </Link>
          <Link
            href={`/clients/${client.slug}`}
            className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
          >
            View Dossier
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
