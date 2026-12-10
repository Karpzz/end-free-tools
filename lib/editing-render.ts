/**
 * Server-side MP4 render for the Editing tool.
 *
 * Text layers are drawn as transparent PNG frames with sharp (SVG) and
 * composited with ffmpeg overlay, so the pipeline works on ffmpeg builds
 * without libass / drawtext.
 * Overlay layout comes from lib/edit-overlay so it matches the live editor.
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import sharp from "sharp";

import { embedCaptionFontsInSvg } from "@/lib/edit-fonts";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  getClaudeModel,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  DEFAULT_ADJUST,
  DEFAULT_OUTPUT,
  ffmpegGradeFilters,
  ffmpegPreFilters,
  outputSize,
} from "@/lib/edit-grade";
import { sanitizeArtSvg, SLOW_KINDS } from "@/lib/edit-graphics";
import { writePersonMatteStream } from "@/lib/edit-matte";
import { inferCaptionLayout } from "@/lib/edit-caption-layout";
import {
  applyStyleTemplate,
  getStyleTemplate,
  glowBloomForCaption,
  isStyleTemplateId,
  softShadowForCaption,
} from "@/lib/edit-style-templates";
import {
  cutAt,
  defaultLayers,
  defaultLook,
  EMPTY_FRAME,
  frameStateAt,
  hasBehindCallouts,
  keptRanges,
  mapToOutput,
  outputDuration,
  overlayMarks,
  planOverlay,
  cutOptsForPacing,
  silenceCuts,
  rescueOverlaysFromCuts,
  POPUP_KINDS,
  svgForState,
  DEFAULT_HOOK_LOOK,
  HOOK_SECONDS,
  type EditDoc,
  type EditInsert,
  type EditRange,
  type EditZoom,
  type FrameState,
  type PopupKind,
  type SvgLayer,
} from "@/lib/edit-overlay";
import {
  DEFAULT_INSERT_MOTION,
  insertFfmpegAnimFilters,
  sanitizeMotion,
} from "@/lib/edit-motion";
import { resolveBgMusicBed, resolveViralBedFile } from "@/lib/edit-music";
import { buildSfxTrack, sfxCuesFromPopups } from "@/lib/edit-sfx";
import {
  EDIT_THEMES,
  normalizeEditElements,
  type EditingInput,
  type EditStyleId,
  type VideoAnalysis,
} from "@/lib/editing";
import type { TranscriptWord } from "@/lib/video-analyze";

const execFileAsync = promisify(execFile);

const W = 1080;
const H = 1920;
const FPS = 30;

export type RenderCallout = {
  text: string;
  start: number;
  end: number;
  depth?: "front" | "behind";
  shape?: "box" | "pill" | "bare";
  color?: string;
  x?: number;
  y?: number;
  scale?: number;
  rotate?: number;
};
export type RenderZoom = { start: number; end: number; scale: number };
export type RenderPopup = {
  text: string;
  start: number;
  end: number;
  kind: PopupKind;
  color?: string;
  x?: number;
  y?: number;
  scale?: number;
  title?: string;
  items?: string[];
  values?: number[];
  unit?: string;
  svg?: string;
};

export type RenderRecipe = {
  hookTitle: string;
  emphasisWordIndexes: number[];
  callouts: RenderCallout[];
  zooms: RenderZoom[];
  popups: RenderPopup[];
};

/* ------------------------------------------------------------------ */
/* Recipe                                                              */
/* ------------------------------------------------------------------ */

