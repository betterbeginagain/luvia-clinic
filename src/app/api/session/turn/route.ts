import { NextResponse } from "next/server";
import { fetchClientByIdOrSlugServer } from "@/lib/clinic-repository-server";
import { generateClientTurn } from "@/lib/session-engine";
import { canUseLiveLlm } from "@/lib/supabase/session-access";
import type { AITurnResponse, SessionTurnRequest } from "@/types/clinic";

/**
 * POST /api/session/turn
 * Safe hybrid LLM endpoint returning strict AITurnResponse JSON:
 * { reply, trustDelta, newTrustScore, emotionalState, unlockedTier, internalThought }
 *
 * - Guest Preview sessions always run on the local simulator (no API quota used).
 * - Signed-in users call Gemini when GEMINI_API_KEY is set, with automatic
 *   429 / timeout / error fallback to the local simulator.
 */
export async function POST(request: Request) {
  let body: Partial<SessionTurnRequest>;
  try {
    body = (await request.json()) as Partial<SessionTurnRequest>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (
    !body.clientId ||
    typeof body.message !== "string" ||
    !body.message.trim()
  ) {
    return NextResponse.json(
      { error: "clientId and a non-empty message are required." },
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

  const normalizedRequest: SessionTurnRequest = {
    appointmentId: body.appointmentId ?? `session-${client.slug}-1`,
    clientId: client.id,
    sessionNumber:
      typeof body.sessionNumber === "number" && body.sessionNumber >= 1
        ? body.sessionNumber
        : 1,
    currentTrustScore:
      typeof body.currentTrustScore === "number"
        ? Math.max(0, Math.min(100, body.currentTrustScore))
        : client.startingTrustScore,
    currentEmotionalState:
      body.currentEmotionalState ?? client.defaultEmotionalState,
    message: body.message.trim(),
    vocalTone: body.vocalTone,
    vocalMetrics: body.vocalMetrics,
    history: Array.isArray(body.history) ? body.history : [],
    priorSummaries: Array.isArray(body.priorSummaries) ? body.priorSummaries : [],
  };

  try {
    const allowLiveLlm = await canUseLiveLlm();
    const { turn, provider, fallbackReason } = await generateClientTurn(
      client,
      normalizedRequest,
      { allowLiveLlm }
    );

    const payload: AITurnResponse = {
      reply: turn.reply,
      trustDelta: turn.trustDelta,
      newTrustScore: turn.newTrustScore,
      emotionalState: turn.emotionalState,
      unlockedTier: turn.unlockedTier,
      internalThought: turn.internalThought,
    };

    const headers: Record<string, string> = {
      "X-Luvia-Provider": provider,
    };
    if (fallbackReason) {
      headers["X-Luvia-Fallback"] = fallbackReason;
    }

    return NextResponse.json(payload, { status: 200, headers });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate client response." },
      { status: 500 }
    );
  }
}
