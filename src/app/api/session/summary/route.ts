import { NextResponse } from "next/server";
import { fetchClientByIdOrSlugServer } from "@/lib/clinic-repository-server";
import { generateClinicalSummary } from "@/lib/session-engine";
import { canUseLiveLlm } from "@/lib/supabase/session-access";
import type { SessionSummaryRequest } from "@/types/clinic";

/**
 * POST /api/session/summary
 * Generates a concise ClinicalSessionSummary so longitudinal memory persists
 * into the client's next appointment.
 */
export async function POST(request: Request) {
  let body: Partial<SessionSummaryRequest>;
  try {
    body = (await request.json()) as Partial<SessionSummaryRequest>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!body.clientId || !body.appointmentId) {
    return NextResponse.json(
      { error: "clientId and appointmentId are required." },
      { status: 400 }
    );
  }

  const client = await fetchClientByIdOrSlugServer(body.clientId);
  if (!client) {
    return NextResponse.json(
      { error: `Unknown clientId: ${body.clientId}` },
      { status: 404 }
    );
  }

  const normalizedRequest: SessionSummaryRequest = {
    appointmentId: body.appointmentId,
    clientId: client.id,
    sessionNumber:
      typeof body.sessionNumber === "number" && body.sessionNumber >= 1
        ? body.sessionNumber
        : 1,
    startingTrustScore:
      typeof body.startingTrustScore === "number"
        ? Math.max(0, Math.min(100, body.startingTrustScore))
        : client.startingTrustScore,
    endingTrustScore:
      typeof body.endingTrustScore === "number"
        ? Math.max(0, Math.min(100, body.endingTrustScore))
        : client.startingTrustScore,
    endingEmotionalState:
      body.endingEmotionalState ?? client.defaultEmotionalState,
    durationSeconds:
      typeof body.durationSeconds === "number" && body.durationSeconds >= 0
        ? body.durationSeconds
        : 0,
    transcript: Array.isArray(body.transcript) ? body.transcript : [],
    priorSummaries: Array.isArray(body.priorSummaries) ? body.priorSummaries : [],
  };

  try {
    const allowLiveLlm = await canUseLiveLlm();
    const { summary, provider, fallbackReason } = await generateClinicalSummary(
      client,
      normalizedRequest,
      { allowLiveLlm }
    );
    const headers: Record<string, string> = {
      "X-Luvia-Provider": provider,
    };
    if (fallbackReason) {
      headers["X-Luvia-Fallback"] = fallbackReason;
    }
    return NextResponse.json(summary, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate clinical session summary." },
      { status: 500 }
    );
  }
}
