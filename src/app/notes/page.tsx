import { PageHeader } from "@/components/layout/PageHeader";
import { SessionNotesView } from "@/components/notes/SessionNotesView";
import {
  fetchClientsServer,
  fetchRawAppointmentsServer,
} from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

interface NotesPageProps {
  searchParams: Promise<{ client?: string; appointment?: string }>;
}

export default async function NotesPage({ searchParams }: NotesPageProps) {
  const { client, appointment } = await searchParams;
  const clients = await fetchClientsServer();
  const appointments = await fetchRawAppointmentsServer(clients);

  return (
    <div>
      <PageHeader title="Session Notes" />
      <SessionNotesView
        clients={clients}
        seedAppointments={appointments}
        initialClientSlug={client}
        initialAppointmentId={appointment}
      />
    </div>
  );
}
