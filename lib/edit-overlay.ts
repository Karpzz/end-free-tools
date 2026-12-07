/**
 * Shared overlay model for the Editing tool. Runs in the browser (live
 * preview over the source video) and on the server (PNG frames for ffmpeg),
 * so the editor preview and the exported MP4 draw identical text layers.
 * All times here are SOURCE times; cuts are applied by mapping at render.
 */

import type { EditStyleId, EditThemeId } from "@/lib/editing";
import {
  ENTER_SEC,
  EXIT_SEC,
  FILL_DELAY_SEC,
  FILL_SEC,
  GRAPHIC_DEFS,
  POPUP_KINDS,
  SLOW_KINDS,
  drawMotionGraphic,
  sanitizeArtSvg,
  type FramePopup,
  type PopupKind,
} from "@/lib/edit-graphics";
import {
  DEFAULT_ADJUST,
  DEFAULT_OUTPUT,
  cssGrade,
  isGradeLookId,
  sanitizeAdjust,
  sanitizeOutput,
  type GradeAdjust,
  type GradeLookId,
  type OutputSettings,
} from "@/lib/edit-grade";
import {
  composeHookDisplayLines,
  DEFAULT_HOOK_LOOK,
  drawHookSvg,
  isHookTemplateId,
  parseHookLines,
  sanitizeHookLook,
  type HookLook,
  type HookTemplateId,
} from "@/lib/edit-hooks";
import {
  CALLOUT_MOTION_OFF,
  CALLOUT_MOTION_ON,
  DEFAULT_CALLOUT_MOTION,
  DEFAULT_GFX_MOTION,
  DEFAULT_INSERT_MOTION,
  calloutMotionEnabled,
  isMotionAnimId,
  motionPose,
  sanitizeMotion,
  type MotionAnimId,
  type MotionTiming,
} from "@/lib/edit-motion";

export { POPUP_KINDS, POPUP_KIND_META, sanitizeArtSvg } from "@/lib/edit-graphics";
export type { FramePopup, PopupKind } from "@/lib/edit-graphics";
export type { HookTemplateId, HookLook, HookEffectId } from "@/lib/edit-hooks";
export {
  HOOK_TEMPLATES,
  HOOK_LOOK_PRESETS,
  HOOK_EFFECTS,
  captionStyleHookLook,
  DEFAULT_HOOK_LOOK,
  HOOK_SIZES,
  parseHookLines,
  composeHookDisplayLines,
} from "@/lib/edit-hooks";
export {
  MOTION_ANIMS,
  DEFAULT_CALLOUT_MOTION,
  CALLOUT_MOTION_ON,
  CALLOUT_MOTION_OFF,
  DEFAULT_GFX_MOTION,
  DEFAULT_HOOK_MOTION,
  DEFAULT_INSERT_MOTION,
  calloutMotionEnabled,
  sanitizeMotion,
} from "@/lib/edit-motion";
export type { MotionAnimId, MotionTiming } from "@/lib/edit-motion";

export const OUT_W = 1080;
export const OUT_H = 1920;

export type EditWord = { word: string; start: number; end: number };
export type EditZoom = { start: number; end: number; scale: number };
export type EditRange = { start: number; end: number };

/** Minimum on-screen dwell for a caption word (Whisper often returns 0-length stamps). */
const MIN_WORD_DUR = 0.08;

/**
 * Fix collapsed / overlapping Whisper timings so karaoke can track audio.
 * Zero-length list words ("working, practicing, fulfilling") get even shares
 * of the gap until the next solid word.
 */
export function repairWordTimings<T extends { word: string; start: number; end: number }>(
  words: T[],
  durationSec?: number,
): T[] {
  if (!words.length) return words;
  const dur =
    typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : Math.max(...words.map((w) => Math.max(w.start, w.end)), 0) + 0.5;
  const out = words.map((w) => ({
    ...w,
    start: Math.max(0, Number.isFinite(w.start) ? w.start : 0),
    end: Math.max(0, Number.isFinite(w.end) ? w.end : 0),
  }));

  for (let i = 1; i < out.length; i++) {
    if (out[i]!.start < out[i - 1]!.start) out[i]!.start = out[i - 1]!.start;
  }

  let i = 0;
  while (i < out.length) {
    const span = out[i]!.end - out[i]!.start;
    if (span >= MIN_WORD_DUR) {
      const next = out[i + 1];
      if (next && out[i]!.end > next.start) {
        out[i]!.end = Math.max(out[i]!.start + MIN_WORD_DUR * 0.5, next.start);
      }
      if (out[i]!.end - out[i]!.start >= MIN_WORD_DUR * 0.5) {
        i += 1;
        continue;
      }
    }

    let j = i;
    while (j < out.length && out[j]!.end - out[j]!.start < MIN_WORD_DUR) j += 1;

    // Prefer previous word's end so list items ("working, practicing, fulfilling")
    // share the spoken gap instead of flashing at a zero-width Whisper stamp.
    let left = i > 0 ? out[i - 1]!.end : out[i]!.start;
    if (out[i]!.start > left + 1.25) left = out[i]!.start;
    let right = j < out.length ? out[j]!.start : Math.min(dur, left + MIN_WORD_DUR * (j - i));
    if (right <= left + 0.001) right = Math.min(dur, left + MIN_WORD_DUR * (j - i));

    const n = Math.max(1, j - i);
    const slot = (right - left) / n;
    for (let k = 0; k < n; k++) {
      const w = out[i + k]!;
      w.start = round2(left + slot * k);
      w.end = round2(left + slot * (k + 1));
    }
    i = j;
  }

  for (let k = 0; k < out.length; k++) {
    const w = out[k]!;
    if (w.end <= w.start) w.end = round2(Math.min(dur, w.start + MIN_WORD_DUR));
    if (k + 1 < out.length && w.end > out[k + 1]!.start) {
      w.end = round2(Math.max(w.start + 0.04, out[k + 1]!.start));
    }
  }
  return out;
}

export type CalloutDepth = "front" | "behind";
export type CalloutShape = "box" | "pill" | "bare";

export type EditCallout = {
  text: string;
  start: number;
  end: number;
  color?: string;
  depth?: CalloutDepth;
  shape?: CalloutShape;
  /** 0–1 horizontal centre (default 0.5). */
  x?: number;
  /** 0–1 vertical centre (default ~0.4 ≈ y=760/1920). */
  y?: number;
  /** Size multiplier (default 1). */
  scale?: number;
  /** Degrees; callout rotates around its centre (−40…40). */
  rotate?: number;
  /**
   * Enter/exit. Omitted = default pop/fade. Explicit `none`/`none` = static.
   */
  motion?: MotionTiming;
};

export type InsertMode = "cutaway" | "pip";

export type EditInsert = {
  id: string;
  /** Filename under the job folder, e.g. insert-ab12.mp4 */
  file: string;
  label: string;
  start: number;
  end: number;
  mode: InsertMode;
  /** Enter / exit animation for preview + export. */
  motion?: MotionTiming;
  /**
   * Still-photo B-roll (Ken Burns). Preview/export zoom once across the
   * full slot — never loop the push-in.
   */
  kind?: "still" | "video";
};

export function isStillInsert(ins: Pick<EditInsert, "kind" | "file">): boolean {
  if (ins.kind === "video") return false;
  if (ins.kind === "still") return true;
  return /(?:^|[-.])still[-.]/i.test(ins.file);
}

/** Auto / manual motion-graphic layers drawn as SVG (not B-roll files). */
export type EditPopup = {
  /** Main value or label (stat number, big word, typed sentence, caption). */
  text: string;
  start: number;
  end: number;
  kind: PopupKind;
  color?: string;
  /** 0–1 horizontal position (0 left, 1 right). */
  x?: number;
  /** 0–1 vertical position (0 top, 1 bottom). */
  y?: number;
  /** 0.6–1.5 size multiplier. */
  scale?: number;
  /** Card heading. */
  title?: string;
  /** Row labels for bars / checklist / chips / steps / compare. */
  items?: string[];
  /** Real numbers for bars / line / compare / meter. Never invented at draw time. */
  values?: number[];
  /** Suffix for values, e.g. "%", "k", "x". */
  unit?: string;
  /** Sanitized SVG fragment in a 400x400 box for the `art` kind. */
  svg?: string;
  /** Override default pop enter/exit. */
  enterAnim?: MotionAnimId;
  exitAnim?: MotionAnimId;
  enterSec?: number;
  exitSec?: number;
};

export type CaptionFontId = string;

export type CaptionSizeId = "sm" | "md" | "lg" | "xl";

/** How captions sit on footage — stroke is optional, not required. */
export type CaptionEffectId = "stroke" | "shadow" | "glow" | "none" | "box";

export type CaptionTemplateId =
  | "engage"
  | "bold-stroke"
  | "soft-shadow"
  | "minimal"
  | "handwriting"
  | "hand-mix"
  | "karaoke"
  | "neon-glow"
  | "boxed"
  | "editorial"
  | "marker";

export type CaptionCasing = "default" | "upper" | "lower";

export type CaptionLook = {
  font: CaptionFontId;
  size: CaptionSizeId;
  textColor: string;
  activeColor: string;
  emphasisColor: string;
  strokeColor: string;
  /** Outline / shadow / glow / bare / pill-behind. */
  effect: CaptionEffectId;
  /** Used for shadow + glow (defaults to black / accent). */
  shadowColor: string;
  /**
   * Optional second font for the active / emphasised word —
   * e.g. bold sans + handwriting punch.
   */
  mixFont: CaptionFontId | "";
  /** as-spoken / ALL CAPS / all lowercase */
  casing: CaptionCasing;
  /** @deprecated Synced from casing === "upper" for older clients. */
  uppercase: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  /** 0–1 horizontal centre of the caption line (0 left, 1 right). */
  x: number;
  /** 0–1 vertical position of the caption line (0 top, 1 bottom). */
  y: number;
  /** Extra size multiplier on top of the size preset. */
  scale: number;
  /** Degrees; captions rotate around their centre. */
  rotate: number;
};

export type EditLayers = {
  captions: boolean;
  zooms: boolean;
  callouts: boolean;
  hook: boolean;
  inserts: boolean;
  popups: boolean;
};

export type EditDoc = {
  styleId: EditStyleId;
  durationSec: number;
  words: EditWord[];
  emphasis: number[];
  /** Word indexes hidden from on-screen captions (audio + duration stay). */
  captionHide: number[];
  hookTitle: string;
  /** Small eyebrow / kicker above the headline (optional). */
  hookKicker: string;
  /** Explicit multi-row headline lines. Falls back to splitting hookTitle. */
  hookLines: string[];
  /** Opening hook visual template (preview = export). */
  hookTemplate: HookTemplateId;
  /** Font / colour / motion for the opening hook. */
  hookLook: HookLook;
  /** Opening hook dwell in source seconds (from first kept frame). */
  hookSec: number;
  callouts: EditCallout[];
  zooms: EditZoom[];
  cuts: EditRange[];
  inserts: EditInsert[];
  popups: EditPopup[];
  look: CaptionLook;
  layers: EditLayers;
  grade: GradeLookId;
  /** Fine-tune sliders stacked on top of the look. */
  adjust: GradeAdjust;
  /** Export resolution. */
  output: OutputSettings;
  audioCleanup: boolean;
};

