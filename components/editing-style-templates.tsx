"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_ADJUST, DEFAULT_OUTPUT } from "@/lib/edit-grade";
import { DEFAULT_HOOK_LOOK } from "@/lib/edit-hooks";
import {
  EMPTY_FRAME,
  applyCaptionCasing,
  defaultLayers,
  defaultLook,
  svgForState,
  type EditDoc,
  type EditWord,
} from "@/lib/edit-overlay";
import {
  STYLE_TEMPLATES,
  applyStyleTemplate,
  matchingStyleTemplate,
  type StyleTemplate,
  type StyleTemplateId,
} from "@/lib/edit-style-templates";
import { type ApplyFn } from "@/components/editing-panels";
import { SectionTitle } from "@/components/editing-ui";
import { cn } from "@/lib/utils";

/** Short dummy lines for pack cards — never real transcript (avoids overflow). */
const DUMMY_CAPTION_1 = ["focus"];
const DUMMY_CAPTION_2 = ["be", "rich"];
const DUMMY_CAPTION_3 = ["this", "is", "it"];
const DUMMY_CAPTION_4 = ["you", "got", "this", "now"];
const DUMMY_HOOK = "WATCH THIS";
const DUMMY_HOOK_LINES = ["WATCH THIS"];
const DUMMY_DUAL_HOOK = ["START HERE", "WATCH THIS"];
const DUMMY_LETTERBOX_HOOK = ["WEEKEND PLANS?", "WATCH THIS"];
const DUMMY_LETTERBOX_CAPTION = ["work", "gives", "me", "money"];

/** Word count that matches each template’s pacing (short dummy only). */
function sampleCount(template: StyleTemplate): number {
  if (template.captionLook.wordsPerChunk === 1) return 1;
  if (template.id === "soft-lower") return 4;
  if (template.id === "letterbox-serif") return 4;
  if (template.id === "glow-lower") return 2;
  if (template.id === "bare-karaoke") return 3;
  if (template.captionLook.wrapLines) return 4;
  if (template.captionLook.wordsPerChunk && template.captionLook.wordsPerChunk > 0) {
    return Math.min(4, template.captionLook.wordsPerChunk);
  }
  return 3;
}

function dummyWordsForTemplate(template: StyleTemplate): string[] {
  const n = Math.max(1, sampleCount(template));
  const pool =
    template.id === "letterbox-serif"
      ? DUMMY_LETTERBOX_CAPTION
      : n <= 1
        ? DUMMY_CAPTION_1
        : n === 2
          ? DUMMY_CAPTION_2
          : n === 3
            ? DUMMY_CAPTION_3
            : DUMMY_CAPTION_4;
  const casing = template.captionLook.casing ?? "default";
  return pool.slice(0, n).map((w) => applyCaptionCasing(w, casing));
}

/**
 * Overlay SVG using the same look applyStyleTemplate would produce —
 * size / scale / y match the live player for that pack.
 */