function cleanWord(w: string): string {
  return w.replace(/^[^\p{L}\p{N}$%]+|[^\p{L}\p{N}$%]+$/gu, "");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function heuristicRecipe(
  words: TranscriptWord[],
  durationSec: number,
  styleId: EditStyleId,
  opts: {
    autoVisuals?: boolean;
    elements?: EditingInput["elements"];
    intensity?: number;
    theme?: EditingInput["theme"];
  } = {},
): RenderRecipe {
  const autoVisuals = opts.autoVisuals !== false;
  const elements = normalizeEditElements(opts.elements);
  const intensity = Math.max(0, Math.min(100, opts.intensity ?? 70)) / 100;
  const theme =
    EDIT_THEMES.find((t) => t.id === opts.theme) ??
    EDIT_THEMES.find((t) => t.id === "big-type")!;

  const emphasisWordIndexes: number[] = [];
  let lastPick = -10;
  words.forEach((w, i) => {
    const c = cleanWord(w.word);
    const strong = /\d|\$|%/.test(c) || c.length >= 7;
    if (strong && i - lastPick >= 4) {
      emphasisWordIndexes.push(i);
      lastPick = i;
    }
  });

  const kinds: PopupKind[] = (
    elements.charts
      ? ["stat", ...theme.popupKinds.filter((k) => k !== "stat")]
      : theme.popupKinds
  ) as PopupKind[];
  const colors = theme.colors.length ? theme.colors : ["#FFE600", "#39E1FF"];
  const baseCallouts = styleId === "motion" || theme.forceHook ? 8 : 5;
  const calloutCap = Math.max(
    0,
    Math.round(baseCallouts * intensity * theme.calloutDensity),
  );
  const popupCap = Math.max(
    0,
    Math.round(6 * intensity * theme.popupDensity),
  );

  const callouts: RenderCallout[] =
    autoVisuals && elements.callouts
      ? emphasisWordIndexes.slice(0, calloutCap).map((i, n) => ({
          text: cleanWord(words[i]!.word),
          start: words[i]!.start,
          end: Math.min(durationSec, words[i]!.start + 1.2),
          depth:
            elements.behind &&
            theme.preferBehind &&
            (n % (theme.preferBehind ? 2 : 3) === 1)
              ? ("behind" as const)
              : ("front" as const),
          shape: theme.shapes[n % theme.shapes.length]!,
          color: colors[n % colors.length],
          x: 0.5,
          y: 0.36 + (n % 3) * 0.06,
          scale: 1,
        }))
      : [];

  // No model available: only build graphics the transcript can back up.
  // Numbers become counting stats / rings, other key words become kinetic type
  // or a tag cloud of the next few key words. Nothing is invented.
  const phraseBefore = (i: number) =>
    words
      .slice(Math.max(0, i - 3), i)
      .map((w) => cleanWord(w.word))
      .filter(Boolean)
      .join(" ")
      .slice(0, 28);
  const popups: RenderPopup[] = [];
  if (autoVisuals && (elements.popups || elements.motion || elements.charts)) {
    let lastEnd = -1;
    emphasisWordIndexes.forEach((i, n) => {
      if (popups.length >= popupCap) return;
      const w = words[i]!;
      if (w.start < lastEnd + 0.4) return;
      const word = cleanWord(w.word);
      const isNum = /\d/.test(word);
      let popup: RenderPopup;
      if (isNum && elements.charts) {
        const pct = /%$/.test(word) && Number.parseFloat(word) <= 100;
        popup = {
          kind: pct ? "meter" : "stat",
          text: word.slice(0, 12),
          title: phraseBefore(i),
          start: w.start,
          end: w.start + 2.4,
        };
      } else {
        const near = emphasisWordIndexes
          .slice(n, n + 4)
          .filter((j) => words[j]!.start - w.start < 6)
          .map((j) => cleanWord(words[j]!.word).slice(0, 16))
          .filter(Boolean);
        const kind = kinds.find((k) => k === "chips" || k === "stack" || k === "underline") ?? "underline";
        popup =
          kind === "underline" || near.length < 3
            ? { kind: "underline", text: word.slice(0, 18), start: w.start, end: w.start + 1.4 }
            : { kind, text: word.slice(0, 18), items: near, start: w.start, end: w.start + 2.4 };
      }
      const spot = popups.length % 2 === 0 ? 0.27 : 0.73;
      popup.end = Math.min(durationSec, popup.end);
      popup.color = colors[(n + 2) % colors.length];
      popup.x = popup.kind === "underline" ? 0.5 : spot;
      popup.y = popup.kind === "underline" ? 0.3 : 0.26;
      popups.push(popup);
      lastEnd = popup.end;
    });
  }

  const zooms: RenderZoom[] = [];

  // Both styles get a short opening hook; captions skips all other graphics.
  const hookTitle = words
    .slice(0, 5)
    .map((w) => cleanWord(w.word))
    .filter(Boolean)
    .join(" ");

  return sanitizeRecipe(
    {
      hookTitle,
      emphasisWordIndexes,
      callouts: styleId === "captions" ? [] : callouts,
      zooms,
      popups: styleId === "captions" ? [] : popups,
    },
    words.length,
    durationSec,
  );
}

export function sanitizeRecipe(
  raw: unknown,
  wordCount: number,
  durationSec: number,
): RenderRecipe {
  const o =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const clampT = (n: unknown) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return NaN;
    return Math.max(0, Math.min(durationSec, v));
  };

  const emphasisWordIndexes = Array.isArray(o.emphasisWordIndexes)
    ? [
        ...new Set(
          o.emphasisWordIndexes
            .map((n) => Math.floor(Number(n)))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < wordCount),
        ),
      ].sort((a, b) => a - b)
    : [];

  const callouts: RenderCallout[] = [];
  if (Array.isArray(o.callouts)) {
    const parsed = (o.callouts as Record<string, unknown>[])
      .map((c) => {
        const start = clampT(c.start);
        let end = clampT(c.end);
        if (!Number.isFinite(end) || end <= start) end = start + 1.2;
        end = Math.min(durationSec, Math.max(start + 0.6, Math.min(end, start + 2.2)));
        const text = String(c.text ?? "")
          .replace(/\r\n?/g, "\n")
          .replace(/[\u2013\u2014]/g, "-")
          .split("\n")
          .map((l) => l.replace(/\s+/g, " ").trim().slice(0, 36))
          .filter(Boolean)
          .slice(0, 4)
          .join("\n");
        const color =
          typeof c.color === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c.color)
            ? c.color.toUpperCase()
            : undefined;
        return {
          text,
          start,
          end,
          depth: c.depth === "behind" ? ("behind" as const) : ("front" as const),
          shape:
            c.shape === "pill" || c.shape === "bare" ? (c.shape as "pill" | "bare") : ("box" as const),
          color,
        };
      })
      .filter((c) => c.text && Number.isFinite(c.start))
      .sort((a, b) => a.start - b.start);
    for (const c of parsed) {
      const prev = callouts[callouts.length - 1];
      if (prev && c.start < prev.end + 0.15) continue;
      callouts.push({
        text: c.text,
        start: round2(c.start),
        end: round2(c.end),
        depth: c.depth,
        shape: c.shape,
        color: c.color,
        x: 0.5,
        y: 0.4,
        scale: 1,
      });
      if (callouts.length >= 24) break;
    }
  }

  const zooms: RenderZoom[] = [];
  if (Array.isArray(o.zooms)) {
    const parsed = (o.zooms as Record<string, unknown>[])
      .map((z) => {
        const start = clampT(z.start);
        let end = clampT(z.end);
        if (!Number.isFinite(end) || end <= start) end = start + 0.6;
        const scale = Math.max(1.06, Math.min(1.22, Number(z.scale) || 1.12));
        return { start, end: Math.min(end, start + 0.6), scale };
      })
      .filter((z) => Number.isFinite(z.start))
      .sort((a, b) => a.start - b.start);
    for (const z of parsed) {
      const prev = zooms[zooms.length - 1];
      if (prev && z.start < prev.end) continue;
      zooms.push({ start: round2(z.start), end: round2(z.end), scale: round2(z.scale) });
      if (zooms.length >= 40) break;
    }
  }

  const popups = sanitizeRecipePopups(o.popups, durationSec);

  const hookTitle = String(o.hookTitle ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .trim()
    .slice(0, 40);

  return { hookTitle, emphasisWordIndexes, callouts, zooms, popups };
}

const tidy = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Clamp model-authored graphics: timing, text length, real numbers, safe SVG. */
export function sanitizeRecipePopup(raw: unknown, durationSec: number): RenderPopup | null {
  const c = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const start = Number(c.start);
  if (!Number.isFinite(start) || start < 0 || start >= durationSec) return null;
  const kind = POPUP_KINDS.includes(c.kind as PopupKind) ? (c.kind as PopupKind) : "badge";
  const minLen =
    kind === "tier" || kind === "panel" || kind === "split"
      ? 3.5
      : kind === "cover" || kind === "endcard"
        ? 2.4
        : SLOW_KINDS.has(kind)
          ? 2
          : 1;
  const maxLen = kind === "tier" || kind === "panel" || kind === "split" ? 10 : 5;
  let end = Number(c.end);
  if (!Number.isFinite(end) || end <= start) end = start + minLen + 0.6;
  end = Math.min(durationSec, Math.max(start + minLen, Math.min(end, start + maxLen)));
  const items = Array.isArray(c.items)
    ? (c.items as unknown[]).map((v) => tidy(v, 36)).filter(Boolean).slice(0, 6)
    : [];
  const values = Array.isArray(c.values)
    ? (c.values as unknown[]).map(Number).filter((v) => Number.isFinite(v)).slice(0, 12)
    : [];
  const svg = kind === "art" ? sanitizeArtSvg(c.svg) : "";
  const text = tidy(c.text, kind === "prompt" ? 90 : 40);
  const title = tidy(c.title, 32);
  if (kind === "art" && !svg) return null;
  if (!text && !title && !items.length && !svg) return null;
  const x = Number(c.x);
  const y = Number(c.y);
  const scale = Number(c.scale);
  return {
    kind,
    text,
    start: round2(start),
    end: round2(end),
    color:
      typeof c.color === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c.color)
        ? c.color.toUpperCase()
        : undefined,
    x: Number.isFinite(x) ? round2(Math.max(0.08, Math.min(0.92, x))) : undefined,
    y: Number.isFinite(y) ? round2(Math.max(0.12, Math.min(0.78, y))) : undefined,
    scale: Number.isFinite(scale) ? round2(Math.max(0.6, Math.min(1.5, scale))) : undefined,
    title: title || undefined,
    items: items.length ? items : undefined,
    values: values.length ? values : undefined,
    unit: tidy(c.unit, 4) || undefined,
    svg: svg || undefined,
  };
}