export const HOOK_SECONDS = 2.2;
export const HOOK_SEC_MIN = 0.6;
export const HOOK_SEC_MAX = 8;

/** How long the opening hook stays on (source seconds from first kept frame). */
export function clampHookSec(v: unknown, fallback = HOOK_SECONDS): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(HOOK_SEC_MIN, Math.min(HOOK_SEC_MAX, n)) * 100) / 100;
}

export const CAPTION_FONTS: {
  id: CaptionFontId;
  label: string;
  family: string;
  weight: number;
  charW: number;
  kind: "display" | "sans" | "serif" | "script" | "mono";
}[] = [
  { id: "operator", label: "Operator Black", family: "Arial Black, Arial, Helvetica, sans-serif", weight: 900, charW: 0.74, kind: "display" },
  { id: "impact", label: "Impact", family: "Impact, Haettenschweiler, Arial Black, sans-serif", weight: 700, charW: 0.62, kind: "display" },
  { id: "anton", label: "Condensed Punch", family: '"DIN Condensed", "Arial Narrow", Impact, sans-serif', weight: 700, charW: 0.52, kind: "display" },
  { id: "rounded", label: "Rounded Bold", family: '"Arial Rounded MT Bold", Arial, Helvetica, sans-serif', weight: 700, charW: 0.72, kind: "display" },
  { id: "clean", label: "Helvetica", family: "Helvetica, Arial, sans-serif", weight: 700, charW: 0.58, kind: "sans" },
  { id: "arial", label: "Arial", family: "Arial, Helvetica, sans-serif", weight: 700, charW: 0.56, kind: "sans" },
  { id: "avenir", label: "Avenir", family: '"Avenir Next", Avenir, Helvetica, sans-serif', weight: 700, charW: 0.58, kind: "sans" },
  { id: "futura", label: "Futura", family: "Futura, Helvetica, sans-serif", weight: 700, charW: 0.62, kind: "sans" },
  { id: "geist", label: "Geist", family: "Geist, Helvetica, Arial, sans-serif", weight: 700, charW: 0.56, kind: "sans" },
  { id: "sf", label: "SF Compact", family: '"SF Compact", "Helvetica Neue", Helvetica, sans-serif', weight: 700, charW: 0.56, kind: "sans" },
  { id: "din", label: "DIN Alternate", family: '"DIN Alternate", Helvetica, sans-serif', weight: 700, charW: 0.58, kind: "sans" },
  { id: "verdana", label: "Verdana", family: "Verdana, Geneva, sans-serif", weight: 700, charW: 0.62, kind: "sans" },
  { id: "trebuchet", label: "Trebuchet", family: '"Trebuchet MS", Helvetica, sans-serif', weight: 700, charW: 0.56, kind: "sans" },
  { id: "serif", label: "Georgia", family: "Georgia, Times New Roman, serif", weight: 700, charW: 0.62, kind: "serif" },
  { id: "didot", label: "Didot", family: "Didot, Georgia, serif", weight: 700, charW: 0.58, kind: "serif" },
  { id: "baskerville", label: "Baskerville", family: "Baskerville, Georgia, serif", weight: 700, charW: 0.58, kind: "serif" },
  { id: "hand", label: "Handwriting", family: '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive', weight: 700, charW: 0.68, kind: "script" },
  { id: "marker", label: "Marker", family: '"Marker Felt", "Comic Sans MS", cursive', weight: 700, charW: 0.7, kind: "script" },
  { id: "script", label: "Brush Script", family: '"Brush Script MT", "Segoe Script", cursive', weight: 400, charW: 0.55, kind: "script" },
  { id: "noteworthy", label: "Noteworthy", family: 'Noteworthy, "Comic Sans MS", cursive', weight: 700, charW: 0.65, kind: "script" },
  { id: "chancery", label: "Chancery", family: '"Apple Chancery", "Segoe Script", cursive', weight: 400, charW: 0.6, kind: "script" },
  { id: "chalkboard", label: "Chalkboard", family: '"Chalkboard SE", Chalkboard, sans-serif', weight: 700, charW: 0.62, kind: "script" },
  { id: "comic", label: "Comic", family: '"Comic Sans MS", "Chalkboard SE", sans-serif', weight: 700, charW: 0.62, kind: "script" },
  { id: "copperplate", label: "Copperplate", family: "Copperplate, Papyrus, fantasy", weight: 700, charW: 0.7, kind: "display" },
  { id: "typewriter", label: "Typewriter", family: '"American Typewriter", Courier, monospace', weight: 700, charW: 0.66, kind: "mono" },
  { id: "mono", label: "Courier", family: '"Courier New", Courier, monospace', weight: 700, charW: 0.7, kind: "mono" },
  { id: "menlo", label: "Menlo", family: "Menlo, Monaco, monospace", weight: 700, charW: 0.66, kind: "mono" },
];

export const CAPTION_SIZES: { id: CaptionSizeId; label: string; captions: number; motion: number }[] = [
  { id: "sm", label: "S", captions: 72, motion: 48 },
  { id: "md", label: "M", captions: 96, motion: 60 },
  { id: "lg", label: "L", captions: 118, motion: 72 },
  { id: "xl", label: "XL", captions: 140, motion: 84 },
];

export const CAPTION_EFFECTS: {
  id: CaptionEffectId;
  label: string;
  hint: string;
}[] = [
  { id: "stroke", label: "Stroke", hint: "Hard outline" },
  { id: "shadow", label: "Shadow", hint: "Soft drop" },
  { id: "glow", label: "Glow", hint: "Colour bloom" },
  { id: "none", label: "None", hint: "Bare type" },
  { id: "box", label: "Box", hint: "Pill behind" },
];

export const CAPTION_TEMPLATES: {
  id: CaptionTemplateId;
  label: string;
  hint: string;
  look: Partial<CaptionLook>;
}[] = [
  {
    id: "engage",
    label: "Engage",
    hint: "Sans lead + italic punch (Shaan-style)",
    look: {
      font: "sf",
      mixFont: "didot",
      effect: "shadow",
      shadowColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      uppercase: false,
      bold: true,
      italic: false,
      size: "lg",
      y: 0.52,
    },
  },
  {
    id: "bold-stroke",
    label: "Bold Stroke",
    hint: "Classic karaoke outline",
    look: {
      font: "operator",
      mixFont: "",
      effect: "stroke",
      strokeColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFE600",
      emphasisColor: "#FFE600",
      uppercase: true,
      bold: true,
      size: "lg",
    },
  },
  {
    id: "soft-shadow",
    label: "Soft Shadow",
    hint: "No outline, readable drop",
    look: {
      font: "avenir",
      mixFont: "",
      effect: "shadow",
      shadowColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFE600",
      uppercase: false,
      bold: true,
      size: "md",
    },
  },
  {
    id: "minimal",
    label: "Minimal",
    hint: "Clean type, no outline",
    look: {
      font: "sf",
      mixFont: "",
      effect: "none",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      uppercase: false,
      bold: false,
      size: "md",
    },
  },
  {
    id: "handwriting",
    label: "Handwriting",
    hint: "Marker note style",
    look: {
      font: "hand",
      mixFont: "",
      effect: "shadow",
      shadowColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFE600",
      emphasisColor: "#39E1FF",
      uppercase: false,
      bold: true,
      size: "lg",
    },
  },
  {
    id: "hand-mix",
    label: "Hand Mix",
    hint: "Sans body, script punch",
    look: {
      font: "clean",
      mixFont: "marker",
      effect: "stroke",
      strokeColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFE600",
      emphasisColor: "#FF4D6D",
      uppercase: false,
      bold: true,
      size: "lg",
    },
  },
  {
    id: "karaoke",
    label: "Karaoke",
    hint: "Yellow word pops",
    look: {
      font: "impact",
      mixFont: "",
      effect: "stroke",
      strokeColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFE600",
      emphasisColor: "#FFE600",
      uppercase: true,
      bold: true,
      size: "xl",
    },
  },
  {
    id: "neon-glow",
    label: "Neon Glow",
    hint: "Colour bloom, no stroke",
    look: {
      font: "operator",
      mixFont: "",
      effect: "glow",
      shadowColor: "#39E1FF",
      textColor: "#FFFFFF",
      activeColor: "#39E1FF",
      emphasisColor: "#FF4D6D",
      uppercase: true,
      bold: true,
      size: "lg",
    },
  },
  {
    id: "boxed",
    label: "Boxed",
    hint: "Dark pill behind words",
    look: {
      font: "avenir",
      mixFont: "",
      effect: "box",
      textColor: "#FFFFFF",
      activeColor: "#A3FF12",
      emphasisColor: "#39E1FF",
      uppercase: false,
      bold: true,
      size: "md",
    },
  },
  {
    id: "editorial",
    label: "Editorial",
    hint: "Serif, soft shadow",
    look: {
      font: "didot",
      mixFont: "",
      effect: "shadow",
      shadowColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#39E1FF",
      uppercase: false,
      bold: false,
      italic: true,
      size: "md",
    },
  },
  {
    id: "marker",
    label: "Marker Pop",
    hint: "Felt tip + hard stroke",
    look: {
      font: "marker",
      mixFont: "",
      effect: "stroke",
      strokeColor: "#000000",
      textColor: "#FFFFFF",
      activeColor: "#FF4D6D",
      emphasisColor: "#A3FF12",
      uppercase: false,
      bold: true,
      size: "lg",
    },
  },
];

export const CAPTION_COLOR_PRESETS = [
  "#FFFFFF",
  "#F4F4F5",
  "#FFE600",
  "#FF1E1E",
  "#E10600",
  "#FF4D6D",
  "#FF8A3D",
  "#A3FF12",
  "#39E1FF",
  "#7C5CFF",
  "#0B0B0B",
  "#111111",
];

export function isCaptionEffectId(v: unknown): v is CaptionEffectId {
  return CAPTION_EFFECTS.some((e) => e.id === v);
}

export function applyCaptionTemplate(
  look: CaptionLook,
  templateId: CaptionTemplateId,
): CaptionLook {
  const t = CAPTION_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return look;
  const casing: CaptionCasing = isCaptionCasing(t.look.casing)
    ? t.look.casing
    : t.look.uppercase === true
      ? "upper"
      : t.look.uppercase === false
        ? "default"
        : (look.casing ?? "default");
  return {
    ...look,
    ...t.look,
    italic: t.look.italic ?? false,
    underline: t.look.underline ?? false,
    strikethrough: t.look.strikethrough ?? false,
    mixFont: t.look.mixFont ?? "",
    effect: t.look.effect ?? look.effect,
    shadowColor: t.look.shadowColor ?? look.shadowColor,
    strokeColor: t.look.strokeColor ?? look.strokeColor,
    casing,
    uppercase: casing === "upper",
  };
}

/** Best-matching template id for the current look (for UI highlight). */
export function isCaptionCasing(v: unknown): v is CaptionCasing {
  return v === "default" || v === "upper" || v === "lower";
}