export function templatePreviewSvg(
  template: StyleTemplate,
  _words?: EditWord[],
  captionLayout?: EditDoc["captionLayout"],
): string {
  const stub = applyStyleTemplate(
    {
      styleId: "captions",
      durationSec: 8,
      words: [],
      emphasis: [],
      captionHide: [],
      hookTitle: "",
      hookKicker: "",
      hookLines: [],
      hookTemplate: "bar",
      hookLook: { ...DEFAULT_HOOK_LOOK },
      hookSec: 2.2,
      callouts: [],
      zooms: [],
      cuts: [],
      inserts: [],
      popups: [],
      look: defaultLook("captions"),
      layers: defaultLayers("captions"),
      grade: "neutral",
      adjust: { ...DEFAULT_ADJUST },
      output: { ...DEFAULT_OUTPUT },
      audioCleanup: true,
      bgMusic: false,
      bgMusicBed: "auto",
      captionLayout: captionLayout ?? null,
    },
    template.id,
  );

  // Pack cards always use short dummy copy (ignore live transcript).
  const sample = dummyWordsForTemplate(template);
  const active = Math.min(1, Math.max(0, sample.length - 1));
  const isLetterbox = stub.hookTemplate === "letterbox" || template.id === "letterbox-serif";
  const isDual =
    stub.hookTemplate === "dual-pill" || stub.hookTemplate === "white-pill";
  const hookLines = isLetterbox
    ? DUMMY_LETTERBOX_HOOK
    : isDual
      ? DUMMY_DUAL_HOOK
      : DUMMY_HOOK_LINES;
  const headline = hookLines.join(" ");
  const secondary = stub.hookTemplate === "dual-pill" ? ["keep watching"] : [];

  // Keep type inside the card: clamp scale/y so big packs (glass/impact) don't spill.
  const rawScale = Number(stub.look.scale);
  const previewScale = Math.max(
    0.7,
    Math.min(
      template.id === "glass-block" ? 1.15 : template.id === "italic-impact" ? 1.05 : 1.1,
      Number.isFinite(rawScale) ? rawScale : 1,
    ),
  );
  const captionLook = {
    ...stub.look,
    x: 0.5,
    scale: previewScale,
    rotate: 0,
    wrapLines: stub.look.wrapLines === true,
    y:
      typeof stub.look.y === "number"
        ? Math.max(0.5, Math.min(0.6, stub.look.y))
        : 0.55,
  };
  const hookLook = {
    ...stub.hookLook,
    x: 0.5,
    scale: Math.min(
      1,
      typeof stub.hookLook?.scale === "number" ? stub.hookLook.scale : 1,
    ),
    y:
      typeof stub.hookLook?.y === "number"
        ? Math.min(0.18, Math.max(0.1, stub.hookLook.y))
        : 0.12,
  };

  return svgForState(
    {
      ...EMPTY_FRAME,
      chunk: {
        words: sample,
        active,
        emphasis: sample.map(() => false),
      },
      hook: headline || DUMMY_HOOK,
      hookLines,
      hookSecondaryLines: secondary,
      hookTemplate: isLetterbox ? "letterbox" : stub.hookTemplate,
      hookLook,
      hookEnter: 1,
      hookExit: 0,
      letterbox: isLetterbox || stub.layers.letterbox === true,
    },
    "captions",
    captionLook,
    { responsive: true },
  );
}

/** Neutral dark bed for lock-a-pack cards (not @mr.iliquid refs). */
const PACK_STOCK_VIDEO = "/editing/stock-preview.mp4";

export function StyleTemplateCard({
  template,
  active,
  onPick,
  videoSrc,
  posterSrc,
  words,
  captionLayout,
}: {
  template: StyleTemplate;
  active: boolean;
  onPick: () => void;
  /** User uploaded take. Falls back to a dark stock bed, not pack refs. */
  videoSrc?: string | null;
  posterSrc?: string | null;
  words?: EditWord[];
  captionLayout?: EditDoc["captionLayout"];
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // SVG overlays can float-diff SSR vs client (glow/glass filters) — paint after mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const overlay = useMemo(
    () =>
      mounted ? templatePreviewSvg(template, undefined, captionLayout) : "",
    [mounted, template, captionLayout],
  );
  const hasUserVideo = Boolean(videoSrc);
  const bedSrc = hasUserVideo ? videoSrc! : PACK_STOCK_VIDEO;

  return (
    <button
      type="button"
      title={template.summary}
      onClick={onPick}
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border text-left transition",
        active
          ? "border-emerald-500 ring-2 ring-emerald-500"
          : "border-border hover:border-foreground/40",
      )}
    >
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-black">
        {posterSrc && hasUserVideo ? (
          <img
            src={posterSrc}
            alt=""
            className="absolute inset-0 size-full object-cover object-center"
            draggable={false}
          />
        ) : null}
        <video
          ref={videoRef}
          key={bedSrc}
          muted
          playsInline
          loop
          autoPlay
          preload="metadata"
          poster={hasUserVideo ? posterSrc || undefined : undefined}
          className="absolute inset-0 size-full object-cover object-center opacity-90"
          src={bedSrc}
        />
        {/* Black wash so hook (top) + caption (mid) stay readable */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/25 to-black/50"
          aria-hidden
        />
        {mounted ? (
          <div
            className="pointer-events-none absolute inset-0 [&>svg]:absolute [&>svg]:inset-0 [&>svg]:size-full"
            dangerouslySetInnerHTML={{ __html: overlay }}
          />
        ) : (
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden
          />
        )}
      </div>
      <div className="border-t border-border px-2.5 py-2 sm:px-3 sm:py-2.5">
        <p className="text-[13px] font-medium leading-tight sm:text-sm">{template.label}</p>
        <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
          {template.hint}
        </p>
      </div>
    </button>
  );
}

