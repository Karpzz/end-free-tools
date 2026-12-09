"use client";

import {
  Captions,
  ChevronLeft,
  Clapperboard,
  Download,
  EyeOff,
  Film,
  ImageIcon,
  LayoutTemplate,
  Loader2,
  Magnet,
  MessageSquareQuote,
  Music2,
  Palette,
  PanelRight,
  Pause,
  Play,
  Redo2,
  RefreshCw,
  Save,
  Scissors,
  Star,
  Timer,
  Trash2,
  Type,
  Undo2,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
} from "react";

import {
  BrollPanel,
  ColorPanel,
  HooksPanel,
  MusicPanel,
  TextPanel,
} from "@/components/editing-panels";
import { StylesPanel } from "@/components/editing-style-templates";
import {
  STYLE_TEMPLATES,
  matchingStyleTemplate,
} from "@/lib/edit-style-templates";
import {
  Legend,
  SectionTitle,
  SmallBtn,
  Toggle,
  fmt,
} from "@/components/editing-ui";
import { buttonVariants } from "@/components/ui/button";
import { cssGrade } from "@/lib/edit-grade";
import type { GradeSuggestion } from "@/lib/edit-ideas";
import {
  DEFAULT_INSERT_MOTION,
  insertMotionStyle,
  sanitizeMotion,
} from "@/lib/edit-motion";
import {
  cssGradeFilter,
  cutAt,
  keptRanges,
  mapFromOutput,
  mapToOutput,
  playableTime,
  defaultLayers,
  defaultLook,
  frameStateAt,
  hasBehindCallouts,
  insertAt,
  isStillInsert,
  isWordCut,
  normalizeRanges,
  outputDuration,
  planOverlay,
  round2,
  rescueOverlaysFromCuts,
  cutOptsForPacing,
  silenceCuts,
  subtractRange,
  svgForState,
  upgradeEditDoc,
  wordCutRange,
  zoomAt,
  DEFAULT_HOOK_LOOK,
  type CaptionLook,
  type EditDoc,
  type EditInsert,
  type EditLayers,
  type EditPopup,
  type OverlayPlan,
} from "@/lib/edit-overlay";
import {
  loadEditingSession,
  saveEditingSession,
  withLivePreview,
  type EditingSession,
  type EditingVersion,
  type RenderedVideo,
} from "@/lib/editing";
import {
  addZoomAt,
  deleteSelection,
  nudgeSelection,
  splitDocAt,
  trimSelectionToPlayhead,
  type TimelineSelection,
} from "@/lib/editing-snap";
import type { StockHint, StockMoment } from "@/lib/editing-stock";
import { resolveBgMusicBed, VIRAL_BEDS } from "@/lib/edit-music-catalog";
import { CaptionTransformOverlay } from "@/components/editing-caption-transform";
import { NleTimeline } from "@/components/editing-nle-timeline";
import { ThumbnailPanel } from "@/components/editing-thumbnail";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* History                                                             */
/* ------------------------------------------------------------------ */

type History = { doc: EditDoc; past: EditDoc[]; future: EditDoc[]; lastKey: string | null };
type HistoryAction =
  | { type: "apply"; fn: (d: EditDoc) => EditDoc; key?: string }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "replace"; doc: EditDoc };

function historyReducer(state: History, action: HistoryAction): History {
  switch (action.type) {
    case "apply": {
      const doc = action.fn(state.doc);
      if (doc === state.doc) return state;
      const coalesce = action.key != null && action.key === state.lastKey;
      return {
        doc,
        past: coalesce ? state.past : [...state.past.slice(-39), state.doc],
        future: [],
        lastKey: action.key ?? null,
      };
    }
    case "undo": {
      const prev = state.past[state.past.length - 1];
      if (!prev) return state;
      return {
        doc: prev,
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future].slice(0, 40),
        lastKey: null,
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        doc: next,
        past: [...state.past, state.doc],
        future: state.future.slice(1),
        lastKey: null,
      };
    }
    case "replace":
      return { doc: action.doc, past: state.past, future: [], lastKey: null };
  }
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable
  );
}

function downloadHref(videoUrl: string): string {
  return `${videoUrl}${videoUrl.includes("?") ? "&" : "?"}download=1`;
}

function ensureDoc(doc: EditDoc): EditDoc {
  const base = defaultLook(doc.styleId);
  const upgraded = upgradeEditDoc(doc);
  return {
    ...upgraded,
    inserts: (Array.isArray(upgraded.inserts) ? upgraded.inserts : []).map((ins) => ({
      ...ins,
      motion: sanitizeMotion(ins.motion, DEFAULT_INSERT_MOTION),
      kind: isStillInsert(ins) ? "still" : ins.kind === "video" ? "video" : ins.kind,
    })),
    popups: Array.isArray(upgraded.popups) ? upgraded.popups : [],
    callouts: Array.isArray(upgraded.callouts) ? upgraded.callouts : [],
    look: { ...base, ...(doc.look ?? {}), bold: doc.look?.bold ?? base.bold },
    layers: { ...defaultLayers(doc.styleId), ...doc.layers },
    captionHide: Array.isArray(upgraded.captionHide) ? upgraded.captionHide : [],
    hookKicker: upgraded.hookKicker ?? "",
    hookLines: upgraded.hookLines ?? [],
    hookLook: upgraded.hookLook,
    bgMusic: upgraded.bgMusic === true,
    bgMusicBed: upgraded.bgMusicBed ?? "auto",
  };
}

/* ------------------------------------------------------------------ */
/* Mini scrubber under Live                                            */
/* ------------------------------------------------------------------ */

function MiniScrubber({
  t,
  duration,
  onSeek,
  cuts,
  popups,
  hookEnd,
}: {
  t: number;
  duration: number;
  onSeek: (time: number) => void;
  cuts: EditDoc["cuts"];
  popups: EditDoc["popups"];
  hookEnd: number;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // Scrubber runs on the CUT timeline so playhead matches what you hear.
  const kept = useMemo(() => keptRanges(cuts, duration), [cuts, duration]);
  const outDur = Math.max(0.01, outputDuration(cuts, duration));
  const outT = mapToOutput(kept, t);
  const pct = Math.max(0, Math.min(100, (outT / outDur) * 100));
  const toSource = (outputTime: number) =>
    playableTime(cuts, duration, mapFromOutput(kept, outputTime));

  const timeFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return toSource(0);
    const r = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
    return toSource(x * outDur);
  };

  const scrub = (clientX: number) => onSeek(timeFromClientX(clientX));

  return (
    <div className="mx-auto w-full max-w-[min(100%,280px)] space-y-1.5 pt-1 sm:max-w-[360px]">
      <div
        ref={trackRef}
        role="slider"
        aria-label="Edited timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(outDur)}
        aria-valuenow={Math.round(outT)}
        tabIndex={0}
        className="group relative h-8 cursor-pointer touch-none select-none"
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!dragging.current || e.buttons !== 1) return;
          scrub(e.clientX);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            onSeek(toSource(Math.max(0, outT - 0.5)));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            onSeek(toSource(Math.min(outDur, outT + 0.5)));
          }
        }}
      >
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary/80 transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
        {/* Marks mapped onto the cut timeline */}
        {popups.map((p, i) => {
          if (cutAt(cuts, (p.start + (p.end ?? p.start)) / 2)) return null;
          const left = (mapToOutput(kept, p.start) / outDur) * 100;
          return (
            <span
              key={`p-${i}`}
              className="pointer-events-none absolute top-[calc(50%-7px)] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-sky-400"
              style={{ left: `${left}%` }}
              title={p.text || p.kind}
            />
          );
        })}
        {hookEnd > 0 ? (
          <span
            className="pointer-events-none absolute top-[calc(50%+4px)] h-1 w-1 -translate-x-1/2 rounded-full bg-lime-400"
            style={{ left: `${(mapToOutput(kept, Math.min(hookEnd, duration)) / outDur) * 100}%` }}
            title="Hook end"
          />
        ) : null}
        <span
          className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow group-hover:scale-110"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Player                                                              */
/* ------------------------------------------------------------------ */

type ViewMode = "before" | "live" | "export" | "compare";

/** Must match lib/edit-matte MATTE_FPS — one cutout PNG per source frame. */
const PREVIEW_MATTE_FPS = 30;
const PREVIEW_MATTE_STEP = 1 / PREVIEW_MATTE_FPS;

function quantizePreviewMatte(t: number): number {
  return Math.round(Math.max(0, t) / PREVIEW_MATTE_STEP) * PREVIEW_MATTE_STEP;
}

/** Alpha silhouette mask — applied to the LIVE video so person color never shifts. */
function maskUrl(jobId: string, t: number): string {
  const q = quantizePreviewMatte(t);
  return `/api/editing/matte?jobId=${encodeURIComponent(jobId)}&t=${q.toFixed(2)}&preview=1`;
}

