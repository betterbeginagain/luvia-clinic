"use client";

import { useRef, useState } from "react";
import {
  ROOM_HEIGHT,
  ROOM_PADDING,
  ROOM_WIDTH,
  snapDoorToWall,
} from "@/lib/practice-engine";
import type {
  PracticeRoomLayout,
  PracticeRoomMetrics,
  RoomItemId,
} from "@/types/clinic";

interface RoomCanvas2DProps {
  layout: PracticeRoomLayout;
  metrics: PracticeRoomMetrics;
  clientName: string;
  selectedItem: RoomItemId;
  onSelectItem: (item: RoomItemId) => void;
  onLayoutChange: (next: PracticeRoomLayout) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function renderChairGraphic(
  x: number,
  y: number,
  rotation: number,
  fill: string,
  stroke: string,
  label: string,
  isSelected: boolean
) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-grab active:cursor-grabbing"
    >
      {/* Selection halo */}
      {isSelected && (
        <circle
          cx="0"
          cy="0"
          r="34"
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
          strokeDasharray="4 4"
          opacity="0.7"
        />
      )}

      {/* Chair body rotated to face direction (+X is forward) */}
      <g transform={`rotate(${rotation})`}>
        {/* Subtle forward gaze/facing cone */}
        <path
          d="M 18 0 L 70 -26 A 75 75 0 0 1 70 26 Z"
          fill={fill}
          opacity="0.1"
        />
        {/* Backrest on left side (-X) */}
        <rect
          x="-22"
          y="-20"
          width="10"
          height="40"
          rx="5"
          fill={stroke}
        />
        {/* Armrests */}
        <rect
          x="-14"
          y="-23"
          width="30"
          height="7"
          rx="3.5"
          fill={stroke}
          opacity="0.88"
        />
        <rect
          x="-14"
          y="16"
          width="30"
          height="7"
          rx="3.5"
          fill={stroke}
          opacity="0.88"
        />
        {/* Seat cushion */}
        <rect
          x="-12"
          y="-16"
          width="30"
          height="32"
          rx="8"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
        />
        {/* Facing arrow indicator */}
        <path
          d="M 22 -5 L 30 0 L 22 5"
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Upright readable label */}
      <rect
        x="-34"
        y="30"
        width="68"
        height="17"
        rx="8.5"
        fill="#FFFFFF"
        stroke="#E4DDD2"
        strokeWidth="1"
      />
      <text
        x="0"
        y="41.5"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="600"
        fill="#1F2D2B"
      >
        {label}
      </text>
    </g>
  );
}

