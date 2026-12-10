"use client";

import {
  Check,
  ChevronDown,
  Clapperboard,
  Dices,
  Film,
  GalleryVerticalEnd,
  Images,
  Loader2,
  Minus,
  Music2,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  blastPackToClipGenImport,
  tryParseClipBlastPack,
  type ClipBlastPack,
} from "@/lib/clip-blast-pack";
import {
  CLIP_GEN_BATCH_MAX,
  CLIP_GEN_BATCH_PRESET_MAX,
  CLIP_GEN_BATCH_PRESETS,
  CLIP_GEN_BROLL_MAX,
  CLIP_GEN_STYLES,
  clampClipCount,
  clampClipDuration,
  isClipGenBatchPreset,
  clearClipGenImport,
  formatViralPostsForClipGen,
  loadClipGenImport,
  assignDistinctClipGenStyles,
  randomClipGenStyleId,
  type ClipGenBrollMode,
  type ClipGenCaptionDesign,
  type ClipGenImportPayload,
  type ClipGenJobTag,
  type ClipGenPlannedClip,
  type ClipGenStyleId,
  type ClipGenStyleMode,
} from "@/lib/clip-gen-shared";
import {
  FEATURED_STYLE_TEMPLATE_IDS,
  FEATURED_STYLE_TEMPLATE_ID_SET,
  STYLE_TEMPLATES,
} from "@/lib/edit-style-templates";
import {
  buildStickyScriptSvg,
  captionDesignFromStyle,
  clampStickyScale,
  clampStickyX,
  clampStickyY,
  CLIP_GEN_PREVIEW_STICKY,
  stickyTransformForPreview,
} from "@/lib/clip-gen-sticky-svg";
import {
  CLIP_GEN_NICHE_PRESETS,
  type ClipGenNichePreset,
} from "@/lib/clip-gen-niches";
import { VIRAL_BEDS } from "@/lib/edit-music-catalog";
import {
  nicheIconForLabel,
  nicheMarkUrlForLabel,
} from "@/lib/niche-icons";
import {
  normalizeViralScriptsResult,
  VIRAL_SCRIPTS_RESULT_KEY,
} from "@/lib/viral-scripts";
import { VIRAL_SCRIPTS_PROGRESS_KEY } from "@/lib/viral-scripts-progressive";
import { cn } from "@/lib/utils";

const isDev = process.env.NODE_ENV === "development";

/** Default visible caption templates - rest behind “View more”. */
const CLIP_GEN_FEATURED_STYLE_IDS = FEATURED_STYLE_TEMPLATE_IDS;
const CLIP_GEN_FEATURED_STYLE_ID_SET = FEATURED_STYLE_TEMPLATE_ID_SET;

type CustomMusicTrack = { id: string; name: string; file: File };

const CUSTOM_MUSIC_ACCEPT =
  "audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/x-m4a,audio/ogg,audio/webm,.mp3,.wav,.m4a,.aac,.ogg,.webm";
const CUSTOM_MUSIC_MAX_BYTES = 40 * 1024 * 1024;

function isAudioFile(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("audio/")) return true;
  return /\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(file.name);
}

function customMusicValue(id: string): string {
  return `custom:${id}`;
}

function parseCustomMusicId(value: string): string | null {
  return value.startsWith("custom:") ? value.slice("custom:".length) : null;
}

function astryxMusicValue(id: string): string {
  return `astryx:${id}`;
}

function parseAstryxMusicId(value: string): string | null {
  if (value === "astryx") return null;
  return value.startsWith("astryx:") ? value.slice("astryx:".length) : null;
}

type AstryxTrackOption = { id: string; name: string };

type PackSource = "upload" | "mriliquid" | "luxury" | "found";
type MachineStep = "brief" | "queue";

type PackPreview = {
  pack: string;
  label: string;
  total: number;
  findId?: string;
  queries?: string[];
  sample: { code: string; thumb: string | null; video?: string | null }[];
};

const LOCAL_PACK_BUTTONS: {
  id: Exclude<PackSource, "upload" | "found">;
  label: string;
}[] = [
  { id: "mriliquid", label: "Pack · @mr.iliquid" },
  { id: "luxury", label: "Pack · @Luxury" },
];

/** Collapsed pack / upload thumbs; 8th slot is the View all card. */
const PACK_PREVIEW_COLLAPSED = 7;

const BROLL_THUMB_GRID =
  "grid grid-cols-3 gap-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4";

const JOB_LABEL: Record<ClipGenJobTag, string> = {
  reach: "Reach",
  trust: "Trust",
  proof: "Proof",
  desire: "Desire",
};

function loadViralScriptsFallback(): ClipGenImportPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const progressive = sessionStorage.getItem(VIRAL_SCRIPTS_PROGRESS_KEY);
    if (progressive) {
      const parsed = JSON.parse(progressive) as {
        form?: {
          contentGoal?: string;
          niche?: string;
          audience?: string;
          businessName?: string;
        };
        result?: unknown;
      };
      const result = normalizeViralScriptsResult(parsed?.result);
      if (result?.platformPosts?.length) {
        return {
          goal: parsed.form?.contentGoal || "",
          niche: parsed.form?.niche,
          audience: parsed.form?.audience,
          businessName: parsed.form?.businessName,
          contentGoal: parsed.form?.contentGoal,
          posts: result.platformPosts,
          clipCount: Math.min(
            CLIP_GEN_BATCH_MAX,
            Math.max(6, result.platformPosts.length),
          ),
        };
      }
    }
    const legacy = sessionStorage.getItem(VIRAL_SCRIPTS_RESULT_KEY);
    if (!legacy) return null;
    const parsed = JSON.parse(legacy) as {
      form?: ClipGenImportPayload;
      result?: unknown;
    };
    const result = normalizeViralScriptsResult(parsed?.result ?? parsed);
    if (!result?.platformPosts?.length) return null;
    return {
      goal: parsed.form?.contentGoal || "",
      niche: parsed.form?.niche,
      audience: parsed.form?.audience,
      businessName: parsed.form?.businessName,
      posts: result.platformPosts,
      clipCount: Math.min(
        CLIP_GEN_BATCH_MAX,
        Math.max(6, result.platformPosts.length),
      ),
    };
  } catch {
    return null;
  }
}

const PLAN_STAGES = [
  { at: 0, label: "Reading source" },
  { at: 18, label: "Cutting to useful lines" },
  { at: 42, label: "Assigning jobs & lengths" },
  { at: 68, label: "Writing sticky mid text" },
  { at: 88, label: "Assembling visual queue" },
] as const;

const BUILDING_QUEUE_IMAGES = [
  "/assets/building-queue/building-queue-01.jpg",
  "/assets/building-queue/building-queue-02.jpg",
  "/assets/building-queue/building-queue-03.jpg",
  "/assets/building-queue/building-queue-04.jpg",
  "/assets/building-queue/building-queue-05.jpg",
] as const;

type BuildingQueueImage = (typeof BUILDING_QUEUE_IMAGES)[number];

const QUEUE_FADE_MS = 1100;
const QUEUE_HOLD_MS = 4200;

const shuffleQueueImages = <T,>(items: readonly T[]): T[] => {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

const queueSequencesEqual = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

const nextBuildingQueueSequence = (
  previous: readonly string[],
  lastShown: string | null,
): BuildingQueueImage[] => {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const candidate = shuffleQueueImages(BUILDING_QUEUE_IMAGES);
    const sameOrder = queueSequencesEqual(candidate, previous);
    const seamsSame = lastShown !== null && candidate[0] === lastShown;
    if (!sameOrder && !seamsSame) return candidate;
  }
  const rotated: BuildingQueueImage[] = [
    ...BUILDING_QUEUE_IMAGES.slice(1),
    BUILDING_QUEUE_IMAGES[0],
  ];
  if (lastShown && rotated[0] === lastShown) {
    return [...rotated.slice(1), rotated[0]];
  }
  return rotated;
};

/** Right-rail atmosphere while the queue plans - reshuffles after each full pass. */
function BuildingQueueVisual({ className }: { className?: string }) {
  const [playlist, setPlaylist] = useState(() => ({
    sequence: shuffleQueueImages(BUILDING_QUEUE_IMAGES),
    step: 0,
  }));

  useEffect(() => {
    const id = window.setInterval(() => {
      setPlaylist((prev) => {
        if (prev.step + 1 < prev.sequence.length) {
          return { ...prev, step: prev.step + 1 };
        }
        const lastShown = prev.sequence[prev.sequence.length - 1] ?? null;
        return {
          sequence: nextBuildingQueueSequence(prev.sequence, lastShown),
          step: 0,
        };
      });
    }, QUEUE_HOLD_MS);
    return () => window.clearInterval(id);
  }, []);

  const current = playlist.sequence[playlist.step] ?? BUILDING_QUEUE_IMAGES[0];

  return (
    <div
      className={cn("relative isolate overflow-hidden bg-black", className)}
      aria-hidden
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current}
        alt=""
        className="block h-full w-full object-cover opacity-0"
      />
      {BUILDING_QUEUE_IMAGES.map((src) => {
        const active = src === current;
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-opacity ease-in-out"
            style={{
              opacity: active ? 1 : 0,
              transitionDuration: `${QUEUE_FADE_MS}ms`,
              zIndex: active ? 2 : 1,
            }}
          />
        );
      })}
      <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-black/50 via-transparent to-black/25" />
      <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
        {playlist.sequence.map((src, i) => (
          <span
            key={`${src}-${i}`}
            className={cn(
              "h-1.5 rounded-full transition-all duration-500",
              i === playlist.step ? "w-5 bg-white" : "w-1.5 bg-white/35",
            )}
          />
        ))}
      </div>
    </div>
  );
}

function PlanProgressScreen({
  clipCount,
  goal,
  progress,
}: {
  clipCount: number;
  goal: string;
  progress: number;
}) {
  const stage =
    [...PLAN_STAGES].reverse().find((s) => progress >= s.at) ?? PLAN_STAGES[0]!;
  const pct = Math.min(100, Math.max(4, Math.round(progress)));

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
      {/* Left: status */}
      <div className="relative flex flex-col justify-center gap-8 overflow-y-auto border-b border-border px-6 py-10 sm:px-8 lg:border-r lg:border-b-0 lg:px-10">
        <div className="space-y-3">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-black/8 bg-white/80 px-2.5 py-1 text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase shadow-sm dark:border-white/10 dark:bg-white/10">
            <GalleryVerticalEnd className="size-3 opacity-70" aria-hidden />
            Building queue
          </p>
          <h2 className="text-2xl font-light tracking-tight md:text-3xl">
            Planning {clipCount} piece{clipCount === 1 ? "" : "s"} of content
          </h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            {goal.trim()
              ? goal.trim().slice(0, 120)
              : "Claude is dissecting your source into sticky mid-screen punches."}
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <span>{stage.label}</span>
            <span className="font-mono normal-case tabular-nums">{pct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted/80 ring-1 ring-border/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary via-foreground to-primary/80 transition-[width] duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2">
          {PLAN_STAGES.map((s) => {
            const done = progress > s.at + 12;
            const active = stage.at === s.at;
            return (
              <li
                key={s.label}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition",
                  active
                    ? "border-primary/25 bg-primary text-primary-foreground"
                    : done
                      ? "border-border bg-muted/30 text-foreground"
                      : "border-transparent text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]",
                    active
                      ? "border-background/30"
                      : done
                        ? "border-primary/20 bg-primary text-primary-foreground"
                        : "border-border",
                  )}
                >
                  {done && !active ? "✓" : active ? "…" : ""}
                </span>
                {s.label}
              </li>
            );
          })}
        </ul>

        <p className="text-[11px] text-muted-foreground">
          Keep this tab open · usually under a minute
        </p>
      </div>

      {/* Right: crossfading atmosphere */}
      <BuildingQueueVisual className="min-h-[240px] lg:min-h-0" />
    </div>
  );
}

type RenderClipStatus = "pending" | "rendering" | "ready" | "error";

