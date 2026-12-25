import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AdminDashboardView } from "@/components/admin/AdminDashboardView";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  fetchAdminStatsServer,
  fetchClientsServer,
  fetchCurrentUserRoleServer,
} from "@/lib/clinic-repository-server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-amberc-200 bg-surface p-8 text-center shadow-soft">
        <ShieldAlert className="mx-auto h-7 w-7 text-amberc-600" />
        <h1 className="mt-3 font-serif text-xl font-semibold text-ink">
          Admin requires Supabase
        </h1>
        <Link
          href="/"
          className="focus-ring mt-5 inline-flex rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sage-700"
        >
          Overview
        </Link>
      </div>
    );
  }

  const user = await fetchCurrentUserRoleServer();
  if (!user) {
    redirect("/login?next=/admin");
  }

  if (user.role !== "admin") {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-terracotta-200 bg-surface p-8 text-center shadow-soft">
        <ShieldAlert className="mx-auto h-7 w-7 text-terracotta-600" />
        <h1 className="mt-3 font-serif text-xl font-semibold text-ink">
          Access restricted
        </h1>
        <p className="mt-1 text-xs text-ink-secondary">
          Admin role required.
        </p>
        <Link
          href="/"
          className="focus-ring mt-5 inline-flex rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sage-700"
        >
          Overview
        </Link>
      </div>
    );
  }

  const [clients, stats] = await Promise.all([
    fetchClientsServer(),
    fetchAdminStatsServer(),
  ]);

  return (
    <div>
      <PageHeader title="Admin" />
      <AdminDashboardView
        initialClients={clients}
        stats={
          stats ?? {
            userCount: 0,
            adminCount: 0,
            clientCount: clients.length,
            sessionCount: 0,
            completedSessions: 0,
            noteCount: 0,
            practiceSetupCount: 0,
          }
        }
      />
    </div>
  );
}
