import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SupervisionDashboard } from "@/components/dashboard/SupervisionDashboard";
import { getClients, getRawAppointments } from "@/lib/clinic-repository";

export default function HomePage() {
  const clients = getClients();
  const appointments = getRawAppointments();

  return (
    <div>
      <PageHeader
        eyebrow="Luvia Clinic • By Pegasus Canopy"
        title="Longitudinal Supervision Dashboard"
        description="Track trust growth per client across appointments, Practice Room readiness scores, completed sessions, and handwritten SOAP/DAP note streaks."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/practice"
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            >
              Practice Room
            </Link>
            <Link
              href="/session"
              className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
            >
              Enter Session Room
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