export function applyCaptionCasing(text: string, casing: CaptionCasing | boolean | undefined): string {
  const mode: CaptionCasing =
    casing === true || casing === "upper"
      ? "upper"
      : casing === "lower"
        ? "lower"
        : "default";
  if (mode === "upper") return text.toLocaleUpperCase("en-US");
  if (mode === "lower") return text.toLocaleLowerCase("en-US");
  return text;
}

export function matchingCaptionTemplate(look: CaptionLook): CaptionTemplateId | null {
  for (const t of CAPTION_TEMPLATES) {
    const L = t.look;
    if (
      (L.font == null || L.font === look.font) &&
      (L.effect == null || L.effect === look.effect) &&
      (L.mixFont == null || (L.mixFont || "") === (look.mixFont || "")) &&
      (L.uppercase == null || L.uppercase === (look.casing === "upper" || look.uppercase)) &&
      (L.casing == null || L.casing === look.casing) &&
      (L.bold == null || L.bold === look.bold)
    ) {
      return t.id;
    }
  }
  return null;
}

export function defaultLook(styleId: EditStyleId, theme?: EditThemeId): CaptionLook {
  const base: CaptionLook = {
    font: styleId === "captions" ? "sf" : "operator",
    size: styleId === "captions" ? "lg" : "md",
    textColor: "#FFFFFF",
    activeColor: styleId === "captions" ? "#FFFFFF" : "#39E1FF",
    emphasisColor: styleId === "captions" ? "#FFFFFF" : "#39E1FF",
    strokeColor: "#000000",
    effect: styleId === "captions" ? "shadow" : "stroke",
    shadowColor: "#000000",
    mixFont: styleId === "captions" ? "didot" : "",
    casing: "default",
    uppercase: false,
    bold: true,
    italic: false,
    underline: false,
    strikethrough: false,
    x: 0.5,
    y: styleId === "captions" ? 0.52 : 0.82,
    scale: 1,
    rotate: 0,
  };
  switch (theme) {
    case "big-type":
      return {
        ...base,
        font: "impact",
        size: "xl",
        activeColor: "#FFE600",
        effect: "stroke",
        uppercase: true,
        bold: true,
        y: 0.58,
      };
    case "cartoony":
      return {
        ...base,
        font: "rounded",
        size: "lg",
        activeColor: "#FF4D6D",
        emphasisColor: "#39E1FF",
        effect: "stroke",
        uppercase: true,
        bold: true,
        y: 0.62,
      };
    case "serious-podcast":
      return {
        ...base,
        font: "clean",
        size: "md",
        activeColor: "#FFFFFF",
        emphasisColor: "#39E1FF",
        effect: "shadow",
        uppercase: false,
        bold: true,
        y: 0.84,
      };
    case "clean-minimal":
      return {
        ...base,
        font: "avenir",
        size: "md",
        activeColor: "#FFFFFF",
        emphasisColor: "#FFFFFF",
        effect: "none",
        uppercase: false,
        bold: false,
        y: 0.8,
      };
    case "high-energy":
      return {
        ...base,
        font: "operator",
        size: "xl",
        activeColor: "#A3FF12",
        emphasisColor: "#FFE600",
        effect: "stroke",
        uppercase: true,
        bold: true,
        y: 0.56,
      };
    case "neon-kinetic":
      return {
        ...base,
        font: "operator",
        size: "lg",
        activeColor: "#39E1FF",
        emphasisColor: "#FF4D6D",
        effect: "glow",
        shadowColor: "#39E1FF",
        uppercase: true,
        bold: true,
        y: 0.78,
      };
    case "stat-board":
      return {
        ...base,
        font: "din",
        size: "lg",
        activeColor: "#A3FF12",
        emphasisColor: "#39E1FF",
        effect: "box",
        uppercase: true,
        bold: true,
        y: 0.8,
      };
    case "manifesto":
      return {
        ...base,
        font: "impact",
        size: "xl",
        activeColor: "#FFE600",
        emphasisColor: "#FF4D6D",
        effect: "stroke",
        uppercase: true,
        bold: true,
        y: 0.56,
      };
    case "news-flash":
      return {
        ...base,
        font: "anton",
        size: "lg",
        activeColor: "#FF4D6D",
        emphasisColor: "#FFFFFF",
        effect: "box",
        uppercase: true,
        bold: true,
        y: 0.8,
      };
    case "soft-editorial":
      return {
        ...base,
        font: "didot",
        size: "md",
        activeColor: "#FFFFFF",
        emphasisColor: "#39E1FF",
        effect: "shadow",
        uppercase: false,
        bold: false,
        italic: true,
        y: 0.82,
      };
    default:
      return base;
  }
}

export function defaultLayers(styleId: EditStyleId): EditLayers {
  const motion = styleId === "motion";
  return {
    captions: true,
    // Captions style = burn-ins + hook + clean cuts only.
    zooms: false,
    callouts: motion,
    hook: true,
    inserts: motion,
    popups: motion,
  };
}

export function cleanWord(w: string): string {
  return w.replace(/^[^\p{L}\p{N}$%]+|[^\p{L}\p{N}$%]+$/gu, "");
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function isHexColor(v: unknown): v is string {
  return typeof v === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v);
}

function hexOr(v: unknown, fallback: string): string {
  return isHexColor(v) ? v.toUpperCase() : fallback;
}

export function fontMeta(id: CaptionFontId) {
  return CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[0]!;
}

/* ------------------------------------------------------------------ */
/* Ranges / cuts                                                       */
/* ------------------------------------------------------------------ */

export function normalizeRanges(ranges: EditRange[], durationSec: number): EditRange[] {
  const sorted = ranges
    .map((r) => ({
      start: Math.max(0, Math.min(durationSec, r.start)),
      end: Math.max(0, Math.min(durationSec, r.end)),
    }))
    .filter((r) => r.end - r.start >= 0.03)
    .sort((a, b) => a.start - b.start);
  const out: EditRange[] = [];
  for (const r of sorted) {
    const prev = out[out.length - 1];
    if (prev && r.start <= prev.end + 0.02) prev.end = Math.max(prev.end, r.end);
    else out.push({ ...r });
  }
  return out.map((r) => ({ start: round2(r.start), end: round2(r.end) }));
}

export function subtractRange(ranges: EditRange[], cut: EditRange): EditRange[] {
  const out: EditRange[] = [];
  for (const r of ranges) {
    if (cut.end <= r.start || cut.start >= r.end) {
      out.push(r);
      continue;
    }
    if (cut.start > r.start) out.push({ start: r.start, end: cut.start });
    if (cut.end < r.end) out.push({ start: cut.end, end: r.end });
  }
  return out;
}

export function cutAt(cuts: EditRange[], t: number): EditRange | null {
  return cuts.find((c) => t >= c.start && t < c.end) ?? null;
}

export function wordCutRange(words: EditWord[], i: number, durationSec: number): EditRange {
  const w = words[i]!;
  const next = words[i + 1];
  const end = next && next.start - w.end < 0.6 ? next.start : Math.min(durationSec, w.end + 0.08);
  return { start: w.start, end };
}

export function isWordCut(cuts: EditRange[], w: EditWord): boolean {
  const mid = (w.start + w.end) / 2;
  return Boolean(cutAt(cuts, mid));
}

/** True when the overlay's midpoint sits inside a jump-cut (won't play). */
export function overlayHiddenByCut(cuts: EditRange[], start: number, end: number): boolean {
  if (!cuts.length) return false;
  const mid = (Math.max(0, start) + Math.max(start, end)) / 2;
  return Boolean(cutAt(cuts, mid));
}

/** Turn overlay copy into speech tokens (incl. money → hundred / thousand). */
function expandOverlayHintTokens(hint: string): string[] {
  const lower = hint.toLowerCase();
  // Skip weak tokens — matching "you"/"day"/"a" was yanking graphics to the intro.
  const stop = new Set([
    "the", "and", "for", "with", "your", "this", "that", "from", "you", "are",
    "was", "will", "can", "have", "has", "had", "not", "but", "all", "any",
    "out", "our", "day", "now", "get", "got", "one", "two", "per", "every",
  ]);
  const tokens = lower
    .replace(/[^a-z0-9\s$%]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 3 && !stop.has(t));
  if (/\$?\s*100\s*,?\s*000|\bhundred\b.*\bthousand\b|\b100k\b/.test(lower)) {
    tokens.push("hundred", "thousand");
  }
  if (/\$?\s*\d+\s*k\b/.test(lower)) tokens.push("thousand");
  if (/\bmonth\b/.test(lower)) tokens.push("month");
  return [...new Set(tokens)];
}

/**
 * If a timed overlay lands inside deleted silence, slide it onto the nearest
 * kept speech window (preferring nearby words that match the overlay text).
 */
export function rescueRangeFromCuts(
  cuts: EditRange[],
  durationSec: number,
  start: number,
  end: number,
  words: EditWord[] = [],
  hint = "",
): { start: number; end: number } {
  const dur = Math.max(0.8, end - start);
  if (!cuts.length || !overlayHiddenByCut(cuts, start, end)) {
    return { start: round2(start), end: round2(end) };
  }
  const kept = keptRanges(cuts, durationSec).filter((r) => r.end - r.start >= 0.7);
  if (!kept.length) return { start: round2(start), end: round2(end) };

  const mid = (start + end) / 2;
  // Default: nearest keep window to the original midpoint — never leap to intro.
  const after = kept.find((r) => r.end > mid) ?? kept[kept.length - 1]!;
  let targetStart = Math.max(after.start, Math.min(after.end - 0.8, mid));

  const tokens = expandOverlayHintTokens(hint);
  if (words.length && tokens.length) {
    let best = -1;
    let bestScore = 0;
    let bestDist = Infinity;
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      if (isWordCut(cuts, w)) continue;
      const raw = cleanWord(w.word).toLowerCase();
      const score = tokens.reduce(
        (s, t) => s + (raw.includes(t) || t.includes(raw) ? 1 : 0),
        0,
      );
      if (score <= 0) continue;
      const dist = Math.abs(w.start - mid);
      // Prefer stronger matches; on ties stay closest to the original time.
      if (score > bestScore || (score === bestScore && dist < bestDist)) {
        bestScore = score;
        bestDist = dist;
        best = i;
      }
    }
    // Require a real match near the original beat (≤12s) — ignore distant false hits.
    if (best >= 0 && bestScore > 0 && bestDist <= 12) {
      targetStart = Math.max(kept[0]!.start, words[best]!.start - 0.15);
    }
  }

  const host =
    kept.find((r) => targetStart >= r.start - 0.05 && targetStart < r.end) ?? after;
  const maxDur = Math.min(dur, Math.max(0.8, host.end - host.start - 0.05));
  const s = Math.max(host.start, Math.min(host.end - maxDur, targetStart));
  const e = Math.min(host.end, s + maxDur);
  return { start: round2(s), end: round2(Math.max(s + 0.6, e)) };
}

