import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SupervisionDashboard } from "@/components/dashboard/SupervisionDashboard";
import {
  fetchClientsServer,
  fetchRawAppointmentsServer,
} from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const clients = await fetchClientsServer();
  const appointments = await fetchRawAppointmentsServer(clients);

  return (
    <div>
      <PageHeader
        title="Overview"
        action={
          <div className="flex gap-2">
            <Link
              href="/practice"
              className="focus-ring inline-flex items-center rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              Practice
            </Link>
            <Link
              href="/session"
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sage-700"
            >
              Sessions
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />
      <SupervisionDashboard
        clients={clients}
        seedAppointments={appointments}
      />
    </div>
  );
}
