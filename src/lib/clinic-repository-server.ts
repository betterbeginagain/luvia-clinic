import { SEED_CLIENTS } from "@/data/seed";
import {
  buildAppointmentsForClients,
  mapDbRowToClientPersona,
  type DbClientRow,
} from "@/lib/clinic-clients";
import { evaluateAppointments } from "@/lib/session-logic";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AppointmentSlot,
  ClientPersona,
  EvaluatedAppointment,
} from "@/types/clinic";

export interface AdminOverviewStats {
  userCount: number;
  adminCount: number;
  clientCount: number;
  sessionCount: number;
  completedSessions: number;
  noteCount: number;
  practiceSetupCount: number;
}

/**
 * Fetch active AI client personas from Supabase when configured,
 * falling back cleanly to local seed data otherwise.
 */
export async function fetchClientsServer(): Promise<ClientPersona[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return SEED_CLIENTS;

  try {
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: true });

    if (error || !data || data.length === 0) {
      return SEED_CLIENTS;
    }

    return (data as DbClientRow[]).map(mapDbRowToClientPersona);
  } catch {
    return SEED_CLIENTS;
  }
}

export async function fetchClientByIdOrSlugServer(
  identifier: string
): Promise<ClientPersona | null> {
  const clients = await fetchClientsServer();
  return (
    clients.find(
      (client) => client.id === identifier || client.slug === identifier
    ) ?? null
  );
}

export async function fetchRawAppointmentsServer(
  clientsOverride?: ClientPersona[]
): Promise<AppointmentSlot[]> {
  const clients = clientsOverride ?? (await fetchClientsServer());
  return buildAppointmentsForClients(clients);
}

export async function fetchEvaluatedAppointmentsServer(
  clientsOverride?: ClientPersona[]
): Promise<EvaluatedAppointment[]> {
  const raw = await fetchRawAppointmentsServer(clientsOverride);
  return evaluateAppointments(raw);
}

export async function fetchCurrentUserRoleServer(): Promise<{
  userId: string;
  email: string;
  role: "admin" | "student";
} | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    return {
      userId: user.id,
      email: user.email ?? "",
      role: roleRow?.role === "admin" ? "admin" : "student",
    };
  } catch {
    return null;
  }
}

export async function fetchAdminStatsServer(): Promise<AdminOverviewStats | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  try {
    const { data, error } = await supabase.rpc("get_admin_overview_stats");
    if (error || !data) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;

    return {
      userCount: Number(row.user_count ?? 0),
      adminCount: Number(row.admin_count ?? 0),
      clientCount: Number(row.client_count ?? 0),
      sessionCount: Number(row.session_count ?? 0),
      completedSessions: Number(row.completed_sessions ?? 0),
      noteCount: Number(row.note_count ?? 0),
      practiceSetupCount: Number(row.practice_setup_count ?? 0),
    };
  } catch {
    return null;
  }
}