export function StylesPanel({
  doc,
  apply,
  seek,
  jobId,
  previewUrl,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  seek: (t: number) => void;
  jobId?: string;
  previewUrl?: string | null;
}) {
  const activeId = matchingStyleTemplate(doc);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const posterSrc = jobId
    ? `/api/editing/frame?jobId=${encodeURIComponent(jobId)}&t=${Math.min(2, doc.durationSec * 0.3).toFixed(2)}&w=360`
    : null;

  const pick = (id: StyleTemplateId) => {
    apply((d) => applyStyleTemplate(d, id), `style-${id}`);
    seek(0.15);
  };

  const autoPick = async () => {
    if (!jobId || autoBusy) return;
    setAutoBusy(true);
    setAutoNote(null);
    try {
      const res = await fetch("/api/editing/style-pick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, edit: doc }),
      });
      const json = (await res.json()) as {
        edit?: EditDoc;
        pick?: { styleTemplate: string; reason: string; captionY: number; hookFont: string };
        error?: string;
      };
      if (!res.ok || !json.edit || !json.pick) {
        throw new Error(json.error || "Claude could not pick a style.");
      }
      apply(() => json.edit!, `style-auto-${json.pick.styleTemplate}`);
      seek(json.pick.styleTemplate === "letterbox-serif" ? 0.5 : 0.15);
      setAutoNote(
        `${json.pick.styleTemplate} · y ${json.pick.captionY.toFixed(2)} · ${json.pick.hookFont} · ${json.pick.reason}`,
      );
    } catch (e) {
      setAutoNote(e instanceof Error ? e.message : "Style pick failed.");
    } finally {
      setAutoBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle hint="Black bed · hook up top · captions mid">Templates</SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          Active pack drives hook + captions. Tweaks live in Text / Hooks.
          {!activeId ? " Custom mix. Pick a pack below or let Claude choose." : null}
        </p>
      </div>

      {jobId ? (
        <button
          type="button"
          disabled={autoBusy}
          onClick={() => void autoPick()}
          className={cn(
            "flex w-full items-start gap-3 rounded-2xl border border-border px-3.5 py-3 text-left transition hover:border-foreground/40",
            autoBusy && "opacity-70",
          )}
        >
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40">
            {autoBusy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="size-4" aria-hidden />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">
              {autoBusy ? "Claude looking at the take…" : "Let Claude pick"}
            </span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              Best pack, caption position, and hook font from the library.
            </span>
            {autoNote ? (
              <span className="mt-1.5 block text-[11px] leading-snug text-muted-foreground">
                {autoNote}
              </span>
            ) : null}
          </span>
        </button>
      ) : null}

      <div className="grid max-h-[min(48dvh,520px)] grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-0.5 sm:max-h-[58dvh] sm:grid-cols-3 sm:gap-2.5">
        {STYLE_TEMPLATES.map((t) => (
          <StyleTemplateCard
            key={t.id}
            template={t}
            active={activeId === t.id}
            onPick={() => pick(t.id)}
            videoSrc={previewUrl}
            posterSrc={posterSrc}
            words={doc.words}
            captionLayout={doc.captionLayout}
          />
        ))}
      </div>
    </div>
  );
}
