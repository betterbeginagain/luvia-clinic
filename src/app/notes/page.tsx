import { PageHeader } from "@/components/layout/PageHeader";
import { SessionNotesView } from "@/components/notes/SessionNotesView";
import { getClients, getRawAppointments } from "@/lib/clinic-repository";

interface NotesPageProps {
  searchParams: Promise<{ client?: string; appointment?: string }>;
}

export default async function NotesPage({ searchParams }: NotesPageProps) {
  const { client, appointment } = await searchParams;
  const clients = getClients();
  const appointments = getRawAppointments();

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
