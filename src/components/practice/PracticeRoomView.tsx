"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  DoorOpen,
  Eye,
  RotateCcw,
  RotateCw,
  Ruler,
  ShieldAlert,
  Shirt,
} from "lucide-react";
import {
  ROOM_PRESETS,
  cloneLayout,
  computeRoomMetrics,
  evaluatePracticeSetup,
  getDefaultLayoutForClient,
} from "@/lib/practice-engine";
import {
  loadAllPracticeSetups,
  savePracticeSetup,
} from "@/lib/session-storage";
import type {
  AttirePresetId,
  ClientPersona,
  PersistedPracticeSetup,
  PracticeRoomLayout,
  PracticeSetupEvaluation,
  RoomItemId,
} from "@/types/clinic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";
import { AttireSelector } from "@/components/practice/AttireSelector";
import { RoomCanvas2D } from "@/components/practice/RoomCanvas2D";

interface PracticeRoomViewProps {
  clients: ClientPersona[];
}

export function PracticeRoomView({ clients }: PracticeRoomViewProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? ""
  );
  const activeClient =
    clients.find((c) => c.id === selectedClientId) ?? clients[0];

  const [savedByClient, setSavedByClient] = useState<
    Record<string, PersistedPracticeSetup>
  >({});
  const [hydrated, setHydrated] = useState(false);

  const [layout, setLayout] = useState<PracticeRoomLayout>(() =>
    getDefaultLayoutForClient(clients[0])
  );
  const [attirePreset, setAttirePreset] =
    useState<AttirePresetId>("smart_casual");
  const [selectedItem, setSelectedItem] =
    useState<RoomItemId>("therapistChair");
  const [evaluation, setEvaluation] = useState<PracticeSetupEvaluation | null>(
    null
  );
  const [isDirtySinceCheck, setIsDirtySinceCheck] = useState(false);

  // Hydrate saved per-client practice room scores and layouts on mount
  useEffect(() => {
    const stored = loadAllPracticeSetups();
    const map: Record<string, PersistedPracticeSetup> = {};
    for (const entry of stored) {
      map[entry.clientId] = entry;
    }
    setSavedByClient(map);

    const initialClient = clients[0];
    if (initialClient && map[initialClient.id]) {
      setLayout(cloneLayout(map[initialClient.id].layout));
      setAttirePreset(map[initialClient.id].attirePreset);
      setEvaluation(map[initialClient.id].evaluation);
    }
    setHydrated(true);
  }, [clients]);

  const metrics = useMemo(() => computeRoomMetrics(layout), [layout]);

  const handleSelectClient = (client: ClientPersona) => {
    setSelectedClientId(client.id);
    const saved = savedByClient[client.id];
    if (saved) {
      setLayout(cloneLayout(saved.layout));
      setAttirePreset(saved.attirePreset);
      setEvaluation(saved.evaluation);
      setIsDirtySinceCheck(false);
    } else {
      setLayout(getDefaultLayoutForClient(client));
      setAttirePreset("smart_casual");
      setEvaluation(null);
      setIsDirtySinceCheck(false);
    }
  };

  const handleLayoutChange = (next: PracticeRoomLayout) => {
    setLayout(next);
    if (evaluation) {
      setIsDirtySinceCheck(true);
    }
  };

  const handleSelectAttire = (attire: AttirePresetId) => {
    setAttirePreset(attire);
    if (evaluation) {
      setIsDirtySinceCheck(true);
    }
  };

  const handleApplyPreset = (presetLayout: PracticeRoomLayout) => {
    setLayout(cloneLayout(presetLayout));
    if (evaluation) {
      setIsDirtySinceCheck(true);
    }
  };

  const handleReset = () => {
    setLayout(getDefaultLayoutForClient(activeClient));
    setAttirePreset("smart_casual");
    setIsDirtySinceCheck(Boolean(evaluation));
  };

  const handleRotateDesk = () => {
    handleLayoutChange({
      ...layout,
      desk: {
        ...layout.desk,
        width: layout.desk.height,
        height: layout.desk.width,
        rotation: (layout.desk.rotation + 90) % 180,
      },
    });
  };

  const handleCheckSetup = () => {
    const result = evaluatePracticeSetup(activeClient, layout, attirePreset);
    setEvaluation(result);
    setIsDirtySinceCheck(false);

    const record: PersistedPracticeSetup = {
      clientId: activeClient.id,
      layout: cloneLayout(layout),
      attirePreset,
      evaluation: result,
      updatedAt: result.evaluatedAt,
    };
    savePracticeSetup(record);
    setSavedByClient((prev) => ({
      ...prev,
      [activeClient.id]: record,
    }));
  };

  const alignmentDescriptor =
    metrics.facingAlignmentDegrees >= 166 && metrics.seatingAngleDegrees <= 14
      ? "180° Opp."
      : metrics.facingAlignmentDegrees >= 110 &&
        metrics.facingAlignmentDegrees <= 160
      ? "Open Angled"
      : metrics.seatingAngleDegrees > 65
      ? "Wide Angle"
      : "Tight Angle";

  return (
    <div className="space-y-6">
      {/* Client Persona Switcher */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="mr-1 text-xs font-medium text-ink-muted">
            Active client profile:
          </span>
          {clients.map((client) => {
            const active = client.id === activeClient.id;
            const saved = hydrated ? savedByClient[client.id] : undefined;

            return (
              <button
                key={client.id}
                type="button"
                onClick={() => handleSelectClient(client)}
                className={`focus-ring flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                  active
                    ? "border-sage-300 bg-sage-50/80 text-sage-700 shadow-card"
                    : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink"
                }`}
              >
                <AvatarMark
                  initials={client.avatarInitials}
                  tone={client.accentTone}
                  size="sm"
                />
                <div>
                  <p className="text-xs font-semibold leading-tight text-ink">
                    {client.name}
                  </p>
                  <p className="text-[10px] text-ink-muted">
                    {saved
                      ? `Last score: ${saved.evaluation.overallScore}/100`
                      : "Not graded yet"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleCheckSetup}
          className="focus-ring inline-flex items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 py-2.5 text-xs font-semibold text-white shadow-card transition-colors hover:bg-sage-700"
        >
          <ClipboardCheck className="h-4 w-4" />
          Check Room Setup
        </button>
      </div>

      {/* Main Two-Column Practice Layout */}
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* Left: Interactive 2D Room + Controls + Wardrobe */}
        <div className="space-y-6">
          <RoomCanvas2D
            layout={layout}
            metrics={metrics}
            clientName={activeClient.name}
            selectedItem={selectedItem}
            onSelectItem={setSelectedItem}
            onLayoutChange={handleLayoutChange}
          />

          {/* Live Geometric Telemetry Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Compass className="h-3.5 w-3.5 text-sage-600" />
                Chair Angle
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {metrics.facingAlignmentDegrees}°{" "}
                <span className="text-xs font-normal text-ink-secondary">
                  ({alignmentDescriptor})
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Ruler className="h-3.5 w-3.5 text-slatec-500" />
                Seating Distance
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {metrics.distanceMeters.toFixed(2)} m
                <span className="ml-1 text-xs font-normal text-ink-muted">
                  ({(metrics.distanceMeters * 3.281).toFixed(1)} ft)
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <ShieldAlert className="h-3.5 w-3.5 text-amberc-600" />
                Desk Barrier
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${
                  metrics.hasDeskBarrier
                    ? "text-terracotta-600"
                    : "text-sage-700"
                }`}
              >
                {metrics.hasDeskBarrier ? "Between chairs" : "Clear path"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <DoorOpen className="h-3.5 w-3.5 text-sage-600" />
                Door Sightline
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${
                  metrics.doorVisibleFromClientSeat
                    ? "text-sage-700"
                    : "text-amberc-600"
                }`}
              >
                {metrics.doorVisibleFromClientSeat
                  ? "Visible"
                  : "Out of view"}
              </p>
            </div>
          </div>

          {/* Orientation Controls & Quick Presets */}
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-base font-semibold text-ink">
                Chair Orientation &amp; Quick Presets
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {ROOM_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.layout)}
                    className="focus-ring rounded-full border border-border bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleRotateDesk}
                  className="focus-ring inline-flex items-center gap-1 rounded-full border border-border bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <RotateCw className="h-3 w-3" />
                  Rotate Desk
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="focus-ring inline-flex items-center gap-1 rounded-full border border-border bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block rounded-xl border border-border bg-canvas p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    Therapist Chair Facing
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {Math.round(layout.therapistChair.rotation)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={layout.therapistChair.rotation}
                  onChange={(e) =>
                    handleLayoutChange({
                      ...layout,
                      therapistChair: {
                        ...layout.therapistChair,
                        rotation: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-sage-600"
                />
              </label>

              <label className="block rounded-xl border border-border bg-canvas p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    {activeClient.name}&rsquo;s Chair Facing
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {Math.round(layout.clientChair.rotation)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={layout.clientChair.rotation}
                  onChange={(e) =>
                    handleLayoutChange({
                      ...layout,
                      clientChair: {
                        ...layout.clientChair,
                        rotation: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-slatec-500"
                />
              </label>
            </div>
          </div>

          {/* Preset Wardrobe / Attire Selector */}
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-ink">
                  <Shirt className="h-4 w-4 text-sage-600" />
                  Wardrobe &amp; Attire Selector
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Choose attire that balances professionalism, warmth, and
                  healthy boundaries for {activeClient.name}.
                </p>
              </div>
              <Badge variant="neutral">4 Presets</Badge>
            </div>

            <AttireSelector
              selectedAttire={attirePreset}
              onSelect={handleSelectAttire}
            />
          </section>
        </div>

        {/* Right: Deterministic Clinical Feedback Engine Report */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-soft">
            <div className="flex items-start justify-between gap-3 border-b border-border/80 pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-600">
                  Deterministic Readiness Audit
                </p>
                <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">
                  Feedback for {activeClient.name}
                </h2>
                <p className="text-xs text-ink-secondary">
                  {activeClient.archetype}
                </p>
              </div>
              {evaluation && (
                <Badge
                  variant={
                    evaluation.readinessLabel === "Strong Fit"
                      ? "sage"
                      : evaluation.readinessLabel === "Needs Adjustment"
                      ? "amber"
                      : "terracotta"
                  }
                >
                  {evaluation.readinessLabel}
                </Badge>
              )}
            </div>

            {!evaluation ? (
              <div className="py-10 text-center">
                <Eye className="mx-auto h-8 w-8 text-ink-muted" />
                <p className="mt-3 font-serif text-base font-semibold text-ink">
                  Ready to evaluate your room
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  Arrange the chairs, desk, door, and plant, pick your attire,
                  then click{" "}
                  <strong className="font-semibold text-ink">
                    Check Room Setup
                  </strong>{" "}
                  to see how your choices affect perceived safety and power
                  dynamics.
                </p>
                <button
                  type="button"
                  onClick={handleCheckSetup}
                  className="focus-ring mt-5 inline-flex items-center gap-2 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sage-700"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Check Room Setup
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                {isDirtySinceCheck && (
                  <div className="rounded-xl border border-amberc-200 bg-amberc-50/60 px-3 py-2 text-[11px] font-medium text-amberc-600">
                    Room or attire modified — click{" "}
                    <strong>Check Room Setup</strong> to refresh your saved
                    score.
                  </div>
                )}

                {/* Score breakdown */}
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl border border-border bg-canvas p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Overall
                    </p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-ink">
                      {evaluation.overallScore}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-canvas p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Room
                    </p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-sage-700">
                      {evaluation.environmentScore}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-canvas p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Attire
                    </p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-slatec-600">
                      {evaluation.attireScore}
                    </p>
                  </div>
                </div>

                {/* Explanation items */}
                <ul className="space-y-2.5">
                  {evaluation.items.map((item) => {
                    const style =
                      item.status === "strength"
                        ? "border-sage-200/80 bg-sage-50/45"
                        : item.status === "watch"
                        ? "border-amberc-200/80 bg-amberc-50/45"
                        : "border-terracotta-200/80 bg-terracotta-50/45";

                    return (
                      <li
                        key={item.id}
                        className={`rounded-xl border p-3.5 ${style}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                            {item.status === "strength" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sage-600" />
                            ) : item.status === "watch" ? (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amberc-600" />
                            ) : (
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-terracotta-600" />
                            )}
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[10px] font-semibold text-ink-muted">
                            {item.impactLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                          {item.explanation}
                        </p>
                      </li>
                    );
                  })}
                </ul>

                <p className="text-[11px] text-ink-muted">
                  Latest room setup score saved locally for{" "}
                  <strong className="font-semibold text-ink">
                    {activeClient.name}
                  </strong>{" "}
                  to feed the Overview/Dashboard.
                </p>
              </div>
            )}
          </div>

          {/* Client Sensitivity Quick Card */}
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
            <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              {activeClient.name}&rsquo;s Baseline Sensitivities
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
              {activeClient.slug === "nethmi"
                ? "Avoidant students often feel scrutinized in face-to-face layouts or behind desks. Aim for ~45° open seating, calm greenery, and warm Smart Casual attire."
                : "Guarded veterans and working parents value clear structure, personal space, unpretentious credibility, and an unobstructed sightline to the room exit."}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
