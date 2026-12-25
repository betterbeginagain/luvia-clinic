import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Inter, Lora } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import {
  GUEST_PREVIEW_COOKIE,
  verifyGuestPreviewToken,
} from "@/lib/guest-preview";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Luvia Clinic • By Pegasus Canopy",
  description:
    "Practice clinical intuition before your first real patient. Longitudinal clinical training simulator.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let guestPreviewExpiresAt: number | null = null;
  const supabase = await createSupabaseServerClient();

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const cookieStore = await cookies();
      const token = cookieStore.get(GUEST_PREVIEW_COOKIE)?.value;
      const check = await verifyGuestPreviewToken(token);
      if (check.valid && check.expiresAt) {
        guestPreviewExpiresAt = check.expiresAt;
      }
    }
  }

  return (
    <html lang="en" className={`${inter.variable} ${lora.variable}`}>
      <body className="min-h-screen font-sans">
        <AppShell guestPreviewExpiresAt={guestPreviewExpiresAt}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
