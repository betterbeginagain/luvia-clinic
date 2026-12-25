"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { CloudSyncBootstrap } from "@/components/auth/CloudSyncBootstrap";
import { BrandLogo, Sidebar } from "@/components/layout/Sidebar";

interface AppShellProps {
  children: React.ReactNode;
  guestPreviewExpiresAt?: number | null;
}

export function AppShell({
  children,
  guestPreviewExpiresAt = null,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [minutesLeft, setMinutesLeft] = useState<number | null>(() => {
    if (!guestPreviewExpiresAt) return null;
    const diff = Math.ceil((guestPreviewExpiresAt - Date.now()) / 60000);
    return diff > 0 ? diff : 0;
  });

  useEffect(() => {
    if (!guestPreviewExpiresAt) {
      setMinutesLeft(null);
      return;
    }

    const update = () => {
      const diff = Math.ceil((guestPreviewExpiresAt - Date.now()) / 60000);
      setMinutesLeft(diff > 0 ? diff : 0);
    };

    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, [guestPreviewExpiresAt]);

  // Full-screen clean canvas for public auth/legal pages
  if (pathname === "/login" || pathname === "/privacy") {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <CloudSyncBootstrap />

      {/* Desktop sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex">
        <Sidebar />
      </div>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation drawer"
        >
          <div
            className="fixed inset-0 bg-ink/25 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full shadow-xl">
            <Sidebar
              showCloseButton
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main column */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
        {/* Slim Guest Preview banner when browsing without an account */}
        {guestPreviewExpiresAt && (
          <div className="flex items-center justify-center gap-3 border-b border-amberc-200/80 bg-amberc-50/90 px-4 py-1.5 text-[11px] font-medium text-amberc-600">
            <span>
              Guest Preview
              {minutesLeft !== null && minutesLeft > 0
                ? ` (${minutesLeft}m)`
                : ""}{" "}
              · Sign in to save progress
            </span>
            <Link
              href="/login"
              className="focus-ring rounded-md border border-amberc-200 bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink hover:bg-canvas"
            >
              Sign in
            </Link>
          </div>
        )}

        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-surface/95 px-4 py-3 backdrop-blur-sm lg:hidden">
          <BrandLogo />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="focus-ring rounded-lg border border-border bg-canvas p-2 text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
