# Luvia Clinic • By Pegasus Canopy — Project Brief

## 1. Overview
**Luvia Clinic** is a longitudinal clinical training simulator for psychology students. Unlike single-session text chatbots (e.g., PsySim), Luvia Clinic trains **whole-body, multi-session clinical readiness** through:
1. **Multi-Session AI Client Avatars** with progressive disclosure driven by trust scores across scheduled appointments.
2. **Environmental & Attire Practice Room** (2D chair arrangement, desk barriers, angles, and professional wardrobe selection).
3. **Handwritten Session Note Uploads** (photo uploads of physical notebooks tagged with SOAP/DAP labels + post-session reflection).

## 2. Branding & Visual Identity
- **App Name:** Luvia Clinic
- **Parent Brand:** Pegasus Canopy
- **Tagline:** Practice clinical intuition before your first real patient.
- **UI Aesthetic:** Calm, warm, clinical, uncluttered (soft neutrals, sage/slate accents, high readability).

## 3. Core Architecture & MVP Features
- **Dashboard:** Longitudinal progress charts (trust growth per client, completed appointments, room setup scores, note upload streak).
- **Client Roster & Appointment Calendar:** Weekly slot picker where Session 2+ stays locked until the prior session and post-session note are completed.
- **Therapy Session Room:** Expressive 2D avatar UI (states: `guarded`, `neutral`, `tense`, `open`, `distressed`), live session timer, optional emotional-state hint toggle, and chat/voice input.
- **Practice Room (Environment & Attire):**
  - 2D SVG/Canvas drag-and-drop room (therapist chair, client chair, desk/table, door, plant).
  - Track chair angle (e.g., 45° open vs. 180° confrontational) and desk barrier presence.
  - Preset attire cards (`Formal`, `Smart Casual`, `Too Casual`, `Overly Flashy`) graded deterministically against the active client's anxiety/guard profile.
- **Session Notes & Debrief:** Photo/camera upload for handwritten notes (SOAP/DAP format tags), self-reflection checklist, and AI-generated debrief showing why trust increased or decreased.

## 4. Client Personas (Seed Data — Do NOT use "Maya")
1. **Nethmi** (21, Avoidant University Student)
   - *Starting Trust Score:* 15 / 100
   - *Tier 1 (0–39, Guarded):* Surface complaints about exam stress and sleep.
   - *Tier 2 (40–74, Partial):* Admits feeling isolated and fearing academic failure.
   - *Tier 3 (75–100, Core Issue):* Reveals hidden family grief and guilt affecting her studies.
   - *Triggers:* Direct confrontation or desk barriers lower trust; 45° seating, warm calm tone, and open-ended validation raise trust.

2. **Liam** (38, Guarded Veteran / Working Parent)
   - *Starting Trust Score:* 10 / 100
   - *Tier 1 (0–39, Guarded):* Deflects with humor or short answers; blames "just being busy."
   - *Tier 2 (40–74, Partial):* Shares hypervigilance, irritability, and poor sleep.
   - *Tier 3 (75–100, Core Issue):* Opens up about anxiety around failing to protect his family.
   - *Triggers:* Overly flashy attire or rushed advice lowers trust; clear boundaries, respectful pacing, and unhurried silence raise trust.

## 5. AI Response Contract (Milestone 2)
Every AI client turn must return structured JSON:
```json
{
  "reply": "In-character client dialogue",
  "trustDelta": 0,
  "newTrustScore": 15,
  "emotionalState": "guarded",
  "unlockedTier": 1,
  "internalThought": "Hidden reasoning for debrief screen"
}

At session end, generate a concise Clinical Session Summary to inject into the next appointment's system prompt so memory persists across sessions.

6. Tech Stack Preferences
Framework: Next.js (App Router) + TypeScript

Styling: Tailwind CSS

State/Data: Local mock seed data first (structured cleanly for Supabase/Firebase swap later)

Icons/Charts: Lucide React + Recharts

7. Build Guardrails for Agents
Work one milestone/deliverable at a time. Do not scaffold future milestones unless explicitly asked.

Keep UI components clean, modular, and responsive (desktop + mobile).

Never add OCR grading to handwritten notes in the MVP; treat uploads as stored portfolio items paired with a reflection checklist.

Never use placeholder client names from competitors ("Maya").