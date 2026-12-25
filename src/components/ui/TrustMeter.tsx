interface TrustMeterProps {
  score: number;
  label?: string;
  showTierTicks?: boolean;
  tone?: "sage" | "slate";
}

export function TrustMeter({
  score,
  label = "Trust score",
  showTierTicks = true,
  tone = "sage",
}: TrustMeterProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const barColor = tone === "sage" ? "bg-sage-500" : "bg-slatec-500";

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium text-ink-secondary">{label}</span>
        <span className="font-semibold tabular-nums text-ink">
          {clamped} <span className="font-normal text-ink-muted">/ 100</span>
        </span>
      </div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clamped}%` }}
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={label}
        />
        {showTierTicks && (
          <>
            <span
              className="pointer-events-none absolute inset-y-0 w-px bg-surface/90"
              style={{ left: "40%" }}
              title="Tier 2 threshold (40)"
            />
            <span
              className="pointer-events-none absolute inset-y-0 w-px bg-surface/90"
              style={{ left: "75%" }}
              title="Tier 3 threshold (75)"
            />
          </>
        )}
      </div>
      {showTierTicks && (
        <div className="flex justify-between text-[10px] font-medium text-ink-muted">
          <span>T1 · 0–39</span>
          <span>T2 · 40–74</span>
          <span>T3 · 75–100</span>
        </div>
      )}
    </div>
  );
}
