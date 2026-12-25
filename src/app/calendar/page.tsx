import { PageHeader } from "@/components/layout/PageHeader";
import { AppointmentCalendarView } from "@/components/calendar/AppointmentCalendarView";
import { getClients, getRawAppointments } from "@/lib/clinic-repository";

interface CalendarPageProps {
  searchParams: Promise<{ client?: string }>;
}

export default async function CalendarPage({
  searchParams,
}: CalendarPageProps) {
  const { client } = await searchParams;
  const clients = getClients();
  const appointments = getRawAppointments();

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