export function RoomCanvas2D({
  layout,
  metrics,
  clientName,
  selectedItem,
  onSelectItem,
  onLayoutChange,
}: RoomCanvas2DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<{
    item: RoomItemId;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * ROOM_WIDTH,
      y: ((clientY - rect.top) / rect.height) * ROOM_HEIGHT,
    };
  };

  const handlePointerDown = (
    item: RoomItemId,
    e: React.PointerEvent<SVGGElement>
  ) => {
    e.stopPropagation();
    const pos = toSvgCoords(e.clientX, e.clientY);
    const current = layout[item];
    setDragging({
      item,
      offsetX: pos.x - current.x,
      offsetY: pos.y - current.y,
    });
    onSelectItem(item);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const pos = toSvgCoords(e.clientX, e.clientY);
    const rawX = pos.x - dragging.offsetX;
    const rawY = pos.y - dragging.offsetY;

    if (dragging.item === "door") {
      const snapped = snapDoorToWall(rawX, rawY);
      onLayoutChange({
        ...layout,
        door: snapped,
      });
      return;
    }

    if (dragging.item === "desk") {
      const halfW = layout.desk.width / 2;
      const halfH = layout.desk.height / 2;
      onLayoutChange({
        ...layout,
        desk: {
          ...layout.desk,
          x: clamp(rawX, 24 + halfW, ROOM_WIDTH - 24 - halfW),
          y: clamp(rawY, 24 + halfH, ROOM_HEIGHT - 24 - halfH),
        },
      });
      return;
    }

    if (dragging.item === "plant") {
      onLayoutChange({
        ...layout,
        plant: {
          x: clamp(rawX, ROOM_PADDING, ROOM_WIDTH - ROOM_PADDING),
          y: clamp(rawY, ROOM_PADDING, ROOM_HEIGHT - ROOM_PADDING),
        },
      });
      return;
    }

    const chairKey = dragging.item;
    onLayoutChange({
      ...layout,
      [chairKey]: {
        ...layout[chairKey],
        x: clamp(rawX, ROOM_PADDING + 10, ROOM_WIDTH - ROOM_PADDING - 10),
        y: clamp(rawY, ROOM_PADDING + 10, ROOM_HEIGHT - ROOM_PADDING - 10),
      },
    });
  };

  const handlePointerUp = () => {
    if (dragging) {
      setDragging(null);
    }
  };

  const midX = (layout.therapistChair.x + layout.clientChair.x) / 2;
  const midY = (layout.therapistChair.y + layout.clientChair.y) / 2;

  const doorRotation =
    layout.door.wall === "top"
      ? 180
      : layout.door.wall === "left"
      ? 90
      : layout.door.wall === "right"
      ? -90
      : 0;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface p-3 shadow-soft sm:p-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          2D Practice Room Floorplan · Drag items to rearrange
        </p>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                metrics.hasDeskBarrier ? "bg-terracotta-500" : "bg-sage-500"
              }`}
            />
            {metrics.hasDeskBarrier ? "Barrier detected" : "Open path"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                metrics.doorVisibleFromClientSeat
                  ? "bg-sage-500"
                  : "bg-amberc-500"
              }`}
            />
            {metrics.doorVisibleFromClientSeat
              ? "Exit in sightline"
              : "Exit behind client"}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-[#F7F3EC]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${ROOM_WIDTH} ${ROOM_HEIGHT}`}
          className="h-auto w-full touch-none select-none"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="img"
          aria-label="Interactive 2D therapy room floorplan"
        >
          <defs>
            <pattern
              id="luvia-grid"
              width="32"
              height="32"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="#E4DDD2"
                strokeWidth="0.7"
                opacity="0.75"
              />
            </pattern>
          </defs>

          {/* Floor */}
          <rect
            x="16"
            y="16"
            width={ROOM_WIDTH - 32}
            height={ROOM_HEIGHT - 32}
            rx="8"
            fill="url(#luvia-grid)"
          />

          {/* Soft woven area rug beneath central space */}
          <ellipse
            cx={midX}
            cy={midY}
            rx="124"
            ry="76"
            fill="#EAE3D6"
            opacity="0.48"
          />

          {/* Room Perimeter Walls */}
          <rect
            x="16"
            y="16"
            width={ROOM_WIDTH - 32}
            height={ROOM_HEIGHT - 32}
            rx="8"
            fill="none"
            stroke="#8B8175"
            strokeWidth="8"
          />

          {/* Window accent on top wall */}
          <line
            x1="230"
            y1="16"
            x2="410"
            y2="16"
            stroke="#DCE8DF"
            strokeWidth="6"
          />

          {/* Sightline from client chair toward door */}
          <line
            x1={layout.clientChair.x}
            y1={layout.clientChair.y}
            x2={layout.door.x}
            y2={layout.door.y}
            stroke={metrics.doorVisibleFromClientSeat ? "#5A7D6C" : "#B87D4B"}
            strokeWidth="1.4"
            strokeDasharray="3 5"
            opacity="0.55"
          />

          {/* Interpersonal sightline / barrier check line between chairs */}
          <line
            x1={layout.therapistChair.x}
            y1={layout.therapistChair.y}
            x2={layout.clientChair.x}
            y2={layout.clientChair.y}
            stroke={metrics.hasDeskBarrier ? "#A85E4E" : "#5A7D6C"}
            strokeWidth="2"
            strokeDasharray={metrics.hasDeskBarrier ? "6 4" : "5 5"}
            opacity="0.85"
          />

          {/* Midpoint distance pill */}
          <g transform={`translate(${midX}, ${midY - 22})`}>
            <rect
              x="-28"
              y="-10"
              width="56"
              height="18"
              rx="9"
              fill={metrics.hasDeskBarrier ? "#FBF3F1" : "#F2F6F3"}
              stroke={metrics.hasDeskBarrier ? "#E8C3B9" : "#C9D9CD"}
              strokeWidth="1"
            />
            <text
              x="0"
              y="2.5"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="600"
              fill={metrics.hasDeskBarrier ? "#8A4A3D" : "#395145"}
            >
              {metrics.distanceMeters.toFixed(1)} m
            </text>
          </g>

          {/* Desk / Table */}
          <g
            transform={`translate(${layout.desk.x}, ${layout.desk.y})`}
            onPointerDown={(e) => handlePointerDown("desk", e)}
            className="cursor-grab active:cursor-grabbing"
          >
            {selectedItem === "desk" && (
              <rect
                x={-layout.desk.width / 2 - 5}
                y={-layout.desk.height / 2 - 5}
                width={layout.desk.width + 10}
                height={layout.desk.height + 10}
                rx="10"
                fill="none"
                stroke="#9A7E5E"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
            <rect
              x={-layout.desk.width / 2}
              y={-layout.desk.height / 2}
              width={layout.desk.width}
              height={layout.desk.height}
              rx="8"
              fill={metrics.hasDeskBarrier ? "#DFC4B8" : "#D9C7AE"}
              stroke={metrics.hasDeskBarrier ? "#A85E4E" : "#9A8263"}
              strokeWidth="2"
            />
            {/* Minimal notepad detail on desk */}
            <rect
              x="-14"
              y="-10"
              width="28"
              height="20"
              rx="2"
              fill="#FAF8F5"
              opacity="0.7"
            />
            <text
              x="0"
              y="3"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="600"
              fill={metrics.hasDeskBarrier ? "#8A4A3D" : "#5D4B36"}
            >
              Desk
            </text>
          </g>

          {/* Door snapped to wall */}
          <g
            transform={`translate(${layout.door.x}, ${layout.door.y}) rotate(${doorRotation})`}
            onPointerDown={(e) => handlePointerDown("door", e)}
            className="cursor-grab active:cursor-grabbing"
          >
            {selectedItem === "door" && (
              <circle
                cx="0"
                cy="-8"
                r="34"
                fill="none"
                stroke="#6F7F7B"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
            {/* Door opening gap on wall */}
            <rect x="-26" y="-5" width="52" height="10" fill="#FAF8F5" />
            {/* Door leaf */}
            <line
              x1="-26"
              y1="0"
              x2="-26"
              y2="-36"
              stroke="#6E5B49"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Swing arc */}
            <path
              d="M -26 -36 A 36 36 0 0 1 10 0"
              fill="none"
              stroke="#8B8175"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <text
              x="8"
              y="-10"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="600"
              fill="#4D5D5A"
            >
              Door
            </text>
          </g>

          {/* Plant */}
          <g
            transform={`translate(${layout.plant.x}, ${layout.plant.y})`}
            onPointerDown={(e) => handlePointerDown("plant", e)}
            className="cursor-grab active:cursor-grabbing"
          >
            {selectedItem === "plant" && (
              <circle
                cx="0"
                cy="0"
                r="26"
                fill="none"
                stroke="#5A7D6C"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
            <circle cx="0" cy="0" r="18" fill="#E4ECE6" stroke="#85A48C" strokeWidth="1.2" />
            <ellipse cx="-6" cy="-5" rx="7" ry="4" fill="#5A7D6C" transform="rotate(-35 -6 -5)" />
            <ellipse cx="6" cy="-5" rx="7" ry="4" fill="#6F9479" transform="rotate(35 6 -5)" />
            <ellipse cx="-5" cy="6" rx="7" ry="4" fill="#476556" transform="rotate(30 -5 6)" />
            <ellipse cx="6" cy="5" rx="6" ry="3.8" fill="#5A7D6C" transform="rotate(-28 6 5)" />
            <circle cx="0" cy="0" r="4.5" fill="#B89B7C" />
            <text
              x="0"
              y="30"
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#395145"
            >
              Plant
            </text>
          </g>

          {/* Therapist Chair */}
          <g onPointerDown={(e) => handlePointerDown("therapistChair", e)}>
            {renderChairGraphic(
              layout.therapistChair.x,
              layout.therapistChair.y,
              layout.therapistChair.rotation,
              "#5A7D6C",
              "#395145",
              "Therapist",
              selectedItem === "therapistChair"
            )}
          </g>

          {/* Client Chair */}
          <g onPointerDown={(e) => handlePointerDown("clientChair", e)}>
            {renderChairGraphic(
              layout.clientChair.x,
              layout.clientChair.y,
              layout.clientChair.rotation,
              "#526675",
              "#384854",
              clientName,
              selectedItem === "clientChair"
            )}
          </g>
        </svg>
      </div>
    </div>
  );
}
