import { cookies } from "next/headers";
import {
  GUEST_PREVIEW_COOKIE,
  verifyGuestPreviewToken,
} from "@/lib/guest-preview";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Determines whether an API session call is allowed to hit the live LLM.
 * - Authenticated Supabase users: allowed.
 * - Guest Preview Pass sessions (`luvia_guest_preview` without a real user): routed
 *   to the local simulator so guests never consume API quota.
 * - Local mode (Supabase env vars unset): allowed unless a guest cookie is present.
 */
export async function canUseLiveLlm(): Promise<boolean> {
  const cookieStore = await cookies();
  const guestToken = cookieStore.get(GUEST_PREVIEW_COOKIE)?.value;
  const guestCheck = await verifyGuestPreviewToken(guestToken);

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return false;
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return Boolean(user);
    } catch {
      return false;
    }
  }

  // Local dev mode without Supabase configured
  return !guestCheck.valid;
}
