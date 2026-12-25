import { NextResponse } from "next/server";
import {
  GUEST_PREVIEW_COOKIE,
  GUEST_PREVIEW_TTL_SECONDS,
  createGuestPreviewToken,
} from "@/lib/guest-preview";

/**
 * POST /api/guest-preview
 * Issues a signed 20-minute HttpOnly guest preview cookie after a rewarded ad
 * completes (or in simulated preview mode).
 */
export async function POST() {
  const { token, expiresAt } = await createGuestPreviewToken();
  const response = NextResponse.json({ granted: true, expiresAt });

  response.cookies.set(GUEST_PREVIEW_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_PREVIEW_TTL_SECONDS,
  });

  return response;
}

/** DELETE /api/guest-preview — clears the guest preview cookie. */
export async function DELETE() {
  const response = NextResponse.json({ cleared: true });
  response.cookies.delete(GUEST_PREVIEW_COOKIE);
  return response;
}
