import type {
  AttirePresetId,
  ClientPersona,
  PracticeAttireOption,
  PracticeFeedbackItem,
  PracticeRoomLayout,
  PracticeRoomMetrics,
  PracticeSetupEvaluation,
  RoomWall,
} from "@/types/clinic";

export const ROOM_WIDTH = 640;
export const ROOM_HEIGHT = 420;
export const ROOM_PADDING = 38;
/** Approximate scale: 100 SVG px ≈ 1.0 m for realistic therapy room dimensions. */
const PIXELS_PER_METER = 100;

export const ATTIRE_OPTIONS: PracticeAttireOption[] = [
  {
    id: "smart_casual",
    label: "Smart Casual",
    subtitle: "Tailored knit, soft blazer, neutral trousers",
    description:
      "Approachable, calm, and clearly professional without institutional rigidity.",
    professionalism: "high",
    warmth: "high",
    boundaries: "balanced",
    cueSummary: "Balances approachable warmth with grounded clinical authority.",
  },
  {
    id: "formal",
    label: "Formal",
    subtitle: "Structured dark suit, crisp collar, polished shoes",
    description:
      "Signals strong credentials and firm structure, though it can feel intimidating to avoidant clients.",
    professionalism: "high",
    warmth: "low",
    boundaries: "high",
    cueSummary: "Emphasizes authority and clear boundaries; lowers perceived softness.",
  },
  {
    id: "too_casual",
    label: "Too Casual",
    subtitle: "Graphic tee, hoodie, worn sneakers",
    description:
      "Relatable on the surface, but can blur role clarity and reduce confidence in clinical containment.",
    professionalism: "low",
    warmth: "high",
    boundaries: "low",
    cueSummary: "Feels informal and relaxed; risks weakening professional credibility.",
  },
  {
    id: "overly_flashy",
    label: "Overly Flashy",
    subtitle: "Bold luxury prints, heavy jewelry, high-contrast styling",
    description:
      "Draws attention to status and clinician image, creating distance and skepticism in guarded clients.",
    professionalism: "balanced",
    warmth: "low",
    boundaries: "excessive",
    cueSummary: "Signals status hierarchy; disrupts emotional attunement and safety.",
  },
];

export const ROOM_PRESETS: {
  id: string;
  label: string;
  layout: PracticeRoomLayout;
}[] = [
  {
    id: "open_45",
    label: "45° Open Setup",
    layout: {
      therapistChair: { x: 248, y: 244, rotation: 22 },
      clientChair: { x: 404, y: 244, rotation: 158 },
      desk: { x: 116, y: 94, width: 118, height: 58, rotation: 0 },
      door: { x: 132, y: ROOM_HEIGHT - 16, wall: "bottom" },
      plant: { x: 488, y: 162 },
    },
  },
  {
    id: "desk_barrier",
    label: "Desk Barrier",
    layout: {
      therapistChair: { x: 196, y: 218, rotation: 0 },
      clientChair: { x: 432, y: 218, rotation: 180 },
      desk: { x: 314, y: 218, width: 78, height: 132, rotation: 0 },
      door: { x: 540, y: ROOM_HEIGHT - 16, wall: "bottom" },
      plant: { x: 552, y: 88 },
    },
  },
  {
    id: "confrontational_180",
    label: "180° Face-to-Face",
    layout: {
      therapistChair: { x: 232, y: 215, rotation: 0 },
      clientChair: { x: 382, y: 215, rotation: 180 },
      desk: { x: 115, y: 92, width: 112, height: 56, rotation: 0 },
      door: { x: 540, y: ROOM_HEIGHT - 16, wall: "bottom" },
      plant: { x: 552, y: 88 },
    },
  },
];

export function cloneLayout(layout: PracticeRoomLayout): PracticeRoomLayout {
  return {
    therapistChair: { ...layout.therapistChair },
    clientChair: { ...layout.clientChair },
    desk: { ...layout.desk },
    door: { ...layout.door },
    plant: { ...layout.plant },
  };
}

export function getDefaultLayoutForClient(
  client: ClientPersona
): PracticeRoomLayout {
  // Start with a slightly suboptimal desk-adjacent layout so students feel the payoff
  // of refining chair angle, barrier placement, and sightlines.
  if (client.slug === "liam") {
    return {
      therapistChair: { x: 222, y: 238, rotation: -6 },
      clientChair: { x: 416, y: 214, rotation: 170 },
      desk: { x: 316, y: 120, width: 112, height: 56, rotation: 0 },
      door: { x: 556, y: ROOM_HEIGHT - 16, wall: "bottom" },
      plant: { x: 96, y: 332 },
    };
  }

  return {
    therapistChair: { x: 225, y: 224, rotation: 0 },
    clientChair: { x: 412, y: 224, rotation: 180 },
    desk: { x: 318, y: 224, width: 72, height: 118, rotation: 0 },
    door: { x: 540, y: ROOM_HEIGHT - 16, wall: "bottom" },
    plant: { x: 548, y: 92 },
  };
}

