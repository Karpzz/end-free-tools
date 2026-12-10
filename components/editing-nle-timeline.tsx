"use client";

import {
  Captions,
  Eye,
  EyeOff,
  Film,
  ImageIcon,
  LayoutTemplate,
  Music2,
  Type,
  Volume2,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import {
  keptRanges,
  normalizeRanges,
  round2,
  type EditDoc,
  type EditLayers,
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

const LABEL_W = 118;

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const f = Math.floor((t % 1) * 10);
  return `${m}:${String(s).padStart(2, "0")}.${f}`;
}

/** Deterministic fake waveform bars for a clip segment (mixer look, no decode). */
function waveformBars(seed: number, count: number): number[] {
  const out: number[] = [];
  let x = (seed * 1103515245 + 12345) >>> 0;
  for (let i = 0; i < count; i++) {
    x = (x * 1664525 + 1013904223) >>> 0;
    const n = (x % 1000) / 1000;
    // Speech-like envelope: mid bars taller, edges softer.
    const env = 0.35 + 0.65 * Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    out.push(0.18 + n * 0.82 * env);
  }
  return out;
}

function WaveformFill({
  seed,
  className,
}: {
  seed: number;
  className?: string;
}) {
  const bars = useMemo(() => waveformBars(seed, 48), [seed]);
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-1 inset-y-1 flex items-center gap-px overflow-hidden",
        className,
      )}
      aria-hidden
    >
      {bars.map((h, i) => (
        <span
          key={i}
          className="min-w-[2px] flex-1 rounded-[1px] bg-white/85"
          style={{ height: `${Math.round(h * 100)}%` }}
        />
      ))}
    </div>
  );
}

