"use client";

import { useEffect, useState } from "react";
import type { ClientPersona, EmotionalState } from "@/types/clinic";
import { Badge } from "@/components/ui/Badge";

interface AvatarExpression {
  label: string;
  cue: string;
  badgeVariant: "sage" | "slate" | "amber" | "terracotta" | "neutral";
  backdrop: string;
  halo: string;
  ring: string;
  headTransform: string;
  shoulderOffsetY: number;
  leftBrowPath: string;
  rightBrowPath: string;
  eyeGazeX: number;
  eyeGazeY: number;
  eyelidHeight: number;
  mouthPath: string;
  breathingClass: string;
  showTensionLines: boolean;
  showWarmGlow: boolean;
  showDistressTear: boolean;
}

const EXPRESSIONS: Record<EmotionalState, AvatarExpression> = {
  guarded: {
    label: "Guarded",
    cue: "Gaze slightly averted · shoulders held close · reserved posture",
    badgeVariant: "amber",
    backdrop: "#F5F1EB",
    halo: "#E8DDD0",
    ring: "#D6C4AE",
    headTransform: "translate(1px, 3px) rotate(-2deg)",
    shoulderOffsetY: 3,
    leftBrowPath: "M108 118 Q121 114 134 117",
    rightBrowPath: "M166 117 Q179 114 192 118",
    eyeGazeX: -3.5,
    eyeGazeY: 1,
    eyelidHeight: 4,
    mouthPath: "M136 174 Q150 172 164 174",
    breathingClass: "animate-breathe-guarded",
    showTensionLines: false,
    showWarmGlow: false,
    showDistressTear: false,
  },
  neutral: {
    label: "Neutral",
    cue: "Steady eye contact · even breathing · balanced posture",
    badgeVariant: "neutral",
    backdrop: "#F4F2EE",
    halo: "#E6E9E4",
    ring: "#CDD5CC",
    headTransform: "translate(0px, 0px) rotate(0deg)",
    shoulderOffsetY: 0,
    leftBrowPath: "M108 116 Q121 112 134 116",
    rightBrowPath: "M166 116 Q179 112 192 116",
    eyeGazeX: 0,
    eyeGazeY: 0,
    eyelidHeight: 2,
    mouthPath: "M136 173 Q150 175 164 173",
    breathingClass: "animate-breathe-calm",
    showTensionLines: false,
    showWarmGlow: false,
    showDistressTear: false,
  },
  tense: {
    label: "Tense",
    cue: "Raised shoulders · brows drawn inward · alert, pressed jaw",
    badgeVariant: "terracotta",
    backdrop: "#F7EFEA",
    halo: "#EED9CE",
    ring: "#DFBAAC",
    headTransform: "translate(0px, -2px) rotate(1deg)",
    shoulderOffsetY: -6,
    leftBrowPath: "M108 114 Q121 115 135 121",
    rightBrowPath: "M165 121 Q179 115 192 114",
    eyeGazeX: 1,
    eyeGazeY: -0.5,
    eyelidHeight: 3,
    mouthPath: "M134 175 Q150 171 166 175",
    breathingClass: "animate-breathe-tense",
    showTensionLines: true,
    showWarmGlow: false,
    showDistressTear: false,
  },
  open: {
    label: "Open",
    cue: "Relaxed shoulders · softened brow · engaged, steady presence",
    badgeVariant: "sage",
    backdrop: "#F0F5F1",
    halo: "#DCE8DF",
    ring: "#B9CEBF",
    headTransform: "translate(0px, 0px) rotate(0deg)",
    shoulderOffsetY: 5,
    leftBrowPath: "M108 113 Q121 108 134 113",
    rightBrowPath: "M166 113 Q179 108 192 113",
    eyeGazeX: 0,
    eyeGazeY: -0.5,
    eyelidHeight: 1,
    mouthPath: "M133 171 Q150 183 167 171",
    breathingClass: "animate-breathe-calm",
    showTensionLines: false,
    showWarmGlow: true,
    showDistressTear: false,
  },
  distressed: {
    label: "Distressed",
    cue: "Slumped shoulders · downcast gaze · strained, furrowed brow",
    badgeVariant: "terracotta",
    backdrop: "#F4EFF0",
    halo: "#E6D9DC",
    ring: "#CEB5BB",
    headTransform: "translate(0px, 6px) rotate(-1.5deg)",
    shoulderOffsetY: 10,
    leftBrowPath: "M108 121 Q121 116 135 110",
    rightBrowPath: "M165 110 Q179 116 192 121",
    eyeGazeX: 0,
    eyeGazeY: 3,
    eyelidHeight: 5,
    mouthPath: "M135 178 Q150 168 165 178",
    breathingClass: "animate-breathe-distressed",
    showTensionLines: true,
    showWarmGlow: false,
    showDistressTear: true,
  },
};