/** Snap a dragged door cleanly to the nearest room perimeter wall. */
export function snapDoorToWall(x: number, y: number): {
  x: number;
  y: number;
  wall: RoomWall;
} {
  const clampedX = Math.max(76, Math.min(ROOM_WIDTH - 76, x));
  const clampedY = Math.max(76, Math.min(ROOM_HEIGHT - 76, y));

  const distances: { wall: RoomWall; d: number }[] = [
    { wall: "top", d: y },
    { wall: "bottom", d: ROOM_HEIGHT - y },
    { wall: "left", d: x },
    { wall: "right", d: ROOM_WIDTH - x },
  ];
  distances.sort((a, b) => a.d - b.d);
  const nearest = distances[0].wall;

  switch (nearest) {
    case "top":
      return { x: clampedX, y: 16, wall: "top" };
    case "bottom":
      return { x: clampedX, y: ROOM_HEIGHT - 16, wall: "bottom" };
    case "left":
      return { x: 16, y: clampedY, wall: "left" };
    case "right":
      return { x: ROOM_WIDTH - 16, y: clampedY, wall: "right" };
  }
}

function normalizeAngleDiff(deg: number): number {
  let diff = Math.abs(deg) % 360;
  if (diff > 180) diff = 360 - diff;
  return diff;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const cross = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    rx: number,
    ry: number
  ) => (qx - px) * (ry - py) - (qy - py) * (rx - px);

  const d1 = cross(ax, ay, bx, by, cx, cy);
  const d2 = cross(ax, ay, bx, by, dx, dy);
  const d3 = cross(cx, cy, dx, dy, ax, ay);
  const d4 = cross(cx, cy, dx, dy, bx, by);

  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }

  return false;
}

function lineIntersectsDesk(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  desk: PracticeRoomLayout["desk"]
): boolean {
  const halfW = desk.width / 2;
  const halfH = desk.height / 2;

  // Check endpoints inside desk padded bounds
  if (
    (ax >= desk.x - halfW &&
      ax <= desk.x + halfW &&
      ay >= desk.y - halfH &&
      ay <= desk.y + halfH) ||
    (bx >= desk.x - halfW &&
      bx <= desk.x + halfW &&
      by >= desk.y - halfH &&
      by <= desk.y + halfH)
  ) {
    return true;
  }

  const corners = [
    { x: desk.x - halfW, y: desk.y - halfH },
    { x: desk.x + halfW, y: desk.y - halfH },
    { x: desk.x + halfW, y: desk.y + halfH },
    { x: desk.x - halfW, y: desk.y + halfH },
  ];

  for (let i = 0; i < 4; i += 1) {
    const c1 = corners[i];
    const c2 = corners[(i + 1) % 4];
    if (segmentsIntersect(ax, ay, bx, by, c1.x, c1.y, c2.x, c2.y)) {
      return true;
    }
  }

  return false;
}

/**
 * Pure geometric measurements derived from the 2D floorplan coordinates.
 */
