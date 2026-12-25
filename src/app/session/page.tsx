import Link from "next/link";
import { ArrowRight, CalendarDays, Lock, MessageSquare } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import {
  getClients,
  getEvaluatedAppointments,
} from "@/lib/clinic-repository";
import { formatShortDate } from "@/lib/session-logic";

export default function SessionHubPage() {
  const clients = getClients();
  const appointments = getEvaluatedAppointments();
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  const unlocked = appointments.filter((slot) => slot.isUnlocked);
  const locked = appointments.filter((slot) => !slot.isUnlocked);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Therapy Session Room"
        title="Active & Upcoming Sessions"
        description="Enter an unlocked appointment to practice multi-turn clinical dialogue with expressive 2D client avatars, live session pacing, and cross-session memory."
        action={
          <Link
            href="/calendar"
            className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Appointment Calendar
          </Link>
        }
      />

      <section className="grid gap-4 md:grid-cols-2">
        {unlocked.map((slot) => {
          const client = clientMap.get(slot.clientId);
          if (!client) return null;

          return (
            <Link
              key={slot.id}
              href={`/session/${slot.id}`}
              className="focus-ring group flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-soft transition-all hover:border-sage-300 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    <AvatarMark
                      initials={client.avatarInitials}
                      tone={client.accentTone}
                    />
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-600">
                        Session {slot.sessionNumber}
                      </p>
                      <h2 className="font-serif text-xl font-semibold text-ink group-hover:text-sage-700">
                        {client.name}
                      </h2>
                      <p className="text-xs text-ink-secondary">
                        {slot.sessionTitle}
                      </p>
                    </div>
                  </div>
                  <Badge variant={slot.status === "scheduled" ? "sage" : "slate"}>
                    {slot.status === "scheduled" ? "Scheduled" : "Unlocked"}
                  </Badge>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-ink-secondary">
                  {slot.sessionFocus}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border/80 pt-4 text-xs">
                <span className="text-ink-muted">
                  {slot.dayOfWeek}, {formatShortDate(slot.dateISO)} ·{" "}
                  {slot.startTime}–{slot.endTime}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-sage-700">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Enter Room
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
        <div className="flex items-start gap-3 text-xs text-ink-secondary">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amberc-600" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-ink">
              {locked.length} future appointments
            </strong>{" "}
            remain locked until their preceding session and post-session
            SOAP/DAP note are completed. Manage lock progression from the{" "}
            <Link
              href="/calendar"
              className="font-semibold text-sage-700 hover:underline"
            >
              Appointment Calendar
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
