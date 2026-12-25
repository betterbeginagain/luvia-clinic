import { notFound } from "next/navigation";
import { SessionRoomView } from "@/components/session/SessionRoomView";
import {
  getClientByIdOrSlug,
  getRawAppointments,
} from "@/lib/clinic-repository";

interface SessionPageProps {
  params: Promise<{ id: string }>;
}

export default async function SessionPage({ params }: SessionPageProps) {
  const { id } = await params;
  const allAppointments = getRawAppointments();
  const appointment = allAppointments.find((slot) => slot.id === id);

  if (!appointment) {
    notFound();
  }

  const client = getClientByIdOrSlug(appointment.clientId);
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
