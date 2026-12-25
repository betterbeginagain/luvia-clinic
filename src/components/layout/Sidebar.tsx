"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Shield,
  Users,
  X,
} from "lucide-react";
import type { ComponentType } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Clients", href: "/clients", icon: Users },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Sessions", href: "/session", icon: MessageSquare },
  { label: "Practice", href: "/practice", icon: Compass },
  { label: "Notes", href: "/notes", icon: FileText },
];

interface SidebarProps {
  onNavigate?: () => void;
  showCloseButton?: boolean;
}

export function BrandLogo() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sage-200 bg-sage-50 text-sage-600 shadow-card">
        <svg
          width="18"
          height="18"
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
        <p className="font-serif text-[16px] font-semibold leading-tight text-ink">
          Luvia Clinic
        </p>
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-ink-muted">
          Pegasus Canopy
        </p>
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate, showCloseButton = false }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const loadRole = async (userId: string | undefined) => {
      if (!userId) {
        setIsAdmin(false);
        return;
      }
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .maybeSingle();
      setIsAdmin(data?.role === "admin");
    };

    void supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
      void loadRole(data.user?.id);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      void loadRole(session?.user?.id);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    onNavigate?.();
    router.push("/login");
    router.refresh();
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside className="flex h-full w-60 flex-col border-r border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border/80 px-5 py-5">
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

      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        <ul className="space-y-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);

            return (
              <li key={item.label}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`focus-ring group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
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
          {isAdmin && (
            <li>
              <Link
                href="/admin"
                onClick={onNavigate}
                aria-current={isActive("/admin") ? "page" : undefined}
                className={`focus-ring group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive("/admin")
                    ? "bg-sage-50 text-sage-700 ring-1 ring-inset ring-sage-200/80"
                    : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                }`}
              >
                <Shield
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive("/admin")
                      ? "text-sage-600"
                      : "text-ink-muted group-hover:text-ink-secondary"
                  }`}
                />
                <span>Admin</span>
              </Link>
            </li>
          )}
        </ul>
      </nav>

      {userEmail && (
        <div className="flex items-center justify-between gap-2 border-t border-border/80 px-4 py-3">
          <span
            className="truncate text-xs text-ink-muted"
            title={userEmail}
          >
            {userEmail}
          </span>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}
    </aside>
  );
}
