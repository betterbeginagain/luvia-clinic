"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Circle,
  FileText,
  ImagePlus,
  Lock,
  Trash2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import {
  NOTE_FORMAT_GUIDES,
  REFLECTION_CHECKLIST_PROMPTS,
  compressImageToDataUrl,
  computeNoteStreakDays,
} from "@/lib/notes-helpers";
import { evaluateAppointments, formatShortDate } from "@/lib/session-logic";
import {
  applyLocalOverridesToAppointments,
  deleteSessionNote,
  loadAllSessionNotes,
  saveSessionNote,
} from "@/lib/session-storage";
import type {
  AppointmentSlot,
  ClientPersona,
  SessionNoteFormat,
  StoredSessionNote,
} from "@/types/clinic";
import { AvatarMark } from "@/components/ui/AvatarMark";
import { Badge } from "@/components/ui/Badge";

interface SessionNotesViewProps {
  clients: ClientPersona[];
  seedAppointments: AppointmentSlot[];
  initialClientSlug?: string;
  initialAppointmentId?: string;
}

export function SessionNotesView({
  clients,
  seedAppointments,
  initialClientSlug,
  initialAppointmentId,
}: SessionNotesViewProps) {
  const initialClient =
    clients.find((c) => c.slug === initialClientSlug) ?? clients[0];

  const [selectedClientId, setSelectedClientId] = useState(initialClient.id);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(() => {
    if (
      initialAppointmentId &&
      seedAppointments.some((a) => a.id === initialAppointmentId)
    ) {
      return initialAppointmentId;
    }
    return (
      seedAppointments.find((a) => a.clientId === initialClient.id)?.id ?? ""
    );
  });

  const [format, setFormat] = useState<SessionNoteFormat>("SOAP");
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [reflection, setReflection] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
    unlockedNext?: { id: string; sessionNumber: number; clientSlug: string };
  } | null>(null);

  const [savedNotes, setSavedNotes] = useState<StoredSessionNote[]>([]);
  const [appointments, setAppointments] =
    useState<AppointmentSlot[]>(seedAppointments);
  const [galleryFilter, setGalleryFilter] = useState<string>("all");
  const [lightboxNote, setLightboxNote] = useState<StoredSessionNote | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const refreshLocalState = () => {
    setSavedNotes(loadAllSessionNotes());
    setAppointments(applyLocalOverridesToAppointments(seedAppointments));
  };

  useEffect(() => {
    refreshLocalState();
  }, [seedAppointments]);

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const evaluated = useMemo(
    () => evaluateAppointments(appointments),
    [appointments]
  );

  const clientAppointments = useMemo(
    () => evaluated.filter((a) => a.clientId === selectedClientId),
    [evaluated, selectedClientId]
  );

  const streakDays = useMemo(
    () => computeNoteStreakDays(savedNotes),
    [savedNotes]
  );

  const filteredNotes = useMemo(
    () =>
      savedNotes.filter(
        (n) => galleryFilter === "all" || n.clientId === galleryFilter
      ),
    [savedNotes, galleryFilter]
  );

  const formatGuide = NOTE_FORMAT_GUIDES[format];

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const firstAppt = seedAppointments.find((a) => a.clientId === clientId);
    if (firstAppt) {
      setSelectedAppointmentId(firstAppt.id);
    }
    setFeedback(null);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFeedback({
        type: "error",
        message: "Please choose a photo or image file (JPG, PNG, WebP, or HEIC).",
      });
      return;
    }

    setFeedback(null);
    setIsProcessingImage(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImagePreview(compressed);
      setFileName(file.name);
    } catch {
      setFeedback({
        type: "error",
        message: "Could not load that image. Please try another photo.",
      });
    } finally {
      setIsProcessingImage(false);
    }
  };

  const toggleChecklistItem = (id: string) => {
    setChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const linkedAppt = appointments.find((a) => a.id === selectedAppointmentId);
    const linkedClient = clientMap.get(selectedClientId);
    if (!linkedAppt || !linkedClient) {
      setFeedback({
        type: "error",
        message: "Select a valid client and appointment before saving.",
      });
      return;
    }

    if (!imagePreview) {
      setFeedback({
        type: "error",
        message:
          "Upload or capture a photo of your handwritten notebook page first.",
      });
      return;
    }

    const noteRecord: StoredSessionNote = {
      id: `note-${linkedAppt.id}-${Date.now()}`,
      appointmentId: linkedAppt.id,
      clientId: linkedClient.id,
      sessionNumber: linkedAppt.sessionNumber,
      format,
      fileName: fileName || `${linkedClient.slug}-session-${linkedAppt.sessionNumber}.jpg`,
      imageDataUrl: imagePreview,
      reflectionChecklist: REFLECTION_CHECKLIST_PROMPTS.map((item) => ({
        id: item.id,
        prompt: item.prompt,
        checked: Boolean(checklist[item.id]),
      })),
      studentReflection: reflection.trim(),
      uploadedAt: new Date().toISOString(),
    };

    try {
      saveSessionNote(noteRecord);
      const updatedAppointments = applyLocalOverridesToAppointments(
        seedAppointments
      );
      const updatedEvaluated = evaluateAppointments(updatedAppointments);
      setSavedNotes(loadAllSessionNotes());
      setAppointments(updatedAppointments);

      const nextSession = updatedEvaluated.find(
        (a) =>
          a.clientId === linkedClient.id &&
          a.sessionNumber === linkedAppt.sessionNumber + 1
      );

      if (nextSession && nextSession.isUnlocked) {
        setFeedback({
          type: "success",
          message: `Note saved for ${linkedClient.name} Session ${linkedAppt.sessionNumber} (${format}). Session ${nextSession.sessionNumber} is now unlocked on the Calendar!`,
          unlockedNext: {
            id: nextSession.id,
            sessionNumber: nextSession.sessionNumber,
            clientSlug: linkedClient.slug,
          },
        });
      } else if (nextSession) {
        setFeedback({
          type: "success",
          message: `Note saved and marked complete for Session ${linkedAppt.sessionNumber} (${format}). Complete Session ${linkedAppt.sessionNumber} in the Session Room to unlock Session ${nextSession.sessionNumber}.`,
        });
      } else {
        setFeedback({
          type: "success",
          message: `Final session note saved to ${linkedClient.name}'s portfolio (${format}).`,
        });
      }

      // Reset form cleanly for the next upload
      setImagePreview(null);
      setFileName("");
      setChecklist({});
      setReflection("");
    } catch {
      setFeedback({
        type: "error",
        message:
          "Browser storage limit reached. Delete an older photo or upload a smaller image.",
      });
    }
  };

  const handleDeleteNote = (appointmentId: string) => {
    deleteSessionNote(appointmentId);
    refreshLocalState();
    if (lightboxNote?.appointmentId === appointmentId) {
      setLightboxNote(null);
    }
  };

  const checkedCount = REFLECTION_CHECKLIST_PROMPTS.filter(
    (item) => checklist[item.id]
  ).length;

  return (
    <div className="space-y-7">
      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <p className="text-xs font-medium text-ink-muted">
            Portfolio Notes Saved
          </p>
          <p className="mt-1.5 font-serif text-2xl font-semibold text-ink">
            {savedNotes.length}
          </p>
          <p className="text-[11px] text-ink-secondary">
            Stored locally · No OCR grading
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <p className="text-xs font-medium text-ink-muted">
            Active Note Streak
          </p>
          <p className="mt-1.5 font-serif text-2xl font-semibold text-sage-700">
            {streakDays}{" "}
            <span className="font-sans text-sm font-normal text-ink-muted">
              {streakDays === 1 ? "day" : "days"}
            </span>
          </p>
          <p className="text-[11px] text-ink-secondary">
            Consecutive logging days
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
          <p className="text-xs font-medium text-ink-muted">
            Calendar Unlock Rule
          </p>
          <p className="mt-1.5 text-sm font-semibold text-ink">
            Auto-sync enabled
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            Saving a note unlocks Session N+1 once Session N is completed
          </p>
        </div>
      </div>

      {/* Main Upload + Reflection Builder */}
      <form
        onSubmit={handleSaveNote}
        className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]"
      >
        {/* Left: Notebook Photo + Client/Session + Format */}
        <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-soft">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-600">
              New Portfolio Entry
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold text-ink">
              Upload Handwritten Session Note
            </h2>
          </div>

          {/* Client & Appointment Pickers */}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-ink">Client Persona</span>
              <select
                value={selectedClientId}
                onChange={(e) => handleSelectClient(e.target.value)}
                className="focus-ring w-full rounded-xl border border-border bg-canvas px-3 py-2.5 text-sm font-medium text-ink"
              >
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name} — {client.archetype}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-ink">
                Linked Appointment
              </span>
              <select
                value={selectedAppointmentId}
                onChange={(e) => setSelectedAppointmentId(e.target.value)}
                className="focus-ring w-full rounded-xl border border-border bg-canvas px-3 py-2.5 text-sm font-medium text-ink"
              >
                {clientAppointments.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    S{slot.sessionNumber}: {slot.sessionTitle} (
                    {slot.noteCompleted ? "Note saved" : slot.status})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* SOAP / DAP Format Toggle */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Note Format Tag
              </span>
              <div className="inline-flex rounded-xl border border-border bg-canvas p-0.5">
                {(["SOAP", "DAP"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setFormat(option)}
                    className={`focus-ring rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                      format === option
                        ? "bg-sage-600 text-white shadow-sm"
                        : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2 rounded-xl border border-border bg-canvas p-3 sm:grid-cols-2">
              {formatGuide.sections.map((section) => (
                <div key={section.code} className="text-[11px]">
                  <span className="font-bold text-sage-700">
                    {section.code} · {section.title}:
                  </span>{" "}
                  <span className="text-ink-secondary">{section.hint}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Camera / Drag-and-Drop Photo Uploader */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-ink">
              Notebook Photo
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            {imagePreview ? (
              <div className="relative overflow-hidden rounded-2xl border border-sage-200 bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreview}
                  alt="Preview of uploaded handwritten session note"
                  className="max-h-72 w-full object-contain bg-[#F3EFE9]"
                />
                <div className="flex items-center justify-between border-t border-border bg-surface px-4 py-2.5 text-xs">
                  <span className="truncate font-medium text-ink">
                    {fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview(null);
                      setFileName("");
                    }}
                    className="focus-ring inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-terracotta-600 hover:bg-terracotta-50"
                  >
                    <X className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  isDragging
                    ? "border-sage-400 bg-sage-50/70"
                    : "border-border-strong bg-canvas"
                }`}
              >
                <ImagePlus className="h-8 w-8 text-sage-600" />
                <p className="mt-3 text-sm font-semibold text-ink">
                  {isProcessingImage
                    ? "Processing photo..."
                    : "Drop a photo of your handwritten notes here"}
                </p>
                <p className="mt-1 max-w-sm text-xs text-ink-secondary">
                  Stored purely as a clinical portfolio image — never graded
                  with OCR.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink shadow-card hover:bg-surface-muted"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Choose File
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white shadow-card hover:bg-sage-700"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Take Photo
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Self-Reflection Checklist & Submit */}
        <section className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-soft">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-600">
                  Post-Session Reflection
                </p>
                <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">
                  Self-Reflection Checklist
                </h2>
              </div>
              <Badge variant={checkedCount >= 4 ? "sage" : "neutral"}>
                {checkedCount} / {REFLECTION_CHECKLIST_PROMPTS.length}
              </Badge>
            </div>

            <ul className="space-y-2">
              {REFLECTION_CHECKLIST_PROMPTS.map((item) => {
                const checked = Boolean(checklist[item.id]);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => toggleChecklistItem(item.id)}
                      className={`focus-ring flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-xs transition-colors ${
                        checked
                          ? "border-sage-200 bg-sage-50/55 text-ink"
                          : "border-border bg-canvas text-ink-secondary hover:bg-surface-muted"
                      }`}
                    >
                      {checked ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                      )}
                      <span className="leading-relaxed">{item.prompt}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-ink">
                Personal Reflection (Optional)
              </span>
              <textarea
                rows={3}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="Note one moment where you felt attuned, and one question you'd hold differently next time..."
                className="focus-ring w-full resize-none rounded-xl border border-border bg-canvas px-3 py-2.5 text-xs leading-relaxed text-ink placeholder:text-ink-muted"
              />
            </label>
          </div>

          <div className="space-y-3">
            {feedback && (
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  feedback.type === "success"
                    ? "border-sage-200 bg-sage-50/70 text-sage-700"
                    : "border-terracotta-200 bg-terracotta-50 text-terracotta-600"
                }`}
              >
                <p>{feedback.message}</p>
                {feedback.unlockedNext && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link
                      href={`/calendar?client=${feedback.unlockedNext.clientSlug}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-sage-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sage-700"
                    >
                      <Unlock className="h-3 w-3" />
                      Open Calendar
                    </Link>
                    <Link
                      href={`/session/${feedback.unlockedNext.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-sage-300 bg-surface px-2.5 py-1 text-[11px] font-semibold text-sage-700 hover:bg-sage-50"
                    >
                      Start Session {feedback.unlockedNext.sessionNumber}
                    </Link>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isProcessingImage}
              className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 py-3 text-xs font-semibold text-white shadow-card transition-colors hover:bg-sage-700 disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              Save {format} Note &amp; Update Unlock Status
            </button>
          </div>
        </section>
      </form>

      {/* Saved Portfolio Notes Gallery */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Handwritten Note Portfolio
            </h2>
            <p className="text-xs text-ink-secondary">
              Review archived notebook scans tagged by SOAP/DAP format and
              linked appointment.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setGalleryFilter("all")}
              className={`focus-ring rounded-full border px-3 py-1 text-xs font-semibold ${
                galleryFilter === "all"
                  ? "border-sage-300 bg-sage-50 text-sage-700"
                  : "border-border bg-surface text-ink-secondary"
              }`}
            >
              All ({savedNotes.length})
            </button>
            {clients.map((client) => (
              <button
                key={client.id}
                type="button"
                onClick={() => setGalleryFilter(client.id)}
                className={`focus-ring rounded-full border px-3 py-1 text-xs font-semibold ${
                  galleryFilter === client.id
                    ? "border-sage-300 bg-sage-50 text-sage-700"
                    : "border-border bg-surface text-ink-secondary"
                }`}
              >
                {client.name} (
                {savedNotes.filter((n) => n.clientId === client.id).length})
              </button>
            ))}
          </div>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center">
            <Lock className="mx-auto h-7 w-7 text-ink-muted" />
            <p className="mt-3 font-serif text-base font-semibold text-ink">
              No handwritten notes uploaded yet
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Upload your first notebook photo above to build your portfolio and
              unlock subsequent appointments automatically.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredNotes.map((note) => {
              const client = clientMap.get(note.clientId);
              const checked = note.reflectionChecklist.filter(
                (i) => i.checked
              ).length;

              return (
                <article
                  key={note.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxNote(note)}
                    className="focus-ring relative block h-44 w-full overflow-hidden bg-surface-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={note.imageDataUrl}
                      alt={`${client?.name ?? "Client"} Session ${note.sessionNumber} ${note.format} note`}
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                    />
                    <span className="absolute right-2.5 top-2.5 rounded-full border border-border bg-surface/95 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-sage-700 shadow-sm">
                      {note.format}
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        {client && (
                          <AvatarMark
                            initials={client.avatarInitials}
                            tone={client.accentTone}
                            size="sm"
                          />
                        )}
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {client?.name} · Session {note.sessionNumber}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {formatShortDate(note.uploadedAt.slice(0, 10))} ·{" "}
                            {checked}/{note.reflectionChecklist.length}{" "}
                            reflections checked
                          </p>
                        </div>
                      </div>
                      {note.studentReflection && (
                        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                          &ldquo;{note.studentReflection}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
                      <button
                        type="button"
                        onClick={() => setLightboxNote(note)}
                        className="focus-ring text-xs font-semibold text-sage-700 hover:underline"
                      >
                        View scan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.appointmentId)}
                        className="focus-ring inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-terracotta-600"
                        aria-label={`Delete Session ${note.sessionNumber} note`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Lightbox Modal for Full Scan Preview */}
      {lightboxNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Handwritten note preview"
          onClick={() => setLightboxNote(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {clientMap.get(lightboxNote.clientId)?.name} · Session{" "}
                  {lightboxNote.sessionNumber} ({lightboxNote.format})
                </p>
                <p className="text-[11px] text-ink-muted">
                  {lightboxNote.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxNote(null)}
                className="focus-ring rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-auto bg-[#F3EFE9] p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxNote.imageDataUrl}
                alt="Full size handwritten session note"
                className="mx-auto max-h-[60vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
