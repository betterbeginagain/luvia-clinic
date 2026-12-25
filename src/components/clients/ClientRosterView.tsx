"use client";

import { useMemo, useState } from "react";
import { Search, Users } from "lucide-react";
import type { ClientPersona, EvaluatedAppointment } from "@/types/clinic";
import { ClientCard } from "@/components/clients/ClientCard";

interface ClientRosterViewProps {
  clients: ClientPersona[];
  appointments: EvaluatedAppointment[];
}

export function ClientRosterView({
  clients,
  appointments,
}: ClientRosterViewProps) {
  const [query, setQuery] = useState("");
  const [accentFilter, setAccentFilter] = useState<"all" | "sage" | "slate">(
    "all"
  );

  const filteredClients = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return clients.filter((client) => {
      if (accentFilter !== "all" && client.accentTone !== accentFilter) {
        return false;
      }

      if (!normalized) return true;

      const haystack = [
        client.name,
        client.archetype,
        client.roleSummary,
        ...client.presentingConcerns,
        ...client.triggers.map((t) => t.label),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalized);
    });
  }, [clients, query, accentFilter]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, archetype, or trigger..."
            className="focus-ring w-full rounded-xl border border-border bg-canvas py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-ink-muted">
            Profile group:
          </span>
          {(
            [
              { id: "all", label: "All Clients" },
              { id: "sage", label: "Avoidant" },
              { id: "slate", label: "Guarded" },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setAccentFilter(option.id)}
              className={`focus-ring rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                accentFilter === option.id
                  ? "border-sage-300 bg-sage-50 text-sage-700"
                  : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      {filteredClients.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-surface/60 px-6 py-14 text-center">
          <Users className="h-8 w-8 text-ink-muted" />
          <p className="mt-3 font-serif text-lg font-semibold text-ink">
            No matching client personas
          </p>
          <p className="mt-1 text-sm text-ink-secondary">
            Try clearing your search or selecting &ldquo;All Clients&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setAccentFilter("all");
            }}
            className="focus-ring mt-4 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {filteredClients.map((client) => (
            <ClientCard
              key={client.id}
              client={client}
              appointments={appointments.filter((a) => a.clientId === client.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
