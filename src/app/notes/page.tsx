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
      <PageHeader
        eyebrow="Session Notes · Milestone 4"
        title="Handwritten Session Note Portfolio"
        description="Capture or upload photos of your physical notebook after each session, tag them SOAP or DAP, and complete a self-reflection checklist. Saving a note automatically unlocks the next appointment."
      />
      <SessionNotesView
        clients={clients}
        seedAppointments={appointments}
        initialClientSlug={client}
        initialAppointmentId={appointment}
      />
    </div>
  );
}
