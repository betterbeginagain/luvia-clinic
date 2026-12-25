import { notFound } from "next/navigation";
import { ClientDossierView } from "@/components/clients/ClientDossierView";
import {
  fetchClientByIdOrSlugServer,
  fetchClientsServer,
  fetchEvaluatedAppointmentsServer,
} from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

interface ClientDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ClientDetailPage({
  params,
}: ClientDetailPageProps) {
  const { id } = await params;
  const client = await fetchClientByIdOrSlugServer(id);

  if (!client) {
    notFound();
  }

  const allClients = await fetchClientsServer();
  const allAppointments = await fetchEvaluatedAppointmentsServer(allClients);
  const appointments = allAppointments.filter((a) => a.clientId === client.id);

  return <ClientDossierView client={client} appointments={appointments} />;
}
