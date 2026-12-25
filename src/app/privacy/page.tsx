import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/layout/Sidebar";

export const metadata = {
  title: "Privacy Policy • Luvia Clinic",
  description:
    "How Luvia Clinic handles accounts, cookies, advertising, and microphone audio.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas px-4 py-12 text-ink">
      <div className="mx-auto max-w-2xl space-y-8 rounded-3xl border border-border bg-surface p-7 shadow-soft sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-border/80 pb-5">
          <Link href="/login" className="focus-ring rounded-lg">
            <BrandLogo />
          </Link>
          <Link
            href="/login"
            className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
        </div>

        <div className="space-y-1">
          <h1 className="font-serif text-2xl font-semibold text-ink">
            Privacy Policy
          </h1>
          <p className="text-xs text-ink-muted">
            Luvia Clinic • By Pegasus Canopy · Updated December 2026
          </p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-ink-secondary">
          <section className="space-y-1.5">
            <h2 className="font-serif text-base font-semibold text-ink">
              Accounts &amp; Cloud Sync
            </h2>
            <p>
              When you create an account, Luvia Clinic uses Supabase
              Authentication and database storage to save your session
              transcripts, trust scores, practice room setups, and uploaded
              handwritten note photos under your private user ID. Row-Level
              Security restricts access strictly to your account.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-serif text-base font-semibold text-ink">
              Cookies
            </h2>
            <p>
              We use essential session cookies managed by Supabase to keep you
              signed in. If you activate the optional Guest Preview Pass, a
              signed, time-limited cookie (
              <code className="font-mono text-xs text-ink">
                luvia_guest_preview
              </code>
              ) is stored for 20 minutes to enable preview access.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-serif text-base font-semibold text-ink">
              Advertising
            </h2>
            <p>
              Optional preview access may display ads served by Google AdSense
              or Google Ad Manager. Google and its partners may use cookies or
              device identifiers to deliver and measure ads in accordance with{" "}
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-sage-700 underline underline-offset-2"
              >
                Google&rsquo;s advertising policies
              </a>
              .
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-serif text-base font-semibold text-ink">
              Microphone &amp; Voice Processing
            </h2>
            <p>
              During voice sessions and Live Call mode, microphone audio is
              processed locally in your browser using the Web Speech API and Web
              Audio API to transcribe your speech and estimate delivery tone.
              Raw microphone audio is not recorded or uploaded to our servers.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
