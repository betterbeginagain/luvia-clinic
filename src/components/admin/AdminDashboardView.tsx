"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { AdminOverviewStats } from "@/lib/clinic-repository-server";
import type { ClientPersona, EmotionalState } from "@/types/clinic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";

interface AdminDashboardViewProps {
  initialClients: ClientPersona[];
  stats: AdminOverviewStats;
}

interface ClientFormState {
  id: string | null;
  name: string;
  age: number;
  archetype: string;
  roleSummary: string;
  intakeSummary: string;
  accentTone: "sage" | "slate";
  startingTrustScore: number;
  defaultEmotionalState: EmotionalState;
  tier1Summary: string;
  tier2Summary: string;
  tier3Summary: string;
  idealChairAngleDegrees: number;
  prefersNoDeskBarrier: boolean;
  plannedSessions: number;
}

function emptyForm(): ClientFormState {
  return {
    id: null,
    name: "",
    age: 26,
    archetype: "",
    roleSummary: "",
    intakeSummary: "",
    accentTone: "sage",
    startingTrustScore: 15,
    defaultEmotionalState: "guarded",
    tier1Summary: "Shares surface concerns while testing rapport.",
    tier2Summary: "Opens up about daily strain and hesitation.",
    tier3Summary: "Reveals deeper core fears and relational meaning.",
    idealChairAngleDegrees: 45,
    prefersNoDeskBarrier: true,
    plannedSessions: 4,
  };
}

function formFromClient(client: ClientPersona): ClientFormState {
  return {
    id: client.id,
    name: client.name,
    age: client.age,
    archetype: client.archetype,
    roleSummary: client.roleSummary,
    intakeSummary: client.intakeSummary,
    accentTone: client.accentTone,
    startingTrustScore: client.startingTrustScore,
    defaultEmotionalState: client.defaultEmotionalState,
    tier1Summary: client.disclosureTiers[0]?.summary ?? "",
    tier2Summary: client.disclosureTiers[1]?.summary ?? "",
    tier3Summary: client.disclosureTiers[2]?.summary ?? "",
    idealChairAngleDegrees: client.idealChairAngleDegrees,
    prefersNoDeskBarrier: client.prefersNoDeskBarrier,
    plannedSessions: client.plannedSessions,
  };
}

