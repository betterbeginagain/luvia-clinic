import { notFound } from "next/navigation";
import { SessionRoomView } from "@/components/session/SessionRoomView";
import {
  fetchClientByIdOrSlugServer,
  fetchClientsServer,
  fetchRawAppointmentsServer,
} from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

interface SessionPageProps {
  params: Promise<{ id: string }>;
}

export default async function SessionPage({ params }: SessionPageProps) {
  const { id } = await params;
  const clients = await fetchClientsServer();
  const allAppointments = await fetchRawAppointmentsServer(clients);
  const appointment = allAppointments.find((slot) => slot.id === id);

  if (!appointment) {
    notFound();
  }

  const client = await fetchClientByIdOrSlugServer(appointment.clientId);
  if (!client) {
    notFound();
  }

  return (
    <SessionRoomView
      client={client}
      appointment={appointment}
      allAppointments={allAppointments}
    />
  );
}
