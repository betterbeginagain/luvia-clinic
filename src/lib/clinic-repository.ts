import { SEED_APPOINTMENTS, SEED_CLIENTS } from "@/data/seed";
import { evaluateAppointments } from "@/lib/session-logic";
import type {
  AppointmentSlot,
  ClientPersona,
  EvaluatedAppointment,
} from "@/types/clinic";

/**
 * Data-access layer for Milestone 1.
 * Currently backed by local seed data. Swap implementations here when connecting
 * Supabase or Firebase in a later milestone.
 */
export function getClients(): ClientPersona[] {
  return SEED_CLIENTS;
}

export function getClientByIdOrSlug(identifier: string): ClientPersona | null {
  return (
    SEED_CLIENTS.find(
      (client) => client.id === identifier || client.slug === identifier
    ) ?? null
  );
}

export function getRawAppointments(): AppointmentSlot[] {
  return SEED_APPOINTMENTS;
}

export function getEvaluatedAppointments(): EvaluatedAppointment[] {
  return evaluateAppointments(SEED_APPOINTMENTS);
}

export function getAppointmentsForClient(clientId: string): EvaluatedAppointment[] {
  return getEvaluatedAppointments().filter(
    (appointment) => appointment.clientId === clientId
  );
}
