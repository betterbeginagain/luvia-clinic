import { PageHeader } from "@/components/layout/PageHeader";
import { PracticeRoomView } from "@/components/practice/PracticeRoomView";
import { getClients } from "@/lib/clinic-repository";

export default function PracticeRoomPage() {
  const clients = getClients();

  return (
    <div>
      <PageHeader title="Practice Room" />
      <PracticeRoomView clients={clients} />
    </div>
  );
}
