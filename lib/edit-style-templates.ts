/**
 * Curated caption/hook style packs - extracted from reference reels + @mr.iliquid.
 * Motion-graphics / Ideas catalogs stay in git for reuse; this is the lean editor surface.
 */

import {
  resolveCaptionY,
  resolveHookY,
} from "@/lib/edit-caption-layout";
import {
  DEFAULT_HOOK_LOOK,
  letterboxClipCenterY,
  type HookLook,
  type HookTemplateId,
} from "@/lib/edit-hooks";
import type { CaptionLook, EditDoc } from "@/lib/edit-overlay";

export type StyleTemplateId =
  | "dual-pill"
  | "dual-pill-glow"
  | "white-pill"
  | "bare-karaoke"
  | "bare-karaoke-lines"
  | "aspire-upper"
  | "italic-impact"
  | "glass-block"
  | "soft-lower"
  | "glow-lower"
  | "pink-pill"
  | "letterbox-serif";

export type StyleTemplate = {
  id: StyleTemplateId;
  label: string;
  hint: string;
  /** What the card shows in one line. */
  summary: string;
  previewImage: string;
  previewVideo: string;
  hookTemplate: HookTemplateId;
  hookLook: Partial<HookLook>;
  /** Optional starter copy so the preview reads like his reels. */
  hookKicker?: string;
  captionLook: Partial<CaptionLook>;
};

/** Shared Illiquid hook type - sharp sans, bold, no outline gimmicks. */
const ILLIQUID_HOOK: Partial<HookLook> = {
  font: "clean",
  size: "md",
  strokeColor: "#000000",
  shadowColor: "#000000",
  effect: "none",
  strokeOn: false,
  uppercase: false,
  bold: true,
  align: "center",
  x: 0.5,
  scale: 1,
  rotate: 0,
};

/**
 * Soft lowercase burn-ins (Video-16915 + Illiquid mid captions):
 * Helvetica, lowercase, soft shadow, no box, no karaoke colour.
 */
const CAPTION_SOFT_LOWER: Partial<CaptionLook> = {
  font: "clean",
  mixFont: "",
  // Ref "you have to understand" in soft-lower.mp4 ≈ 71% frame wide / ~74px @1080.
  size: "sm",
  textColor: "#FFFFFF",
  activeColor: "#FFFFFF",
  emphasisColor: "#FFFFFF",
  strokeColor: "#000000",
  shadowColor: "#000000",
  boxColor: "#0B0B0B",
  effect: "shadow",
  casing: "lower",
  uppercase: false,
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  x: 0.5,
  y: 0.5,
  scale: 1,
  rotate: 0,
};

/** Default packs shown first (editing homepage + Clip Machine). */
export const FEATURED_STYLE_TEMPLATE_IDS: StyleTemplateId[] = [
  "letterbox-serif",
  "aspire-upper",
  "soft-lower",
  "dual-pill",
];

export const FEATURED_STYLE_TEMPLATE_ID_SET = new Set(
  FEATURED_STYLE_TEMPLATE_IDS,
);

/** Lean “Simplified Workflow” packs only. */
export const SIMPLE_STYLE_TEMPLATE_IDS: StyleTemplateId[] = [
  "aspire-upper",
  "soft-lower",
  "dual-pill",
  "glow-lower",
];

export const SIMPLE_STYLE_TEMPLATE_ID_SET = new Set(SIMPLE_STYLE_TEMPLATE_IDS);

export function simpleStyleTemplates(): StyleTemplate[] {
  return SIMPLE_STYLE_TEMPLATE_IDS.map((id) => getStyleTemplate(id));
}

