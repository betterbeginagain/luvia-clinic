import { PageHeader } from "@/components/layout/PageHeader";
import { ClientRosterView } from "@/components/clients/ClientRosterView";
import {
  fetchClientsServer,
  fetchEvaluatedAppointmentsServer,
} from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const clients = await fetchClientsServer();
  const appointments = await fetchEvaluatedAppointmentsServer(clients);

  return (
    <div>
      <PageHeader title="Clients" />
      <ClientRosterView clients={clients} appointments={appointments} />
    </div>
  );
}
