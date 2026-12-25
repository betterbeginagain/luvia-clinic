"use client";

import { CheckCircle2 } from "lucide-react";
import { ATTIRE_OPTIONS } from "@/lib/practice-engine";
import type { AttireCueLevel, AttirePresetId } from "@/types/clinic";

interface AttireSelectorProps {
  selectedAttire: AttirePresetId;
  onSelect: (attire: AttirePresetId) => void;
}

const CUE_BADGE_MAP: Record<AttireCueLevel, { label: string; className: string }> = {
  low: {
    label: "Low",
    className: "text-amberc-600 bg-amberc-50 border-amberc-200",
  },
  balanced: {
    label: "Balanced",
    className: "text-sage-700 bg-sage-50 border-sage-200",
  },
  high: {
    label: "High",
    className: "text-slatec-600 bg-slatec-50 border-slatec-200",
  },
  excessive: {
    label: "Excessive",
    className: "text-terracotta-600 bg-terracotta-50 border-terracotta-200",
  },
};

function AttireSwatch({ id }: { id: AttirePresetId }) {
  switch (id) {
    case "smart_casual":
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <rect width="48" height="48" rx="12" fill="#E4ECE6" />
          <path d="M16 14 L24 22 L32 14 L38 20 L34 38 L14 38 L10 20 Z" fill="#5A7D6C" />
          <path d="M20 14 L24 25 L28 14 Z" fill="#FAF8F5" />
        </svg>
      );
    case "formal":
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <rect width="48" height="48" rx="12" fill="#E2E9EE" />
          <path d="M15 13 L24 24 L33 13 L39 20 L35 38 L13 38 L9 20 Z" fill="#2F3F4B" />
          <path d="M20 13 L24 26 L28 13 Z" fill="#FFFFFF" />
          <path d="M23 18 L25 18 L25.5 31 L24 33 L22.5 31 Z" fill="#526675" />
        </svg>
      );
    case "too_casual":
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <rect width="48" height="48" rx="12" fill="#F3EFE9" />
          <path d="M17 15 C19 19 29 19 31 15 L39 20 L35 28 L32 26 L32 38 L16 38 L16 26 L13 28 L9 20 Z" fill="#9A8F82" />
          <line x1="19" y1="26" x2="29" y2="26" stroke="#FAF8F5" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "overly_flashy":
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <rect width="48" height="48" rx="12" fill="#F5E1DC" />
          <path d="M16 14 L24 22 L32 14 L38 20 L34 38 L14 38 L10 20 Z" fill="#A85E4E" />
          <circle cx="24" cy="24" r="3" fill="#F2C86E" />
          <circle cx="19" cy="19" r="1.5" fill="#F2C86E" />
          <circle cx="29" cy="19" r="1.5" fill="#F2C86E" />
          <circle cx="24" cy="31" r="2" fill="#F2C86E" />
        </svg>
      );
  }
}

export function AttireSelector({
  selectedAttire,
  onSelect,
}: AttireSelectorProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {ATTIRE_OPTIONS.map((option) => {
        const active = option.id === selectedAttire;
        const prof = CUE_BADGE_MAP[option.professionalism];
        const warmth = CUE_BADGE_MAP[option.warmth];
        const bounds = CUE_BADGE_MAP[option.boundaries];

        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            aria-pressed={active}
            className={`focus-ring flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
              active
                ? "border-sage-400 bg-sage-50/55 ring-1 ring-sage-400/40 shadow-card"
                : "border-border bg-surface hover:border-border-strong hover:bg-canvas"
            }`}
          >
            <div className="flex w-full items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <AttireSwatch id={option.id} />
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {option.label}
                  </p>
                  <p className="text-[11px] leading-snug text-ink-muted">
                    {option.subtitle}
                  </p>
                </div>
              </div>
              {active && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-sage-600" />
              )}
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
              {option.cueSummary}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${prof.className}`}
              >
                Prof: {prof.label}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${warmth.className}`}
              >
                Warmth: {warmth.label}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${bounds.className}`}
              >
                Boundaries: {bounds.label}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