export function AdminDashboardView({
  initialClients,
  stats,
}: AdminDashboardViewProps) {
  const router = useRouter();
  const [clients, setClients] = useState<ClientPersona[]>(initialClients);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ClientFormState>(emptyForm());
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setError(null);
    setForm(emptyForm());
    setFormOpen(true);
  };

  const openEdit = (client: ClientPersona) => {
    setError(null);
    setForm(formFromClient(client));
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);

    const payload = {
      name: form.name.trim(),
      age: Number(form.age),
      archetype: form.archetype.trim(),
      roleSummary: form.roleSummary.trim(),
      intakeSummary: form.intakeSummary.trim(),
      accentTone: form.accentTone,
      startingTrustScore: Number(form.startingTrustScore),
      defaultEmotionalState: form.defaultEmotionalState,
      idealChairAngleDegrees: Number(form.idealChairAngleDegrees),
      prefersNoDeskBarrier: form.prefersNoDeskBarrier,
      plannedSessions: Number(form.plannedSessions),
      disclosureTiers: [
        {
          level: 1 as const,
          label: "Guarded" as const,
          minTrust: 0,
          maxTrust: 39,
          summary: form.tier1Summary.trim(),
          keyThemes: [],
        },
        {
          level: 2 as const,
          label: "Partial" as const,
          minTrust: 40,
          maxTrust: 74,
          summary: form.tier2Summary.trim(),
          keyThemes: [],
        },
        {
          level: 3 as const,
          label: "Core Issue" as const,
          minTrust: 75,
          maxTrust: 100,
          summary: form.tier3Summary.trim(),
          keyThemes: [],
        },
      ],
    };

    try {
      const isEdit = form.id !== null;
      const response = await fetch(
        isEdit ? `/api/admin/clients/${form.id}` : "/api/admin/clients",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to save client.");
      }

      const saved = data as ClientPersona;
      setClients((prev) =>
        isEdit ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved]
      );
      setFormOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save client.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (client: ClientPersona) => {
    const ok = window.confirm(`Delete client "${client.name}"?`);
    if (!ok) return;

    setDeletingId(client.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/clients/${client.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Delete failed.");
      }
      setClients((prev) => prev.filter((c) => c.id !== client.id));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Aggregate Stats */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Users</span>
            <Users className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {stats.userCount}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Sessions</span>
            <MessageSquare className="h-4 w-4 text-slatec-500" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {stats.sessionCount}
            <span className="ml-1.5 font-sans text-xs font-normal text-ink-muted">
              ({stats.completedSessions} done)
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Clients</span>
            <Users className="h-4 w-4 text-sage-600" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {clients.length}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Notes</span>
            <FileText className="h-4 w-4 text-amberc-500" />
          </div>
          <p className="mt-2 font-serif text-3xl font-semibold text-ink">
            {stats.noteCount}
          </p>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-terracotta-200 bg-terracotta-50 px-4 py-2.5 text-xs text-terracotta-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Client Persona Manager */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-soft">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-semibold text-ink">
            AI Clients
          </h2>
          <button
            type="button"
            onClick={openCreate}
            className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sage-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Client
          </button>
        </div>

        <div className="divide-y divide-border/80">
          {clients.map((client) => (
            <div
              key={client.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3.5">
                <AvatarMark
                  initials={client.avatarInitials}
                  tone={client.accentTone}
                  size="sm"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {client.name}
                      <span className="ml-1 font-normal text-ink-muted">
                        · {client.age}
                      </span>
                    </p>
                    <Badge variant={client.accentTone === "sage" ? "sage" : "slate"}>
                      Trust {client.startingTrustScore}
                    </Badge>
                    <Badge variant="neutral" className="capitalize">
                      {client.defaultEmotionalState}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary">{client.archetype}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/clients/${client.slug}`}
                  className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary hover:text-ink"
                  title="Open profile"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => openEdit(client)}
                  className="focus-ring inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(client)}
                  disabled={deletingId === client.id}
                  className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-ink-muted hover:border-terracotta-200 hover:bg-terracotta-50 hover:text-terracotta-600 disabled:opacity-50"
                  title="Delete client"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Add / Edit Client Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-ink">
                {form.id ? "Edit Client" : "New Client"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="focus-ring rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-ink-secondary">Name</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-ink-secondary">Age</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={form.age}
                  onChange={(e) =>
                    setForm({ ...form, age: Number(e.target.value) })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-ink-secondary">Archetype</span>
                <input
                  required
                  value={form.archetype}
                  onChange={(e) =>
                    setForm({ ...form, archetype: e.target.value })
                  }
                  placeholder="e.g. Anxious Graduate Student"
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-ink-secondary">
                  Starting Trust (0–100)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.startingTrustScore}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      startingTrustScore: Number(e.target.value),
                    })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-ink-secondary">
                  Default State
                </span>
                <select
                  value={form.defaultEmotionalState}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultEmotionalState: e.target.value as EmotionalState,
                    })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                >
                  <option value="guarded">Guarded</option>
                  <option value="neutral">Neutral</option>
                  <option value="tense">Tense</option>
                  <option value="open">Open</option>
                  <option value="distressed">Distressed</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-ink-secondary">Tone</span>
                <select
                  value={form.accentTone}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      accentTone: e.target.value as "sage" | "slate",
                    })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                >
                  <option value="sage">Sage</option>
                  <option value="slate">Slate</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-ink-secondary">
                  Sessions (1–4)
                </span>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={form.plannedSessions}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plannedSessions: Number(e.target.value),
                    })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-ink-secondary">
                  Intake Summary
                </span>
                <textarea
                  rows={2}
                  value={form.intakeSummary}
                  onChange={(e) =>
                    setForm({ ...form, intakeSummary: e.target.value })
                  }
                  className="focus-ring w-full resize-none rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-ink"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-ink-secondary">
                  Tier 1 (0–39)
                </span>
                <input
                  value={form.tier1Summary}
                  onChange={(e) =>
                    setForm({ ...form, tier1Summary: e.target.value })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-xs text-ink"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-ink-secondary">
                  Tier 2 (40–74)
                </span>
                <input
                  value={form.tier2Summary}
                  onChange={(e) =>
                    setForm({ ...form, tier2Summary: e.target.value })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-xs text-ink"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-ink-secondary">
                  Tier 3 (75–100)
                </span>
                <input
                  value={form.tier3Summary}
                  onChange={(e) =>
                    setForm({ ...form, tier3Summary: e.target.value })
                  }
                  className="focus-ring h-9 w-full rounded-xl border border-border bg-canvas px-3 text-xs text-ink"
                />
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="focus-ring rounded-xl border border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink-secondary hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="focus-ring rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sage-700 disabled:opacity-60"
              >
                {isSaving ? "Saving..." : "Save Client"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