function sanitizeRecipePopups(raw: unknown, durationSec: number): RenderPopup[] {
  if (!Array.isArray(raw)) return [];
  const parsed = raw
    .map((c) => sanitizeRecipePopup(c, durationSec))
    .filter((c): c is RenderPopup => Boolean(c))
    .sort((a, b) => a.start - b.start);
  const out: RenderPopup[] = [];
  for (const c of parsed) {
    // At most two graphics share the frame, and never two starting together.
    const live = out.filter((p) => p.end > c.start + 0.1);
    if (live.length >= 2 || live.some((p) => c.start - p.start < 0.5)) continue;
    out.push(c);
    if (out.length >= 24) break;
  }
  return out;
}

function recipePrompt(args: {
  styleId: EditStyleId;
  input: EditingInput;
  analysis: VideoAnalysis;
  words: TranscriptWord[];
}): string {
  const { styleId, input, analysis, words } = args;
  const elements = normalizeEditElements(input.elements);
  const theme =
    EDIT_THEMES.find((t) => t.id === input.theme) ??
    EDIT_THEMES.find((t) => t.id === "big-type")!;
  const intensity = Math.max(0, Math.min(100, input.visualIntensity ?? 70));
  const enabled = EDIT_ELEMENTS_LABELS(elements);
  const wordLines = words
    .slice(0, 450)
    .map((w, i) => `${i}|${w.start.toFixed(2)}-${w.end.toFixed(2)}|${w.word}`)
    .join("\n");
  const captionsOnly = styleId === "captions";
  return [
    captionsOnly
      ? "Style: CAPTIONS - clean burn-in captions + one opening hook. No motion graphics, no callouts, no behind-head type, no popups, no zooms, no gimmicks."
      : "Style: MOTION - kinetic callouts, hook title, information graphics, optional behind-head type (the full pack).",
    captionsOnly
      ? "CAPTIONS doctrine: Pick emphasisWordIndexes on the punch noun/verb every ~2–4s. Soft shadow, natural casing, clear of Reels UI. Require a short hookTitle for the first ~2s in \"HOOK · headline\" form (eyebrow + punch), e.g. \"IN THE NEXT MONTH · $100,000\". Return callouts:[], zooms:[], popups:[] always."
      : null,
    captionsOnly
      ? null
      : `Theme template: ${theme.label} - ${theme.hint}`,
    captionsOnly ? null : `Theme director notes (FOLLOW CLOSELY): ${theme.directorNotes}`,
    captionsOnly ? null : `Theme palette (prefer these hex): ${theme.colors.join(", ")}`,
    captionsOnly ? null : `Preferred callout shapes: ${theme.shapes.join(", ")}`,
    captionsOnly ? null : `Preferred popup kinds: ${theme.popupKinds.join(", ")}`,
    captionsOnly
      ? null
      : `Density bias: callouts×${theme.calloutDensity}, popups×${theme.popupDensity}`,
    captionsOnly
      ? null
      : theme.forceHook
        ? 'Require a hookTitle for the first ~2s. Prefer "HOOK · headline" (short eyebrow + punch line).'
        : 'If you set hookTitle, prefer "HOOK · headline" form (short eyebrow + punch).',
    captionsOnly
      ? null
      : theme.preferBehind
        ? "Include at least one behind-head callout when a person is in frame."
        : "Prefer front callouts; behind-head optional.",
    captionsOnly ? null : `Visual intensity: ${intensity}/100`,
    `Enabled elements: ${enabled || (captionsOnly ? "captions, hook" : "none")}`,
    `Business: ${input.businessName}`,
    `Niche: ${input.niche}`,
    input.cta ? `CTA: ${input.cta}` : null,
    input.scriptContext
      ? `Source script: ${input.scriptContext.slice(0, 1200)}`
      : null,
    `Duration: ${analysis.durationSec}s`,
    analysis.hookGuess ? `Hook guess: ${analysis.hookGuess}` : null,
    analysis.visualBrief ? `Visual brief: ${analysis.visualBrief}` : null,
    !captionsOnly && analysis.formatGuess === "script-to-video"
      ? "Source is AI voice + canvas (no person). Skip behind-head; lean on popups, charts, captions."
      : null,
    "",
    words.length
      ? `Words (index|startSec-endSec|word):\n${wordLines}`
      : `Transcript (no word timings): ${analysis.transcript ?? "(none)"}`,
    "",
    captionsOnly
      ? "You MUST use the Anthropic/Claude path. Captions style only: hookTitle + emphasisWordIndexes. Empty callouts, zooms, and popups. Silence/false-start cleanup is handled outside this recipe."
      : "You MUST use the Anthropic/Claude path - this prompt is for Claude. Respect enabled elements only. Scale density with intensity × theme bias. Prefer visual storytelling over talking-only. Match the theme template, not a generic pack.",
    captionsOnly
      ? null
      : "CRITICAL: popups are information graphics, not word stickers. Each one must SUMMARISE what the speaker is explaining over the next few seconds (a list they give, a number they cite, a before/after, a process, a question a viewer would type). Write real titles and item labels in your own words; do not just repeat one spoken word.",
    captionsOnly
      ? null
      : "Kinds: stat, meter, bars, line, compare, tier, panel, split, cover, checklist/chips/steps, prompt, endcard, cta, underline/stack, plus CLONES: rotate (BYQ text-rotate: title=lead-in, items=cycling words, color=#C5EF57), focus (BYQ focus-frame: items=words to tour), flip (BYQ flip-word: text=from, title=to), wall (BYQ kinetic wall: items=marquee rows, text=lime row), marker (21st text-highlight: title=lead, text=punch, color=#FDE047), glass (Aura/BYQ frosted card). Never invent statistics. Tier only with spoken ranks.",
    captionsOnly
      ? null
      : "Timing: land each graphic on the spoken PUNCH / action word - not the lead-in (early by 0.3–1s feels off). Hold 2.2-4s (tier/panel 4-8s). Max one graphic every ~3s. Cards beside/above head (x≈0.27/0.73, y 0.2-0.34). Prompt-cards: prompt then result 0.8-1.2s later. Never overlay a graphic on a stammer/false-start - wait for the clean take. End with cta on a follow ask.",
    "Do NOT add zooms or camera punches. Leave zooms as [].",
    "",
    "Return ONE JSON object with keys hookTitle, emphasisWordIndexes, callouts, zooms, popups as described in the skill.",
  ]
    .filter((l) => l != null)
    .join("\n");
}

function EDIT_ELEMENTS_LABELS(elements: EditingInput["elements"]): string {
  const e = normalizeEditElements(elements);
  return (Object.keys(e) as (keyof typeof e)[])
    .filter((k) => e[k])
    .join(", ");
}

