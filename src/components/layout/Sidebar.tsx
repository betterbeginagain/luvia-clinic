"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Compass,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Users,
  X,
} from "lucide-react";
import type { ComponentType } from "react";

interface NavItem {
  label: string;
  href?: string;
  icon: ComponentType<{ className?: string }>;
  milestoneBadge?: string;
  description?: string;
}

const PRIMARY_NAV: NavItem[] = [
  {
    label: "Overview",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    label: "Client Roster",
    href: "/clients",
    icon: Users,
  },
  {
    label: "Calendar",
    href: "/calendar",
    icon: CalendarDays,
  },
];

const UPCOMING_NAV: NavItem[] = [
  {
    label: "Session Room",
    icon: MessageSquare,
    milestoneBadge: "M2",
    description: "AI client dialogue & avatar states",
  },
  {
    label: "Practice Room",
    icon: Compass,
    milestoneBadge: "M3",
    description: "2D seating & attire setup",
  },
  {
    label: "Session Notes",
    icon: FileText,
    milestoneBadge: "M4",
    description: "Handwritten SOAP/DAP uploads",
  },
];

interface SidebarProps {
  onNavigate?: () => void;
  showCloseButton?: boolean;
}

export function BrandLogo() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sage-200 bg-sage-50 text-sage-600 shadow-card">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4.5 16.5C6.5 10.5 11.5 6.5 19.5 6.5C17.5 12.5 12.5 16.5 4.5 16.5Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4.5 19.5C8.5 15.5 12.5 12.5 16.5 9.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="min-w-0">
        <p className="font-serif text-[17px] font-semibold leading-tight text-ink">
          Luvia Clinic
        </p>
        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-ink-muted">
          Pegasus Canopy
        </p>
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate, showCloseButton = false }: SidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside className="flex h-full w-64 flex-col border-r border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-5 py-5">
        <Link href="/" onClick={onNavigate} className="focus-ring rounded-lg">
          <BrandLogo />
        </Link>
        {showCloseButton && (
          <button
            type="button"
            onClick={onNavigate}
            className="focus-ring rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-7 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Clinic Workspace
          </p>
          <ul className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = item.href ? isActive(item.href) : false;

              return (
                <li key={item.label}>
                  <Link
                    href={item.href ?? "/"}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`focus-ring group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                      active
                        ? "bg-sage-50 text-sage-700 ring-1 ring-inset ring-sage-200/80"
                        : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        active
                          ? "text-sage-600"
                          : "text-ink-muted group-hover:text-ink-secondary"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Upcoming Modules
          </p>
          <ul className="space-y-1">
            {UPCOMING_NAV.map((item) => {
              const Icon = item.icon;

              return (
                <li key={item.label}>
                  <div
                    aria-disabled="true"
                    title={`${item.description ?? item.label} (${item.milestoneBadge})`}
                    className="flex cursor-default items-center justify-between rounded-xl px-3 py-2.5 text-sm text-ink-muted/80"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 opacity-65" />
                      <span>{item.label}</span>
                    </span>
                    <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      {item.milestoneBadge}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      <div className="border-t border-border p-4">
        <div className="rounded-xl border border-border bg-canvas p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-sage-700">
              Milestone 1
            </span>
            <span className="inline-flex h-2 w-2 rounded-full bg-sage-500" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            Foundation active: app shell, client roster, calendar lock logic &amp; TypeScript schemas.
          </p>
        </div>
      </div>
    </aside>
  );
}
