import type { SessionNoteFormat, StoredSessionNote } from "@/types/clinic";

export const NOTE_FORMAT_GUIDES: Record<
  SessionNoteFormat,
  {
    label: string;
    tagline: string;
    sections: { code: string; title: string; hint: string }[];
  }
> = {
  SOAP: {
    label: "SOAP",
    tagline: "Structured medical & clinical progress format",
    sections: [
      { code: "S", title: "Subjective", hint: "Client's own words, mood, and concerns." },
      { code: "O", title: "Objective", hint: "Observable posture, gaze, pacing, and affect." },
      { code: "A", title: "Assessment", hint: "Clinical formulation of rapport, trust, and themes." },
      { code: "P", title: "Plan", hint: "Focus areas and pacing goals for the next session." },
    ],
  },
  DAP: {
    label: "DAP",
    tagline: "Streamlined counseling & narrative note format",
    sections: [
      { code: "D", title: "Data", hint: "Key subjective disclosures and observable cues." },
      { code: "A", title: "Assessment", hint: "Meaning-making, progress, and relational patterns." },
      { code: "P", title: "Plan", hint: "Next-appointment focus and continuity reminders." },
    ],
  },
};

export const REFLECTION_CHECKLIST_PROMPTS: { id: string; prompt: string }[] = [
  {
    id: "pacing",
    prompt: "I respected the client's pacing and allowed unhurried pauses when needed.",
  },
  {
    id: "nonverbal",
    prompt: "I noted observable non-verbal cues (gaze, posture, tension) alongside spoken words.",
  },
  {
    id: "empathy",
    prompt: "I validated feelings before moving toward problem-solving or direct advice.",
  },
  {
    id: "boundaries",
    prompt: "I maintained clear, warm clinical boundaries throughout the appointment.",
  },
  {
    id: "continuity",
    prompt: "I recorded at least one continuity thread to carry into the next session.",
  },
  {
    id: "self-awareness",
    prompt: "I reflected on moments where my own assumptions or urgency influenced the dialogue.",
  },
];

/** Compute consecutive-day note upload streak from stored portfolio notes. */
export function computeNoteStreakDays(notes: StoredSessionNote[]): number {
  if (notes.length === 0) return 0;

  const uniqueDays = new Set(
    notes.map((n) => {
      const d = new Date(n.uploadedAt);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    })
  );

  const sorted = Array.from(uniqueDays).sort().reverse();
  if (sorted.length === 0) return 0;

  const today = new Date();
  const toKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate()
    ).padStart(2, "0")}`;

  const todayKey = toKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = toKey(yesterday);

  // If latest note isn't from today or yesterday, streak is 0 active days.
  if (sorted[0] !== todayKey && sorted[0] !== yesterdayKey) {
    return 0;
  }

  let streak = 1;
  const cursor = new Date(`${sorted[0]}T00:00:00`);

  for (let i = 1; i < sorted.length; i += 1) {
    cursor.setDate(cursor.getDate() - 1);
    if (sorted[i] === toKey(cursor)) {
      streak += 1;
    } else {
      break;
    }
  }

  return streak;
}

/**
 * Downscale uploaded notebook photos client-side before storing as data URLs
 * in localStorage so quota remains healthy across multiple sessions.
 */
export async function compressImageToDataUrl(
  file: File,
  maxWidth = 1080,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected image file."));
    reader.onload = () => {
      const originalDataUrl = String(reader.result ?? "");
      const img = new Image();
      img.onerror = () => resolve(originalDataUrl);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(originalDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch {
          resolve(originalDataUrl);
        }
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