export async function buildRenderRecipe(args: {
  styleId: EditStyleId;
  input: EditingInput;
  analysis: VideoAnalysis;
}): Promise<RenderRecipe> {
  const words = args.analysis.words ?? [];
  const duration = args.analysis.durationSec;
  const autoVisuals = args.input.autoVisuals !== false;
  const recipeOpts = {
    autoVisuals,
    elements: args.input.elements,
    intensity: args.input.visualIntensity,
    theme: args.input.theme,
  };
  if (!getAnthropicApiKey()) {
    console.error(
      "[editing-render] ANTHROPIC_API_KEY / CLAUDEAPIKEY missing - heuristic recipe only",
    );
    return heuristicRecipe(words, duration, args.styleId, recipeOpts);
  }
  try {
    console.info(
      "[editing-render] Claude recipe",
      getClaudeModel(),
      args.input.theme ?? "big-type",
      args.styleId,
    );
    const raw = await claudeJsonCompletion<Record<string, unknown>>({
      skillMarkdown: loadSkillMarkdown("end-editing-render"),
      skipSchema: true,
      maxTokens: 5000,
      userPrompt: recipePrompt({ ...args, words }),
      systemExtra:
        "You are END Software's short-form render director powered by Claude. Follow the selected theme template exactly. Output compact JSON only.",
    });
    let recipe = sanitizeRecipe(raw, words.length, duration);
    recipe = filterRecipeByElements(recipe, args.input);
    if (args.styleId === "captions") {
      // Hard lean: captions never inherits graphics from a chatty model.
      return {
        ...recipe,
        callouts: [],
        zooms: [],
        popups: [],
        hookTitle:
          recipe.hookTitle?.trim() ||
          heuristicRecipe(words, duration, "captions", recipeOpts).hookTitle,
      };
    }
    const empty =
      !recipe.emphasisWordIndexes.length &&
      !recipe.callouts.length &&
      !recipe.zooms.length &&
      !recipe.popups.length;
    if (!autoVisuals) return { ...recipe, callouts: [], popups: [] };
    if (empty) {
      console.warn(
        "[editing-render] Claude returned empty recipe - merging theme heuristic",
      );
      return heuristicRecipe(words, duration, args.styleId, {
        ...recipeOpts,
        autoVisuals: true,
      });
    }
    return recipe;
  } catch (err) {
    console.error("[editing-render] Claude recipe failed - heuristic fallback", err);
    return heuristicRecipe(words, duration, args.styleId, recipeOpts);
  }
}

function filterRecipeByElements(recipe: RenderRecipe, input: EditingInput): RenderRecipe {
  const e = normalizeEditElements(input.elements);
  const intensity = Math.max(0, Math.min(100, input.visualIntensity ?? 70)) / 100;
  const callouts = e.callouts
    ? recipe.callouts
        .map((c) => (e.behind ? c : { ...c, depth: "front" as const }))
        .slice(0, Math.max(0, Math.round(recipe.callouts.length * intensity)))
    : [];
  const chartKinds = new Set<PopupKind>([
    "stat",
    "bars",
    "meter",
    "line",
    "compare",
    "card",
    "checklist",
    "steps",
  ]);
  const popupsRaw =
    e.popups || e.motion || e.charts
      ? recipe.popups.filter((p) =>
          chartKinds.has(p.kind) ? e.charts || e.motion || e.popups : e.popups || e.motion,
        )
      : [];
  return {
    ...recipe,
    callouts,
    popups: popupsRaw.slice(
      0,
      Math.max(0, Math.round(popupsRaw.length * intensity)),
    ),
    zooms: e.zooms === false ? [] : recipe.zooms,
  };
}

