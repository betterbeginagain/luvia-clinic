"use client";

import { Clock, Pause, Play } from "lucide-react";

const TARGET_SECONDS = 50 * 60; // 50-minute clinical session hour
const WRAP_UP_WARNING_SECONDS = 45 * 60;

interface SessionTimerProps {
  elapsedSeconds: number;
  isRunning: boolean;
  isCompleted: boolean;
  onToggleRunning: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SessionTimer({
  elapsedSeconds,
  isRunning,
  isCompleted,
  onToggleRunning,
}: SessionTimerProps) {
  const percent = Math.min(100, (elapsedSeconds / TARGET_SECONDS) * 100);
  const nearWrapUp = elapsedSeconds >= WRAP_UP_WARNING_SECONDS;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3.5 py-2 shadow-card">
      <div className="flex items-center gap-2">
        <Clock
          className={`h-4 w-4 ${
            nearWrapUp ? "text-amberc-600" : "text-sage-600"
          }`}
        />
        <div>
          <p className="font-mono text-sm font-semibold tabular-nums leading-none text-ink">
            {formatClock(elapsedSeconds)}
            <span className="ml-1 text-[11px] font-normal text-ink-muted">
              / 50:00
            </span>
          </p>
          <div className="mt-1.5 h-1 w-24 overflow-hidden rounded-full bg-surface-subtle">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                nearWrapUp ? "bg-amberc-500" : "bg-sage-500"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>

      {!isCompleted && (
        <button
          type="button"
          onClick={onToggleRunning}
          className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
          aria-label={isRunning ? "Pause session timer" : "Resume session timer"}
          title={isRunning ? "Pause timer" : "Resume timer"}
        >
          {isRunning ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
        </button>
      )}
    </div>
  );
}