type RenderProgressClip = {
  id: string;
  title: string;
  stickyText?: string;
  status: RenderClipStatus;
  styleId?: ClipGenStyleId;
};

const RENDER_STAGES = [
  { id: "upload", label: "Uploading assets" },
  { id: "compose", label: "Composing clips" },
  { id: "export", label: "Exporting MP4s" },
  { id: "finish", label: "Finishing batch" },
] as const;

/** Full-screen wait state while ffmpeg renders clips one by one. */
function RenderProgressScreen({
  clips,
  phase,
  fallbackStyleId,
}: {
  clips: RenderProgressClip[];
  phase: "uploading" | "rendering";
  fallbackStyleId: ClipGenStyleId;
}) {
  const total = Math.max(1, clips.length);
  const done = clips.filter(
    (c) => c.status === "ready" || c.status === "error",
  ).length;
  const renderingIdx = clips.findIndex((c) => c.status === "rendering");
  const activeIndex =
    renderingIdx >= 0 ? renderingIdx : Math.min(done, total - 1);
  const pct =
    phase === "uploading"
      ? 6
      : Math.min(99, Math.max(8, Math.round((done / total) * 100)));
  const stageId =
    phase === "uploading"
      ? "upload"
      : done >= total
        ? "finish"
        : done === 0
          ? "compose"
          : "export";

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
      <div className="relative flex flex-col justify-center gap-8 overflow-y-auto border-b border-border px-6 py-10 sm:px-8 lg:border-r lg:border-b-0 lg:px-10">
        <div className="space-y-3">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-black/8 bg-white/80 px-2.5 py-1 text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase shadow-sm dark:border-white/10 dark:bg-white/10">
            <Clapperboard className="size-3 opacity-70" aria-hidden />
            Rendering batch
          </p>
          <h2 className="text-2xl font-light tracking-tight md:text-3xl">
            {phase === "uploading"
              ? "Uploading your pack…"
              : `Rendering clip ${Math.min(done + 1, total)} of ${total}`}
          </h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Clips appear one by one as ffmpeg finishes each export. Keep this
            tab open.
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <span>
              {RENDER_STAGES.find((s) => s.id === stageId)?.label ??
                "Rendering"}
            </span>
            <span className="font-mono normal-case tabular-nums">
              {done}/{total} · {pct}%
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted/80 ring-1 ring-border/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary via-foreground to-primary/80 transition-[width] duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2">
          {RENDER_STAGES.map((s) => {
            const order = RENDER_STAGES.findIndex((x) => x.id === s.id);
            const activeOrder = RENDER_STAGES.findIndex((x) => x.id === stageId);
            const doneStage = order < activeOrder;
            const active = s.id === stageId;
            return (
              <li
                key={s.id}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition",
                  active
                    ? "border-primary/25 bg-primary text-primary-foreground"
                    : doneStage
                      ? "border-border bg-muted/30 text-foreground"
                      : "border-transparent text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]",
                    active
                      ? "border-background/30"
                      : doneStage
                        ? "border-primary/20 bg-primary text-primary-foreground"
                        : "border-border",
                  )}
                >
                  {doneStage && !active ? (
                    <Check className="size-3" aria-hidden />
                  ) : active ? (
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                  ) : (
                    ""
                  )}
                </span>
                {s.label}
              </li>
            );
          })}
        </ul>

        <p className="text-[11px] text-muted-foreground">
          Larger batches take longer · usually ~10–20s per clip
        </p>
      </div>

      <div className="min-h-[280px] overflow-y-auto bg-muted/20 p-4 sm:p-6 lg:min-h-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Live board
          </p>
          <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {done} ready
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {clips.map((clip, i) => {
            const isReady = clip.status === "ready";
            const isRendering = clip.status === "rendering";
            const isError = clip.status === "error";
            const isNext = i === activeIndex && phase === "rendering";
            return (
              <div
                key={clip.id}
                className={cn(
                  "relative aspect-[9/16] overflow-hidden rounded-xl border bg-background transition-all duration-500",
                  isReady
                    ? "border-emerald-500/40 shadow-sm"
                    : isRendering || isNext
                      ? "border-primary/40 ring-2 ring-primary/20"
                      : isError
                        ? "border-destructive/40"
                        : "border-border opacity-55",
                )}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-muted to-secondary" />
                <StyleCaptionPreview
                  styleId={clip.styleId || fallbackStyleId}
                  text={
                    clip.stickyText?.trim() ||
                    clip.title?.trim() ||
                    `Clip ${i + 1}`
                  }
                  className="z-[1]"
                />
                <div className="absolute inset-x-0 bottom-0 z-[2] flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2.5 pt-8 text-[10px] text-white">
                  <span className="truncate font-medium">
                    {clip.title || `Clip ${i + 1}`}
                  </span>
                  <span className="shrink-0 font-mono tabular-nums opacity-80">
                    {i + 1}
                  </span>
                </div>
                <div className="absolute top-2 right-2 z-[2]">
                  {isReady ? (
                    <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                  ) : isRendering ? (
                    <span className="flex size-6 items-center justify-center rounded-full bg-black/55 text-white shadow backdrop-blur-sm">
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    </span>
                  ) : isError ? (
                    <span className="flex size-6 items-center justify-center rounded-full bg-destructive text-white shadow">
                      <X className="size-3.5" aria-hidden />
                    </span>
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-full bg-black/35 text-white/70">
                      <Film className="size-3" aria-hidden />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

type StickyTransformPatch = {
  x?: number;
  y?: number;
  sizeScale?: number;
};

/** Mid sticky caption paint - Clip Machine has no hooks. */
function StyleCaptionPreview({
  styleId,
  text,
  design,
  className,
  editable,
  onTransformChange,
}: {
  styleId: ClipGenStyleId;
  text?: string;
  design?: ClipGenCaptionDesign | null;
  className?: string;
  /** Move + corner-resize the sticky text box (queue cards). */
  editable?: boolean;
  onTransformChange?: (patch: StickyTransformPatch) => void;
}) {
  const overlay = useMemo(
    () =>
      buildStickyScriptSvg(
        text?.trim() || CLIP_GEN_PREVIEW_STICKY,
        styleId,
        design,
      ),
    [styleId, text, design],
  );
  const transform = stickyTransformForPreview(styleId, design);
  const canEdit = Boolean(editable && onTransformChange && !transform.letterbox);
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    mode: "move" | "scale";
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originScale: number;
  } | null>(null);
  /** Resizer chrome is off until the user clicks the caption to activate it. */
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<"move" | "scale" | null>(null);

  const boxW = Math.min(88, Math.max(36, 48 * transform.scale));
  const boxH = Math.min(42, Math.max(14, 16 * transform.scale));

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditing(false);
        setMode(null);
        drag.current = null;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setEditing(false);
        setMode(null);
        drag.current = null;
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [editing]);

  const begin = (e: ReactPointerEvent, nextMode: "move" | "scale") => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setMode(nextMode);
    drag.current = {
      mode: nextMode,
      startX: e.clientX,
      startY: e.clientY,
      originX: transform.x,
      originY: transform.y,
      originScale: transform.scale,
    };
  };

  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    const root = rootRef.current;
    if (!d || !root || e.buttons !== 1) return;
    const r = root.getBoundingClientRect();
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.mode === "move") {
      let x = clampStickyX(d.originX + dx / r.width);
      let y = clampStickyY(d.originY + dy / r.height);
      if (Math.abs(x - 0.5) < 0.028) x = 0.5;
      if (Math.abs(y - 0.5) < 0.028) y = 0.5;
      onTransformChange?.({ x, y });
      return;
    }
    const delta = (dx + -dy) / Math.min(r.width, r.height);
    onTransformChange?.({
      sizeScale: clampStickyScale(d.originScale + delta * 1.8),
    });
  };

  const end = () => {
    drag.current = null;
    setMode(null);
  };

  return (
    <div
      ref={rootRef}
      className={cn("pointer-events-none absolute inset-0", className)}
    >
      <div
        className="absolute inset-0 [&>svg]:absolute [&>svg]:inset-0 [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: overlay }}
      />
      {canEdit ? (
        <div className="pointer-events-none absolute inset-0 z-20 touch-none">
          {editing ? (
            <>
              <span
                className={cn(
                  "pointer-events-none absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2",
                  Math.abs(transform.x - 0.5) < 0.001
                    ? "bg-sky-400"
                    : "bg-sky-400/30",
                )}
              />
              <span
                className={cn(
                  "pointer-events-none absolute right-0 left-0 top-1/2 h-px -translate-y-1/2",
                  Math.abs(transform.y - 0.5) < 0.001
                    ? "bg-sky-400"
                    : "bg-sky-400/30",
                )}
              />
            </>
          ) : null}
          <div
            role="button"
            tabIndex={0}
            aria-label={
              editing
                ? "Move or resize caption"
                : "Activate caption resizer"
            }
            title={
              editing
                ? "Drag to move · corners resize · double-click centers · Esc exits"
                : "Click to edit caption size and position"
            }
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!editing) setEditing(true);
            }}
            onDoubleClick={(e) => {
              if (!editing) return;
              e.preventDefault();
              e.stopPropagation();
              onTransformChange?.({ x: 0.5, y: 0.5, sizeScale: 1 });
            }}
            onPointerDown={(e) => {
              if (!editing) {
                e.stopPropagation();
                return;
              }
              begin(e, "move");
            }}
            onPointerMove={onMove}
            onPointerUp={end}
            onPointerCancel={end}
            className={cn(
              "pointer-events-auto absolute",
              editing ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
            )}
            style={{
              left: `${transform.x * 100}%`,
              top: `${transform.y * 100}%`,
              width: `${boxW}%`,
              height: `${boxH}%`,
              transform: "translate(-50%, -50%)",
            }}
          >
            {editing ? (
              <>
                <div className="absolute inset-0 rounded-md border-2 border-sky-400 bg-sky-400/15 shadow-[0_0_0_1px_rgba(0,0,0,0.35)]" />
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
                    aria-label="Resize caption"
                    title="Resize"
                    onPointerDown={(e) => begin(e, "scale")}
                    onPointerMove={onMove}
                    onPointerUp={end}
                    onPointerCancel={end}
                    className={cn(
                      "absolute size-3.5 rounded-sm border-2 border-white bg-sky-500 shadow",
                      pos,
                    )}
                    style={{ cursor }}
                  />
                ))}
                <span className="pointer-events-none absolute inset-x-0 -bottom-5 text-center text-[9px] font-medium tracking-wide text-white drop-shadow">
                  {mode ? `${Math.round(transform.scale * 100)}%` : "Editing · Esc"}
                </span>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PhonePreview({
  styleId,
  className,
}: {
  styleId: ClipGenStyleId;
  className?: string;
}) {
  return (
    <div className={cn("relative mx-auto w-[112px] shrink-0 sm:w-[128px]", className)}>
      <div className="absolute -inset-4 rounded-[2rem] bg-[radial-gradient(circle_at_40%_10%,rgba(255,255,255,0.14),transparent_70%),radial-gradient(circle_at_90%_90%,rgba(255,255,255,0.06),transparent_65%)] blur-3xl dark:bg-[radial-gradient(circle_at_40%_10%,rgba(255,255,255,0.06),transparent_70%)]" />
      <div className="relative overflow-hidden rounded-[1.2rem] border border-black/10 bg-black shadow-[0_20px_50px_-18px_rgba(0,0,0,0.45)] ring-1 ring-white/40 dark:border-white/15 dark:ring-white/10">
        <div className="relative aspect-[9/16] bg-black">
          <StyleCaptionPreview styleId={styleId} />
          <div className="absolute inset-x-0 bottom-2 flex items-center justify-between px-2">
            <span className="rounded-full bg-white/90 px-1.5 py-0.5 text-[8px] font-semibold tracking-wide text-zinc-900 shadow-sm">
              9:16
            </span>
            <span className="rounded-full bg-black/45 px-1.5 py-0.5 text-[8px] text-white/90 backdrop-blur-sm">
              preview
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function BriefCollapsible({
  title,
  summary,
  open,
  onOpenChange,
  badge,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <div className="clip-gen-panel overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        className="flex min-h-12 w-full items-center gap-2 px-3.5 py-3 text-left transition hover:bg-muted/40 active:bg-muted/50 md:min-h-0 md:py-2 md:px-3"
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium leading-tight">
            {title}
          </span>
          {!open && summary ? (
            <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
              {summary}
            </span>
          ) : null}
        </span>
        {badge ? (
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
            {badge}
          </span>
        ) : null}
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {open ? (
        <div className="space-y-2.5 border-t border-border/70 px-3 py-2.5">
          {children}
        </div>
      ) : null}
    </div>
  );
}

function ReadyStep({
  ok,
  category,
  last,
}: {
  ok: boolean;
  category: string;
  last?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <div
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]",
          ok
            ? "text-foreground"
            : "text-muted-foreground",
        )}
      >
        <span
          className={cn(
            "inline-flex size-3.5 shrink-0 items-center justify-center rounded-full",
            ok
              ? "bg-primary text-primary-foreground"
              : "border border-border/80",
          )}
          aria-hidden
        >
          {ok ? <Check className="size-2.5 stroke-[2.5]" /> : null}
        </span>
        {category}
      </div>
      {!last ? (
        <span className="hidden h-px w-2.5 shrink-0 bg-border sm:block" aria-hidden />
      ) : null}
    </div>
  );
}

function NicheAutofillModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (preset: ClipGenNichePreset) => void;
}) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return CLIP_GEN_NICHE_PRESETS;
    return CLIP_GEN_NICHE_PRESETS.filter((n) =>
      `${n.label} ${n.hint} ${n.niche} ${n.group}`.toLowerCase().includes(needle),
    );
  }, [q]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-niche-idx="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open || typeof document === "undefined") return null;

  const pick = (i: number) => {
    const item = results[i];
    if (!item) return;
    onClose();
    onPick(item);
  };

  const featured = results.filter((n) => n.group === "featured");
  const verticals = results.filter((n) => n.group === "vertical");

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-start sm:px-3 sm:pt-[12vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="clip-gen-safe-bottom flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-background shadow-[0_28px_80px_-28px_rgba(0,0,0,0.55)] sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Auto-fill niche"
      >
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-muted-foreground/30" />
        </div>
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search niches, Astryx, Connor…"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(active);
              }
            }}
          />
          <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>
        <div
          ref={listRef}
          className="max-h-[min(52vh,420px)] overflow-y-auto overscroll-contain p-1.5"
        >
          {results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing matches.
            </p>
          ) : (
            <>
              {verticals.length ? (
                <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                  Verticals
                </p>
              ) : null}
              {verticals.map((n) => {
                const i = results.indexOf(n);
                const BrandIcon =
                  n.id === "of-creators" || /of\s*creators?/i.test(n.label)
                    ? nicheIconForLabel(n.label, n.id)
                    : null;
                return (
                  <button
                    key={n.id}
                    type="button"
                    data-niche-idx={i}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition",
                      i === active ? "bg-primary text-primary-foreground" : "hover:bg-muted/60",
                    )}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(i)}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {BrandIcon ? (
                        <span
                          className={cn(
                            "inline-flex size-7 shrink-0 items-center justify-center rounded-md border",
                            i === active
                              ? "border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground"
                              : "border-border bg-background text-muted-foreground",
                          )}
                        >
                          <BrandIcon className="size-3.5" aria-hidden />
                        </span>
                      ) : null}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {n.label}
                        </span>
                        <span
                          className={cn(
                            "block truncate text-[11px]",
                            i === active
                              ? "text-primary-foreground/70"
                              : "text-muted-foreground",
                          )}
                        >
                          {n.hint}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
              {featured.length ? (
                <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                  Brands
                </p>
              ) : null}
              {featured.map((n) => {
                const i = results.indexOf(n);
                const markUrl = nicheMarkUrlForLabel(n.label, n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    data-niche-idx={i}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition",
                      i === active ? "bg-primary text-primary-foreground" : "hover:bg-muted/60",
                    )}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(i)}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {markUrl ? (
                        <span
                          className={cn(
                            "inline-flex size-7 shrink-0 items-center justify-center rounded-md border",
                            i === active
                              ? "border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground"
                              : "border-border bg-background text-muted-foreground",
                          )}
                        >
                          <span
                            aria-hidden
                            className="size-3.5 bg-current"
                            style={{
                              WebkitMaskImage: `url(${markUrl})`,
                              maskImage: `url(${markUrl})`,
                              WebkitMaskSize: "contain",
                              maskSize: "contain",
                              WebkitMaskRepeat: "no-repeat",
                              maskRepeat: "no-repeat",
                              WebkitMaskPosition: "center",
                              maskPosition: "center",
                            }}
                          />
                        </span>
                      ) : null}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {n.label}
                        </span>
                        <span
                          className={cn(
                            "block truncate text-[11px]",
                            i === active
                              ? "text-primary-foreground/70"
                              : "text-muted-foreground",
                          )}
                        >
                          {n.hint}
                        </span>
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px]",
                        i === active
                          ? "bg-primary-foreground/15"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      brand
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-border px-3.5 py-2 text-[10px] text-muted-foreground">
          <span>↑↓ Navigate</span>
          <span>↵ Fill brief</span>
          <span>Esc Close</span>
          <span className="ml-auto font-mono tabular-nums">
            {results.length}/{CLIP_GEN_NICHE_PRESETS.length}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

type MusicOption = { value: string; label: string; hint: string; group: string };

function MusicPickerModal({
  open,
  onClose,
  value,
  onChange,
  options,
  customCount,
  onUpload,
  onClearCatalogue,
  onRemoveTrack,
}: {
  open: boolean;
  onClose: () => void;
  value: string;
  onChange: (next: string) => void;
  options: MusicOption[];
  customCount: number;
  onUpload: (files: FileList | null) => void;
  onClearCatalogue: () => void;
  onRemoveTrack: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((o) =>
      `${o.label} ${o.hint} ${o.group}`.toLowerCase().includes(needle),
    );
  }, [options, q]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    setActive(idx);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open, options, value]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-music-idx="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open || typeof document === "undefined") return null;

  const pick = (i: number) => {
    const item = results[i];
    if (!item) return;
    onChange(item.value);
    onClose();
  };

  const groups = [
    { id: "astryx", label: "ASTRYX library" },
    { id: "yours", label: "Your catalogue" },
    { id: "beds", label: "Built-in beds" },
  ] as const;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-start sm:px-3 sm:pt-[12vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="clip-gen-safe-bottom flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-background shadow-[0_28px_80px_-28px_rgba(0,0,0,0.55)] sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Background music"
      >
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-muted-foreground/30" />
        </div>
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
          <Music2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ASTRYX, beds, catalogue…"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(active);
              }
            }}
          />
          <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
          <label
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "h-7 cursor-pointer gap-1 px-2 text-[11px] font-normal",
            )}
          >
            <Upload className="size-3" aria-hidden />
            Upload audio
            <input
              type="file"
              accept={CUSTOM_MUSIC_ACCEPT}
              multiple
              className="sr-only"
              onChange={(e) => {
                onUpload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {customCount ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px] font-normal text-muted-foreground"
              onClick={onClearCatalogue}
            >
              Clear catalogue ({customCount})
            </Button>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              MP3 / WAV / M4A · mix across clips
            </span>
          )}
        </div>

        <div
          ref={listRef}
          className="max-h-[min(52vh,420px)] overflow-y-auto overscroll-contain p-1.5"
        >
          {results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing matches.
            </p>
          ) : (
            groups.map((g) => {
              const rows = results.filter((o) => o.group === g.id);
              if (!rows.length) return null;
              return (
                <div key={g.id}>
                  <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                    {g.label}
                  </p>
                  {rows.map((o) => {
                    const i = results.indexOf(o);
                    const selected = o.value === value;
                    const customId = parseCustomMusicId(o.value);
                    return (
                      <div
                        key={o.value}
                        className={cn(
                          "flex items-center gap-1 rounded-lg",
                          i === active && "bg-primary text-primary-foreground",
                          selected && i !== active && "bg-primary/8",
                        )}
                      >
                        <button
                          type="button"
                          data-music-idx={i}
                          className="min-w-0 flex-1 px-3 py-2 text-left transition"
                          onMouseEnter={() => setActive(i)}
                          onClick={() => pick(i)}
                        >
                          <span className="block truncate text-sm font-medium">
                            {o.label}
                          </span>
                          <span
                            className={cn(
                              "block truncate text-[11px]",
                              i === active
                                ? "text-primary-foreground/70"
                                : "text-muted-foreground",
                            )}
                          >
                            {o.hint}
                          </span>
                        </button>
                        {customId ? (
                          <button
                            type="button"
                            className={cn(
                              "mr-1.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md",
                              i === active
                                ? "text-primary-foreground/80 hover:bg-primary-foreground/15"
                                : "text-muted-foreground hover:bg-muted",
                            )}
                            aria-label={`Remove ${o.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveTrack(customId);
                            }}
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-border px-3.5 py-2 text-[10px] text-muted-foreground">
          <span>↑↓ Navigate</span>
          <span>↵ Select</span>
          <span>Esc Close</span>
          <span className="ml-auto font-mono tabular-nums">
            {results.length} options
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

type QueueMedia = {
  kind: "video" | "image";
  src: string;
  poster?: string | null;
};

/** Load media only once the tile scrolls near the viewport. */
function LazyBrollThumb({
  kind,
  src,
  poster,
  className,
  sizes = "120px",
}: {
  kind: "video" | "image";
  src: string;
  poster?: string | null;
  className?: string;
  sizes?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [hoverPlay, setHoverPlay] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "160px 0px", threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn("absolute inset-0 bg-muted", className)}
      onMouseEnter={() => setHoverPlay(true)}
      onMouseLeave={() => setHoverPlay(false)}
    >
      {!visible ? (
        <div className="flex size-full items-center justify-center">
          <Film className="size-4 opacity-30" aria-hidden />
        </div>
      ) : kind === "image" || (kind === "video" && poster && !hoverPlay) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster || src}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : kind === "video" ? (
        <video
          src={src}
          poster={poster || undefined}
          muted
          playsInline
          preload="metadata"
          autoPlay={hoverPlay}
          loop
          className="size-full object-cover"
        />
      ) : (
        <Image
          src={src}
          alt=""
          fill
          className="object-cover"
          sizes={sizes}
          unoptimized
        />
      )}
    </div>
  );
}

function QueueClipPreviewModal({
  title,
  media,
  onClose,
}: {
  title: string;
  media: QueueMedia;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${title}`}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-[420px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <p className="truncate text-sm font-medium text-white">{title}</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20"
            aria-label="Close preview"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="relative aspect-[9/16] w-full bg-black">
          {media.kind === "video" ? (
            <video
              key={media.src}
              src={media.src}
              poster={media.poster || undefined}
              controls
              autoPlay
              playsInline
              className="absolute inset-0 size-full object-contain"
            />
          ) : (
            <Image
              src={media.src}
              alt=""
              fill
              className="object-contain"
              sizes="420px"
              unoptimized
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function QueueCard({
  clip,
  styleId,
  media,
  onChange,
  onRemove,
}: {
  clip: ClipGenPlannedClip;
  styleId: ClipGenStyleId;
  media: QueueMedia | null;
  onChange: (next: ClipGenPlannedClip) => void;
  onRemove: () => void;
}) {
  const sid = clip.styleId || styleId;
  const styleLabel =
    CLIP_GEN_STYLES.find((s) => s.id === sid)?.label ?? sid;
  const hasMedia = Boolean(media?.src);
  const [previewOpen, setPreviewOpen] = useState(false);
  const stillSrc =
    media?.kind === "image"
      ? media.src
      : media?.poster || null;
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-background shadow-sm">
      <div className="group/clip relative aspect-[9/16] bg-black">
        {stillSrc ? (
          <LazyBrollThumb
            kind="image"
            src={stillSrc}
            sizes="200px"
          />
        ) : media?.kind === "video" && media.src ? (
          <LazyBrollThumb
            kind="video"
            src={media.src}
            poster={media.poster}
            sizes="200px"
          />
        ) : (
          <div className="absolute inset-0 bg-black" />
        )}
        {hasMedia ? (
          <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-black/55 via-transparent to-black/20" />
        ) : null}
        {hasMedia && media ? (
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="absolute inset-0 z-10 flex items-center justify-center bg-black/0 transition hover:bg-black/25"
            aria-label={`Preview ${clip.title || "clip"}`}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-white/90 text-zinc-900 opacity-0 shadow-lg transition group-hover/clip:opacity-100">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
          </button>
        ) : null}
        {/* Caption paint; resizer only after click-to-activate */}
        <StyleCaptionPreview
          styleId={sid}
          text={clip.stickyText || clip.title}
          design={clip.captionDesign}
          editable
          onTransformChange={(patch) => {
            const base =
              clip.captionDesign ?? captionDesignFromStyle(sid);
            onChange({
              ...clip,
              captionDesign: {
                ...base,
                ...patch,
                letterbox: false,
              },
            });
          }}
        />
        <div className="pointer-events-none absolute inset-x-2 top-2 z-30 flex items-center justify-between gap-1">
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-zinc-900">
            {JOB_LABEL[clip.job]}
          </span>
          <span className="flex items-center gap-1">
            {clip.captionDesign ? (
              <span className="rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-medium text-white">
                END
              </span>
            ) : (
              <span className="max-w-[5.5rem] truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white">
                {styleLabel}
              </span>
            )}
            <span className="rounded-full bg-black/50 px-2 py-0.5 font-mono text-[10px] text-white">
              {clip.durationSec}s
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="absolute right-2 bottom-2 z-30 rounded-full bg-black/50 p-1.5 text-white/90 hover:bg-black/70"
          aria-label="Remove clip"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      {previewOpen && media?.src ? (
        <QueueClipPreviewModal
          title={clip.title || "Clip preview"}
          media={media}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
      <div className="space-y-2 border-t border-border p-3">
        <input
          value={clip.title}
          onChange={(e) => onChange({ ...clip, title: e.target.value })}
          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary/30"
          placeholder="Title"
        />
        <textarea
          value={clip.stickyText}
          onChange={(e) => onChange({ ...clip, stickyText: e.target.value })}
          rows={2}
          className="w-full resize-none rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary/30"
          placeholder="Sticky on-screen text"
        />
        <label className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>Length</span>
          <span className="font-mono text-foreground">{clip.durationSec}s</span>
        </label>
        <input
          type="range"
          min={6}
          max={24}
          value={clip.durationSec}
          onChange={(e) =>
            onChange({
              ...clip,
              durationSec: clampClipDuration(e.target.value),
            })
          }
          className="w-full accent-foreground"
        />
        {clip.why ? (
          <p className="text-[11px] leading-snug text-muted-foreground">
            {clip.why}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function ClipGenTool() {
  const router = useRouter();
  const search = useSearchParams();
  const [step, setStep] = useState<MachineStep>("brief");
  const [goal, setGoal] = useState("");
  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [clipCount, setClipCount] = useState(8);
  const [sourceText, setSourceText] = useState("");
  const [importPosts, setImportPosts] = useState<
    NonNullable<ClipGenImportPayload["posts"]>
  >([]);
  const [importLabel, setImportLabel] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileUrls, setFileUrls] = useState<string[]>([]);
  const [packSource, setPackSource] = useState<PackSource>("upload");
  const [packPreview, setPackPreview] = useState<PackPreview | null>(null);
  const [packPreviewExpanded, setPackPreviewExpanded] = useState(false);
  const [uploadPreviewExpanded, setUploadPreviewExpanded] = useState(false);
  const [packBusy, setPackBusy] = useState(false);
  const [style, setStyle] = useState<ClipGenStyleId>("soft-lower");
  const [styleMode, setStyleMode] = useState<ClipGenStyleMode>("pick");
  const [stylesExpanded, setStylesExpanded] = useState(false);
  const [batchCustomOpen, setBatchCustomOpen] = useState(false);
  /** Only one brief accordion section open at a time. */
  const [briefSection, setBriefSection] = useState<
    "batch" | "length" | "audience" | null
  >(null);
  const setBriefSectionOpen = useCallback(
    (id: "batch" | "length" | "audience") => (next: boolean) => {
      setBriefSection(next ? id : null);
    },
    [],
  );
  const batchCustomInputRef = useRef<HTMLInputElement>(null);
  const [autofillOpen, setAutofillOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [music, setMusic] = useState<string>("astryx");
  const [astryxTracks, setAstryxTracks] = useState<AstryxTrackOption[]>([]);
  const [astryxReady, setAstryxReady] = useState(false);
  const [customMusicTracks, setCustomMusicTracks] = useState<CustomMusicTrack[]>(
    [],
  );
  const [defaultDurationSec, setDefaultDurationSec] = useState(12);
  const [brollMode, setBrollMode] = useState<ClipGenBrollMode>("cuts");
  const [plan, setPlan] = useState<ClipGenPlannedClip[]>([]);
  const [strategyNote, setStrategyNote] = useState("");
  /** Apply one featured text style to every card in the queue. */
  const [bulkStyleId, setBulkStyleId] = useState<ClipGenStyleId | "">(
    "soft-lower",
  );
  const [planBusy, setPlanBusy] = useState(false);
  const [planProgress, setPlanProgress] = useState(0);
  const [designBusy, setDesignBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renderPhase, setRenderPhase] = useState<"uploading" | "rendering">(
    "uploading",
  );
  const [renderClips, setRenderClips] = useState<RenderProgressClip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/clip-gen/astryx-music");
        const json = (await res.json()) as {
          available?: boolean;
          tracks?: AstryxTrackOption[];
        };
        if (cancelled) return;
        const tracks = Array.isArray(json.tracks) ? json.tracks : [];
        setAstryxTracks(tracks);
        setAstryxReady(Boolean(json.available && tracks.length));
        if (!json.available || !tracks.length) {
          setMusic((cur) => (cur === "astryx" || cur.startsWith("astryx:") ? "auto" : cur));
        }
      } catch {
        if (!cancelled) {
          setAstryxReady(false);
          setMusic((cur) => (cur === "astryx" || cur.startsWith("astryx:") ? "auto" : cur));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const musicOptions = useMemo((): MusicOption[] => {
    const astryx: MusicOption[] = astryxReady
      ? [
          {
            value: "astryx",
            label: `ASTRYX mix (${astryxTracks.length})`,
            hint: "Default · shuffle library across clips",
            group: "astryx",
          },
          ...astryxTracks.map((t) => ({
            value: astryxMusicValue(t.id),
            label: t.name.replace(/\.[^.]+$/, "") || t.name,
            hint: "Lock this ASTRYX track on every clip",
            group: "astryx",
          })),
        ]
      : [];
    const yours: MusicOption[] = [
      {
        value: "auto",
        label: "Auto",
        hint: "Best fit for style + length",
        group: "yours",
      },
      {
        value: "original",
        label: "Original audio",
        hint: "Keep sound from your B-roll clips",
        group: "yours",
      },
    ];
    if (customMusicTracks.length) {
      yours.push({
        value: "catalogue",
        label: `My catalogue (${customMusicTracks.length})`,
        hint: "Mix your uploads across clips",
        group: "yours",
      });
      for (const t of customMusicTracks) {
        yours.push({
          value: customMusicValue(t.id),
          label: t.name.replace(/\.[^.]+$/, "") || t.name,
          hint: "Lock this track on every clip",
          group: "yours",
        });
      }
    }
    return [
      ...astryx,
      ...yours,
      ...VIRAL_BEDS.map((b) => ({
        value: b.id,
        label: b.label,
        hint: `${b.mood} · ${b.hint}`,
        group: "beds",
      })),
    ];
  }, [astryxReady, astryxTracks, customMusicTracks]);

  const addCustomMusicFiles = useCallback((list: FileList | File[] | null) => {
    if (!list?.length) return;
    const incoming = Array.from(list);
    const audio = incoming.filter(isAudioFile);
    if (!audio.length) {
      setError("Use MP3, WAV, M4A, AAC, or OGG for your music catalogue.");
      return;
    }
    const oversized = audio.filter((f) => f.size > CUSTOM_MUSIC_MAX_BYTES);
    const ok = audio.filter((f) => f.size <= CUSTOM_MUSIC_MAX_BYTES);
    if (!ok.length) {
      setError(
        `Each track must be under ${Math.floor(CUSTOM_MUSIC_MAX_BYTES / 1e6)}MB.`,
      );
      return;
    }
    setError(
      oversized.length
        ? `Added ${ok.length}; skipped ${oversized.length} over ${Math.floor(CUSTOM_MUSIC_MAX_BYTES / 1e6)}MB.`
        : null,
    );
    setCustomMusicTracks((prev) => {
      const next = [...prev];
      for (const file of ok) {
        const id =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `m${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        next.push({ id, name: file.name.slice(0, 160), file });
      }
      return next;
    });
    setMusicOpen(true);
    setMusic((cur) =>
      cur === "auto" || !cur
        ? "catalogue"
        : cur.startsWith("custom:")
          ? cur
          : "catalogue",
    );
  }, []);

  const removeCustomMusicTrack = useCallback((id: string) => {
    setCustomMusicTracks((prev) => {
      const next = prev.filter((t) => t.id !== id);
      setMusic((cur) => {
        if (parseCustomMusicId(cur) === id) {
          return next.length ? "catalogue" : "auto";
        }
        if (cur === "catalogue" && !next.length) return "auto";
        return cur;
      });
      return next;
    });
  }, []);
  const hasPack =
    packSource === "mriliquid" ||
    packSource === "luxury" ||
    (packSource === "found" && Boolean(packPreview?.findId) && (packPreview?.total ?? 0) > 0) ||
    files.length > 0;
  const hasSource = Boolean(sourceText.trim()) || importPosts.length > 0;
  // Prefer still thumbs in the queue (no autoplay storm). Unique slot per card.
  const queueMediaList = useMemo((): (QueueMedia | null)[] => {
    if (
      (packSource === "mriliquid" ||
        packSource === "luxury" ||
        packSource === "found") &&
      packPreview?.sample?.length
    ) {
      return packPreview.sample.map((c) =>
        c.thumb
          ? { kind: "image" as const, src: c.thumb }
          : c.video
            ? {
                kind: "video" as const,
                src: c.video,
                poster: c.thumb,
              }
            : null,
      );
    }
    return files.map((f, i) => {
      const url = fileUrls[i];
      if (!url) return null;
      if (f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name)) {
        return { kind: "video" as const, src: url };
      }
      return { kind: "image" as const, src: url };
    });
  }, [packSource, packPreview, files, fileUrls]);

  const applyImport = useCallback(
    (payload: ClipGenImportPayload, opts?: { fromBlastPack?: boolean }) => {
      const posts = payload.posts ?? [];
      setImportPosts(posts);
      setGoal(
        payload.goal ||
          payload.contentGoal ||
          (payload.niche
            ? `Grow authority in ${payload.niche}`
            : "Convert attention into trust and next steps"),
      );
      setNiche(payload.niche || "");
      setAudience(payload.audience || "");
      setBusinessName(payload.businessName || "");
      if (payload.clipCount) setClipCount(clampClipCount(payload.clipCount, 8));
      if (payload.sourceText?.trim()) {
        setSourceText(payload.sourceText);
      } else if (posts.length) {
        setSourceText(formatViralPostsForClipGen(posts, CLIP_GEN_BATCH_MAX));
      }
      if (opts?.fromBlastPack) {
        setStyle("soft-lower");
      }
      setImportLabel(
        opts?.fromBlastPack
          ? `Blast pack · ${posts.length} posts`
          : posts.length
            ? `${posts.length} posts from Viral Scripts`
            : payload.sourceText
              ? "Imported source"
              : null,
      );
    },
    [],
  );

  const applyBlastPack = useCallback(
    (pack: ClipBlastPack) => {
      applyImport(blastPackToClipGenImport(pack), { fromBlastPack: true });
      setError(null);
    },
    [applyImport],
  );

  const importBlastPackFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setError(null);
      try {
        const text = await file.text();
        const pack = tryParseClipBlastPack(text);
        if (!pack) {
          throw new Error(
            "Not a valid end.clip-blast-pack JSON. Export one from Viral Scripts.",
          );
        }
        applyBlastPack(pack);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not import blast pack.");
      }
    },
    [applyBlastPack],
  );

  const maybeParsePastedBlastPack = useCallback(
    (text: string) => {
      const pack = tryParseClipBlastPack(text);
      if (!pack) return false;
      applyBlastPack(pack);
      return true;
    },
    [applyBlastPack],
  );

  useEffect(() => {
    const wantImport = search.get("import") === "1";
    const payload = loadClipGenImport();
    if (wantImport && payload) {
      applyImport(payload, { fromBlastPack: Boolean(payload.fromBlastPack) });
      clearClipGenImport();
      const url = new URL(window.location.href);
      url.searchParams.delete("import");
      window.history.replaceState({}, "", url.pathname + url.search);
      return;
    }
    if (wantImport && !payload) {
      const fallback = loadViralScriptsFallback();
      if (fallback) applyImport(fallback);
    }
  }, [applyImport, search]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setFileUrls(urls);
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [files]);

  useEffect(() => {
    if (!planBusy) {
      setPlanProgress(0);
      return;
    }
    setPlanProgress(6);
    const id = window.setInterval(() => {
      setPlanProgress((p) => {
        if (p >= 92) return 92;
        const step = p < 30 ? 3.2 : p < 60 ? 2.1 : p < 80 ? 1.2 : 0.45;
        return Math.min(92, p + step);
      });
    }, 420);
    return () => window.clearInterval(id);
  }, [planBusy]);

  const onFiles = useCallback((list: FileList | File[] | null) => {
    if (!list) return;
    const next = Array.from(list).slice(0, CLIP_GEN_BROLL_MAX);
    setFiles(next);
    setPackSource("upload");
    setPackPreview(null);
    setUploadPreviewExpanded(false);
    if (list.length > CLIP_GEN_BROLL_MAX) {
      setError(
        `Using the first ${CLIP_GEN_BROLL_MAX} of ${list.length} files (B-roll cap for a ${CLIP_GEN_BATCH_MAX}-video batch).`,
      );
    }
  }, []);

  const pullLocalPack = async (pack: Exclude<PackSource, "upload" | "found">) => {
    setError(null);
    setPackBusy(true);
    try {
      const res = await fetch(
        `/api/clip-gen/pack?pack=${encodeURIComponent(pack)}`,
      );
      const json = (await res.json()) as PackPreview & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load pack.");
      setPackPreview(json);
      setPackSource(pack);
      setPackPreviewExpanded(false);
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pack load failed.");
    } finally {
      setPackBusy(false);
    }
  };

  const autoFindClips = async () => {
    setError(null);
    if (!hasSource) {
      setError("Add source scripts first so we can match B-roll.");
      return;
    }
    setPackBusy(true);
    try {
      const res = await fetch("/api/clip-gen/find-clips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceText: sourceText.trim() || formatViralPostsForClipGen(importPosts, CLIP_GEN_BATCH_MAX),
          goal: goal.trim() || undefined,
          niche: niche.trim() || undefined,
          audience: audience.trim() || undefined,
          clipCount,
        }),
      });
      const json = (await res.json()) as PackPreview & {
        findId?: string;
        error?: string;
      };
      if (!res.ok || !json.findId) {
        throw new Error(json.error || "Auto find failed.");
      }
      setPackPreview({
        pack: "found",
        findId: json.findId,
        label: json.label || "Auto-found from source",
        total: json.total,
        queries: json.queries,
        sample: json.sample ?? [],
      });
      setPackSource("found");
      setPackPreviewExpanded(false);
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Auto find failed.");
    } finally {
      setPackBusy(false);
    }
  };

  const pullViralScripts = () => {
    setError(null);
    const hit = loadViralScriptsFallback();
    if (!hit) {
      setError(
        "No Viral Script & Ideation result in this browser. Generate one first, then open Clip Machine from results - or paste source here.",
      );
      return;
    }
    applyImport(hit);
  };

  const applyNicheAutofill = async (preset: ClipGenNichePreset) => {
    setError(null);
    setStep("brief");
    setGoal(preset.goal);
    setNiche(preset.niche);
    setAudience(preset.audience);
    setBusinessName(preset.businessName);
    setClipCount(clampClipCount(preset.clipCount, 12));
    setBatchCustomOpen(false);
    setDefaultDurationSec(clampClipDuration(preset.defaultDurationSec));
    setStyle(preset.style);
    setStyleMode("pick");
    setMusic("auto");
    setPlan([]);
    setStrategyNote("");
    setImportPosts([]);
    setImportLabel(`Auto-fill · ${preset.label}`);
    setSourceText(preset.sourceText);
    setBriefSection("audience");
    if (isDev) {
      await pullLocalPack(
        preset.id === "astryx" || preset.id === "astryx-connor"
          ? "luxury"
          : "mriliquid",
      );
    }
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    onFiles(e.dataTransfer.files);
  };

  type EndDesignRow = {
    id: string;
    stickyText?: string;
    captionDesign: ClipGenCaptionDesign;
  };

  const applyEndDesigns = (
    clips: ClipGenPlannedClip[],
    designs: EndDesignRow[],
  ): ClipGenPlannedClip[] => {
    const byId = new Map(designs.map((d) => [d.id, d]));
    return clips.map((c, i) => {
      const hit = byId.get(c.id) ?? designs[i];
      if (!hit?.captionDesign) return c;
      return {
        ...c,
        stickyText: hit.stickyText?.trim() || c.stickyText,
        captionDesign: hit.captionDesign,
        styleId: undefined,
      };
    });
  };

  const fetchEndDesigns = async (
    clips: ClipGenPlannedClip[],
  ): Promise<EndDesignRow[]> => {
    const res = await fetch("/api/clip-gen/design", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goal: goal.trim() || undefined,
        niche: niche.trim() || undefined,
        clips,
      }),
    });
    const json = (await res.json()) as {
      designs?: EndDesignRow[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || "END could not design captions.");
    }
    if (!json.designs?.length) {
      throw new Error("END returned no caption designs.");
    }
    return json.designs;
  };

  const buildQueue = async () => {
    setError(null);
    if (!goal.trim()) {
      setError("Add a goal - what these clips should achieve.");
      return;
    }
    // Raw blast pack JSON pasted into source - expand before planning.
    const pastedPack = tryParseClipBlastPack(sourceText.trim());
    if (pastedPack) {
      applyBlastPack(pastedPack);
    }
    if (!hasSource && !pastedPack) {
      setError("Add source scripts, import a blast pack, or paste JSON.");
      return;
    }
    setPlanBusy(true);
    try {
      const packImport = pastedPack
        ? blastPackToClipGenImport(pastedPack)
        : null;
      const res = await fetch("/api/clip-gen/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: (packImport?.goal || goal).trim(),
          clipCount: packImport?.clipCount ?? clipCount,
          niche: (packImport?.niche || niche).trim() || undefined,
          audience: (packImport?.audience || audience).trim() || undefined,
          businessName:
            (packImport?.businessName || businessName).trim() || undefined,
          sourceText:
            packImport?.sourceText?.trim() || sourceText.trim() || undefined,
          posts: packImport?.posts?.length
            ? packImport.posts
            : importPosts.length
              ? importPosts
              : undefined,
          defaultDurationSec,
          style: pastedPack ? "soft-lower" : style,
        }),
      });
      const json = (await res.json()) as {
        plan?: { strategyNote?: string; clips?: ClipGenPlannedClip[] };
        error?: string;
      };
      if (!res.ok || !json.plan?.clips?.length) {
        throw new Error(json.error || "Could not build queue.");
      }
      setPlanProgress(100);
      let nextClips = json.plan.clips;
      if (styleMode === "random-all") {
        const one = randomClipGenStyleId(style);
        setStyle(one);
        nextClips = nextClips.map((c) => ({
          ...c,
          styleId: one,
          captionDesign: undefined,
        }));
      } else if (styleMode === "random-each") {
        const styles = assignDistinctClipGenStyles(nextClips.length);
        nextClips = nextClips.map((c, i) => ({
          ...c,
          styleId: styles[i]!,
          captionDesign: undefined,
        }));
        if (styles[0]) setStyle(styles[0]);
      } else if (styleMode === "pick") {
        nextClips = nextClips.map((c) => ({
          ...c,
          styleId: style,
          captionDesign: undefined,
        }));
      }
      setPlan(nextClips);
      setStrategyNote(json.plan.strategyNote || "");
      await new Promise((r) => window.setTimeout(r, 280));
      setStep("queue");
      if (styleMode === "end-decide") {
        // Auto-run END design once the queue exists.
        setDesignBusy(true);
        try {
          const designs = await fetchEndDesigns(nextClips);
          setPlan(applyEndDesigns(nextClips, designs));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Design failed.");
        } finally {
          setDesignBusy(false);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Plan failed.");
    } finally {
      setPlanBusy(false);
    }
  };

  const randomizeStyleAll = () => {
    const next = randomClipGenStyleId(style);
    setStyle(next);
    setStyleMode("random-all");
    setPlan((prev) =>
      prev.map((c) => ({
        ...c,
        styleId: next,
        captionDesign: undefined,
      })),
    );
  };

  const randomizeStyleEach = () => {
    setStyleMode("random-each");
    if (!plan.length) {
      setStyle(randomClipGenStyleId());
      return;
    }
    setPlan((prev) => {
      const styles = assignDistinctClipGenStyles(prev.length);
      if (styles[0]) setStyle(styles[0]);
      return prev.map((c, i) => ({
        ...c,
        styleId: styles[i]!,
        captionDesign: undefined,
      }));
    });
  };

  const endDecideDesigns = async () => {
    setError(null);
    setStyleMode("end-decide");
    // Arm mode before a queue exists - buildQueue will auto-run designs.
    if (!plan.length) return;
    setDesignBusy(true);
    try {
      const designs = await fetchEndDesigns(plan);
      setPlan((prev) => applyEndDesigns(prev, designs));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Design failed.");
    } finally {
      setDesignBusy(false);
    }
  };

  const renderBatch = async () => {
    setError(null);
    if (!plan.length) {
      setError("Build a queue first.");
      return;
    }
    if (!hasPack) {
      setError("Upload clips, auto-find from source, or pull a local pack.");
      return;
    }
    if (music === "catalogue" && !customMusicTracks.length) {
      setError("Upload audio to your catalogue, or pick Auto / a built-in bed.");
      return;
    }
    if (
      (music === "astryx" || music.startsWith("astryx:")) &&
      !astryxReady
    ) {
      setError("ASTRYX music library not available on this machine.");
      return;
    }
    const selectedCustomId = parseCustomMusicId(music);
    if (
      selectedCustomId &&
      !customMusicTracks.some((t) => t.id === selectedCustomId)
    ) {
      setError("Pick a track from your catalogue, or switch music back to Auto.");
      return;
    }
    const selectedAstryxId = parseAstryxMusicId(music);
    if (
      selectedAstryxId &&
      !astryxTracks.some((t) => t.id === selectedAstryxId)
    ) {
      setError("Pick a track from the ASTRYX library, or use ASTRYX mix.");
      return;
    }
    if (styleMode === "end-decide" && plan.some((c) => !c.captionDesign)) {
      setError("Run Let END decide before rendering, or pick a template.");
      return;
    }
    // Guarantee per-clip styles before render if "each different" is armed.
    let renderPlan = plan;
    if (styleMode === "random-each" && plan.some((c) => !c.styleId)) {
      const styles = assignDistinctClipGenStyles(plan.length);
      renderPlan = plan.map((c, i) => ({
        ...c,
        styleId: c.styleId || styles[i]!,
        captionDesign: undefined,
      }));
      setPlan(renderPlan);
    }
    setRenderPhase("uploading");
    setRenderClips(
      renderPlan.map((c) => ({
        id: c.id,
        title: c.title,
        stickyText: c.stickyText,
        status: "pending" as const,
        styleId: c.styleId || style,
      })),
    );
    setBusy(true);
    try {
      const form = new FormData();
      form.set("goal", goal.trim());
      form.set("strategyNote", strategyNote);
      form.set("style", style);
      form.set("styleMode", styleMode);
      const customMusicId = parseCustomMusicId(music);
      const customTrack = customMusicId
        ? customMusicTracks.find((t) => t.id === customMusicId)
        : null;
      const astryxTrackId = parseAstryxMusicId(music);
      if (music === "catalogue" && customMusicTracks.length) {
        // Shuffle catalogue, assign one track per clip; only upload unique files used.
        const pool = [...customMusicTracks];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j]!, pool[i]!];
        }
        const used: CustomMusicTrack[] = [];
        const assign: Record<string, number> = {};
        for (let i = 0; i < renderPlan.length; i++) {
          const track = pool[i % pool.length]!;
          let idx = used.findIndex((t) => t.id === track.id);
          if (idx < 0) {
            used.push(track);
            idx = used.length - 1;
          }
          assign[renderPlan[i]!.id] = idx;
        }
        form.set("music", "catalogue");
        form.set("musicAssign", JSON.stringify(assign));
        for (const t of used) form.append("musicFiles", t.file, t.name);
      } else if (customTrack) {
        form.set("music", "custom");
        form.set("musicFile", customTrack.file, customTrack.name);
      } else if (music === "astryx" || astryxTrackId) {
        form.set("music", "astryx");
        if (astryxTrackId) form.set("astryxTrack", astryxTrackId);
      } else {
        form.set("music", music);
      }
      form.set("durationSec", String(defaultDurationSec));
      form.set("brollMode", brollMode);
      form.set(
        "scriptsJson",
        JSON.stringify(
          renderPlan.map((c) => ({
            id: c.id,
            title: c.title,
            stickyText: c.stickyText,
            body: c.body,
            durationSec: c.durationSec,
            job: c.job,
            why: c.why,
            styleId: c.styleId,
            captionDesign: c.captionDesign,
          })),
        ),
      );
      if (packSource === "mriliquid" || packSource === "luxury") {
        form.set("pack", packSource);
      } else if (packSource === "found" && packPreview?.findId) {
        form.set("foundId", packPreview.findId);
      } else {
        for (const f of files) form.append("clips", f);
      }
      const res = await fetch("/api/clip-gen/create", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        jobId?: string;
        error?: string;
        videos?: Array<{
          scriptId: string;
          title?: string;
          status?: RenderClipStatus;
        }>;
      };
      if (!res.ok || !json.jobId) {
        throw new Error(json.error || "Could not generate videos.");
      }

      const jobId = json.jobId;
      setRenderPhase("rendering");
      if (json.videos?.length) {
        setRenderClips((prev) =>
          prev.map((c) => {
            const row = json.videos?.find((v) => v.scriptId === c.id);
            return row?.status ? { ...c, status: row.status } : c;
          }),
        );
      }

      // Start render in the background; poll status so the board fills in live.
      void fetch("/api/clip-gen/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      }).catch(() => {
        /* poll loop surfaces failures */
      });

      const pollUntilDone = async () => {
        const deadline = Date.now() + 15 * 60 * 1000;
        while (Date.now() < deadline) {
          await new Promise((r) => window.setTimeout(r, 900));
          const poll = await fetch(
            `/api/clip-gen/jobs?jobId=${encodeURIComponent(jobId)}`,
          );
          const payload = (await poll.json()) as {
            status?: string;
            error?: string;
            videos?: Array<{
              scriptId: string;
              title?: string;
              status?: RenderClipStatus;
            }>;
          };
          if (!poll.ok) {
            throw new Error(payload.error || "Lost render job.");
          }
          if (payload.videos?.length) {
            setRenderClips((prev) => {
              const byId = new Map(
                payload.videos!.map((v) => [v.scriptId, v] as const),
              );
              return prev.map((c) => {
                const row = byId.get(c.id);
                if (!row?.status) return c;
                return {
                  ...c,
                  title: row.title || c.title,
                  status: row.status,
                };
              });
            });
          }
          const videos = payload.videos ?? [];
          const pending = videos.some(
            (v) => v.status === "pending" || v.status === "rendering",
          );
          const jobDone =
            payload.status === "ready" ||
            payload.status === "error" ||
            (videos.length > 0 && !pending && payload.status !== "queued");
          if (jobDone) {
            if (
              payload.status === "error" &&
              videos.every((v) => v.status === "error")
            ) {
              throw new Error(payload.error || "All renders failed.");
            }
            return;
          }
        }
        throw new Error("Render timed out. Open results to check status.");
      };

      await pollUntilDone();
      router.push(
        `/tools/clip-generator/results?jobId=${encodeURIComponent(jobId)}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generate failed.");
      setBusy(false);
    }
  };

  const musicSummary = (() => {
    if (music === "astryx") {
      return astryxReady
        ? `ASTRYX mix · ${astryxTracks.length}`
        : "ASTRYX library";
    }
    const astryxId = parseAstryxMusicId(music);
    if (astryxId) {
      return (
        astryxTracks.find((t) => t.id === astryxId)?.name.replace(
          /\.[^.]+$/,
          "",
        ) || "ASTRYX track"
      );
    }
    if (music === "catalogue") {
      return `${customMusicTracks.length} track${customMusicTracks.length === 1 ? "" : "s"} · mix`;
    }
    const customId = parseCustomMusicId(music);
    if (customId) {
      return (
        customMusicTracks.find((t) => t.id === customId)?.name.replace(
          /\.[^.]+$/,
          "",
        ) || "Custom track"
      );
    }
    if (music === "auto") return "Auto bed";
    if (music === "original") return "Original audio";
    return VIRAL_BEDS.find((b) => b.id === music)?.label ?? music;
  })();
  const styleSummary =
    CLIP_GEN_STYLES.find((s) => s.id === style)?.label ?? style;
  const packSummary =
    packSource === "found" ||
    packSource === "mriliquid" ||
    packSource === "luxury"
      ? `${packPreview?.total ?? 0} clips · ${packPreview?.label ?? packSource}`
      : files.length
        ? `${files.length} upload${files.length === 1 ? "" : "s"}`
        : "No B-roll yet";

  if (planBusy) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-[1600px] flex-col md:h-[calc(100dvh-3.5rem-1rem)]">
        <div className="clip-gen-shell app-surface flex min-h-0 flex-1 overflow-hidden border-border bg-card md:rounded-xl md:border">
          <PlanProgressScreen
            clipCount={clipCount}
            goal={goal}
            progress={planProgress}
          />
        </div>
      </div>
    );
  }

  if (busy && renderClips.length > 0) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-[1600px] flex-col md:h-[calc(100dvh-3.5rem-1rem)]">
        <div className="clip-gen-shell app-surface flex min-h-0 flex-1 overflow-hidden border-border bg-card md:rounded-xl md:border">
          <RenderProgressScreen
            clips={renderClips}
            phase={renderPhase}
            fallbackStyleId={style}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1600px] flex-col",
        step === "brief"
          ? "h-[calc(100dvh-3.5rem)] min-h-0 md:h-[calc(100dvh-3.5rem-1rem)] md:min-h-[620px]"
          : "min-h-[70vh] pb-6 md:pb-6",
      )}
    >
      <NicheAutofillModal
        open={autofillOpen}
        onClose={() => setAutofillOpen(false)}
        onPick={(preset) => void applyNicheAutofill(preset)}
      />
      <MusicPickerModal
        open={musicOpen}
        onClose={() => setMusicOpen(false)}
        value={music}
        onChange={setMusic}
        options={musicOptions}
        customCount={customMusicTracks.length}
        onUpload={addCustomMusicFiles}
        onClearCatalogue={() => {
          setCustomMusicTracks([]);
          setMusic("auto");
        }}
        onRemoveTrack={removeCustomMusicTrack}
      />
      <div className="clip-gen-shell app-surface flex min-h-0 flex-1 flex-col overflow-hidden border-border bg-card md:rounded-xl md:border">
        <header className="clip-gen-divider shrink-0 border-b border-border px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:px-5 md:py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-card to-secondary text-foreground shadow-sm ring-1 ring-border md:size-8 md:rounded-lg">
                <GalleryVerticalEnd className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-semibold tracking-tight md:text-lg md:font-medium">
                  Clip Generator
                </h1>
                <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
                  Script → clips → look → queue
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 shrink-0 gap-1.5 rounded-full px-3 font-normal md:h-8"
              disabled={busy || packBusy || planBusy}
              onClick={() => setAutofillOpen(true)}
            >
              {packBusy ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-3.5" aria-hidden />
              )}
              <span className="sm:hidden">Fill</span>
              <span className="hidden sm:inline">Auto-fill</span>
            </Button>
          </div>
          <div className="mt-2.5 flex rounded-full bg-muted/60 p-1 md:mt-2 md:w-fit">
            {(
              [
                ["brief", "Brief"],
                ["queue", "Queue"],
                ["render", "Render"],
              ] as const
            ).map(([id, label], i) => {
              const active =
                (id === "brief" && step === "brief") ||
                (id === "queue" && step === "queue") ||
                (id === "render" && step === "queue" && plan.length > 0);
              return (
                <span
                  key={id}
                  className={cn(
                    "flex-1 rounded-full px-3 py-1.5 text-center text-[11px] font-semibold tracking-wide md:flex-none",
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground",
                  )}
                >
                  <span className="md:hidden">{i + 1}. {label}</span>
                  <span className="hidden md:inline">
                    {i + 1} · {label}
                  </span>
                </span>
              );
            })}
          </div>
        </header>

        {importLabel ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/20 px-4 py-1.5 text-sm md:px-5">
            <p className="truncate text-[12px]">
              <span className="text-muted-foreground">Imported · </span>
              <span className="font-medium">{importLabel}</span>
            </p>
            <button
              type="button"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setImportLabel(null);
                setImportPosts([]);
              }}
              aria-label="Clear import label"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        {step === "brief" ? (
          <>
            <div className="clip-gen-divider flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-y-contain px-4 py-4 lg:contents lg:space-y-0 lg:overflow-visible lg:px-0 lg:py-0">
              {/* 1 · Script */}
              <section className="flex min-h-0 flex-col gap-3 lg:col-span-4 lg:gap-2.5 lg:overflow-y-auto lg:p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      1 · Script
                    </p>
                    <p className="text-base font-semibold md:text-sm md:font-medium">
                      What to say
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 rounded-full px-3 text-[12px] font-normal md:h-7 md:px-2 md:text-[11px]"
                      disabled={busy}
                      onClick={pullViralScripts}
                    >
                      Viral
                    </Button>
                    <label
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-9 cursor-pointer rounded-full px-3 text-[12px] font-normal md:h-7 md:px-2 md:text-[11px]",
                      )}
                    >
                      Import
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          void importBlastPackFile(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>

                <input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Goal - e.g. book discovery calls"
                  className="clip-gen-field w-full rounded-xl border border-border bg-background px-3.5 py-3 text-base outline-none focus:border-primary/40 md:rounded-lg md:py-2 md:text-sm"
                />

                <div className="flex min-h-0 flex-col gap-1.5 lg:flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] font-medium">Source scripts</p>
                    {importPosts.length ? (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {importPosts.length} posts
                      </span>
                    ) : null}
                  </div>
                  <textarea
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    onBlur={() => {
                      const text = sourceText.trim();
                      if (
                        text.startsWith("{") &&
                        text.includes("end.clip-blast-pack")
                      ) {
                        maybeParsePastedBlastPack(text);
                      }
                    }}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      if (
                        text.trim().startsWith("{") &&
                        text.includes("end.clip-blast-pack")
                      ) {
                        e.preventDefault();
                        if (!maybeParsePastedBlastPack(text)) {
                          setSourceText(text);
                        }
                      }
                    }}
                    placeholder={`Paste scripts or blast-pack JSON\n\nHook line\nBody…\n\n---\n\nNext clip`}
                    className="clip-gen-field min-h-[160px] w-full resize-none rounded-xl border border-border bg-background px-3.5 py-3 font-mono text-[13px] leading-relaxed outline-none focus:border-primary/40 dark:bg-gradient-to-b dark:from-white/5 dark:to-transparent md:min-h-[140px] md:flex-1 md:rounded-lg md:px-3 md:py-2.5 md:text-[12px]"
                  />
                </div>

                <BriefCollapsible
                  title="Batch"
                  summary={`${clipCount} clips${
                    batchCustomOpen || !isClipGenBatchPreset(clipCount)
                      ? ` · custom /${CLIP_GEN_BATCH_MAX}`
                      : ""
                  }`}
                  badge={`${clipCount}/${
                    batchCustomOpen || !isClipGenBatchPreset(clipCount)
                      ? CLIP_GEN_BATCH_MAX
                      : CLIP_GEN_BATCH_PRESET_MAX
                  }`}
                  open={briefSection === "batch"}
                  onOpenChange={setBriefSectionOpen("batch")}
                >
                  <div className="grid grid-cols-5 gap-1">
                    {CLIP_GEN_BATCH_PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setBatchCustomOpen(false);
                          setClipCount(n);
                        }}
                        className={cn(
                          "min-h-11 rounded-md border py-3 font-mono text-[13px] tabular-nums transition",
                          !batchCustomOpen && clipCount === n
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background hover:border-primary/35",
                        )}
                      >
                        {n}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setBatchCustomOpen(true);
                        if (isClipGenBatchPreset(clipCount)) {
                          setClipCount(
                            Math.min(
                              CLIP_GEN_BATCH_MAX,
                              CLIP_GEN_BATCH_PRESET_MAX + 1,
                            ),
                          );
                        }
                        window.setTimeout(
                          () => batchCustomInputRef.current?.focus(),
                          20,
                        );
                      }}
                      className={cn(
                        "min-h-11 rounded-md border py-3 text-[12px] font-medium transition",
                        batchCustomOpen || !isClipGenBatchPreset(clipCount)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background hover:border-primary/35",
                      )}
                      title={`Custom count up to ${CLIP_GEN_BATCH_MAX}`}
                    >
                      Custom
                    </button>
                  </div>
                  {batchCustomOpen || !isClipGenBatchPreset(clipCount) ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setClipCount((n) => clampClipCount(n - 1, 1))
                        }
                        className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-background"
                        aria-label="Fewer"
                      >
                        <Minus className="size-3" />
                      </button>
                      <input
                        ref={batchCustomInputRef}
                        type="number"
                        min={1}
                        max={CLIP_GEN_BATCH_MAX}
                        value={clipCount}
                        onChange={(e) => {
                          setBatchCustomOpen(true);
                          if (e.target.value === "") return;
                          setClipCount(
                            clampClipCount(e.target.value, clipCount),
                          );
                        }}
                        className="clip-gen-field min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-center font-mono text-sm tabular-nums outline-none focus:border-primary/40"
                        aria-label="Custom clip count"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setClipCount((n) =>
                            clampClipCount(n + 1, CLIP_GEN_BATCH_MAX),
                          )
                        }
                        className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-background"
                        aria-label="More"
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <input
                      type="range"
                      min={1}
                      max={CLIP_GEN_BATCH_PRESET_MAX}
                      value={Math.min(clipCount, CLIP_GEN_BATCH_PRESET_MAX)}
                      onChange={(e) => {
                        setBatchCustomOpen(false);
                        setClipCount(
                          clampClipCount(e.target.value, clipCount),
                        );
                      }}
                      className="w-full accent-foreground"
                      aria-label="Batch size"
                    />
                  )}
                  {(batchCustomOpen || !isClipGenBatchPreset(clipCount)) &&
                  clipCount > CLIP_GEN_BATCH_PRESET_MAX ? (
                    <p className="text-[10px] text-muted-foreground">
                      Large batch · up to {CLIP_GEN_BATCH_MAX} · keep the tab
                      open while it runs
                    </p>
                  ) : null}
                </BriefCollapsible>

                <BriefCollapsible
                  title="Length & B-roll edit"
                  summary={`${defaultDurationSec}s · ${brollMode === "cuts" ? "multi cuts" : "one clip"}`}
                  open={briefSection === "length"}
                  onOpenChange={setBriefSectionOpen("length")}
                >
                  <label className="flex items-center justify-between text-[12px] font-medium">
                    <span>Default length</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {defaultDurationSec}s
                    </span>
                  </label>
                  <input
                    type="range"
                    min={6}
                    max={24}
                    value={defaultDurationSec}
                    onChange={(e) =>
                      setDefaultDurationSec(clampClipDuration(e.target.value))
                    }
                    className="w-full accent-foreground"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBrollMode("cuts")}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 text-left text-[11px]",
                        brollMode === "cuts"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border",
                      )}
                    >
                      Multi cuts
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrollMode("single")}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 text-left text-[11px]",
                        brollMode === "single"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border",
                      )}
                    >
                      One clip
                    </button>
                  </div>
                </BriefCollapsible>

                <BriefCollapsible
                  title="Niche & audience"
                  summary={
                    [niche, audience].filter(Boolean).join(" · ") || "Optional"
                  }
                  open={briefSection === "audience"}
                  onOpenChange={setBriefSectionOpen("audience")}
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      value={niche}
                      onChange={(e) => setNiche(e.target.value)}
                      placeholder="Niche"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none"
                    />
                    <input
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      placeholder="Audience"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none"
                    />
                  </div>
                </BriefCollapsible>
              </section>

              {/* 2 · Clips */}
              <section className="flex min-h-0 flex-col gap-3 border-t border-border/70 pt-5 lg:col-span-4 lg:gap-2.5 lg:overflow-y-auto lg:border-t-0 lg:p-4 lg:pt-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      2 · Clips
                    </p>
                    <p className="text-base font-semibold md:text-sm md:font-medium">
                      B-roll pack
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {packSummary}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 gap-1.5 rounded-full px-3 font-normal md:h-8"
                    disabled={busy || packBusy || planBusy || !hasSource}
                    onClick={() => void autoFindClips()}
                  >
                    {packBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Search className="size-3.5" aria-hidden />
                    )}
                    Auto find
                  </Button>
                </div>

                {isDev ? (
                  <div className="flex flex-wrap gap-1">
                    {LOCAL_PACK_BUTTONS.map((p) => {
                      const active = packSource === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={busy || packBusy}
                          onClick={() => void pullLocalPack(p.id)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border hover:border-primary/40",
                          )}
                        >
                          {packBusy && active ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Film className="size-3" />
                          )}
                          {p.label.replace(/^Pack · /, "")}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {(packSource === "mriliquid" ||
                  packSource === "luxury" ||
                  packSource === "found") &&
                packPreview ? (
                  <div className="clip-gen-panel flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">
                          {packPreview.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {packPreview.total} clip
                          {packPreview.total === 1 ? "" : "s"} in pack
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 shrink-0 px-2 text-[11px] font-normal"
                        onClick={() => {
                          setPackSource("upload");
                          setPackPreview(null);
                          setPackPreviewExpanded(false);
                        }}
                      >
                        Uploads
                      </Button>
                    </div>
                    <div
                      className={cn(
                        BROLL_THUMB_GRID,
                        packPreviewExpanded &&
                          "max-h-[min(42dvh,360px)] overflow-y-auto overscroll-contain pr-0.5",
                      )}
                    >
                      {(packPreviewExpanded
                        ? packPreview.sample
                        : packPreview.sample.slice(0, PACK_PREVIEW_COLLAPSED)
                      ).map((c, i) => (
                        <div
                          key={c.code}
                          className="group relative aspect-[9/16] overflow-hidden rounded-xl border border-border/70 bg-muted shadow-sm transition hover:border-primary/40 hover:shadow-md"
                        >
                          {c.thumb || c.video ? (
                            <LazyBrollThumb
                              kind={c.thumb ? "image" : "video"}
                              src={(c.thumb || c.video)!}
                              poster={c.thumb}
                              sizes="120px"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center">
                              <Film className="size-4 opacity-40" />
                            </div>
                          )}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] bg-gradient-to-t from-black/55 to-transparent px-1.5 pb-1.5 pt-5">
                            <span className="font-mono text-[9px] tabular-nums text-white/90">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                          </div>
                        </div>
                      ))}
                      {!packPreviewExpanded &&
                      packPreview.sample.length > PACK_PREVIEW_COLLAPSED ? (
                        <button
                          type="button"
                          onClick={() => setPackPreviewExpanded(true)}
                          className="group relative flex aspect-[9/16] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-border/80 bg-background/80 text-muted-foreground shadow-sm transition hover:border-primary/40 hover:bg-muted/40 hover:text-foreground"
                          aria-label={`View all ${packPreview.total} clips`}
                        >
                          <Images className="size-5 opacity-70 transition group-hover:opacity-100" />
                          <span className="px-1 text-center text-[10px] font-medium leading-tight">
                            View all
                          </span>
                          <span className="font-mono text-[9px] tabular-nums opacity-70">
                            {packPreview.total}
                          </span>
                        </button>
                      ) : null}
                    </div>
                    {packPreviewExpanded &&
                    packPreview.sample.length > PACK_PREVIEW_COLLAPSED ? (
                      <button
                        type="button"
                        className="self-start rounded-full border border-border bg-background px-3 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                        onClick={() => setPackPreviewExpanded(false)}
                      >
                        Show less
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    className={cn(
                      "clip-gen-field flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-3 py-8 text-center transition md:min-h-[120px] md:flex-1 md:rounded-xl md:py-6",
                      dragging
                        ? "border-primary/50 bg-white"
                        : "border-border bg-background hover:border-primary/40 active:bg-muted/30 dark:bg-gradient-to-b dark:from-white/5 dark:to-transparent",
                    )}
                  >
                    <Upload className="size-5 opacity-70 md:size-4" aria-hidden />
                    <span className="text-base font-medium md:text-sm">
                      {files.length
                        ? `${files.length} file${files.length === 1 ? "" : "s"}`
                        : "Tap to add B-roll"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      MP4 / MOV / JPG / PNG
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => onFiles(e.target.files)}
                    />
                  </label>
                )}

                {files.length && packSource === "upload" ? (
                  <div className="clip-gen-panel flex min-h-0 flex-col gap-3 overflow-hidden rounded-xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-medium">
                        {files.length} upload{files.length === 1 ? "" : "s"}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] font-normal"
                        onClick={() => {
                          setFiles([]);
                          setUploadPreviewExpanded(false);
                        }}
                      >
                        Clear
                      </Button>
                    </div>
                    <div
                      className={cn(
                        BROLL_THUMB_GRID,
                        uploadPreviewExpanded &&
                          "max-h-[min(42dvh,360px)] overflow-y-auto overscroll-contain pr-0.5",
                      )}
                    >
                      {(uploadPreviewExpanded
                        ? files
                        : files.slice(0, PACK_PREVIEW_COLLAPSED)
                      ).map((f, i) => {
                        const url = fileUrls[i];
                        const isVid = f.type.startsWith("video/");
                        return (
                          <div
                            key={`${f.name}-${f.size}`}
                            className="group relative aspect-[9/16] overflow-hidden rounded-xl border border-border/70 bg-muted shadow-sm transition hover:border-primary/40 hover:shadow-md"
                            title={f.name}
                          >
                            {url ? (
                              <LazyBrollThumb
                                kind={isVid ? "video" : "image"}
                                src={url}
                                sizes="120px"
                              />
                            ) : null}
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] flex items-end justify-between bg-gradient-to-t from-black/55 to-transparent px-1.5 pb-1.5 pt-5">
                              <span className="font-mono text-[9px] tabular-nums text-white/90">
                                {String(i + 1).padStart(2, "0")}
                              </span>
                              {isVid ? (
                                <span className="rounded bg-black/45 px-1 py-0.5 text-[8px] font-medium tracking-wide text-white/90">
                                  VID
                                </span>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                      {!uploadPreviewExpanded &&
                      files.length > PACK_PREVIEW_COLLAPSED ? (
                        <button
                          type="button"
                          onClick={() => setUploadPreviewExpanded(true)}
                          className="group relative flex aspect-[9/16] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-border/80 bg-background/80 text-muted-foreground shadow-sm transition hover:border-primary/40 hover:bg-muted/40 hover:text-foreground"
                          aria-label={`View all ${files.length} uploads`}
                        >
                          <Images className="size-5 opacity-70 transition group-hover:opacity-100" />
                          <span className="px-1 text-center text-[10px] font-medium leading-tight">
                            View all
                          </span>
                          <span className="font-mono text-[9px] tabular-nums opacity-70">
                            {files.length}
                          </span>
                        </button>
                      ) : null}
                    </div>
                    {uploadPreviewExpanded &&
                    files.length > PACK_PREVIEW_COLLAPSED ? (
                      <button
                        type="button"
                        className="self-start rounded-full border border-border bg-background px-3 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                        onClick={() => setUploadPreviewExpanded(false)}
                      >
                        Show less
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </section>

              {/* 3 · Look */}
              <section className="flex min-h-0 flex-col gap-3 border-t border-border/70 pt-5 lg:col-span-4 lg:gap-2.5 lg:overflow-y-auto lg:border-t-0 lg:p-4 lg:pt-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                      3 · Look
                    </p>
                    <p className="text-base font-semibold md:text-sm md:font-medium">
                      Music & style
                    </p>
                  </div>
                  <PhonePreview styleId={style} className="hidden xl:block" />
                </div>

                <div className="clip-gen-panel space-y-1.5 rounded-2xl border border-border bg-muted/25 p-3 md:rounded-lg md:p-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium">
                    <Music2 className="size-3.5" aria-hidden />
                    Music
                  </div>
                  <div className="flex items-stretch gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMusicOpen(true)}
                      className="clip-gen-field flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-left transition hover:border-primary/40 active:bg-muted/40 md:min-h-0 md:rounded-lg md:px-3 md:py-2"
                      aria-label="Choose background music"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {musicSummary}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {astryxReady
                            ? `ASTRYX library · ${astryxTracks.length} tracks`
                            : customMusicTracks.length
                              ? `${customMusicTracks.length} in catalogue`
                              : "Beds + your uploads"}
                        </span>
                      </span>
                      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMusicOpen(true)}
                      className="clip-gen-field inline-flex w-12 shrink-0 items-center justify-center self-stretch rounded-xl border border-border bg-background text-muted-foreground transition hover:border-primary/40 hover:text-foreground md:w-11 md:rounded-lg"
                      title="Browse music"
                      aria-label="Browse music"
                    >
                      <Search className="size-3.5" aria-hidden />
                    </button>
                    <label
                      className="clip-gen-field inline-flex w-12 shrink-0 cursor-pointer items-center justify-center self-stretch rounded-xl border border-border bg-background text-muted-foreground transition hover:border-primary/40 hover:text-foreground md:w-11 md:rounded-lg"
                      title="Upload audio to catalogue"
                    >
                      <Upload className="size-3.5" aria-hidden />
                      <span className="sr-only">Upload audio</span>
                      <input
                        type="file"
                        accept={CUSTOM_MUSIC_ACCEPT}
                        multiple
                        className="sr-only"
                        onChange={(e) => {
                          addCustomMusicFiles(e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busy || designBusy}
                    onClick={randomizeStyleAll}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-medium md:min-h-0 md:rounded-md md:px-2 md:py-1 md:text-[11px]",
                      styleMode === "random-all"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border",
                    )}
                  >
                    <Dices className="size-3" />
                    Random
                  </button>
                  <button
                    type="button"
                    disabled={busy || designBusy}
                    onClick={randomizeStyleEach}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-medium md:min-h-0 md:rounded-md md:px-2 md:py-1 md:text-[11px]",
                      styleMode === "random-each"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border",
                    )}
                  >
                    <Dices className="size-3" />
                    Each different
                  </button>
                  <button
                    type="button"
                    disabled={busy || designBusy}
                    onClick={() => void endDecideDesigns()}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-medium md:min-h-0 md:rounded-md md:px-2 md:py-1 md:text-[11px]",
                      styleMode === "end-decide"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border",
                    )}
                  >
                    {designBusy ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <Wand2 className="size-3" />
                    )}
                    END decide
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-1.5">
                  {(stylesExpanded
                    ? [
                        ...CLIP_GEN_FEATURED_STYLE_IDS.flatMap((id) => {
                          const s = CLIP_GEN_STYLES.find((x) => x.id === id);
                          return s ? [s] : [];
                        }),
                        ...CLIP_GEN_STYLES.filter(
                          (s) => !CLIP_GEN_FEATURED_STYLE_ID_SET.has(s.id),
                        ),
                      ]
                    : CLIP_GEN_FEATURED_STYLE_IDS.flatMap((id) => {
                        const s = CLIP_GEN_STYLES.find((x) => x.id === id);
                        return s ? [s] : [];
                      })
                  ).map((s) => {
                    const active =
                      styleMode !== "end-decide" &&
                      (styleMode === "random-each"
                        ? plan.some((c) => c.styleId === s.id) || style === s.id
                        : style === s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setStyle(s.id);
                          setStyleMode("pick");
                          setPlan((prev) =>
                            prev.map((c) => ({
                              ...c,
                              styleId: s.id,
                              captionDesign: undefined,
                            })),
                          );
                        }}
                        className={cn(
                          "group flex flex-col overflow-hidden rounded-lg border text-left transition",
                          active
                            ? "border-primary ring-2 ring-primary/20"
                            : "border-border hover:border-primary/35",
                        )}
                        title={s.label}
                      >
                        <div className="relative aspect-[9/16] overflow-hidden bg-black">
                          <StyleCaptionPreview styleId={s.id} />
                        </div>
                        <p className="truncate px-1 py-1 text-[10px] font-medium leading-tight">
                          {s.label}
                        </p>
                      </button>
                    );
                  })}
                </div>
                {CLIP_GEN_STYLES.length > CLIP_GEN_FEATURED_STYLE_IDS.length ? (
                  <button
                    type="button"
                    className="text-left text-[11px] font-medium text-foreground underline-offset-2 hover:text-primary hover:underline"
                    onClick={() => setStylesExpanded((v) => !v)}
                  >
                    {stylesExpanded
                      ? "Show less templates"
                      : `View more templates (${CLIP_GEN_STYLES.length - CLIP_GEN_FEATURED_STYLE_IDS.length})`}
                  </button>
                ) : null}

                <div className="flex justify-center pt-1 xl:hidden">
                  <PhonePreview styleId={style} className="w-[96px] sm:w-[112px]" />
                </div>
              </section>
              </div>
            </div>

            <div className="clip-gen-divider clip-gen-safe-bottom shrink-0 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-md dark:bg-background/90 md:bg-muted/30 md:px-5 md:backdrop-blur-none dark:md:bg-gradient-to-r dark:md:from-white/5 dark:md:via-transparent dark:md:to-white/5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {error ? (
                    <p className="text-sm text-destructive">{error}</p>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-y-1 sm:justify-start">
                      <ReadyStep ok={hasSource} category="Script" />
                      <ReadyStep ok={hasPack} category="Clips" />
                      <ReadyStep ok={Boolean(style)} category="Style" />
                      <ReadyStep
                        ok={
                          music !== "" &&
                          (music !== "catalogue" ||
                            customMusicTracks.length > 0) &&
                          (!(music === "astryx" || music.startsWith("astryx:")) ||
                            astryxReady)
                        }
                        category="Music"
                        last
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={planBusy || !hasSource}
                  onClick={() => void buildQueue()}
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "h-12 w-full gap-2 rounded-xl text-[15px] font-semibold sm:h-10 sm:w-auto sm:rounded-lg sm:text-sm sm:font-medium",
                  )}
                >
                  {planBusy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <GalleryVerticalEnd className="size-4" aria-hidden />
                  )}
                  {planBusy ? "Building…" : `Build ${clipCount}-clip queue`}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain p-4 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold md:text-sm md:font-medium">
                    Visual queue
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {plan.length} clips planned
                    {strategyNote ? ` · ${strategyNote}` : ""}
                  </p>
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  <select
                    value={bulkStyleId}
                    onChange={(e) =>
                      setBulkStyleId(
                        (e.target.value || "") as ClipGenStyleId | "",
                      )
                    }
                    aria-label="Text style for every clip"
                    className="h-8 min-w-[8.5rem] rounded-md border border-border bg-background px-2 text-[12px] outline-none focus:border-primary/30"
                  >
                    {STYLE_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-[11px] font-normal"
                    disabled={!plan.length || !bulkStyleId}
                    onClick={() => {
                      if (!bulkStyleId) return;
                      setStyle(bulkStyleId);
                      setStyleMode("pick");
                      setPlan((prev) =>
                        prev.map((c) => ({
                          ...c,
                          styleId: bulkStyleId,
                          captionDesign: undefined,
                        })),
                      );
                    }}
                  >
                    Apply all
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-full font-normal md:h-8"
                    disabled={planBusy}
                    onClick={() => setStep("brief")}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-normal"
                    disabled={planBusy}
                    onClick={() => void buildQueue()}
                  >
                    {planBusy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : null}
                    Rebuild
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 font-normal"
                    disabled={designBusy || busy}
                    onClick={randomizeStyleEach}
                  >
                    <Dices className="size-3.5" />
                    Each
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 font-normal"
                    disabled={designBusy || busy}
                    onClick={() => void endDecideDesigns()}
                  >
                    {designBusy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="size-3.5" />
                    )}
                    END
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {plan.map((clip, index) => (
                  <QueueCard
                    key={clip.id}
                    clip={clip}
                    styleId={style}
                    media={
                      queueMediaList.length
                        ? queueMediaList[index] ?? null
                        : null
                    }
                    onChange={(next) =>
                      setPlan((prev) =>
                        prev.map((c, i) => (i === index ? next : c)),
                      )
                    }
                    onRemove={() =>
                      setPlan((prev) => prev.filter((_, i) => i !== index))
                    }
                  />
                ))}
              </div>
            </div>

            <div className="clip-gen-safe-bottom flex shrink-0 flex-col gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between md:bg-gradient-to-r md:from-white md:via-muted/20 md:to-white md:px-6 md:py-4 md:backdrop-blur-none dark:md:from-white/5 dark:md:via-transparent dark:md:to-white/5">
              <div className="min-w-0 text-center sm:text-left">
                {error ? (
                  <p className="text-sm text-destructive">{error}</p>
                ) : !hasPack ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    Add a B-roll pack on the brief step before rendering.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Renders on this machine · keep the tab open
                    {packSource === "mriliquid" || packSource === "luxury"
                      ? ` · ${packPreview?.label ?? "local pack"}`
                      : ""}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={busy || !plan.length || !hasPack}
                onClick={() => void renderBatch()}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-12 w-full gap-2 rounded-xl text-[15px] font-semibold sm:h-10 sm:w-auto sm:rounded-lg sm:text-sm sm:font-medium bg-gradient-to-r from-zinc-900 to-zinc-800 text-white shadow-lg shadow-black/10 hover:from-zinc-800 hover:to-zinc-700 dark:from-zinc-100 dark:to-white dark:text-zinc-900",
                )}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Clapperboard className="size-4" aria-hidden />
                )}
                {busy
                  ? "Rendering…"
                  : `Render ${plan.length} clip${plan.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