/** Split "HOOK · headline" / multiline into eyebrow + headline rows. */
function splitHookCopy(raw: string): {
  title: string;
  kicker: string;
  lines: string[];
  template: "dual" | "bar";
} {
  const text = String(raw ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .trim();
  if (!text) return { title: "", kicker: "", lines: [], template: "bar" };
  if (/\n/.test(text)) {
    const parts = text
      .split(/\n+/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 5);
    const kicker = parts[0] ?? "";
    const lines = parts.slice(1);
    return {
      title: (lines.length ? lines : [kicker]).join(" ").slice(0, 120),
      kicker: lines.length ? kicker.slice(0, 48) : "",
      lines: (lines.length ? lines : [kicker]).slice(0, 4),
      template: lines.length ? "dual" : "bar",
    };
  }
  const m = text.match(/^(.{2,32}?)\s*[·|:]\s+(.+)$/);
  if (m) {
    const kicker = m[1]!.trim().slice(0, 48);
    const lines = [m[2]!.trim().slice(0, 40)];
    return { title: lines[0]!, kicker, lines, template: "dual" };
  }
  return { title: text.slice(0, 120), kicker: "", lines: [text.slice(0, 40)], template: "bar" };
}

export function docFromRecipe(args: {
  recipe: RenderRecipe;
  styleId: EditStyleId;
  analysis: VideoAnalysis;
  input: EditingInput;
}): EditDoc {
  const { recipe, styleId, analysis, input } = args;
  const words = analysis.words ?? [];
  const durationSec = Math.max(0.5, analysis.durationSec);
  const auto = input.autoVisuals !== false;
  const elements = normalizeEditElements(input.elements);
  const filtered = filterRecipeByElements(recipe, input);
  const captionsOnly = styleId === "captions";
  const zooms = captionsOnly
    ? []
    : (filtered.zooms ?? []).map((z) => ({
        start: z.start,
        end: z.end,
        scale: z.scale,
      }));
  const base = rescueOverlaysFromCuts({
    styleId,
    durationSec,
    words: words.map((w) => ({ ...w })),
    emphasis: filtered.emphasisWordIndexes,
    captionHide: [],
    ...(() => {
      const split = splitHookCopy(filtered.hookTitle ?? "");
      return {
        hookTitle: split.title,
        hookKicker: split.kicker,
        hookLines: split.lines,
        hookTemplate: split.template,
      };
    })(),
    hookLook: { ...DEFAULT_HOOK_LOOK },
    hookSec: HOOK_SECONDS,
    callouts: captionsOnly
      ? []
      : filtered.callouts.map((c) => ({
          text: c.text,
          start: c.start,
          end: c.end,
          depth: c.depth === "behind" ? ("behind" as const) : ("front" as const),
          shape: c.shape === "pill" || c.shape === "bare" ? c.shape : ("box" as const),
          color: c.color,
          x: typeof c.x === "number" ? c.x : 0.5,
          y: typeof c.y === "number" ? c.y : 0.4,
          scale: typeof c.scale === "number" ? c.scale : 1,
          rotate: typeof c.rotate === "number" ? Math.max(-40, Math.min(40, c.rotate)) : 0,
        })),
    zooms,
    // Conservative common-sense cuts; render route may refine further with Claude.
    cuts: silenceCuts(
      words,
      durationSec,
      cutOptsForPacing(input.pacing ?? "smooth"),
    ),
    inserts: [],
    popups: (() => {
      if (captionsOnly) return [];
      const popups = (filtered.popups ?? []).map((c) => ({
        text: c.text,
        start: c.start,
        end: c.end,
        kind: c.kind,
        color: c.color,
        x: c.x,
        y: c.y,
        scale: c.scale,
        title: c.title,
        items: c.items,
        values: c.values,
        unit: c.unit,
        svg: c.svg,
      }));
      const cta = (input.cta ?? "").trim();
      if (cta && !popups.some((p) => p.kind === "cta")) {
        const start = Math.max(0, durationSec - 3.4);
        popups.push({
          text: "Follow for more",
          start: round2(start),
          end: round2(Math.max(start + 2.4, durationSec - 0.15)),
          kind: "cta" as const,
          color: EDIT_THEMES.find((t) => t.id === input.theme)?.colors[0],
          x: 0.5,
          y: 0.48,
          scale: 1,
          title: cta.slice(0, 32),
          items: ["Follow"],
          values: undefined,
          unit: undefined,
          svg: undefined,
        });
      }
      return popups;
    })(),
    look: defaultLook(styleId, input.theme),
    layers: {
      ...defaultLayers(styleId),
      captions: true,
      // Captions style stays lean even if the model returns extras.
      callouts: styleId === "motion" && auto && elements.callouts,
      hook: true,
      inserts: styleId === "motion",
      popups:
        styleId === "motion" &&
        auto &&
        (elements.popups || elements.motion || elements.charts),
      zooms: styleId === "motion" && auto && elements.zooms && zooms.length > 0,
    },
    grade: input.gradePreset ?? "neutral",
    adjust: { ...DEFAULT_ADJUST },
    output: { ...DEFAULT_OUTPUT },
    audioCleanup: input.modules.audioCleanup,
    bgMusic: false,
    bgMusicBed: "auto",
    captionLayout:
      analysis.captionLayout ?? inferCaptionLayout(analysis.formatGuess),
  });

  // "auto" is resolved by the style director after this - seed a safe pack first.
  const styleTpl = isStyleTemplateId(input.styleTemplate)
    ? input.styleTemplate
    : getStyleTemplate("dual-pill").id;
  const seeded = applyStyleTemplate(base, styleTpl);
  const captionColor = String(input.captionColor ?? "").trim();
  const highlightColor = String(input.captionHighlightColor ?? "").trim();
  const hasCaptionColor = /^#[0-9A-Fa-f]{6}$/.test(captionColor);
  const hasHighlight =
    input.captionHighlight === true && /^#[0-9A-Fa-f]{6}$/.test(highlightColor);
  if (!hasCaptionColor && !hasHighlight) return seeded;
  const effect = seeded.look.effect;
  const fillForBloom = hasCaptionColor
    ? captionColor
    : hasHighlight
      ? highlightColor
      : seeded.look.textColor;
  const autoBloom =
    effect === "glow"
      ? glowBloomForCaption(fillForBloom)
      : effect === "shadow"
        ? softShadowForCaption(fillForBloom)
        : null;
  return {
    ...seeded,
    look: {
      ...seeded.look,
      ...(hasCaptionColor
        ? {
            textColor: captionColor,
            // Keep whole caption uniform unless spoken-word highlight is on.
            activeColor: hasHighlight ? highlightColor : captionColor,
            emphasisColor: hasHighlight
              ? seeded.look.emphasisColor
              : captionColor,
          }
        : null),
      ...(hasHighlight && !hasCaptionColor
        ? { activeColor: highlightColor }
        : null),
      ...(autoBloom ? { shadowColor: autoBloom } : null),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Overlay frames                                                      */
/* ------------------------------------------------------------------ */

/** Overlay segments in OUTPUT time (cuts removed). */
function buildTimeline(doc: EditDoc): { start: number; end: number; state: FrameState }[] {
  const plan = planOverlay(doc);
  const kept = keptRanges(doc.cuts, doc.durationSec);
  const times = [...new Set(overlayMarks(doc, plan).map(round2))]
    .filter((t) => t >= 0 && t <= doc.durationSec)
    .sort((a, b) => a - b)
    .filter((t, i, arr) => i === 0 || t - arr[i - 1]! >= 0.02);

  const segments: { start: number; end: number; state: FrameState }[] = [];
  for (let i = 0; i < times.length - 1; i++) {
    const a = times[i]!;
    const b = times[i + 1]!;
    const mid = (a + b) / 2;
    if (cutAt(doc.cuts, mid)) continue;
    const oa = mapToOutput(kept, a);
    const ob = mapToOutput(kept, b);
    if (ob - oa < 0.005) continue;
    segments.push({ start: oa, end: ob, state: frameStateAt(doc, plan, mid) });
  }

  const merged: typeof segments = [];
  for (const s of segments) {
    const prev = merged[merged.length - 1];
    if (prev && JSON.stringify(prev.state) === JSON.stringify(s.state)) {
      prev.end = s.end;
    } else {
      merged.push({ ...s });
    }
  }
  return merged;
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]!);
    }),
  );
}

async function writeOverlayStream(
  dir: string,
  doc: EditDoc,
  outDuration: number,
  layer: SvgLayer,
  folder: string,
  size: { width: number; height: number },
): Promise<string> {
  const framesDir = path.join(dir, folder);
  await fs.rm(framesDir, { recursive: true, force: true });
  await fs.mkdir(framesDir, { recursive: true });

  // Draw at the export resolution so text and graphics stay crisp when upscaling.
  const sized = (svg: string) =>
    size.width === W
      ? svg
      : svg.replace(`width="${W}" height="${H}"`, `width="${size.width}" height="${size.height}"`);

  const segments = buildTimeline(doc);
  const rendered = new Map<string, string>();
  const jobs: { file: string; svg: string }[] = [];
  const lines = ["ffconcat version 1.0"];
  let lastFile = "";

  for (const seg of segments) {
    const key = JSON.stringify(seg.state);
    let file = rendered.get(key);
    if (!file) {
      file = `f${String(rendered.size).padStart(5, "0")}.png`;
      jobs.push({ file, svg: sized(svgForState(seg.state, doc.styleId, doc.look, { layer })) });
      rendered.set(key, file);
    }
    const dur = Math.max(0.02, seg.end - seg.start);
    lines.push(`file '${file}'`, `duration ${dur.toFixed(3)}`);
    lastFile = file;
  }
  if (!lastFile) {
    lastFile = "blank.png";
    jobs.push({
      file: lastFile,
      svg: sized(svgForState(EMPTY_FRAME, doc.styleId, doc.look, { layer })),
    });
    lines.push(`file '${lastFile}'`, `duration ${outDuration.toFixed(3)}`);
  }
  // concat demuxer ignores the final entry's duration unless the file repeats.
  lines.push(`file '${lastFile}'`);

  await mapLimit(jobs, 4, async (job) => {
    await sharp(Buffer.from(embedCaptionFontsInSvg(job.svg)))
      .png({ compressionLevel: 2 })
      .toFile(path.join(framesDir, job.file));
  });

  const listPath = path.join(framesDir, "overlay.ffconcat");
  await fs.writeFile(listPath, lines.join("\n"));
  return listPath;
}