/** Move popups / callouts / inserts that currently sit inside jump-cuts. */
export function rescueOverlaysFromCuts(doc: EditDoc): EditDoc {
  if (!doc.cuts.length) return doc;
  const popups = doc.popups.map((p) => {
    const next = rescueRangeFromCuts(
      doc.cuts,
      doc.durationSec,
      p.start,
      p.end,
      doc.words,
      `${p.title ?? ""} ${p.text}`,
    );
    return { ...p, start: next.start, end: next.end };
  });
  const callouts = doc.callouts.map((c) => {
    const next = rescueRangeFromCuts(
      doc.cuts,
      doc.durationSec,
      c.start,
      c.end,
      doc.words,
      c.text,
    );
    return { ...c, start: next.start, end: next.end };
  });
  const inserts = doc.inserts.map((ins) => {
    const next = rescueRangeFromCuts(
      doc.cuts,
      doc.durationSec,
      ins.start,
      ins.end,
      doc.words,
      ins.label,
    );
    return { ...ins, start: next.start, end: next.end };
  });
  return { ...doc, popups, callouts, inserts };
}

function normCutWord(w: string): string {
  return w.toLowerCase().replace(/[^a-z0-9']/g, "");
}

/**
 * False-start / stuck-line cuts: same 5–8 word phrase restarts within ~6s
 * (e.g. "I promise you 20 people will reply" said twice — keep the clean take).
 */
export function repeatStumbleCuts(words: EditWord[]): EditRange[] {
  if (words.length < 10) return [];
  const norm = words.map((w) => normCutWord(w.word));
  const raw: EditRange[] = [];
  const used = new Set<number>();

  for (let n = 8; n >= 5; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      if (used.has(i)) continue;
      const key = norm.slice(i, i + n).join(" ");
      if (key.replace(/\s/g, "").length < 16) continue;
      for (let j = i + n; j + n <= words.length; j++) {
        const gap = words[j]!.start - words[i]!.start;
        if (gap > 6.5) break;
        if (gap < 0.9) continue;
        if (norm.slice(j, j + n).join(" ") !== key) continue;
        // Drop the first (usually fumbled) take; resume on the restart.
        const start = Math.max(0, words[i]!.start - 0.02);
        const end = Math.max(start + 0.35, words[j]!.start - 0.04);
        raw.push({ start, end });
        for (let k = i; k < j; k++) used.add(k);
        break;
      }
    }
  }

  // Note: do not auto-trim elongated short words here — those micro-cuts were
  // often wrong and rescueOverlaysFromCuts then dumped graphics to the intro.
  return raw;
}

/**
 * Jump-cut dead air to match engage-style talking-head rhythm
 * (Hormozi / kinetic reels: snappy keep ranges, no micro-stutters).
 *
 * - Cut gaps ≥ maxGap (default 0.32s — breath pauses from watched takes)
 * - Cut repeated false-starts / stuck lines (`repeatStumbleCuts`)
 * - Keep a tiny breath pad on each side so consonants aren't clipped
 * - Drop cuts shorter than minCut; merge overlapping / adjacent cuts
 * - Never leave keep windows under ~0.2s (absorbs them into neighbouring cuts)
 * - Optional audioSilences: ffmpeg silencedetect ranges snapped into word gaps
 */
export function silenceCuts(
  words: EditWord[],
  durationSec: number,
  maxGap = 0.32,
  audioSilences?: EditRange[],
): EditRange[] {
  if (!words.length) return [];
  const pad = 0.05;
  const minCut = 0.18;
  const raw: EditRange[] = [];
  const first = words[0]!;
  if (first.start > 0.22) raw.push({ start: 0, end: Math.max(0, first.start - pad) });
  for (let i = 1; i < words.length; i++) {
    const a = words[i - 1]!;
    const b = words[i]!;
    const gap = b.start - a.end;
    if (gap > maxGap) {
      const start = a.end + pad;
      const end = b.start - pad;
      if (end - start >= minCut) raw.push({ start, end });
    }
  }
  // Snap confirmed audio silences into inter-word gaps (never mid-word).
  if (audioSilences?.length) {
    for (const s of audioSilences) {
      if (s.end - s.start < 0.34) continue;
      for (let i = 1; i < words.length; i++) {
        const gs = words[i - 1]!.end;
        const ge = words[i]!.start;
        if (gs < s.end && ge > s.start && ge - gs >= 0.28) {
          const start = gs + pad;
          const end = ge - pad;
          if (end - start >= minCut) raw.push({ start, end });
          break;
        }
      }
    }
  }
  // Stuck / repeated lines (e.g. "will reply" said twice).
  for (const c of repeatStumbleCuts(words)) raw.push(c);

  const last = words[words.length - 1]!;
  if (durationSec - last.end > 0.32) {
    raw.push({ start: Math.min(durationSec, last.end + 0.1), end: durationSec });
  }

  // Merge overlapping / near-adjacent cuts.
  raw.sort((a, b) => a.start - b.start);
  const merged: EditRange[] = [];
  for (const c of raw) {
    const prev = merged[merged.length - 1];
    if (prev && c.start <= prev.end + 0.1) {
      prev.end = Math.max(prev.end, c.end);
    } else {
      merged.push({ start: round2(c.start), end: round2(c.end) });
    }
  }

  // Absorb micro keep-windows between cuts (those cause stutter).
  const cleaned: EditRange[] = [];
  for (let i = 0; i < merged.length; i++) {
    const c = merged[i]!;
    const next = merged[i + 1];
    if (next && next.start - c.end < 0.2) {
      // Bridge tiny keep into one cut.
      cleaned.push({ start: c.start, end: next.end });
      i += 1;
    } else {
      cleaned.push(c);
    }
  }
  return cleaned
    .map((c) => ({
      start: round2(Math.max(0, c.start)),
      end: round2(Math.min(durationSec, c.end)),
    }))
    .filter((c) => c.end - c.start >= minCut);
}

export function keptRanges(cuts: EditRange[], durationSec: number): EditRange[] {
  return cuts.reduce<EditRange[]>(
    (acc, c) => subtractRange(acc, c),
    [{ start: 0, end: durationSec }],
  );
}

export function outputDuration(cuts: EditRange[], durationSec: number): number {
  return keptRanges(cuts, durationSec).reduce((s, r) => s + (r.end - r.start), 0);
}

export function mapToOutput(kept: EditRange[], t: number): number {
  let acc = 0;
  for (const r of kept) {
    if (t < r.start) return acc;
    if (t <= r.end) return acc + (t - r.start);
    acc += r.end - r.start;
  }
  return acc;
}

/** Inverse of mapToOutput — output (cut) time → source time. */
export function mapFromOutput(kept: EditRange[], outputT: number): number {
  if (!kept.length) return Math.max(0, outputT);
  let acc = 0;
  const t = Math.max(0, outputT);
  for (const r of kept) {
    const len = Math.max(0, r.end - r.start);
    if (t <= acc + len) return round2(r.start + (t - acc));
    acc += len;
  }
  return round2(kept[kept.length - 1]!.end);
}

/**
 * Source time that is safe to play from (never inside a cut).
 * If `t` falls in a cut, jumps to the cut end; if past media, clamps to last kept.
 */
export function playableTime(cuts: EditRange[], durationSec: number, t: number): number {
  const kept = keptRanges(cuts, durationSec);
  if (!kept.length) return 0;
  let x = Math.max(0, Math.min(durationSec, t));
  const hit = cutAt(cuts, x);
  if (hit) {
    // Prefer landing just after the cut; if that is still cut / past end, next kept.
    x = hit.end + 0.001;
  }
  if (cutAt(cuts, x) || x >= durationSec - 0.001) {
    const next = kept.find((r) => r.start >= (hit?.end ?? x) - 0.001) ?? kept[kept.length - 1]!;
    x = next.start;
  }
  // Already past last kept end → restart at first kept.
  const last = kept[kept.length - 1]!;
  if (x >= last.end - 0.02) x = kept[0]!.start;
  return round2(Math.max(kept[0]!.start, Math.min(last.end - 0.05, x)));
}

export function insertAt(inserts: EditInsert[], t: number, enabled: boolean): EditInsert | null {
  if (!enabled) return null;
  return inserts.find((ins) => t >= ins.start && t < ins.end) ?? null;
}

/* ------------------------------------------------------------------ */
/* Captions / frame state                                              */
/* ------------------------------------------------------------------ */

export type Chunk = { wordIdx: number[]; start: number; end: number };

/** Filler tokens dropped from on-screen captions (HyperFrames drop/rail). */
const CAPTION_FILLERS = /^(um+|uh+|erm+|ah+|hmm+|like|basically|actually|literally|youknow|okay|ok)$/i;

export function isCaptionFiller(word: string): boolean {
  return CAPTION_FILLERS.test(cleanWord(word).replace(/\s+/g, ""));
}

export function isCaptionHidden(doc: Pick<EditDoc, "captionHide">, wordIndex: number): boolean {
  return (doc.captionHide ?? []).includes(wordIndex);
}

export function chunkWords(doc: EditDoc): Chunk[] {
  const isMotion = doc.styleId === "motion";
  // Captions: slightly longer phrases so we can stack a lead line + punch word
  // (engage style) instead of choppy 2–3 word karaoke flashes.
  const maxWords = isMotion ? 5 : 5;
  const maxChars = isMotion ? 30 : 28;
  const { words, cuts, durationSec } = doc;
  const hide = new Set(doc.captionHide ?? []);

  // Keep caption-hidden words in the stream as timed "invisible spaces" so the
  // previous phrase does NOT stretch across them to the next visible part.
  const stream = words
    .map((w, i) => ({ w, i, hidden: hide.has(i) }))
    .filter(({ w }) => cleanWord(w.word) && !isWordCut(cuts, w) && !isCaptionFiller(w.word));

  const chunks: Chunk[] = [];
  let cur: number[] = [];
  let chars = 0;
  const flush = () => {
    if (!cur.length) return;
    chunks.push({
      wordIdx: cur,
      start: words[cur[0]!]!.start,
      end: words[cur[cur.length - 1]!]!.end,
    });
    cur = [];
    chars = 0;
  };
  const emphSet = new Set(doc.emphasis);
  const chunkAllHidden = (idxs: number[]) => idxs.length > 0 && idxs.every((i) => hide.has(i));

  stream.forEach(({ w, i, hidden }, k) => {
    const prev = k > 0 ? stream[k - 1]! : null;
    // Split so hidden runs are their own chunks (blank beats, not merged dwell).
    if (cur.length && prev && prev.hidden !== hidden) flush();

    const len = hidden ? 0 : cleanWord(w.word).length + 1;
    const gap = prev ? w.start - prev.w.end : 0;
    const cutBetween = prev
      ? cuts.some((c) => c.start >= prev.w.end - 0.01 && c.end <= w.start + 0.01)
      : false;
    if (
      cur.length &&
      !hidden &&
      (cur.length >= maxWords || chars + len > maxChars || (gap > 0.45 && !cutBetween))
    ) {
      flush();
    }
    cur.push(i);
    chars += len;
    if (!hidden) {
      if (emphSet.has(i) && cur.length >= 2) flush();
      else if (/[.!?,;:]$/.test(w.word.trim())) flush();
    }
  });
  flush();

  for (let i = 0; i < chunks.length; i++) {
    const next = chunks[i + 1];
    const c = chunks[i]!;
    const allHidden = chunkAllHidden(c.wordIdx);
    const nextHidden = next ? chunkAllHidden(next.wordIdx) : false;
    // Hidden chunks stay tight to spoken bounds — no dwell bleed.
    if (allHidden) {
      c.end = words[c.wordIdx[c.wordIdx.length - 1]!]!.end;
      continue;
    }
    const tail = c.end + 0.15;
    if (!next) {
      c.end = Math.min(durationSec, tail + 0.2);
    } else if (nextHidden) {
      // Leave the hidden beat empty; do not stretch this caption into it.
      c.end = Math.min(tail, next.start);
    } else {
      c.end = next.start - c.end < 0.35 ? next.start : Math.min(tail, next.start);
    }
  }
  return chunks;
}

export type FrameCallout = {
  text: string;
  color: string;
  /** Degrees applied in SVG (user rotate). */
  tilt: number;
  /** @deprecated — use motion pose; kept false when anim is off. */
  pop: boolean;
  depth: CalloutDepth;
  shape: CalloutShape;
  x: number;
  y: number;
  scale: number;
  /** 0→1 enter progress (1 when animation is off / settled). */
  enter: number;
  /** 0→1 exit progress (0 when animation is off / settled). */
  exit: number;
  enterAnim: MotionAnimId;
  exitAnim: MotionAnimId;
};

export type FrameState = {
  chunk: { words: string[]; active: number; emphasis: boolean[] } | null;
  chunkPop: boolean;
  /** @deprecated prefer `callouts` — first active callout for older callers */
  callout: FrameCallout | null;
  /** Concurrent callouts (duplicate/overlay). Cap ~4. */
  callouts: FrameCallout[];
  /** @deprecated prefer `popups` — kept as the primary graphic for older callers */
  popup: FramePopup | null;
  /** Up to 3 concurrent motion-graphic layers. */
  popups: FramePopup[];
  hook: string | null;
  hookLines: string[];
  hookTemplate: HookTemplateId;
  hookLook: HookLook;
  hookEnter: number;
  hookExit: number;
};

export const EMPTY_FRAME: FrameState = {
  chunk: null,
  chunkPop: false,
  callout: null,
  callouts: [],
  popup: null,
  popups: [],
  hook: null,
  hookLines: [],
  hookTemplate: "bar",
  hookLook: DEFAULT_HOOK_LOOK,
  hookEnter: 1,
  hookExit: 0,
};

export const CALLOUT_COLORS = ["#FFE600", "#39E1FF", "#FF4D6D", "#FFFFFF", "#A3FF12"];

export type OverlayPlan = {
  chunks: Chunk[];
  emphasis: Set<number>;
  callouts: EditCallout[];
  popups: EditPopup[];
  hookEnd: number;
};

export function planOverlay(doc: EditDoc): OverlayPlan {
  const firstKept = keptRanges(doc.cuts, doc.durationSec)[0]?.start ?? 0;
  const hookSec = clampHookSec(doc.hookSec ?? HOOK_SECONDS);
  return {
    chunks: doc.layers.captions ? chunkWords(doc) : [],
    emphasis: new Set(doc.emphasis),
    callouts: doc.layers.callouts
      ? [...doc.callouts].filter((c) => c.text.trim()).sort((a, b) => a.start - b.start)
      : [],
    popups: doc.layers.popups
      ? [...doc.popups].filter(popupHasContent).sort((a, b) => a.start - b.start)
      : [],
    hookEnd:
      doc.layers.hook && hasHookCopy(doc)
        ? Math.min(
            doc.durationSec,
            firstKept + hookSec + cutLengthWithin(doc.cuts, firstKept, firstKept + hookSec),
          )
        : 0,
  };
}

export function hasHookCopy(doc: Pick<EditDoc, "hookTitle" | "hookKicker" | "hookLines">): boolean {
  return Boolean(
    doc.hookKicker?.trim() ||
      doc.hookTitle.trim() ||
      (doc.hookLines ?? []).some((l) => l.trim()),
  );
}

export function popupHasContent(p: EditPopup): boolean {
  if (p.kind === "tier" || p.kind === "panel" || p.kind === "split" || p.kind === "cover") {
    return Boolean(p.title?.trim() || p.items?.length || p.text.trim());
  }
  if (p.kind === "cta" || p.kind === "endcard") return Boolean(p.title?.trim() || p.text.trim());
  return Boolean(p.text.trim() || p.title?.trim() || p.items?.length || p.svg);
}

/** Default placement: alternate sides of the speaker, above the captions. */
export function defaultPopupSpot(index: number): { x: number; y: number } {
  return { x: index % 2 === 0 ? 0.27 : 0.73, y: 0.24 + (index % 3) * 0.07 };
}

type PopupBase = Omit<FramePopup, "enter" | "fill" | "exit" | "age">;

function popupBase(c: EditPopup, pi: number): PopupBase {
  const spot = defaultPopupSpot(pi);
  return {
    kind: POPUP_KINDS.includes(c.kind) ? c.kind : "badge",
    text: c.text.trim(),
    title: (c.title ?? "").trim(),
    items: c.items ?? [],
    values: c.values ?? [],
    unit: c.unit ?? "",
    svg: c.svg ?? "",
    color:
      c.color && isHexColor(c.color) ? c.color : CALLOUT_COLORS[(pi + 2) % CALLOUT_COLORS.length]!,
    x: c.x ?? spot.x,
    y: c.y ?? spot.y,
    scale: c.scale ?? 1,
    enterAnim: isMotionAnimId(c.enterAnim) ? c.enterAnim : "pop",
    exitAnim: isMotionAnimId(c.exitAnim) ? c.exitAnim : "fade",
  };
}

/** A graphic in its finished state, for thumbnails and idea previews. */
export function settledFramePopup(c: EditPopup, pi = 0): FramePopup {
  return { ...popupBase(c, pi), enter: 1, fill: 1, exit: 0, age: 10 };
}

const q2 = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;

function cutLengthWithin(cuts: EditRange[], a: number, b: number): number {
  return cuts.reduce((s, c) => s + Math.max(0, Math.min(b, c.end) - Math.max(a, c.start)), 0);
}

export function frameStateAt(doc: EditDoc, plan: OverlayPlan, t: number): FrameState {
  let chunkState: FrameState["chunk"] = null;
  let chunkPop = false;
  const hideSet = new Set(doc.captionHide ?? []);
  const chunk = plan.chunks.find((c) => t >= c.start && t < c.end);
  if (chunk) {
    const allHidden = chunk.wordIdx.every((wi) => hideSet.has(wi));
    // Hidden-only chunk = invisible space (no caption glyphs, neighbors don't fill in).
    if (!allHidden) {
      let active = -1;
      chunk.wordIdx.forEach((wi, k) => {
        const w = doc.words[wi]!;
        if (w.start <= t && t < Math.max(w.end, w.start + 0.04)) active = k;
      });
      // Fallback when sitting in a micro-gap between repaired stamps.
      if (active < 0) {
        chunk.wordIdx.forEach((wi, k) => {
          if (doc.words[wi]!.start <= t) active = k;
        });
      }
      const activeWi = active >= 0 ? chunk.wordIdx[active]! : -1;
      // While the spoken word is hidden, hold a blank beat instead of showing neighbors.
      if (activeWi < 0 || !hideSet.has(activeWi)) {
        chunkState = {
          words: chunk.wordIdx.map((wi) =>
            hideSet.has(wi) ? "" : cleanWord(doc.words[wi]!.word),
          ),
          active,
          emphasis: chunk.wordIdx.map((wi) => plan.emphasis.has(wi)),
        };
        chunkPop = t - chunk.start < 0.08;
      }
    }
  }

  const activeCallouts: FrameCallout[] = [];
  plan.callouts.forEach((c, ci) => {
    if (t < c.start || t >= c.end || !c.text.trim()) return;
    if (activeCallouts.length >= 4) return;
    const userRot = Number.isFinite(c.rotate) ? Number(c.rotate) : 0;
    const motion = sanitizeMotion(c.motion, DEFAULT_CALLOUT_MOTION);
    const animOn = calloutMotionEnabled(motion);
    const dur = Math.max(0.2, c.end - c.start);
    const age = t - c.start;
    const enterSec = Math.min(motion.enterSec, dur * 0.45);
    const exitSec = Math.min(motion.exitSec, dur * 0.45);
    const enter = animOn && motion.enter !== "none" ? q2(age / Math.max(0.05, enterSec)) : 1;
    const exit =
      animOn && motion.exit !== "none"
        ? q2((age - (dur - exitSec)) / Math.max(0.05, exitSec))
        : 0;
    activeCallouts.push({
      text: c.text.trim(),
      color: c.color && isHexColor(c.color) ? c.color : CALLOUT_COLORS[ci % CALLOUT_COLORS.length]!,
      tilt: Math.max(-40, Math.min(40, userRot)),
      pop: false,
      depth: c.depth === "behind" ? "behind" : "front",
      shape: c.shape === "pill" || c.shape === "bare" ? c.shape : "box",
      x: Math.max(0.08, Math.min(0.92, Number.isFinite(c.x) ? Number(c.x) : 0.5)),
      y: Math.max(0.12, Math.min(0.85, Number.isFinite(c.y) ? Number(c.y) : 0.4)),
      scale: Math.max(0.55, Math.min(1.85, Number.isFinite(c.scale) ? Number(c.scale) : 1)),
      enter,
      exit,
      enterAnim: motion.enter,
      exitAnim: motion.exit,
    });
  });
  const callout = activeCallouts[0] ?? null;

  const activePopups: FramePopup[] = [];
  plan.popups.forEach((c, pi) => {
    if (t < c.start || t >= c.end) return;
    if (activePopups.length >= 3) return;
    const dur = Math.max(0.2, c.end - c.start);
    const age = t - c.start;
    const enterSec = Math.max(0.05, Math.min(c.enterSec ?? ENTER_SEC, dur * 0.45));
    const exitSec = Math.max(0.05, Math.min(c.exitSec ?? EXIT_SEC, dur * 0.45));
    const exitLen = Math.min(exitSec, dur * 0.25);
    // Build time shrinks to fit short windows so the graphic always completes.
    const fillLen = Math.max(0.25, Math.min(FILL_SEC, dur - FILL_DELAY_SEC - exitLen - 0.35));
    activePopups.push({
      ...popupBase(c, pi),
      enter: q2(age / enterSec),
      fill: q2((age - FILL_DELAY_SEC) / fillLen),
      exit: q2((age - (dur - exitLen)) / exitLen),
      age: Math.round(age * 20) / 20,
    });
  });

  const hookLook = sanitizeHookLook(doc.hookLook);
  const displayLines = composeHookDisplayLines(doc.hookKicker, doc.hookTitle, doc.hookLines);
  const hookOn = t < plan.hookEnd && displayLines.length > 0;
  const hookAge = hookOn ? Math.max(0, t - (keptRanges(doc.cuts, doc.durationSec)[0]?.start ?? 0)) : 0;
  const hookDur = Math.max(0.2, plan.hookEnd - (keptRanges(doc.cuts, doc.durationSec)[0]?.start ?? 0));
  const hookEnterSec = Math.min(hookLook.motion.enterSec, hookDur * 0.45);
  const hookExitSec = Math.min(hookLook.motion.exitSec, hookDur * 0.45);

  return {
    chunk: chunkState,
    chunkPop,
    callout,
    callouts: activeCallouts,
    popup: activePopups[0] ?? null,
    popups: activePopups,
    hook: hookOn ? displayLines.join(" ") : null,
    hookLines: hookOn ? displayLines : [],
    hookTemplate: isHookTemplateId(doc.hookTemplate) ? doc.hookTemplate : "bar",
    hookLook,
    hookEnter: hookOn ? q2(hookAge / Math.max(0.05, hookEnterSec)) : 1,
    hookExit: hookOn ? q2((hookAge - (hookDur - hookExitSec)) / Math.max(0.05, hookExitSec)) : 0,
  };
}

/** Overlay sampling interval while a graphic is animating (25 fps). */
export const POPUP_FRAME_STEP = 0.04;

export function overlayMarks(doc: EditDoc, plan: OverlayPlan): number[] {
  const marks: number[] = [0, doc.durationSec];
  for (const c of plan.chunks) {
    marks.push(c.start, c.end, c.start + 0.08);
    for (const i of c.wordIdx) marks.push(doc.words[i]!.start);
  }
  for (const c of plan.callouts) {
    marks.push(c.start, c.end);
    const motion = sanitizeMotion(c.motion, DEFAULT_CALLOUT_MOTION);
    if (!calloutMotionEnabled(motion)) continue;
    const dur = Math.max(0.2, c.end - c.start);
    const enterSec = Math.min(motion.enterSec, dur * 0.45);
    const exitSec = Math.min(motion.exitSec, dur * 0.45);
    for (let t = c.start; t < c.start + enterSec + 1e-6; t += POPUP_FRAME_STEP) marks.push(t);
    for (let t = Math.max(c.start, c.end - exitSec); t < c.end; t += POPUP_FRAME_STEP) marks.push(t);
  }
  for (const c of plan.popups) {
    marks.push(c.start, c.end);
    const dur = Math.max(0.2, c.end - c.start);
    // Dense while the graphic animates in / builds / exits; sparse while it holds.
    const busyUntil = c.start + Math.min(dur, FILL_DELAY_SEC + FILL_SEC + 0.1);
    const continuous = c.kind === "orbit" || c.kind === "prompt";
    for (let t = c.start; t < c.end; t += POPUP_FRAME_STEP) {
      if (continuous || t <= busyUntil || t >= c.end - EXIT_SEC - POPUP_FRAME_STEP) marks.push(t);
    }
  }
  if (plan.hookEnd) marks.push(plan.hookEnd);
  for (const c of doc.cuts) marks.push(c.start, c.end);
  for (const z of doc.zooms) {
    const d = Math.max(0.05, z.end - z.start);
    marks.push(z.start, z.start + d * 0.5, z.end);
  }
  for (const ins of doc.inserts) marks.push(ins.start, ins.end);
  return marks;
}

export function zoomAt(doc: EditDoc, t: number): number {
  if (!doc.layers.zooms) return 1;
  const z = doc.zooms.find((z) => t >= z.start && t <= z.end);
  if (!z) return 1;
  const dur = Math.max(0.05, z.end - z.start);
  const p = Math.max(0, Math.min(1, (t - z.start) / dur));
  // Sine punch — eases in and out instead of a hard scale snap.
  const ease = Math.sin(Math.PI * p);
  return 1 + (z.scale - 1) * ease;
}

export function hasBehindCallouts(doc: EditDoc): boolean {
  // Any behind callout arms the person-matte stack (even while text is being typed).
  return Boolean(doc.layers.callouts && doc.callouts.some((c) => c.depth === "behind"));
}

/* ------------------------------------------------------------------ */
/* SVG                                                                 */
/* ------------------------------------------------------------------ */

/** Keep up to 4 stacked lines for big-word callouts (Enter / \\n). */
export function sanitizeCalloutText(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u2013\u2014]/g, "-")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim().slice(0, 36))
    .filter(Boolean)
    .slice(0, 4)
    .join("\n");
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Attribute values — quoted font stacks like `"Arial Rounded MT Bold"` must be escaped. */
function escAttr(s: string): string {
  return esc(s).replace(/'/g, "&apos;");
}

function safeColor(c: string | undefined, fallback: string): string {
  const v = (c ?? "").trim();
  return /^#[0-9A-Fa-f]{3,8}$/.test(v) ? v : fallback;
}

function fitSize(
  text: string,
  base: number,
  maxWidth: number,
  min: number,
  charW: number,
): number {
  const est = Math.max(1, text.length) * charW;
  return Math.max(min, Math.min(base, Math.floor(maxWidth / est)));
}

export type SvgLayer = "all" | "behind" | "front";

export function svgForState(
  state: FrameState,
  styleId: EditStyleId,
  look: CaptionLook,
  opts: { responsive?: boolean; layer?: SvgLayer } = {},
): string {
  const W = OUT_W;
  const H = OUT_H;
  const layer = opts.layer ?? "all";
  const font = fontMeta(look.font);
  const weight = look.bold === false ? 500 : font.weight;
  const FONT = `font-family="${escAttr(font.family)}" font-weight="${weight}"${look.italic ? ' font-style="italic"' : ""}`;
  const deco = [
    look.underline ? "underline" : "",
    look.strikethrough ? "line-through" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const DECO = deco ? ` text-decoration="${escAttr(deco)}"` : "";
  const textColor = safeColor(look.textColor, "#FFFFFF");
  const activeColor = safeColor(look.activeColor, "#FFE600");
  const emphasisColor = safeColor(look.emphasisColor, activeColor);
  const strokeColor = safeColor(look.strokeColor, "#000000");
  const parts: string[] = [];

  const drawHook = layer !== "behind";
  const frameCallouts =
    state.callouts?.length ? state.callouts : state.callout ? [state.callout] : [];
  const calloutsToDraw = frameCallouts.filter(
    (c) =>
      layer === "all" ||
      (layer === "behind" && c.depth === "behind") ||
      (layer === "front" && c.depth !== "behind"),
  );
  const drawCaptions = layer !== "behind";

  const caseText = (s: string) =>
    applyCaptionCasing(s, look.casing ?? (look.uppercase ? "upper" : "default"));

  if (drawHook && state.hook) {
    const hookFont = fontMeta(state.hookLook.font || look.font);
    // Floor weight so white hooks stay bright on video (500 reads grey).
    const hookWeight =
      state.hookLook.bold === false
        ? Math.max(600, Math.min(700, hookFont.weight))
        : Math.max(700, hookFont.weight);
    const HOOK_FONT = `font-family="${escAttr(hookFont.family)}" font-weight="${hookWeight}"`;
    parts.push(
      drawHookSvg({
        text: state.hook,
        lines: state.hookLines,
        template: state.hookTemplate,
        fontAttr: HOOK_FONT,
        charW: hookFont.charW,
        look: state.hookLook,
        enter: state.hookEnter,
        exit: state.hookExit,
      }),
    );
  }

  for (const co of calloutsToDraw) {
    const { color, tilt, shape } = co;
    const pose = motionPose(
      co.enter ?? 1,
      co.exit ?? 0,
      isMotionAnimId(co.enterAnim) ? co.enterAnim : "none",
      isMotionAnimId(co.exitAnim) ? co.exitAnim : "none",
    );
    if (pose.opacity <= 0.01) continue;
    const layoutLines = caseText(co.text)
      .split(/\n/)
      .slice(0, 4)
      .map((l) => l.replace(/\s+/g, " ").trim());
    if (!layoutLines.some((l) => l)) continue;
    const lines = layoutLines.map((l) => l || " ");
    const calloutColor = safeColor(color, "#FFE600");
    const lookScale = Math.max(0.55, Math.min(1.85, co.scale || 1));
    const longest = lines.reduce((a, b) => (a.length >= b.length ? a : b));
    // Prefer a stable type size — grow the box with the text; only shrink if it would clip the frame.
    const preferred = Math.round(132 * lookScale);
    const maxBoxW = W - 80;
    const padX = Math.round(preferred * 0.72);
    const naturalTextW = Math.max(1, longest.length) * preferred * font.charW;
    const size =
      naturalTextW + padX * 2 > maxBoxW
        ? Math.round(fitSize(longest, preferred, maxBoxW - padX * 2, 48, font.charW))
        : preferred;
    const lineGap = Math.round(size * 1.12);
    const textW = Math.max(1, longest.length) * size * font.charW;
    const boxPadX = Math.round(size * 0.78);
    const boxPadY = Math.round(size * 0.38);
    const boxW = Math.max(
      Math.round(size * 1.4),
      Math.min(maxBoxW, Math.round(textW + boxPadX * 2)),
    );
    const boxH = Math.round(size + boxPadY * 2 + (lines.length - 1) * lineGap);
    const cx = Math.round(W * Math.max(0.08, Math.min(0.92, co.x ?? 0.5)));
    const cy = Math.round(H * Math.max(0.12, Math.min(0.85, co.y ?? 0.4)));
    const scale = pose.scale;
    const rx = shape === "pill" ? boxH / 2 : shape === "bare" ? 0 : Math.min(26, Math.round(boxH * 0.22));
    parts.push(
      `<g opacity="${pose.opacity.toFixed(2)}" transform="translate(${(cx + pose.tx).toFixed(1)} ${(cy + pose.ty).toFixed(1)}) rotate(${tilt}) scale(${scale.toFixed(3)})">`,
    );
    if (shape !== "bare") {
      parts.push(
        `<rect x="${-boxW / 2 + 12}" y="${-boxH / 2 + 14}" width="${boxW}" height="${boxH}" rx="${rx}" fill="#000000" fill-opacity="0.55"/>`,
        `<rect x="${-boxW / 2}" y="${-boxH / 2}" width="${boxW}" height="${boxH}" rx="${rx}" fill="${calloutColor}"/>`,
      );
    }
    const fill = shape === "bare" ? calloutColor : "#0B0B0B";
    const stroke =
      shape === "bare"
        ? ` stroke="${strokeColor}" stroke-width="${Math.max(8, Math.round(size * 0.1))}" stroke-linejoin="round" paint-order="stroke fill"`
        : "";
    const y0 = -((lines.length - 1) * lineGap) / 2;
    for (let li = 0; li < lines.length; li++) {
      parts.push(
        `<text x="0" y="${y0 + li * lineGap}" ${FONT} font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="central"${stroke}>${esc(lines[li]!)}</text>`,
      );
    }
    parts.push(`</g>`);
  }

  if (drawCaptions && state.chunk) {
    const isCaptions = styleId === "captions";
    const words = state.chunk.words.map((w) =>
      applyCaptionCasing(w, look.casing ?? (look.uppercase ? "upper" : "default")),
    );
    const emphIdx = state.chunk.emphasis.findIndex(Boolean);
    const activeIdx = state.chunk.active;
    const punchIdx = emphIdx >= 0 ? emphIdx : -1;
    // Engage layout: lead phrase above, one oversized italic/mix punch word,
    // optional trail — matches kinetic caption refs (not flat karaoke).
    const stackEngage =
      isCaptions && Boolean(look.mixFont) && punchIdx > 0 && words.length >= 3;
    const leadWords = stackEngage ? words.slice(0, punchIdx) : words;
    const trailWords = stackEngage ? words.slice(punchIdx + 1) : [];
    const punchWord = stackEngage ? words[punchIdx]! : null;
    const line = (stackEngage ? leadWords : words).join(" ");
    const sizePreset = CAPTION_SIZES.find((s) => s.id === look.size) ?? CAPTION_SIZES[2]!;
    const base = isCaptions ? sizePreset.captions : sizePreset.motion;
    const lookScale = Math.max(0.55, Math.min(1.85, Number.isFinite(look.scale) ? look.scale : 1));
    // Captions: hold a stable type size across phrases. Fitting every block
    // to its own width made each caption look like it zoomed in/out.
    const preferred = Math.round(base * lookScale);
    let size = preferred;
    if (isCaptions) {
      const maxW = W - 140;
      const naturalW = Math.max(1, line.length) * preferred * font.charW;
      if (naturalW > maxW) {
        size = fitSize(line, preferred, maxW, Math.round(preferred * 0.62), font.charW);
      }
    } else {
      size = Math.round(
        fitSize(line, preferred, W - 140, Math.round(base * 0.5), font.charW),
      );
    }
    const punchSize = punchWord
      ? Math.round(
          Math.min(
            Math.round(size * 1.45),
            fitSize(
              punchWord,
              Math.round(size * 1.45),
              W - 160,
              Math.round(size * 1.1),
              (look.mixFont ? fontMeta(look.mixFont) : font).charW,
            ),
          ),
        )
      : size;
    const cx = Math.round(W * Math.max(0.08, Math.min(0.92, Number.isFinite(look.x) ? look.x : 0.5)));
    const cy = Math.round(H * Math.max(0.2, Math.min(0.92, look.y)));
    const rot = Math.max(-40, Math.min(40, Number.isFinite(look.rotate) ? look.rotate : 0));
    const effect = isCaptionEffectId(look.effect) ? look.effect : "stroke";
    const shadowColor = safeColor(look.shadowColor, "#000000");
    const mix = look.mixFont ? fontMeta(look.mixFont) : null;
    const strokeW = Math.max(5, Math.round(size * (isCaptions ? 0.12 : 0.1)));
    const captionParts: string[] = [];
    const leadSize = stackEngage ? Math.round(size * 0.78) : size;
    const trailSize = stackEngage && trailWords.length ? Math.round(size * 0.72) : 0;
    const stackGap = stackEngage
      ? Math.round(leadSize * 0.95 + punchSize * 0.55 + (trailSize ? trailSize * 0.7 : 0))
      : 0;

    const wordFill = (i: number, forShadow: boolean) => {
      if (forShadow) return shadowColor;
      if (i === activeIdx) return activeColor;
      if (state.chunk!.emphasis[i]) return emphasisColor;
      return textColor;
    };

    const tspans = (forShadow: boolean, idxs: number[], fontSize: number) =>
      idxs
        .map((i, k) => {
          const w = words[i]!;
          const active = i === activeIdx;
          const emph = Boolean(state.chunk!.emphasis[i]);
          const punch = active || emph;
          const fill = wordFill(i, forShadow);
          const bump =
            !stackEngage && emph && !forShadow
              ? ` font-size="${Math.round(fontSize * 1.18)}"`
              : "";
          const mixAttr =
            mix && punch && !stackEngage
              ? ` font-family="${escAttr(mix.family)}" font-weight="${mix.weight}" font-style="italic"`
              : "";
          const popScale =
            !forShadow && active && !stackEngage
              ? ` dx="0"`
              : "";
          const sep = k < idxs.length - 1 ? " " : "";
          return `<tspan fill="${fill}"${bump}${mixAttr}${popScale}>${esc(w)}${sep}</tspan>`;
        })
        .join("");

    if (effect === "box" && !stackEngage) {
      const boxW = Math.min(W - 80, Math.round(line.length * size * font.charW + 72));
      const boxH = Math.round(size * 1.55);
      captionParts.push(
        `<rect x="${-boxW / 2}" y="${-boxH / 2}" width="${boxW}" height="${boxH}" rx="${Math.round(boxH / 2)}" fill="#0B0B0B" fill-opacity="0.72"/>`,
      );
    }

    const textOpen = (extra: string, fontSize: number, y: number, fontOverride?: string) =>
      `<text xml:space="preserve" x="0" y="${y}" ${fontOverride ?? FONT}${DECO} font-size="${fontSize}" text-anchor="middle" dominant-baseline="central"${extra}>`;

    const paintLine = (
      idxs: number[],
      fontSize: number,
      y: number,
      opts?: { mixItalic?: boolean },
    ) => {
      const fontOverride =
        opts?.mixItalic && mix
          ? `font-family="${escAttr(mix.family)}" font-weight="${mix.weight}" font-style="italic"`
          : undefined;
      const body = () =>
        opts?.mixItalic && idxs.length === 1
          ? `<tspan fill="${wordFill(idxs[0]!, false)}">${esc(words[idxs[0]!]!)}</tspan>`
          : tspans(false, idxs, fontSize);
      const shadowBody = () =>
        opts?.mixItalic && idxs.length === 1
          ? `<tspan fill="${shadowColor}">${esc(words[idxs[0]!]!)}</tspan>`
          : tspans(true, idxs, fontSize);

      if (effect === "stroke") {
        captionParts.push(
          `${textOpen(` stroke="${strokeColor}" stroke-width="${Math.max(5, Math.round(fontSize * 0.1))}" stroke-linejoin="round" paint-order="stroke fill"`, fontSize, y, fontOverride)}${body()}</text>`,
        );
      } else if (effect === "shadow" || effect === "glow") {
        const offsets =
          effect === "glow"
            ? [
                [0, 0],
                [0, 0],
                [3, 4],
                [-3, 3],
              ]
            : [
                [5, 7],
                [2, 3],
              ];
        for (const [dx, dy] of offsets) {
          captionParts.push(
            `<g transform="translate(${dx} ${dy})" opacity="${effect === "glow" ? 0.55 : 0.78}">${textOpen("", fontSize, y, fontOverride)}${shadowBody()}</text></g>`,
          );
        }
        captionParts.push(`${textOpen("", fontSize, y, fontOverride)}${body()}</text>`);
      } else {
        captionParts.push(`${textOpen("", fontSize, y, fontOverride)}${body()}</text>`);
      }
    };

    if (stackEngage && punchWord) {
      const leadIdxs = leadWords.map((_, i) => i);
      const trailIdxs = trailWords.map((_, i) => punchIdx + 1 + i);
      const leadY = -Math.round(stackGap * (trailWords.length ? 0.55 : 0.45));
      const punchY = trailWords.length ? Math.round(leadSize * 0.15) : Math.round(stackGap * 0.55);
      const trailY = Math.round(stackGap * 0.55);
      paintLine(leadIdxs, leadSize, leadY);
      // No scale-pop on the punch — color/weight carry emphasis without zoom.
      paintLine([punchIdx], punchSize, punchY, { mixItalic: true });
      if (trailIdxs.length) paintLine(trailIdxs, trailSize, trailY);
    } else {
      paintLine(
        words.map((_, i) => i),
        size,
        0,
      );
    }

    parts.push(
      `<g transform="translate(${cx} ${cy}) rotate(${rot.toFixed(2)})">${captionParts.join("")}</g>`,
    );
  }

  const popupsToDraw =
    state.popups.length > 0 ? state.popups : state.popup ? [state.popup] : [];
  if (layer !== "behind" && popupsToDraw.length) {
    parts.push(GRAPHIC_DEFS);
    for (const popup of popupsToDraw) {
      parts.push(
        drawMotionGraphic(popup, {
          font: FONT,
          caseText,
          charW: font.charW,
        }),
      );
    }
  }

  const size = opts.responsive ? `width="100%" height="100%"` : `width="${W}" height="${H}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
}

/** Soft center matte used as a preview stand-in for person segmentation. */
export function previewPersonMaskSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${OUT_W} ${OUT_H}" preserveAspectRatio="none">
    <defs>
      <radialGradient id="m" cx="50%" cy="42%" r="38%" fx="50%" fy="38%">
        <stop offset="0%" stop-color="#fff" stop-opacity="1"/>
        <stop offset="55%" stop-color="#fff" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      <mask id="person">
        <rect width="100%" height="100%" fill="#000"/>
        <ellipse cx="540" cy="820" rx="320" ry="520" fill="url(#m)"/>
      </mask>
    </defs>
    <rect width="100%" height="100%" fill="#fff" mask="url(#person)"/>
  </svg>`;
}

/** CSS preview of the grade. Export uses the exact ffmpeg chain in edit-grade. */
export function cssGradeFilter(grade: GradeLookId, styleId: EditStyleId, adjust?: GradeAdjust): string {
  const css = cssGrade(grade, adjust).filter;
  if (grade !== "neutral") return css;
  const punch = styleId === "motion" ? "contrast(1.08) saturate(1.1)" : "";
  return [punch, css === "none" ? "" : css].filter(Boolean).join(" ") || "none";
}

/** Suggested on-screen time so a graphic can finish building and be read. */
export function minPopupSeconds(kind: PopupKind): number {
  if (kind === "tier" || kind === "panel" || kind === "split") return 4.5;
  if (kind === "wall" || kind === "focus" || kind === "rotate") return 3.6;
  if (kind === "flip") return 3.2;
  if (kind === "cover" || kind === "endcard") return 2.8;
  if (kind === "cta") return 2.6;
  return SLOW_KINDS.has(kind) ? 2.2 : 1.2;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeLook(raw: unknown, styleId: EditStyleId): CaptionLook {
  const d = defaultLook(styleId);
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const font = CAPTION_FONTS.some((f) => f.id === o.font) ? (o.font as CaptionFontId) : d.font;
  const size = CAPTION_SIZES.some((s) => s.id === o.size) ? (o.size as CaptionSizeId) : d.size;
  const mixFont =
    typeof o.mixFont === "string" && CAPTION_FONTS.some((f) => f.id === o.mixFont)
      ? (o.mixFont as CaptionFontId)
      : o.mixFont === "" || o.mixFont == null
        ? ""
        : d.mixFont;
  return {
    font,
    size,
    textColor: hexOr(o.textColor, d.textColor),
    activeColor: hexOr(o.activeColor, d.activeColor),
    emphasisColor: hexOr(o.emphasisColor, d.emphasisColor),
    strokeColor: hexOr(o.strokeColor, d.strokeColor),
    effect: isCaptionEffectId(o.effect) ? o.effect : d.effect,
    shadowColor: hexOr(o.shadowColor, d.shadowColor),
    mixFont,
    ...(() => {
      const casing: CaptionCasing = isCaptionCasing(o.casing)
        ? o.casing
        : o.uppercase === true
          ? "upper"
          : o.lowercase === true
            ? "lower"
            : typeof o.uppercase === "boolean"
              ? o.uppercase
                ? "upper"
                : "default"
              : d.casing ?? "default";
      return { casing, uppercase: casing === "upper" };
    })(),
    bold: typeof o.bold === "boolean" ? o.bold : d.bold,
    italic: typeof o.italic === "boolean" ? o.italic : d.italic,
    underline: typeof o.underline === "boolean" ? o.underline : d.underline,
    strikethrough: typeof o.strikethrough === "boolean" ? o.strikethrough : d.strikethrough,
    x: Math.max(0.08, Math.min(0.92, num(o.x, d.x))),
    y: Math.max(0.2, Math.min(0.92, num(o.y, d.y))),
    scale: Math.max(0.55, Math.min(1.85, num(o.scale, d.scale))),
    rotate: Math.max(-40, Math.min(40, num(o.rotate, d.rotate))),
  };
}

/**
 * Clamp a client-supplied doc. Word timings always come from the server's
 * transcript (`baseWords`); only word text is taken from the client.
 */
export function sanitizeEditDoc(raw: unknown, baseWords: EditWord[], durationSec: number): EditDoc {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const clampT = (v: unknown) => Math.max(0, Math.min(durationSec, num(v, 0)));
  const styleId: EditStyleId = o.styleId === "motion" ? "motion" : "captions";

  const rawWords = Array.isArray(o.words) ? (o.words as Record<string, unknown>[]) : [];
  const words = repairWordTimings(
    baseWords.map((w, i) => ({
      ...w,
      word: String(rawWords[i]?.word ?? w.word)
        .replace(/[\u2013\u2014]/g, "-")
        .slice(0, 40),
    })),
    durationSec,
  );

  const emphasis = Array.isArray(o.emphasis)
    ? [...new Set((o.emphasis as unknown[]).map((n) => Math.floor(num(n, -1))))]
        .filter((n) => n >= 0 && n < words.length)
        .sort((a, b) => a - b)
    : [];

  const callouts = (Array.isArray(o.callouts) ? (o.callouts as Record<string, unknown>[]) : [])
    .slice(0, 60)
    .map((c) => {
      const start = clampT(c.start);
      const end = Math.max(start + 0.2, Math.min(clampT(c.end), start + 6));
      const hasMotionField = c.motion != null && typeof c.motion === "object";
      const motion = sanitizeMotion(c.motion, DEFAULT_CALLOUT_MOTION);
      return {
        text: sanitizeCalloutText(c.text),
        start: round2(start),
        end: round2(Math.min(durationSec, end)),
        color: isHexColor(c.color) ? String(c.color).toUpperCase() : undefined,
        depth: c.depth === "behind" ? ("behind" as const) : ("front" as const),
        shape:
          c.shape === "pill" || c.shape === "bare" ? (c.shape as CalloutShape) : ("box" as const),
        x: Math.max(0.08, Math.min(0.92, num(c.x, 0.5))),
        y: Math.max(0.12, Math.min(0.85, num(c.y, 0.4))),
        scale: Math.max(0.55, Math.min(1.85, num(c.scale, 1))),
        rotate: Math.max(-40, Math.min(40, num(c.rotate, 0))),
        // Persist opt-out (none/none) or custom timing; omit when default-on.
        ...(hasMotionField
          ? calloutMotionEnabled(motion)
            ? { motion }
            : { motion: { ...CALLOUT_MOTION_OFF } }
          : {}),
      };
    })
    .filter((c) => c.text);

  const zooms: EditZoom[] = (
    Array.isArray(o.zooms) ? (o.zooms as Record<string, unknown>[]) : []
  )
    .slice(0, 40)
    .map((z) => {
      const start = clampT(z.start);
      const end = Math.max(start + 0.12, Math.min(clampT(z.end), start + 4));
      const scale = Math.max(1.05, Math.min(1.5, num(z.scale, 1.18)));
      return { start: round2(start), end: round2(end), scale: round2(scale) };
    })
    .filter((z) => z.end - z.start >= 0.1)
    .sort((a, b) => a.start - b.start);

  const cuts = normalizeRanges(
    (Array.isArray(o.cuts) ? (o.cuts as Record<string, unknown>[]) : []).map((c) => ({
      start: clampT(c.start),
      end: clampT(c.end),
    })),
    durationSec,
  );

  const inserts: EditInsert[] = [];
  for (const ins of (Array.isArray(o.inserts) ? (o.inserts as Record<string, unknown>[]) : []).slice(
    0,
    24,
  )) {
    const start = clampT(ins.start);
    const end = Math.max(start + 0.2, Math.min(clampT(ins.end), start + 30));
    const id = String(ins.id ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 32);
    const file = String(ins.file ?? "").replace(/[^a-z0-9._-]/gi, "");
    if (!id || !/^insert-[a-z0-9-]+\.(mp4|mov|webm|m4v)$/i.test(file)) continue;
    inserts.push({
      id,
      file,
      label: String(ins.label ?? "Clip").slice(0, 48),
      start: round2(start),
      end: round2(end),
      mode: ins.mode === "pip" ? "pip" : "cutaway",
      motion: sanitizeMotion(ins.motion, DEFAULT_INSERT_MOTION),
      kind:
        ins.kind === "still" || ins.kind === "video"
          ? ins.kind
          : /(?:^|[-.])still[-.]/i.test(file)
            ? "still"
            : undefined,
    });
  }

  const cleanText = (v: unknown, max: number) =>
    String(v ?? "").replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim().slice(0, max);
  const popups = (Array.isArray(o.popups) ? (o.popups as Record<string, unknown>[]) : [])
    .slice(0, 40)
    .map((c): EditPopup => {
      const start = clampT(c.start);
      const end = Math.max(start + 0.4, Math.min(clampT(c.end), start + 8));
      const kind = POPUP_KINDS.includes(c.kind as PopupKind) ? (c.kind as PopupKind) : "badge";
      const items = Array.isArray(c.items)
        ? (c.items as unknown[]).map((s) => cleanText(s, 36)).filter(Boolean).slice(0, 6)
        : [];
      const values = Array.isArray(c.values)
        ? (c.values as unknown[])
            .map((v) => Number(v))
            .filter((v) => Number.isFinite(v))
            .map((v) => Math.round(Math.max(-1e9, Math.min(1e9, v)) * 100) / 100)
            .slice(0, 12)
        : [];
      const svg = kind === "art" ? sanitizeArtSvg(c.svg) : "";
      const motion = sanitizeMotion(
        {
          enter: c.enterAnim,
          exit: c.exitAnim,
          enterSec: c.enterSec,
          exitSec: c.exitSec,
        },
        DEFAULT_GFX_MOTION,
      );
      return {
        text: cleanText(c.text, kind === "prompt" ? 90 : 40),
        start: round2(start),
        end: round2(Math.min(durationSec, end)),
        kind,
        color: isHexColor(c.color) ? String(c.color).toUpperCase() : undefined,
        x: round2(Math.max(0.08, Math.min(0.92, num(c.x, 0.5)))),
        y: round2(Math.max(0.12, Math.min(0.78, num(c.y, 0.3)))),
        scale: round2(Math.max(0.6, Math.min(1.5, num(c.scale, 1)))),
        title: cleanText(c.title, 32) || undefined,
        items: items.length ? items : undefined,
        values: values.length ? values : undefined,
        unit: cleanText(c.unit, 4) || undefined,
        svg: svg || undefined,
        enterAnim: motion.enter,
        exitAnim: motion.exit,
        enterSec: motion.enterSec,
        exitSec: motion.exitSec,
      };
    })
    .filter(popupHasContent);

  const l = o.layers && typeof o.layers === "object" ? (o.layers as Record<string, unknown>) : {};
  const defaults = defaultLayers(styleId);
  const layers: EditLayers = {
    captions: typeof l.captions === "boolean" ? l.captions : defaults.captions,
    zooms: typeof l.zooms === "boolean" ? l.zooms : zooms.length > 0,
    callouts: typeof l.callouts === "boolean" ? l.callouts : defaults.callouts,
    hook: typeof l.hook === "boolean" ? l.hook : defaults.hook,
    inserts: typeof l.inserts === "boolean" ? l.inserts : defaults.inserts,
    popups: typeof l.popups === "boolean" ? l.popups : defaults.popups,
  };

  const grade: GradeLookId = isGradeLookId(o.grade) ? o.grade : "neutral";

  const captionHide = Array.isArray(o.captionHide)
    ? [...new Set(
        (o.captionHide as unknown[])
          .map((n) => Math.round(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 0 && n < words.length),
      )].sort((a, b) => a - b)
    : [];

  return {
    styleId,
    durationSec,
    words,
    emphasis,
    captionHide,
    hookTitle: String(o.hookTitle ?? "")
      .replace(/[\u2013\u2014]/g, "-")
      .trim()
      .slice(0, 120),
    hookKicker: String(o.hookKicker ?? "")
      .replace(/[\u2013\u2014]/g, "-")
      .trim()
      .slice(0, 48),
    hookLines: Array.isArray(o.hookLines)
      ? (o.hookLines as unknown[])
          .map((l) => String(l ?? "").replace(/[\u2013\u2014]/g, "-").trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 5)
      : parseHookLines(String(o.hookTitle ?? ""), null),
    hookTemplate: isHookTemplateId(o.hookTemplate) ? o.hookTemplate : "bar",
    hookLook: sanitizeHookLook(o.hookLook),
    hookSec: clampHookSec(o.hookSec ?? HOOK_SECONDS),
    callouts,
    zooms,
    cuts,
    inserts,
    popups,
    look: sanitizeLook(o.look, styleId),
    layers,
    grade,
    adjust: sanitizeAdjust(o.adjust),
    output: sanitizeOutput(o.output),
    audioCleanup: o.audioCleanup !== false,
  };
}

/** Fill fields added after a doc was saved (older sessions). */
export function upgradeEditDoc(doc: EditDoc): EditDoc {
  const look = sanitizeLook(
    {
      ...doc.look,
      casing:
        doc.look?.casing ??
        (doc.look?.uppercase ? "upper" : "default"),
    },
    doc.styleId,
  );
  const zooms = Array.isArray(doc.zooms) ? doc.zooms : [];
  return rescueOverlaysFromCuts({
    ...doc,
    words: repairWordTimings(doc.words ?? [], doc.durationSec),
    captionHide: Array.isArray(doc.captionHide) ? doc.captionHide : [],
    hookKicker: String(doc.hookKicker ?? "").trim().slice(0, 48),
    hookTemplate: isHookTemplateId(doc.hookTemplate) ? doc.hookTemplate : "bar",
    hookLines: Array.isArray(doc.hookLines)
      ? doc.hookLines
      : parseHookLines(doc.hookTitle ?? "", null),
    hookLook: sanitizeHookLook(doc.hookLook),
    hookSec: clampHookSec(doc.hookSec ?? HOOK_SECONDS),
    look,
    zooms,
    layers: {
      ...doc.layers,
      zooms: doc.layers?.zooms === true || zooms.length > 0,
    },
    adjust: { ...DEFAULT_ADJUST, ...(doc.adjust ?? {}) },
    output: doc.output ?? DEFAULT_OUTPUT,
  });
}
