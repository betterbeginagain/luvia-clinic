import Link from "next/link";
import { ArrowRight, Lock, MessageSquare } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import {
  fetchClientsServer,
  fetchEvaluatedAppointmentsServer,
} from "@/lib/clinic-repository-server";
import { formatShortDate } from "@/lib/session-logic";

export const dynamic = "force-dynamic";

export default async function SessionHubPage() {
  const clients = await fetchClientsServer();
  const appointments = await fetchEvaluatedAppointmentsServer(clients);
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  const unlocked = appointments.filter((slot) => slot.isUnlocked);
  const locked = appointments.filter((slot) => !slot.isUnlocked);

  return (
    <div className="space-y-6">
      <PageHeader title="Sessions" />

      <section className="grid gap-4 md:grid-cols-2">
        {unlocked.map((slot) => {
          const client = clientMap.get(slot.clientId);
          if (!client) return null;

          return (
            <Link
              key={slot.id}
              href={`/session/${slot.id}`}
              className="focus-ring group flex items-center justify-between rounded-2xl border border-border bg-surface p-5 shadow-card transition-all hover:border-sage-300 hover:shadow-soft"
            >
              <div className="flex items-center gap-3.5">
                <AvatarMark
                  initials={client.avatarInitials}
                  tone={client.accentTone}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-lg font-semibold text-ink group-hover:text-sage-700">
                      {client.name}
                    </h2>
                    <Badge
                      variant={slot.status === "scheduled" ? "sage" : "slate"}
                    >
                      S{slot.sessionNumber}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {slot.dayOfWeek}, {formatShortDate(slot.dateISO)} ·{" "}
                    {slot.startTime}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage-700">
                <MessageSquare className="h-3.5 w-3.5" />
                Enter
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          );
        })}
      </section>

      {locked.length > 0 && (
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <Lock className="h-3.5 w-3.5 text-amberc-600" />
          <span>{locked.length} upcoming locked</span>
        </div>
      )}
    </div>
  );
}
