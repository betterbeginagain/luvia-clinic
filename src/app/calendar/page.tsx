import { PageHeader } from "@/components/layout/PageHeader";
import { AppointmentCalendarView } from "@/components/calendar/AppointmentCalendarView";
import {
  fetchClientsServer,
  fetchRawAppointmentsServer,
} from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

interface CalendarPageProps {
  searchParams: Promise<{ client?: string }>;
}

export default async function CalendarPage({
  searchParams,
}: CalendarPageProps) {
  const { client } = await searchParams;
  const clients = await fetchClientsServer();
  const appointments = await fetchRawAppointmentsServer(clients);

  return (
    <div>
      <PageHeader title="Calendar" />
      <AppointmentCalendarView
        clients={clients}
        initialAppointments={appointments}
        initialClientSlug={client}
      />
    </div>
  );
}
