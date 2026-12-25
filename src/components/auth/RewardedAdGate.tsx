"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Play, Sparkles, X } from "lucide-react";

type RewardedAdProvider = "simulated" | "gam";

interface GoogletagSlot {
  addService: (service: unknown) => GoogletagSlot;
}

interface GoogletagPubAds {
  addEventListener: (
    event: string,
    listener: (event: {
      slot: GoogletagSlot;
      makeRewardedVisible?: () => void;
    }) => void
  ) => void;
  removeEventListener?: (
    event: string,
    listener: (...args: unknown[]) => void
  ) => void;
}

interface GoogletagGlobal {
  cmd: Array<() => void>;
  enums: {
    OutOfPageFormat: {
      REWARDED: unknown;
    };
  };
  defineOutOfPageSlot: (
    adUnitPath: string,
    format: unknown
  ) => GoogletagSlot | null;
  destroySlots: (slots?: GoogletagSlot[]) => void;
  enableServices: () => void;
  display: (slot: GoogletagSlot) => void;
  pubads: () => GoogletagPubAds;
}

interface RewardedAdGateProps {
  open: boolean;
  onClose: () => void;
  onGranted: () => void;
}

const SIMULATED_DURATION_SECONDS = 5;

function loadGptScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Browser required."));
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="securepubads.g.doubleclick.net/tag/js/gpt.js"]'
    );
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load ad script."));
    document.head.appendChild(script);
  });
}

export function RewardedAdGate({
  open,
  onClose,
  onGranted,
}: RewardedAdGateProps) {
  const configuredProvider =
    (process.env.NEXT_PUBLIC_REWARDED_AD_PROVIDER as RewardedAdProvider) ||
    "simulated";
  const adUnitId =
    process.env.NEXT_PUBLIC_GAM_REWARDED_AD_UNIT_ID?.trim() ?? "";

  const [secondsLeft, setSecondsLeft] = useState(SIMULATED_DURATION_SECONDS);
  const [status, setStatus] = useState<
    "loading" | "playing" | "granting" | "granted" | "error"
  >("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const grantCalledRef = useRef(false);

  const issueGuestPass = async () => {
    if (grantCalledRef.current) return;
    grantCalledRef.current = true;
    setStatus("granting");
    try {
      const response = await fetch("/api/guest-preview", { method: "POST" });
      if (!response.ok) {
        throw new Error("Could not start preview pass.");
      }
      setStatus("granted");
      window.setTimeout(() => {
        onGranted();
      }, 450);
    } catch (err) {
      grantCalledRef.current = false;
      setStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Could not grant preview pass."
      );
    }
  };

  useEffect(() => {
    if (!open) return;

    grantCalledRef.current = false;
    setErrorMsg(null);
    setSecondsLeft(SIMULATED_DURATION_SECONDS);

    if (configuredProvider === "gam") {
      if (!adUnitId) {
        setStatus("error");
        setErrorMsg("Ad unit ID is not configured.");
        return;
      }

      setStatus("loading");
      let cancelled = false;
      let activeSlot: GoogletagSlot | null = null;

      void loadGptScript()
        .then(() => {
          if (cancelled) return;
          const win = window as unknown as { googletag?: GoogletagGlobal };
          win.googletag = win.googletag || ({ cmd: [] } as unknown as GoogletagGlobal);
          const googletag = win.googletag;

          googletag.cmd.push(() => {
            if (cancelled) return;
            const slot = googletag.defineOutOfPageSlot(
              adUnitId,
              googletag.enums.OutOfPageFormat.REWARDED
            );

            if (!slot) {
              setStatus("error");
              setErrorMsg("Rewarded ads aren't available in this browser.");
              return;
            }

            activeSlot = slot;
            slot.addService(googletag.pubads());

            googletag.pubads().addEventListener("rewardedSlotReady", (event) => {
              if (cancelled || event.slot !== slot) return;
              setStatus("playing");
              event.makeRewardedVisible?.();
            });

            googletag.pubads().addEventListener("rewardedSlotGranted", (event) => {
              if (cancelled || event.slot !== slot) return;
              void issueGuestPass();
            });

            googletag.pubads().addEventListener("rewardedSlotClosed", (event) => {
              if (cancelled || event.slot !== slot) return;
              if (!grantCalledRef.current) {
                onClose();
              }
            });

            googletag.enableServices();
            googletag.display(slot);
          });
        })
        .catch(() => {
          if (!cancelled) {
            setStatus("error");
            setErrorMsg("Ad blocked or unavailable. Disable ad blocker or sign in.");
          }
        });

      return () => {
        cancelled = true;
        if (activeSlot) {
          const win = window as unknown as { googletag?: GoogletagGlobal };
          win.googletag?.cmd.push(() => {
            if (activeSlot) win.googletag?.destroySlots([activeSlot]);
          });
        }
      };
    }

    // Default: Simulated 5-second rewarded preview placeholder
    setStatus("playing");
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void issueGuestPass();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, configuredProvider, adUnitId]);

  if (!open) return null;

  const progress =
    ((SIMULATED_DURATION_SECONDS - secondsLeft) / SIMULATED_DURATION_SECONDS) *
    100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Guest preview rewarded ad"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5">
          <span className="flex items-center gap-2 text-xs font-semibold text-ink">
            <Sparkles className="h-3.5 w-3.5 text-sage-600" />
            20-min Guest Preview
          </span>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Close preview modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {status === "error" ? (
            <div className="space-y-3 py-6 text-center">
              <AlertCircle className="mx-auto h-7 w-7 text-terracotta-500" />
              <p className="text-xs text-ink-secondary">{errorMsg}</p>
              <button
                type="button"
                onClick={onClose}
                className="focus-ring rounded-xl border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
              >
                Close
              </button>
            </div>
          ) : status === "granted" ? (
            <div className="space-y-2 py-10 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-sage-600" />
              <p className="font-serif text-lg font-semibold text-ink">
                Preview unlocked
              </p>
            </div>
          ) : configuredProvider === "gam" ? (
            <div className="space-y-3 py-10 text-center">
              <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-sage-200 border-t-sage-600" />
              <p className="text-xs text-ink-secondary">
                {status === "loading"
                  ? "Loading sponsor message..."
                  : "Complete ad to unlock preview"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Calm 16:9 simulated video placeholder */}
              <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-sage-200 bg-gradient-to-br from-sage-50 via-canvas to-slatec-50">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-sage-200 bg-surface text-sage-600 shadow-card">
                  <Play className="ml-0.5 h-5 w-5" />
                </div>
                <p className="mt-3 font-serif text-base font-semibold text-ink">
                  Luvia Clinic Preview
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Sponsored preview · {secondsLeft}s remaining
                </p>
                <span className="absolute right-3 top-3 rounded-full border border-border bg-surface/90 px-2.5 py-0.5 text-[10px] font-semibold tabular-nums text-ink-secondary">
                  {secondsLeft > 0 ? `0:0${secondsLeft}` : "Done"}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full bg-sage-500 transition-all duration-1000 ease-linear"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <p className="text-center text-[11px] text-ink-muted">
                {status === "granting"
                  ? "Unlocking 20-min preview..."
                  : "Reward unlocks automatically when countdown ends"}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
