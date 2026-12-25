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
      <PageHeader title="Clients" />
      <ClientRosterView clients={clients} appointments={appointments} />
    </div>
  );
}