/* ------------------------------------------------------------------ */
/* ffmpeg                                                              */
/* ------------------------------------------------------------------ */

async function hasAudioStream(videoPath: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", videoPath],
      { timeout: 15_000 },
    );
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

/** color_transfer / primaries / space from the first video stream (csv). */
async function probeColorMeta(videoPath: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=color_transfer,color_primaries,color_space",
        "-of",
        "csv=p=0",
        videoPath,
      ],
      { timeout: 15_000 },
    );
    return stdout.trim().toLowerCase();
  } catch {
    return "";
  }
}

/** iPhone HLG / PQ / BT.2020 - browsers tone-map these; raw ffmpeg does not. */
function isHdrColorMeta(meta: string): boolean {
  return /arib-std-b67|smpte2084|smpte2094|bt2020/.test(meta);
}

const BT709_OUTPUT_ARGS = [
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
  "-color_range",
  "tv",
] as const;

/**
 * Keep the take’s HDR tags on the export so Safari / QuickTime tone-map it the
 * same way as the live `kind=source` preview. Baking HLG→BT.709 was washing
 * colour vs the player.
 */
function outputColorArgs(meta: string): readonly string[] {
  if (!isHdrColorMeta(meta)) return BT709_OUTPUT_ARGS;
  if (meta.includes("smpte2084")) {
    return [
      "-colorspace",
      "bt2020nc",
      "-color_primaries",
      "bt2020",
      "-color_trc",
      "smpte2084",
      "-color_range",
      "tv",
    ] as const;
  }
  return [
    "-colorspace",
    "bt2020nc",
    "-color_primaries",
    "bt2020",
    "-color_trc",
    "arib-std-b67",
    "-color_range",
    "tv",
  ] as const;
}

/** Zooms re-timed onto the output timeline (split/dropped around cuts). */
function outputZooms(doc: EditDoc, kept: EditRange[]): EditZoom[] {
  if (!doc.layers.zooms) return [];
  const out: EditZoom[] = [];
  for (const z of doc.zooms) {
    for (const r of kept) {
      const a = Math.max(z.start, r.start);
      const b = Math.min(z.end, r.end);
      if (b - a < 0.05) continue;
      out.push({ start: mapToOutput(kept, a), end: mapToOutput(kept, b), scale: z.scale });
    }
  }
  return out;
}

function zoomFilter(zooms: EditZoom[]): string | null {
  if (!zooms.length) return null;
  // Nested sine punches: ease in/out instead of a hard scale plateau.
  let expr = "1";
  for (const z of zooms) {
    const amp = (z.scale - 1).toFixed(4);
    const s = z.start.toFixed(3);
    const e = z.end.toFixed(3);
    const d = Math.max(0.05, z.end - z.start).toFixed(3);
    expr = `if(between(it\\,${s}\\,${e})\\,1+${amp}*sin(PI*(it-${s})/${d})\\,${expr})`;
  }
  return `zoompan=z='${expr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS}`;
}

function gradeFilters(doc: EditDoc): string[] {
  // Neutral / Off = no look and no sneaky style punch - footage stays untouched.
  return ffmpegGradeFilters(doc.grade, doc.adjust);
}

/** Half-open [start, end) so boundary frames/samples are not double-dropped. */
function keepExpr(cuts: EditRange[]): string | null {
  if (!cuts.length) return null;
  const terms = cuts
    .map((c) => `gte(t,${c.start.toFixed(3)})*lt(t,${c.end.toFixed(3)})`)
    .join("+");
  return `not(${terms})`;
}

/**
 * Cut audio by atrim segments, then acrossfade joins so jump cuts don't click.
 * Output is already on the edit timeline.
 */
function audioCutFilters(
  kept: EditRange[],
  opts: {
    cleanup: boolean;
    sfxIn: number | null;
    musicIn: number | null;
    outDuration: number;
  },
): string[] {
  const lines: string[] = [];
  if (!kept.length) return lines;

  // ~1 frame of audio blend - no click, no smeared syllable.
  const XFADE = 0.05; // ~3 frames @30 - match softer video joins, less clicky

  kept.forEach((r, i) => {
    const dur = Math.max(0.05, r.end - r.start);
    // Pad each side so acrossfade has samples to blend (trim slightly wider).
    const pad = kept.length > 1 ? XFADE / 2 : 0;
    const start = Math.max(0, r.start - (i > 0 ? pad : 0));
    const end = r.end + (i < kept.length - 1 ? pad : 0);
    lines.push(
      `[0:a:0]atrim=${start.toFixed(3)}:${end.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.006,afade=t=out:st=${Math.max(0.01, end - start - 0.006).toFixed(3)}:d=0.006[ac${i}]`,
    );
    void dur;
  });

  let voice: string;
  if (kept.length === 1) {
    voice = "[ac0]";
  } else {
    let cur = "[ac0]";
    for (let i = 1; i < kept.length; i++) {
      const leftDur = Math.max(0.05, kept[i - 1]!.end - kept[i - 1]!.start);
      const rightDur = Math.max(0.05, kept[i]!.end - kept[i]!.start);
      const d = Math.min(XFADE, leftDur / 4, rightDur / 4);
      const out = i === kept.length - 1 ? "[acut]" : `[ax${i}]`;
      const left = i === 1 ? cur : `[ax${i - 1}]`;
      lines.push(
        `${left}[ac${i}]acrossfade=d=${d.toFixed(3)}:c1=tri:c2=tri${out}`,
      );
      cur = out;
    }
    voice = "[acut]";
  }

  let chain = "";
  if (opts.cleanup) chain = "highpass=f=80,loudnorm=I=-14:TP=-1.5:LRA=11";

  const mixIns: string[] = [];
  // Always land voice on [vo] when we need to amix extras.
  if (opts.sfxIn != null || opts.musicIn != null) {
    if (chain) lines.push(`${voice}${chain}[vo]`);
    else lines.push(`${voice}anull[vo]`);
    mixIns.push("[vo]");
    if (opts.sfxIn != null) {
      lines.push(`[${opts.sfxIn}:a]volume=0.7[sfx]`);
      mixIns.push("[sfx]");
    }
    if (opts.musicIn != null) {
      // Soft under-voice bed - loop/trim to cut length, gentle duck under speech.
      const bedDur = Math.max(0.5, opts.outDuration).toFixed(3);
      lines.push(
        `[${opts.musicIn}:a]aloop=loop=-1:size=2e+09,atrim=0:${bedDur},asetpts=PTS-STARTPTS,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0.2, opts.outDuration - 0.6).toFixed(3)}:d=0.6,volume=0.18[bed]`,
      );
      mixIns.push("[bed]");
    }
    lines.push(
      `${mixIns.join("")}amix=inputs=${mixIns.length}:duration=first:dropout_transition=0:normalize=0[a]`,
    );
  } else if (chain) {
    lines.push(`${voice}${chain}[a]`);
  } else if (kept.length === 1) {
    lines.push(`[ac0]anull[a]`);
  } else {
    lines[lines.length - 1] = lines[lines.length - 1]!.replace("[acut]", "[a]");
  }
  return lines;
}

