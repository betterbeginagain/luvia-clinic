import { notFound } from "next/navigation";
import { ClientDossierView } from "@/components/clients/ClientDossierView";
import {
  getAppointmentsForClient,
  getClientByIdOrSlug,
  getClients,
} from "@/lib/clinic-repository";

interface ClientDetailPageProps {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return getClients().map((client) => ({ id: client.slug }));
}

export default async function ClientDetailPage({
  params,
}: ClientDetailPageProps) {
  const { id } = await params;
  const client = getClientByIdOrSlug(id);

  if (!client) {
    notFound();
  }

  const appointments = getAppointmentsForClient(client.id);

  return <ClientDossierView client={client} appointments={appointments} />;
}
