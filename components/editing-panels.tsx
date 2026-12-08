"use client";

/* eslint-disable @next/next/no-img-element -- job stills and stock thumbnails are dynamic, uncached URLs */

import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  Film,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import {
  ColorRow,
  CutTimeInput,
  Dropdown,
  MotionFields,
  RangeRow,
  SectionTitle,
  SmallBtn,
  TextField,
  Toggle,
  fmtCut,
} from "@/components/editing-ui";
import {
  DEFAULT_ADJUST,
  GRADE_LOOKS,
  OUTPUT_SIZES,
  isAdjusted,
  type GradeAdjust,
} from "@/lib/edit-grade";
import { POPUP_KIND_META, type PopupKind } from "@/lib/edit-graphics";
import { GRAPHIC_SOURCES, GRAPHIC_TEMPLATES, type GraphicSource, type GraphicTemplate } from "@/lib/edit-graphic-templates";
import {
  captionStyleHookLook,
  HOOK_TEMPLATES,
  type HookTemplateId,
} from "@/lib/edit-hooks";
import { beatFrameUrl, type EditIdeasPlan, type GradeSuggestion, type GraphicIdea, type IdeaBeat } from "@/lib/edit-ideas";
import {
  CALLOUT_MOTION_OFF,
  CALLOUT_MOTION_ON,
  applyCaptionTemplate,
  CAPTION_EFFECTS,
  CAPTION_FONTS,
  CAPTION_SIZES,
  CAPTION_TEMPLATES,
  DEFAULT_CALLOUT_MOTION,
  DEFAULT_GFX_MOTION,
  DEFAULT_HOOK_LOOK,
  DEFAULT_INSERT_MOTION,
  defaultLook,
  EMPTY_FRAME,
  HOOK_LOOK_PRESETS,
  HOOK_EFFECTS,
  HOOK_SECONDS,
  HOOK_SEC_MAX,
  HOOK_SEC_MIN,
  HOOK_SIZES,
  OUT_H,
  OUT_W,
  calloutMotionEnabled,
  clampHookSec,
  minPopupSeconds,
  overlayHiddenByCut,
  parseHookLines,
  playableTime,
  rescueRangeFromCuts,
  round2,
  sanitizeMotion,
  settledFramePopup,
  svgForState,
  type CaptionLook,
  type EditDoc,
  type EditInsert,
  type EditLayers,
  type EditPopup,
  type HookLook,
} from "@/lib/edit-overlay";
import {
  getViralBed,
  pickViralBed,
  resolveBgMusicBed,
  VIRAL_BEDS,
  VIRAL_MOODS,
  type BgMusicBedChoice,
  type ViralMood,
} from "@/lib/edit-music-catalog";
import { EDIT_THEMES, type EditThemeId } from "@/lib/editing";
import { ensurePublicStockThumb, localPacksEnabled } from "@/lib/editing-stock-public";
import type { StockMoment, StockOption } from "@/lib/editing-stock";
import { cn } from "@/lib/utils";

export type ApplyFn = (fn: (d: EditDoc) => EditDoc, key?: string) => void;

const sortByStart = <T extends { start: number }>(list: T[]) =>
  [...list].sort((a, b) => a.start - b.start);

/** Place a duplicate just after the original, clamped to the take. */
function duplicateRange(
  start: number,
  end: number,
  durationSec: number,
  gap = 0.15,
): { start: number; end: number } {
  const dur = Math.max(0.4, end - start);
  const nextStart = round2(Math.min(durationSec - 0.4, end + gap));
  const nextEnd = round2(Math.min(durationSec, nextStart + dur));
  return { start: nextStart, end: Math.max(nextStart + 0.4, nextEnd) };
}

export function samePopup(a: EditPopup, b: EditPopup): boolean {
  return (
    a.kind === b.kind &&
    a.start === b.start &&
    a.text === b.text &&
    (a.title ?? "") === (b.title ?? "") &&
    (a.items ?? []).join("|") === (b.items ?? []).join("|")
  );
}

function kindLabel(kind: PopupKind): string {
  return POPUP_KIND_META.find((k) => k.id === kind)?.label ?? kind;
}

function popupSummary(p: EditPopup): string {
  return [p.title, p.text, (p.items ?? []).join(", ")].filter(Boolean).join(" · ") || "Empty";
}