export const STYLE_TEMPLATES: StyleTemplate[] = [
  {
    id: "dual-pill",
    label: "Dual Pill",
    hint: "Black bar + white context, soft drop",
    summary: "Contrast plates up top; captions match the ref: italic white + soft black drop.",
    previewImage: "/editing/templates/Dgk4GTfu3fQ.jpg",
    previewVideo: "/editing/templates/Dgk4GTfu3fQ.mp4",
    hookTemplate: "dual-pill",
    hookKicker: "(she asked me to name them)",
    hookLook: {
      ...ILLIQUID_HOOK,
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      y: 0.14,
    },
    // Ref Dgk4GTfu3fQ: italic white + soft black drop (not stroke / not glow bloom).
    captionLook: { ...CAPTION_SOFT_LOWER, italic: true, y: 0.58, effect: "shadow" },
  },
  {
    id: "dual-pill-glow",
    label: "Dual Pill Glow",
    hint: "Black bar + white context · dark bloom",
    summary: "Same dual plates as Dual Pill; captions use Glow Lower’s soft dark bloom.",
    previewImage: "/editing/templates/Dgk4GTfu3fQ.jpg",
    previewVideo: "/editing/templates/Dgk4GTfu3fQ.mp4",
    hookTemplate: "dual-pill",
    hookKicker: "(she asked me to name them)",
    hookLook: {
      ...ILLIQUID_HOOK,
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      y: 0.14,
    },
    captionLook: {
      ...CAPTION_SOFT_LOWER,
      italic: true,
      y: 0.58,
      effect: "glow",
      shadowColor: "#C8C8C8",
    },
  },
  {
    id: "white-pill",
    label: "White Pill",
    hint: "Inter white plate · soft Inter captions",
    summary: "White Inter plate hook; lowercase Inter captions with soft drop (ref DeHcEThsTOk).",
    previewImage: "/editing/templates/DeHcEThsTOk.jpg",
    previewVideo: "/editing/templates/DeHcEThsTOk.mp4",
    hookTemplate: "white-pill",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "inter",
      textColor: "#0B0B0B",
      accentColor: "#0B0B0B",
      boxColor: "#FFFFFF",
      y: 0.18,
      bold: true,
    },
    // Ref DeHcEThsTOk: Inter-like geometric sans, soft drop, no plate behind captions.
    captionLook: {
      ...CAPTION_SOFT_LOWER,
      font: "inter",
      effect: "shadow",
      y: 0.7,
    },
  },
  {
    id: "soft-lower",
    label: "Soft Lower",
    hint: "Lowercase, soft shadow, no box",
    summary: "Exact mid captions: all lowercase, white Helvetica, soft shadow, bare.",
    previewImage: "/editing/templates/soft-lower.jpg",
    previewVideo: "/editing/templates/soft-lower.mp4",
    hookTemplate: "caption",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "clean",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      effect: "shadow",
      uppercase: false,
      bold: false,
      y: 0.16,
      size: "sm",
      scale: 1.1,
    },
    // Caption size/Y locked to soft-lower.mp4 (mid-frame Helvetica).
    // sm×1.1 ≈ 79px - matches measured glyph height; 4-word pace like the ref line.
    captionLook: { ...CAPTION_SOFT_LOWER, y: 0.5, scale: 1.1, wordsPerChunk: 4 },
  },
  {
    id: "aspire-upper",
    label: "Aspire Upper",
    hint: "Uppercase, bare type, compact",
    summary: "Aspire-style: modest caps (~half-frame), Helvetica, no shadow/stroke/box. bare white type.",
    previewImage: "/editing/templates/aspire-upper.jpg",
    previewVideo: "/editing/templates/aspire-upper.mp4",
    hookTemplate: "caption",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "clean",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      // Ref: bare caps - no drop shadow or outline.
      effect: "none",
      strokeOn: false,
      uppercase: true,
      size: "sm",
      y: 0.16,
    },
    captionLook: {
      font: "clean",
      mixFont: "",
      // Ref phrases like "MONEY DOES NOT" sit ~45–50% frame wide → ~64–72px at 1080.
      size: "sm",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#0B0B0B",
      effect: "none",
      casing: "upper",
      uppercase: true,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.5,
      scale: 0.9,
      rotate: 0,
    },
  },
  {
    id: "italic-impact",
    label: "Italic Impact",
    hint: "One word · Impact italic · stroke",
    summary: "One word at a time. Impact italic caps (medium weight), white + black stroke (ref: WANT / REVENGE / PEOPLE).",
    previewImage: "/editing/templates/italic-impact.jpg",
    previewVideo: "/editing/templates/italic-impact.mp4",
    hookTemplate: "wordmark",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "impact",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      effect: "stroke",
      strokeOn: true,
      uppercase: true,
      bold: false,
      y: 0.18,
      size: "lg",
    },
    captionLook: {
      // Impact italic + stroke; medium weight (not black) so it reads a touch lighter.
      font: "impact",
      mixFont: "",
      size: "xl",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#0B0B0B",
      effect: "stroke",
      casing: "upper",
      uppercase: true,
      bold: false,
      italic: true,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.48,
      scale: 1.2,
      rotate: 0,
      wordsPerChunk: 1,
    },
  },
  {
    id: "glass-block",
    label: "Glass Block",
    hint: "Brutal hook · frosted glass captions",
    summary: "Solid white brutal slug up top (multi-line OK); one-word cream→white frosted glass captions.",
    previewImage: "/editing/templates/glass-block.jpg",
    previewVideo: "/editing/templates/glass-block.mp4",
    // Opaque hard plate - opposite of the frosted glass captions.
    hookTemplate: "brutal",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "futura",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      effect: "none",
      uppercase: true,
      y: 0.16,
      size: "md",
    },
    // Ref glass-block.jpg "ONCE" fills ~70% frame - xl×2.05 ≈ 287px @1080.
    captionLook: {
      font: "futura",
      mixFont: "",
      size: "xl",
      textColor: "#F2EDE4",
      activeColor: "#F2EDE4",
      emphasisColor: "#F2EDE4",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#0B0B0B",
      effect: "glass",
      casing: "upper",
      uppercase: true,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.55,
      scale: 2.05,
      rotate: 0,
      wordsPerChunk: 1,
    },
  },
  {
    id: "glow-lower",
    label: "Glow Lower",
    hint: "Lowercase, soft grey bloom, bare",
    summary: "Inter lowercase mid captions with soft greyish glow. 2-word pace (ref Video-23220).",
    previewImage: "/editing/templates/glow-lower.jpg",
    previewVideo: "/editing/templates/glow-lower.mp4",
    hookTemplate: "caption",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "inter",
      textColor: "#FFFFFF",
      accentColor: "#C8C8C8",
      shadowColor: "#C8C8C8",
      boxColor: "#0B0B0B",
      effect: "glow",
      strokeOn: false,
      uppercase: false,
      bold: true,
      y: 0.16,
      size: "sm",
    },
    // Ref Video-23220: "newsflash any" / "be rich again" - bold Inter, all
    // lowercase, white fill + soft grey bloom (not black), bare, mid-chest, ~2 words.
    captionLook: {
      font: "inter",
      mixFont: "",
      size: "md",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      strokeColor: "#000000",
      shadowColor: "#C8C8C8",
      boxColor: "#0B0B0B",
      effect: "glow",
      casing: "lower",
      uppercase: false,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.55,
      scale: 1,
      rotate: 0,
      wordsPerChunk: 2,
    },
  },
  {
    id: "pink-pill",
    label: "Pink Pill",
    hint: "Active word in pink pill",
    summary: "UPPERCASE white + black stroke; only the spoken word sits in a pink capsule.",
    previewImage: "/editing/templates/pink-pill.jpg",
    previewVideo: "/editing/templates/pink-pill.mp4",
    hookTemplate: "wordmark",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "impact",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      effect: "stroke",
      strokeOn: true,
      uppercase: true,
      y: 0.16,
      size: "md",
    },
    captionLook: {
      font: "impact",
      mixFont: "",
      size: "lg",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#FF008C",
      effect: "box",
      casing: "upper",
      uppercase: true,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.52,
      scale: 1,
      rotate: 0,
    },
  },
  {
    id: "bare-karaoke",
    label: "Bare Karaoke",
    hint: "3 words · yellow active · one line",
    summary: "Clean top hook with shadow; heavy stroke karaoke, 3 words per beat, single line.",
    previewImage: "/editing/templates/DcS5XzKs1zt.jpg",
    previewVideo: "/editing/templates/DcS5XzKs1zt.mp4",
    hookTemplate: "wordmark",
    hookLook: {
      ...ILLIQUID_HOOK,
      textColor: "#FFFFFF",
      accentColor: "#FFE600",
      boxColor: "#0B0B0B",
      effect: "shadow",
      strokeOn: false,
      y: 0.16,
    },
    captionLook: {
      font: "clean",
      mixFont: "",
      size: "lg",
      textColor: "#FFFFFF",
      activeColor: "#FFE600",
      emphasisColor: "#FFE600",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#0B0B0B",
      effect: "stroke",
      casing: "upper",
      uppercase: true,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotate: 0,
      wordsPerChunk: 3,
      wrapLines: false,
    },
  },
  {
    id: "bare-karaoke-lines",
    label: "Karaoke Lines",
    hint: "Yellow active · 1-line + 2-line mix",
    summary: "Bare karaoke look; short beats stay one line, longer beats stack to two.",
    previewImage: "/editing/templates/DcS5XzKs1zt.jpg",
    previewVideo: "/editing/templates/DcS5XzKs1zt.mp4",
    hookTemplate: "wordmark",
    hookLook: {
      ...ILLIQUID_HOOK,
      textColor: "#FFFFFF",
      accentColor: "#FFE600",
      boxColor: "#0B0B0B",
      effect: "shadow",
      strokeOn: false,
      y: 0.16,
    },
    captionLook: {
      font: "clean",
      mixFont: "",
      size: "lg",
      textColor: "#FFFFFF",
      activeColor: "#FFE600",
      emphasisColor: "#FFE600",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#0B0B0B",
      effect: "stroke",
      casing: "upper",
      uppercase: true,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotate: 0,
      wordsPerChunk: 0,
      wrapLines: true,
    },
  },
  {
    id: "letterbox-serif",
    label: "Letterbox Serif",
    hint: "Cinema bars · caps hook · serif lower",
    summary: "Black top/bottom bars; Helvetica caps in the top bar; Times lowercase mid captions.",
    previewImage: "/editing/templates/letterbox-serif.jpg",
    previewVideo: "/editing/templates/letterbox-serif.mp4",
    hookTemplate: "letterbox",
    hookLook: {
      ...ILLIQUID_HOOK,
      font: "clean",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      boxColor: "#0B0B0B",
      effect: "none",
      strokeOn: false,
      uppercase: true,
      bold: true,
      size: "md",
      // Transform origin unused for letterbox paint; keep mid-bar for any shared layout.
      y: 0.1,
      scale: 1,
    },
    // Ref: "work gives me money" - bold serif, lowercase, soft shadow, dead-center of the letterboxed plate.
    captionLook: {
      font: "serif",
      mixFont: "",
      size: "sm",
      textColor: "#FFFFFF",
      activeColor: "#FFFFFF",
      emphasisColor: "#FFFFFF",
      strokeColor: "#000000",
      shadowColor: "#000000",
      boxColor: "#0B0B0B",
      effect: "shadow",
      casing: "lower",
      uppercase: false,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      x: 0.5,
      // Dead-centre of the open plate (clip). Paint path uses letterboxClipCenterY().
      y: 0.5,
      scale: 0.95,
      rotate: 0,
      wordsPerChunk: 4,
    },
  },
];

