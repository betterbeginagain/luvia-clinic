"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, CloudOff } from "lucide-react";
import { RewardedAdGate } from "@/components/auth/RewardedAdGate";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { BrandLogo } from "@/components/layout/Sidebar";

interface LoginViewProps {
  isConfigured: boolean;
  nextPath?: string;
}

export function LoginView({ isConfigured, nextPath = "/" }: LoginViewProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const safeNext = nextPath.startsWith("/") ? nextPath : "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setMessage({
        type: "error",
        text: "Supabase environment variables are missing.",
      });
      return;
    }

    setIsLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        await fetch("/api/guest-preview", { method: "DELETE" }).catch(() => {});
        router.push(safeNext);
        router.refresh();
      } else {
        const origin =
          typeof window !== "undefined" ? window.location.origin : "";
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: origin
            ? { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}` }
            : undefined,
        });
        if (error) throw error;

        if (data.session) {
          router.push(safeNext);
          router.refresh();
        } else {
          setMessage({
            type: "success",
            text: "Check your email to confirm your account, then sign in.",
          });
          setMode("signin");
        }
      }
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error ? error.message : "Authentication failed.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm space-y-6 rounded-3xl border border-border bg-surface p-7 shadow-soft">
        <div className="flex justify-center">
          <BrandLogo />
        </div>

        {!isConfigured ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-amberc-200 bg-amberc-50 text-amberc-600">
              <CloudOff className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif text-lg font-semibold text-ink">
                Local mode active
              </h1>
              <p className="text-xs leading-relaxed text-ink-secondary">
                Set <code className="font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
                and{" "}
                <code className="font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                to enable accounts and cloud sync.
              </p>
            </div>
            <Link
              href="/"
              className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sage-700"
            >
              Continue to Clinic
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 rounded-xl border border-border bg-canvas p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setMessage(null);
                }}
                className={`focus-ring rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  mode === "signin"
                    ? "bg-surface text-ink shadow-card"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setMessage(null);
                }}
                className={`focus-ring rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  mode === "signup"
                    ? "bg-surface text-ink shadow-card"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-ink-secondary">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  className="focus-ring h-10 w-full rounded-xl border border-border bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-ink-secondary">Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="focus-ring h-10 w-full rounded-xl border border-border bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted"
                />
              </label>

              {message && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    message.type === "error"
                      ? "border-terracotta-200 bg-terracotta-50 text-terracotta-600"
                      : "border-sage-200 bg-sage-50 text-sage-700"
                  }`}
                >
                  {message.type === "error" ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{message.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="focus-ring flex h-10 w-full items-center justify-center rounded-xl bg-sage-600 text-xs font-semibold text-white transition-colors hover:bg-sage-700 disabled:opacity-60"
              >
                {isLoading
                  ? "Please wait..."
                  : mode === "signin"
                  ? "Sign in"
                  : "Create account"}
              </button>
            </form>

            <div className="border-t border-border/80 pt-4 text-center">
              <button
                type="button"
                onClick={() => setAdModalOpen(true)}
                className="focus-ring rounded-lg px-2 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:text-sage-700"
              >
                Just looking around? Watch a short ad for a 20-min preview
              </button>
            </div>

            <RewardedAdGate
              open={adModalOpen}
              onClose={() => setAdModalOpen(false)}
              onGranted={() => {
                setAdModalOpen(false);
                router.push(safeNext === "/admin" ? "/" : safeNext);
                router.refresh();
              }}
            />
          </>
        )}

        <div className="pt-1 text-center">
          <Link
            href="/privacy"
            className="focus-ring text-[11px] text-ink-muted hover:text-ink hover:underline"
          >
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
