import { PageHeader } from "@/components/layout/PageHeader";
import { PracticeRoomView } from "@/components/practice/PracticeRoomView";
import { getClients } from "@/lib/clinic-repository";

export default function PracticeRoomPage() {
  const clients = getClients();

  return (
    <div>
      <PageHeader
        eyebrow="Practice Room · Milestone 3"
        title="Environment & Attire Readiness"
        description="Arrange the therapy room floorplan and select professional attire before meeting each client. Drag chairs, desk, door, and plant to test safety and power dynamics."
      />
      <PracticeRoomView clients={clients} />
    </div>
  );
}
