"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";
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
  applyStyleTemplate,
  featuredStyleTemplates,
  glowBloomForCaption,
  matchingStyleTemplate,
  moreStyleTemplates,
  softShadowForCaption,
  type StyleTemplate,
  type StyleTemplateId,
} from "@/lib/edit-style-templates";
import { type ApplyFn } from "@/components/editing-panels";
import { SectionTitle } from "@/components/editing-ui";
import { cn } from "@/lib/utils";

/** Short dummy lines for pack cards - never real transcript (avoids overflow). */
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
 * Overlay SVG using the same look applyStyleTemplate would produce -
 * size / scale / y match the live player for that pack.
 */
export function templatePreviewSvg(
  template: StyleTemplate,
  _words?: EditWord[],
  captionLayout?: EditDoc["captionLayout"],
  captionColor?: string | null,
  captionHighlightColor?: string | null,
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
  const colorOverride = String(captionColor ?? "").trim();
  const highlightOverride = String(captionHighlightColor ?? "").trim();
  const hasColorOverride = /^#[0-9A-Fa-f]{6}$/.test(colorOverride);
  const hasHighlightOverride = /^#[0-9A-Fa-f]{6}$/.test(highlightOverride);

  // Keep type inside the card: clamp scale/y so big packs (glass/impact) don't spill.
  const rawScale = Number(stub.look.scale);
  const previewScale = Math.max(
    0.7,
    Math.min(
      template.id === "glass-block" ? 1.15 : template.id === "italic-impact" ? 1.05 : 1.1,
      Number.isFinite(rawScale) ? rawScale : 1,
    ),
  );
  const fillForBloom = hasColorOverride
    ? colorOverride
    : hasHighlightOverride
      ? highlightOverride
      : stub.look.textColor;
  const autoBloom =
    stub.look.effect === "glow"
      ? glowBloomForCaption(fillForBloom)
      : stub.look.effect === "shadow"
        ? softShadowForCaption(fillForBloom)
        : null;
  const captionLook = {
    ...stub.look,
    ...(hasColorOverride
      ? {
          textColor: colorOverride,
          activeColor: hasHighlightOverride ? highlightOverride : colorOverride,
        }
      : hasHighlightOverride
        ? { activeColor: highlightOverride }
        : null),
    ...(autoBloom && (hasColorOverride || hasHighlightOverride)
      ? { shadowColor: autoBloom }
      : null),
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
  captionColor,
  captionHighlightColor,
  dense = false,
}: {
  template: StyleTemplate;
  active: boolean;
  onPick: () => void;
  /** User uploaded take. Falls back to a dark stock bed, not pack refs. */
  videoSrc?: string | null;
  posterSrc?: string | null;
  words?: EditWord[];
  captionLayout?: EditDoc["captionLayout"];
  /** Live caption colour override for Simplified Workflow previews. */
  captionColor?: string | null;
  /** Spoken-word highlight colour for Simplified Workflow previews. */
  captionHighlightColor?: string | null;
  /** Compact card for single-viewport Simplified Workflow. */
  dense?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // SVG overlays can float-diff SSR vs client (glow/glass filters) - paint after mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const overlay = useMemo(
    () =>
      mounted
        ? templatePreviewSvg(
            template,
            undefined,
            captionLayout,
            captionColor,
            captionHighlightColor,
          )
        : "",
    [mounted, template, captionLayout, captionColor, captionHighlightColor],
  );
  const hasUserVideo = Boolean(videoSrc);
  const bedSrc = hasUserVideo ? videoSrc! : PACK_STOCK_VIDEO;

  return (
    <button
      type="button"
      title={template.summary}
      onClick={onPick}
      className={cn(
        "group relative flex h-full min-h-0 flex-col overflow-hidden border text-left transition",
        dense ? "rounded-xl" : "w-full rounded-2xl",
        active
          ? "border-emerald-500"
          : "border-border hover:border-primary/40",
      )}
    >
      <div
        className={cn(
          "relative w-full shrink-0 overflow-hidden bg-black",
          dense ? "min-h-0 flex-1" : "aspect-[9/16]",
        )}
      >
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
      <div
        className={cn(
          "flex flex-col border-t border-white/10 bg-black",
          dense
            ? "shrink-0 px-2.5 py-2.5"
            : "flex-1 px-2.5 py-2.5 sm:px-3 sm:py-3",
          active && "bg-emerald-950",
        )}
      >
        <p
          className={cn(
            "tracking-tight",
            dense ? "text-[13px] leading-none" : "text-[13px] leading-tight sm:text-sm",
            active
              ? "font-semibold text-emerald-300"
              : "font-medium text-white",
          )}
        >
          {template.label}
        </p>
        <p
          className={cn(
            dense
              ? "mt-1 line-clamp-2 text-[10px] leading-snug"
              : "mt-0.5 line-clamp-2 text-[10px] leading-snug sm:text-[11px]",
            active ? "text-emerald-300/70" : "text-white/55",
          )}
        >
          {template.hint}
        </p>
      </div>
    </button>
  );
}

export function StylesPanel({
  doc,
  apply,
  jobId,
  previewUrl,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  jobId?: string;
  previewUrl?: string | null;
}) {
  const activeId = matchingStyleTemplate(doc);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const [stylesExpanded, setStylesExpanded] = useState(false);
  const posterSrc = jobId
    ? `/api/editing/frame?jobId=${encodeURIComponent(jobId)}&t=${Math.min(2, doc.durationSec * 0.3).toFixed(2)}&w=360`
    : null;

  const pick = (id: StyleTemplateId) => {
    apply((d) => applyStyleTemplate(d, id), `style-${id}`);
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
        throw new Error(json.error || "AI could not pick a style.");
      }
      apply(() => json.edit!, `style-auto-${json.pick.styleTemplate}`);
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
        <SectionTitle hint="black bed · hook up top · captions mid">Templates</SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          Active pack drives hook + captions. Tweaks live in Text / Hooks.
          {!activeId ? " Custom mix. Pick a pack below or let END choose." : null}
        </p>
      </div>

      {jobId ? (
        <button
          type="button"
          disabled={autoBusy}
          onClick={() => void autoPick()}
          className={cn(
            "flex w-full items-start gap-3 rounded-2xl border border-border px-3.5 py-3 text-left transition hover:border-primary/40",
            autoBusy && "opacity-70",
          )}
        >
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40">
            {autoBusy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Image
                src="/icon-512.png?v=mi-1"
                alt=""
                width={20}
                height={20}
                className="size-5 rounded-sm object-cover"
                unoptimized
                aria-hidden
              />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">
              {autoBusy ? "END looking at the take…" : "Let END pick"}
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

      <div className="grid max-h-[min(48dvh,520px)] grid-cols-2 gap-2.5 overflow-y-auto overscroll-contain p-0.5 pr-1 sm:max-h-[58dvh] sm:grid-cols-4 sm:gap-3">
        {(stylesExpanded
          ? [...featuredStyleTemplates(), ...moreStyleTemplates()]
          : featuredStyleTemplates()
        ).map((t) => (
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
      {moreStyleTemplates().length ? (
        <button
          type="button"
          className="text-left text-[11px] font-medium text-foreground underline-offset-2 hover:text-primary hover:underline"
          onClick={() => setStylesExpanded((v) => !v)}
        >
          {stylesExpanded
            ? "Show less templates"
            : `View more templates (${moreStyleTemplates().length})`}
        </button>
      ) : null}
    </div>
  );
}
