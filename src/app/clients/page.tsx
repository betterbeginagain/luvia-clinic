import { PageHeader } from "@/components/layout/PageHeader";
import { ClientRosterView } from "@/components/clients/ClientRosterView";
import {
  getClients,
  getEvaluatedAppointments,
} from "@/lib/clinic-repository";

export default function ClientsPage() {
  const clients = getClients();
  const appointments = getEvaluatedAppointments();

  return (
    <div>
      <PageHeader
        eyebrow="Client Roster"
        title="Longitudinal Client Personas"
        description="Review each client's starting trust baseline, progressive disclosure tiers, and interpersonal triggers before scheduling appointments."
      />
      <ClientRosterView clients={clients} appointments={appointments} />
    </div>
  );
}