function TrackHeader({
  icon: Icon,
  label,
  visible = true,
  onToggleVisible,
}: {
  icon: LucideIcon;
  label: string;
  visible?: boolean;
  onToggleVisible?: () => void;
}) {
  return (
    <div
      className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 border-r border-border bg-card px-2"
      style={{ width: LABEL_W }}
    >
      <Icon
        className={cn(
          "size-3.5 shrink-0",
          visible ? "text-muted-foreground" : "text-muted-foreground/40",
        )}
        aria-hidden
      />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[10px] font-medium tracking-wide uppercase",
          visible ? "text-muted-foreground" : "text-muted-foreground/40 line-through",
        )}
      >
        {label}
      </span>
      {onToggleVisible ? (
        <button
          type="button"
          title={visible ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={visible}
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisible();
          }}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {visible ? (
            <Eye className="size-3.5" aria-hidden />
          ) : (
            <EyeOff className="size-3.5" aria-hidden />
          )}
        </button>
      ) : null}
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
  /** Seek to exact source time (timeline scrub - do not skip cuts). */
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
  /** Timeline-only hide for tracks without EditLayers flags. */
  const [uiVisible, setUiVisible] = useState({ talkingHead: true, audio: true });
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

  const toggleLayer = (key: keyof EditLayers) => {
    onChange((d) => ({
      ...d,
      layers: { ...d.layers, [key]: !d.layers[key] },
    }));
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
    waveform = false,
    seed = 1,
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
    waveform?: boolean;
    seed?: number;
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
      {waveform ? <WaveformFill seed={seed} /> : null}
      <span
        className="absolute inset-y-0 left-0 z-10 w-2.5 cursor-ew-resize bg-white/40 hover:bg-white"
        title="Drag to trim in"
        onPointerDown={(e) => beginDrag(e, sel, "trim-start", start, end, lineFrom)}
      />
      {!waveform ? (
        <span className="pointer-events-none relative z-[1] block truncate px-3 py-0.5">
          {label}
        </span>
      ) : null}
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
          {/* Ruler - click / drag to scrub exactly */}
          <div className="sticky top-0 z-30 flex h-7 border-b border-border bg-card">
            <div
              className="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-card px-2 text-[10px] font-medium tracking-wide text-muted-foreground uppercase"
              style={{ width: LABEL_W }}
            >
              Time
            </div>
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
              <TrackHeader
                icon={Captions}
                label="Captions"
                visible={doc.layers.captions}
                onToggleVisible={() => toggleLayer("captions")}
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer bg-muted/20 transition-opacity",
                  !doc.layers.captions && "opacity-35",
                )}
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.words.map((w, i) => (
                  <span
                    key={i}
                    className={cn(
                      "pointer-events-none absolute top-1.5 h-7 rounded-sm",
                      doc.emphasis.includes(i) ? "bg-yellow-400/80" : "bg-primary/25",
                    )}
                    style={{ left: px(w.start), width: Math.max(2, px(w.end) - px(w.start)) }}
                  />
                ))}
              </div>
            </div>

            {/* Callouts */}
            <div className="flex h-11 border-b border-border/70">
              <TrackHeader
                icon={Type}
                label="Text"
                visible={doc.layers.callouts}
                onToggleVisible={() => toggleLayer("callouts")}
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer transition-opacity",
                  !doc.layers.callouts && "opacity-35",
                )}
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
              <TrackHeader
                icon={LayoutTemplate}
                label="Graphics"
                visible={doc.layers.popups}
                onToggleVisible={() => toggleLayer("popups")}
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer transition-opacity",
                  !doc.layers.popups && "opacity-35",
                )}
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.popups.map((p, i) => (
                  <Clip
                    key={i}
                    left={px(p.start)}
                    right={px(p.end)}
                    color="oklch(0.52 0.11 200)"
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
              <TrackHeader
                icon={ImageIcon}
                label="B-roll"
                visible={doc.layers.inserts}
                onToggleVisible={() => toggleLayer("inserts")}
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer transition-opacity",
                  !doc.layers.inserts && "opacity-35",
                )}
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
              <TrackHeader
                icon={ZoomIn}
                label="Zooms"
                visible={doc.layers.zooms}
                onToggleVisible={() => toggleLayer("zooms")}
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer transition-opacity",
                  !doc.layers.zooms && "opacity-35",
                )}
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
              <TrackHeader
                icon={Film}
                label="Talking head"
                visible={uiVisible.talkingHead}
                onToggleVisible={() =>
                  setUiVisible((v) => ({ ...v, talkingHead: !v.talkingHead }))
                }
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer bg-[linear-gradient(90deg,rgba(0,0,0,0.06)_1px,transparent_1px)] transition-opacity dark:bg-[linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)]",
                  !uiVisible.talkingHead && "opacity-35",
                )}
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

            {/* Audio waveform (visual only - baked into main clip) */}
            <div className="flex h-11 border-b border-border/70">
              <TrackHeader
                icon={Volume2}
                label="Audio"
                visible={uiVisible.audio}
                onToggleVisible={() => setUiVisible((v) => ({ ...v, audio: !v.audio }))}
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer transition-opacity",
                  !uiVisible.audio && "opacity-35",
                )}
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {kept.map((line, i) => (
                  <Clip
                    key={`aud-${i}`}
                    left={px(line.start)}
                    right={px(line.end)}
                    color="#16a34a"
                    label="Audio"
                    selected={selection?.kind === "main" && selection.index === i}
                    sel={{ kind: "main", index: i }}
                    start={line.start}
                    end={line.end}
                    lineFrom={line}
                    allowMove={false}
                    waveform
                    seed={Math.round(line.start * 1000) + i * 17}
                  />
                ))}
              </div>
            </div>

            {/* Music bed */}
            <div className="flex h-11">
              <TrackHeader
                icon={Music2}
                label="Music"
                visible={doc.bgMusic}
                onToggleVisible={() =>
                  onChange((d) => ({ ...d, bgMusic: !d.bgMusic }), "bg-music-toggle")
                }
              />
              <div
                className={cn(
                  "relative h-full flex-1 cursor-pointer transition-opacity",
                  !doc.bgMusic && "opacity-35",
                )}
                style={{ width: widthPx }}
                onPointerDown={beginScrub}
              >
                {doc.bgMusic ? (
                  <div
                    className="absolute top-1 bottom-1 overflow-hidden rounded-md border border-black/20"
                    style={{
                      left: 0,
                      width: widthPx,
                      background: "#15803d",
                    }}
                  >
                    <WaveformFill seed={4242} className="inset-x-2" />
                  </div>
                ) : (
                  <p className="pointer-events-none absolute inset-0 flex items-center px-3 text-[9px] text-muted-foreground">
                    Eye on to mix a viral bed · ducks under speech on export
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Playhead - wide hit target, drag to scrub */}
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
