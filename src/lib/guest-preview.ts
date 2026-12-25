/**
 * Signed, timestamped 20-minute Guest Preview Pass helper using Web Crypto API
 * so the same verification runs cleanly in Next.js Edge Middleware, API routes,
 * and Server Components.
 */
export const GUEST_PREVIEW_COOKIE = "luvia_guest_preview";
export const GUEST_PREVIEW_TTL_MS = 20 * 60 * 1000;
export const GUEST_PREVIEW_TTL_SECONDS = 20 * 60;

const GUEST_ALLOWED_PREFIXES = [
  "/",
  "/clients",
  "/calendar",
  "/practice",
  "/notes",
  "/session",
];

function getSigningSecret(): string {
  return (
    process.env.GUEST_PREVIEW_SECRET?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "luvia-guest-preview-dev-secret"
  );
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function computeSignature(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSigningSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToBase64Url(new Uint8Array(sig));
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createGuestPreviewToken(
  nowMs = Date.now()
): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = nowMs + GUEST_PREVIEW_TTL_MS;
  const payload = String(expiresAt);
  const sig = await computeSignature(payload);
  return {
    token: `${payload}.${sig}`,
    expiresAt,
  };
}

export async function verifyGuestPreviewToken(
  token: string | undefined | null,
  nowMs = Date.now()
): Promise<{ valid: boolean; expiresAt: number | null }> {
  if (!token) return { valid: false, expiresAt: null };
  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false, expiresAt: null };

  const [expRaw, providedSig] = parts;
  if (!/^\d+$/.test(expRaw) || !providedSig) {
    return { valid: false, expiresAt: null };
  }

  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) {
    return { valid: false, expiresAt: null };
  }

  try {
    const expectedSig = await computeSignature(expRaw);
    if (!constantTimeEquals(providedSig, expectedSig)) {
      return { valid: false, expiresAt: null };
    }
    return { valid: true, expiresAt };
  } catch {
    return { valid: false, expiresAt: null };
  }
}

export function isGuestAllowedPath(pathname: string): boolean {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return false;
  }
  if (pathname === "/") return true;
  return GUEST_ALLOWED_PREFIXES.filter((p) => p !== "/").some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
