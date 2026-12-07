/**
 * Opening hook templates for the Editing tool.
 * Patterns adapted from BYQ Supply (focus-frame, text-rotate, flip, mask, kinetic wall),
 * 21st.dev (marker highlight, tactile block, spinning seal), Aura glass / soft type,
 * Dribbble news / ribbon, and YouTube Shorts / TikTok hooks (Hormozi, karaoke, wait) —
 * all drawn as SVG so preview and ffmpeg export stay identical.
 */

import {
  DEFAULT_HOOK_MOTION,
  motionPose,
  sanitizeMotion,
  svgMotionAttrs,
  type MotionTiming,
} from "@/lib/edit-motion";

/** Must match OUT_W / OUT_H in edit-overlay (avoid circular import). */
const OUT_W = 1080;
const OUT_H = 1920;

export type HookTemplateId =
  | "bar"
  | "wordmark"
  | "focus"
  | "stack"
  | "badge"
  | "glass"
  | "ticker"
  | "poster"
  | "outline"
  | "neon"
  | "shout"
  | "ribbon"
  | "dual"
  | "block"
  | "split"
  | "lower"
  | "marker"
  | "hormozi"
  | "karaoke"
  | "flip"
  | "strike"
  | "brutal"
  | "soft"
  | "news"
  | "arrow"
  | "wait"
  | "comment"
  | "stamp"
  | "marquee"
  | "mask"
  | "serifmix"
  | "slam"
  | "redpunch"
  | "stats"
  | "keyword"
  | "impact"
  /** Same type system as burn-in captions — stacked lines, no active-word highlight. */
  | "caption";

export type HookAlign = "left" | "center" | "right";
export type HookSizeId = "sm" | "md" | "lg" | "xl";

/** Same treatment stack as burn-in captions. */
export type HookEffectId = "stroke" | "shadow" | "glow" | "none" | "box";

export const HOOK_EFFECTS: {
  id: HookEffectId;
  label: string;
  hint: string;
}[] = [
  { id: "stroke", label: "Stroke", hint: "Hard outline" },
  { id: "shadow", label: "Shadow", hint: "Soft drop" },
  { id: "glow", label: "Glow", hint: "Colour bloom" },
  { id: "none", label: "None", hint: "Bare type" },
  { id: "box", label: "Box", hint: "Pill behind" },
];

export function isHookEffectId(v: unknown): v is HookEffectId {
  return HOOK_EFFECTS.some((e) => e.id === v);
}

/** Per-hook style — independent from caption look. */
export type HookLook = {
  font: string;
  size: HookSizeId;
  textColor: string;
  accentColor: string;
  /** Outline / punch stroke behind type. */
  strokeColor: string;
  /** Drop / glow wash colour. */
  shadowColor: string;
  /** Bars, pills, karaoke chips, Hormozi plates. */
  boxColor: string;
  /** Type treatment — stroke / shadow / glow / bare / pill. */
  effect: HookEffectId;
  /**
   * @deprecated Prefer `effect`. Kept in sync for older saves.
   * When false, type draws without outline.
   */
  strokeOn: boolean;
  uppercase: boolean;
  bold: boolean;
  align: HookAlign;
  /** 0–1 anchor (template-dependent; used for wordmark/poster/glass). */
  x: number;
  y: number;
  scale: number;
  /** Degrees; hook rotates around its centre. */
  rotate: number;
  motion: MotionTiming;
};

export const HOOK_SIZES: { id: HookSizeId; label: string; base: number }[] = [
  { id: "sm", label: "S", base: 0.72 },
  { id: "md", label: "M", base: 1 },
  { id: "lg", label: "L", base: 1.38 },
  { id: "xl", label: "XL", base: 1.82 },
];

export const DEFAULT_HOOK_LOOK: HookLook = {
  font: "impact",
  size: "md",
  textColor: "#FFFFFF",
  accentColor: "#A3FF12",
  strokeColor: "#000000",
  shadowColor: "#000000",
  boxColor: "#0B0B0B",
  effect: "stroke",
  strokeOn: true,
  uppercase: true,
  bold: true,
  align: "center",
  x: 0.5,
  y: 0.18,
  scale: 1,
  rotate: 0,
  motion: { ...DEFAULT_HOOK_MOTION },
};

function hexColor(v: unknown, fallback: string): string {
  return /^#[0-9A-Fa-f]{3,8}$/.test(String(v ?? "")) ? String(v) : fallback;
}

export function sanitizeHookLook(raw: unknown): HookLook {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_HOOK_LOOK;
  const size = HOOK_SIZES.some((s) => s.id === o.size) ? (o.size as HookSizeId) : d.size;
  const align =
    o.align === "left" || o.align === "right" || o.align === "center" ? o.align : d.align;
  const effect: HookEffectId = isHookEffectId(o.effect)
    ? o.effect
    : typeof o.strokeOn === "boolean"
      ? o.strokeOn
        ? "stroke"
        : "none"
      : d.effect;
  return {
    font: typeof o.font === "string" && o.font ? o.font : d.font,
    size,
    textColor: hexColor(o.textColor, d.textColor),
    accentColor: hexColor(o.accentColor, d.accentColor),
    strokeColor: hexColor(o.strokeColor, d.strokeColor),
    shadowColor: hexColor(o.shadowColor, d.shadowColor),
    boxColor: hexColor(o.boxColor, d.boxColor),
    effect,
    strokeOn: effect === "stroke",
    uppercase: typeof o.uppercase === "boolean" ? o.uppercase : d.uppercase,
    bold: typeof o.bold === "boolean" ? o.bold : d.bold,
    align,
    x: Math.max(0.08, Math.min(0.92, Number(o.x) || d.x)),
    y: Math.max(0.06, Math.min(0.85, Number(o.y) || d.y)),
    scale: Math.max(0.45, Math.min(2.2, Number(o.scale) || d.scale)),
    rotate: Math.max(-40, Math.min(40, Number(o.rotate) || d.rotate)),
    motion: sanitizeMotion(o.motion, d.motion),
  };
}

/** Split textarea / stored lines; drop empties at ends, keep mid blanks as spacing. */
export function parseHookLines(title: string, lines?: string[] | null): string[] {
  if (Array.isArray(lines) && lines.some((l) => l.trim())) {
    return lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 5);
  }
  return title
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 5);
}

