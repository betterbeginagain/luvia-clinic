import { NextResponse } from "next/server";
import {
  makeAvatarInitials,
  mapDbRowToClientPersona,
  type DbClientRow,
} from "@/lib/clinic-clients";
import { fetchCurrentUserRoleServer } from "@/lib/clinic-repository-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ClientPersona } from "@/types/clinic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await fetchCurrentUserRoleServer();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 500 }
    );
  }

  const { id } = await context.params;
  let body: Partial<ClientPersona>;
  try {
    body = (await request.json()) as Partial<ClientPersona>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim();
    patch.avatar_initials = makeAvatarInitials(body.name.trim());
  }
  if (typeof body.age === "number" && body.age >= 1 && body.age <= 120) {
    patch.age = Math.round(body.age);
  }
  if (typeof body.archetype === "string" && body.archetype.trim()) {
    patch.archetype = body.archetype.trim();
  }
  if (typeof body.roleSummary === "string") {
    patch.role_summary = body.roleSummary.trim();
  }
  if (typeof body.intakeSummary === "string") {
    patch.intake_summary = body.intakeSummary.trim();
  }
  if (body.accentTone === "sage" || body.accentTone === "slate") {
    patch.accent_tone = body.accentTone;
  }
  if (typeof body.startingTrustScore === "number") {
    patch.starting_trust_score = Math.max(
      0,
      Math.min(100, Math.round(body.startingTrustScore))
    );
  }
  if (body.defaultEmotionalState) {
    patch.default_emotional_state = body.defaultEmotionalState;
  }
  if (Array.isArray(body.disclosureTiers) && body.disclosureTiers.length === 3) {
    patch.disclosure_tiers = body.disclosureTiers;
  }
  if (Array.isArray(body.presentingConcerns)) {
    patch.presenting_concerns = body.presentingConcerns;
  }
  if (typeof body.idealChairAngleDegrees === "number") {
    patch.ideal_chair_angle_degrees = body.idealChairAngleDegrees;
  }
  if (typeof body.prefersNoDeskBarrier === "boolean") {
    patch.prefers_no_desk_barrier = body.prefersNoDeskBarrier;
  }
  if (typeof body.plannedSessions === "number") {
    patch.planned_sessions = Math.max(1, Math.min(4, body.plannedSessions));
  }

  const { data, error } = await supabase
    .from("clients")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update client." },
      { status: 400 }
    );
  }

  return NextResponse.json(mapDbRowToClientPersona(data as DbClientRow));
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await fetchCurrentUserRoleServer();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 500 }
    );
  }

  const { id } = await context.params;
  const { error } = await supabase.from("clients").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: id });
}
