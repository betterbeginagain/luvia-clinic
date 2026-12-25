"use client";

import { useEffect } from "react";
import { hydrateCloudDataToLocal } from "@/lib/cloud-sync";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/** Silently hydrates authenticated user data from Supabase into localStorage. */
export function CloudSyncBootstrap() {
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    void hydrateCloudDataToLocal();
  }, []);

  return null;
}