/** Compose eyebrow + headline rows for draw / preview (max 5). */
export function composeHookDisplayLines(
  kicker: string | undefined | null,
  title: string,
  lines?: string[] | null,
): string[] {
  const headline = parseHookLines(title, lines);
  const kick = String(kicker ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  if (!kick) return headline;
  const rest = headline.filter((l) => l.toLocaleLowerCase("en-US") !== kick.toLocaleLowerCase("en-US"));
  return [kick, ...rest].slice(0, 5);
}

export const HOOK_TEMPLATES: {
  id: HookTemplateId;
  label: string;
  hint: string;
  ref: string;
}[] = [
  {
    id: "caption",
    label: "Caption",
    hint: "Same as captions · sentence case · no highlight",
    ref: "Matches burn-in captions",
  },
  { id: "dual", label: "Hook + headline", hint: "Eyebrow over big title", ref: "BYQ / Shorts cold open" },
  { id: "bar", label: "Bar", hint: "Dark pill", ref: "classic short-form" },
  { id: "serifmix", label: "Serif punch", hint: "Sans lead + italic serif kick", ref: "Problem Strike / Cold Open" },
  { id: "slam", label: "Slam", hint: "Giant interrupt word", ref: "Pattern Interrupt WAIT" },
  { id: "redpunch", label: "Red punch", hint: "White context, red hero word", ref: "Kinetic collage" },
  { id: "stats", label: "Stats", hint: "Big number + context", ref: "6 reels / 8.5K$" },
  { id: "keyword", label: "Keyword CTA", hint: "Comment · quoted power word", ref: "Comment TEXT lead magnet" },
  { id: "impact", label: "Impact stack", hint: "Last line owns the frame", ref: "You need a strategy" },
  { id: "hormozi", label: "Hormozi", hint: "Box + yellow punch word", ref: "YouTube Shorts / Hormozi" },
  { id: "karaoke", label: "Karaoke", hint: "Word chips, last pops", ref: "TikTok karaoke" },
  { id: "marker", label: "Marker", hint: "Highlighter under punch", ref: "21st text-highlight" },
  { id: "strike", label: "Strike", hint: "Brush underline swipe", ref: "21st brush / CapCut" },
  { id: "badge", label: "Badge", hint: "Last word in a chip", ref: "BYQ text-rotate" },
  { id: "flip", label: "Flip", hint: "From → to flap", ref: "BYQ flip-word-reveal" },
  { id: "focus", label: "Focus", hint: "Corner brackets", ref: "BYQ focus-frame" },
  { id: "mask", label: "Mask", hint: "Giant knockout type", ref: "BYQ text-mask-zoom" },
  { id: "marquee", label: "Marquee", hint: "Stacked speed lines", ref: "BYQ kinetic wall" },
  { id: "wordmark", label: "Wordmark", hint: "Huge bare type", ref: "21st / BYQ" },
  { id: "shout", label: "Shout", hint: "Fills the width", ref: "Hormozi / punch" },
  { id: "stack", label: "Stack", hint: "Lines, last punches", ref: "BYQ flip / stack" },
  { id: "soft", label: "Soft", hint: "Calm stacked lines", ref: "BYQ scroll-text-reveal / Aura" },
  { id: "brutal", label: "Brutal", hint: "Hard white slug", ref: "21st tactile / Swiss" },
  { id: "outline", label: "Outline", hint: "Hollow stroked type", ref: "Dribbble type" },
  { id: "neon", label: "Neon", hint: "Accent glow stroke", ref: "21st neon" },
  { id: "glass", label: "Glass", hint: "Frosted card", ref: "Aura / BYQ" },
  { id: "ribbon", label: "Ribbon", hint: "Angled banner", ref: "Dribbble promo" },
  { id: "split", label: "Split", hint: "Two colour blocks", ref: "Dribbble editorial" },
  { id: "block", label: "Block", hint: "Full-bleed colour band", ref: "Aura band" },
  { id: "news", label: "Breaking", hint: "LIVE news banner", ref: "Dribbble / broadcast" },
  { id: "ticker", label: "Ticker", hint: "Top news strip", ref: "Dribbble ticker" },
  { id: "arrow", label: "Arrow hook", hint: "Type + down arrow", ref: "YouTube Shorts hook" },
  { id: "wait", label: "Wait for it", hint: "Countdown fill bar", ref: "Shorts suspense bar" },
  { id: "comment", label: "Comment", hint: "Reply sticker card", ref: "TikTok reply sticker" },
  { id: "stamp", label: "Stamp", hint: "Circular seal", ref: "21st spinning text" },
  { id: "poster", label: "Poster", hint: "Bottom editorial", ref: "21st hero-12" },
  { id: "lower", label: "Lower third", hint: "Broadcast nameplate", ref: "TV lower-third" },
];

/** One-tap look packs — applied on top of the active template. */
/**
 * Mirror the active caption look onto the hook so "Caption" template
 * reads as burn-in type (sentence case, same font / place / outline).
 */
export function captionStyleHookLook(from: {
  font?: string;
  size?: string;
  textColor?: string;
  strokeColor?: string;
  shadowColor?: string;
  effect?: string;
  uppercase?: boolean;
  bold?: boolean;
  x?: number;
  y?: number;
  scale?: number;
}): Partial<HookLook> {
  const size = HOOK_SIZES.some((s) => s.id === from.size)
    ? (from.size as HookSizeId)
    : "sm";
  const text = /^#[0-9A-Fa-f]{3,8}$/.test(String(from.textColor ?? ""))
    ? String(from.textColor)
    : "#FFFFFF";
  const effect: HookEffectId = isHookEffectId(from.effect) ? from.effect : "none";
  return {
    font: typeof from.font === "string" && from.font ? from.font : "sf",
    size,
    textColor: text,
    accentColor: text,
    strokeColor: /^#[0-9A-Fa-f]{3,8}$/.test(String(from.strokeColor ?? ""))
      ? String(from.strokeColor)
      : "#000000",
    shadowColor: /^#[0-9A-Fa-f]{3,8}$/.test(String(from.shadowColor ?? ""))
      ? String(from.shadowColor)
      : "#000000",
    effect,
    strokeOn: effect === "stroke",
    uppercase: false,
    bold: from.bold === true,
    align: "center",
    x: Math.max(0.08, Math.min(0.92, Number.isFinite(from.x) ? Number(from.x) : 0.5)),
    y: Math.max(0.12, Math.min(0.85, Number.isFinite(from.y) ? Number(from.y) : 0.38)),
    scale: Math.max(0.45, Math.min(2.2, Number.isFinite(from.scale) ? Number(from.scale) : 1)),
  };
}

export const HOOK_LOOK_PRESETS: {
  id: string;
  label: string;
  patch: Partial<HookLook>;
}[] = [
  {
    id: "caption",
    label: "Caption match",
    patch: {
      font: "sf",
      size: "sm",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      strokeColor: "#000000",
      shadowColor: "#000000",
      effect: "none",
      strokeOn: false,
      uppercase: false,
      bold: false,
      align: "center",
      x: 0.5,
      y: 0.38,
      scale: 1,
    },
  },
  {
    id: "punch",
    label: "Punch",
    patch: {
      font: "impact",
      size: "lg",
      textColor: "#FFFFFF",
      accentColor: "#A3FF12",
      uppercase: true,
      bold: true,
      scale: 1.05,
    },
  },
  {
    id: "clean",
    label: "Clean",
    patch: {
      font: "geist",
      size: "md",
      textColor: "#F6F3EC",
      accentColor: "#39E1FF",
      uppercase: false,
      bold: true,
      scale: 1,
    },
  },
  {
    id: "editorial",
    label: "Editorial",
    patch: {
      font: "didot",
      size: "lg",
      textColor: "#FFFFFF",
      accentColor: "#FF4D6D",
      uppercase: false,
      bold: true,
      scale: 1.1,
    },
  },
  {
    id: "marker",
    label: "Marker",
    patch: {
      font: "marker",
      size: "lg",
      textColor: "#FFE600",
      accentColor: "#FFE600",
      uppercase: true,
      bold: true,
      scale: 1.15,
    },
  },
  {
    id: "kinetic",
    label: "Kinetic",
    patch: {
      font: "impact",
      size: "lg",
      textColor: "#FFFFFF",
      accentColor: "#FF1E1E",
      uppercase: true,
      bold: true,
      scale: 1.12,
    },
  },
  {
    id: "serifedit",
    label: "Serif edit",
    patch: {
      font: "didot",
      size: "lg",
      textColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      uppercase: false,
      bold: true,
      scale: 1.05,
    },
  },
];

export function isHookTemplateId(v: unknown): v is HookTemplateId {
  return HOOK_TEMPLATES.some((t) => t.id === v);
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fitSize(text: string, base: number, maxWidth: number, min: number, charW: number): number {
  const est = Math.max(1, text.length) * charW;
  return Math.max(min, Math.min(base, Math.floor(maxWidth / est)));
}

/** Size chip only — used for font / box layout. */
function layoutMul(look: HookLook): number {
  return HOOK_SIZES.find((s) => s.id === look.size)?.base ?? 1;
}

/** Fit text, expanding max width + min size with layoutMul so S→XL stays visible. */
function fitHook(
  text: string,
  baseAtMd: number,
  maxWAtMd: number,
  minAtMd: number,
  charW: number,
  mul: number,
): number {
  const base = Math.round(baseAtMd * mul);
  const maxW = Math.min(OUT_W - 48, Math.round(maxWAtMd * Math.max(1, 0.92 + 0.28 * (mul - 1) + (mul > 1 ? (mul - 1) * 0.35 : 0))));
  const min = Math.max(18, Math.round(minAtMd * Math.max(0.85, mul * 0.92)));
  return fitSize(text, base, maxW, min, charW);
}

function anchorX(align: HookAlign, fallbackCenter: number): number {
  if (align === "left") return OUT_W * 0.08;
  if (align === "right") return OUT_W * 0.92;
  return fallbackCenter;
}

function textAnchor(align: HookAlign): string {
  return align === "left" ? "start" : align === "right" ? "end" : "middle";
}

/** Multi-line text block shared by several templates. */
/** Paint one hook text line with stroke / shadow / glow / box / bare. */
function paintHookLine(args: {
  x: number;
  y: number;
  size: number;
  text: string;
  fill: string;
  fontAttr: string;
  anchor: string;
  look: HookLook;
  fillOpacity?: number;
}): string {
  const { x, y, size, text, fill, fontAttr, anchor, look } = args;
  const op = args.fillOpacity ?? 1;
  const effect = look.effect ?? (look.strokeOn ? "stroke" : "none");
  const strokeCol = look.strokeColor || "#000000";
  const shadowCol = look.shadowColor || strokeCol || "#000000";
  const open = (extra: string, fillCol = fill, opacity = op) =>
    `<text x="${x}" y="${y}" ${fontAttr} font-size="${size}" fill="${fillCol}" fill-opacity="${opacity.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="central"${extra}>${esc(text)}</text>`;

  if (effect === "stroke") {
    return open(
      ` stroke="${strokeCol}" stroke-width="${Math.max(2, Math.round(size * 0.055))}" stroke-opacity="0.92" stroke-linejoin="round" paint-order="stroke fill"`,
    );
  }
  if (effect === "shadow" || effect === "glow") {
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
    const bloom = effect === "glow" ? look.accentColor || shadowCol : shadowCol;
    const layers = offsets
      .map(
        ([dx, dy]) =>
          `<g transform="translate(${dx} ${dy})" opacity="${effect === "glow" ? 0.55 : 0.78}">${open("", bloom, 1)}</g>`,
      )
      .join("");
    return `${layers}${open("")}`;
  }
  return open("");
}

function drawLinesBlock(args: {
  lines: string[];
  fontAttr: string;
  charW: number;
  color: string;
  align: HookAlign;
  baseSize: number;
  y0: number;
  maxW: number;
  stroke?: boolean;
  strokeColor?: string;
  staggerEnter?: number;
  look?: HookLook;
}): string {
  const { lines, fontAttr, charW, color, align, maxW } = args;
  const ax = anchorX(align, OUT_W / 2);
  const anchor = textAnchor(align);
  const look: HookLook = args.look
    ? args.look
    : {
        ...DEFAULT_HOOK_LOOK,
        strokeOn: args.stroke !== false,
        effect: args.stroke === false ? "none" : "stroke",
        strokeColor: args.strokeColor ?? "#000000",
      };
  const sizes = lines.map((line) =>
    fitSize(line, args.baseSize, maxW, Math.round(args.baseSize * 0.45), charW),
  );
  const gap = Math.round((sizes[0] ?? args.baseSize) * 1.15);
  const boxParts: string[] = [];
  if (look.effect === "box" && lines.length) {
    const longest = lines.reduce((a, b) => (a.length > b.length ? a : b), "");
    const size = sizes[0] ?? args.baseSize;
    const boxW = Math.min(
      OUT_W - 80,
      Math.round(longest.length * size * charW + size * 1.1),
    );
    const boxH = Math.round(size * 1.35 + (lines.length - 1) * gap);
    const bx =
      align === "left" ? ax - size * 0.2 : align === "right" ? ax - boxW + size * 0.2 : ax - boxW / 2;
    const by = args.y0 - boxH / 2;
    boxParts.push(
      `<rect x="${bx}" y="${by}" width="${boxW}" height="${boxH}" rx="${Math.round(boxH / 2)}" fill="${look.boxColor || "#0B0B0B"}" fill-opacity="0.72"/>`,
    );
  }
  const textParts = lines
    .map((line, i) => {
      const size = sizes[i] ?? args.baseSize;
      const y = args.y0 + i * gap;
      const op =
        args.staggerEnter != null
          ? Math.min(1, Math.max(0.55, args.staggerEnter * lines.length - i))
          : 1;
      return paintHookLine({
        x: ax,
        y,
        size,
        text: line,
        fill: color,
        fontAttr,
        anchor,
        look,
        fillOpacity: op,
      });
    })
    .join("");
  return `${boxParts.join("")}${textParts}`;
}


const SERIF_ITALIC =
  `font-family="Georgia, 'Times New Roman', Times, serif" font-style="italic" font-weight="700"`;

/** Last 1–2 words as punch; rest as lead. */
function splitPunch(words: string[], preferTwo = false): { lead: string; punch: string } {
  if (!words.length) return { lead: "", punch: "" };
  if (words.length === 1) return { lead: "", punch: words[0]! };
  const n = preferTwo && words.length >= 3 ? 2 : 1;
  return {
    lead: words.slice(0, -n).join(" "),
    punch: words.slice(-n).join(" "),
  };
}

/** SVG fragment for the opening hook (same path for live preview + export). */
export function drawHookSvg(args: {
  text: string;
  lines?: string[];
  template: HookTemplateId;
  fontAttr: string;
  charW: number;
  look?: HookLook;
  /** 0–1 enter / exit clocks. */
  enter?: number;
  exit?: number;
}): string {
  const W = OUT_W;
  const H = OUT_H;
  const look = args.look ?? DEFAULT_HOOK_LOOK;
  const lines = parseHookLines(args.text, args.lines);
  if (!lines.length) return "";
  const cased = look.uppercase
    ? lines.map((l) => l.toLocaleUpperCase("en-US"))
    : lines;
  const text = cased.join(" ");
  const accent = look.accentColor;
  const color = look.textColor;
  const strokeCol = look.strokeColor;
  const boxCol = look.boxColor;
  const effect = look.effect ?? (look.strokeOn ? "stroke" : "none");
  const strokeAttr = (size: number, mul = 0.055) =>
    effect === "stroke"
      ? ` stroke="${strokeCol}" stroke-width="${Math.max(2, Math.round(size * mul))}" stroke-opacity="0.92" stroke-linejoin="round" paint-order="stroke fill"`
      : "";
  const FONT = args.fontAttr;
  const charW = args.charW;
  const mul = layoutMul(look);
  const visualScale = Math.max(0.45, Math.min(2.2, look.scale));
  const align = look.align;
  const parts: string[] = [];
  const yBase = Math.round(H * look.y);

  switch (args.template) {
    case "caption": {
      // Burn-in twin: stacked sentence-case lines, one fill, no karaoke punch.
      const longest = cased.reduce((a, b) => (a.length > b.length ? a : b), "");
      // Match CAPTION_SIZES captions scale (sm 72 → xl 140) via layoutMul.
      const preferred = Math.round(72 * mul);
      const maxW = W - 140;
      let size = preferred;
      const naturalW = Math.max(1, longest.length) * preferred * charW;
      if (naturalW > maxW) {
        size = fitSize(longest, preferred, maxW, Math.round(preferred * 0.62), charW);
      }
      const gap = Math.round(size * 1.15);
      const y0 = (yBase || Math.round(H * 0.38)) - ((cased.length - 1) * gap) / 2;
      parts.push(
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          align,
          baseSize: size,
          y0,
          maxW,
          look,
        }),
      );
      break;
    }
    case "wordmark": {
      parts.push(
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          align,
          baseSize: Math.round(110 * mul),
          y0: yBase || 280,
          maxW: W - 120,
          look,
        }),
      );
      break;
    }
    case "focus": {
      const line = cased.join(" ");
      const size = fitHook(line, 78, W - 220, 42, charW, mul);
      const boxW = Math.min(W - 140, Math.round(line.length * size * charW + 48));
      const boxH = Math.round(size * 1.5) + (cased.length - 1) * Math.round(size * 1.1);
      const x = (W - boxW) / 2;
      const y = yBase || 200;
      const arm = 28;
      parts.push(
        `<g stroke="${accent}" stroke-width="5" stroke-linecap="square" fill="none">` +
          `<path d="M${x} ${y + arm} V${y} H${x + arm}"/>` +
          `<path d="M${x + boxW - arm} ${y} H${x + boxW} V${y + arm}"/>` +
          `<path d="M${x} ${y + boxH - arm} V${y + boxH} H${x + arm}"/>` +
          `<path d="M${x + boxW - arm} ${y + boxH} H${x + boxW} V${y + boxH - arm}"/>` +
          `</g>`,
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          look,
          align: "center",
          baseSize: size,
          y0: y + boxH / 2 - ((cased.length - 1) * size * 1.1) / 2,
          maxW: boxW - 40,
                  }),
      );
      break;
    }
    case "stack": {
      const stackLines =
        cased.length >= 2
          ? cased
          : (() => {
              const words = text.split(/\s+/).filter(Boolean);
              if (words.length < 2) return [text];
              const mid = Math.ceil(words.length / 2);
              return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
            })();
      stackLines.forEach((line, i) => {
        const last = i === stackLines.length - 1;
        const size = fitHook(
          line,
          last ? 84 : 56,
          W - (last ? 140 : 160),
          last ? 44 : 36,
          charW,
          mul,
        );
        const y = (yBase || 200) + i * Math.round(size * 1.2);
        parts.push(
          paintHookLine({
            x: W / 2,
            y,
            size,
            text: line,
            fill: color,
            fontAttr: FONT,
            anchor: "middle",
            look,
          }),
        );
      });
      break;
    }
    case "badge": {
      if (cased.length > 1) {
        const head = cased.slice(0, -1).join(" ");
        const punch = cased[cased.length - 1]!;
        const size = fitHook(`${head} ${punch}`, 70, W - 160, 40, charW, mul);
        const headW = Math.round(head.length * size * charW);
        const punchW = Math.round(punch.length * size * charW + 36);
        const total = headW + size * 0.35 + punchW;
        const x0 = (W - total) / 2;
        const y = yBase || 240;
        const bh = Math.round(size * 1.25);
        parts.push(
          `<text x="${x0}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="start" dominant-baseline="central">${esc(head)}</text>`,
          `<rect x="${x0 + headW + size * 0.35}" y="${y - bh / 2}" width="${punchW}" height="${bh}" rx="${Math.round(bh * 0.22)}" fill="${accent}"/>`,
          `<text x="${x0 + headW + size * 0.35 + punchW / 2}" y="${y}" ${FONT} font-size="${size}" fill="${boxCol}" text-anchor="middle" dominant-baseline="central">${esc(punch)}</text>`,
        );
      } else {
        const words = text.split(/\s+/).filter(Boolean);
        const head = words.slice(0, -1).join(" ");
        const punch = words[words.length - 1] ?? text;
        const size = fitHook(text, 70, W - 160, 40, charW, mul);
        const headW = head ? Math.round(head.length * size * charW) : 0;
        const punchW = Math.round(punch.length * size * charW + 36);
        const total = headW + (head ? size * 0.35 : 0) + punchW;
        const x0 = (W - total) / 2;
        const y = yBase || 240;
        const bh = Math.round(size * 1.25);
        if (head) {
          parts.push(
            `<text x="${x0}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="start" dominant-baseline="central">${esc(head)}</text>`,
          );
        }
        const bx = x0 + headW + (head ? size * 0.35 : 0);
        parts.push(
          `<rect x="${bx}" y="${y - bh / 2}" width="${punchW}" height="${bh}" rx="${Math.round(bh * 0.22)}" fill="${accent}"/>`,
          `<text x="${bx + punchW / 2}" y="${y}" ${FONT} font-size="${size}" fill="${boxCol}" text-anchor="middle" dominant-baseline="central">${esc(punch)}</text>`,
        );
      }
      break;
    }
    case "glass": {
      const longest = cased.reduce((a, b) => (a.length > b.length ? a : b), "");
      const size = fitHook(longest, 58, W - 220, 34, charW, mul);
      const boxW = Math.min(
        W - 120,
        Math.max(...cased.map((l) => Math.round(l.length * size * charW))) + 100,
      );
      const boxH = Math.round(size * 1.35 * cased.length + size * 0.6);
      const x = (W - boxW) / 2;
      const y = yBase || 180;
      parts.push(
        `<rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="28" fill="#FFFFFF" fill-opacity="0.14"/>`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${boxW - 3}" height="${boxH - 3}" rx="26.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="2"/>`,
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          look,
          align: "center",
          baseSize: size,
          y0: y + boxH / 2 - ((cased.length - 1) * size * 1.15) / 2,
          maxW: boxW - 60,
                  }),
      );
      break;
    }
    case "ticker": {
      const size = fitHook(cased.join(" · "), 42, W - 100, 28, charW, mul);
      const barH = Math.max(92, 48 + cased.length * Math.round(size * 1.05));
      parts.push(
        `<rect x="0" y="0" width="${W}" height="${barH}" fill="${boxCol}"/>`,
        `<rect x="0" y="${barH - 6}" width="${W}" height="6" fill="${accent}"/>`,
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          look,
          align: "left",
          baseSize: size,
          y0: 36,
          maxW: W - 100,
                  }),
      );
      break;
    }
    case "poster": {
      parts.push(
        `<defs><linearGradient id="hookFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.72"/></linearGradient></defs>`,
        `<rect x="0" y="${H * 0.55}" width="${W}" height="${H * 0.45}" fill="url(#hookFade)"/>`,
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          look,
          align: align === "center" ? "left" : align,
          baseSize: Math.round(64 * mul),
          y0: Math.round(H * Math.max(0.62, look.y)),
          maxW: W * 0.72,
                  }),
      );
      break;
    }
    case "outline": {
      cased.forEach((line, i) => {
        const size = fitHook(line, 100, W - 100, 44, charW, mul);
        const y = (yBase || 260) + i * Math.round(size * 1.2);
        const ax = anchorX(align, W / 2);
        parts.push(
          `<text x="${ax}" y="${y}" ${FONT} font-size="${size}" fill="none" stroke="${color}" stroke-width="${Math.max(4, Math.round(size * 0.06))}" stroke-linejoin="round" text-anchor="${textAnchor(align)}" dominant-baseline="central">${esc(line)}</text>`,
        );
      });
      break;
    }
    case "neon": {
      cased.forEach((line, i) => {
        const size = fitHook(line, 88, W - 120, 40, charW, mul);
        const y = (yBase || 250) + i * Math.round(size * 1.2);
        const ax = anchorX(align, W / 2);
        const sw = Math.max(8, Math.round(size * 0.12));
        parts.push(
          `<text x="${ax}" y="${y}" ${FONT} font-size="${size}" fill="none" stroke="${accent}" stroke-width="${sw}" stroke-opacity="0.55" stroke-linejoin="round" text-anchor="${textAnchor(align)}" dominant-baseline="central">${esc(line)}</text>`,
          `<text x="${ax}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="${textAnchor(align)}" dominant-baseline="central">${esc(line)}</text>`,
        );
      });
      break;
    }
    case "shout": {
      const line = cased.join(" ");
      const size = fitHook(line, 140, W - 64, 56, charW, mul);
      parts.push(
        `<text x="${W / 2}" y="${yBase || 280}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(size, 0.09)}>${esc(line)}</text>`,
      );
      break;
    }
    case "ribbon": {
      const line = cased.join(" ");
      const size = fitHook(line, 64, W - 200, 36, charW, mul);
      const boxW = Math.min(W - 80, Math.round(line.length * size * charW + 100));
      const boxH = Math.round(size * 1.7);
      const y = yBase || 240;
      const x = (W - boxW) / 2;
      parts.push(
        `<g transform="rotate(-4 ${W / 2} ${y})">` +
          `<rect x="${x}" y="${y - boxH / 2}" width="${boxW}" height="${boxH}" fill="${accent}"/>` +
          `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${boxCol}" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>` +
          `</g>`,
      );
      break;
    }
    case "dual": {
      // Eyebrow (hook) over stacked headline — clear hierarchy, short-form cold open.
      const kicker = cased[0] ?? text;
      const headLines = cased.length > 1 ? cased.slice(1) : [];
      const sizeK = fitHook(kicker, 28, W - 200, 18, charW, mul * 0.92);
      const y = yBase || 200;
      const ax = anchorX(align, W / 2);
      const anc = textAnchor(align);
      const ruleW = Math.min(
        W - 160,
        Math.max(72, Math.round(kicker.length * sizeK * charW * 0.55)),
      );
      const ruleX =
        align === "left" ? ax : align === "right" ? ax - ruleW : ax - ruleW / 2;
      parts.push(
        `<text x="${ax}" y="${y}" ${FONT} font-size="${sizeK}" fill="${accent}" letter-spacing="0.18em" text-anchor="${anc}" dominant-baseline="central">${esc(kicker)}</text>`,
        `<rect x="${ruleX}" y="${y + Math.round(sizeK * 0.72)}" width="${ruleW}" height="3" rx="1.5" fill="${accent}" fill-opacity="0.85"/>`,
      );
      if (headLines.length) {
        const longest = headLines.reduce((a, b) => (a.length > b.length ? a : b), "");
        const sizeH = fitHook(longest, 82, W - 100, 42, charW, mul);
        const gap = Math.round(sizeK * 1.55 + 18);
        headLines.forEach((line, i) => {
          const size = fitHook(line, 82, W - 100, 42, charW, mul);
          const yy = y + gap + i * Math.round(sizeH * 1.12);
          parts.push(
            paintHookLine({
              x: ax,
              y: yy,
              size,
              text: line,
              fill: color,
              fontAttr: FONT,
              anchor: anc,
              look,
            }),
          );
        });
      }
      break;
    }
    case "split": {
      const a = cased[0] ?? text;
      const b = cased[1] ?? "";
      const size = fitHook(a.length >= b.length ? a : b || a, 56, W / 2 - 60, 32, charW, mul);
      const y = yBase || 230;
      const h = Math.round(size * 2.2);
      parts.push(
        `<rect x="40" y="${y - h / 2}" width="${(W - 100) / 2}" height="${h}" rx="18" fill="${boxCol}"/>`,
        `<rect x="${40 + (W - 100) / 2 + 20}" y="${y - h / 2}" width="${(W - 100) / 2}" height="${h}" rx="18" fill="${accent}"/>`,
        `<text x="${40 + (W - 100) / 4}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central">${esc(a)}</text>`,
      );
      if (b) {
        parts.push(
          `<text x="${40 + (W - 100) / 2 + 20 + (W - 100) / 4}" y="${y}" ${FONT} font-size="${size}" fill="${boxCol}" text-anchor="middle" dominant-baseline="central">${esc(b)}</text>`,
        );
      }
      break;
    }
    case "block": {
      const bandH = Math.max(140, Math.round(120 * mul * Math.min(3, cased.length)));
      const y = Math.max(80, (yBase || 200) - bandH / 2);
      parts.push(
        `<rect x="0" y="${y}" width="${W}" height="${bandH}" fill="${accent}"/>`,
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color: "#0B0B0B",
          align,
          baseSize: Math.round(64 * mul),
          y0: y + bandH / 2 - ((cased.length - 1) * 70) / 2,
          maxW: W - 100,
          stroke: false,
        }),
      );
      break;
    }
    case "lower": {
      const name = cased[0] ?? text;
      const sub = cased.slice(1).join(" · ");
      const y = Math.round(H * Math.max(0.72, look.y < 0.5 ? 0.78 : look.y));
      const size = fitHook(name, 48, W - 160, 28, charW, mul);
      parts.push(
        `<rect x="48" y="${y - 56}" width="10" height="${sub ? 100 : 72}" fill="${accent}"/>`,
        `<rect x="58" y="${y - 56}" width="${Math.min(W - 120, Math.round(name.length * size * charW + 80))}" height="${sub ? 100 : 72}" fill="${boxCol}" fill-opacity="0.82"/>`,
        `<text x="78" y="${y - (sub ? 18 : 20)}" ${FONT} font-size="${size}" fill="${color}" text-anchor="start" dominant-baseline="central">${esc(name)}</text>`,
      );
      if (sub) {
        parts.push(
          `<text x="78" y="${y + 22}" ${FONT} font-size="${Math.round(size * 0.55)}" fill="${color}" fill-opacity="0.7" text-anchor="start" dominant-baseline="central">${esc(sub)}</text>`,
        );
      }
      break;
    }

    case "marker": {
      const lead = cased.length > 1 ? cased.slice(0, -1).join(" ") : "";
      const punch = cased[cased.length - 1] ?? text;
      const size = fitHook(`${lead} ${punch}`.trim(), 64, W - 140, 36, charW, mul);
      const y = yBase || 240;
      const punchW = Math.round(punch.length * size * charW + 24);
      const leadW = lead ? Math.round(lead.length * size * charW + size * 0.35) : 0;
      const total = leadW + punchW;
      const x0 = (W - total) / 2;
      if (lead) {
        parts.push(
          `<text x="${x0}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="start" dominant-baseline="central" ${strokeAttr(size, 0.07)}>${esc(lead)}</text>`,
        );
      }
      const px = x0 + leadW;
      parts.push(
        `<rect x="${px - 6}" y="${y + size * 0.28}" width="${punchW + 12}" height="${Math.round(size * 0.42)}" rx="6" fill="${accent}" fill-opacity="0.92"/>`,
        `<text x="${px + punchW / 2}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(size, 0.07)}>${esc(punch)}</text>`,
      );
      break;
    }
    case "hormozi": {
      const words = text.split(/\s+/).filter(Boolean);
      const punch = words[words.length - 1] ?? text;
      const head = words.slice(0, -1).join(" ");
      const line = head ? `${head} ${punch}` : punch;
      const size = fitHook(line, 68, W - 160, 38, charW, mul);
      const padX = 36;
      const boxW = Math.min(W - 80, Math.round(line.length * size * charW + padX * 2));
      const boxH = Math.round(size * 1.55);
      const y = yBase || 250;
      const x = (W - boxW) / 2;
      parts.push(`<rect x="${x}" y="${y - boxH / 2}" width="${boxW}" height="${boxH}" rx="14" fill="${boxCol}" fill-opacity="0.9"/>`);
      if (head) {
        const headW = Math.round(head.length * size * charW);
        parts.push(
          `<text x="${x + padX}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="start" dominant-baseline="central">${esc(head)}</text>`,
          `<text x="${x + padX + headW + size * 0.28}" y="${y}" ${FONT} font-size="${size}" fill="${accent}" text-anchor="start" dominant-baseline="central">${esc(punch)}</text>`,
        );
      } else {
        parts.push(
          `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${accent}" text-anchor="middle" dominant-baseline="central">${esc(punch)}</text>`,
        );
      }
      break;
    }
    case "karaoke": {
      const words = (cased.length > 1 ? cased : text.split(/\s+/).filter(Boolean)).slice(0, 6);
      const size = fitHook(words.join(" "), 52, W - 120, 30, charW, mul);
      const y = yBase || 250;
      const gap = Math.round(size * 0.28);
      const chips = words.map((w, i) => {
        const last = i === words.length - 1;
        const tw = Math.round(w.length * size * charW + size * 0.7);
        return { w, tw, last };
      });
      const total = chips.reduce((s, c) => s + c.tw, 0) + gap * Math.max(0, chips.length - 1);
      let x = (W - total) / 2;
      chips.forEach((c) => {
        const bh = Math.round(size * 1.35);
        parts.push(
          `<rect x="${x}" y="${y - bh / 2}" width="${c.tw}" height="${bh}" rx="${Math.round(bh * 0.28)}" fill="${c.last ? accent : "#0B0B0B"}" fill-opacity="${c.last ? 1 : 0.78}"/>`,
          `<text x="${x + c.tw / 2}" y="${y}" ${FONT} font-size="${size}" fill="${c.last ? "#0B0B0B" : color}" text-anchor="middle" dominant-baseline="central">${esc(c.w)}</text>`,
        );
        x += c.tw + gap;
      });
      break;
    }
    case "flip": {
      const from = cased[0] ?? text;
      const to = cased[1] ?? (cased[0] ?? text);
      const size = fitHook(from.length >= to.length ? from : to, 72, W - 160, 40, charW, mul);
      const y = yBase || 240;
      const flapH = Math.round(size * 1.15);
      const flapW = Math.min(W - 120, Math.max(Math.round(from.length * size * charW), Math.round(to.length * size * charW)) + 48);
      const x = (W - flapW) / 2;
      parts.push(
        `<rect x="${x}" y="${y - flapH - 8}" width="${flapW}" height="${flapH}" rx="10" fill="#1A1A1A"/>`,
        `<text x="${W / 2}" y="${y - flapH / 2 - 8}" ${FONT} font-size="${Math.round(size * 0.72)}" fill="${color}" fill-opacity="0.45" text-anchor="middle" dominant-baseline="central">${esc(from)}</text>`,
        `<rect x="${x}" y="${y + 8}" width="${flapW}" height="${flapH}" rx="10" fill="${accent}"/>`,
        `<text x="${W / 2}" y="${y + 8 + flapH / 2}" ${FONT} font-size="${size}" fill="${boxCol}" text-anchor="middle" dominant-baseline="central">${esc(to)}</text>`,
      );
      break;
    }
    case "strike": {
      const line = cased.join(" ");
      const size = fitHook(line, 70, W - 140, 38, charW, mul);
      const y = yBase || 250;
      const tw = Math.round(line.length * size * charW);
      const x0 = (W - tw) / 2;
      parts.push(
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(size, 0.08)}>${esc(line)}</text>`,
        `<path d="M${x0 - 8} ${y + size * 0.42} Q${W / 2} ${y + size * 0.62} ${x0 + tw + 8} ${y + size * 0.38}" fill="none" stroke="${accent}" stroke-width="${Math.max(10, Math.round(size * 0.22))}" stroke-linecap="round"/>`,
      );
      break;
    }
    case "brutal": {
      const line = cased.join(" ");
      const size = fitHook(line, 64, W - 120, 36, charW, mul);
      const boxW = Math.min(W - 64, Math.round(line.length * size * charW + 64));
      const boxH = Math.round(size * 1.5);
      const y = yBase || 250;
      const x = (W - boxW) / 2;
      parts.push(
        `<rect x="${x}" y="${y - boxH / 2}" width="${boxW}" height="${boxH}" fill="${color}"/>`,
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${boxCol}" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>`,
      );
      break;
    }
    case "soft": {
      parts.push(
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          look,
          align,
          baseSize: Math.round(54 * mul),
          y0: yBase || 260,
          maxW: W - 160,
                    staggerEnter: args.enter ?? 1,
        }),
      );
      break;
    }
    case "news": {
      const line = cased.join(" ");
      const size = fitHook(line, 46, W - 280, 28, charW, mul);
      const barH = Math.max(110, Math.round(size * 2.2));
      const y = Math.max(40, (yBase || 120) - 40);
      parts.push(
        `<rect x="0" y="${y}" width="${W}" height="${barH}" fill="${boxCol}"/>`,
        `<rect x="24" y="${y + barH / 2 - 22}" width="86" height="44" rx="8" fill="#E11D48"/>`,
        `<text x="67" y="${y + barH / 2}" ${FONT} font-size="22" fill="#FFFFFF" text-anchor="middle" dominant-baseline="central">LIVE</text>`,
        `<text x="130" y="${y + barH / 2}" ${FONT} font-size="${size}" fill="${color}" text-anchor="start" dominant-baseline="central">${esc(line)}</text>`,
        `<rect x="0" y="${y + barH - 5}" width="${W}" height="5" fill="${accent}"/>`,
      );
      break;
    }
    case "arrow": {
      const line = cased.join(" ");
      const size = fitHook(line, 64, W - 140, 36, charW, mul);
      const y = yBase || 220;
      parts.push(
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(size, 0.08)}>${esc(line)}</text>`,
        `<path d="M${W / 2 - 28} ${y + size * 0.85} L${W / 2} ${y + size * 1.35} L${W / 2 + 28} ${y + size * 0.85}" fill="${accent}"/>`,
      );
      break;
    }
    case "wait": {
      const line = cased[0] ?? "WAIT FOR IT";
      const size = fitHook(line, 48, W - 160, 28, charW, mul);
      const y = yBase || 240;
      const barW = Math.min(W - 160, 640);
      const fill = Math.max(0.12, Math.min(1, args.enter ?? 0.72));
      parts.push(
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>`,
        `<rect x="${(W - barW) / 2}" y="${y + size * 0.9}" width="${barW}" height="14" rx="7" fill="#FFFFFF" fill-opacity="0.18"/>`,
        `<rect x="${(W - barW) / 2}" y="${y + size * 0.9}" width="${Math.round(barW * fill)}" height="14" rx="7" fill="${accent}"/>`,
      );
      break;
    }
    case "comment": {
      const who = cased[0] ?? "@viewer";
      const body = cased.slice(1).join(" ") || text;
      const size = fitHook(body, 40, W - 220, 26, charW, mul);
      const boxW = Math.min(W - 100, Math.max(420, Math.round(body.length * size * charW + 100)));
      const boxH = Math.round(size * 3.2);
      const y = yBase || 220;
      const x = (W - boxW) / 2;
      parts.push(
        `<rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="22" fill="#FFFFFF"/>`,
        `<circle cx="${x + 42}" cy="${y + 42}" r="22" fill="${accent}"/>`,
        `<text x="${x + 78}" y="${y + 36}" ${FONT} font-size="${Math.round(size * 0.85)}" fill="${boxCol}" text-anchor="start" dominant-baseline="central">${esc(who)}</text>`,
        `<text x="${x + 42}" y="${y + boxH / 2 + 18}" ${FONT} font-size="${size}" fill="#222" text-anchor="start" dominant-baseline="central">${esc(body.slice(0, 48))}</text>`,
      );
      break;
    }
    case "stamp": {
      const line = (cased[0] ?? text).slice(0, 18);
      const ring = cased.slice(1).join(" · ") || "WATCH · SHARE · SAVE";
      const y = yBase || 280;
      const r = Math.round(150 * Math.min(1.35, mul));
      parts.push(
        `<circle cx="${W / 2}" cy="${y}" r="${r}" fill="none" stroke="${accent}" stroke-width="10"/>`,
        `<circle cx="${W / 2}" cy="${y}" r="${r - 28}" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="3"/>`,
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${fitHook(line, 42, r * 1.4, 22, charW, mul)}" fill="${color}" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>`,
        `<text x="${W / 2}" y="${y + r - 18}" ${FONT} font-size="18" fill="${accent}" text-anchor="middle" dominant-baseline="central">${esc(ring.slice(0, 36))}</text>`,
      );
      break;
    }
    case "marquee": {
      const rows = cased.length >= 3 ? cased : [text, text, text, ...(cased.length ? cased : [])].slice(0, 5);
      const size = fitHook(rows.reduce((a, b) => (a.length > b.length ? a : b), ""), 44, W + 200, 26, charW, mul);
      const y0 = yBase || 180;
      rows.forEach((row, i) => {
        const accentRow = i === Math.floor(rows.length / 2);
        const shift = ((i % 2 === 0 ? -1 : 1) * 40) % 80;
        parts.push(
          `<text x="${W / 2 + shift}" y="${y0 + i * Math.round(size * 1.15)}" ${FONT} font-size="${size}" fill="${accentRow ? accent : color}" fill-opacity="${accentRow ? 1 : 0.35}" text-anchor="middle" dominant-baseline="central">${esc(row.toLocaleUpperCase("en-US"))}</text>`,
        );
      });
      break;
    }
    case "mask": {
      const line = (cased[0] ?? text).slice(0, 12);
      const size = fitHook(line, 140, W - 60, 64, charW, mul);
      const y = yBase || 280;
      parts.push(
        `<rect x="40" y="${y - size * 0.7}" width="${W - 80}" height="${Math.round(size * 1.4)}" rx="8" fill="${accent}" fill-opacity="0.22"/>`,
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="none" stroke="${color}" stroke-width="${Math.max(6, Math.round(size * 0.05))}" stroke-linejoin="round" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>`,
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${accent}" fill-opacity="0.35" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>`,
      );
      break;
    }

    case "serifmix": {
      // Problem Strike / Cold Open — sans lead, italic serif kick.
      const words = text.split(/\s+/).filter(Boolean);
      const { lead, punch } = splitPunch(words, true);
      const y = yBase || 250;
      const stroke = (sz: number) => strokeAttr(sz, 0.055);
      if (!lead) {
        const size = fitHook(punch, 92, W - 100, 48, 0.52, mul);
        parts.push(
          `<text x="${W / 2}" y="${y}" ${SERIF_ITALIC} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central"${stroke(size)}>${esc(punch)}</text>`,
        );
        break;
      }
      // Stack when the line would crowd; otherwise inline.
      const sizeL = fitHook(lead, 52, W - 120, 30, charW, mul);
      const sizeP = fitHook(punch, 70, W - 120, 38, 0.52, mul);
      const inlineW =
        Math.round(lead.length * sizeL * charW) + Math.round(sizeL * 0.3) + Math.round(punch.length * sizeP * 0.52);
      if (inlineW > W - 100 || lead.length > 22) {
        parts.push(
          `<text x="${W / 2}" y="${y - sizeP * 0.55}" ${FONT} font-size="${sizeL}" fill="${color}" text-anchor="middle" dominant-baseline="central"${stroke(sizeL)}>${esc(lead)}</text>`,
          `<text x="${W / 2}" y="${y + sizeP * 0.45}" ${SERIF_ITALIC} font-size="${sizeP}" fill="${color}" text-anchor="middle" dominant-baseline="central"${stroke(sizeP)}>${esc(punch)}</text>`,
        );
      } else {
        const leadW = Math.round(lead.length * sizeL * charW);
        const punchW = Math.round(punch.length * sizeP * 0.52);
        const gap = Math.round(sizeL * 0.28);
        const x0 = (W - (leadW + gap + punchW)) / 2;
        parts.push(
          `<text x="${x0}" y="${y}" ${FONT} font-size="${sizeL}" fill="${color}" text-anchor="start" dominant-baseline="central"${stroke(sizeL)}>${esc(lead)}</text>`,
          `<text x="${x0 + leadW + gap}" y="${y}" ${SERIF_ITALIC} font-size="${sizeP}" fill="${color}" text-anchor="start" dominant-baseline="central"${stroke(sizeP)}>${esc(punch)}</text>`,
        );
      }
      break;
    }
    case "slam": {
      // Pattern Interrupt — one decisive word, lower third.
      const line = (cased[0] ?? text).split(/\s+/)[0] ?? "WAIT";
      const size = fitHook(line, 168, W - 72, 84, charW, mul);
      const y = Math.round(H * Math.max(0.7, look.y < 0.5 ? 0.76 : look.y));
      parts.push(
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(size, 0.06)}>${esc(line)}</text>`,
      );
      break;
    }
    case "redpunch": {
      // Kinetic — small lead, one oversized accent punch (no glow clutter).
      const words = text.split(/\s+/).filter(Boolean);
      const { lead, punch } = splitPunch(words, false);
      const punchColor = accent === "#A3FF12" ? "#FF1E1E" : accent;
      const y = yBase || 300;
      if (lead) {
        const sizeL = fitHook(lead, 36, W - 180, 22, charW, mul);
        parts.push(
          `<text x="${W / 2}" y="${y - Math.round(sizeL * 2.1)}" ${FONT} font-size="${sizeL}" fill="${color}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(sizeL, 0.07)}>${esc(lead)}</text>`,
        );
      }
      const sizeP = fitHook(punch, 132, W - 80, 60, charW, mul);
      parts.push(
        `<text x="${W / 2}" y="${y}" ${FONT} font-size="${sizeP}" fill="${punchColor}" text-anchor="middle" dominant-baseline="central" ${strokeAttr(sizeP, 0.055)}>${esc(punch)}</text>`,
      );
      break;
    }
    case "stats": {
      // One number owns the frame; context stays quiet.
      const words = text.split(/\s+/).filter(Boolean);
      const numIdx = words.findIndex((w) => /\d/.test(w));
      const ni = numIdx >= 0 ? numIdx : 0;
      const num = words[ni] ?? text;
      const before = words.slice(0, ni).join(" ");
      const after = words.slice(ni + 1).join(" ");
      const numColor = accent === "#A3FF12" ? "#FF1E1E" : accent;
      const sizeN = fitHook(num, 148, W - 120, 68, charW, mul);
      const sizeS = fitHook((before || after || "").slice(0, 28) || " ", 32, W - 160, 20, charW, mul);
      const y = yBase || 310;
      if (before) {
        parts.push(
          paintHookLine({
            x: W / 2,
            y: y - sizeN * 0.72,
            size: sizeS,
            text: before,
            fill: color,
            fontAttr: FONT,
            anchor: "middle",
            look,
          }),
        );
      }
      parts.push(
        paintHookLine({
          x: W / 2,
          y,
          size: sizeN,
          text: num,
          fill: numColor,
          fontAttr: FONT,
          anchor: "middle",
          look,
        }),
      );
      if (after) {
        parts.push(
          paintHookLine({
            x: W / 2,
            y: y + sizeN * 0.68,
            size: sizeS,
            text: after,
            fill: color,
            fontAttr: FONT,
            anchor: "middle",
            look,
          }),
        );
      }
      break;
    }
    case "keyword": {
      // Comment "TEXT" — sans label, red italic keyword, quiet body.
      const label = (cased.length >= 2 ? cased[0]! : "Comment").slice(0, 18);
      const kw = (cased.length >= 2 ? cased[1]! : cased[0] ?? "TEXT").slice(0, 14);
      const body = cased.length > 2 ? cased.slice(2).join(" ") : "";
      const y = yBase || 340;
      const kwColor = accent === "#A3FF12" ? "#E10600" : accent;
      const sizeL = fitHook(label, 44, W - 200, 26, charW, mul);
      const sizeK = fitHook(kw, 108, W - 140, 56, 0.5, mul);
      parts.push(
        `<text x="${W / 2}" y="${y - sizeK * 0.78}" ${FONT} font-size="${sizeL}" fill="${color}" text-anchor="middle" dominant-baseline="central">${esc(label)}</text>`,
        `<text x="${W / 2}" y="${y}" ${SERIF_ITALIC} font-size="${sizeK}" fill="${kwColor}" text-anchor="middle" dominant-baseline="central">"${esc(kw)}"</text>`,
      );
      if (body) {
        const sizeB = fitHook(body, 26, W - 180, 16, charW * 0.92, mul);
        parts.push(
          `<text x="${W / 2}" y="${y + sizeK * 0.72}" ${FONT} font-size="${sizeB}" fill="${color}" fill-opacity="0.78" text-anchor="middle" dominant-baseline="central">${esc(body.slice(0, 52))}</text>`,
        );
      }
      break;
    }
    case "impact": {
      // Quiet lead lines, one hero line — no rainbow hierarchy.
      const stack =
        cased.length >= 2
          ? cased.slice(0, 3)
          : (() => {
              const words = text.split(/\s+/).filter(Boolean);
              if (words.length < 2) return [text];
              const mid = Math.max(1, words.length - 1);
              return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
            })();
      const y0 = yBase || 250;
      let y = y0;
      stack.forEach((line, i) => {
        const last = i === stack.length - 1;
        const size = fitHook(line, last ? 88 : 40, W - (last ? 90 : 180), last ? 46 : 24, charW, mul);
        y += i === 0 ? 0 : Math.round(size * (last ? 1.05 : 1.2));
        parts.push(
          paintHookLine({
            x: W / 2,
            y,
            size,
            text: line,
            fill: last ? accent : color,
            fontAttr: FONT,
            anchor: "middle",
            look,
          }),
        );
      });
      break;
    }
    case "bar":
    default: {
      const longest = cased.reduce((a, b) => (a.length > b.length ? a : b), "");
      const size = fitHook(longest, 72, W - 200, 40, charW, mul);
      const boxW = Math.min(
        W - 80,
        Math.max(...cased.map((l) => Math.round(l.length * size * charW))) + 80,
      );
      const boxH = Math.round(size * 1.25 * cased.length + size * 0.45);
      const y = yBase || 230;
      parts.push(
        `<rect x="${(W - boxW) / 2}" y="${y - boxH / 2}" width="${boxW}" height="${boxH}" rx="${Math.min(boxH / 2, 40)}" fill="${boxCol}" fill-opacity="0.88"/>`,
        drawLinesBlock({
          lines: cased,
          fontAttr: FONT,
          charW,
          color,
          strokeColor: strokeCol,
          stroke: effect === "stroke",
          look,
          align: "center",
          baseSize: size,
          y0: y - ((cased.length - 1) * size * 1.15) / 2,
          maxW: boxW - 48,
                  }),
      );
      break;
    }
  }

  const body = parts.join("");
  const enter = args.enter ?? 1;
  const exit = args.exit ?? 0;
  const pose = motionPose(enter, exit, look.motion.enter, look.motion.exit);
  if (pose.opacity <= 0.01) return "";
  // Move / scale / rotate around the hook anchor (preview = export).
  const cx = Math.round(OUT_W * Math.max(0.08, Math.min(0.92, look.x)));
  const cy = yBase || Math.round(OUT_H * look.y) || Math.round(OUT_H * 0.18);
  const dx = cx - OUT_W / 2;
  const s = pose.scale * visualScale;
  const rot = Number.isFinite(look.rotate) ? look.rotate : 0;
  const opacity = pose.opacity.toFixed(2);
  const tx = pose.tx.toFixed(1);
  const ty = pose.ty.toFixed(1);
  return (
    `<g opacity="${opacity}" transform="translate(${tx} ${ty})">` +
    `<g transform="translate(${dx} 0) translate(${OUT_W / 2} ${cy}) rotate(${rot.toFixed(2)}) scale(${s.toFixed(3)}) translate(${-OUT_W / 2} ${-cy})">${body}</g>` +
    `</g>`
  );
}
