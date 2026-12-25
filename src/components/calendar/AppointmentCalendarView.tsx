"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RotateCcw,
  Unlock,
} from "lucide-react";
import { CALENDAR_WEEKS, WEEKDAYS } from "@/data/seed";
import { CLOUD_SYNC_EVENT } from "@/lib/cloud-sync";
import { evaluateAppointments, formatShortDate } from "@/lib/session-logic";
import {
  applyLocalOverridesToAppointments,
  clearCalendarOverrides,
  saveCalendarOverride,
} from "@/lib/session-storage";
import type { AppointmentSlot, ClientPersona } from "@/types/clinic";
import { Badge } from "@/components/ui/Badge";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { SlotDetailPanel } from "@/components/calendar/SlotDetailPanel";

interface AppointmentCalendarViewProps {
  clients: ClientPersona[];
  initialAppointments: AppointmentSlot[];
  initialClientSlug?: string;
}

export function AppointmentCalendarView({
  clients,
  initialAppointments,
  initialClientSlug,
}: AppointmentCalendarViewProps) {
  const validInitialClient = clients.find(
    (c) => c.slug === initialClientSlug
  )?.id;

  const [appointments, setAppointments] =
    useState<AppointmentSlot[]>(initialAppointments);

  // Hydrate persisted completion/note preview flags safely after mount & cloud sync
  useEffect(() => {
    const load = () =>
      setAppointments(applyLocalOverridesToAppointments(initialAppointments));
    load();
    window.addEventListener(CLOUD_SYNC_EVENT, load);
    return () => window.removeEventListener(CLOUD_SYNC_EVENT, load);
  }, [initialAppointments]);
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [clientFilter, setClientFilter] = useState<string>(
    validInitialClient ?? "all"
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(() => {
    if (validInitialClient) {
      return (
        initialAppointments.find((a) => a.clientId === validInitialClient)
          ?.id ?? null
      );
    }
    return initialAppointments[0]?.id ?? null;
  });

  const evaluated = useMemo(
    () => evaluateAppointments(appointments),
    [appointments]
  );

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const visibleAppointments = useMemo(
    () =>
      evaluated.filter(
        (slot) => clientFilter === "all" || slot.clientId === clientFilter
      ),
    [evaluated, clientFilter]
  );

  const activeWeekMeta =
    CALENDAR_WEEKS.find((w) => w.weekNumber === selectedWeek) ??
    CALENDAR_WEEKS[0];

  const weekAppointments = useMemo(
    () => visibleAppointments.filter((a) => a.weekNumber === selectedWeek),
    [visibleAppointments, selectedWeek]
  );

  const selectedSlot =
    evaluated.find((slot) => slot.id === selectedSlotId) ?? null;
  const selectedClient = selectedSlot
    ? clientMap.get(selectedSlot.clientId) ?? null
    : null;

  const hasChanges = useMemo(() => {
    return appointments.some((slot, idx) => {
      const seed = initialAppointments[idx];
      return (
        slot.baseStatus !== seed.baseStatus ||
        slot.noteCompleted !== seed.noteCompleted
      );
    });
  }, [appointments, initialAppointments]);

  const handleToggleSchedule = (slotId: string) => {
    setAppointments((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        if (slot.baseStatus === "scheduled") {
          saveCalendarOverride(slotId, { baseStatus: "unlocked" });
          return { ...slot, baseStatus: "unlocked" };
        }
        if (slot.baseStatus === "unlocked") {
          saveCalendarOverride(slotId, { baseStatus: "scheduled" });
          return { ...slot, baseStatus: "scheduled" };
        }
        return slot;
      })
    );
  };

  const handleToggleSessionCompleted = (slotId: string) => {
    setAppointments((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        const nextStatus =
          slot.baseStatus === "completed" ? "scheduled" : "completed";
        saveCalendarOverride(slotId, { baseStatus: nextStatus });
        return {
          ...slot,
          baseStatus: nextStatus,
        };
      })
    );
  };

  const handleToggleNoteCompleted = (slotId: string) => {
    setAppointments((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        const nextNoteCompleted = !slot.noteCompleted;
        saveCalendarOverride(slotId, { noteCompleted: nextNoteCompleted });
        return { ...slot, noteCompleted: nextNoteCompleted };
      })
    );
  };

  const handleReset = () => {
    clearCalendarOverrides();
    setAppointments(initialAppointments);
  };

  const handleSelectSlot = (slotId: string, weekNumber: number) => {
    setSelectedSlotId(slotId);
    setSelectedWeek(weekNumber);
  };

  return (
    <div className="space-y-6">
      {/* Top Filters & Legend */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-ink-muted">
            Client:
          </span>
          <button
            type="button"
            onClick={() => setClientFilter("all")}
            className={`focus-ring rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              clientFilter === "all"
                ? "border-sage-300 bg-sage-50 text-sage-700"
                : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink"
            }`}
          >
            All Clients
          </button>
          {clients.map((client) => (
            <button
              key={client.id}
              type="button"
              onClick={() => {
                setClientFilter(client.id);
                const firstForClient = evaluated.find(
                  (a) => a.clientId === client.id
                );
                if (firstForClient) {
                  setSelectedSlotId(firstForClient.id);
                }
              }}
              className={`focus-ring rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                clientFilter === client.id
                  ? "border-sage-300 bg-sage-50 text-sage-700"
                  : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink"
              }`}
            >
              {client.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sage-500" />
            Booked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slatec-500" />
            Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amberc-500" />
            Locked
          </span>
          {hasChanges && (
            <button
              type="button"
              onClick={handleReset}
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-border bg-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink hover:bg-surface-muted"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Longitudinal Unlock Progression Strip */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-serif text-base font-semibold text-ink">
            Session Chain
          </h2>
          <p className="text-xs text-ink-muted">
            Prior session + note unlocks next
          </p>
        </div>

        <div className="space-y-4">
          {clients
            .filter((c) => clientFilter === "all" || c.id === clientFilter)
            .map((client) => {
              const clientSlots = evaluated.filter(
                (s) => s.clientId === client.id
              );

              return (
                <div
                  key={client.id}
                  className="flex flex-col gap-3 rounded-xl border border-border/80 bg-canvas p-3.5 md:flex-row md:items-center"
                >
                  <div className="flex w-44 shrink-0 items-center gap-2.5">
                    <AvatarMark
                      initials={client.avatarInitials}
                      tone={client.accentTone}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {client.name}
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">
                        Trust {client.startingTrustScore}/100
                      </p>
                    </div>
                  </div>

                  <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
                    {clientSlots.map((slot) => {
                      const isSelected = slot.id === selectedSlotId;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() =>
                            handleSelectSlot(slot.id, slot.weekNumber)
                          }
                          className={`focus-ring flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all ${
                            isSelected
                              ? "ring-2 ring-sage-500/40"
                              : "hover:border-border-strong"
                          } ${
                            slot.status === "locked"
                              ? "border-amberc-200/90 bg-amberc-50/50 text-amberc-600"
                              : slot.status === "completed" ||
                                slot.status === "scheduled"
                              ? "border-sage-200 bg-sage-50/70 text-sage-700"
                              : "border-slatec-200 bg-slatec-50/70 text-slatec-600"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="text-[11px] font-bold">
                              S{slot.sessionNumber} · W{slot.weekNumber}
                            </span>
                            {slot.status === "locked" && (
                              <Lock className="h-3 w-3 shrink-0" />
                            )}
                            {slot.status === "unlocked" && (
                              <Unlock className="h-3 w-3 shrink-0" />
                            )}
                            {slot.status === "scheduled" && (
                              <CalendarCheck className="h-3 w-3 shrink-0" />
                            )}
                            {slot.status === "completed" && (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            )}
                          </div>
                          <span className="mt-0.5 text-[10px] font-medium capitalize opacity-90">
                            {slot.status}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      {/* Main Weekly Picker + Detail Panel */}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
          {/* Week switcher header */}
          <div className="flex flex-col gap-3 border-b border-border/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink">
                {activeWeekMeta.label} Schedule
              </h2>
              <p className="text-xs text-ink-muted">
                {activeWeekMeta.dateRange}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
                disabled={selectedWeek === 1}
                className="focus-ring rounded-lg border border-border bg-canvas p-1.5 text-ink-secondary transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Previous week"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center rounded-xl border border-border bg-canvas p-0.5">
                {CALENDAR_WEEKS.map((week) => (
                  <button
                    key={week.weekNumber}
                    type="button"
                    onClick={() => setSelectedWeek(week.weekNumber)}
                    className={`focus-ring rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      selectedWeek === week.weekNumber
                        ? "bg-sage-600 text-white shadow-sm"
                        : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                    }`}
                  >
                    W{week.weekNumber}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setSelectedWeek((w) =>
                    Math.min(CALENDAR_WEEKS.length, w + 1)
                  )
                }
                disabled={selectedWeek === CALENDAR_WEEKS.length}
                className="focus-ring rounded-lg border border-border bg-canvas p-1.5 text-ink-secondary transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Next week"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 5-Day Grid */}
          <div className="grid divide-y divide-border/80 md:grid-cols-5 md:divide-x md:divide-y-0">
            {WEEKDAYS.map((day) => {
              const daySlots = weekAppointments.filter(
                (slot) => slot.dayOfWeek === day
              );

              return (
                <div
                  key={day}
                  className="flex min-h-[160px] flex-col p-3 md:min-h-[280px]"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
                      {day}
                    </span>
                    {daySlots.length > 0 && (
                      <span className="text-[11px] font-medium text-ink-secondary">
                        {formatShortDate(daySlots[0].dateISO)}
                      </span>
                    )}
                  </div>

                  {daySlots.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/80 bg-canvas/50 p-3 text-center">
                      <span className="text-[11px] text-ink-muted">
                        Open clinic day
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {daySlots.map((slot) => {
                        const client = clientMap.get(slot.clientId);
                        const isSelected = slot.id === selectedSlotId;

                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => setSelectedSlotId(slot.id)}
                            className={`focus-ring w-full rounded-xl border p-3 text-left transition-all ${
                              isSelected
                                ? "ring-2 ring-sage-500/45"
                                : "hover:shadow-sm"
                            } ${
                              slot.status === "locked"
                                ? "border-amberc-200 bg-amberc-50/60"
                                : slot.status === "completed" ||
                                  slot.status === "scheduled"
                                ? "border-sage-200 bg-sage-50/65"
                                : "border-slatec-200 bg-slatec-50/65"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-ink">
                                {client?.name ?? "Client"}
                              </span>
                              {slot.status === "locked" ? (
                                <Lock className="h-3.5 w-3.5 text-amberc-600" />
                              ) : slot.status === "completed" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-sage-600" />
                              ) : slot.status === "scheduled" ? (
                                <CalendarCheck className="h-3.5 w-3.5 text-sage-600" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5 text-slatec-500" />
                              )}
                            </div>

                            <p className="mt-1 text-[11px] font-medium leading-snug text-ink-secondary">
                              S{slot.sessionNumber}: {slot.sessionTitle}
                            </p>

                            <div className="mt-2 flex items-center gap-1 text-[10px] font-medium text-ink-muted">
                              <Clock className="h-3 w-3" />
                              <span>
                                {slot.startTime}–{slot.endTime}
                              </span>
                            </div>

                            <div className="mt-2">
                              {slot.status === "locked" && (
                                <Badge variant="amber">Locked</Badge>
                              )}
                              {slot.status === "unlocked" && (
                                <Badge variant="slate">Unlocked</Badge>
                              )}
                              {slot.status === "scheduled" && (
                                <Badge variant="sage">Scheduled</Badge>
                              )}
                              {slot.status === "completed" && (
                                <Badge variant="sage">Completed</Badge>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Slot Inspector */}
        <SlotDetailPanel
          slot={selectedSlot}
          client={selectedClient}
          onToggleSchedule={handleToggleSchedule}
          onToggleSessionCompleted={handleToggleSessionCompleted}
          onToggleNoteCompleted={handleToggleNoteCompleted}
        />
      </div>
    </div>
  );
}