function Player({
  doc,
  plan,
  videoRef,
  previewUrl,
  exported,
  exportLabel,
  canViewExport,
  view,
  onView,
  onActiveWord,
  onTime,
  jobId,
  transportRef,
  handle,
  onHandleMove,
  captionSelected,
  onCaptionSelect,
  onCaptionDeselect,
  onCaptionTransform,
  hookSelected,
  onHookSelect,
  onHookDeselect,
  onHookTransform,
  calloutSelected,
  calloutTransform,
  onCalloutSelect,
  onCalloutDeselect,
  onCalloutTransform,
}: {
  doc: EditDoc;
  plan: OverlayPlan;
  videoRef: RefObject<HTMLVideoElement | null>;
  previewUrl: string;
  exported?: RenderedVideo;
  /** Badge on the Export tab player (Full draft / Part · 5s). */
  exportLabel?: string;
  canViewExport?: boolean;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  onActiveWord: (i: number) => void;
  onTime: (t: number) => void;
  jobId: string;
  /** Shared play/pause for Space — cut-safe, same path as click. */
  transportRef?: MutableRefObject<{ toggle: () => void } | null>;
  /** Selected graphic: drag on the video to reposition it. */
  handle?: { x: number; y: number; start: number; end: number } | null;
  onHandleMove?: (x: number, y: number) => void;
  captionSelected?: boolean;
  onCaptionSelect?: () => void;
  onCaptionDeselect?: () => void;
  onCaptionTransform?: (
    patch: Partial<{ x: number; y: number; scale: number; rotate: number }>,
    key?: string,
  ) => void;
  hookSelected?: boolean;
  onHookSelect?: () => void;
  onHookDeselect?: () => void;
  onHookTransform?: (
    patch: Partial<{ x: number; y: number; scale: number; rotate: number }>,
    key?: string,
  ) => void;
  calloutSelected?: boolean;
  calloutTransform?: { x: number; y: number; scale: number; rotate: number; start: number; end: number } | null;
  onCalloutSelect?: () => void;
  onCalloutDeselect?: () => void;
  onCalloutTransform?: (
    patch: Partial<{ x: number; y: number; scale: number; rotate: number }>,
    key?: string,
  ) => void;
}) {
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  /** Current + previous mask URLs — swap silhouette without blanking. */
  const [maskA, setMaskA] = useState<string | null>(null);
  const [maskB, setMaskB] = useState<string | null>(null);
  const [maskFrontIsA, setMaskFrontIsA] = useState(true);
  const [matteBusy, setMatteBusy] = useState(false);
  const [mattesReady, setMattesReady] = useState(false);
  const docRef = useRef(doc);
  const activeRef = useRef(-1);
  const insertVideoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const personCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const matteCacheRef = useRef(new Set<string>());
  const lastMaskRef = useRef<string | null>(null);
  const maskFrontIsARef = useRef(true);
  const bridgeRef = useRef<HTMLVideoElement | null>(null);
  const bridgePrimeRef = useRef<number | null>(null);
  const jumpingRef = useRef(false);
  /** User intends playback — survives seek pauses / Export tab hide. */
  const wantPlayingRef = useRef(false);
  const needsBehind = hasBehindCallouts(doc);
  const bgMusicOn = doc.bgMusic === true;
  const musicBed = useMemo(() => {
    if (!bgMusicOn) return null;
    const id = resolveBgMusicBed(doc);
    return VIRAL_BEDS.find((b) => b.id === id) ?? VIRAL_BEDS[0]!;
  }, [
    bgMusicOn,
    doc.bgMusicBed,
    doc.look?.effect,
    doc.look?.casing,
    doc.look?.italic,
    doc.hookTemplate,
    doc.durationSec,
    doc.grade,
  ]);
  const musicSrc = musicBed ? `/editing/music/${musicBed.file}` : null;

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  /** Keep viral bed locked to the edit timeline while the take plays. */
  const syncMusic = useCallback(
    (sourceT: number, shouldPlay: boolean) => {
      const audio = musicRef.current;
      if (!audio || !bgMusicOn || !musicSrc) {
        audio?.pause();
        return;
      }
      const kept = keptRanges(docRef.current.cuts, docRef.current.durationSec);
      const outT = Math.max(0, mapToOutput(kept, sourceT));
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 45;
      const target = outT % dur;
      if (Math.abs(audio.currentTime - target) > 0.35) {
        try {
          audio.currentTime = target;
        } catch {
          /* ignore seek race before metadata */
        }
      }
      audio.playbackRate = speed;
      audio.volume = 0.18;
      if (shouldPlay && audio.paused) void audio.play().catch(() => undefined);
      if (!shouldPlay && !audio.paused) audio.pause();
    },
    [bgMusicOn, musicSrc, speed],
  );

  useEffect(() => {
    if (!bgMusicOn || !musicSrc) {
      musicRef.current?.pause();
      return;
    }
    syncMusic(t, playing && (view === "live" || view === "compare"));
  }, [bgMusicOn, musicSrc, playing, speed, syncMusic, t, view]);

  useEffect(() => {
    return () => {
      musicRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (view !== "live" && view !== "compare" && view !== "before") return;
    let raf = 0;
    let lastT = -1;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        const d = docRef.current;
        if (view === "live" || view === "compare") {
          const bridge = bridgeRef.current;
          // Park a frozen frame on the landing side of the next cut.
          if (bridge && !v.paused && !jumpingRef.current) {
            const soon = d.cuts.find(
              (c) => v.currentTime < c.start && c.start - v.currentTime < 0.9,
            );
            if (soon && soon.end < d.durationSec - 0.05) {
              const land = playableTime(d.cuts, d.durationSec, soon.end + 0.001);
              if (bridgePrimeRef.current !== land) {
                bridgePrimeRef.current = land;
                bridge.pause();
                try {
                  bridge.currentTime = land;
                } catch {
                  /* ignore */
                }
              }
            }
          }
          const cut = cutAt(d.cuts, v.currentTime);
          if (cut && (wantPlayingRef.current || !v.paused) && !jumpingRef.current) {
            const next = playableTime(d.cuts, d.durationSec, cut.end + 0.001);
            const kept = keptRanges(d.cuts, d.durationSec);
            const last = kept[kept.length - 1];
            if (!last || cut.end >= last.end - 0.02) {
              wantPlayingRef.current = false;
              v.pause();
              v.currentTime = last ? Math.max(last.start, last.end - 0.05) : 0;
            } else if (
              bridge &&
              bridgePrimeRef.current != null &&
              Math.abs((bridge.currentTime || 0) - next) < 0.25
            ) {
              // Show frozen destination NOW, seek main underneath, then snap off.
              jumpingRef.current = true;
              const vol = v.volume > 0.01 ? v.volume : 1;
              bridge.style.opacity = "1";
              bridge.pause();
              v.volume = 0;
              v.currentTime = next;
              const uncover = () => {
                v.volume = vol;
                bridge.style.opacity = "0";
                jumpingRef.current = false;
                bridgePrimeRef.current = null;
                if (wantPlayingRef.current && v.paused) {
                  void v.play().catch(() => undefined);
                }
              };
              const onReady = () => {
                v.removeEventListener("seeked", onReady);
                const rvfc = (
                  v as HTMLVideoElement & {
                    requestVideoFrameCallback?: (cb: () => void) => number;
                  }
                ).requestVideoFrameCallback;
                if (typeof rvfc === "function") rvfc.call(v, uncover);
                else requestAnimationFrame(uncover);
              };
              v.addEventListener("seeked", onReady);
              window.setTimeout(() => {
                v.removeEventListener("seeked", onReady);
                if (jumpingRef.current) uncover();
              }, 200);
            } else {
              v.currentTime = next;
              if (wantPlayingRef.current && v.paused) {
                void v.play().catch(() => undefined);
              }
            }
          }
        }
        const now = v.currentTime;
        if (Math.abs(now - lastT) > 1 / 60) {
          lastT = now;
          setT(now);
          onTime(now);
          if (bgMusicOn && (view === "live" || view === "compare")) {
            syncMusic(now, !v.paused);
          }
          let active = -1;
          for (let i = 0; i < d.words.length; i++) {
            const w = d.words[i]!;
            if (w.start <= now && now < Math.max(w.end, w.start + 0.04)) active = i;
            else if (w.start > now) break;
          }
          if (active < 0) {
            for (let i = 0; i < d.words.length; i++) {
              const w = d.words[i]!;
              if (w.start <= now && now < w.end + 0.12) active = i;
              else if (w.start > now) break;
            }
          }
          if (active !== activeRef.current) {
            activeRef.current = active;
            onActiveWord(active);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, videoRef, onActiveWord, onTime, bgMusicOn, syncMusic]);

  // Warm rembg + prefetch alpha masks for each behind window.
  useEffect(() => {
    if (!needsBehind || !jobId) return;
    const ranges = doc.callouts.filter((c) => c.depth === "behind");
    if (!ranges.length) return;
    let cancelled = false;
    setMatteBusy(true);
    setMattesReady(false);
    void (async () => {
      for (const r of ranges) {
        if (cancelled) return;
        try {
          await fetch("/api/editing/matte", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jobId, start: r.start, end: r.end }),
          });
        } catch {
          /* per-frame GET still fills gaps */
        }
        for (let tt = r.start; tt <= r.end + 1e-6; tt += PREVIEW_MATTE_STEP) {
          if (cancelled) return;
          const url = maskUrl(jobId, tt);
          if (matteCacheRef.current.has(url)) continue;
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              matteCacheRef.current.add(url);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
          });
        }
      }
      if (!cancelled) {
        setMatteBusy(false);
        setMattesReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [needsBehind, jobId, doc.callouts]);

  const state = useMemo(() => frameStateAt(doc, plan, t), [doc, plan, t]);
  const frontSvg = useMemo(
    () =>
      svgForState(state, doc.styleId, doc.look, {
        responsive: true,
        layer: needsBehind ? "front" : "all",
      }),
    [state, doc.styleId, doc.look, needsBehind],
  );
  const behindSvg = useMemo(
    () =>
      needsBehind
        ? svgForState(state, doc.styleId, doc.look, { responsive: true, layer: "behind" })
        : null,
    [state, doc.styleId, doc.look, needsBehind],
  );
  const behindCalloutOn = Boolean(
    needsBehind &&
      (state.callouts?.some((c) => c.depth === "behind") ||
        state.callout?.depth === "behind" ||
        // Fall back to doc ranges so cutouts arm even between typed frames.
        doc.callouts.some((c) => c.depth === "behind" && t >= c.start && t < c.end)),
  );

  // Swap silhouette mask for this playhead — hold previous until next is ready.
  useEffect(() => {
    if (!behindCalloutOn || !jobId || (view !== "live" && view !== "compare")) {
      return;
    }
    const url = maskUrl(jobId, t);
    const show = (next: string) => {
      if (lastMaskRef.current === next) return;
      lastMaskRef.current = next;
      if (maskFrontIsARef.current) {
        setMaskB(next);
        maskFrontIsARef.current = false;
        setMaskFrontIsA(false);
      } else {
        setMaskA(next);
        maskFrontIsARef.current = true;
        setMaskFrontIsA(true);
      }
    };
    if (matteCacheRef.current.has(url)) {
      show(url);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      matteCacheRef.current.add(url);
      show(url);
    };
    img.src = url;
    for (const dt of [PREVIEW_MATTE_STEP, 2 * PREVIEW_MATTE_STEP, -PREVIEW_MATTE_STEP]) {
      const nUrl = maskUrl(jobId, t + dt);
      if (matteCacheRef.current.has(nUrl)) continue;
      const pre = new Image();
      pre.onload = () => matteCacheRef.current.add(nUrl);
      pre.src = nUrl;
    }
    return () => {
      cancelled = true;
    };
  }, [behindCalloutOn, jobId, t, view]);

  const frontMask = behindCalloutOn
    ? maskFrontIsA
      ? maskA ?? maskB
      : maskB ?? maskA
    : null;
  const frontMaskRef = useRef<string | null>(null);
  frontMaskRef.current = frontMask;
  const [personPainted, setPersonPainted] = useState(false);

  // Paint the MAIN video through the silhouette — same pixels, no second
  // decoder, no seek lag. Hold the last good mask so swaps never flash open.
  useEffect(() => {
    if (!behindCalloutOn || (view !== "live" && view !== "compare")) {
      setPersonPainted(false);
      return;
    }
    const video = videoRef.current;
    const canvas = personCanvasRef.current;
    if (!video || !canvas) return;
    let maskEl: HTMLImageElement | null = null;
    let loadedUrl = "";
    let loadingUrl = "";
    let alive = true;
    let handle = 0;
    let painted = false;

    const paint = () => {
      if (!alive || video.readyState < 2) return;
      const url = frontMaskRef.current;
      if (url && url !== loadedUrl && url !== loadingUrl) {
        loadingUrl = url;
        const next = new Image();
        next.decoding = "async";
        next.onload = () => {
          if (!alive) return;
          maskEl = next;
          loadedUrl = url;
          loadingUrl = "";
          paint();
        };
        next.onerror = () => {
          if (loadingUrl === url) loadingUrl = "";
        };
        next.src = url;
      }
      // Keep the previous stamp if the next mask is still loading.
      if (!maskEl?.naturalWidth) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext("2d", { alpha: true });
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!ctx || !vw || !vh) return;
      // Match CSS object-cover for both video and matte (matte is already 9:16).
      const scale = Math.max(w / vw, h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = (w - dw) / 2;
      const dy = (h - dh) / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(video, dx, dy, dw, dh);
      ctx.globalCompositeOperation = "destination-in";
      const ms = Math.max(w / maskEl.naturalWidth, h / maskEl.naturalHeight);
      const mw = maskEl.naturalWidth * ms;
      const mh = maskEl.naturalHeight * ms;
      ctx.drawImage(maskEl, (w - mw) / 2, (h - mh) / 2, mw, mh);
      ctx.globalCompositeOperation = "source-over";
      if (!painted) {
        painted = true;
        setPersonPainted(true);
      }
    };

    const loop = () => {
      if (!alive) return;
      paint();
      const rvfc = (
        video as HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
        }
      ).requestVideoFrameCallback;
      if (!video.paused && typeof rvfc === "function") {
        handle = rvfc.call(video, loop);
      } else {
        handle = requestAnimationFrame(loop);
      }
    };
    loop();
    const onSeek = () => paint();
    video.addEventListener("seeked", onSeek);
    video.addEventListener("loadeddata", onSeek);
    return () => {
      alive = false;
      video.removeEventListener("seeked", onSeek);
      video.removeEventListener("loadeddata", onSeek);
      const cancel = (
        video as HTMLVideoElement & {
          cancelVideoFrameCallback?: (id: number) => void;
        }
      ).cancelVideoFrameCallback;
      if (typeof cancel === "function" && !video.paused) {
        try {
          cancel.call(video, handle);
        } catch {
          cancelAnimationFrame(handle);
        }
      } else cancelAnimationFrame(handle);
    };
  }, [behindCalloutOn, view, videoRef]);
  const graded = view === "live" || view === "compare";
  const grade = graded ? cssGradeFilter(doc.grade, doc.styleId, doc.adjust) : "none";
  const gradeExtras = graded ? cssGrade(doc.grade, doc.adjust) : null;
  const punch = graded ? zoomAt(doc, t) : 1;
  const dragging = Boolean(handle && view === "live" && t >= handle.start && t < handle.end);
  const moveHandle = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = round2(Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width)));
    let y = round2(Math.max(0.12, Math.min(0.78, (e.clientY - r.top) / r.height)));
    if (Math.abs(x - 0.5) < 0.028) x = 0.5;
    if (Math.abs(y - 0.5) < 0.028) y = 0.5;
    onHandleMove?.(x, y);
  };
  const insert = insertAt(
    doc.inserts,
    t,
    doc.layers.inserts && (view === "live" || view === "compare"),
  );
  const insertPreviewUrl = insert
    ? `/api/editing/video/${jobId}?kind=asset&file=${encodeURIComponent(insert.file)}&kb=3`
    : null;

  // Keep insert clip scrubbed to the main timeline.
  // Stills: hold last frame + CSS Ken Burns. Videos: loop to fill the slot.
  useEffect(() => {
    const el = insertVideoRef.current;
    if (!el || !insert) return;
    const local = Math.max(0, t - insert.start);
    const slotDur = Math.max(0.05, insert.end - insert.start);
    const mediaDur =
      Number.isFinite(el.duration) && el.duration > 0.2 ? el.duration : null;
    const isStill = isStillInsert(insert);
    const target = mediaDur
      ? isStill
        ? Math.min(local, Math.max(0, mediaDur - 0.04))
        : local % mediaDur
      : local;
    if (Math.abs(el.currentTime - target) > 0.12) {
      try {
        el.currentTime = Math.max(0, target);
      } catch {
        /* not seekable yet */
      }
    }
    el.playbackRate = speed;
    const inSlot = local < slotDur - 0.001;
    const pastMedia = isStill && mediaDur != null && local >= mediaDur - 0.05;
    if (playing && inSlot && !pastMedia && el.paused) {
      void el.play().catch(() => undefined);
    }
    if ((!playing || !inSlot || pastMedia) && !el.paused) el.pause();
  }, [t, playing, insert, speed]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.playbackRate = speed;
    if (insertVideoRef.current) insertVideoRef.current.playbackRate = speed;
  }, [speed, videoRef]);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    // Export tab: don't fight the draft player — flip intent for when we return.
    if (view === "export") {
      wantPlayingRef.current = !wantPlayingRef.current;
      return;
    }
    if (!(wantPlayingRef.current && !v.paused)) {
      wantPlayingRef.current = true;
      // Never start inside a silence cut — jump to the first playable frame.
      const safe = playableTime(doc.cuts, doc.durationSec, v.currentTime);
      if (Math.abs(safe - v.currentTime) > 0.02) {
        const resumeMuted = v.muted;
        v.muted = true;
        const finish = () => {
          v.muted = resumeMuted;
          v.removeEventListener("seeked", finish);
          if (wantPlayingRef.current) void v.play().catch(() => undefined);
        };
        v.addEventListener("seeked", finish);
        window.setTimeout(() => {
          v.removeEventListener("seeked", finish);
          if (v.muted && !resumeMuted) v.muted = false;
          if (wantPlayingRef.current && v.paused) void v.play().catch(() => undefined);
        }, 250);
        v.currentTime = safe;
        setT(safe);
        onTime(safe);
        return;
      }
      void v.play().catch(() => undefined);
      void insertVideoRef.current?.play().catch(() => undefined);
      syncMusic(v.currentTime, true);
    } else {
      wantPlayingRef.current = false;
      v.pause();
      insertVideoRef.current?.pause();
      musicRef.current?.pause();
    }
  }, [doc.cuts, doc.durationSec, onTime, syncMusic, videoRef, view]);

  useEffect(() => {
    if (!transportRef) return;
    transportRef.current = { toggle };
    return () => {
      if (transportRef.current?.toggle === toggle) transportRef.current = null;
    };
  }, [toggle, transportRef]);

  // Keep live <video> mounted on Export — only hide it. Resume if user wanted play.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (view === "export") {
      if (!v.paused) v.pause();
      insertVideoRef.current?.pause();
      musicRef.current?.pause();
      return;
    }
    if (view === "live" || view === "compare" || view === "before") {
      // Restore clock if the element was ever reset.
      if (Math.abs(v.currentTime - t) > 0.35 && Number.isFinite(t)) {
        try {
          v.currentTime = Math.max(0, t);
        } catch {
          /* ignore */
        }
      }
      if (wantPlayingRef.current && v.paused && view !== "before") {
        void v.play().catch(() => undefined);
      }
    }
    // Only react to view changes — not every t tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: view gate only
  }, [view, videoRef]);

  const showLiveChrome = view === "live" || view === "compare" || view === "before";
  const showExport = view === "export" && Boolean(exported);
  return (
    <div className="space-y-3">
      {musicSrc ? (
        <audio
          key={musicSrc}
          ref={musicRef}
          src={musicSrc}
          preload="auto"
          loop
          playsInline
          className="hidden"
        />
      ) : null}
      <div
        className={cn(
          "grid gap-3",
          view === "compare" ? "grid-cols-1 min-[420px]:grid-cols-2" : "grid-cols-1",
        )}
      >
        {view === "compare" ? (
          <div className="relative mx-auto aspect-[9/16] h-[min(42dvh,380px)] w-[min(100%,calc(min(42dvh,380px)*9/16))] overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-white/10 sm:h-auto sm:w-full sm:max-w-[360px]">
            <video
              src={previewUrl}
              muted
              playsInline
              className="absolute inset-0 size-full object-cover"
              ref={(el) => {
                if (el && videoRef.current) el.currentTime = videoRef.current.currentTime;
              }}
            />
            <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-white uppercase backdrop-blur">
              Before
            </span>
          </div>
        ) : null}

        <div className="relative mx-auto aspect-[9/16] h-[min(42dvh,380px)] w-[min(100%,calc(min(42dvh,380px)*9/16))] overflow-hidden rounded-2xl bg-[#0a0a0a] shadow-[0_24px_80px_-24px_rgba(0,0,0,0.65)] ring-1 ring-white/10 sm:h-auto sm:w-full sm:max-w-[360px]">
          {/* Live source always mounted so Export tab never remounts / resets playhead. */}
          <div
            className={cn(
              "absolute inset-0",
              showExport ? "invisible pointer-events-none" : "",
            )}
            aria-hidden={showExport || undefined}
          >
              <video
                ref={videoRef}
                src={previewUrl}
                playsInline
                preload="auto"
                onPlay={() => {
                  setPlaying(true);
                  void insertVideoRef.current?.play().catch(() => undefined);
                  syncMusic(videoRef.current?.currentTime ?? t, true);
                }}
                onPause={() => {
                  setPlaying(false);
                  insertVideoRef.current?.pause();
                  musicRef.current?.pause();
                }}
                onClick={toggle}
                className="absolute inset-0 size-full cursor-pointer object-cover"
                style={{
                  filter: grade,
                  // Keep talking head under cutaways so B-roll exit fades reveal it
                  // (hiding it caused a black flash at the end of every cutaway).
                  transform: punch !== 1 ? `scale(${punch})` : undefined,
                  transformOrigin: "center center",
                }}
              />
              <video
                ref={bridgeRef}
                src={previewUrl}
                muted
                playsInline
                preload="auto"
                className="pointer-events-none absolute inset-0 size-full object-cover"
                style={{
                  filter: grade,
                  opacity: 0,
                  transform: punch !== 1 ? `scale(${punch})` : undefined,
                  transformOrigin: "center center",
                }}
              />
              {insert && insertPreviewUrl ? (
                <video
                  key={insert.file + insert.mode}
                  ref={insertVideoRef}
                  src={insertPreviewUrl}
                  muted
                  playsInline
                  loop={!isStillInsert(insert)}
                  preload="auto"
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    const local = Math.max(0, t - insert.start);
                    const mediaDur =
                      Number.isFinite(el.duration) && el.duration > 0.2 ? el.duration : null;
                    const isStill = isStillInsert(insert);
                    const target =
                      mediaDur && isStill
                        ? Math.min(local, Math.max(0, mediaDur - 0.04))
                        : mediaDur
                          ? local % mediaDur
                          : local;
                    try {
                      el.currentTime = Math.max(0, target);
                    } catch {
                      /* ignore */
                    }
                  }}
                  className={cn(
                    "pointer-events-none absolute object-cover",
                    insert.mode === "cutaway"
                      ? "inset-0 size-full"
                      : "right-3 bottom-[18%] w-[38%] rounded-lg shadow-lg ring-1 ring-white/30",
                  )}
                  style={(() => {
                    const slotDur = Math.max(0.05, insert.end - insert.start);
                    const local = Math.max(0, t - insert.start);
                    const motion = sanitizeMotion(insert.motion, DEFAULT_INSERT_MOTION);
                    // Pics: longer fade so they ease in; keep enter+exit from overlapping.
                    const enterWant = isStillInsert(insert)
                      ? Math.max(motion.enterSec, Math.min(0.55, slotDur * 0.28))
                      : motion.enterSec;
                    const safeMotion = {
                      ...motion,
                      enterSec: Math.min(enterWant, slotDur * 0.35),
                      exitSec: Math.min(motion.exitSec, slotDur * 0.35),
                    };
                    const mot = insertMotionStyle(local, slotDur, safeMotion);
                    const punchZoom =
                      insert.mode === "cutaway" && punch !== 1 ? punch : 1;
                    const extra =
                      punchZoom !== 1 ? ` scale(${punchZoom})` : "";
                    return {
                      filter: [insert.mode === "cutaway" ? grade : undefined, mot.filter]
                        .filter(Boolean)
                        .join(" ") || undefined,
                      opacity: mot.opacity,
                      transform: `${mot.transform}${extra}`,
                      transformOrigin: "center center",
                    };
                  })()}
                />
              ) : null}
              {gradeExtras?.tint ? (
                <div
                  className="pointer-events-none absolute inset-0 mix-blend-soft-light"
                  style={{ background: gradeExtras.tint }}
                />
              ) : null}
              {gradeExtras?.vignette ? (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: gradeExtras.vignette }}
                />
              ) : null}
              {/* MotionUI / AE stack: dim plate → behind type → person matte.
                  ~28% black so the word reads; person stamp stays undimmed. */}
              {behindCalloutOn && (view === "live" || view === "compare") ? (
                <div className="pointer-events-none absolute inset-0 bg-black/28" />
              ) : null}
              {behindSvg && (view === "live" || view === "compare") ? (
                <div
                  className="pointer-events-none absolute inset-0"
                  dangerouslySetInnerHTML={{ __html: behindSvg }}
                />
              ) : null}
              {behindCalloutOn && (view === "live" || view === "compare") && !(insert && insert.mode === "cutaway") ? (
                <canvas
                  ref={personCanvasRef}
                  className="pointer-events-none absolute inset-0 size-full"
                  style={{
                    filter: grade,
                    transform: punch !== 1 ? `scale(${punch})` : undefined,
                    transformOrigin: "center center",
                    // Only show after a real stamp — empty canvas would let type seep.
                    opacity: personPainted ? 1 : 0,
                  }}
                />
              ) : null}
              {behindCalloutOn && !frontMask && (matteBusy || !mattesReady) ? (
                <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
                  <Loader2 className="size-3 animate-spin" />
                  Cutting person frame-by-frame…
                </div>
              ) : null}
              {view === "live" || view === "compare" ? (
                <div
                  className="pointer-events-none absolute inset-0"
                  dangerouslySetInnerHTML={{ __html: frontSvg }}
                />
              ) : null}
              {view === "before" ? (
                <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-white uppercase backdrop-blur">
                  Before
                </span>
              ) : null}
              {!playing && showLiveChrome ? (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle();
                    }}
                    className="pointer-events-auto flex size-14 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur"
                    aria-label="Play"
                  >
                    <Play className="size-6 translate-x-0.5" fill="currentColor" />
                  </button>
                </div>
              ) : null}
              {view === "live" &&
              doc.layers.captions &&
              onCaptionSelect &&
              onCaptionTransform ? (
                <CaptionTransformOverlay
                  label="caption"
                  selected={Boolean(captionSelected)}
                  transform={{
                    x: doc.look.x ?? 0.5,
                    y: doc.look.y,
                    scale: doc.look.scale ?? 1,
                    rotate: doc.look.rotate ?? 0,
                  }}
                  onSelect={onCaptionSelect}
                  onDeselect={onCaptionDeselect}
                  onChange={onCaptionTransform}
                />
              ) : null}
              {view === "live" &&
              doc.layers.hook &&
              (state.hook ||
                doc.layers.letterbox ||
                doc.hookTemplate === "letterbox" ||
                t < 3.2) &&
              onHookSelect &&
              onHookTransform ? (
                <CaptionTransformOverlay
                  label="hook"
                  tall
                  selected={Boolean(hookSelected)}
                  transform={{
                    x: (doc.hookLook ?? DEFAULT_HOOK_LOOK).x ?? 0.5,
                    y: (doc.hookLook ?? DEFAULT_HOOK_LOOK).y ?? 0.18,
                    scale: (doc.hookLook ?? DEFAULT_HOOK_LOOK).scale ?? 1,
                    rotate: (doc.hookLook ?? DEFAULT_HOOK_LOOK).rotate ?? 0,
                  }}
                  onSelect={onHookSelect}
                  onDeselect={onHookDeselect}
                  onChange={onHookTransform}
                />
              ) : null}
              {view === "live" &&
              calloutTransform &&
              t >= calloutTransform.start &&
              t < calloutTransform.end &&
              onCalloutSelect &&
              onCalloutTransform ? (
                <CaptionTransformOverlay
                  label="callout"
                  selected={Boolean(calloutSelected)}
                  transform={{
                    x: calloutTransform.x,
                    y: calloutTransform.y,
                    scale: calloutTransform.scale,
                    rotate: calloutTransform.rotate,
                  }}
                  onSelect={onCalloutSelect}
                  onDeselect={onCalloutDeselect}
                  onChange={onCalloutTransform}
                />
              ) : null}
              {dragging && handle && !calloutSelected ? (
                <div
                  className="absolute inset-0 z-10 cursor-move touch-none"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    moveHandle(e);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1) moveHandle(e);
                  }}
                >
                  <span
                    className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-500 shadow"
                    style={{ left: `${handle.x * 100}%`, top: `${handle.y * 100}%` }}
                  />
                  <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] font-medium text-white drop-shadow">
                    Drag to move
                  </span>
                </div>
              ) : null}
          </div>

          {showExport && exported ? (
            <>
              <video
                key={exported.videoUrl}
                src={exported.videoUrl}
                controls
                autoPlay
                playsInline
                className="absolute inset-0 size-full object-contain"
              />
              {exportLabel ? (
                <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-white uppercase backdrop-blur">
                  {exportLabel}
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[360px] flex-wrap items-center justify-between gap-2">
        <div className="flex max-w-full overflow-x-auto overscroll-x-contain rounded-full border border-border bg-background text-[11px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              ["before", "Before"],
              ["live", "Live"],
              ["compare", "A/B"],
              ["export", "Export"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={id === "export" && !(canViewExport ?? Boolean(exported))}
              onClick={() => onView(id)}
              className={cn(
                "shrink-0 px-2.5 py-1.5 disabled:opacity-40",
                view === id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {view !== "export" ? (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground sm:text-xs">
              {fmt(mapToOutput(keptRanges(doc.cuts, doc.durationSec), t))} / {fmt(outputDuration(doc.cuts, doc.durationSec))}
            </span>
            <label className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground">
              <span className="sr-only">Playback speed</span>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value) as (typeof SPEEDS)[number])}
                className="cursor-pointer bg-transparent font-mono text-[11px] text-foreground outline-none"
                aria-label="Playback speed"
                title="Playback speed"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s === 1 ? "1×" : `${s}×`}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={toggle}
              className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground sm:size-8"
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? (
                <Pause className="size-3.5" fill="currentColor" />
              ) : (
                <Play className="size-3.5 translate-x-px" fill="currentColor" />
              )}
            </button>
          </div>
        ) : null}
      </div>

      {view !== "export" ? (
        <MiniScrubber
          t={t}
          duration={doc.durationSec}
          cuts={doc.cuts}
          popups={doc.popups}
          hookEnd={plan.hookEnd}
          onSeek={(time) => {
            const safe = playableTime(doc.cuts, doc.durationSec, time);
            const v = videoRef.current;
            if (v) v.currentTime = safe;
            setT(safe);
            onTime(safe);
          }}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

type PanelId =
  | "templates"
  | "text"
  | "captions"
  | "hooks"
  | "broll"
  | "timing"
  | "color"
  | "music"
  | "thumbnail";

function Editor({
  session,
  onSession,
}: {
  session: EditingSession;
  onSession: (s: EditingSession) => void;
}) {
  const [hist, dispatch] = useReducer(historyReducer, {
    doc: ensureDoc(session.edit),
    past: (session.historyPast ?? []).slice(-20).map(ensureDoc),
    future: (session.historyFuture ?? []).slice(0, 20).map(ensureDoc),
    lastKey: null,
  });
  const doc = hist.doc;
  const apply = useCallback(
    (fn: (d: EditDoc) => EditDoc, key?: string) => dispatch({ type: "apply", fn, key }),
    [],
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transportRef = useRef<{ toggle: () => void } | null>(null);
  const timeRef = useRef(0);
  const [playhead, setPlayhead] = useState(0);
  const [activeWord, setActiveWord] = useState(-1);
  const [selected, setSelected] = useState<number | null>(null);
  const [tlSel, setTlSel] = useState<TimelineSelection | null>({ kind: "main" });
  const [captionSelected, setCaptionSelected] = useState(false);
  const [hookSelected, setHookSelected] = useState(false);
  const [magnet, setMagnet] = useState(session.magnet !== false);
  const [tlZoom, setTlZoom] = useState(session.timelineZoom ?? 64);
  const [showTimeline, setShowTimeline] = useState(false);
  const [versions, setVersions] = useState<EditingVersion[]>(session.versions ?? []);
  const [panel, setPanelState] = useState<PanelId>("templates");
  const [view, setView] = useState<ViewMode>("live");
  /** Which MP4 the Export tab / download focus — part never steals the full draft. */
  const [exportFocus, setExportFocus] = useState<"full" | "part">("full");
  const [exporting, setExporting] = useState(false);
  const [partExporting, setPartExporting] = useState(false);
  const [aiOptimal, setAiOptimal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [saveFlash, setSaveFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setupReady, setSetupReady] = useState<boolean | null>(null);
  // Legacy selection for existing saves that still carry graphics on the timeline.
  const [selGraphic, setSelGraphic] = useState<number | null>(null);
  const [selCallout, setSelCallout] = useState<number | null>(null);
  // B-roll
  const [finding, setFinding] = useState(false);
  const [stockMoments, setStockMoments] = useState<StockMoment[]>([]);
  // Colour
  const [gradeIdea, setGradeIdea] = useState<GradeSuggestion | null>(session.ideas?.grade ?? null);
  const [suggesting, setSuggesting] = useState(false);
  const [colorFrameT, setColorFrameT] = useState(() => round2(session.edit.durationSec * 0.3));

  const setPanel = (id: PanelId) => {
    setPanelState(id);
    setSelGraphic(null);
    setSelCallout(null);
    if (id !== "templates" && id !== "captions" && id !== "text") setCaptionSelected(false);
    if (id !== "hooks") setHookSelected(false);
    if (id === "color") {
      // Look thumbnails use the frame you are parked on (snapped so they cache).
      setColorFrameT(Math.round(timeRef.current * 2) / 2);
    }
  };

  const plan = useMemo(() => planOverlay(doc), [doc]);
  const docKey = useMemo(() => JSON.stringify(doc), [doc]);
  const dirty = docKey !== session.exportedKey;
  const outDur = useMemo(() => outputDuration(doc.cuts, doc.durationSec), [doc]);

  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  useEffect(() => {
    const id = window.setTimeout(() => {
      onSession({
        ...sessionRef.current,
        edit: doc,
                versions,
        historyPast: hist.past.slice(-12),
        historyFuture: hist.future.slice(0, 12),
        magnet,
        timelineZoom: tlZoom,
      });
    }, 280);
    return () => window.clearTimeout(id);
  }, [doc, versions, hist.past, hist.future, magnet, tlZoom, onSession]);

  // Persist the live edit to disk (debounced) so agents can fix one cut
  // without guessing from a stale edit.json / sessionStorage.
  const diskHydrated = useRef(false);
  const diskReady = useRef(false);
  useEffect(() => {
    if (!diskReady.current) return;
    const jobId = session.jobId;
    const id = window.setTimeout(() => {
      void fetch("/api/editing/doc", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, edit: doc }),
      }).catch(() => {});
    }, 900);
    return () => window.clearTimeout(id);
  }, [doc, session.jobId]);

  useEffect(() => {
    void fetch("/api/editing/setup")
      .then((r) => r.json())
      .then((j: { ready?: boolean }) => setSetupReady(Boolean(j.ready)))
      .catch(() => setSetupReady(false));
  }, []);

  // One-time: pull agent cut fixes from disk, but NEVER replace the user's
  // graphics / callouts / B-roll / hook from disk (that was clobbering the pass).
  useEffect(() => {
    if (diskHydrated.current) return;
    diskHydrated.current = true;
    const jobId = session.jobId;
    void (async () => {
      try {
        const res = await fetch(`/api/editing/doc?jobId=${encodeURIComponent(jobId)}`);
        if (res.ok) {
          const json = (await res.json()) as { edit?: EditDoc | null };
          const disk = json.edit;
          const sessionEdit = sessionRef.current.edit;
          if (disk) {
            const keepOverlays =
              (sessionEdit.popups?.length ?? 0) > 0 ||
              (sessionEdit.callouts?.length ?? 0) > 0 ||
              (sessionEdit.inserts?.length ?? 0) > 0;
            dispatch({
              type: "replace",
              doc: ensureDoc(
                keepOverlays
                  ? {
                      ...sessionEdit,
                      // Agent surgical cut fixes land on disk — sync those only.
                      cuts: disk.cuts ?? sessionEdit.cuts,
                      durationSec: sessionEdit.durationSec || disk.durationSec,
                      words:
                        sessionEdit.words?.length > 0
                          ? sessionEdit.words
                          : disk.words,
                      // Pick up still/video files + Ken Burns tags without
                      // replacing the user's insert list.
                      inserts: (sessionEdit.inserts ?? []).map((ins) => {
                        const diskIns = (disk.inserts ?? []).find((d) => d.id === ins.id);
                        if (!diskIns) return ins;
                        return {
                          ...ins,
                          file: diskIns.file || ins.file,
                          kind: diskIns.kind ?? ins.kind,
                        };
                      }),
                    }
                  : disk,
              ),
            });
          }
        }
      } catch {
        /* keep session as-is */
      } finally {
        // Allow disk autosave only after hydrate attempt finishes.
        diskReady.current = true;
      }
    })();
  }, [session.jobId]);

  const onTime = useCallback((t: number) => {
    timeRef.current = t;
    setPlayhead(t);
  }, []);

  // After auto-cuts land (or user trims), never leave the playhead in deleted time.
  useEffect(() => {
    const safe = playableTime(doc.cuts, doc.durationSec, timeRef.current);
    if (Math.abs(safe - timeRef.current) < 0.02) return;
    const v = videoRef.current;
    if (v && v.paused) {
      v.currentTime = safe;
      timeRef.current = safe;
      setPlayhead(safe);
    }
  }, [doc.cuts, doc.durationSec]);
  const now = useCallback(() => timeRef.current, []);

  const seek = (t: number, play = false, exact = false) => {
    setView("live");
    const clamped = round2(Math.max(0, Math.min(doc.durationSec, t)));
    // Timeline scrub uses exact source time; transport otherwise skips cut gaps.
    const safe = exact ? clamped : playableTime(doc.cuts, doc.durationSec, clamped);
    const v = videoRef.current;
    if (v) {
      v.currentTime = Math.max(0, safe);
      if (play) void v.play().catch(() => undefined);
    }
    setPlayhead(safe);
    timeRef.current = safe;
  };

  const doSplit = useCallback(() => {
    apply((d) => splitDocAt(d, timeRef.current, tlSel), "split");
  }, [apply, tlSel]);

  const doDelete = useCallback(() => {
    apply((d) => deleteSelection(d, tlSel, true), "delete");
    setTlSel({ kind: "main" });
  }, [apply, tlSel]);

  const doZoomKey = useCallback(() => {
    apply((d) => addZoomAt(d, timeRef.current), "zoom-k");
  }, [apply]);

  const saveVersion = () => {
    const name = `v${versions.length + 1} · ${new Date().toLocaleTimeString()}`;
    setVersions((v) => [
      ...v,
      {
        id: Math.random().toString(36).slice(2, 8),
        name,
        at: new Date().toISOString(),
        edit: structuredClone(doc),
      },
    ].slice(-12));
  };

  const saveLocal = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/editing/doc", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: session.jobId,
          edit: doc,
          input: session.input,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error || "Save failed.");
      }
      const key = JSON.stringify(doc);
      setSavedKey(key);
      setSaveFlash("Saved locally");
      onSession({
        ...sessionRef.current,
        edit: doc,
        versions,
        historyPast: hist.past.slice(-12),
        historyFuture: hist.future.slice(0, 12),
        magnet,
        timelineZoom: tlZoom,
      });
      window.setTimeout(() => setSaveFlash(null), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }, [saving, session.jobId, doc, onSession, versions, hist.past, hist.future, magnet, tlZoom]);

  /** Full restore from disk save (after you Save, or after an agent cut fix). */
  const reloadLocal = useCallback(async () => {
    if (reloading) return;
    setReloading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/editing/doc?jobId=${encodeURIComponent(session.jobId)}`,
      );
      if (!res.ok) throw new Error("Could not load local save.");
      const json = (await res.json()) as { edit?: EditDoc | null };
      if (!json.edit) throw new Error("No local save found yet — hit Save first.");
      const next = ensureDoc(json.edit);
      dispatch({ type: "replace", doc: next });
      const key = JSON.stringify(next);
      setSavedKey(key);
      setSaveFlash("Loaded save");
      onSession({
        ...sessionRef.current,
        edit: next,
        versions,
        historyPast: [],
        historyFuture: [],
        magnet,
        timelineZoom: tlZoom,
      });
      window.setTimeout(() => setSaveFlash(null), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reload failed.");
    } finally {
      setReloading(false);
    }
  }, [reloading, session.jobId, onSession, versions, magnet, tlZoom]);

  const unsaved = savedKey !== null ? docKey !== savedKey : true;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveLocal();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
        return;
      }
      if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        doZoomKey();
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        doDelete();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        doSplit();
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (!tlSel || tlSel.kind === "caption" || (tlSel.kind === "main" && tlSel.index == null)) {
          return;
        }
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const step = (e.shiftKey ? 5 : 1) / 30;
        apply(
          (d) =>
            nudgeSelection(
              d,
              tlSel,
              dir * step,
              e.altKey ? (dir < 0 ? "start" : "end") : "move",
            ),
          "nudge",
        );
        return;
      }
      if (e.key === "[") {
        e.preventDefault();
        apply((d) => trimSelectionToPlayhead(d, tlSel, "start", timeRef.current), "trim-in");
        return;
      }
      if (e.key === "]") {
        e.preventDefault();
        apply((d) => trimSelectionToPlayhead(d, tlSel, "end", timeRef.current), "trim-out");
        return;
      }
      if (e.key === "Escape") {
        setCaptionSelected(false);
        setHookSelected(false);
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        transportRef.current?.toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [apply, doDelete, doSplit, doZoomKey, saveLocal, tlSel]);

  const patchLook = (patch: Partial<CaptionLook>, key?: string) =>
    apply((d) => ({ ...d, look: { ...d.look, ...patch } }), key);

  const patchHookLook = (
    patch: Partial<{ x: number; y: number; scale: number; rotate: number }>,
    key?: string,
  ) =>
    apply(
      (d) => ({
        ...d,
        hookLook: { ...DEFAULT_HOOK_LOOK, ...(d.hookLook ?? {}), ...patch },
        layers: { ...d.layers, hook: true },
      }),
      key,
    );

  const postJson = async <T,>(url: string, body: Record<string, unknown>, fallback: string): Promise<T> => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId: session.jobId, ...body }),
    });
    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) throw new Error(json.error || fallback);
    return json;
  };

  const runExport = async (opts?: { part?: boolean }) => {
    const part = Boolean(opts?.part);
    if (part) setPartExporting(true);
    else setExporting(true);
    setError(null);
    const key = docKey;
    try {
      const t0 = timeRef.current;
      const body: Record<string, unknown> = { edit: doc };
      if (part) {
        body.rangeStart = round2(Math.max(0, t0));
        body.rangeEnd = round2(Math.min(doc.durationSec, t0 + 5));
        body.partial = true;
      }
      const json = await postJson<{ video?: RenderedVideo; partial?: boolean }>(
        "/api/editing/render",
        body,
        part ? "Part render failed." : "Export failed.",
      );
      if (!json.video) throw new Error(part ? "Part render failed." : "Export failed.");
      // Part checks must not replace the full draft MP4 or clear “Render draft”.
      if (part || json.partial) {
        onSession({
          ...sessionRef.current,
          edit: doc,
          exportedPart: json.video,
        });
        setExportFocus("part");
      } else {
        onSession({
          ...sessionRef.current,
          edit: doc,
          exported: json.video,
          exportedKey: key,
        });
        setExportFocus("full");
      }
      videoRef.current?.pause();
      setView("export");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
      setPartExporting(false);
    }
  };

  /**
   * Re-run Claude director + vision ideas from the take (no manual edit doc),
   * then render. Saves the current cut as a version first so nothing is lost.
   */
  const runAiOptimal = async () => {
    if (aiOptimal || exporting || partExporting) return;
    setAiOptimal(true);
    setError(null);
    try {
      const name = `before AI · ${new Date().toLocaleTimeString()}`;
      setVersions((v) =>
        [
          ...v,
          {
            id: Math.random().toString(36).slice(2, 8),
            name,
            at: new Date().toISOString(),
            edit: structuredClone(doc),
          },
        ].slice(-12),
      );

      const styleId = "captions" as const;
      const input = {
        ...sessionRef.current.input,
        editStyle: styleId,
        autoVisuals: false,
        elements: {
          motion: false,
          charts: false,
          callouts: false,
          behind: false,
          popups: false,
          zooms: false,
        },
      };
      const json = await postJson<{
        video?: RenderedVideo;
        edit?: EditDoc;
      }>("/api/editing/render", { styleId, input }, "AI optimal render failed.");
      if (!json.video || !json.edit) throw new Error("AI optimal render failed.");

      const next = ensureDoc(json.edit);
      dispatch({ type: "replace", doc: next });
      onSession({
        ...sessionRef.current,
        edit: next,
        exported: json.video,
        exportedKey: JSON.stringify(next),
        input: { ...sessionRef.current.input, ...input },
      });
      setExportFocus("full");
      videoRef.current?.pause();
      setView("export");
      setPanel("templates");
      seek(0, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI optimal render failed.");
    } finally {
      setAiOptimal(false);
    }
  };

  const uploadInsert = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("jobId", session.jobId);
      fd.append("video", file);
      const res = await fetch("/api/editing/asset", { method: "POST", body: fd });
      const json = (await res.json()) as {
        id?: string;
        file?: string;
        label?: string;
        kind?: "still" | "video";
        error?: string;
      };
      if (!res.ok || !json.id || !json.file) throw new Error(json.error || "Upload failed.");
      const t = round2(timeRef.current);
      const kind = json.kind === "still" || isStillInsert({ file: json.file, kind: json.kind })
        ? "still"
        : "video";
      const ins: EditInsert = {
        id: json.id,
        file: json.file,
        label: json.label || (kind === "still" ? "Photo" : "Clip"),
        start: t,
        end: round2(Math.min(doc.durationSec, t + (kind === "still" ? 2.5 : 2))),
        mode: "cutaway",
        kind,
      };
      apply((d) => ({
        ...d,
        layers: { ...d.layers, inserts: true },
        inserts: [...d.inserts, ins].sort((a, b) => a.start - b.start),
      }));
      seek(t);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const findBroll = async (hints: StockHint[], maxInserts: number): Promise<boolean> => {
    const json = await postJson<{ inserts?: EditInsert[]; moments?: StockMoment[] }>(
      "/api/editing/stock",
      { action: "plan", input: sessionRef.current.input, maxInserts, hints },
      "B-roll search failed.",
    );
    const inserts = json.inserts ?? [];
    setStockMoments((prev) => [...prev, ...(json.moments ?? [])]);
    if (!inserts.length) return false;
    apply((d) => ({
      ...d,
      layers: { ...d.layers, inserts: true },
      inserts: [
        // New clips replace anything they would overlap.
        ...d.inserts.filter((x) => !inserts.some((n) => n.start < x.end && x.start < n.end)),
        ...inserts,
      ].sort((a, b) => a.start - b.start),
    }));
    seek(inserts[0]!.start, true);
    return true;
  };

  const findBrollForTake = async () => {
    setFinding(true);
    setError(null);
    try {
      const hints: StockHint[] = (sessionRef.current.ideas?.beats ?? [])
        .filter((b) => b.broll)
        .map((b) => ({ start: b.start + 0.3, end: Math.min(b.end, b.start + 2.8), query: b.broll }));
      const ok = await findBroll(hints, 4);
      if (!ok) setError("No stock results were good enough to use. Try a manual search below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "B-roll search failed.");
    } finally {
      setFinding(false);
    }
  };

  const suggestGrade = async () => {
    setSuggesting(true);
    setError(null);
    try {
      const json = await postJson<{ grade?: GradeSuggestion }>(
        "/api/editing/grade",
        {},
        "Auto grade failed.",
      );
      if (!json.grade) throw new Error("Auto grade failed.");
      const g = json.grade;
      setGradeIdea(g);
      apply((d) => ({ ...d, grade: g.look, adjust: { ...d.adjust, ...g.adjust } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto grade failed.");
    } finally {
      setSuggesting(false);
    }
  };

  const sel = selected != null ? doc.words[selected] : undefined;
  const selCut = sel ? isWordCut(doc.cuts, sel) : false;

  const toggleEmphasis = (i: number) =>
    apply((d) => ({
      ...d,
      emphasis: d.emphasis.includes(i)
        ? d.emphasis.filter((x) => x !== i)
        : [...d.emphasis, i].sort((a, b) => a - b),
    }));

  const toggleCut = (i: number) =>
    apply((d) => {
      const range = wordCutRange(d.words, i, d.durationSec);
      const cut = isWordCut(d.cuts, d.words[i]!);
      return {
        ...d,
        cuts: normalizeRanges(
          cut ? subtractRange(d.cuts, range) : [...d.cuts, range],
          d.durationSec,
        ),
      };
    });

  /** Hide from captions only — keeps audio length so the take stays one fluid piece. */
  const toggleCaptionHide = (i: number) =>
    apply((d) => {
      const hide = d.captionHide ?? [];
      return {
        ...d,
        captionHide: hide.includes(i)
          ? hide.filter((x) => x !== i)
          : [...hide, i].sort((a, b) => a - b),
      };
    });

  const setLayer = (k: keyof EditLayers, v: boolean) =>
    apply((d) => ({ ...d, layers: { ...d.layers, [k]: v } }));

  const panels: { id: PanelId; label: string; icon: ReactNode; count?: number }[] = [
    { id: "templates", label: "Templates", icon: <LayoutTemplate className="size-3.5" /> },
    { id: "text", label: "Text", icon: <Type className="size-3.5" /> },
    { id: "captions", label: "Captions", icon: <Captions className="size-3.5" /> },
    {
      id: "hooks",
      label: "Hooks",
      icon: <MessageSquareQuote className="size-3.5" />,
      count: doc.hookTitle.trim() ? 1 : 0,
    },
    { id: "broll", label: "B-roll", icon: <Film className="size-3.5" />, count: doc.inserts.length },
    {
      id: "timing",
      label: "Timing",
      icon: <Timer className="size-3.5" />,
      count: doc.cuts.length,
    },
    { id: "music", label: "Music", icon: <Music2 className="size-3.5" /> },
    { id: "thumbnail", label: "Thumbnail", icon: <ImageIcon className="size-3.5" /> },
    { id: "color", label: "Colour", icon: <Palette className="size-3.5" /> },
  ];

  const selPopup =
    tlSel?.kind === "popup"
      ? doc.popups[tlSel.index]
      : selGraphic != null
        ? doc.popups[selGraphic]
        : undefined;
  const activeCalloutIndex =
    tlSel?.kind === "callout" ? tlSel.index : selCallout != null ? selCallout : null;
  const selCalloutItem =
    activeCalloutIndex != null ? doc.callouts[activeCalloutIndex] : undefined;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/tools/editing"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-3.5" />
              New Upload
            </Link>
            <Link
              href="/tools/editing/saves"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              My Saves
            </Link>
          </div>
          <h1 className="flex items-center gap-2 text-xl tracking-tight sm:text-2xl">
            <Clapperboard className="size-5 opacity-70" aria-hidden />
            Editor
          </h1>
          <p className="text-xs text-muted-foreground">
            {outDur.toFixed(1)}s ·{" "}
            {doc.output.height === 3840 ? "4K" : doc.output.height === 2560 ? "1440p" : "1080p"}
            {" · "}
            {STYLE_TEMPLATES.find((t) => t.id === matchingStyleTemplate(doc))?.label ??
              "Custom style"}
            {setupReady === false ? " · setup incomplete" : ""}
          </p>
        </div>
        <div className="-mx-1 flex max-w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => dispatch({ type: "undo" })}
            disabled={!hist.past.length}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-foreground disabled:opacity-40"
            aria-label="Undo"
            title="Undo"
          >
            <Undo2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "redo" })}
            disabled={!hist.future.length}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-foreground disabled:opacity-40"
            aria-label="Redo"
            title="Redo"
          >
            <Redo2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={doSplit}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-foreground"
            aria-label="Clip at playhead"
            title="Clip at playhead (⌘B) — then drag the edges"
          >
            <Scissors className="size-4" />
          </button>
          <button
            type="button"
            onClick={doDelete}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-foreground"
            aria-label="Delete"
            title="Delete selection"
          >
            <Trash2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setMagnet((m) => !m)}
            className={cn(
              "inline-flex size-9 shrink-0 items-center justify-center rounded-full border",
              magnet
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
            aria-label="Magnet snap"
            title="Magnet snap"
          >
            <Magnet className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowTimeline((v) => !v)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-2 text-xs font-medium sm:px-3",
              showTimeline
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
            aria-pressed={showTimeline}
            aria-label="Toggle timeline"
            title="Show or hide timeline"
          >
            <PanelRight className="size-3.5" />
            <span className="hidden min-[400px]:inline">Timeline</span>
          </button>
          {showTimeline ? (
            <label className="flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-1.5 text-[11px] text-muted-foreground">
              Zoom
              <input
                type="range"
                min={36}
                max={160}
                value={tlZoom}
                onChange={(e) => setTlZoom(Number(e.target.value))}
                className="w-16 accent-foreground sm:w-20"
              />
            </label>
          ) : null}
          <button
            type="button"
            onClick={() => void saveLocal()}
            disabled={saving || (!unsaved && savedKey !== null)}
            className={cn(
              "hidden shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium disabled:opacity-50 md:inline-flex",
              unsaved || savedKey === null
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted/40",
            )}
            title="Save edit locally to disk (⌘S). Keeps cuts, graphics, and B-roll so reloads don’t wipe your pass."
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Save className="size-3.5" aria-hidden />
            )}
            {saving ? "Saving…" : saveFlash ? saveFlash : unsaved || savedKey === null ? "Save" : "Saved"}
          </button>
          <button
            type="button"
            onClick={() => void reloadLocal()}
            disabled={reloading || saving}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-50 sm:px-3"
            title="Reload the last local Save from disk (full edit — cuts, graphics, B-roll)"
          >
            {reloading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden />
            )}
            <span className="hidden min-[400px]:inline">{reloading ? "Loading…" : "Reload"}</span>
          </button>
          <button
            type="button"
            onClick={saveVersion}
            className="hidden shrink-0 rounded-full border border-border px-3 py-2 text-xs font-medium hover:bg-muted/40 sm:inline-flex"
            title="Save named checkpoint in this session"
          >
            Version
          </button>
          <button
            type="button"
            onClick={() => void runAiOptimal()}
            disabled={aiOptimal || exporting || partExporting}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-2 text-xs font-medium disabled:opacity-40 sm:px-3",
              aiOptimal
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-muted/40",
            )}
            title="Claude rebuilds the cut + graphics for the strongest take, then renders. Current edit is saved as a version first."
          >
            {aiOptimal ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Wand2 className="size-3.5" aria-hidden />
            )}
            <span className="hidden min-[420px]:inline">{aiOptimal ? "AI building…" : "AI optimal"}</span>
          </button>
          <button
            type="button"
            onClick={() => void runExport({ part: true })}
            disabled={partExporting || exporting || aiOptimal}
            className="hidden shrink-0 rounded-full border border-border px-3 py-2 text-xs font-medium hover:bg-muted/40 disabled:opacity-40 sm:inline-flex"
            title="Render a 5s check from the playhead (separate file — does not replace the full draft)"
          >
            {partExporting ? "Rendering part…" : "Render part"}
          </button>
          {session.exportedPart ? (
            <a
              href={downloadHref(session.exportedPart.videoUrl)}
              className="hidden shrink-0 rounded-full border border-border px-3 py-2 text-xs font-medium hover:bg-muted/40 sm:inline-flex"
              title="Download the last 5s part check"
              onClick={() => setExportFocus("part")}
            >
              <Download className="mr-1 inline size-3.5" aria-hidden />
              Part MP4
            </a>
          ) : null}
          {/* Always keep full export visible — never swap it away for Download-only after a part check. */}
          <button
            type="button"
            onClick={() => void runExport()}
            disabled={exporting || partExporting || aiOptimal}
            className={cn(buttonVariants({ size: "sm" }), "hidden shrink-0 rounded-full md:inline-flex")}
            title="Render the full take to MP4"
          >
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Clapperboard className="size-3.5" aria-hidden />
            )}
            {exporting ? "Exporting…" : dirty || !session.exported ? "Render full" : "Re-render full"}
          </button>
          {session.exported ? (
            <a
              href={downloadHref(session.exported.videoUrl)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-2 text-xs font-medium hover:bg-muted/40 sm:px-3"
              title="Download the last full draft MP4"
              onClick={() => setExportFocus("full")}
            >
              <Download className="size-3.5" aria-hidden />
              <span className="hidden min-[400px]:inline">Full MP4</span>
            </a>
          ) : null}
        </div>
      </div>

      {versions.length ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Versions</span>
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => dispatch({ type: "replace", doc: ensureDoc(v.edit) })}
              className="rounded-full border border-border px-2.5 py-1 hover:bg-muted/40"
            >
              {v.name}
            </button>
          ))}
        </div>
      ) : null}

      {dirty && session.exported ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Changes are not in the full MP4 yet. Hit <span className="font-medium">Render full</span> to update it.
          {hasBehindCallouts(doc) ? " Behind-head callouts make export slower." : ""}
        </p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div
        className={cn(
          "grid items-start gap-3 sm:gap-4",
          showTimeline
            ? "lg:grid-cols-[minmax(260px,380px)_minmax(0,1fr)] lg:gap-5"
            : "lg:grid-cols-[minmax(280px,400px)_minmax(0,1fr)] lg:gap-6",
        )}
      >
        <div
          className={cn(
            "rounded-2xl border border-border bg-[radial-gradient(ellipse_at_top,rgba(0,0,0,0.04),transparent_55%)] p-2 sm:rounded-3xl sm:p-3 dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.04),transparent_55%)]",
            // Keep a compact preview in view while scrolling panels on phones.
            "sticky top-14 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 lg:bg-transparent lg:backdrop-blur-none",
            showTimeline ? "w-full lg:sticky lg:top-20" : "lg:sticky lg:top-20",
          )}
        >
          <Player
            doc={doc}
            plan={plan}
            videoRef={videoRef}
            transportRef={transportRef}
            previewUrl={session.previewUrl}
            exported={
              exportFocus === "part" && session.exportedPart
                ? session.exportedPart
                : session.exported ?? session.exportedPart
            }
            exportLabel={
              exportFocus === "part" && session.exportedPart
                ? "Part · 5s"
                : session.exported
                  ? "Full draft"
                  : session.exportedPart
                    ? "Part · 5s"
                    : undefined
            }
            canViewExport={Boolean(session.exported || session.exportedPart)}
            view={view}
            onView={setView}
            onActiveWord={setActiveWord}
            onTime={onTime}
            jobId={session.jobId}
            handle={
              !captionSelected && !hookSelected && selCalloutItem
                ? null
                : !captionSelected && !hookSelected && selPopup
                  ? {
                      x: selPopup.x ?? 0.5,
                      y: selPopup.y ?? 0.3,
                      start: selPopup.start,
                      end: selPopup.end,
                    }
                  : null
            }
            onHandleMove={(x, y) => {
              const i = tlSel?.kind === "popup" ? tlSel.index : selGraphic;
              if (i == null) return;
              apply(
                (d) => ({ ...d, popups: d.popups.map((p, k) => (k === i ? { ...p, x, y } : p)) }),
                `g-drag-${i}`,
              );
            }}
            captionSelected={captionSelected}
            onCaptionSelect={() => {
              setCaptionSelected(true);
              setHookSelected(false);
              setSelGraphic(null);
              setSelCallout(null);
              setPanel("text");
            }}
            onCaptionDeselect={() => setCaptionSelected(false)}
            onCaptionTransform={(patch, key) => patchLook(patch, key)}
            hookSelected={hookSelected}
            onHookSelect={() => {
              setHookSelected(true);
              setCaptionSelected(false);
              setSelGraphic(null);
              setSelCallout(null);
              setPanel("hooks");
            }}
            onHookDeselect={() => setHookSelected(false)}
            onHookTransform={(patch, key) => patchHookLook(patch, key)}
            calloutSelected={selCallout != null}
            calloutTransform={
              selCalloutItem
                ? {
                    x: selCalloutItem.x ?? 0.5,
                    y: selCalloutItem.y ?? 0.4,
                    scale: selCalloutItem.scale ?? 1,
                    rotate: selCalloutItem.rotate ?? 0,
                    start: selCalloutItem.start,
                    end: selCalloutItem.end,
                  }
                : null
            }
            onCalloutSelect={() => {
              setCaptionSelected(false);
              setHookSelected(false);
            }}
            onCalloutDeselect={() => setSelCallout(null)}
            onCalloutTransform={(patch, key) => {
              if (activeCalloutIndex == null) return;
              apply(
                (d) => ({
                  ...d,
                  callouts: d.callouts.map((c, k) =>
                    k === activeCalloutIndex
                      ? {
                          ...c,
                          ...(patch.x != null ? { x: patch.x } : {}),
                          ...(patch.y != null ? { y: patch.y } : {}),
                          ...(patch.scale != null
                            ? { scale: Math.max(0.55, Math.min(1.85, patch.scale)) }
                            : {}),
                          ...(patch.rotate != null
                            ? { rotate: Math.max(-40, Math.min(40, patch.rotate)) }
                            : {}),
                        }
                      : c,
                  ),
                }),
                key ?? `callout-xf-${activeCalloutIndex}`,
              );
            }}
          />
        </div>

        {showTimeline ? (
          <div className="min-w-0 self-start">
            <NleTimeline
              doc={doc}
              t={playhead}
              onSeek={seek}
              selection={tlSel}
              onSelect={(s) => {
                setTlSel(s);
                if (s?.kind === "popup") {
                  setSelGraphic(s.index);
                  setSelCallout(null);
                } else if (s?.kind === "callout") {
                  setSelCallout(s.index);
                  setSelGraphic(null);
                }
              }}
              magnet={magnet}
              zoom={tlZoom}
              onChange={apply}
            />
          </div>
        ) : (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm sm:rounded-3xl">
          <div className="flex gap-1 overflow-x-auto overscroll-x-contain border-b border-border bg-muted/20 p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {panels.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.label}
                onClick={() => setPanel(p.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm transition-colors sm:px-3",
                  panel === p.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {p.icon}
                <span className="hidden min-[380px]:inline">{p.label}</span>
                {p.count ? (
                  <span className="font-mono text-[10px] opacity-70">{p.count}</span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="p-3 sm:p-4 md:p-5">
            {panel === "templates" ? (
              <StylesPanel
                doc={doc}
                apply={apply}
                seek={seek}
                jobId={session.jobId}
                previewUrl={session.previewUrl}
              />
            ) : null}

            {panel === "text" ? <TextPanel doc={doc} apply={apply} /> : null}

            {panel === "captions" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Hide = invisible beat (neighbors don’t stretch). Cut = jump-cut the take.
                  </p>
                  <Toggle
                    label="Show Captions"
                    on={doc.layers.captions}
                    onChange={(v) => setLayer("captions", v)}
                  />
                </div>
                {sel && selected != null ? (
                  <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground" title="Player time">
                        {fmt(mapToOutput(keptRanges(doc.cuts, doc.durationSec), sel.start))}
                      </span>
                      <input
                        value={sel.word}
                        onChange={(e) => {
                          const value = e.target.value;
                          apply(
                            (d) => ({
                              ...d,
                              words: d.words.map((w, k) =>
                                k === selected ? { ...w, word: value } : w,
                              ),
                            }),
                            `word-${selected}`,
                          );
                        }}
                        className="min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm font-medium"
                        aria-label="Word text"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <SmallBtn
                        active={doc.emphasis.includes(selected)}
                        onClick={() => toggleEmphasis(selected)}
                      >
                        <Star className="size-3" /> Highlight
                      </SmallBtn>
                      <SmallBtn
                        active={(doc.captionHide ?? []).includes(selected)}
                        onClick={() => toggleCaptionHide(selected)}
                        title="Hide from captions — keeps length and audio"
                      >
                        <EyeOff className="size-3" />{" "}
                        {(doc.captionHide ?? []).includes(selected) ? "Show Caption" : "Hide Caption"}
                      </SmallBtn>
                      <SmallBtn
                        active={selCut}
                        tone="danger"
                        onClick={() => toggleCut(selected)}
                      >
                        <Scissors className="size-3" /> {selCut ? "Restore" : "Cut Word"}
                      </SmallBtn>
                    </div>
                  </div>
                ) : null}
                <div className="flex max-h-[48dvh] flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {doc.words.map((w, i) => {
                    const cut = isWordCut(doc.cuts, w);
                    const emph = doc.emphasis.includes(i);
                    const hidden = (doc.captionHide ?? []).includes(i);
                    return (
                      <button
                        key={`${i}-${w.start}`}
                        type="button"
                        onClick={() => {
                          setSelected(i);
                          seek(w.start);
                        }}
                        className={cn(
                          "relative rounded-md border px-2 py-1 text-sm transition-colors",
                          selected === i
                            ? "border-primary ring-2 ring-primary/20"
                            : "border-transparent",
                          activeWord === i && !cut
                            ? "bg-primary text-primary-foreground"
                            : emph
                              ? "bg-yellow-300/70 text-black"
                              : "bg-muted/50 hover:bg-muted",
                          cut && "bg-red-500/10 text-red-500/70 line-through",
                          hidden && !cut && "opacity-40 line-through decoration-muted-foreground/60",
                        )}
                      >
                        {w.word || "·"}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {panel === "hooks" ? <HooksPanel doc={doc} apply={apply} seek={seek} /> : null}

            {panel === "broll" ? (
              <BrollPanel
                doc={doc}
                apply={apply}
                seek={seek}
                now={now}
                jobId={session.jobId}
                moments={stockMoments}
                finding={finding}
                onFind={() => void findBrollForTake()}
                onUpload={(file) => void uploadInsert(file)}
                uploading={uploading}
                onError={setError}
              />
            ) : null}

            {panel === "timing" ? (
              <div className="space-y-4">
                <SectionTitle hint="Only long dead air, false starts, and useless head/tail — not breath pauses.">
                  Cuts
                </SectionTitle>
                <div className="flex flex-wrap gap-1.5">
                  <SmallBtn
                    onClick={() =>
                      apply((d) =>
                        rescueOverlaysFromCuts({
                          ...d,
                          cuts: normalizeRanges(
                            silenceCuts(
                              d.words,
                              d.durationSec,
                              cutOptsForPacing(session.input?.pacing ?? "smooth"),
                            ),
                            d.durationSec,
                          ),
                        }),
                      )
                    }
                    title="Replace cuts with common-sense removals only (long dead air, head/tail, false starts)"
                  >
                    <Wand2 className="size-3" /> Smart cuts
                  </SmallBtn>
                  <SmallBtn
                    onClick={() => {
                      const t = timeRef.current;
                      apply((d) => ({
                        ...d,
                        cuts: normalizeRanges([...d.cuts, { start: 0, end: t }], d.durationSec),
                      }));
                    }}
                  >
                    Trim Start
                  </SmallBtn>
                  <SmallBtn
                    onClick={() => {
                      const t = timeRef.current;
                      apply((d) => ({
                        ...d,
                        cuts: normalizeRanges(
                          [...d.cuts, { start: t, end: d.durationSec }],
                          d.durationSec,
                        ),
                      }));
                    }}
                  >
                    Trim End
                  </SmallBtn>
                  <SmallBtn
                    onClick={() => apply((d) => ({ ...d, cuts: [] }))}
                    disabled={!doc.cuts.length}
                  >
                    Clear Cuts
                  </SmallBtn>
                </div>
                <p className="text-sm">
                  Output · <span className="font-medium">{outDur.toFixed(1)}s</span>{" "}
                  <span className="text-muted-foreground">of {doc.durationSec.toFixed(1)}s</span>
                </p>
                <ul className="space-y-2">
                  {doc.cuts.map((c, i) => (
                    <li
                      key={`${c.start}-${c.end}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <button
                        type="button"
                        onClick={() => seek(Math.max(0, c.start - 1))}
                        className="font-mono text-xs tabular-nums hover:underline"
                        title="Source range removed from the cut"
                      >
                        src {fmt(c.start)} → {fmt(c.end)}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          apply((d) => ({ ...d, cuts: d.cuts.filter((_, k) => k !== i) }))
                        }
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {panel === "color" ? (
              <ColorPanel
                doc={doc}
                apply={apply}
                jobId={session.jobId}
                frameT={colorFrameT}
                suggestion={gradeIdea}
                suggesting={suggesting}
                onSuggest={() => void suggestGrade()}
              />
            ) : null}

            {panel === "music" ? <MusicPanel doc={doc} apply={apply} /> : null}

            {panel === "thumbnail" ? (
              <ThumbnailPanel
                jobId={session.jobId}
                now={now}
                seek={(time) => seek(time, true)}
                durationSec={doc.durationSec}
                defaultTitle={doc.hookTitle || undefined}
                inserts={doc.inserts}
                defaultGrade={doc.grade}
              />
            ) : null}
          </div>
        </div>
        )}
      </div>

      <p className="hidden text-xs text-muted-foreground md:block">
        Space play · ⌘B clip at playhead · drag edges to trim video or audio · drag a clip to move it ·
        ←→ nudge 1 frame (shift = 5, option trims the edge) · [ ] trim to playhead · Delete removes the
        selection · magnet snaps to words
      </p>

      {/* Mobile primary actions — always in thumb reach */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur touch-manipulation md:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <button
            type="button"
            onClick={() => transportRef.current?.toggle()}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
            aria-label="Play or pause"
          >
            <Play className="size-4 translate-x-px" fill="currentColor" />
          </button>
          <button
            type="button"
            onClick={() => void saveLocal()}
            disabled={saving || (!unsaved && savedKey !== null)}
            className={cn(
              "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-medium disabled:opacity-50",
              unsaved || savedKey === null
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground",
            )}
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Save className="size-3.5" aria-hidden />
            )}
            {saving ? "Saving…" : saveFlash ? saveFlash : unsaved || savedKey === null ? "Save" : "Saved"}
          </button>
          <button
            type="button"
            onClick={() => void runExport()}
            disabled={exporting || partExporting || aiOptimal}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-3 text-sm font-medium text-white disabled:opacity-40"
          >
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Clapperboard className="size-3.5" aria-hidden />
            )}
            {exporting ? "Exporting…" : session.exported ? "Re-render" : "Render"}
          </button>
        </div>
      </div>
    </div>
  );
}