interface ClientAvatar2DProps {
  client: ClientPersona;
  emotionalState: EmotionalState;
  showHint: boolean;
  isThinking?: boolean;
  isSpeaking?: boolean;
  mouthOpen?: number;
}

export function ClientAvatar2D({
  client,
  emotionalState,
  showHint,
  isThinking = false,
  isSpeaking = false,
  mouthOpen = 0,
}: ClientAvatar2DProps) {
  const [isBlinking, setIsBlinking] = useState(false);

  // Subtle automatic natural blinking every 3–6 seconds
  useEffect(() => {
    let blinkTimeout: number | null = null;
    let nextTimer: number | null = null;

    const scheduleBlink = () => {
      const delay = 3000 + Math.random() * 3200;
      nextTimer = window.setTimeout(() => {
        setIsBlinking(true);
        blinkTimeout = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 135);
      }, delay);
    };

    scheduleBlink();

    return () => {
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      if (blinkTimeout !== null) window.clearTimeout(blinkTimeout);
    };
  }, []);

  const expr = EXPRESSIONS[emotionalState];
  const isNethmi = client.slug === "nethmi";

  // Thinking gaze gently lowers while waiting for response
  const effectiveHeadTransform = isThinking
    ? "translate(1.5px, 5px) rotate(-2.8deg)"
    : expr.headTransform;
  const effectiveGazeX = isThinking ? 1.8 : expr.eyeGazeX;
  const effectiveGazeY = isThinking ? 3.4 : expr.eyeGazeY;
  const effectiveEyelidHeight = isBlinking
    ? 16
    : isThinking
    ? Math.max(expr.eyelidHeight, 5)
    : expr.eyelidHeight;
  const safeMouthOpen = isSpeaking ? Math.max(0.08, Math.min(1, mouthOpen)) : 0;

  // Client-distinctive palette while staying cohesive with Luvia Clinic's warm neutrals.
  const skinTone = isNethmi ? "#D9AD8B" : "#E1BA9B";
  const skinShadow = isNethmi ? "#C69571" : "#CC9E7B";
  const hairColor = isNethmi ? "#2D2522" : "#4A3A2E";
  const garmentColor = isNethmi ? "#5A7D6C" : "#526675";
  const garmentInner = isNethmi ? "#F2F0EC" : "#E8ECEF";
  const lipColor = isNethmi ? "#9C6156" : "#9E6A5E";

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative w-full max-w-[300px] overflow-hidden rounded-3xl border shadow-soft transition-colors duration-500"
        style={{
          backgroundColor: expr.backdrop,
          borderColor: expr.ring,
        }}
      >
        <svg
          viewBox="0 0 300 280"
          className="h-auto w-full select-none"
          role="img"
          aria-label={
            showHint
              ? `${client.name}, appearing ${expr.label.toLowerCase()}`
              : `${client.name} sitting in the therapy room`
          }
        >
          {/* Soft ambient halo behind portrait */}
          <circle
            cx="150"
            cy="132"
            r="96"
            fill={expr.halo}
            className="transition-all duration-700"
          />
          {/* Subtle animated voice halo ring while speaking */}
          {isSpeaking && (
            <circle
              cx="150"
              cy="132"
              r="108"
              fill="none"
              stroke={isNethmi ? "#5A7D6C" : "#526675"}
              strokeWidth="2.5"
              className="animate-voice-ring"
              style={{ transformOrigin: "150px 132px" }}
            />
          )}

          {expr.showWarmGlow && (
            <circle
              cx="150"
              cy="132"
              r="112"
              fill="none"
              stroke="#A5BEA9"
              strokeWidth="1.5"
              strokeDasharray="4 6"
              opacity="0.7"
            />
          )}

          {/* Subtle clinic room plant/chair silhouette */}
          <rect
            x="38"
            y="214"
            width="224"
            height="70"
            rx="34"
            fill={expr.ring}
            opacity="0.28"
          />

          {/* Breathing torso / shoulders group */}
          <g
            className={expr.breathingClass}
            style={{
              transform: `translateY(${expr.shoulderOffsetY}px)`,
              transition: "transform 600ms ease-out",
            }}
          >
            {/* Shoulders & upper torso */}
            <path
              d={
                isNethmi
                  ? "M66 286 C68 232 96 206 150 206 C204 206 232 232 234 286 Z"
                  : "M52 286 C56 226 88 202 150 202 C212 202 244 226 248 286 Z"
              }
              fill={garmentColor}
            />

            {/* Collar / inner shirt */}
            {isNethmi ? (
              <path
                d="M126 206 L150 248 L174 206 Z"
                fill={garmentInner}
              />
            ) : (
              <>
                <path
                  d="M122 204 L150 238 L178 204 Z"
                  fill={garmentInner}
                />
                <path
                  d="M122 204 L138 228 L120 222 Z M178 204 L162 228 L180 222 Z"
                  fill="#41525E"
                />
              </>
            )}

            {/* Neck */}
            <rect
              x="133"
              y="180"
              width="34"
              height="38"
              rx="12"
              fill={skinShadow}
            />

            {/* Subtle clavicle shadow */}
            <path
              d="M124 222 Q150 230 176 222"
              stroke={skinShadow}
              strokeWidth="2"
              fill="none"
              opacity="0.25"
            />
          </g>

          {/* Head group with gentle idle sway + emotional tilt */}
          <g
            className={isThinking ? "" : "animate-head-sway"}
            style={{ transformOrigin: "150px 205px" }}
          >
            <g
              style={{
                transform: effectiveHeadTransform,
                transformOrigin: "150px 145px",
                transition: "transform 550ms ease-out",
              }}
            >
            {/* Back hair layer for Nethmi */}
            {isNethmi && (
              <path
                d="M84 128 C82 72 110 48 150 48 C190 48 218 72 216 128 C218 168 212 198 200 218 L100 218 C88 198 82 168 84 128 Z"
                fill={hairColor}
              />
            )}

            {/* Ears */}
            <ellipse cx="96" cy="142" rx="9" ry="14" fill={skinShadow} />
            <ellipse cx="204" cy="142" rx="9" ry="14" fill={skinShadow} />

            {/* Face contour */}
            <path
              d={
                isNethmi
                  ? "M100 124 C100 84 120 66 150 66 C180 66 200 84 200 124 C200 164 178 196 150 196 C122 196 100 164 100 124 Z"
                  : "M98 122 C98 82 119 64 150 64 C181 64 202 82 202 122 C202 162 184 195 150 195 C116 195 98 162 98 122 Z"
              }
              fill={skinTone}
            />

            {/* Soft cheek warmth */}
            <ellipse
              cx="118"
              cy="155"
              rx="11"
              ry="6"
              fill="#C98A7A"
              opacity={emotionalState === "open" ? "0.24" : "0.12"}
            />
            <ellipse
              cx="182"
              cy="155"
              rx="11"
              ry="6"
              fill="#C98A7A"
              opacity={emotionalState === "open" ? "0.24" : "0.12"}
            />

            {/* Hair front */}
            {isNethmi ? (
              <path
                d="M95 124 C95 76 118 56 150 56 C182 56 205 76 205 124 C194 98 176 86 154 88 C134 89 114 101 95 124 Z"
                fill={hairColor}
              />
            ) : (
              <>
                <path
                  d="M94 122 C92 78 114 56 150 56 C186 56 208 78 206 122 C196 98 182 88 150 88 C118 88 104 98 94 122 Z"
                  fill={hairColor}
                />
                {/* Subtle stubble shading for Liam */}
                <path
                  d="M111 168 C118 186 134 194 150 194 C166 194 182 186 189 168 C178 178 164 183 150 183 C136 183 122 178 111 168 Z"
                  fill="#4A3A2E"
                  opacity="0.14"
                />
              </>
            )}

            {/* Tension furrow lines */}
            {expr.showTensionLines && (
              <g stroke={skinShadow} strokeWidth="1.6" strokeLinecap="round" opacity="0.65">
                <line x1="145" y1="114" x2="146" y2="123" />
                <line x1="155" y1="114" x2="154" y2="123" />
              </g>
            )}

            {/* Eyebrows */}
            <path
              d={expr.leftBrowPath}
              stroke={hairColor}
              strokeWidth={isNethmi ? "3" : "4"}
              strokeLinecap="round"
              fill="none"
              style={{ transition: "d 400ms ease" }}
            />
            <path
              d={expr.rightBrowPath}
              stroke={hairColor}
              strokeWidth={isNethmi ? "3" : "4"}
              strokeLinecap="round"
              fill="none"
              style={{ transition: "d 400ms ease" }}
            />

            {/* Eyes */}
            <g>
              {/* Whites */}
              <ellipse cx="122" cy="136" rx="10.5" ry="7.5" fill="#FBF9F6" />
              <ellipse cx="178" cy="136" rx="10.5" ry="7.5" fill="#FBF9F6" />

              {/* Pupils with expressive gaze shift */}
              <g
                style={{
                  transform: `translate(${effectiveGazeX}px, ${effectiveGazeY}px)`,
                  transition: "transform 420ms ease",
                }}
              >
                <circle cx="122" cy="136" r="4.5" fill="#2A2421" />
                <circle cx="178" cy="136" r="4.5" fill="#2A2421" />
                <circle cx="123.5" cy="134.5" r="1.4" fill="#FFFFFF" opacity="0.85" />
                <circle cx="179.5" cy="134.5" r="1.4" fill="#FFFFFF" opacity="0.85" />
              </g>

              {/* Upper eyelids conveying composure, blinking, or heaviness */}
              <rect
                x="110"
                y="128"
                width="24"
                height={effectiveEyelidHeight}
                rx="2"
                fill={skinTone}
                style={{
                  transition: isBlinking ? "height 75ms ease-in" : "height 190ms ease-out",
                }}
              />
              <rect
                x="166"
                y="128"
                width="24"
                height={effectiveEyelidHeight}
                rx="2"
                fill={skinTone}
                style={{
                  transition: isBlinking ? "height 75ms ease-in" : "height 190ms ease-out",
                }}
              />

              {/* Lash / upper lid contour */}
              <path
                d="M111 135 Q122 128 133 135"
                stroke="#2A2421"
                strokeWidth="1.6"
                fill="none"
                strokeLinecap="round"
                opacity="0.7"
              />
              <path
                d="M167 135 Q178 128 189 135"
                stroke="#2A2421"
                strokeWidth="1.6"
                fill="none"
                strokeLinecap="round"
                opacity="0.7"
              />
            </g>

            {/* Distress subtle glistening highlight */}
            {expr.showDistressTear && (
              <ellipse
                cx="126"
                cy="143"
                rx="2.5"
                ry="1.2"
                fill="#FFFFFF"
                opacity="0.8"
              />
            )}

            {/* Nose */}
            <path
              d="M150 138 L148 156 Q150 160 155 156"
              stroke={skinShadow}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />

            {/* Mouth with live word-boundary lip-sync */}
            {safeMouthOpen > 0.05 ? (
              <g>
                <ellipse
                  cx="150"
                  cy="174.5"
                  rx={10 + safeMouthOpen * 4.5}
                  ry={2.2 + safeMouthOpen * 6.8}
                  fill="#4A2B26"
                  stroke={lipColor}
                  strokeWidth="2.1"
                  style={{ transition: "rx 80ms ease-out, ry 80ms ease-out" }}
                />
                {safeMouthOpen > 0.35 && (
                  <path
                    d={`M ${142 - safeMouthOpen * 2} ${173 - safeMouthOpen * 1.4} Q 150 ${171.5 - safeMouthOpen * 1.2} ${158 + safeMouthOpen * 2} ${173 - safeMouthOpen * 1.4}`}
                    stroke="#F4EFEA"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.8"
                  />
                )}
              </g>
            ) : (
              <path
                d={isThinking ? "M138 174 Q150 173 162 174" : expr.mouthPath}
                stroke={lipColor}
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
                style={{ transition: "d 360ms ease" }}
              />
            )}
            </g>
          </g>
        </svg>

        {/* Minimal speaking/thinking pill */}
        {isThinking && (
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-surface/90 px-3 py-1 text-[11px] font-medium text-ink-secondary shadow-sm backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sage-500" />
            Thinking...
          </div>
        )}
        {!isThinking && isSpeaking && (
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-sage-200 bg-surface/90 px-3 py-1.5 shadow-sm backdrop-blur-sm">
            <span className="h-2.5 w-0.5 animate-pulse rounded-full bg-sage-500" />
            <span className="h-3.5 w-0.5 animate-pulse rounded-full bg-sage-600 [animation-delay:120ms]" />
            <span className="h-2 w-0.5 animate-pulse rounded-full bg-sage-500 [animation-delay:240ms]" />
          </div>
        )}
      </div>

      {/* Optional emotional-state hint badge (hidden by default) */}
      {showHint && (
        <div className="mt-3 flex flex-col items-center gap-1 text-center">
          <Badge variant={expr.badgeVariant}>{expr.label}</Badge>
          <p className="max-w-[260px] text-[11px] text-ink-secondary">
            {expr.cue}
          </p>
        </div>
      )}
    </div>
  );
}
