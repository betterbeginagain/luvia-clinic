import { PageHeader } from "@/components/layout/PageHeader";
import { PracticeRoomView } from "@/components/practice/PracticeRoomView";
import { fetchClientsServer } from "@/lib/clinic-repository-server";

export const dynamic = "force-dynamic";

export default async function PracticeRoomPage() {
  const clients = await fetchClientsServer();

  return (
    <div>
      <PageHeader title="Practice Room" />
      <PracticeRoomView clients={clients} />
    </div>
  );
}
