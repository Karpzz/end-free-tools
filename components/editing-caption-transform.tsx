"use client";

import { useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { round2 } from "@/lib/edit-overlay";

export type CaptionTransform = {
  x: number;
  y: number;
  scale: number;
  rotate: number;
};

type Mode = "move" | "scale" | "rotate";

/**
 * On-video transform for captions or hooks: hover → highlight, click → select,
 * drag to move, corners resize, top knob rotates. Same fields as SVG export.
 */
export function CaptionTransformOverlay({
  transform,
  selected,
  onSelect,
  onDeselect,
  onChange,
  label = "caption",
  /** Slightly taller hit box for multi-line hooks. */
  tall,
}: {
  transform: CaptionTransform;
  selected: boolean;
  onSelect: () => void;
  onDeselect?: () => void;
  onChange: (patch: Partial<CaptionTransform>, key?: string) => void;
  label?: string;
  tall?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [hovered, setHovered] = useState(false);
  const drag = useRef<{
    mode: Mode;
    startX: number;
    startY: number;
    origin: CaptionTransform;
  } | null>(null);

  const boxW = Math.min(82, Math.max(40, 44 * transform.scale));
  const boxH = Math.min(
    tall ? 36 : 30,
    Math.max(tall ? 16 : 14, (tall ? 14 : 11) * transform.scale),
  );

  const begin = (e: React.PointerEvent, m: Mode) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setMode(m);
    drag.current = {
      mode: m,
      startX: e.clientX,
      startY: e.clientY,
      origin: { ...transform },
    };
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const root = rootRef.current;
    if (!d || !root || e.buttons !== 1) return;
    const r = root.getBoundingClientRect();
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (d.mode === "move") {
      let x = round2(Math.max(0.08, Math.min(0.92, d.origin.x + dx / r.width)));
      let y = round2(Math.max(0.06, Math.min(0.92, d.origin.y + dy / r.height)));
      // Magnetic snap to perfect center.
      if (Math.abs(x - 0.5) < 0.028) x = 0.5;
      if (Math.abs(y - 0.5) < 0.028) y = 0.5;
      onChange({ x, y }, `${label}-move`);
      return;
    }

    if (d.mode === "scale") {
      const delta = (dx + -dy) / Math.min(r.width, r.height);
      const scale = round2(Math.max(0.45, Math.min(2.4, d.origin.scale + delta * 1.6)));
      onChange({ scale }, `${label}-scale`);
      return;
    }

    const cx = r.left + d.origin.x * r.width;
    const cy = r.top + d.origin.y * r.height;
    const a0 = Math.atan2(d.startY - cy, d.startX - cx);
    const a1 = Math.atan2(e.clientY - cy, e.clientX - cx);
    let deg = d.origin.rotate + ((a1 - a0) * 180) / Math.PI;
    while (deg > 40) deg -= 360;
    while (deg < -40) deg += 360;
    onChange({ rotate: round2(Math.max(-40, Math.min(40, deg))) }, `${label}-rot`);
  };

  const end = () => {
    drag.current = null;
    setMode(null);
  };

  const showHandles = selected;
  const showHighlight = selected || hovered || Boolean(mode);

  return (
    <div
      ref={rootRef}
      className={cn(
        "absolute inset-0 z-40 touch-none",
        selected ? "pointer-events-auto" : "pointer-events-none",
      )}
      onPointerDown={(e) => {
        // Click empty frame → clear selection
        if (selected && e.target === e.currentTarget) {
          e.stopPropagation();
          onDeselect?.();
        }
      }}
      onPointerMove={onMove}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {selected ? (
        <div className="pointer-events-none absolute inset-[8%] rounded-lg border border-dashed border-white/35" />
      ) : null}

      {mode || selected ? (
        <>
          <span
            className={cn(
              "pointer-events-none absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2",
              Math.abs(transform.x - 0.5) < 0.001 ? "bg-sky-400" : "bg-sky-400/35",
            )}
          />
          <span
            className={cn(
              "pointer-events-none absolute right-0 left-0 top-1/2 h-px -translate-y-1/2",
              Math.abs(transform.y - 0.5) < 0.001 ? "bg-sky-400" : "bg-sky-400/35",
            )}
          />
        </>
      ) : null}

      <div
        role="button"
        tabIndex={0}
        aria-label={`Select ${label}`}
        title={`Click to select · drag to move · double-click to center · corners resize · top rotates`}
        onDoubleClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onSelect();
          onChange({ x: 0.5, y: 0.5 }, `${label}-center`);
        }}
        onPointerDown={(e) => begin(e, "move")}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => {
          if (!drag.current) setHovered(false);
        }}
        className={cn(
          "pointer-events-auto absolute cursor-grab active:cursor-grabbing",
          selected ? "z-10" : "z-[1]",
        )}
        style={{
          left: `${transform.x * 100}%`,
          top: `${transform.y * 100}%`,
          width: `${boxW}%`,
          height: `${boxH}%`,
          transform: `translate(-50%, -50%) rotate(${transform.rotate}deg)`,
        }}
      >
        <div
          className={cn(
            "absolute inset-0 rounded-md border-2 transition-[border-color,background-color,box-shadow]",
            selected
              ? "border-sky-400 bg-sky-400/15 shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
              : showHighlight
                ? "border-white/70 bg-white/10"
                : "border-white/25 bg-transparent",
          )}
        />

        {!selected && hovered ? (
          <span className="pointer-events-none absolute inset-x-0 -bottom-5 text-center text-[9px] font-medium tracking-wide text-white drop-shadow">
            Click to edit
          </span>
        ) : null}

        {showHandles ? (
          <>
            <span className="pointer-events-none absolute left-1/2 top-0 h-5 w-px -translate-x-1/2 -translate-y-full bg-sky-400" />
            <button
              type="button"
              aria-label={`Rotate ${label}`}
              title="Rotate"
              onPointerDown={(e) => begin(e, "rotate")}
              className="absolute left-1/2 top-0 size-3.5 -translate-x-1/2 -translate-y-[160%] cursor-grab rounded-full border-2 border-white bg-violet-500 shadow active:cursor-grabbing"
            />
            {(
              [
                ["-top-1 -left-1", "nwse-resize"],
                ["-top-1 -right-1", "nesw-resize"],
                ["-bottom-1 -left-1", "nesw-resize"],
                ["-bottom-1 -right-1", "nwse-resize"],
              ] as const
            ).map(([pos, cursor], i) => (
              <button
                key={i}
                type="button"
                aria-label={`Resize ${label}`}
                title="Resize"
                onPointerDown={(e) => begin(e, "scale")}
                className={cn(
                  "absolute size-3 rounded-sm border-2 border-white bg-sky-500 shadow",
                  pos,
                )}
                style={{ cursor }}
              />
            ))}
            <span className="pointer-events-none absolute inset-x-0 -bottom-5 text-center text-[9px] font-medium tracking-wide text-white drop-shadow">
              {Math.abs(transform.x - 0.5) < 0.001 && Math.abs(transform.y - 0.5) < 0.001
                ? "Centered"
                : `${Math.round(transform.scale * 100)}% · ${Math.round(transform.rotate)}°`}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
