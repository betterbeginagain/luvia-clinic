"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Lock, ShieldCheck } from "lucide-react";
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
  const unlockedCount = appointments.filter((a) => a.isUnlocked).length;

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
      <div className="flex items-start justify-between gap-4 border-b border-border/80 p-5">
        <div className="flex items-center gap-3.5">
          <AvatarMark initials={client.avatarInitials} tone={client.accentTone} />
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              {client.name}
              <span className="ml-1.5 font-sans text-sm font-normal text-ink-muted">
                · {client.age}
              </span>
            </h2>
            <p className="text-xs font-medium text-ink-secondary">
              {client.archetype}
            </p>
          </div>
        </div>
        <Badge variant={client.accentTone === "sage" ? "sage" : "slate"}>
          <ShieldCheck className="h-3 w-3" />
          T{currentTier.level}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <TrustMeter
          score={client.currentTrustScore}
          label="Baseline trust"
          tone={client.accentTone}
        />

        <div className="rounded-xl border border-border bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink">
              {selectedTier.label}
              <span className="ml-1.5 font-normal text-ink-muted">
                ({selectedTier.minTrust}–{selectedTier.maxTrust})
              </span>
            </span>
            <div
              className="inline-flex rounded-lg border border-border bg-surface p-0.5"
              role="tablist"
              aria-label={`${client.name} tiers`}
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
                    className={`focus-ring inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      active
                        ? "bg-sage-500 text-white"
                        : "text-ink-secondary hover:bg-surface-muted"
                    }`}
                  >
                    {!unlocked && <Lock className="h-2.5 w-2.5 opacity-80" />}
                    T{tier.level}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-ink-secondary">{selectedTier.summary}</p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border/80 bg-canvas/60 px-5 py-3.5">
        <span className="flex items-center gap-1.5 text-xs text-ink-muted">
          <CalendarDays className="h-3.5 w-3.5" />
          {unlockedCount}/{appointments.length} open
        </span>
        <div className="flex items-center gap-2">
          <Link
            href={`/calendar?client=${client.slug}`}
            className="focus-ring rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
          >
            Calendar
          </Link>
          <Link
            href={`/clients/${client.slug}`}
            className="focus-ring inline-flex items-center gap-1 rounded-xl bg-sage-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sage-700"
          >
            Profile
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
