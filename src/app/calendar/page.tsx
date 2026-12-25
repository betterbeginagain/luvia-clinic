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
      <PageHeader
        eyebrow="Appointment Calendar"
        title="Weekly Longitudinal Slot Picker"
        description="Session 1 is unlocked for each client. Sessions 2–4 stay locked until the preceding session and its post-session SOAP/DAP note are completed."
      />
      <AppointmentCalendarView
        clients={clients}
        initialAppointments={appointments}
        initialClientSlug={client}
      />
    </div>
  );
}