export function featuredStyleTemplates(): StyleTemplate[] {
  return FEATURED_STYLE_TEMPLATE_IDS.flatMap((id) => {
    const t = STYLE_TEMPLATES.find((x) => x.id === id);
    return t ? [t] : [];
  });
}

export function moreStyleTemplates(): StyleTemplate[] {
  return STYLE_TEMPLATES.filter(
    (t) => !FEATURED_STYLE_TEMPLATE_ID_SET.has(t.id),
  );
}

/** Relative luminance 0–1 for a #RRGGBB colour. */
export function captionLuminance(hex: string): number {
  const n = hex.replace("#", "").trim();
  if (n.length < 6) return 1;
  const r = Number.parseInt(n.slice(0, 2), 16) / 255;
  const g = Number.parseInt(n.slice(2, 4), 16) / 255;
  const b = Number.parseInt(n.slice(4, 6), 16) / 255;
  if (![r, g, b].every((c) => Number.isFinite(c))) return 1;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Soft bloom behind captions (Glow Lower). Light fills keep the grey ref bloom;
 * dark fills flip to soft white so the halo still reads.
 */
export function glowBloomForCaption(hex: string): string {
  return captionLuminance(hex) >= 0.55 ? "#C8C8C8" : "#F4F4F4";
}

/**
 * Soft drop shadow behind captions (Soft Lower). Light fills keep black drop;
 * dark fills flip to soft white.
 */
export function softShadowForCaption(hex: string): string {
  return captionLuminance(hex) >= 0.55 ? "#000000" : "#F4F4F4";
}

export function isStyleTemplateId(v: unknown): v is StyleTemplateId {
  return STYLE_TEMPLATES.some((t) => t.id === v);
}

export function getStyleTemplate(id: StyleTemplateId | string | undefined | null): StyleTemplate {
  return STYLE_TEMPLATES.find((t) => t.id === id) ?? STYLE_TEMPLATES[0]!;
}

/** Best match for the current doc (for highlighting the active card). */
export function matchingStyleTemplate(doc: Pick<EditDoc, "hookTemplate" | "hookLook" | "look">): StyleTemplateId | null {
  for (const t of STYLE_TEMPLATES) {
    if (doc.hookTemplate !== t.hookTemplate) continue;
    const boxOk =
      t.hookLook.boxColor == null ||
      (doc.hookLook?.boxColor ?? DEFAULT_HOOK_LOOK.boxColor) === t.hookLook.boxColor;
    const effectOk =
      t.captionLook.effect == null || doc.look.effect === t.captionLook.effect;
    const caseOk =
      t.captionLook.casing == null || doc.look.casing === t.captionLook.casing;
    const fontOk = t.captionLook.font == null || doc.look.font === t.captionLook.font;
    const wrapOk =
      t.captionLook.wrapLines == null ||
      Boolean(doc.look.wrapLines) === Boolean(t.captionLook.wrapLines);
    const chunkOk =
      t.captionLook.wordsPerChunk == null ||
      doc.look.wordsPerChunk === t.captionLook.wordsPerChunk;
    if (boxOk && effectOk && caseOk && fontOk && wrapOk && chunkOk) return t.id;
  }
  return null;
}

const FLAT_CAPTION_IDS: StyleTemplateId[] = [
  "dual-pill",
  "dual-pill-glow",
  "white-pill",
  "soft-lower",
  "glow-lower",
  "aspire-upper",
  "italic-impact",
  "glass-block",
  "letterbox-serif",
];

export function applyStyleTemplate(doc: EditDoc, id: StyleTemplateId): EditDoc {
  const t = getStyleTemplate(id);
  const layout = doc.captionLayout ?? null;
  const preferredCaptionY =
    typeof t.captionLook.y === "number" ? t.captionLook.y : doc.look.y;
  const preferredHookY =
    typeof t.hookLook.y === "number"
      ? t.hookLook.y
      : (doc.hookLook?.y ?? DEFAULT_HOOK_LOOK.y);
  const letterbox = t.id === "letterbox-serif";
  const look: CaptionLook = {
    ...doc.look,
    ...t.captionLook,
    italic: t.captionLook.italic ?? false,
    underline: t.captionLook.underline ?? false,
    strikethrough: t.captionLook.strikethrough ?? false,
    mixFont: t.captionLook.mixFont ?? "",
    boxColor: t.captionLook.boxColor ?? doc.look.boxColor ?? "#0B0B0B",
    uppercase: t.captionLook.casing === "upper",
    wordsPerChunk:
      typeof t.captionLook.wordsPerChunk === "number"
        ? t.captionLook.wordsPerChunk
        : 0,
    wrapLines: t.captionLook.wrapLines === true,
    // Letterbox: always clip-centre (open plate). Other packs may shift off the face.
    y:
      letterbox
        ? letterboxClipCenterY()
        : layout
          ? resolveCaptionY(preferredCaptionY, layout)
          : preferredCaptionY,
  };
  const hookLook: HookLook = {
    ...DEFAULT_HOOK_LOOK,
    ...(doc.hookLook ?? {}),
    ...t.hookLook,
    motion: doc.hookLook?.motion ?? DEFAULT_HOOK_LOOK.motion,
    y: resolveHookY(preferredHookY, layout),
  };
  const flatCaptions = FLAT_CAPTION_IDS.includes(t.id);
  return {
    ...doc,
    look,
    hookTemplate: t.hookTemplate,
    hookLook,
    emphasis: flatCaptions ? [] : doc.emphasis,
    hookKicker:
      (t.id === "dual-pill" || t.id === "dual-pill-glow") &&
      !doc.hookKicker?.trim() &&
      t.hookKicker
        ? t.hookKicker
        : t.id === "white-pill"
          ? ""
          : doc.hookKicker,
    // Seed two-line cinema hook when the take has no custom lines yet.
    hookLines:
      letterbox && !(doc.hookLines?.some((l) => l.trim()) || doc.hookTitle?.trim())
        ? ["THINKING OF YOUR WEEKEND PLANS?", "WATCH THIS"]
        : doc.hookLines,
    layers: {
      ...doc.layers,
      captions: true,
      hook: true,
      letterbox,
      popups: doc.layers.popups && doc.popups.length > 0,
      callouts: doc.layers.callouts && doc.callouts.length > 0,
      zooms: false,
    },
  };
}
