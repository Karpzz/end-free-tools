"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { DEFAULT_ADJUST, DEFAULT_OUTPUT } from "@/lib/edit-grade";
import { DEFAULT_HOOK_LOOK } from "@/lib/edit-hooks";
import {
  EMPTY_FRAME,
  applyCaptionCasing,
  cleanWord,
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

const FALLBACK_WORDS = ["this", "changes", "everything", "for", "you", "now"];
const LETTERBOX_HOOK_LINES = ["THINKING OF YOUR WEEKEND PLANS?", "WATCH THIS"];
const LETTERBOX_CAPTION_WORDS = ["work", "gives", "me", "money"];

/** Word count that matches each template’s ref pacing (so type scale reads right). */
function sampleCount(template: StyleTemplate): number {
  if (template.captionLook.wordsPerChunk === 1) return 1;
  if (template.id === "soft-lower") return 4;
  if (template.id === "letterbox-serif") return 4;
  if (template.id === "glow-lower") return 2;
  if (template.id === "bare-karaoke") return 3;
  if (template.captionLook.wrapLines) return 5;
  if (template.captionLook.wordsPerChunk && template.captionLook.wordsPerChunk > 0) {
    return Math.min(6, template.captionLook.wordsPerChunk);
  }
  return 3;
}

function sampleWordsForTemplate(
  template: StyleTemplate,
  words: EditWord[] | undefined,
): string[] {
  const fromDoc = (words ?? [])
    .map((w) => cleanWord(w.word))
    .filter(Boolean)
    .slice(0, 12);
  const pool =
    fromDoc.length >= 2
      ? fromDoc
      : template.id === "letterbox-serif"
        ? LETTERBOX_CAPTION_WORDS
        : FALLBACK_WORDS;
  const raw = pool.slice(0, Math.max(1, sampleCount(template)));
  const casing = template.captionLook.casing ?? "default";
  return raw.map((w) => applyCaptionCasing(w, casing));
}

/**
 * Overlay SVG using the same look applyStyleTemplate would produce —
 * size / scale / y match the live player for that pack.
 */
export function templatePreviewSvg(
  template: StyleTemplate,
  words?: EditWord[],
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

  const sample = sampleWordsForTemplate(template, words);
  const active = Math.min(1, Math.max(0, sample.length - 1));
  const isLetterbox = stub.hookTemplate === "letterbox" || template.id === "letterbox-serif";
  // Letterbox cards always show the cinema two-liner — never fall back to caption sample words.
  const letterboxLines =
    stub.hookLines?.length && stub.hookLines.some((l) => l.trim())
      ? stub.hookLines.map((l) => l.trim()).filter(Boolean)
      : LETTERBOX_HOOK_LINES;
  const headline = isLetterbox
    ? letterboxLines.join(" ")
    : stub.hookKicker?.trim() ||
      stub.hookTitle?.trim() ||
      (sample.length ? sample.slice(0, Math.min(2, sample.length)).join(" ") : "YOUR HOOK");
  const hookLines = isLetterbox
    ? letterboxLines
    : stub.hookTemplate === "dual-pill" || stub.hookTemplate === "white-pill"
      ? (stub.hookLines?.length
          ? stub.hookLines
          : headline.split(/\s+/).filter(Boolean).slice(0, 2))
      : stub.hookLines?.length
        ? stub.hookLines
        : [headline];
  const secondary =
    stub.hookTemplate === "dual-pill"
      ? (stub.hookKicker
          ? stub.hookKicker.split("\n").map((l) => l.trim()).filter(Boolean)
          : ["watch this"])
      : [];

  // Same OUT_W×OUT_H type as live/export — card only scales the 9:16 frame down.
  return svgForState(
    {
      ...EMPTY_FRAME,
      chunk: {
        words: sample,
        active,
        emphasis: sample.map(() => false),
      },
      hook: headline,
      hookLines,
      hookSecondaryLines: secondary,
      hookTemplate: isLetterbox ? "letterbox" : stub.hookTemplate,
      hookLook: stub.hookLook,
      hookEnter: 1,
      hookExit: 0,
      letterbox: isLetterbox || stub.layers.letterbox === true,
    },
    "captions",
    stub.look,
    { responsive: true },
  );
}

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
  /** User’s uploaded take — card previews this instead of the reference reel. */
  videoSrc?: string | null;
  posterSrc?: string | null;
  words?: EditWord[];
  captionLayout?: EditDoc["captionLayout"];
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hover, setHover] = useState(false);
  const overlay = useMemo(
    () => templatePreviewSvg(template, words, captionLayout),
    [template, words, captionLayout],
  );
  const hasUserVideo = Boolean(videoSrc);
  const stillSrc = posterSrc || (!hasUserVideo ? template.previewImage : null);
  // Local object-URL uploads have no frame poster — keep a light video underlay.
  const keepVideoMounted = hasUserVideo && !posterSrc;

  const play = () => {
    setHover(true);
    const v = videoRef.current;
    if (!v) return;
    if (hasUserVideo && videoSrc) {
      if (!v.getAttribute("src")) v.src = videoSrc;
    }
    try {
      v.currentTime = 0;
    } catch {
      /* ignore */
    }
    void v.play().catch(() => {});
  };

  const stop = () => {
    setHover(false);
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    try {
      v.currentTime = 0;
    } catch {
      /* ignore */
    }
    if (hasUserVideo && !keepVideoMounted) {
      v.removeAttribute("src");
      v.load();
    }
  };

  return (
    <button
      type="button"
      title={template.summary}
      onClick={onPick}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border text-left transition",
        active
          ? "border-emerald-500 ring-2 ring-emerald-500"
          : "border-border hover:border-foreground/40",
      )}
    >
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-neutral-950">
        {stillSrc ? (
          <img
            src={stillSrc}
            alt=""
            className={cn(
              "absolute inset-0 size-full object-cover object-center transition-opacity duration-200",
              hover ? "opacity-0" : "opacity-100",
            )}
            draggable={false}
          />
        ) : null}
        <video
          ref={videoRef}
          muted
          playsInline
          loop
          preload={keepVideoMounted ? "metadata" : "none"}
          poster={posterSrc || undefined}
          className={cn(
            "absolute inset-0 size-full object-cover object-center transition-opacity duration-200",
            hover || keepVideoMounted ? "opacity-100" : "opacity-0",
          )}
          src={
            keepVideoMounted
              ? videoSrc!
              : !hasUserVideo
                ? template.previewVideo
                : undefined
          }
        />
        <div
          className="pointer-events-none absolute inset-0 [&>svg]:absolute [&>svg]:inset-0 [&>svg]:size-full"
          dangerouslySetInnerHTML={{ __html: overlay }}
        />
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
        `${json.pick.styleTemplate} · y ${json.pick.captionY.toFixed(2)} · ${json.pick.hookFont} — ${json.pick.reason}`,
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
        <SectionTitle hint="Hover cards to preview on your take">Templates</SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          Active pack drives hook + captions. Tweaks live in Text / Hooks.
          {!activeId ? " Custom mix — pick a pack below or let Claude choose." : null}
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
