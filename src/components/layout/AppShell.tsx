"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { BrandLogo, Sidebar } from "@/components/layout/Sidebar";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex">
        <Sidebar />
      </div>

      {/* Mobile slide-over drawer */}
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
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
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

        {/* Quiet desktop utility bar */}
        <header className="hidden border-b border-border bg-surface/75 px-8 py-3.5 backdrop-blur-sm lg:flex lg:items-center lg:justify-between">
          <p className="text-xs font-medium text-ink-muted">
            Practice clinical intuition before your first real patient.
          </p>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-border bg-canvas px-3 py-1 text-[11px] font-medium text-ink-secondary">
              Seed Data Mode
            </span>
            <span className="rounded-full border border-sage-200 bg-sage-50 px-3 py-1 text-[11px] font-semibold text-sage-700">
              Milestone 3 · Practice Room Active
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>

        <footer className="border-t border-border/80 px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
            <span>Luvia Clinic • By Pegasus Canopy</span>
            <span>Longitudinal Clinical Training Simulator</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