async function runFfmpeg(ffArgs: string[], outPath: string, timeout: number): Promise<void> {
  const tmpOut = `${outPath}.part.mp4`;
  try {
    await execFileAsync("ffmpeg", [...ffArgs, tmpOut], {
      timeout,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (err) {
    const stderr =
      err && typeof err === "object" && "stderr" in err
        ? String((err as { stderr?: unknown }).stderr ?? "").slice(-1200)
        : "";
    console.error("[editing-render] ffmpeg failed", stderr);
    await fs.rm(tmpOut, { force: true });
    throw new Error("Video render failed in ffmpeg.");
  }
  await fs.rename(tmpOut, outPath);
}

/**
 * Light 720×1280 proxy for the live editor.
 * Keeps the upload’s colour tags (incl. iPhone HLG) so the browser shows the
 * same look as the original clip - no SDR bake on preview.
 */
export async function ensurePreviewProxy(sourcePath: string, outPath: string): Promise<void> {
  const sourceMeta = await probeColorMeta(sourcePath);
  const sourceHdr = isHdrColorMeta(sourceMeta);
  const existing = await fs.stat(outPath).catch(() => null);
  if (existing) {
    const prevMeta = await probeColorMeta(outPath);
    // Rebuild only if we previously stripped HDR off an HDR take.
    if (!(sourceHdr && !isHdrColorMeta(prevMeta))) return;
  }
  const audio = await hasAudioStream(sourcePath);
  // Scale only - never colorspace-convert; that was washing the original look.
  const vf = [
    "scale=720:1280:force_original_aspect_ratio=increase",
    "crop=720:1280",
    "setsar=1",
    "format=yuv420p",
  ].join(",");
  const colorArgs = sourceHdr
    ? sourceMeta.includes("smpte2084")
      ? ([
          "-colorspace",
          "bt2020nc",
          "-color_primaries",
          "bt2020",
          "-color_trc",
          "smpte2084",
          "-color_range",
          "tv",
        ] as const)
      : ([
          "-colorspace",
          "bt2020nc",
          "-color_primaries",
          "bt2020",
          "-color_trc",
          "arib-std-b67",
          "-color_range",
          "tv",
        ] as const)
    : ([] as const);
  const args = [
    "-y",
    "-i",
    sourcePath,
    "-vf",
    vf,
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "26",
    "-g",
    "15",
    "-pix_fmt",
    "yuv420p",
    ...colorArgs,
  ];
  if (audio) args.push("-c:a", "aac", "-b:a", "128k");
  else args.push("-an");
  args.push("-movflags", "+faststart");
  await runFfmpeg(args, outPath, 180_000);
}

function insertInputs(doc: EditDoc): EditInsert[] {
  if (!doc.layers.inserts) return [];
  return doc.inserts.filter((ins) => ins.end > ins.start);
}

export async function renderEditDoc(args: {
  workDir: string;
  sourcePath: string;
  outPath: string;
  doc: EditDoc;
  jobId?: string;
}): Promise<void> {
  const { workDir, sourcePath, outPath, doc, jobId } = args;
  const kept = keptRanges(doc.cuts, doc.durationSec);
  const outDuration = Math.max(0.3, outputDuration(doc.cuts, doc.durationSec));
  if (!kept.length) throw new Error("Everything is cut. Keep at least part of the take.");

  const out = outputSize(doc.output);
  const upscale = out.width !== W;
  const behind = hasBehindCallouts(doc);
  const frontList = await writeOverlayStream(
    workDir,
    doc,
    outDuration,
    behind ? "front" : "all",
    behind ? "overlay-front" : "overlay",
    out,
  );
  const behindList = behind
    ? await writeOverlayStream(workDir, doc, outDuration, "behind", "overlay-behind", out)
    : null;
  const matteList = behind
    ? await writePersonMatteStream({ workDir, sourcePath, doc, outDuration, jobId })
    : null;

  const inserts = insertInputs(doc);
  const keep = keepExpr(doc.cuts);

  const ffArgs: string[] = ["-y", "-i", sourcePath];
  // Overlay inputs
  const overlayInputIndex: { front: number; behind?: number; matte?: number } = { front: 1 };
  ffArgs.push("-f", "concat", "-safe", "0", "-i", frontList);
  let nextIn = 2;
  if (behindList) {
    overlayInputIndex.behind = nextIn;
    ffArgs.push("-f", "concat", "-safe", "0", "-i", behindList);
    nextIn += 1;
  }
  if (matteList) {
    overlayInputIndex.matte = nextIn;
    ffArgs.push("-f", "concat", "-safe", "0", "-i", matteList);
    nextIn += 1;
  }

  const insertIndexes: number[] = [];
  for (const ins of inserts) {
    const file = path.join(workDir, ins.file);
    if (!(await fs.stat(file).catch(() => null))) continue;
    insertIndexes.push(nextIn);
    ffArgs.push("-i", file);
    nextIn += 1;
  }

  const graph: string[] = [];
  // Scale only - do not colorspace-convert HDR. Export keeps HLG/PQ tags so it
  // matches the live source preview (Safari tone-map), instead of a washed SDR bake.
  const pre = ffmpegPreFilters(doc.adjust);
  const sourceMeta = await probeColorMeta(sourcePath);
  graph.push(
    `[0:v]${[...pre, `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos`, `crop=${W}:${H}`, "setsar=1", `fps=${FPS}`].join(",")}[src]`,
  );

  // Inserts on source timeline (before cuts)
  let vlabel = "src";
  inserts.forEach((ins, i) => {
    const inIdx = insertIndexes[i];
    if (inIdx == null) return;
    const tagged = `ins${i}`;
    const next = `v${i}`;
    const motion = sanitizeMotion(ins.motion, DEFAULT_INSERT_MOTION);
    const anim = insertFfmpegAnimFilters(ins.start, ins.end, motion);
    const animChain = anim.length ? `,${anim.join(",")}` : "";
    if (ins.mode === "pip") {
      graph.push(
        `[${inIdx}:v]scale=420:-1:force_original_aspect_ratio=decrease,setsar=1,fps=${FPS},format=yuva420p,setpts=PTS-STARTPTS+${ins.start.toFixed(3)}/TB${animChain}[${tagged}]`,
        `[${vlabel}][${tagged}]overlay=W-w-48:H-h-220:enable='between(t,${ins.start.toFixed(3)},${ins.end.toFixed(3)})':format=auto[${next}]`,
      );
    } else {
      graph.push(
        `[${inIdx}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS},format=yuva420p,setpts=PTS-STARTPTS+${ins.start.toFixed(3)}/TB${animChain}[${tagged}]`,
        `[${vlabel}][${tagged}]overlay=0:0:enable='between(t,${ins.start.toFixed(3)},${ins.end.toFixed(3)})':format=auto[${next}]`,
      );
    }
    vlabel = next;
  });

  // Cuts → soft video xfade between kept ranges → zoom → grade
  const zoom = zoomFilter(outputZooms(doc, kept));
  const grade = gradeFilters(doc);
  const afterCut: string[] = [];
  if (zoom) afterCut.push(zoom);
  afterCut.push(...grade);
  if (upscale) {
    afterCut.push(`scale=${out.width}:${out.height}:flags=lanczos+accurate_rnd`, "cas=strength=0.35");
  }

  if (kept.length > 1) {
    const XFADE_V = 5 / FPS; // ~5-frame dissolve - softer, less noticeable joins
    // Phone HEVC often keeps TB 1/600 after trim; xfade requires matching
    // timebases on both inputs - force 1/FPS on every kept segment.
    kept.forEach((r, i) => {
      graph.push(
        `[${vlabel}]trim=${r.start.toFixed(3)}:${r.end.toFixed(3)},setpts=PTS-STARTPTS,fps=${FPS},settb=1/${FPS}[kv${i}]`,
      );
    });
    let cur = "[kv0]";
    let timeline = kept[0]!.end - kept[0]!.start;
    for (let i = 1; i < kept.length; i++) {
      const d = Math.min(
        XFADE_V,
        (kept[i - 1]!.end - kept[i - 1]!.start) / 4,
        (kept[i]!.end - kept[i]!.start) / 4,
      );
      const offset = Math.max(0, timeline - d);
      const outLbl = i === kept.length - 1 ? "vcut" : `vx${i}`;
      graph.push(
        `${cur}[kv${i}]xfade=transition=fade:duration=${d.toFixed(3)}:offset=${offset.toFixed(3)}[${outLbl}]`,
      );
      cur = `[${outLbl}]`;
      timeline = timeline + (kept[i]!.end - kept[i]!.start) - d;
    }
    if (afterCut.length) {
      graph.push(`[vcut]${afterCut.join(",")}[base]`);
    } else {
      graph.push(`[vcut]null[base]`);
    }
  } else {
    const post: string[] = [];
    if (keep) post.push(`select='${keep}'`, `setpts=N/(${FPS}*TB)`);
    post.push(...afterCut);
    if (post.length) {
      graph.push(`[${vlabel}]${post.join(",")}[base]`);
    } else {
      graph.push(`[${vlabel}]null[base]`);
    }
  }

  // Text / matte stack (already on output time).
  // AE / MotionUI order: base → ~28% dim → behind type → person (alpha from
  // rembg, RGB from the live graded frame so skin never shifts).
  let stack = "base";
  if (behindList && overlayInputIndex.behind != null) {
    const behindEnable = doc.callouts
      .filter((c) => c.depth === "behind")
      .map((c) => {
        const s = mapToOutput(kept, c.start);
        const e = mapToOutput(kept, c.end);
        return `between(t\\,${s.toFixed(3)}\\,${e.toFixed(3)})`;
      })
      .join("+");
    const dimFilter = behindEnable
      ? `drawbox=x=0:y=0:w=iw:h=ih:color=black@0.28:t=fill:enable='${behindEnable}'`
      : null;
    if (matteList && overlayInputIndex.matte != null) {
      graph.push(
        `[${stack}]split[bg][fg]`,
        dimFilter ? `[bg]${dimFilter}[bgd]` : `[bg]null[bgd]`,
        `[${overlayInputIndex.behind}:v]fps=${FPS},format=rgba[beh]`,
        `[bgd][beh]overlay=0:0:format=auto:eof_action=pass[b1]`,
        `[${overlayInputIndex.matte}:v]fps=${FPS},format=rgba${upscale ? `,scale=${out.width}:${out.height}:flags=neighbor` : ""},alphaextract[ma]`,
        `[fg][ma]alphamerge,format=rgba[person]`,
        `[b1][person]overlay=0:0:format=auto:eof_action=pass[b2]`,
      );
      stack = "b2";
    } else {
      graph.push(
        dimFilter ? `[${stack}]${dimFilter}[bgd]` : `[${stack}]null[bgd]`,
        `[${overlayInputIndex.behind}:v]fps=${FPS},format=rgba[beh]`,
        `[bgd][beh]overlay=0:0:format=auto:eof_action=pass[b1]`,
      );
      stack = "b1";
    }
  }
  graph.push(
    `[${overlayInputIndex.front}:v]fps=${FPS},format=rgba[fr]`,
    `[${stack}][fr]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[v]`,
  );

  const audio = await hasAudioStream(sourcePath);
  let sfxIn: number | null = null;
  let musicIn: number | null = null;
  if (audio && doc.layers.popups && doc.popups.length) {
    try {
      const cues = sfxCuesFromPopups(doc.popups, doc.durationSec).map((c) => ({
        ...c,
        t: mapToOutput(kept, c.t),
      }));
      const sfxPath = await buildSfxTrack(workDir, cues, outDuration);
      if (sfxPath) {
        sfxIn = nextIn;
        ffArgs.push("-i", sfxPath);
        nextIn += 1;
      }
    } catch (err) {
      console.warn("[editing-render] sfx skipped", err instanceof Error ? err.message : err);
    }
  }
  if (audio && doc.bgMusic) {
    try {
      const bedId = resolveBgMusicBed(doc);
      const bedPath = resolveViralBedFile(bedId);
      if (bedPath) {
        musicIn = nextIn;
        ffArgs.push("-i", bedPath);
        nextIn += 1;
      }
    } catch (err) {
      console.warn("[editing-render] bg music skipped", err instanceof Error ? err.message : err);
    }
  }
  if (audio) {
    // Always rebuild audio from kept ranges so cuts stay in sync with video
    // (aselect can leave packet edges / clock drift vs select+setpts).
    graph.push(
      ...audioCutFilters(kept, {
        cleanup: Boolean(doc.audioCleanup),
        sfxIn,
        musicIn,
        outDuration,
      }),
    );
  }

  ffArgs.push("-filter_complex", graph.join(";"), "-map", "[v]");
  if (audio) ffArgs.push("-map", "[a]", "-c:a", "aac", "-b:a", "160k");
  ffArgs.push(
    "-c:v",
    "libx264",
    "-preset",
    upscale ? "faster" : "veryfast",
    "-crf",
    upscale ? "18" : "20",
    "-pix_fmt",
    "yuv420p",
    ...outputColorArgs(sourceMeta),
    "-movflags",
    "+faststart",
    "-t",
    outDuration.toFixed(2),
  );

  const budget = (behind ? 480_000 : 280_000) * (out.height === 3840 ? 3 : upscale ? 1.8 : 1);
  await runFfmpeg(ffArgs, outPath, budget);
}