type JobRow = {
  jobId: string;
  updatedAt: string;
  kept: boolean;
  hasExport: boolean;
  label: string;
  durationSec: number | null;
};

export function EditingEditor() {
  const search = useSearchParams();
  const jobFromUrl = search.get("jobId");
  const [session, setSession] = useState<EditingSession | null>(null);
  const [missing, setMissing] = useState(false);
  const [recent, setRecent] = useState<JobRow[]>([]);
  const [opening, setOpening] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const openJob = useCallback(async (jobId: string) => {
    setOpening(true);
    setBootError(null);
    try {
      const res = await fetch(`/api/editing/jobs?jobId=${encodeURIComponent(jobId)}`);
      const json = (await res.json()) as {
        session?: EditingSession;
        error?: string;
      };
      if (!res.ok || !json.session) {
        throw new Error(json.error || "Could not open that project.");
      }
      const next = withLivePreview({
        ...json.session,
        edit: ensureDoc(json.session.edit),
      });
      saveEditingSession(next);
      setSession(next);
      setMissing(false);
    } catch (e) {
      setBootError(e instanceof Error ? e.message : "Could not open project.");
      setMissing(true);
    } finally {
      setOpening(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(async () => {
      if (jobFromUrl) {
        await openJob(jobFromUrl);
        return;
      }
      const loaded = loadEditingSession();
      if (loaded) {
        // Confirm the job is still on disk; if not, fall through to recent list.
        try {
          const ping = await fetch(
            `/api/editing/doc?jobId=${encodeURIComponent(loaded.jobId)}`,
          );
          if (ping.ok) {
            if (!cancelled) {
              setSession(
                withLivePreview({ ...loaded, edit: ensureDoc(loaded.edit) }),
              );
            }
            return;
          }
        } catch {
          /* list recent */
        }
      }
      try {
        const res = await fetch("/api/editing/jobs");
        const json = (await res.json()) as { jobs?: JobRow[] };
        if (!cancelled) setRecent(json.jobs ?? []);
      } catch {
        if (!cancelled) setRecent([]);
      }
      if (!cancelled) setMissing(true);
    });
    return () => {
      cancelled = true;
    };
  }, [jobFromUrl, openJob]);

  const onSession = useCallback((next: EditingSession) => {
    const live = withLivePreview(next);
    setSession(live);
    saveEditingSession(live);
  }, []);

  if (opening) {
    return (
      <div className="py-20 text-center text-sm text-muted-foreground">
        Opening saved project…
      </div>
    );
  }

  if (missing) {
    return (
      <div className="mx-auto max-w-lg space-y-5 py-16 text-center">
        <Clapperboard className="mx-auto size-8 text-muted-foreground" />
        <h1 className="text-2xl tracking-tight">
          {recent.length ? "Open a saved edit" : "Nothing to edit yet"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {recent.length
            ? "Saved projects stay on this machine for about 30 days after you Save or Export."
            : "Upload a take to start editing. Hit Save so you can reopen it later."}
        </p>
        {bootError ? <p className="text-sm text-destructive">{bootError}</p> : null}
        {recent.length ? (
          <ul className="space-y-2 text-left">
            {recent.map((j) => (
              <li key={j.jobId}>
                <button
                  type="button"
                  onClick={() => void openJob(j.jobId)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left hover:border-primary/30"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{j.label}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(j.updatedAt).toLocaleString()}
                      {j.hasExport ? " · exported" : ""}
                      {j.durationSec != null ? ` · ${Math.round(j.durationSec)}s` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-sky-600 dark:text-sky-400">
                    Open
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2">
          <Link
            href="/tools/editing/saves"
            className={cn(buttonVariants({ size: "sm", variant: "outline" }), "rounded-full")}
          >
            My Saves
          </Link>
          <Link href="/tools/editing" className={cn(buttonVariants({ size: "sm" }), "rounded-full")}>
            Upload A Take
          </Link>
        </div>
      </div>
    );
  }

  if (!session) {
    return <div className="py-20 text-center text-sm text-muted-foreground">Loading editor…</div>;
  }

  return <Editor session={session} onSession={onSession} />;
}
