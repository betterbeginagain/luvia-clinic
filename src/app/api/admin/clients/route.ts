import { NextResponse } from "next/server";
import {
  buildDefaultTiers,
  makeAvatarInitials,
  mapClientPersonaToDbRow,
  mapDbRowToClientPersona,
  slugifyClientName,
  type DbClientRow,
} from "@/lib/clinic-clients";
import { fetchCurrentUserRoleServer } from "@/lib/clinic-repository-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ClientPersona, EmotionalState } from "@/types/clinic";

export async function POST(request: Request) {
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

  let body: Partial<ClientPersona>;
  try {
    body = (await request.json()) as Partial<ClientPersona>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = body.name?.trim();
  const archetype = body.archetype?.trim();
  const age = Number(body.age);

  if (!name || !archetype || !Number.isFinite(age) || age < 1 || age > 120) {
    return NextResponse.json(
      { error: "Valid name, age, and archetype are required." },
      { status: 400 }
    );
  }

  const slug = slugifyClientName(body.slug?.trim() || name);
  const id = `client-${slug}`;
  const defaultTiers = buildDefaultTiers(name);
  const startingTrust = Math.max(
    0,
    Math.min(100, Number(body.startingTrustScore ?? 15))
  );

  const clientPersona: ClientPersona = {
    id,
    slug,
    name,
    age: Math.round(age),
    archetype,
    roleSummary: body.roleSummary?.trim() ?? "",
    intakeSummary: body.intakeSummary?.trim() ?? "",
    avatarInitials: makeAvatarInitials(name),
    accentTone: body.accentTone === "slate" ? "slate" : "sage",
    startingTrustScore: startingTrust,
    currentTrustScore: startingTrust,
    defaultEmotionalState: (body.defaultEmotionalState ??
      "guarded") as EmotionalState,
    presentingConcerns: Array.isArray(body.presentingConcerns)
      ? body.presentingConcerns.filter(Boolean)
      : [],
    disclosureTiers:
      Array.isArray(body.disclosureTiers) && body.disclosureTiers.length === 3
        ? [
            body.disclosureTiers[0],
            body.disclosureTiers[1],
            body.disclosureTiers[2],
          ]
        : defaultTiers,
    triggers: Array.isArray(body.triggers) ? body.triggers : [],
    preferredAttire: Array.isArray(body.preferredAttire)
      ? body.preferredAttire
      : ["smart_casual"],
    sensitiveAttire: Array.isArray(body.sensitiveAttire)
      ? body.sensitiveAttire
      : ["overly_flashy"],
    idealChairAngleDegrees: Number(body.idealChairAngleDegrees ?? 45),
    prefersNoDeskBarrier: Boolean(body.prefersNoDeskBarrier ?? true),
    plannedSessions: Math.max(1, Math.min(4, Number(body.plannedSessions ?? 4))),
  };

  const { data, error } = await supabase
    .from("clients")
    .insert(mapClientPersonaToDbRow(clientPersona))
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create client persona." },
      { status: 400 }
    );
  }

  return NextResponse.json(mapDbRowToClientPersona(data as DbClientRow), {
    status: 201,
  });
}