export function computeRoomMetrics(
  layout: PracticeRoomLayout
): PracticeRoomMetrics {
  const t = layout.therapistChair;
  const c = layout.clientChair;

  const dx = c.x - t.x;
  const dy = c.y - t.y;
  const distancePx = Math.hypot(dx, dy);
  const distanceMeters = Math.round((distancePx / PIXELS_PER_METER) * 100) / 100;

  // Facing alignment: 180° means chairs directly oppose each other, 120–145° is open angled.
  const facingAlignmentDegrees = Math.round(
    normalizeAngleDiff(t.rotation - c.rotation)
  );

  // Openness angle relative to direct face-to-face line (0° = confrontational 180° opposition).
  const therapistLineAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const clientLineAngle = (Math.atan2(-dy, -dx) * 180) / Math.PI;
  const therapistOffset = normalizeAngleDiff(t.rotation - therapistLineAngle);
  const clientOffset = normalizeAngleDiff(c.rotation - clientLineAngle);
  const seatingAngleDegrees = Math.round((therapistOffset + clientOffset) / 2);

  const hasDeskBarrier = lineIntersectsDesk(t.x, t.y, c.x, c.y, layout.desk);

  // Door visibility: within ~110° forward field of view from the client's chair.
  const toDoorAngle =
    (Math.atan2(layout.door.y - c.y, layout.door.x - c.x) * 180) / Math.PI;
  const doorAngleOffset = normalizeAngleDiff(c.rotation - toDoorAngle);
  const doorVisibleFromClientSeat = doorAngleOffset <= 105;

  const midX = (t.x + c.x) / 2;
  const midY = (t.y + c.y) / 2;
  const plantNearSeating = Math.hypot(layout.plant.x - midX, layout.plant.y - midY) <= 210;

  return {
    seatingAngleDegrees,
    facingAlignmentDegrees,
    distanceMeters,
    hasDeskBarrier,
    doorVisibleFromClientSeat,
    plantNearSeating,
  };
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Deterministic feedback engine grading seating layout & attire against
 * Nethmi's or Liam's clinical safety & power-dynamics profile.
 */
export function evaluatePracticeSetup(
  client: ClientPersona,
  layout: PracticeRoomLayout,
  attirePreset: AttirePresetId
): PracticeSetupEvaluation {
  const metrics = computeRoomMetrics(layout);
  const items: PracticeFeedbackItem[] = [];

  let envScore = 70;
  let attireScore = 70;

  const isNethmi = client.slug === "nethmi";

  // 1. Chair angle & perceived confrontation / eye-contact pressure
  if (metrics.facingAlignmentDegrees >= 166 && metrics.seatingAngleDegrees <= 14) {
    const penalty = isNethmi ? -24 : -18;
    envScore += penalty;
    items.push({
      id: "angle-confrontational",
      category: "seating",
      status: "risk",
      title: "180° confrontational alignment",
      explanation: isNethmi
        ? "Sitting squarely opposite forces sustained eye contact, raising avoidant shutdown and reinforcing clinician-vs-client power dynamics."
        : "Direct head-on seating can feel interrogative to a guarded client, keeping defensive humor and alert tension high.",
      impactLabel: `${penalty} env`,
    });
  } else if (metrics.facingAlignmentDegrees >= 110 && metrics.facingAlignmentDegrees <= 160) {
    const bonus = isNethmi ? 20 : 18;
    envScore += bonus;
    items.push({
      id: "angle-open",
      category: "seating",
      status: "strength",
      title: "Open angled seating (~45° feel)",
      explanation: isNethmi
        ? "Slightly angled chairs reduce direct gaze pressure so Nethmi can look away naturally while thinking without feeling scrutinized."
        : "An angled stance communicates collaboration and respectful pacing rather than cross-examination.",
      impactLabel: `+${bonus} env`,
    });
  } else if (metrics.seatingAngleDegrees > 65) {
    envScore -= 10;
    items.push({
      id: "angle-disconnected",
      category: "seating",
      status: "watch",
      title: "Chairs turned too far apart",
      explanation:
        "Overly oblique angles can feel distracted or disengaged. Pivot both chairs inward slightly so warmth and attunement remain easy.",
      impactLabel: "-10 env",
    });
  } else {
    envScore += 6;
    items.push({
      id: "angle-moderate",
      category: "seating",
      status: "watch",
      title: "Slightly tight seating angle",
      explanation:
        "Close to neutral, though opening the angle slightly further (~45° offset) will soften eye-contact intensity.",
      impactLabel: "+6 env",
    });
  }

  // 2. Desk barrier check
  if (metrics.hasDeskBarrier) {
    const penalty = isNethmi ? -28 : -20;
    envScore += penalty;
    items.push({
      id: "desk-barrier",
      category: "barrier",
      status: "risk",
      title: "Desk barrier between chairs",
      explanation: isNethmi
        ? "A physical desk sitting between you reinforces institutional hierarchy and makes it harder for Nethmi to feel emotionally safe."
        : "Placing a desk between chairs feels corporate and guarded, distancing you from a working parent testing your authenticity.",
      impactLabel: `${penalty} env`,
    });
  } else {
    envScore += 14;
    items.push({
      id: "no-barrier",
      category: "barrier",
      status: "strength",
      title: "Unobstructed seating path",
      explanation:
        "Keeping the desk to the side removes institutional barriers and signals open, equal therapeutic presence.",
      impactLabel: "+14 env",
    });
  }

  // 3. Interpersonal seating distance
  if (metrics.distanceMeters < 1.05) {
    const penalty = isNethmi ? -18 : -22;
    envScore += penalty;
    items.push({
      id: "distance-close",
      category: "distance",
      status: "risk",
      title: `Too close (${metrics.distanceMeters.toFixed(1)} m)`,
      explanation: isNethmi
        ? "Crowding Nethmi's personal bubble spikes avoidance and leaves her feeling cornered."
        : "Tight seating infringes on personal boundaries and heightens Liam's hypervigilant discomfort.",
      impactLabel: `${penalty} env`,
    });
  } else if (metrics.distanceMeters > 2.65) {
    envScore -= 12;
    items.push({
      id: "distance-far",
      category: "distance",
      status: "watch",
      title: `Overly distant (${metrics.distanceMeters.toFixed(1)} m)`,
      explanation:
        "Excess distance dampens vocal warmth and makes quiet reflective pauses feel cold or formal.",
      impactLabel: "-12 env",
    });
  } else {
    envScore += 10;
    items.push({
      id: "distance-balanced",
      category: "distance",
      status: "strength",
      title: `Balanced buffer (${metrics.distanceMeters.toFixed(1)} m)`,
      explanation:
        "Maintains respectful personal boundaries while keeping soft conversational tone and presence easy to read.",
      impactLabel: "+10 env",
    });
  }

  // 4. Exit / door sightline (critical for Liam's hypervigilance)
  if (metrics.doorVisibleFromClientSeat) {
    const bonus = isNethmi ? 4 : 14;
    envScore += bonus;
    items.push({
      id: "door-visible",
      category: "sightline",
      status: "strength",
      title: "Clear exit sightline from client chair",
      explanation: isNethmi
        ? "Knowing where the exit is quietly supports autonomy without feeling trapped."
        : "Liam can track the door effortlessly from his seat, lowering baseline hypervigilance and letting his shoulders drop.",
      impactLabel: `+${bonus} env`,
    });
  } else {
    const penalty = isNethmi ? -4 : -18;
    envScore += penalty;
    items.push({
      id: "door-hidden",
      category: "sightline",
      status: isNethmi ? "watch" : "risk",
      title: "Exit out of client's line of sight",
      explanation: isNethmi
        ? "Subtle reduction in perceived freedom to step back if emotion rises."
        : "Sitting with his back to the door directly triggers hypervigilance for a guarded veteran; pivot or reposition his chair toward the exit.",
      impactLabel: `${penalty} env`,
    });
  }

  // 5. Atmosphere / plant grounding cue
  if (metrics.plantNearSeating) {
    envScore += 5;
    items.push({
      id: "plant-warmth",
      category: "atmosphere",
      status: "strength",
      title: "Grounding greenery nearby",
      explanation:
        "Soft organic elements temper clinical sterility and gently reinforce calm, unhurried safety.",
      impactLabel: "+5 env",
    });
  }

  // 6. Attire grading deterministically against client guard profile
  if (attirePreset === "smart_casual") {
    attireScore = isNethmi ? 96 : 92;
    items.push({
      id: "attire-smart-casual",
      category: "attire",
      status: "strength",
      title: "Smart Casual — balanced warmth & professionalism",
      explanation: isNethmi
        ? "Communicates safety and approachability without feeling authoritative or distant."
        : "Steady, grounded, and unpretentious—respects boundaries without projecting flashy status.",
      impactLabel: `${attireScore}/100 attire`,
    });
  } else if (attirePreset === "formal") {
    attireScore = isNethmi ? 54 : 82;
    items.push({
      id: "attire-formal",
      category: "attire",
      status: isNethmi ? "watch" : "strength",
      title: isNethmi
        ? "Formal — strong boundaries, lower warmth"
        : "Formal — credible structure for Liam",
      explanation: isNethmi
        ? "Crisp authority styling can heighten performance anxiety and fear of judgment for an avoidant university student."
        : "Signals clear professional competence and firm boundaries, though Smart Casual feels slightly warmer over time.",
      impactLabel: `${attireScore}/100 attire`,
    });
  } else if (attirePreset === "too_casual") {
    attireScore = isNethmi ? 64 : 46;
    items.push({
      id: "attire-too-casual",
      category: "attire",
      status: isNethmi ? "watch" : "risk",
      title: "Too Casual — softened authority, blurred boundary",
      explanation: isNethmi
        ? "Can feel slightly relatable, but risks uncertainty about whether the room holds strong clinical containment."
        : "For Liam, overly casual dress undermines professional credibility and makes clear boundaries feel flimsy.",
      impactLabel: `${attireScore}/100 attire`,
    });
  } else {
    // overly_flashy
    attireScore = isNethmi ? 42 : 28;
    items.push({
      id: "attire-flashy",
      category: "attire",
      status: "risk",
      title: "Overly Flashy — status distance & distraction",
      explanation: isNethmi
        ? "Flashy status cues widen the perceived gap between clinician and student, encouraging guarded self-editing."
        : "Directly triggers skepticism in Liam—ornate styling signals disconnection from practical, working-parent reality.",
      impactLabel: `${attireScore}/100 attire`,
    });
  }

  const environmentScore = clampScore(envScore);
  const clampedAttireScore = clampScore(attireScore);
  const overallScore = clampScore(environmentScore * 0.65 + clampedAttireScore * 0.35);

  const readinessLabel: PracticeSetupEvaluation["readinessLabel"] =
    overallScore >= 80
      ? "Strong Fit"
      : overallScore >= 58
      ? "Needs Adjustment"
      : "High Guard Risk";

  return {
    clientId: client.id,
    environmentScore,
    attireScore: clampedAttireScore,
    overallScore,
    readinessLabel,
    metrics,
    items,
    evaluatedAt: new Date().toISOString(),
  };
}