/** The finished graphic on its own, cropped to its card. */
function GraphicPreview({ doc, popup, className }: { doc: EditDoc; popup: EditPopup; className?: string }) {
  const svg = useMemo(() => {
    const centred = settledFramePopup({ ...popup, x: 0.5, y: 0.44, scale: 1 });
    const full = svgForState({ ...EMPTY_FRAME, popups: [centred] }, doc.styleId, doc.look, {
      responsive: true,
    });
    // Crop the 1080x1920 canvas to a window around the graphic.
    const w = 700;
    const h = 470;
    return full.replace(
      `viewBox="0 0 ${OUT_W} ${OUT_H}"`,
      `viewBox="${(OUT_W - w) / 2} ${OUT_H * 0.44 - h / 2} ${w} ${h}" preserveAspectRatio="xMidYMid meet"`,
    );
  }, [popup, doc.styleId, doc.look]);
  return (
    <div
      className={cn(
        "aspect-[700/470] w-full overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_center,#4a5563,#232a33)]",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Ideas                                                               */
/* ------------------------------------------------------------------ */

const NEW_GRAPHIC: Partial<Record<PopupKind, Partial<EditPopup>>> = {
  stat: { text: "87%", title: "What it measures" },
  bars: { title: "Title", items: ["One", "Two", "Three"], values: [60, 30, 10], unit: "%" },
  meter: { title: "Label", values: [75] },
  line: { title: "Growth", values: [2, 3, 5, 8, 13], items: ["Start", "Now"] },
  compare: { title: "Before and after", items: ["Before", "After"] },
  tier: {
    title: "Ranked",
    text: "This week",
    items: ["Alpha", "Beta", "Gamma", "Delta"],
    values: [0, 1, 2, 3],
  },
  panel: {
    title: "The tip",
    text: "6x",
    items: ["Start", "Now"],
    values: [20, 45, 70, 95],
    unit: "%",
  },
  checklist: { title: "Title", items: ["First point", "Second point", "Third point"] },
  chips: { title: "Title", items: ["One", "Two", "Three"] },
  steps: { title: "The process", items: ["Start", "Build", "Ship"] },
  prompt: { text: "Type the sentence here", title: "You ask" },
  cover: {
    items: ["FOR THIS", "CAROUSEL"],
    text: "Swipe →",
    unit: "bold",
    color: "#FFDE3C",
  },
  split: {
    text: "/rewrite",
    title: "Try this",
    items: ["Before", "After", "Model"],
    unit: "dark",
  },
  endcard: { title: "Thanks for watching", text: "Follow for more", items: ["Follow", "@you"] },
  cta: { title: "Follow for tips", text: "New every week", items: ["Follow"] },
  art: { text: "Idea", svg: '<circle cx="200" cy="200" r="90" fill="#FFE600"/><text x="200" y="215" text-anchor="middle" font-size="42" font-weight="700" fill="#111">AI</text>' },
  underline: { text: "KEY WORD" },
  stack: { items: ["Line one", "Line two", "Line three"] },
  orbit: { text: "FOCUS", color: "#39E1FF" },
  focus: {
    text: "Focus on every detail",
    items: ["Focus", "on", "every", "detail"],
    color: "#C5EF57",
  },
  glass: { text: "Key line", color: "#C5EF57" },
  rotate: {
    title: "Make it",
    text: "bold",
    items: ["bold", "electric", "alive", "effortless"],
    color: "#C5EF57",
  },
  flip: { text: "SUPPLY", title: "DEMAND", color: "#FFCD33" },
  wall: {
    text: "COPY PASTE SHIP",
    items: [
      "MOTION IS THE MESSAGE",
      "BUILT TO MOVE",
      "NEVER SITS STILL",
      "COPY PASTE SHIP",
      "CRAFT EVERY FRAME",
    ],
    color: "#C5EF57",
  },
  marker: { title: "Make your headline", text: "stand out", color: "#FDE047" },
  card: { title: "Title", items: ["One", "Two", "Three"] },
  burst: { text: "GO", color: "#A3FF12" },
  arrow: { text: "Look here", color: "#FFE600" },
  chip: { text: "NEW DROP", color: "#A3FF12" },
  badge: { text: "NEW", color: "#C5EF57" },
};

export function IdeasPanel({
  doc,
  apply,
  jobId,
  plan,
  loading,
  onGenerate,
  theme,
  onTheme,
  onPreview,
  previewing,
  onAdded,
  onFindClip,
  findingClip,
  now,
  seek,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  jobId: string;
  plan?: EditIdeasPlan;
  loading: boolean;
  onGenerate: (fresh: boolean) => void;
  theme: EditThemeId;
  onTheme: (id: EditThemeId) => void;
  onPreview: (popup: EditPopup | null) => void;
  previewing: EditPopup | null;
  onAdded: (popup: EditPopup) => void;
  onFindClip: (beat: IdeaBeat) => void;
  findingClip: string | null;
  now: () => number;
  seek: (t: number) => void;
}) {
  const [cloneSource, setCloneSource] = useState<GraphicSource | "all">("all");
  const isAdded = (idea: GraphicIdea) => doc.popups.some((p) => samePopup(p, idea.popup));

  const cloneTemplates = useMemo(
    () =>
      GRAPHIC_TEMPLATES.filter((t) => (cloneSource === "all" ? true : t.source === cloneSource)),
    [cloneSource],
  );

  const [previewTplId, setPreviewTplId] = useState<string | null>(null);

  const buildTemplatePopup = (tpl: GraphicTemplate, at: number): EditPopup => {
    const t = round2(Math.max(0, Math.min(doc.durationSec, at)));
    const hold = tpl.dwellSec ?? minPopupSeconds(tpl.kind) + 0.6;
    return {
      kind: tpl.kind,
      text: "LABEL",
      start: t,
      end: round2(Math.min(doc.durationSec, t + hold)),
      color: "#FFE600",
      x: 0.5,
      y: 0.26,
      ...(NEW_GRAPHIC[tpl.kind] ? { text: "", ...NEW_GRAPHIC[tpl.kind] } : {}),
      ...tpl.seed,
    };
  };

  const addClone = (tpl: GraphicTemplate) => {
    const popup = buildTemplatePopup(tpl, now());
    apply((d) => ({
      ...d,
      layers: { ...d.layers, popups: true },
      popups: sortByStart([...d.popups, popup]),
    }));
    setPreviewTplId(null);
    onAdded(popup);
    seek(popup.start + Math.min(1.2, (popup.end - popup.start) / 2));
  };

  const addIdea = (beat: IdeaBeat, idea: GraphicIdea) => {
    const others = beat.ideas.filter((i) => i.id !== idea.id).map((i) => i.popup);
    apply((d) => ({
      ...d,
      layers: { ...d.layers, popups: true },
      // Swapping: another idea from this part that overlaps is replaced.
      popups: sortByStart([
        ...d.popups.filter(
          (p) =>
            !samePopup(p, idea.popup) &&
            !others.some((o) => samePopup(o, p) && o.start < idea.popup.end && idea.popup.start < o.end),
        ),
        { ...idea.popup },
      ]),
    }));
    onAdded(idea.popup);
  };

  const removeIdea = (idea: GraphicIdea) =>
    apply((d) => ({ ...d, popups: d.popups.filter((p) => !samePopup(p, idea.popup)) }));

  const addTopPicks = () => {
    if (!plan) return;
    apply((d) => {
      const next = [...d.popups];
      for (const beat of plan.beats) {
        if (beat.ideas.some((i) => next.some((p) => samePopup(p, i.popup)))) continue;
        const pick = beat.ideas[0];
        if (!pick) continue;
        if (next.some((p) => p.start < pick.popup.end + 0.2 && pick.popup.start < p.end + 0.2)) continue;
        next.push({ ...pick.popup });
      }
      return { ...d, layers: { ...d.layers, popups: true }, popups: sortByStart(next) };
    });
  };

  const addedCount = plan
    ? plan.beats.filter((b) => b.ideas.some((i) => isAdded(i))).length
    : 0;

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <SectionTitle hint={`${GRAPHIC_TEMPLATES.length} ports`}>Clone library</SectionTitle>
        <p className="text-xs text-muted-foreground">
          Kinetic · Highlight · Glass · Social — SVG motion clocks, same in export. Drop any at the playhead; AI ideas prefer these kinds.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <SmallBtn active={cloneSource === "all"} onClick={() => setCloneSource("all")}>
            All styles
          </SmallBtn>
          {GRAPHIC_SOURCES.filter((s) => s.id !== "end").map((s) => (
            <SmallBtn
              key={s.id}
              active={cloneSource === s.id}
              onClick={() => setCloneSource(s.id)}
            >
              {s.label}
            </SmallBtn>
          ))}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {cloneTemplates.map((tpl) => {
            const preview = buildTemplatePopup(tpl, 0);
            const live = previewTplId === tpl.id;
            return (
              <div
                key={tpl.id}
                className={cn(
                  "overflow-hidden rounded-2xl border transition-colors",
                  live ? "border-foreground ring-1 ring-foreground/20" : "border-border hover:border-foreground/40",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (live) {
                      setPreviewTplId(null);
                      onPreview(null);
                      return;
                    }
                    const ghost = buildTemplatePopup(tpl, now());
                    setPreviewTplId(tpl.id);
                    onPreview(ghost);
                  }}
                  className="group relative block w-full"
                  aria-label={`Preview ${tpl.label}`}
                >
                  <GraphicPreview doc={doc} popup={preview} className="rounded-none" />
                  <span
                    className={cn(
                      "absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[10px] font-medium text-white backdrop-blur transition-opacity",
                      live ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <Play className="size-2.5" fill="currentColor" />
                    {live ? "Previewing" : "Preview"}
                  </span>
                </button>
                <div className="flex items-start gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{tpl.label}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {tpl.sourceLabel} · {tpl.hint}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addClone(tpl)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2.5 py-1.5 text-xs font-medium hover:border-foreground/40"
                  >
                    <Plus className="size-3" /> Add
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="space-y-3 border-t border-border pt-5">
        <SectionTitle hint={plan ? `${addedCount} of ${plan.beats.length} parts have a graphic` : undefined}>
          Graphic Ideas For Each Part
        </SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-[160px] items-center gap-2 text-xs text-muted-foreground">
            Style
            <Dropdown
              ariaLabel="Look style"
              size="sm"
              value={theme}
              onChange={(v) => onTheme(v as EditThemeId)}
              options={EDIT_THEMES.map((t) => ({
                value: t.id,
                label: t.label,
                hint: t.hint,
              }))}
              className="min-w-[140px] flex-1 text-foreground"
            />
          </label>
          <SmallBtn disabled={loading} onClick={() => onGenerate(Boolean(plan))}>
            {loading ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
            {plan ? "New Ideas" : "Get Ideas"}
          </SmallBtn>
          {plan ? (
            <SmallBtn disabled={loading} onClick={addTopPicks}>
              <Wand2 className="size-3" /> Add Top Pick To Every Part
            </SmallBtn>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/20 px-4 py-5 text-sm">
          <Loader2 className="size-4 shrink-0 animate-spin" />
          <div>
            <p className="font-medium">Watching your take</p>
            <p className="text-xs text-muted-foreground">
              Pulling a frame from each part, reading what is said, and designing graphics that fit
              around you — including BYQ / 21st / Aura clone kinds. About a minute.
            </p>
          </div>
        </div>
      ) : null}

      {!plan && !loading ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-border px-4 py-6 text-center">
          <Sparkles className="mx-auto size-5 text-muted-foreground" />
          <p className="text-sm font-medium">AI ideas for every part — clones preferred</p>
          <p className="mx-auto max-w-sm text-xs text-muted-foreground">
            The director leans on rotate, focus, flip, wall, glass, and marker ports when the line
            fits, plus stats and checklists when numbers land.
          </p>
          <button
            type="button"
            onClick={() => onGenerate(false)}
            className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            <Sparkles className="size-3.5" /> Get Ideas
          </button>
        </div>
      ) : null}

      {plan && !plan.vision ? (
        <p className="text-xs text-muted-foreground">
          These ideas come from the transcript only. Add a Claude API key to have frames analysed
          for placement and illustrations.
        </p>
      ) : null}

      {plan?.beats.map((beat, bi) => (
        <section key={beat.id} className="space-y-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
          <div className="flex gap-3">
            <img
              src={beatFrameUrl(jobId, beat.frameT)}
              alt=""
              loading="lazy"
              className="h-20 w-[45px] shrink-0 rounded-md bg-muted object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Part {bi + 1} · {fmtCut(doc.cuts, doc.durationSec, beat.start)} to{" "}
                {fmtCut(doc.cuts, doc.durationSec, beat.end)}
              </p>
              <p className="text-sm font-medium">{beat.summary || beat.spoken.slice(0, 90)}</p>
              {beat.summary ? (
                <p className="line-clamp-2 text-xs text-muted-foreground">“{beat.spoken}”</p>
              ) : null}
              {beat.broll ? (
                <button
                  type="button"
                  disabled={findingClip != null}
                  onClick={() => onFindClip(beat)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:border-foreground/40 hover:text-foreground disabled:opacity-50"
                >
                  {findingClip === beat.id ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Film className="size-3" />
                  )}
                  Add B-roll: {beat.broll}
                </button>
              ) : null}
            </div>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {beat.ideas.map((idea) => {
              const added = isAdded(idea);
              const live = previewing != null && samePopup(previewing, idea.popup);
              return (
                <div
                  key={idea.id}
                  className={cn(
                    "overflow-hidden rounded-2xl border transition-colors",
                    added ? "border-foreground ring-1 ring-foreground/20" : "border-border",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onPreview(live ? null : idea.popup)}
                    className="group relative block w-full"
                    aria-label={`Preview ${idea.label}`}
                  >
                    <GraphicPreview doc={doc} popup={idea.popup} className="rounded-none" />
                    <span
                      className={cn(
                        "absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[10px] font-medium text-white backdrop-blur transition-opacity",
                        live ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                      )}
                    >
                      <Play className="size-2.5" fill="currentColor" />
                      {live ? "Previewing" : "Preview On Video"}
                    </span>
                  </button>
                  <div className="flex items-start gap-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{idea.label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {kindLabel(idea.popup.kind)} ·{" "}
                        {fmtCut(doc.cuts, doc.durationSec, idea.popup.start)}
                        {idea.why ? ` · ${idea.why}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => (added ? removeIdea(idea) : addIdea(beat, idea))}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium",
                        added
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:border-foreground/40",
                      )}
                    >
                      {added ? <Check className="size-3" /> : <Plus className="size-3" />}
                      {added ? "Added" : "Add"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Graphics                                                            */
/* ------------------------------------------------------------------ */

const USES = {
  text: new Set<PopupKind>([
    "stat",
    "prompt",
    "underline",
    "focus",
    "glass",
    "rotate",
    "flip",
    "wall",
    "marker",
    "burst",
    "arrow",
    "chip",
    "badge",
    "orbit",
    "art",
  ]),
  title: new Set<PopupKind>([
    "stat",
    "bars",
    "meter",
    "line",
    "compare",
    "checklist",
    "chips",
    "steps",
    "prompt",
    "card",
    "rotate",
    "flip",
    "marker",
  ]),
  items: new Set<PopupKind>([
    "bars",
    "line",
    "compare",
    "checklist",
    "chips",
    "steps",
    "stack",
    "card",
    "focus",
    "rotate",
    "wall",
  ]),
  values: new Set<PopupKind>(["bars", "meter", "line", "compare"]),
};

const TEXT_LABEL: Partial<Record<PopupKind, string>> = {
  stat: "Number",
  prompt: "Typed sentence",
  art: "Caption",
  rotate: "Active word",
  flip: "From word",
  marker: "Highlighted phrase",
  wall: "Accent row",
  focus: "Fallback line",
};

function Collapsible({
  title,
  count,
  hint,
  swatches,
  defaultOpen,
  children,
}: {
  title: string;
  count?: number;
  hint?: string;
  swatches?: string[];
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span>{title}</span>
            {count ? <span className="font-mono text-[11px] text-muted-foreground">{count}</span> : null}
            {swatches?.length ? (
              <span className="inline-flex items-center gap-1">
                {swatches.map((c, i) => (
                  <span
                    key={`${c}-${i}`}
                    className="size-2.5 rounded-full border border-black/10 dark:border-white/20"
                    style={{ background: c }}
                  />
                ))}
              </span>
            ) : null}
          </span>
          {hint ? (
            <span className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">
              {hint}
            </span>
          ) : null}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-border p-3.5">{children}</div>
    </details>
  );
}


function graphicFromTemplate(tpl: GraphicTemplate, durationSec: number): EditPopup {
  const hold = tpl.dwellSec ?? minPopupSeconds(tpl.kind) + 0.6;
  return {
    kind: tpl.kind,
    text: "LABEL",
    start: 0,
    end: round2(Math.min(durationSec || hold, hold)),
    color: "#FFE600",
    x: 0.5,
    y: 0.26,
    ...(NEW_GRAPHIC[tpl.kind] ? { text: "", ...NEW_GRAPHIC[tpl.kind] } : {}),
    ...tpl.seed,
  };
}

function graphicFromKind(kind: PopupKind, durationSec: number): EditPopup {
  const hold = minPopupSeconds(kind) + 0.6;
  return {
    kind,
    text: "LABEL",
    start: 0,
    end: round2(Math.min(durationSec || hold, hold)),
    color: "#FFE600",
    x: 0.5,
    y: 0.26,
    ...(NEW_GRAPHIC[kind] ? { text: "", ...NEW_GRAPHIC[kind] } : {}),
  };
}

function GraphicThumb({
  doc,
  popup,
  label,
  hint,
  source,
  onPick,
}: {
  doc: EditDoc;
  popup: EditPopup;
  label: string;
  hint: string;
  source?: string;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="group overflow-hidden rounded-lg border border-border text-left transition hover:border-foreground/40"
    >
      <GraphicPreview doc={doc} popup={popup} className="rounded-none" />
      <div className="space-y-0.5 border-t border-border px-2 py-1.5">
        <p className="text-xs font-medium">{label}</p>
        <p className="truncate text-[10px] text-muted-foreground">{hint}</p>
        {source ? (
          <p className="truncate text-[10px] text-muted-foreground/80">{source}</p>
        ) : null}
      </div>
    </button>
  );
}

function HookThumb({
  template,
  text,
  look,
  hookLook,
  active,
  onPick,
}: {
  template: HookTemplateId;
  text: string;
  look: EditDoc["look"];
  hookLook: HookLook;
  active: boolean;
  onPick: () => void;
}) {
  const meta = HOOK_TEMPLATES.find((t) => t.id === template)!;
  const svg = useMemo(() => {
    const sample = text.trim() || "YOUR HOOK";
    const thumbLook =
      template === "caption"
        ? {
            ...DEFAULT_HOOK_LOOK,
            ...hookLook,
            ...captionStyleHookLook(look),
            motion: hookLook.motion ?? DEFAULT_HOOK_LOOK.motion,
          }
        : { ...DEFAULT_HOOK_LOOK, ...hookLook };
    const full = svgForState(
      {
        ...EMPTY_FRAME,
        hook: sample.slice(0, 48),
        hookLines: sample.split(/\n/).filter(Boolean).slice(0, 4),
        hookTemplate: template,
        hookLook: thumbLook,
        hookEnter: 1,
        hookExit: 0,
      },
      "motion",
      look,
      { responsive: true },
    );
    // Hooks sit in the top third; some templates live lower / centered.
    const low =
      template === "poster" ||
      template === "lower" ||
      template === "comment" ||
      template === "wait" ||
      template === "slam" ||
      template === "keyword";
    const mid =
      template === "stamp" ||
      template === "marquee" ||
      template === "mask" ||
      template === "stats" ||
      template === "redpunch" ||
      template === "impact" ||
      template === "caption";
    const cropY = low ? OUT_H * 0.5 : mid ? OUT_H * 0.12 : 0;
    const cropH = low ? OUT_H * 0.5 : mid ? OUT_H * 0.42 : OUT_H * 0.42;
    return full.replace(
      `viewBox="0 0 ${OUT_W} ${OUT_H}"`,
      `viewBox="0 ${cropY} ${OUT_W} ${cropH}" preserveAspectRatio="xMidYMid meet"`,
    );
  }, [template, text, look, hookLook]);

  return (
    <button
      type="button"
      onClick={onPick}
      className={cn(
        "group overflow-hidden rounded-lg border text-left transition",
        active ? "border-foreground ring-1 ring-foreground" : "border-border hover:border-foreground/40",
      )}
    >
      <div
        className="aspect-[1080/720] w-full bg-[radial-gradient(ellipse_at_top,#3a414c,#1a1d22)]"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className="space-y-0.5 border-t border-border px-2 py-1.5">
        <p className="text-xs font-medium">{meta.label}</p>
        <p className="truncate text-[10px] text-muted-foreground">{meta.hint}</p>
      </div>
    </button>
  );
}

/** CSS preview of a caption look for the Text tab “Aa” chips. */
function captionLookSampleStyle(partial: Partial<CaptionLook>): CSSProperties {
  const font = CAPTION_FONTS.find((f) => f.id === partial.font) ?? CAPTION_FONTS[0]!;
  const fill = partial.textColor ?? "#FFFFFF";
  const stroke = partial.strokeColor ?? "#000000";
  const shadow = partial.shadowColor ?? "#000000";
  const bold = partial.bold !== false;
  const italic = Boolean(partial.italic);
  const effect = partial.effect ?? "shadow";
  const style: React.CSSProperties = {
    fontFamily: font.family,
    fontWeight: bold ? font.weight : 400,
    fontStyle: italic ? "italic" : "normal",
    color: fill,
    lineHeight: 1,
    letterSpacing: partial.uppercase ? "0.02em" : undefined,
  };
  if (effect === "stroke") {
    style.WebkitTextStroke = `2px ${stroke}`;
    style.paintOrder = "stroke fill";
    style.textShadow = `0 1px 0 ${stroke}`;
  } else if (effect === "shadow") {
    style.textShadow = `1px 2px 0 ${shadow}, 2px 3px 6px ${shadow}`;
  } else if (effect === "glow") {
    style.textShadow =
      /^#([fF]{3}|[fF]{6})$/.test(shadow)
        ? `0 0 8px rgba(255,255,255,0.95), 0 0 18px rgba(255,255,255,0.65), 0 0 28px rgba(255,255,255,0.35)`
        : `0 0 6px ${shadow}, 0 0 14px ${shadow}, 0 0 22px rgba(0,0,0,0.55)`;
  } else if (effect === "box") {
    style.background = partial.boxColor ?? "#0B0B0B";
    style.padding = "4px 10px";
    style.borderRadius = 8;
  } else if (effect === "glass") {
    style.color = "#F2EDE4";
    style.opacity = 0.92;
    style.textShadow = "0 2px 8px rgba(0,0,0,0.35)";
    style.WebkitTextStroke = "1px rgba(255,255,255,0.25)";
  }
  return style;
}

/** Caption design — font, effect, colour, size, place. Words stay on the Captions tab. */
export function TextPanel({
  doc,
  apply,
}: {
  doc: EditDoc;
  apply: ApplyFn;
}) {
  const look = doc.look;
  const setLayer = (k: keyof EditLayers, v: boolean) =>
    apply((d) => ({ ...d, layers: { ...d.layers, [k]: v } }));
  const patchLook = (p: Partial<CaptionLook>, key?: string) =>
    apply(
      (d) => ({
        ...d,
        look: { ...d.look, ...p },
        layers: { ...d.layers, captions: true },
      }),
      key,
    );

  const fontMeta = CAPTION_FONTS.find((f) => f.id === look.font) ?? CAPTION_FONTS[0]!;
  const fontLabel = fontMeta.label;
  const chip = (active: boolean) =>
    cn(
      "rounded-xl border transition",
      active
        ? "border-foreground bg-foreground/5 ring-1 ring-foreground/20"
        : "border-border hover:border-foreground/40",
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle hint={`${fontLabel} · ${look.size.toUpperCase()} · ${look.effect}`}>
          Caption Design
        </SectionTitle>
        <Toggle
          label="On"
          on={doc.layers.captions}
          onChange={(v) => setLayer("captions", v)}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-muted-foreground">Looks</p>
          <button
            type="button"
            className="text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() =>
              patchLook({ ...defaultLook(doc.styleId) }, "caption-reset")
            }
          >
            Reset
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {CAPTION_TEMPLATES.map((t) => {
            const active =
              (t.look.font == null || look.font === t.look.font) &&
              (t.look.effect == null || look.effect === t.look.effect) &&
              (t.look.size == null || look.size === t.look.size) &&
              (t.look.italic == null || look.italic === Boolean(t.look.italic));
            const sample =
              t.look.casing === "upper" || t.look.uppercase
                ? "AA"
                : t.look.casing === "lower"
                  ? "aa"
                  : "Aa";
            return (
              <button
                key={t.id}
                type="button"
                title={t.hint}
                onClick={() =>
                  patchLook(applyCaptionTemplate(look, t.id), `caption-preset-${t.id}`)
                }
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border px-1.5 pt-2 pb-2 transition",
                  active
                    ? "border-foreground bg-foreground/5 ring-1 ring-foreground/20"
                    : "border-border hover:border-foreground/40",
                )}
              >
                <span className="w-full truncate px-0.5 text-center text-[10px] font-medium leading-none text-muted-foreground">
                  {t.label}
                </span>
                <span
                  className="flex h-12 w-full items-center justify-center overflow-hidden rounded-lg bg-neutral-950"
                  aria-hidden
                >
                  <span className="text-[28px] leading-none" style={captionLookSampleStyle(t.look)}>
                    {sample}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-medium text-muted-foreground">Typeface</p>
        <Dropdown
          ariaLabel="Caption font"
          value={look.font}
          onChange={(font) => patchLook({ font }, "caption-font")}
          options={CAPTION_FONTS.map((f) => ({ value: f.id, label: f.label }))}
          triggerClassName="w-full rounded-lg px-2.5 py-2 text-xs"
        />
      </div>

      {/* Visual type controls — sample the look, no hint walls. */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Type</p>
          <div className="flex flex-wrap gap-1 rounded-2xl border border-border/70 bg-muted/10 p-1.5">
            {CAPTION_SIZES.map((s) => {
              const px = ({ sm: 13, md: 16, lg: 19, xl: 22 } as const)[s.id];
              return (
                <button
                  key={s.id}
                  type="button"
                  title={`Size ${s.label}`}
                  onClick={() => patchLook({ size: s.id }, "caption-size")}
                  className={cn(
                    chip(look.size === s.id),
                    "flex h-11 min-w-[2.75rem] flex-1 flex-col items-center justify-center",
                  )}
                >
                  <span
                    className="leading-none text-foreground"
                    style={{
                      fontFamily: fontMeta.family,
                      fontWeight: look.bold ? fontMeta.weight : 400,
                      fontStyle: look.italic ? "italic" : "normal",
                      fontSize: px,
                    }}
                  >
                    Aa
                  </span>
                </button>
              );
            })}
            <span className="mx-0.5 hidden w-px self-stretch bg-border sm:block" aria-hidden />
            {(
              [
                ["default", "Aa"],
                ["upper", "AA"],
                ["lower", "aa"],
              ] as const
            ).map(([id, sample]) => (
              <button
                key={id}
                type="button"
                title={id === "default" ? "As spoken" : id === "upper" ? "ALL CAPS" : "lowercase"}
                onClick={() =>
                  patchLook({ casing: id, uppercase: id === "upper" }, "caption-case")
                }
                className={cn(
                  chip(look.casing === id),
                  "flex h-11 min-w-[2.5rem] flex-1 items-center justify-center",
                )}
              >
                <span
                  className="text-[15px] leading-none text-foreground"
                  style={{
                    fontFamily: fontMeta.family,
                    fontWeight: look.bold ? fontMeta.weight : 500,
                  }}
                >
                  {sample}
                </span>
              </button>
            ))}
            <span className="mx-0.5 hidden w-px self-stretch bg-border sm:block" aria-hidden />
            <button
              type="button"
              title="Bold"
              onClick={() => patchLook({ bold: !look.bold }, "caption-bold")}
              className={cn(chip(look.bold), "flex h-11 w-11 shrink-0 items-center justify-center")}
            >
              <span
                className="text-base leading-none text-foreground"
                style={{ fontFamily: fontMeta.family, fontWeight: 800 }}
              >
                B
              </span>
            </button>
            <button
              type="button"
              title="Italic"
              onClick={() => patchLook({ italic: !look.italic }, "caption-italic")}
              className={cn(chip(look.italic), "flex h-11 w-11 shrink-0 items-center justify-center")}
            >
              <span
                className="text-base leading-none text-foreground italic"
                style={{ fontFamily: fontMeta.family, fontWeight: 600 }}
              >
                I
              </span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Effect</p>
          <div className="grid grid-cols-3 gap-1.5">
            {CAPTION_EFFECTS.map((e) => {
              const active = look.effect === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  title={e.label}
                  onClick={() => patchLook({ effect: e.id }, "caption-effect")}
                  className={cn(chip(active), "flex flex-col items-center gap-1 px-1 pt-2 pb-1.5")}
                >
                  <span
                    className="flex h-10 w-full items-center justify-center overflow-hidden rounded-md bg-neutral-950"
                    aria-hidden
                  >
                    <span
                      className="text-[22px] leading-none"
                      style={captionLookSampleStyle({
                        font: look.font,
                        effect: e.id,
                        bold: look.bold,
                        italic: look.italic,
                        textColor: look.textColor,
                        strokeColor: look.strokeColor,
                        shadowColor: look.shadowColor,
                        boxColor: look.boxColor,
                      })}
                    >
                      Aa
                    </span>
                  </span>
                  <span className="text-[9px] font-medium text-muted-foreground">{e.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Pace</p>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                [0, "one two three"],
                [1, "one"],
                [2, "one two"],
                [3, "one two three"],
              ] as const
            ).map(([n, sample]) => {
              const active = (look.wordsPerChunk || 0) === n;
              const label = n === 0 ? "Line" : String(n);
              return (
                <button
                  key={n}
                  type="button"
                  title={n === 0 ? "Whole phrase" : `${n} word${n === 1 ? "" : "s"}`}
                  onClick={() => patchLook({ wordsPerChunk: n }, "caption-chunk")}
                  className={cn(chip(active), "flex h-14 flex-col items-center justify-center gap-1 px-1")}
                >
                  <span
                    className="max-w-full truncate px-0.5 text-center leading-none text-foreground"
                    style={{
                      fontFamily: fontMeta.family,
                      fontWeight: 600,
                      fontSize: n === 1 ? 15 : n === 2 ? 12 : 10,
                    }}
                  >
                    {sample}
                  </span>
                  <span className="text-[9px] text-muted-foreground">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-medium text-muted-foreground">Colours</p>
        <ColorRow
          label="Text"
          value={look.textColor}
          onChange={(textColor) => patchLook({ textColor }, "caption-tc")}
        />
        <ColorRow
          label="Active"
          value={look.activeColor}
          onChange={(activeColor) => patchLook({ activeColor }, "caption-ac")}
        />
        <ColorRow
          label="Emphasis"
          value={look.emphasisColor}
          onChange={(emphasisColor) => patchLook({ emphasisColor }, "caption-em")}
        />
        <ColorRow
          label="Stroke"
          value={look.strokeColor}
          onChange={(strokeColor) =>
            patchLook({ strokeColor, effect: "stroke" }, "caption-sc")
          }
        />
        <ColorRow
          label="Glow / Shadow"
          value={look.shadowColor}
          onChange={(shadowColor) => patchLook({ shadowColor }, "caption-sh")}
        />
        <ColorRow
          label="Box"
          value={look.boxColor}
          onChange={(boxColor) => patchLook({ boxColor, effect: "box" }, "caption-box")}
        />
      </div>

      <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-2.5">
        <p className="text-[11px] font-medium text-muted-foreground">Place on frame</p>
        <RangeRow
          label="Scale"
          value={look.scale}
          min={0.55}
          max={2.4}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(scale) => patchLook({ scale }, "caption-scale")}
          onReset={() => patchLook({ scale: 1 }, "caption-scale")}
        />
        <RangeRow
          label="Horizontal"
          value={look.x}
          min={0.08}
          max={0.92}
          step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(x) => patchLook({ x }, "caption-x")}
          centerValue={0.5}
        />
        <RangeRow
          label="Vertical"
          value={look.y}
          min={0.2}
          max={0.92}
          step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(y) => patchLook({ y }, "caption-y")}
          centerValue={0.5}
        />
      </div>

      <p className="text-[11px] text-muted-foreground">
        Edit spoken words on the Captions tab. Templates still apply a full look in one tap.
      </p>
    </div>
  );
}

export function HooksPanel({
  doc,
  apply,
  seek,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  seek: (t: number) => void;
}) {
  const setLayer = (k: keyof EditLayers, v: boolean) =>
    apply((d) => ({ ...d, layers: { ...d.layers, [k]: v } }));
  const template = doc.hookTemplate ?? "bar";
  const hookLook: HookLook = { ...DEFAULT_HOOK_LOOK, ...(doc.hookLook ?? {}) };
  const hookSec = clampHookSec(doc.hookSec ?? HOOK_SECONDS);
  const stickyLetterbox =
    doc.layers.letterbox === true || template === "letterbox";
  const kicker = doc.hookKicker ?? "";
  const linesText = (doc.hookLines?.length ? doc.hookLines : parseHookLines(doc.hookTitle, null)).join(
    "\n",
  );
  const activeMeta = HOOK_TEMPLATES.find((t) => t.id === template);

  const patchLook = (p: Partial<HookLook>, key?: string) =>
    apply(
      (d) => ({
        ...d,
        hookLook: { ...DEFAULT_HOOK_LOOK, ...(d.hookLook ?? {}), ...p },
        layers: { ...d.layers, hook: true },
      }),
      key,
    );

  const setKicker = (raw: string) => {
    const next = raw
      .split("\n")
      .map((l) => l.slice(0, 48))
      .slice(0, 4)
      .join("\n");
    apply(
      (d) => ({
        ...d,
        hookKicker: next,
        layers: { ...d.layers, hook: true },
        // Pair fields → dual layout unless they already picked another multi-line style.
        hookTemplate:
          next.trim() && (d.hookTemplate === "bar" || !d.hookTemplate)
            ? "dual-pill"
            : d.hookTemplate,
      }),
      "hook-kicker",
    );
  };

  const setLines = (raw: string) => {
    const lines = raw.split("\n").map((l) => l.slice(0, 48)).slice(0, 6);
    const hookTitle = lines.map((l) => l.trim()).filter(Boolean).join(" ").slice(0, 160);
    apply(
      (d) => ({
        ...d,
        hookLines: lines,
        hookTitle,
        layers: { ...d.layers, hook: true },
      }),
      "hook-lines",
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle
          hint={
            stickyLetterbox
              ? "Stays on for the whole take · preview = export"
              : `On for ${hookSec.toFixed(1)}s · preview = export`
          }
        >
          Opening Hook
        </SectionTitle>
        <Toggle label="On" on={doc.layers.hook} onChange={(v) => setLayer("hook", v)} />
      </div>

      {stickyLetterbox ? (
        <div className="space-y-1 rounded-2xl border border-border bg-muted/15 p-3">
          <p className="text-xs font-medium">Duration</p>
          <p className="text-[11px] text-muted-foreground">
            Letterbox Serif keeps the top-bar hook on for the entire cut — no timed exit.
          </p>
        </div>
      ) : (
      <div className="space-y-2 rounded-2xl border border-border bg-muted/15 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium">Duration</p>
          <div className="flex flex-wrap gap-1">
            {[1.2, 2.2, 3, 4, 6].map((s) => (
              <SmallBtn
                key={s}
                active={Math.abs(hookSec - s) < 0.05}
                onClick={() => {
                  apply(
                    (d) => ({
                      ...d,
                      hookSec: clampHookSec(s),
                      layers: { ...d.layers, hook: true },
                    }),
                    "hook-sec",
                  );
                  seek(0.15);
                }}
              >
                {Number.isInteger(s) ? `${s}s` : `${s.toFixed(1)}s`}
              </SmallBtn>
            ))}
          </div>
        </div>
        <RangeRow
          label="Seconds"
          value={hookSec}
          min={HOOK_SEC_MIN}
          max={HOOK_SEC_MAX}
          step={0.1}
          format={(v) => `${v.toFixed(1)}s`}
          onChange={(v) =>
            apply(
              (d) => ({
                ...d,
                hookSec: clampHookSec(v),
                layers: { ...d.layers, hook: true },
              }),
              "hook-sec",
            )
          }
          onReset={() =>
            apply(
              (d) => ({
                ...d,
                hookSec: HOOK_SECONDS,
                layers: { ...d.layers, hook: true },
              }),
              "hook-sec",
            )
          }
        />
        <p className="text-[10px] text-muted-foreground">
          Starts at the first kept frame after cuts. Drag the slider or tap a preset.
        </p>
      </div>
      )}

      {/* Customize — collapsed summary shows live look */}
      <Collapsible
        title="Customize"
        defaultOpen={false}
        swatches={[hookLook.textColor, hookLook.accentColor]}
        hint={`${CAPTION_FONTS.find((f) => f.id === hookLook.font)?.label ?? hookLook.font} · ${hookLook.size.toUpperCase()} · ${hookLook.effect ?? (hookLook.strokeOn ? "stroke" : "none")} · ${sanitizeMotion(hookLook.motion, DEFAULT_HOOK_LOOK.motion).enter}`}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-muted-foreground">Looks</p>
              <button
                type="button"
                className="text-[11px] text-muted-foreground hover:text-foreground"
                onClick={() => {
                  patchLook({ ...DEFAULT_HOOK_LOOK }, "hook-reset");
                  seek(0.2);
                }}
              >
                Reset
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {HOOK_LOOK_PRESETS.map((p) => {
                const active = (Object.keys(p.patch) as (keyof typeof p.patch)[]).every(
                  (k) => hookLook[k as keyof HookLook] === p.patch[k],
                );
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      patchLook(p.patch, `hook-preset-${p.id}`);
                      seek(0.2);
                    }}
                    className={cn(
                      "rounded-xl border px-2.5 py-2 text-left transition",
                      active
                        ? "border-foreground bg-foreground/5 ring-1 ring-foreground/20"
                        : "border-border hover:border-foreground/40",
                    )}
                  >
                    <span className="mb-1.5 flex items-center gap-1">
                      <span
                        className="size-3 rounded-full border border-black/10 dark:border-white/15"
                        style={{ background: p.patch.textColor ?? "#fff" }}
                      />
                      <span
                        className="size-3 rounded-full border border-black/10 dark:border-white/15"
                        style={{ background: p.patch.accentColor ?? "#A3FF12" }}
                      />
                    </span>
                    <span className="block text-xs font-medium">{p.label}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      {(CAPTION_FONTS.find((f) => f.id === p.patch.font)?.label ?? p.patch.font) ||
                        "Look"}
                      {p.patch.size ? ` · ${String(p.patch.size).toUpperCase()}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium text-muted-foreground">Typeface</p>
            <Dropdown
              ariaLabel="Hook font"
              value={hookLook.font}
              onChange={(font) => patchLook({ font }, "hook-font")}
              options={CAPTION_FONTS.map((f) => ({ value: f.id, label: f.label }))}
              triggerClassName="w-full rounded-lg px-2.5 py-1.5 text-xs"
            />
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[10px] text-muted-foreground">Size</span>
              {HOOK_SIZES.map((s) => (
                <SmallBtn
                  key={s.id}
                  active={hookLook.size === s.id}
                  onClick={() => patchLook({ size: s.id }, "hook-size")}
                >
                  {s.label}
                </SmallBtn>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[10px] text-muted-foreground">Align</span>
              {(
                [
                  ["left", "Left"],
                  ["center", "Center"],
                  ["right", "Right"],
                ] as const
              ).map(([id, label]) => (
                <SmallBtn
                  key={id}
                  active={hookLook.align === id}
                  onClick={() => patchLook({ align: id }, "hook-align")}
                >
                  {label}
                </SmallBtn>
              ))}
              <span className="mx-1 h-4 w-px bg-border" />
              <SmallBtn
                active={hookLook.uppercase}
                onClick={() => patchLook({ uppercase: !hookLook.uppercase })}
              >
                AA
              </SmallBtn>
              <SmallBtn
                active={hookLook.bold}
                onClick={() => patchLook({ bold: !hookLook.bold })}
              >
                Bold
              </SmallBtn>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium text-muted-foreground">Background</p>
            <div className="flex flex-wrap gap-1">
              {HOOK_EFFECTS.map((e) => (
                <SmallBtn
                  key={e.id}
                  active={(hookLook.effect ?? (hookLook.strokeOn ? "stroke" : "none")) === e.id}
                  onClick={() =>
                    patchLook(
                      { effect: e.id, strokeOn: e.id === "stroke" },
                      "hook-effect",
                    )
                  }
                >
                  {e.label}
                </SmallBtn>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {HOOK_EFFECTS.find(
                (e) => e.id === (hookLook.effect ?? (hookLook.strokeOn ? "stroke" : "none")),
              )?.hint ?? "Type treatment behind the hook"}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium text-muted-foreground">Colours</p>
            <ColorRow
              label="Text"
              value={hookLook.textColor}
              onChange={(textColor) => patchLook({ textColor }, "hook-tc")}
            />
            <ColorRow
              label="Accent"
              value={hookLook.accentColor}
              onChange={(accentColor) => patchLook({ accentColor }, "hook-ac")}
            />
            <ColorRow
              label="Stroke"
              value={hookLook.strokeColor}
              onChange={(strokeColor) =>
                patchLook({ strokeColor, effect: "stroke", strokeOn: true }, "hook-sc")
              }
            />
            <ColorRow
              label="Shadow"
              value={hookLook.shadowColor ?? "#000000"}
              onChange={(shadowColor) => patchLook({ shadowColor }, "hook-sh")}
            />
            <ColorRow
              label="Box"
              value={hookLook.boxColor}
              onChange={(boxColor) => patchLook({ boxColor }, "hook-box")}
            />
            <p className="text-[10px] text-muted-foreground">
              Stroke / shadow / glow wash the type. Box is the pill plate behind bare templates and
              Hormozi chips.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-2.5">
            <MotionFields
              compact
              value={sanitizeMotion(hookLook.motion, DEFAULT_HOOK_LOOK.motion)}
              keyPrefix="hook-mot"
              onChange={(motion, key) => patchLook({ motion }, key)}
            />
          </div>

          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">Place on frame</p>
              <div className="flex flex-wrap gap-1">
                <SmallBtn
                  active={Math.abs(hookLook.x - 0.5) < 0.001 && Math.abs(hookLook.y - 0.5) < 0.001}
                  onClick={() => patchLook({ x: 0.5, y: 0.5, align: "center" }, "hook-center")}
                >
                  Center
                </SmallBtn>
              </div>
            </div>
            <RangeRow
              label="Scale"
              value={hookLook.scale}
              min={0.45}
              max={2.2}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(scale) => patchLook({ scale }, "hook-scale")}
              onReset={() => patchLook({ scale: 1 }, "hook-scale")}
            />
            <RangeRow
              label="Horizontal"
              value={hookLook.x}
              min={0.08}
              max={0.92}
              step={0.01}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(x) => patchLook({ x }, "hook-x")}
              centerValue={0.5}
            />
            <RangeRow
              label="Vertical"
              value={hookLook.y}
              min={0.06}
              max={0.92}
              step={0.01}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(y) => patchLook({ y }, "hook-y")}
              centerValue={0.5}
            />
          </div>
        </div>
      </Collapsible>

      {/* 2 · Hook + Headline */}
      <div className="space-y-3 rounded-2xl border border-border bg-muted/15 p-3">
        <div className="space-y-1">
          <p className="text-xs font-medium">Copy</p>
          <p className="text-[10px] text-muted-foreground">
            Caption template: sentence-case lines, same as burn-ins, no highlight. Or use Hook +
            headline for eyebrow / big title.
          </p>
        </div>
        <label className="block space-y-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">Hook</span>
          <textarea
            rows={Math.max(2, Math.min(4, kicker.split("\n").length + 1))}
            value={kicker}
            onChange={(e) => setKicker(e.target.value)}
            onFocus={() => seek(0.15)}
            placeholder={"IN THE NEXT MONTH\n(optional second line)"}
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] leading-snug"
          />
          <p className="text-[10px] text-muted-foreground">Enter = new line · up to 4</p>
        </label>
        <label className="block space-y-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">Headline</span>
          <textarea
            rows={Math.max(2, Math.min(5, linesText.split("\n").length + 1))}
            value={linesText}
            onChange={(e) => setLines(e.target.value)}
            onFocus={() => seek(0.15)}
            placeholder={"$100,000\nfrom zero"}
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold leading-snug"
          />
          <p className="text-[10px] text-muted-foreground">Enter = new line · up to 6</p>
        </label>      </div>

      <p className="text-[11px] text-muted-foreground">
        Hook layout comes from Templates. Edit the copy and duration here.
        {activeMeta ? ` Active: ${activeMeta.label}.` : ""}
      </p>
    </div>
  );
}


export function GraphicsPanel({
  doc,
  apply,
  seek,
  now,
  selected,
  onSelect,
  selectedCallout,
  onSelectCallout,
  onOpenIdeas,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  seek: (t: number) => void;
  now: () => number;
  selected: number | null;
  onSelect: (i: number | null) => void;
  selectedCallout: number | null;
  onSelectCallout: (i: number | null) => void;
  onOpenIdeas: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const setLayer = (k: keyof EditLayers, v: boolean) =>
    apply((d) => ({ ...d, layers: { ...d.layers, [k]: v } }));
  const patch = (i: number, p: Partial<EditPopup>, key?: string) =>
    apply((d) => ({ ...d, popups: d.popups.map((x, k) => (k === i ? { ...x, ...p } : x)) }), key);

  const addGraphic = (kind: PopupKind, extra?: Partial<EditPopup>, dwellSec?: number) => {
    const t = round2(now());
    const hold = dwellSec ?? minPopupSeconds(kind) + 0.6;
    const popup: EditPopup = {
      kind,
      text: "LABEL",
      start: t,
      end: round2(Math.min(doc.durationSec, t + hold)),
      color: "#FFE600",
      x: 0.27,
      y: 0.26,
      ...(NEW_GRAPHIC[kind] ? { text: "", ...NEW_GRAPHIC[kind] } : {}),
      ...extra,
    };
    apply((d) => ({ ...d, layers: { ...d.layers, popups: true }, popups: sortByStart([...d.popups, popup]) }));
    setAdding(false);
    seek(t + Math.min(1.2, hold / 2));
  };

  const addTemplate = (tpl: GraphicTemplate) => {
    addGraphic(tpl.kind, { ...tpl.seed }, tpl.dwellSec);
  };

  const patchCallout = (i: number, p: Partial<EditDoc["callouts"][number]>, key?: string) =>
    apply((d) => ({ ...d, callouts: d.callouts.map((x, k) => (k === i ? { ...x, ...p } : x)) }), key);

  const addCallout = (depth: "front" | "behind") => {
    const t = round2(now());
    apply((d) => {
      const next = sortByStart([
        ...d.callouts,
        {
          text: "KEY WORD",
          start: t,
          end: round2(Math.min(d.durationSec, t + 1.3)),
          depth,
          shape: "box" as const,
          color: "#FFE600",
          x: 0.5,
          y: 0.4,
          scale: 1,
          rotate: 0,
          motion: { ...CALLOUT_MOTION_ON },
        },
      ]);
      const idx = next.findIndex((c) => c.start === t && c.text === "KEY WORD");
      if (idx >= 0) onSelectCallout(idx);
      return {
        ...d,
        layers: { ...d.layers, callouts: true },
        callouts: next,
      };
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle>Graphics On Your Video</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            <SmallBtn onClick={onOpenIdeas}>
              <Sparkles className="size-3" /> Ideas
            </SmallBtn>
            <SmallBtn active={adding} onClick={() => setAdding((v) => !v)}>
              <Plus className="size-3" /> Add Graphic
            </SmallBtn>
          </div>
        </div>

        {adding ? (
          <div className="max-h-[min(70vh,720px)] overflow-y-auto rounded-2xl border border-border bg-muted/20">
            <div className="sticky top-0 z-[1] space-y-0.5 border-b border-border/60 bg-muted px-3 py-2.5">
              <p className="text-xs font-medium">Cloned templates</p>
              <p className="text-[11px] text-muted-foreground">
                Kinetic · Highlight · Glass · Social — tap a preview to add at the playhead.
              </p>
            </div>
            <div className="space-y-4 p-3">
              <div className="grid grid-cols-2 gap-2">
                {GRAPHIC_TEMPLATES.map((tpl) => (
                  <GraphicThumb
                    key={tpl.id}
                    doc={doc}
                    popup={graphicFromTemplate(tpl, doc.durationSec)}
                    label={tpl.label}
                    hint={tpl.hint}
                    source={tpl.sourceLabel}
                    onPick={() => addTemplate(tpl)}
                  />
                ))}
              </div>
              <div className="space-y-3 border-t border-border/60 pt-3">
                <p className="text-xs font-medium">Or pick a raw kind</p>
                {(["Data", "Lists", "Type", "Stickers", "Art"] as const).map((group) => {
                  const kinds = POPUP_KIND_META.filter((k) => k.group === group);
                  if (!kinds.length) return null;
                  return (
                    <div key={group} className="space-y-2">
                      <p className="text-[11px] font-medium text-muted-foreground">{group}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {kinds.map((k) => (
                          <GraphicThumb
                            key={k.id}
                            doc={doc}
                            popup={graphicFromKind(k.id, doc.durationSec)}
                            label={k.label}
                            hint={k.hint}
                            onPick={() => addGraphic(k.id)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {!doc.popups.length ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            No graphics yet. Open Ideas to get suggestions for each part, or add one yourself.
          </p>
        ) : null}

        <ul className="space-y-2">
          {doc.popups.map((p, i) => {
            const open = selected === i;
            const hidden = overlayHiddenByCut(doc.cuts, p.start, p.end);
            return (
              <li key={i} className={cn("rounded-2xl border", open ? "border-foreground/50" : hidden ? "border-amber-500/50" : "border-border")}>
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(open ? null : i);
                      if (!open) {
                        const mid = p.start + Math.min(1.2, (p.end - p.start) / 2);
                        seek(playableTime(doc.cuts, doc.durationSec, mid));
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <div className="h-12 w-[54px] shrink-0 overflow-hidden rounded-md border border-border">
                      <GraphicPreview doc={doc} popup={p} className="rounded-none" />
                    </div>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{popupSummary(p)}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {kindLabel(p.kind)} · {fmtCut(doc.cuts, doc.durationSec, p.start)} to{" "}
                        {fmtCut(doc.cuts, doc.durationSec, p.end)}
                        {hidden ? " · In a cut" : ""}
                      </span>
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                  </button>
                  <button
                    type="button"
                    aria-label="Duplicate graphic"
                    title="Duplicate"
                    onClick={(e) => {
                      e.stopPropagation();
                      const range = duplicateRange(p.start, p.end, doc.durationSec);
                      apply((d) => {
                        const copy: EditPopup = {
                          ...structuredClone(p),
                          ...range,
                          x: Math.min(0.88, (p.x ?? 0.5) + 0.04),
                          y: Math.min(0.72, (p.y ?? 0.3) + 0.03),
                        };
                        const next = sortByStart([...d.popups, copy]);
                        const idx = next.findIndex(
                          (x) => x.start === copy.start && x.end === copy.end && x.kind === copy.kind,
                        );
                        if (idx >= 0) onSelect(idx);
                        return { ...d, layers: { ...d.layers, popups: true }, popups: next };
                      });
                      seek(playableTime(doc.cuts, doc.durationSec, range.start + 0.1));
                    }}
                  >
                    <Copy className="size-4 text-muted-foreground hover:text-foreground" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete graphic"
                    onClick={() => {
                      onSelect(null);
                      apply((d) => ({ ...d, popups: d.popups.filter((_, k) => k !== i) }));
                    }}
                  >
                    <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                  </button>
                </div>

                {open ? (
                  <div className="space-y-3 border-t border-border p-3">
                    {hidden ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                        <p className="text-[11px] text-amber-200">
                          Timed inside a silence cut — it will never show in preview or export.
                        </p>
                        <SmallBtn
                          onClick={() => {
                            const next = rescueRangeFromCuts(
                              doc.cuts,
                              doc.durationSec,
                              p.start,
                              p.end,
                              doc.words,
                              `${p.title ?? ""} ${p.text}`,
                            );
                            patch(i, next);
                            seek(playableTime(doc.cuts, doc.durationSec, next.start + 0.2));
                          }}
                        >
                          <Wand2 className="size-3" /> Snap to speech
                        </SmallBtn>
                      </div>
                    ) : null}
                    <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                      <GraphicPreview doc={doc} popup={p} />
                      <div className="space-y-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-muted-foreground">Type</span>
                          <Dropdown
                            ariaLabel="Graphic type"
                            value={p.kind}
                            onChange={(kind) => patch(i, { kind: kind as PopupKind })}
                            options={POPUP_KIND_META.filter((k) => k.id !== "art" || p.svg).map((k) => ({
                              value: k.id,
                              label: k.label,
                              hint: k.hint,
                            }))}
                            triggerClassName="rounded-lg px-2.5 py-1.5"
                          />
                        </label>
                        {USES.title.has(p.kind) ? (
                          <TextField
                            label="Heading"
                            value={p.title ?? ""}
                            maxLength={32}
                            onChange={(title) => patch(i, { title }, `g-title-${i}`)}
                          />
                        ) : null}
                        {USES.text.has(p.kind) ? (
                          <TextField
                            label={TEXT_LABEL[p.kind] ?? "Text"}
                            value={p.text}
                            maxLength={p.kind === "prompt" ? 90 : 40}
                            onChange={(text) => patch(i, { text }, `g-text-${i}`)}
                          />
                        ) : null}
                      </div>
                    </div>

                    {USES.items.has(p.kind) ? (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {p.kind === "line" ? "Axis labels (first, last)" : "Rows (one per line)"}
                        </span>
                        <textarea
                          rows={Math.max(2, Math.min(6, (p.items?.length ?? 0) + 1))}
                          value={(p.items ?? []).join("\n")}
                          onChange={(e) =>
                            patch(
                              i,
                              { items: e.target.value.split("\n").map((s) => s.slice(0, 36)).slice(0, 6) },
                              `g-items-${i}`,
                            )
                          }
                          onBlur={() => patch(i, { items: (p.items ?? []).map((s) => s.trim()).filter(Boolean) })}
                          className="w-full resize-none rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
                        />
                      </label>
                    ) : null}

                    {USES.values.has(p.kind) ? (
                      <div className="grid grid-cols-[1fr_80px] gap-2">
                        <TextField
                          label={p.kind === "meter" ? "Percent" : "Numbers (comma separated)"}
                          value={(p.values ?? []).join(", ")}
                          onChange={(raw) =>
                            patch(
                              i,
                              {
                                values: raw
                                  .split(/[,\s]+/)
                                  .filter((s) => s !== "" && s !== "-")
                                  .map(Number)
                                  .filter((n) => Number.isFinite(n))
                                  .slice(0, 12),
                              },
                              `g-values-${i}`,
                            )
                          }
                        />
                        {p.kind !== "meter" ? (
                          <TextField
                            label="Unit"
                            value={p.unit ?? ""}
                            maxLength={4}
                            placeholder="%"
                            onChange={(unit) => patch(i, { unit }, `g-unit-${i}`)}
                          />
                        ) : null}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      Shows
                      <CutTimeInput
                        value={p.start}
                        cuts={doc.cuts}
                        durationSec={doc.durationSec}
                        onChange={(v) =>
                          patch(i, { start: v, end: Math.max(p.end, v + 0.4) }, `g-start-${i}`)
                        }
                      />
                      to
                      <CutTimeInput
                        value={p.end}
                        cuts={doc.cuts}
                        durationSec={doc.durationSec}
                        onChange={(v) =>
                          patch(i, { end: Math.max(p.start + 0.4, v) }, `g-end-${i}`)
                        }
                      />
                      <button type="button" onClick={() => seek(Math.max(0, p.start - 0.2))} aria-label="Jump to graphic">
                        <Eye className="size-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-muted-foreground">Position</span>
                        {(
                          [
                            ["Left", 0.27],
                            ["Centre", 0.5],
                            ["Right", 0.73],
                          ] as const
                        ).map(([label, x]) => (
                          <SmallBtn key={label} active={Math.abs((p.x ?? 0.5) - x) < 0.04} onClick={() => patch(i, { x })}>
                            {label}
                          </SmallBtn>
                        ))}
                        <SmallBtn
                          active={Math.abs((p.x ?? 0.5) - 0.5) < 0.001 && Math.abs((p.y ?? 0.3) - 0.5) < 0.001}
                          onClick={() => patch(i, { x: 0.5, y: 0.5 })}
                        >
                          Dead center
                        </SmallBtn>
                        <span className="text-[11px] text-muted-foreground">or drag the dot on the video</span>
                      </div>
                      <RangeRow
                        label="Height"
                        value={p.y ?? 0.3}
                        min={0.12}
                        max={0.78}
                        onChange={(y) => patch(i, { y }, `g-y-${i}`)}
                        centerValue={0.5}
                      />
                      <RangeRow
                        label="Size"
                        value={p.scale ?? 1}
                        min={0.6}
                        max={1.5}
                        onChange={(scale) => patch(i, { scale }, `g-scale-${i}`)}
                        onReset={() => patch(i, { scale: 1 })}
                      />
                    </div>
                    <MotionFields
                      keyPrefix={`g-mot-${i}`}
                      value={sanitizeMotion(
                        {
                          enter: p.enterAnim,
                          exit: p.exitAnim,
                          enterSec: p.enterSec,
                          exitSec: p.exitSec,
                        },
                        DEFAULT_GFX_MOTION,
                      )}
                      onChange={(m, key) =>
                        patch(
                          i,
                          {
                            enterAnim: m.enter,
                            exitAnim: m.exit,
                            enterSec: m.enterSec,
                            exitSec: m.exitSec,
                          },
                          key,
                        )
                      }
                    />
                    <ColorRow
                      label="Accent Colour"
                      value={p.color ?? "#FFE600"}
                      onChange={(color) => patch(i, { color }, `g-color-${i}`)}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <Collapsible title="Big Word Callouts" count={doc.callouts.length}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Toggle label="Show callouts" on={doc.layers.callouts} onChange={(v) => setLayer("callouts", v)} />
          <div className="flex gap-1.5">
            <SmallBtn onClick={() => addCallout("front")}>
              <Plus className="size-3" /> In Front
            </SmallBtn>
            <SmallBtn
              onClick={() => addCallout("behind")}
              title="Cuts you out of each frame so the words sit behind your body. First warm-up can take a few seconds."
            >
              <Plus className="size-3" /> Behind Head
            </SmallBtn>
          </div>
        </div>
        <ul className="space-y-2">
          {doc.callouts.map((c, i) => {
            const open = selectedCallout === i;
            const hidden = overlayHiddenByCut(doc.cuts, c.start, c.end);
            return (
              <li
                key={i}
                className={cn(
                  "space-y-2 rounded-xl border p-2.5",
                  open ? "border-sky-500/60 bg-sky-500/5" : hidden ? "border-amber-500/50" : "border-border",
                )}
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-2 text-left"
                  onClick={() => {
                    onSelect(null);
                    onSelectCallout(open ? null : i);
                    seek(playableTime(doc.cuts, doc.durationSec, Math.max(0, c.start + 0.05)));
                  }}
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold uppercase">
                    {c.text.replace(/\n+/g, " · ") || "Callout"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {fmtCut(doc.cuts, doc.durationSec, c.start)}–
                    {fmtCut(doc.cuts, doc.durationSec, c.end)}
                    {hidden ? " · In a cut" : " · drag on video"}
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground transition-transform",
                      open && "rotate-180",
                    )}
                  />
                </button>
                {open ? (
                  <>
                    <div className="flex flex-wrap items-start gap-2">
                      <textarea
                        value={c.text}
                        rows={Math.min(4, Math.max(2, c.text.split("\n").length))}
                        placeholder={"LET'S\nGO"}
                        onChange={(e) => patchCallout(i, { text: e.target.value }, `callout-${i}`)}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="min-w-[140px] flex-1 resize-y rounded-md border border-border bg-background px-2 py-1.5 text-sm font-medium uppercase leading-snug"
                      />
                      <CutTimeInput
                        value={c.start}
                        cuts={doc.cuts}
                        durationSec={doc.durationSec}
                        onChange={(v) =>
                          patchCallout(i, { start: v, end: Math.max(c.end, v + 0.2) }, `callout-start-${i}`)
                        }
                      />
                      <CutTimeInput
                        value={c.end}
                        cuts={doc.cuts}
                        durationSec={doc.durationSec}
                        onChange={(v) =>
                          patchCallout(i, { end: Math.max(c.start + 0.2, v) }, `callout-end-${i}`)
                        }
                      />
                      <button type="button" onClick={() => seek(c.start)} aria-label="Jump">
                        <Eye className="size-4 text-muted-foreground" />
                      </button>
                      <button
                        type="button"
                        aria-label="Duplicate callout"
                        title="Duplicate as overlay (same time, offset position)"
                        onClick={() => {
                          // Same timing so texts stack / cut out together; nudge so both are visible.
                          const n = doc.callouts.filter(
                            (o) =>
                              o.start < c.end &&
                              c.start < o.end &&
                              o.text.trim() === c.text.trim(),
                          ).length;
                          const copy = {
                            ...structuredClone(c),
                            start: c.start,
                            end: c.end,
                            x: Math.min(0.88, Math.max(0.12, (c.x ?? 0.5) + 0.08 * ((n % 3) + 1))),
                            y: Math.min(0.78, Math.max(0.14, (c.y ?? 0.4) + 0.07 * (n % 2 === 0 ? 1 : -1))),
                          };
                          apply((d) => {
                            const next = [...d.callouts, copy];
                            const idx = next.length - 1;
                            onSelectCallout(idx);
                            return {
                              ...d,
                              layers: { ...d.layers, callouts: true },
                              callouts: next,
                            };
                          });
                          seek(playableTime(doc.cuts, doc.durationSec, c.start + 0.05));
                        }}
                      >
                        <Copy className="size-4 text-muted-foreground hover:text-foreground" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete"
                        onClick={() => {
                          apply((d) => ({
                            ...d,
                            callouts: d.callouts.filter((_, k) => k !== i),
                          }));
                          onSelectCallout(null);
                        }}
                      >
                        <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SmallBtn
                        active={c.depth !== "behind"}
                        onClick={() => patchCallout(i, { depth: "front" })}
                      >
                        Front
                      </SmallBtn>
                      <SmallBtn
                        active={c.depth === "behind"}
                        onClick={() => patchCallout(i, { depth: "behind" })}
                        title="Person cutout — text goes behind your body"
                      >
                        Behind
                      </SmallBtn>
                      <span className="mx-1 h-4 w-px bg-border" />
                      {(["box", "pill", "bare"] as const).map((shape) => (
                        <SmallBtn
                          key={shape}
                          active={(c.shape ?? "box") === shape}
                          onClick={() => patchCallout(i, { shape })}
                        >
                          {shape === "bare" ? "Text" : shape === "pill" ? "Pill" : "Box"}
                        </SmallBtn>
                      ))}
                      <label
                        className="relative ml-auto size-7 overflow-hidden rounded-full border border-border"
                        title="Colour"
                      >
                        <input
                          type="color"
                          value={c.color ?? "#FFE600"}
                          onChange={(e) =>
                            patchCallout(i, { color: e.target.value.toUpperCase() }, `callout-color-${i}`)
                          }
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                        <span className="block size-full" style={{ background: c.color ?? "#FFE600" }} />
                      </label>
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-muted-foreground">Position</span>
                        {(
                          [
                            ["Left", 0.27],
                            ["Centre", 0.5],
                            ["Right", 0.73],
                          ] as const
                        ).map(([label, x]) => (
                          <SmallBtn
                            key={label}
                            active={Math.abs((c.x ?? 0.5) - x) < 0.04}
                            onClick={() => patchCallout(i, { x })}
                          >
                            {label}
                          </SmallBtn>
                        ))}
                        <span className="text-[11px] text-muted-foreground">or drag the dot</span>
                      </div>
                      <RangeRow
                        label="Height"
                        value={c.y ?? 0.4}
                        min={0.12}
                        max={0.85}
                        onChange={(y) => patchCallout(i, { y }, `callout-y-${i}`)}
                        centerValue={0.4}
                      />
                      <RangeRow
                        label="Size"
                        value={c.scale ?? 1}
                        min={0.55}
                        max={1.85}
                        onChange={(scale) => patchCallout(i, { scale }, `callout-scale-${i}`)}
                        onReset={() => patchCallout(i, { scale: 1 })}
                      />
                      <RangeRow
                        label={`Rotate · ${Math.round(c.rotate ?? 0)}°`}
                        value={c.rotate ?? 0}
                        min={-40}
                        max={40}
                        step={1}
                        format={(v) => `${Math.round(v)}°`}
                        onChange={(rotate) => patchCallout(i, { rotate }, `callout-rot-${i}`)}
                        onReset={() => patchCallout(i, { rotate: 0 })}
                        centerValue={0}
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Or drag the top knob on the preview when this callout is selected.
                      </p>
                      {(() => {
                        const motion = sanitizeMotion(c.motion, DEFAULT_CALLOUT_MOTION);
                        const on = calloutMotionEnabled(c.motion);
                        return (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Toggle
                                label="Animate"
                                on={on}
                                onChange={(v) =>
                                  patchCallout(
                                    i,
                                    {
                                      motion: v
                                        ? { ...CALLOUT_MOTION_ON }
                                        : { ...CALLOUT_MOTION_OFF },
                                    },
                                    `callout-anim-${i}`,
                                  )
                                }
                              />
                            </div>
                            {on ? (
                              <MotionFields
                                keyPrefix={`callout-mot-${i}`}
                                value={motion}
                                onChange={(m, key) =>
                                  patchCallout(
                                    i,
                                    {
                                      motion: calloutMotionEnabled(m)
                                        ? m
                                        : { ...CALLOUT_MOTION_OFF },
                                    },
                                    key,
                                  )
                                }
                              />
                            ) : null}
                          </div>
                        );
                      })()}
                    </div>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Collapsible>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* B-roll                                                              */
/* ------------------------------------------------------------------ */

function InsertPreview({
  jobId,
  file,
  label,
}: {
  jobId: string;
  file: string;
  label: string;
}) {
  const [failed, setFailed] = useState(false);
  const poster = `/api/editing/video/${jobId}?kind=asset&file=${encodeURIComponent(file)}&poster=1`;
  const video = `/api/editing/video/${jobId}?kind=asset&file=${encodeURIComponent(file)}#t=0.1`;
  const cls = "h-24 w-[54px] rounded-lg bg-muted object-cover";
  if (failed) {
    return (
      <video
        src={video}
        muted
        playsInline
        preload="auto"
        className={cls}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.duration && Number.isFinite(v.duration)) {
            v.currentTime = Math.min(0.15, v.duration * 0.08);
          }
        }}
      />
    );
  }
  return (
    <img
      src={poster}
      alt={label}
      loading="lazy"
      className={cls}
      onError={() => setFailed(true)}
    />
  );
}

export function BrollPanel({
  doc,
  apply,
  seek,
  now,
  jobId,
  moments,
  finding,
  onFind,
  onUpload,
  uploading,
  onError,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  seek: (t: number) => void;
  now: () => number;
  jobId: string;
  moments: StockMoment[];
  finding: boolean;
  onFind: () => void;
  onUpload: (file: File) => void;
  uploading: boolean;
  onError: (msg: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [packFilter, setPackFilter] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<StockOption[] | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  /** When set, picking a result swaps this insert in place (same timing). */
  const [replaceId, setReplaceId] = useState<string | null>(null);
  /** When replacing / searching: pack+web, or web stock only (no @mr.iliquid). */
  const packsOn = localPacksEnabled();
  const [stockSource, setStockSource] = useState<"all" | "web">(
    packsOn ? "all" : "web",
  );

  const replaceTarget = replaceId ? doc.inserts.find((x) => x.id === replaceId) ?? null : null;
  const effectiveSource = packsOn ? stockSource : "web";

  const looksLikeIgRef = (value: string) =>
    /instagram\.com\/(?:p|reel|tv)\//i.test(value) ||
    (/^[A-Za-z0-9_-]{8,24}$/.test(value.trim()) && /[A-Z]/.test(value) && /[a-z]/.test(value));

  const visibleResults = (() => {
    if (!results?.length) return results;
    const filter = packFilter.trim();
    if (!filter) return results;
    const igCode =
      filter.match(/instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]{5,24})/i)?.[1] ??
      (/^[A-Za-z0-9_-]{8,24}$/.test(filter) ? filter : null);
    const imgMatch = filter.match(/[?&]img_index=(\d+)/i);
    const wantedSlide =
      imgMatch && Number.isFinite(Number(imgMatch[1]))
        ? Math.max(0, Math.floor(Number(imgMatch[1])) - 1)
        : null;
    const tokens = filter
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[^a-z0-9\s_-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1);
    const filtered = results.filter((o) => {
      if (igCode) {
        const id = o.id;
        if (
          id === igCode ||
          id.startsWith(`${igCode}-s`) ||
          id.toLowerCase() === igCode.toLowerCase() ||
          id.toLowerCase().startsWith(`${igCode.toLowerCase()}-s`)
        ) {
          return true;
        }
      }
      const hay = `${o.title} ${o.id} ${o.credit}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
    if (!filtered.length) return filtered;
    if (igCode && wantedSlide != null) {
      return [...filtered].sort((a, b) => {
        const slideOf = (id: string) => {
          const m = id.match(/-s(\d+)$/i);
          return m ? Number(m[1]) : -1;
        };
        const da = slideOf(a.id) === wantedSlide ? -1000 : Math.abs(slideOf(a.id) - wantedSlide);
        const db = slideOf(b.id) === wantedSlide ? -1000 : Math.abs(slideOf(b.id) - wantedSlide);
        return da - db || a.id.localeCompare(b.id);
      });
    }
    return filtered;
  })();

  const post = async <T,>(body: Record<string, unknown>): Promise<T> => {
    const res = await fetch("/api/editing/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId, ...body }),
    });
    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) throw new Error(json.error || "B-roll request failed.");
    return json;
  };

  const loadPack = async (
    seedFilter?: string,
    pack: "mriliquid" | "luxury" = "mriliquid",
  ) => {
    const seed = (seedFilter ?? query).trim();
    // Pasted IG links should search the pack by shortcode, not dump 200+ thumbs.
    if (seed && looksLikeIgRef(seed)) {
      setPackFilter(seed);
      await runSearch(seed);
      return;
    }
    setSearching(true);
    onError(null);
    try {
      const json = await post<{ options: StockOption[]; provider: string }>({
        action: "pack",
        pack,
      });
      setResults((json.options ?? []).map(ensurePublicStockThumb));
      setProvider(
        json.provider ??
          (pack === "luxury" ? "@Luxury pack" : "@mr.iliquid pack"),
      );
      if (seed) setPackFilter(seed);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not open pack.");
    } finally {
      setSearching(false);
    }
  };

  const runSearch = async (
    q = query,
    source: "all" | "web" = packsOn ? stockSource : "web",
  ) => {
    const term = q.trim();
    if (!term) return;
    const resolved: "all" | "web" = packsOn ? source : "web";
    setSearching(true);
    onError(null);
    setStockSource(resolved);
    try {
      const json = await post<{ options: StockOption[]; provider: string }>({
        action: "search",
        query: term,
        source: resolved,
      });
      setResults((json.options ?? []).map(ensurePublicStockThumb));
      setProvider(json.provider);
      if (resolved === "all" && looksLikeIgRef(term)) setPackFilter(term);
      else setPackFilter("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };

  /** Place an option at a time range; pass `replace` to swap an existing clip. */
  const place = async (
    option: StockOption,
    start: number,
    end: number,
    label: string,
    replace?: EditInsert | null,
  ) => {
    const key = `${option.provider}:${option.id}`;
    setPlacing(key);
    onError(null);
    try {
      const json = await post<{ insert: EditInsert }>({
        action: "use",
        provider: option.provider,
        id: option.id,
        start,
        end,
        mode: replace?.mode ?? "cutaway",
        label: label || option.title,
      });
      const nextInsert = replace
        ? {
            ...json.insert,
            start: replace.start,
            end: replace.end,
            mode: replace.mode,
            motion: replace.motion,
          }
        : json.insert;
      apply((d) => ({
        ...d,
        layers: { ...d.layers, inserts: true },
        inserts: sortByStart([
          ...d.inserts.filter((x) => x.id !== replace?.id),
          nextInsert,
        ]),
      }));
      setReplaceId(null);
      seek(replace?.start ?? start);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not add that clip.");
    } finally {
      setPlacing(null);
    }
  };

  const pickOption = (option: StockOption, label?: string) => {
    if (replaceTarget) {
      void place(
        option,
        replaceTarget.start,
        replaceTarget.end,
        label || option.title || replaceTarget.label,
        replaceTarget,
      );
      return;
    }
    const t = round2(now());
    void place(
      option,
      t,
      round2(Math.min(doc.durationSec, t + 2.5)),
      label || query.trim() || option.title,
    );
  };

  const startReplace = async (
    ins: EditInsert,
    source: "all" | "web" = packsOn ? "all" : "web",
  ) => {
    const resolved: "all" | "web" = packsOn ? source : "web";
    setReplaceId(ins.id);
    setStockSource(resolved);
    seek(ins.start);
    setQuery(ins.label || "");
    setSearching(true);
    onError(null);
    try {
      if (resolved === "web") {
        const term = (ins.label || query || "lifestyle b-roll").trim();
        const searchJson = await post<{ options: StockOption[]; provider: string }>({
          action: "search",
          query: term,
          source: "web",
        });
        setResults((searchJson.options ?? []).map(ensurePublicStockThumb));
        setProvider(searchJson.provider ?? "Web stock");
        setPackFilter("");
        return;
      }
      const [packMr, packLux, searchJson] = await Promise.all([
        post<{ options: StockOption[]; provider: string }>({
          action: "pack",
          pack: "mriliquid",
        }),
        post<{ options: StockOption[]; provider: string }>({
          action: "pack",
          pack: "luxury",
        }),
        ins.label.trim()
          ? post<{ options: StockOption[]; provider: string }>({
              action: "search",
              query: ins.label.trim(),
              source: "all",
            })
          : Promise.resolve(null),
      ]);
      const pack = [
        ...(packMr.options ?? []),
        ...(packLux.options ?? []),
      ].map(ensurePublicStockThumb);
      const searched = (searchJson?.options ?? []).map(ensurePublicStockThumb);
      const seen = new Set<string>();
      const merged: StockOption[] = [];
      for (const o of [...searched, ...pack]) {
        const k = `${o.provider}:${o.id}`;
        if (seen.has(k)) continue;
        seen.add(k);
        merged.push(o);
      }
      setResults(merged);
      setProvider(
        searchJson?.provider ??
          packMr.provider ??
          packLux.provider ??
          "@mr.iliquid · @Luxury packs",
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not load replacements.");
    } finally {
      setSearching(false);
    }
  };

  const patch = (id: string, p: Partial<EditInsert>) =>
    apply((d) => ({ ...d, inserts: d.inserts.map((x) => (x.id === id ? { ...x, ...p } : x)) }));

  const momentFor = (ins: EditInsert) =>
    moments.find((m) => Math.abs(m.start - ins.start) < 0.6 || m.query === ins.label);

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle>B-roll Cutaways</SectionTitle>
          <Toggle label="Show" on={doc.layers.inserts} onChange={(v) => apply((d) => ({ ...d, layers: { ...d.layers, inserts: v } }))} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <SmallBtn disabled={finding || uploading} onClick={onFind}>
            {finding ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
            {finding ? "Finding And Checking Clips…" : "Find B-roll For Me"}
          </SmallBtn>
          {packsOn ? (
            <>
              <SmallBtn
                disabled={finding || uploading || searching}
                onClick={() => void loadPack(query, "mriliquid")}
              >
                {searching && !replaceId ? "Loading Pack…" : "Browse @mr.iliquid"}
              </SmallBtn>
              <SmallBtn
                disabled={finding || uploading || searching}
                onClick={() => void loadPack(query, "luxury")}
              >
                {searching && !replaceId ? "Loading Pack…" : "Browse @Luxury"}
              </SmallBtn>
            </>
          ) : null}
          <SmallBtn disabled={uploading || finding} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
            Upload Clip Or Photo
          </SmallBtn>
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = "";
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {packsOn
            ? "Upload your own video or photo. Photos get a one-shot ease zoom. Replace uses @mr.iliquid / @Luxury first (dev only); Replace web is Pexels / Unsplash / Pixabay / Openverse only."
            : "Upload your own video or photo. Photos get a one-shot ease zoom. Replace uses Pexels / Unsplash / Pixabay / Openverse."}
        </p>
      </div>

      {replaceTarget ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/50 bg-sky-500/10 px-3 py-2.5 text-sm">
          <p>
            Replacing <span className="font-medium">{replaceTarget.label || "clip"}</span>
            <span className="text-muted-foreground">
              {" "}
              — {effectiveSource === "web" ? "web stock only" : "pack + web"} · pick below
            </span>
          </p>
          <div className="flex flex-wrap gap-1">
            {packsOn ? (
              <SmallBtn
                active={stockSource === "all"}
                disabled={searching}
                onClick={() => void startReplace(replaceTarget, "all")}
              >
                Pack
              </SmallBtn>
            ) : null}
            <SmallBtn
              active={effectiveSource === "web"}
              disabled={searching}
              onClick={() => void startReplace(replaceTarget, "web")}
            >
              Web
            </SmallBtn>
            <SmallBtn onClick={() => setReplaceId(null)}>Cancel</SmallBtn>
          </div>
        </div>
      ) : null}

      <ul className="space-y-2.5">
        {doc.inserts.map((ins) => {
          const moment = momentFor(ins);
          const alternatives = moment?.options ?? [];
          const active = replaceId === ins.id;
          return (
            <li
              key={ins.id}
              className={cn(
                "space-y-2.5 rounded-2xl border p-3",
                active ? "border-sky-500/60 bg-sky-500/5" : "border-border",
              )}
            >
              <div className="flex gap-3">
                <button type="button" onClick={() => seek(ins.start)} className="shrink-0" aria-label="Jump to clip">
                  <InsertPreview jobId={jobId} file={ins.file} label={ins.label} />
                </button>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-medium">{ins.label}</p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Duplicate clip"
                        title="Duplicate"
                        onClick={() => {
                          const range = duplicateRange(ins.start, ins.end, doc.durationSec);
                          apply((d) => ({
                            ...d,
                            layers: { ...d.layers, inserts: true },
                            inserts: sortByStart([
                              ...d.inserts,
                              {
                                ...structuredClone(ins),
                                ...range,
                                id: `ins-${Math.random().toString(36).slice(2, 10)}`,
                              },
                            ]),
                          }));
                          seek(playableTime(doc.cuts, doc.durationSec, range.start + 0.05));
                        }}
                      >
                        <Copy className="size-4 text-muted-foreground hover:text-foreground" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove clip"
                        onClick={() => {
                          if (replaceId === ins.id) setReplaceId(null);
                          apply((d) => ({
                            ...d,
                            inserts: d.inserts.filter((x) => x.id !== ins.id),
                          }));
                        }}
                      >
                        <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <CutTimeInput
                      value={ins.start}
                      cuts={doc.cuts}
                      durationSec={doc.durationSec}
                      onChange={(v) => patch(ins.id, { start: v, end: Math.max(ins.end, v + 0.2) })}
                    />
                    to
                    <CutTimeInput
                      value={ins.end}
                      cuts={doc.cuts}
                      durationSec={doc.durationSec}
                      onChange={(v) => patch(ins.id, { end: Math.max(ins.start + 0.2, v) })}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {packsOn ? (
                      <SmallBtn
                        active={active && stockSource === "all"}
                        disabled={searching && active}
                        onClick={() => {
                          if (active && stockSource === "all") setReplaceId(null);
                          else void startReplace(ins, "all");
                        }}
                      >
                        {searching && active && stockSource === "all" ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <RefreshCw className="size-3" />
                        )}
                        {active && stockSource === "all" ? "Replacing…" : "Replace"}
                      </SmallBtn>
                    ) : null}
                    <SmallBtn
                      active={active && effectiveSource === "web"}
                      disabled={searching && active}
                      onClick={() => {
                        if (active && effectiveSource === "web") setReplaceId(null);
                        else void startReplace(ins, "web");
                      }}
                    >
                      {searching && active && effectiveSource === "web" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Search className="size-3" />
                      )}
                      {active && effectiveSource === "web"
                        ? packsOn
                          ? "Web…"
                          : "Replacing…"
                        : packsOn
                          ? "Replace web"
                          : "Replace"}
                    </SmallBtn>
                    <SmallBtn active={ins.mode === "cutaway"} onClick={() => patch(ins.id, { mode: "cutaway" })}>
                      Full Screen
                    </SmallBtn>
                    <SmallBtn active={ins.mode === "pip"} onClick={() => patch(ins.id, { mode: "pip" })}>
                      Corner
                    </SmallBtn>
                  </div>
                  <MotionFields
                    keyPrefix={`ins-${ins.id}`}
                    value={sanitizeMotion(ins.motion, DEFAULT_INSERT_MOTION)}
                    onChange={(motion, key) =>
                      apply(
                        (d) => ({
                          ...d,
                          inserts: d.inserts.map((x) => (x.id === ins.id ? { ...x, motion } : x)),
                        }),
                        key,
                      )
                    }
                  />
                </div>
              </div>
              {alternatives.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-muted-foreground">Quick swap</p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {alternatives.map((raw) => {
                      const o = ensurePublicStockThumb(raw);
                      const key = `${o.provider}:${o.id}`;
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={placing != null}
                          title={`${o.title} · ${o.credit}`}
                          onClick={() => void place(o, ins.start, ins.end, o.title || ins.label, ins)}
                          className="relative h-20 w-[45px] shrink-0 overflow-hidden rounded-md border border-border bg-muted hover:border-foreground/50 disabled:opacity-50"
                        >
                          <img src={o.thumb} alt={o.title} loading="lazy" className="size-full object-cover" />
                          {placing === key ? (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/50">
                              <Loader2 className="size-3.5 animate-spin text-white" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="space-y-3 border-t border-border pt-4">
        <SectionTitle hint={replaceTarget ? "Tap a result to replace the clip" : "Adds at the playhead"}>
          {replaceTarget ? "Pick A Replacement" : "Search For A Clip"}
        </SectionTitle>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query, packsOn ? "all" : "web");
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onPaste={(e) => {
              if (!packsOn) return;
              const pasted = e.clipboardData.getData("text").trim();
              if (!looksLikeIgRef(pasted)) return;
              e.preventDefault();
              setQuery(pasted);
              setPackFilter(pasted);
              void runSearch(pasted);
            }}
            placeholder={
              packsOn
                ? replaceTarget
                  ? "Search or paste an Instagram link…"
                  : "Shot description or Instagram link…"
                : "Describe the shot…"
            }
            className="min-w-0 flex-1 rounded-full border border-border bg-background px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-2 text-sm font-medium text-background disabled:opacity-40"
          >
            {searching ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
            Search
          </button>
          {packsOn ? (
            <button
              type="button"
              disabled={searching || !query.trim()}
              onClick={() => void runSearch(query, "web")}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-2 text-sm font-medium disabled:opacity-40"
              title="Search web stock only — skip local packs"
            >
              Web
            </button>
          ) : null}
        </form>
        {packsOn && results && results.length > 12 ? (
          <input
            value={packFilter}
            onChange={(e) => setPackFilter(e.target.value)}
            placeholder="Filter pack… code, caption, or Instagram URL"
            className="w-full rounded-full border border-border bg-background px-3.5 py-2 text-sm"
          />
        ) : null}
        {results ? (
          visibleResults && visibleResults.length ? (
            <div className="max-h-[52dvh] overflow-y-auto pr-1">
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {visibleResults.map((raw) => {
                  const o = ensurePublicStockThumb(raw);
                  const key = `${o.provider}:${o.id}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={placing != null}
                      title={
                        replaceTarget
                          ? `Replace with: ${o.title} · ${o.credit}`
                          : `${o.title} · ${o.credit}`
                      }
                      onClick={() => pickOption(o)}
                      className={cn(
                        "relative aspect-[9/16] overflow-hidden rounded-lg border bg-muted hover:border-foreground/50 disabled:opacity-50",
                        replaceTarget ? "border-sky-500/40" : "border-border",
                      )}
                    >
                      <img src={o.thumb} alt={o.title} loading="lazy" className="size-full object-cover" />
                      <span className="absolute top-1 left-1 rounded bg-black/65 px-1 text-[9px] font-medium text-white">
                        {o.kind === "video" ? "Video" : "Photo"}
                      </span>
                      {replaceTarget ? (
                        <span className="absolute inset-x-0 bottom-0 bg-sky-600/90 py-0.5 text-center text-[9px] font-medium text-white">
                          Use
                        </span>
                      ) : null}
                      {placing === key ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/50">
                          <Loader2 className="size-4 animate-spin text-white" />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {packFilter.trim()
                ? "No pack matches for that filter. Clear the filter or try another Instagram link."
                : "Nothing found. Try describing the shot differently."}
            </p>
          )
        ) : null}
        <p className="text-xs text-muted-foreground">
          {replaceTarget
            ? effectiveSource === "web"
              ? "Web stock only — same start/end and motion, footage swaps."
              : "Keeps the same start/end and motion — only the footage changes."
            : !packsOn || effectiveSource === "web"
              ? `Web only · ${provider ?? "Pexels · Unsplash · Pixabay · Openverse"}.`
              : `Prefers @mr.iliquid / @Luxury packs (dev), then ${provider ?? "stock"}. Paste an Instagram URL for pack slides.`}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Colour                                                              */
/* ------------------------------------------------------------------ */

export function ColorPanel({
  doc,
  apply,
  jobId,
  frameT,
  suggestion,
  suggesting,
  onSuggest,
}: {
  doc: EditDoc;
  apply: ApplyFn;
  jobId: string;
  frameT: number;
  suggestion: GradeSuggestion | null;
  suggesting: boolean;
  onSuggest: () => void;
}) {
  const adjust = doc.adjust;
  const setAdjust = (k: keyof GradeAdjust, v: number) =>
    apply((d) => ({ ...d, adjust: { ...d.adjust, [k]: round2(v) } }), `adjust-${k}`);
  const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`;
  const setLayer = (k: keyof EditLayers, v: boolean) =>
    apply((d) => ({ ...d, layers: { ...d.layers, [k]: v } }));

  const applySuggestion = (s: GradeSuggestion) =>
    apply((d) => ({ ...d, grade: s.look, adjust: { ...DEFAULT_ADJUST, ...s.adjust } }));
  const suggestionApplied =
    suggestion != null &&
    doc.grade === suggestion.look &&
    (Object.keys(suggestion.adjust) as (keyof GradeAdjust)[]).every(
      (k) => Math.abs((suggestion.adjust[k] ?? 0) - adjust[k]) < 0.011,
    );

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">Auto Grade</p>
            <p className="text-xs text-muted-foreground">
              Looks at your footage and corrects exposure, colour cast and contrast.
            </p>
          </div>
          <SmallBtn disabled={suggesting} onClick={onSuggest}>
            {suggesting ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
            {suggestion ? "Analyse Again" : "Analyse My Footage"}
          </SmallBtn>
        </div>
        {suggestion ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <p className="min-w-0 flex-1 text-xs">
              <span className="font-medium">
                {GRADE_LOOKS.find((g) => g.id === suggestion.look)?.label ?? "Neutral"} look.
              </span>{" "}
              <span className="text-muted-foreground">{suggestion.reason}</span>
            </p>
            <SmallBtn active={suggestionApplied} onClick={() => applySuggestion(suggestion)}>
              {suggestionApplied ? <Check className="size-3" /> : null}
              {suggestionApplied ? "Applied" : "Apply"}
            </SmallBtn>
          </div>
        ) : null}
      </div>

      <div className="space-y-2.5">
        <SectionTitle hint="Thumbs = export grade · live preview now tracks the same recipe">Look</SectionTitle>
        <div className="grid grid-cols-5 gap-2">
          {GRADE_LOOKS.map((g) => {
            const active = doc.grade === g.id;
            return (
              <button
                key={g.id}
                type="button"
                title={g.hint}
                onClick={() => apply((d) => ({ ...d, grade: g.id }))}
                className={cn(
                  "overflow-hidden rounded-xl border text-left transition-colors",
                  active ? "border-foreground ring-1 ring-foreground/30" : "border-border hover:border-foreground/40",
                )}
              >
                <img
                  src={`/api/editing/frame?jobId=${jobId}&t=${frameT.toFixed(2)}&look=${g.id}`}
                  alt=""
                  loading="lazy"
                  className="aspect-[3/4] w-full bg-muted object-cover"
                />
                <span className={cn("block truncate px-1.5 py-1 text-center text-[11px] font-medium", active && "bg-foreground text-background")}>
                  {g.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <SectionTitle>Adjust</SectionTitle>
          <SmallBtn disabled={!isAdjusted(adjust)} onClick={() => apply((d) => ({ ...d, adjust: { ...DEFAULT_ADJUST } }))}>
            Reset
          </SmallBtn>
        </div>
        <RangeRow label="Exposure" value={adjust.exposure} min={-1} max={1} format={signed} onChange={(v) => setAdjust("exposure", v)} onReset={() => setAdjust("exposure", 0)} />
        <RangeRow label="Contrast" value={adjust.contrast} min={-1} max={1} format={signed} onChange={(v) => setAdjust("contrast", v)} onReset={() => setAdjust("contrast", 0)} />
        <RangeRow label="Saturation" value={adjust.saturation} min={-1} max={1} format={signed} onChange={(v) => setAdjust("saturation", v)} onReset={() => setAdjust("saturation", 0)} />
        <RangeRow label="Warmth" value={adjust.temperature} min={-1} max={1} format={signed} onChange={(v) => setAdjust("temperature", v)} onReset={() => setAdjust("temperature", 0)} />
        <RangeRow label="Vignette" value={adjust.vignette} min={0} max={1} onChange={(v) => setAdjust("vignette", v)} onReset={() => setAdjust("vignette", 0)} />
      </div>

      <div className="space-y-3">
        <SectionTitle hint="Applied on export">Enhance</SectionTitle>
        <RangeRow label="Sharpen" value={adjust.sharpen} min={0} max={1} onChange={(v) => setAdjust("sharpen", v)} onReset={() => setAdjust("sharpen", 0)} />
        <RangeRow label="Reduce Noise" value={adjust.denoise} min={0} max={1} onChange={(v) => setAdjust("denoise", v)} onReset={() => setAdjust("denoise", 0)} />
        <div className="space-y-1.5">
          <p className="text-xs font-medium">Export Resolution</p>
          <div className="grid grid-cols-3 gap-2">
            {OUTPUT_SIZES.map((s) => {
              const active = doc.output.height === s.height;
              return (
                <button
                  key={s.height}
                  type="button"
                  onClick={() => apply((d) => ({ ...d, output: { height: s.height } }))}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left",
                    active ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted/40",
                  )}
                >
                  <span className="block text-sm font-medium">{s.label}</span>
                  <span className={cn("block text-[11px]", active ? "text-background/70" : "text-muted-foreground")}>
                    {s.width}×{s.height} · {s.hint}
                  </span>
                </button>
              );
            })}
          </div>
          {doc.output.height !== 1920 ? (
            <p className="text-xs text-muted-foreground">
              Upscales with Lanczos resampling and adaptive sharpening; captions and graphics are
              redrawn at full resolution so they stay crisp. It cannot add detail the camera did
              not capture, and export takes longer.
            </p>
          ) : null}
        </div>
        <Toggle
          label="Clean up audio (levels + rumble filter)"
          on={doc.audioCleanup}
          onChange={(v) => apply((d) => ({ ...d, audioCleanup: v }))}
        />
      </div>

      <Collapsible title="Show Or Hide Layers" defaultOpen>
        <div className="-m-1.5 divide-y divide-border">
          <Toggle label="Captions" on={doc.layers.captions} onChange={(v) => setLayer("captions", v)} />
          <Toggle label="Graphics" on={doc.layers.popups} onChange={(v) => setLayer("popups", v)} />
          <Toggle label="Big word callouts" on={doc.layers.callouts} onChange={(v) => setLayer("callouts", v)} />
          <Toggle label="Hook + headline" on={doc.layers.hook} onChange={(v) => setLayer("hook", v)} />
          <Toggle label="B-roll" on={doc.layers.inserts} onChange={(v) => setLayer("inserts", v)} />
        </div>
      </Collapsible>
    </div>
  );
}

/** Viral BG music — off by default; export mixes a soft bed under VO. */
export function MusicPanel({
  doc,
  apply,
}: {
  doc: EditDoc;
  apply: ApplyFn;
}) {
  const [mood, setMood] = useState<ViralMood | "all">("all");
  const on = doc.bgMusic === true;
  const choice: BgMusicBedChoice = doc.bgMusicBed ?? "auto";
  const aiMode = choice === "auto";
  const suggested = pickViralBed(doc);
  const activeId = resolveBgMusicBed(doc);
  const activeMeta = getViralBed(activeId);
  const suggestedMeta = getViralBed(suggested);

  const beds = useMemo(
    () => (mood === "all" ? VIRAL_BEDS : VIRAL_BEDS.filter((b) => b.mood === mood)),
    [mood],
  );

  const setBed = (next: BgMusicBedChoice) =>
    apply((d) => ({ ...d, bgMusic: true, bgMusicBed: next }), "bg-music-bed");

  const chip = (active: boolean) =>
    cn(
      "rounded-xl border px-3 py-2 text-left transition",
      active
        ? "border-foreground bg-foreground/5 ring-1 ring-foreground/20"
        : "border-border hover:border-foreground/40",
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle hint={`${VIRAL_BEDS.length} beds · live + export`}>
          Music
        </SectionTitle>
        <Toggle
          label="On"
          on={on}
          onChange={(v) => apply((d) => ({ ...d, bgMusic: v }), "bg-music")}
        />
      </div>

      <div
        className={cn(
          "rounded-2xl border p-3.5 transition",
          on ? "border-foreground/30 bg-foreground/[0.03]" : "border-border bg-muted/15",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Now playing</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {on
                ? "Soft under the take — same bed goes into export."
                : "Off by default. Turn on to hear a bed under preview."}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
              on ? "bg-foreground text-background" : "bg-muted text-muted-foreground",
            )}
          >
            {aiMode ? "AI" : "Manual"}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{activeMeta.label}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {aiMode ? `AI pick · ${activeMeta.hint}` : activeMeta.hint}
            </p>
          </div>
          {aiMode ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-muted-foreground">
              <Sparkles className="size-3" aria-hidden />
              Best fit
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={chip(aiMode)}
          onClick={() => setBed("auto")}
        >
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-3.5 shrink-0" aria-hidden />
            Let AI pick
          </span>
          <span className="mt-1 block text-[11px] text-muted-foreground">
            Matches look · grade · length
          </span>
          {aiMode ? (
            <span className="mt-2 block truncate text-[11px] font-medium">
              → {suggestedMeta.label}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className={chip(!aiMode)}
          onClick={() => {
            if (aiMode) setBed(suggested);
          }}
        >
          <span className="text-sm font-semibold">Pick myself</span>
          <span className="mt-1 block text-[11px] text-muted-foreground">
            Choose any bed below
          </span>
          {!aiMode ? (
            <span className="mt-2 block truncate text-[11px] font-medium">
              → {activeMeta.label}
            </span>
          ) : null}
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            Catalog · {beds.length}
          </p>
          {!aiMode ? (
            <button
              type="button"
              className="text-[11px] text-muted-foreground hover:text-foreground"
              onClick={() => setBed("auto")}
            >
              Back to AI
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VIRAL_MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMood(m.id)}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition",
                mood === m.id
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="grid max-h-[22rem] gap-1.5 overflow-y-auto pr-0.5">
          {beds.map((bed) => {
            const selected = !aiMode && bed.id === choice;
            const aiSuggest = aiMode && bed.id === suggested;
            return (
              <button
                key={bed.id}
                type="button"
                onClick={() => setBed(bed.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition",
                  selected
                    ? "border-foreground bg-foreground/5 ring-1 ring-foreground/20"
                    : aiSuggest
                      ? "border-foreground/40 bg-foreground/[0.03]"
                      : "border-border bg-background hover:border-foreground/40",
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{bed.label}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{bed.hint}</p>
                </div>
                <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                  {selected ? "Selected" : aiSuggest ? "AI pick" : bed.mood}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground">
        Hit play on the take to hear the bed under the voice. Volume stays soft so talk leads.
      </p>
    </div>
  );
}
