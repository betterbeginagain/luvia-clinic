"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Lock,
  MessageSquare,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import type { ClientPersona, EvaluatedAppointment } from "@/types/clinic";
import { formatShortDate, getTierForTrustScore } from "@/lib/session-logic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";

interface SlotDetailPanelProps {
  slot: EvaluatedAppointment | null;
  client: ClientPersona | null;
  onToggleSchedule: (slotId: string) => void;
  onToggleSessionCompleted: (slotId: string) => void;
  onToggleNoteCompleted: (slotId: string) => void;
}

export function SlotDetailPanel({
  slot,
  client,
  onToggleSchedule,
  onToggleSessionCompleted,
  onToggleNoteCompleted,
}: SlotDetailPanelProps) {
  if (!slot || !client) {
    return (
      <aside className="rounded-2xl border border-dashed border-border-strong bg-surface/60 p-6 text-center">
        <CalendarClock className="mx-auto h-8 w-8 text-ink-muted" />
        <p className="mt-3 font-serif text-lg font-semibold text-ink">
          Select an appointment slot
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          Click any session in the weekly calendar or longitudinal strip to
          inspect unlock prerequisites and scheduling status.
        </p>
      </aside>
    );
  }

  const tier = getTierForTrustScore(client, slot.trustScoreSnapshot.start);

  return (
    <aside className="overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
      {/* Header */}
      <div className="border-b border-border/80 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <AvatarMark
              initials={client.avatarInitials}
              tone={client.accentTone}
              size="sm"
            />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {client.name} · Session {slot.sessionNumber}
              </p>
              <h3 className="mt-0.5 font-serif text-lg font-semibold leading-snug text-ink">
                {slot.sessionTitle}
              </h3>
            </div>
          </div>
          <Link
            href={`/clients/${client.slug}`}
            className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary transition-colors hover:bg-sage-50 hover:text-sage-700"
            title={`Open ${client.name}'s dossier`}
            aria-label={`Open ${client.name}'s dossier`}
          >
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {slot.status === "locked" && (
            <Badge variant="amber">
              <Lock className="h-3 w-3" />
              Locked
            </Badge>
          )}
          {slot.status === "unlocked" && (
            <Badge variant="slate">
              <Unlock className="h-3 w-3" />
              Unlocked · Available
            </Badge>
          )}
          {slot.status === "scheduled" && (
            <Badge variant="sage">
              <CalendarCheck className="h-3 w-3" />
              Scheduled
            </Badge>
          )}
          {slot.status === "completed" && (
            <Badge variant="sage">
              <CheckCircle2 className="h-3 w-3" />
              Completed
            </Badge>
          )}

          <Badge variant="neutral">
            <ShieldCheck className="h-3 w-3" />
            Baseline Trust {slot.trustScoreSnapshot.start} (T{tier.level})
          </Badge>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-5 p-5">
        <div className="rounded-xl border border-border bg-canvas p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink">
            <Clock className="h-3.5 w-3.5 text-sage-600" />
            <span>
              {slot.dayOfWeek}, {formatShortDate(slot.dateISO)} · {slot.startTime}–
              {slot.endTime} ({slot.durationMinutes} min)
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
            {slot.sessionFocus}
          </p>
        </div>

        {/* Unlock prerequisites */}
        <div>
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Unlock Prerequisites
          </h4>

          {!slot.prerequisiteSessionId ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-sage-200/80 bg-sage-50/50 p-3 text-xs text-sage-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Initial intake session — unlocked by default for scheduling.
              </span>
            </div>
          ) : (
            <ul className="space-y-2">
              <li
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  slot.prerequisiteSessionCompleted
                    ? "border-sage-200 bg-sage-50/50 text-sage-700"
                    : "border-amberc-200 bg-amberc-50/60 text-amberc-600"
                }`}
              >
                {slot.prerequisiteSessionCompleted ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>
                  Prior Session {slot.sessionNumber - 1} marked completed
                </span>
              </li>
              <li
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  slot.prerequisiteNoteCompleted
                    ? "border-sage-200 bg-sage-50/50 text-sage-700"
                    : "border-amberc-200 bg-amberc-50/60 text-amberc-600"
                }`}
              >
                {slot.prerequisiteNoteCompleted ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <FileText className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>
                  Session {slot.sessionNumber - 1} handwritten note uploaded
                  (SOAP/DAP)
                </span>
              </li>
            </ul>
          )}
        </div>

        {/* Scheduling Action */}
        <div className="space-y-2">
          {slot.status === "locked" ? (
            <button
              type="button"
              disabled
              className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-amberc-200 bg-amberc-50 px-4 py-2.5 text-xs font-semibold text-amberc-600/90"
            >
              <Lock className="h-3.5 w-3.5" />
              Session Locked Until Prerequisites Complete
            </button>
          ) : slot.status === "completed" ? (
            <>
              <Link
                href={`/session/${slot.id}`}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl border border-sage-200 bg-sage-50 px-4 py-2.5 text-xs font-semibold text-sage-700 transition-colors hover:bg-sage-100"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                View Session Summary &amp; Debrief
              </Link>
              <Link
                href={`/notes?client=${client.slug}&appointment=${slot.id}`}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
              >
                <FileText className="h-3.5 w-3.5" />
                {slot.noteCompleted
                  ? "View / Update Handwritten Note"
                  : "Upload Handwritten Note (SOAP/DAP)"}
              </Link>
            </>
          ) : (
            <>
              <Link
                href={`/session/${slot.id}`}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Enter Therapy Session Room
              </Link>
              <button
                type="button"
                onClick={() => onToggleSchedule(slot.id)}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-canvas px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                {slot.status === "scheduled"
                  ? "Release Time Slot"
                  : "Reserve This Slot"}
              </button>
            </>
          )}
        </div>

        {/* Milestone 1 interactive lock/unlock state preview */}
        {slot.isUnlocked && (
          <div className="rounded-xl border border-border bg-canvas p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Lock-Rule Preview (Local State)
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
              Optional local toggles for quick testing. Saving a real
              handwritten note in{" "}
              <Link
                href={`/notes?client=${client.slug}&appointment=${slot.id}`}
                className="font-semibold text-sage-700 hover:underline"
              >
                Session Notes
              </Link>{" "}
              automatically checks the note requirement below.
            </p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => onToggleSessionCompleted(slot.id)}
                className="focus-ring flex w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
              >
                {slot.baseStatus === "completed" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-sage-600" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-ink-muted" />
                )}
                <span>Mark Session {slot.sessionNumber} completed</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleNoteCompleted(slot.id)}
                className="focus-ring flex w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
              >
                {slot.noteCompleted ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-sage-600" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-ink-muted" />
                )}
                <span>
                  Mark Session {slot.sessionNumber} post-session note done
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
