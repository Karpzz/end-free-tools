"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import {
  keptRanges,
  normalizeRanges,
  round2,
  type EditDoc,
} from "@/lib/edit-overlay";
import {
  moveOverlaysWithLine,
  snapTargets,
  snapTime,
  type TimelineSelection,
} from "@/lib/editing-snap";

type DragMode = "move" | "trim-start" | "trim-end";

type DragState = {
  sel: TimelineSelection;
  mode: DragMode;
  originX: number;
  originStart: number;
  originEnd: number;
  lineFrom?: { start: number; end: number };
  /** Fixed side of the cut this edge drag is resizing. */
  bound?: { edge: "start" | "end"; fixed: number };
};

const LABEL_W = 88;

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const f = Math.floor((t % 1) * 10);
  return `${m}:${String(s).padStart(2, "0")}.${f}`;
}

function TrackLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-card px-2 text-[10px] font-medium tracking-wide text-muted-foreground uppercase"
      style={{ width: LABEL_W }}
    >
      {children}
    </div>
  );
}

export function NleTimeline({
  doc,
  t,
  onSeek,
  selection,
  onSelect,
  magnet,
  zoom,
  onChange,
  followPlayhead = true,
  className,
}: {
  doc: EditDoc;
  t: number;
  /** Seek to exact source time (timeline scrub — do not skip cuts). */
  onSeek: (t: number, play?: boolean, exact?: boolean) => void;
  selection: TimelineSelection | null;
  onSelect: (s: TimelineSelection | null) => void;
  magnet: boolean;
  /** 40–200 px per second */
  zoom: number;
  onChange: (fn: (d: EditDoc) => EditDoc, key?: string) => void;
  followPlayhead?: boolean;
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dur = Math.max(0.5, doc.durationSec);
  const widthPx = Math.max(640, dur * zoom);
  const kept = useMemo(() => keptRanges(doc.cuts, dur), [doc.cuts, dur]);

  dragRef.current = drag;

  /** Map viewport X → source time using the scrollport (label gutter excluded). */
  const xToTime = useCallback(
    (clientX: number) => {
      const sc = scrollRef.current;
      if (!sc) return 0;
      const r = sc.getBoundingClientRect();
      const x = clientX - r.left + sc.scrollLeft - LABEL_W;
      return round2(Math.max(0, Math.min(dur, (x / widthPx) * dur)));
    },
    [dur, widthPx],
  );

  const seekAt = useCallback(
    (clientX: number) => {
      onSeek(xToTime(clientX), false, true);
    },
    [onSeek, xToTime],
  );

  // Keep playhead in view while playing (not while scrubbing / dragging clips).
  const playheadLeft = (t / dur) * widthPx;
  useEffect(() => {
    if (!followPlayhead || scrubbingRef.current || dragRef.current) return;
    const sc = scrollRef.current;
    if (!sc) return;
    const view = sc.clientWidth - LABEL_W;
    const sl = sc.scrollLeft;
    const pad = 56;
    if (playheadLeft < sl + pad) sc.scrollLeft = Math.max(0, playheadLeft - pad);
    else if (playheadLeft > sl + view - pad) sc.scrollLeft = playheadLeft - view + pad;
  }, [followPlayhead, playheadLeft]);

  // Trackpad: two-finger swipe pans the timeline left/right (map vertical wheel → horizontal).
  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return; // leave pinch-zoom to the browser / zoom slider
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      const dx = absX > absY ? e.deltaX : e.deltaY;
      if (dx === 0) return;
      e.preventDefault();
      sc.scrollLeft += dx;
    };
    sc.addEventListener("wheel", onWheel, { passive: false });
    return () => sc.removeEventListener("wheel", onWheel);
  }, []);

  const beginDrag = (
    e: React.PointerEvent,
    sel: TimelineSelection,
    mode: DragMode,
    start: number,
    end: number,
    lineFrom?: { start: number; end: number },
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    onSelect(sel);
    let bound: DragState["bound"];
    if (sel.kind === "main" && lineFrom && mode !== "move") {
      if (mode === "trim-start") {
        const c = doc.cuts.find((x) => Math.abs(x.end - lineFrom.start) < 0.06);
        bound = { edge: "start", fixed: c ? c.start : 0 };
      } else {
        const c = doc.cuts.find((x) => Math.abs(x.start - lineFrom.end) < 0.06);
        bound = { edge: "end", fixed: c ? c.end : dur };
      }
    }
    setDrag({
      sel,
      mode,
      originX: e.clientX,
      originStart: start,
      originEnd: end,
      lineFrom,
      bound,
    });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (scrubbingRef.current) {
      seekAt(e.clientX);
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.originX;
    const dt = (dx / widthPx) * dur;
    const targets = snapTargets(doc, {
      kind: drag.sel.kind === "insert" ? "insert" : (drag.sel.kind as "callout"),
      id: drag.sel.kind === "insert" ? drag.sel.id : undefined,
      index:
        drag.sel.kind === "callout" ||
        drag.sel.kind === "popup" ||
        drag.sel.kind === "cut" ||
        drag.sel.kind === "zoom"
          ? drag.sel.index
          : undefined,
    });

    let start = drag.originStart;
    let end = drag.originEnd;
    const minLen = drag.sel.kind === "cut" ? 0.04 : 0.12;
    if (drag.mode === "move") {
      const len = drag.originEnd - drag.originStart;
      start = snapTime(drag.originStart + dt, targets, magnet);
      end = round2(start + len);
      if (end > dur) {
        end = dur;
        start = round2(end - len);
      }
      if (start < 0) {
        start = 0;
        end = round2(len);
      }
    } else if (drag.mode === "trim-start") {
      start = snapTime(drag.originStart + dt, targets, magnet);
      start = Math.min(start, end - minLen);
    } else {
      end = snapTime(drag.originEnd + dt, targets, magnet);
      end = Math.max(end, start + minLen);
    }

    const sel = drag.sel;
    const lineFrom = drag.lineFrom;
    const mode = drag.mode;
    const key = `tl-${sel.kind}-${"index" in sel ? sel.index : "id" in sel ? sel.id : "x"}-${mode}`;

    onChange((d) => {
      if (sel.kind === "callout") {
        const idx = sel.index;
        const callouts = d.callouts.map((c, i) => (i === idx ? { ...c, start, end } : c));
        return { ...d, callouts };
      }
      if (sel.kind === "popup") {
        const idx = sel.index;
        const popups = d.popups.map((p, i) => (i === idx ? { ...p, start, end } : p));
        return { ...d, popups };
      }
      if (sel.kind === "insert") {
        const id = sel.id;
        const inserts = d.inserts.map((ins) => (ins.id === id ? { ...ins, start, end } : ins));
        return { ...d, inserts };
      }
      if (sel.kind === "cut") {
        const idx = sel.index;
        const cuts = d.cuts.map((c, i) => (i === idx ? { start, end } : c));
        return { ...d, cuts };
      }
      if (sel.kind === "zoom") {
        const idx = sel.index;
        const zooms = (d.zooms ?? []).map((z, i) => (i === idx ? { ...z, start, end } : z));
        return { ...d, zooms };
      }
      if (sel.kind === "main" && lineFrom) {
        if (mode === "move") {
          if (Math.abs(start - lineFrom.start) < 0.02) return d;
          return moveOverlaysWithLine(d, lineFrom.start, lineFrom.end, start);
        }
        const edge = mode === "trim-start" ? "start" : "end";
        const time = edge === "start" ? start : end;
        const fixed = drag.bound?.fixed;
        if (fixed == null) return d;
        const cuts = d.cuts.map((c) => ({ ...c }));
        const i =
          edge === "start"
            ? cuts.findIndex((c) => Math.abs(c.start - fixed) < 0.05)
            : cuts.findIndex((c) => Math.abs(c.end - fixed) < 0.05);
        if (i < 0) {
          if (edge === "start" && time > 0.03) {
            cuts.push({ start: 0, end: Math.max(0.04, Math.min(lineFrom.end - 0.05, time)) });
          } else if (edge === "end" && time < d.durationSec - 0.03) {
            cuts.push({
              start: Math.min(d.durationSec - 0.04, Math.max(lineFrom.start + 0.05, time)),
              end: d.durationSec,
            });
          } else return d;
        } else if (edge === "start") {
          const c = cuts[i]!;
          cuts[i] = {
            start: c.start,
            end: Math.max(c.start + 0.03, Math.min(lineFrom.end - 0.05, time)),
          };
        } else {
          const c = cuts[i]!;
          cuts[i] = {
            start: Math.min(c.end - 0.03, Math.max(lineFrom.start + 0.05, time)),
            end: c.end,
          };
        }
        return { ...d, cuts: normalizeRanges(cuts, d.durationSec) };
      }
      return d;
    }, key);

    onSeek(drag.mode === "trim-end" ? end : start, false, true);
  };

  const endDrag = () => {
    scrubbingRef.current = false;
    setDrag(null);
  };

  const beginScrub = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    scrubbingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    onSelect({ kind: "main" });
    seekAt(e.clientX);
  };

  const Clip = ({
    left,
    right,
    color,
    label,
    selected,
    sel,
    start,
    end,
    lineFrom,
    allowMove = true,
  }: {
    left: number;
    right: number;
    color: string;
    label: string;
    selected: boolean;
    sel: TimelineSelection;
    start: number;
    end: number;
    lineFrom?: { start: number; end: number };
    allowMove?: boolean;
  }) => (
    <div
      role="button"
      tabIndex={0}
      title={allowMove ? label : `${label} · drag the edges to trim with the picture`}
      onPointerDown={(e) => {
        if (!allowMove) {
          e.stopPropagation();
          onSelect(sel);
          return;
        }
        beginDrag(e, sel, "move", start, end, lineFrom);
      }}
      className={cn(
        "absolute top-1 bottom-1 overflow-hidden rounded-md border text-[10px] font-medium text-white shadow-sm cursor-grab",
        selected ? "ring-2 ring-foreground ring-offset-1 ring-offset-background" : "border-black/20",
      )}
      style={{
        left,
        width: Math.max(8, right - left),
        background: color,
      }}
    >
      <span
        className="absolute inset-y-0 left-0 z-10 w-2.5 cursor-ew-resize bg-white/40 hover:bg-white"
        title="Drag to trim in"
        onPointerDown={(e) => beginDrag(e, sel, "trim-start", start, end, lineFrom)}
      />
      <span className="pointer-events-none block truncate px-3 py-0.5">{label}</span>
      <span
        className="absolute inset-y-0 right-0 z-10 w-2.5 cursor-ew-resize bg-white/40 hover:bg-white"
        title="Drag to trim out"
        onPointerDown={(e) => beginDrag(e, sel, "trim-end", start, end, lineFrom)}
      />
    </div>
  );

  const px = (sec: number) => (sec / dur) * widthPx;

  const rulerMarks = useMemo(() => {
    const step = zoom >= 120 ? 0.5 : zoom >= 70 ? 1 : zoom >= 40 ? 2 : 5;
    const marks: number[] = [];
    for (let s = 0; s <= dur + 0.001; s += step) marks.push(round2(s));
    return marks;
  }, [dur, zoom]);

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card", className)}>
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        <span>
          Timeline · {fmt(t)} / {fmt(dur)}
        </span>
        <span>
          Drag edges to trim · drag to move · ⌘B clip · ←→ nudge · {magnet ? "Magnet on" : "Magnet off"}
        </span>
      </div>
      <div
        ref={scrollRef}
        className="max-h-[min(40dvh,480px)] overflow-x-auto overflow-y-auto overscroll-x-contain touch-pan-x sm:max-h-[min(52dvh,480px)]"
        style={{ WebkitOverflowScrolling: "touch" }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div style={{ width: widthPx + LABEL_W }} className="relative min-w-full">
          {/* Ruler — click / drag to scrub exactly */}
          <div className="sticky top-0 z-30 flex h-7 border-b border-border bg-card">
            <TrackLabel>Time</TrackLabel>
            <div
              className="relative h-full flex-1 cursor-ew-resize"
              style={{ width: widthPx }}
              onPointerDown={beginScrub}
            >
              {rulerMarks.map((s) => (
                <span
                  key={s}
                  className="pointer-events-none absolute top-0 h-full border-l border-border/70 pl-1 text-[9px] text-muted-foreground"
                  style={{ left: px(s) }}
                >
                  {fmt(s)}
                </span>
              ))}
            </div>
          </div>

          <div className="relative">
            {/* Captions / words */}
            <div className="flex h-10 border-b border-border/70">
              <TrackLabel>Captions</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer bg-muted/20"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.words.map((w, i) => (
                  <span
                    key={i}
                    className={cn(
                      "pointer-events-none absolute top-1.5 h-7 rounded-sm",
                      doc.emphasis.includes(i) ? "bg-yellow-400/80" : "bg-foreground/25",
                    )}
                    style={{ left: px(w.start), width: Math.max(2, px(w.end) - px(w.start)) }}
                  />
                ))}
              </div>
            </div>

            {/* Callouts */}
            <div className="flex h-11 border-b border-border/70">
              <TrackLabel>Text</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.callouts.map((c, i) => (
                  <Clip
                    key={i}
                    left={px(c.start)}
                    right={px(c.end)}
                    color={c.depth === "behind" ? "#7c3aed" : "#ec4899"}
                    label={c.text.replace(/\n+/g, " · ") || "Callout"}
                    selected={selection?.kind === "callout" && selection.index === i}
                    sel={{ kind: "callout", index: i }}
                    start={c.start}
                    end={c.end}
                  />
                ))}
              </div>
            </div>

            {/* Graphics */}
            <div className="flex h-11 border-b border-border/70">
              <TrackLabel>Graphics</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.popups.map((p, i) => (
                  <Clip
                    key={i}
                    left={px(p.start)}
                    right={px(p.end)}
                    color="#f97316"
                    label={p.title || p.text || p.kind}
                    selected={selection?.kind === "popup" && selection.index === i}
                    sel={{ kind: "popup", index: i }}
                    start={p.start}
                    end={p.end}
                  />
                ))}
              </div>
            </div>

            {/* B-roll */}
            <div className="flex h-11 border-b border-border/70">
              <TrackLabel>B-roll</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.inserts.map((ins) => (
                  <Clip
                    key={ins.id}
                    left={px(ins.start)}
                    right={px(ins.end)}
                    color="#10b981"
                    label={ins.label || "B-roll"}
                    selected={selection?.kind === "insert" && selection.id === ins.id}
                    sel={{ kind: "insert", id: ins.id }}
                    start={ins.start}
                    end={ins.end}
                  />
                ))}
              </div>
            </div>

            {/* Zooms */}
            <div className="flex h-10 border-b border-border/70">
              <TrackLabel>Zooms</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {(doc.zooms ?? []).map((z, i) => (
                  <div
                    key={i}
                    className="absolute top-0 bottom-0"
                    style={{ left: px(z.start), width: Math.max(6, px(z.end) - px(z.start)) }}
                  >
                    <button
                      type="button"
                      title={`Zoom ×${z.scale.toFixed(2)}`}
                      onPointerDown={(e) =>
                        beginDrag(e, { kind: "zoom", index: i }, "move", z.start, z.end)
                      }
                      className={cn(
                        "absolute top-1/2 left-0 size-3 -translate-y-1/2 rotate-45 border border-sky-700 bg-sky-400",
                        selection?.kind === "zoom" && selection.index === i && "ring-2 ring-foreground",
                      )}
                    />
                    <span className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-sky-400/70" />
                    <button
                      type="button"
                      title="End"
                      onPointerDown={(e) =>
                        beginDrag(e, { kind: "zoom", index: i }, "trim-end", z.start, z.end)
                      }
                      className="absolute top-1/2 right-0 size-3 -translate-y-1/2 rotate-45 border border-sky-700 bg-sky-300"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Main talking head */}
            <div className="flex h-16 border-b border-border/70">
              <TrackLabel>Talking head</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer bg-[linear-gradient(90deg,rgba(0,0,0,0.06)_1px,transparent_1px)] dark:bg-[linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)]"
                style={{
                  width: widthPx,
                  backgroundSize: `${zoom}px 100%`,
                }}
                onPointerDown={beginScrub}
              >
                {kept.map((line, i) => (
                  <Clip
                    key={`kept-${i}`}
                    left={px(line.start)}
                    right={px(line.end)}
                    color="rgba(24,24,27,0.55)"
                    label={
                      doc.words
                        .filter((w) => w.start >= line.start - 0.02 && w.end <= line.end + 0.02)
                        .slice(0, 8)
                        .map((w) => w.word)
                        .join(" ") || `Clip ${i + 1}`
                    }
                    selected={selection?.kind === "main" && selection.index === i}
                    sel={{ kind: "main", index: i }}
                    start={line.start}
                    end={line.end}
                    lineFrom={line}
                  />
                ))}
                {doc.cuts.map((c, i) => (
                  <Clip
                    key={`cut-${i}`}
                    left={px(c.start)}
                    right={px(c.end)}
                    color="repeating-linear-gradient(135deg,rgba(239,68,68,0.8)_0_6px,rgba(239,68,68,0.35)_6px_12px)"
                    label="Cut"
                    selected={selection?.kind === "cut" && selection.index === i}
                    sel={{ kind: "cut", index: i }}
                    start={c.start}
                    end={c.end}
                  />
                ))}
              </div>
            </div>

            {/* Audio (visual only — baked in main clip) */}
            <div className="flex h-9 border-b border-border/70">
              <TrackLabel>Audio</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {kept.map((line, i) => (
                  <Clip
                    key={`aud-${i}`}
                    left={px(line.start)}
                    right={px(line.end)}
                    color="#0ea5e9"
                    label="Audio"
                    selected={selection?.kind === "main" && selection.index === i}
                    sel={{ kind: "main", index: i }}
                    start={line.start}
                    end={line.end}
                    lineFrom={line}
                    allowMove={false}
                  />
                ))}
              </div>
            </div>

            {/* SFX / music stub */}
            <div className="flex h-9">
              <TrackLabel>Music</TrackLabel>
              <div
                className="relative h-full flex-1 cursor-pointer"
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                <p className="pointer-events-none absolute inset-0 flex items-center px-3 text-[9px] text-muted-foreground">
                  Drop a bed later · ducking under speech on export when set
                </p>
              </div>
            </div>
          </div>

          {/* Playhead — wide hit target, drag to scrub */}
          <div
            className="absolute top-0 bottom-0 z-40 cursor-ew-resize touch-none"
            style={{ left: LABEL_W + playheadLeft - 10, width: 20 }}
            onPointerDown={beginScrub}
            title="Drag playhead"
          >
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-rose-500 shadow-[0_0_0_1px_rgba(0,0,0,0.35)]" />
            <div className="pointer-events-none absolute top-0 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-sm bg-rose-500 shadow-md ring-2 ring-background" />
            <div className="pointer-events-none absolute top-3.5 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[7px] border-x-transparent border-t-rose-500" />
          </div>
        </div>
      </div>
    </div>
  );
}
