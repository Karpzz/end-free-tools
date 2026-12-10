/**
 * Motion-graphic layers drawn as SVG. Each graphic is a pure function of its
 * animation clock (enter / fill / exit / age) so the live editor and the ffmpeg
 * export render identical frames.
 */

import {
  isMotionAnimId,
  motionPose,
  type MotionAnimId,
} from "@/lib/edit-motion";

export const G_W = 1080;
export const G_H = 1920;

export type PopupKind =
  | "stat"
  | "bars"
  | "meter"
  | "line"
  | "compare"
  | "tier"
  | "panel"
  | "checklist"
  | "chips"
  | "steps"
  | "prompt"
  | "cover"
  | "split"
  | "endcard"
  | "cta"
  | "art"
  | "underline"
  | "stack"
  | "orbit"
  | "card"
  | "burst"
  | "arrow"
  | "chip"
  | "badge"
  | "focus"
  | "glass"
  | "rotate"
  | "flip"
  | "wall"
  | "marker";

export const POPUP_KIND_META: {
  id: PopupKind;
  label: string;
  group: "Data" | "Lists" | "Type" | "Art" | "Stickers";
  hint: string;
}[] = [
  { id: "stat", label: "Stat", group: "Data", hint: "Big number that counts up" },
  { id: "bars", label: "Bar Chart", group: "Data", hint: "Labelled bars that grow" },
  { id: "meter", label: "Ring", group: "Data", hint: "Percent ring that fills" },
  { id: "line", label: "Line Chart", group: "Data", hint: "Trend line that draws on" },
  { id: "compare", label: "Before / After", group: "Data", hint: "Two sides with an arrow" },
  { id: "tier", label: "Tier Board", group: "Data", hint: "S–F ranking board that fills" },
  { id: "panel", label: "Explainer Panel", group: "Data", hint: "Full-width chart panel" },
  { id: "checklist", label: "Checklist", group: "Lists", hint: "Rows that tick in" },
  { id: "chips", label: "Tags", group: "Lists", hint: "Pills that pop in" },
  { id: "steps", label: "Steps", group: "Lists", hint: "Numbered path that fills" },
  { id: "prompt", label: "Typed Card", group: "Lists", hint: "Chat card that types out" },
  { id: "cover", label: "Carousel Cover", group: "Art", hint: "Bold cover that pops in" },
  { id: "split", label: "Split Panel", group: "Data", hint: "Chat + before/after top panel" },
  { id: "endcard", label: "End Card", group: "Stickers", hint: "Headline, pill, handle" },
  { id: "cta", label: "Follow / CTA", group: "Stickers", hint: "Follow card with button flip" },
  { id: "art", label: "Illustration", group: "Art", hint: "Custom drawn graphic" },
  { id: "underline", label: "Underline", group: "Type", hint: "Big word, growing underline · 21st kinetic" },
  { id: "stack", label: "Stack", group: "Type", hint: "Stacked lines · BYQ flip / reveal" },
  { id: "orbit", label: "Orbit", group: "Type", hint: "Ring with orbiting dots" },
  { id: "focus", label: "Focus Frame", group: "Type", hint: "BYQ focus-frame-text · brackets tour words" },
  { id: "glass", label: "Glass Card", group: "Type", hint: "Aura / BYQ glassmorphism card" },
  { id: "rotate", label: "Text Rotate", group: "Type", hint: "BYQ text-rotate · lime chip cycles words" },
  { id: "flip", label: "Flip Word", group: "Type", hint: "BYQ flip-word-reveal · split-flap scramble" },
  { id: "wall", label: "Type Wall", group: "Type", hint: "BYQ kinetic-type-wall · stacked marquees" },
  { id: "marker", label: "Marker", group: "Type", hint: "21st text-highlight · marker bar" },
  { id: "card", label: "Progress Card", group: "Data", hint: "Bars without numbers" },
  { id: "burst", label: "Burst", group: "Stickers", hint: "Star sticker · Dribbble badge" },
  { id: "arrow", label: "Arrow", group: "Stickers", hint: "Pointer label" },
  { id: "chip", label: "Pill", group: "Stickers", hint: "Small pill · BYQ badge gem" },
  { id: "badge", label: "Badge", group: "Stickers", hint: "Box label · BYQ text-rotate punch" },
];

export const POPUP_KINDS: PopupKind[] = POPUP_KIND_META.map((k) => k.id);

/** Kinds whose build-in animation needs time on screen to read. */
export const SLOW_KINDS = new Set<PopupKind>([
  "bars",
  "meter",
  "line",
  "compare",
  "tier",
  "panel",
  "checklist",
  "chips",
  "steps",
  "prompt",
  "cover",
  "split",
  "endcard",
  "cta",
  "art",
  "card",
  "orbit",
  "rotate",
  "flip",
  "wall",
  "focus",
  "marker",
  "glass",
]);

/** Tier letters and row colours (Faryal tier-list reel). */
export const TIER_LETTERS = ["S", "A", "B", "C", "D", "F"] as const;
export const TIER_COLORS: Record<(typeof TIER_LETTERS)[number], string> = {
  S: "#E5484D",
  A: "#F76B15",
  B: "#FFC53D",
  C: "#46A758",
  D: "#3E63DD",
  F: "#8E4EC6",
};

export type FramePopup = {
  kind: PopupKind;
  text: string;
  title: string;
  items: string[];
  values: number[];
  unit: string;
  svg: string;
  color: string;
  x: number;
  y: number;
  scale: number;
  /** 0..1 entrance clock. */
  enter: number;
  /** 0..1 build clock (bars grow, rows tick, lines draw). */
  fill: number;
  /** 0..1 exit clock. */
  exit: number;
  /** Seconds on screen, for typing / rotation. */
  age: number;
  /** Motion style ids (from edit-motion). */
  enterAnim?: string;
  exitAnim?: string;
};

export const ENTER_SEC = 0.36;
export const FILL_DELAY_SEC = 0.14;
export const FILL_SEC = 0.9;
export const EXIT_SEC = 0.2;
export const TYPE_CHARS_PER_SEC = 34;

const UI_FONT = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;
const UI_CW = 0.56;
const INK = "#0C0C10";

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeColor(c: string | undefined, fallback: string): string {
  const v = (c ?? "").trim();
  return /^#[0-9A-Fa-f]{3,8}$/.test(v) ? v : fallback;
}

const c01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut = (x: number) => 1 - (1 - c01(x)) ** 3;
const easeBack = (x: number, o = 1.5) => {
  const t = c01(x) - 1;
  return 1 + (o + 1) * t ** 3 + o * t ** 2;
};
const n1 = (n: number) => (Math.round(n * 10) / 10).toString();

function tw(text: string, size: number, cw = UI_CW): number {
  return Math.max(1, text.length) * size * cw;
}

function fit(text: string, base: number, maxW: number, min: number, cw = UI_CW): number {
  return Math.max(min, Math.min(base, Math.floor(maxW / (Math.max(1, text.length) * cw))));
}

function clip(text: string, max: number): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…` : t;
}

function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = clip(`${kept[maxLines - 1]} ${lines.slice(maxLines).join(" ")}`, maxChars);
    return kept;
  }
  return lines;
}

/** Local 0..1 progress for row `i` of `n`, staggered across the build clock. */
function stagger(fill: number, i: number, n: number): number {
  const step = Math.min(0.2, 0.62 / Math.max(1, n));
  const span = Math.max(0.2, 1 - step * (n - 1));
  return easeOut((fill - i * step) / span);
}

/** "$12,400" at p=0.5 → "$6,200". Non-numeric text is returned unchanged. */
export function countUp(text: string, p: number): string {
  const m = text.match(/^([^\d-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!m) return text;
  const raw = m[2]!;
  const target = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(target)) return text;
  const decimals = raw.includes(".") ? raw.split(".")[1]!.length : 0;
  const v = target * c01(p);
  let body = v.toFixed(decimals);
  if (raw.includes(",")) {
    const [int, dec] = body.split(".");
    body = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? `.${dec}` : "");
  }
  return `${m[1]}${body}${m[3]}`;
}

function percentFrom(p: FramePopup): number {
  if (p.values.length && Number.isFinite(p.values[0])) return c01(p.values[0]! / 100) * 100;
  const m = `${p.text} ${p.title}`.match(/(\d+(?:\.\d+)?)\s*%/);
  if (m) return c01(Number(m[1]) / 100) * 100;
  const any = p.text.match(/\d+(?:\.\d+)?/);
  if (any) return c01(Number(any[0]) / 100) * 100;
  return 75;
}

function listItems(p: FramePopup, max: number): string[] {
  if (p.items.length) return p.items.slice(0, max);
  const parts = p.text
    .split(/[|/·•,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (parts.length ? parts : [p.text]).slice(0, max);
}

/* ------------------------------------------------------------------ */
/* Illustration sanitizer                                              */
/* ------------------------------------------------------------------ */

const ART_TAGS = new Set([
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
]);

const ART_ATTRS = new Set([
  "d",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "points",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "fill-rule",
  "transform",
  "font-size",
  "font-weight",
  "text-anchor",
]);

/**
 * Reduce model-authored SVG to a safe, well-formed fragment of basic shapes
 * (no scripts, links, external refs, or defs). Returns "" when unusable.
 */
export function sanitizeArtSvg(raw: unknown): string {
  let s = String(raw ?? "").slice(0, 8000);
  if (!s.includes("<")) return "";
  s = s
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(/<![^>]*>/g, "")
    .replace(
      /<(script|style|foreignObject|defs|filter|mask|clipPath|pattern|linearGradient|radialGradient|metadata|title|desc)\b[\s\S]*?<\/\1\s*>/gi,
      "",
    );

  const out: string[] = [];
  const stack: string[] = [];
  const re = /<[^>]*>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const pushText = (t: string) => {
    if (!t.trim() || !stack.some((tag) => tag === "text" || tag === "tspan")) return;
    out.push(esc(t.replace(/&(amp|lt|gt|quot|apos);/g, " ")).slice(0, 60));
  };
  while ((m = re.exec(s))) {
    pushText(s.slice(last, m.index));
    last = m.index + m[0].length;
    const tag = m[0];
    const close = /^<\s*\//.test(tag);
    const name = (tag.match(/^<\s*\/?\s*([a-zA-Z][\w-]*)/)?.[1] ?? "").toLowerCase();
    if (!ART_TAGS.has(name)) continue;
    if (close) {
      if (stack[stack.length - 1] !== name) return "";
      stack.pop();
      out.push(`</${name}>`);
      continue;
    }
    const selfClose = /\/\s*>$/.test(tag);
    const attrs: string[] = [];
    const attrRe = /([a-zA-Z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(tag))) {
      const key = a[1]!.toLowerCase();
      const val = (a[2] ?? a[3] ?? "").trim();
      if (!ART_ATTRS.has(key)) continue;
      if (/url\(|javascript:|expression|[<>&]/i.test(val) || val.length > 2400) continue;
      attrs.push(`${key}="${esc(val)}"`);
    }
    out.push(`<${name}${attrs.length ? ` ${attrs.join(" ")}` : ""}${selfClose ? "/" : ""}>`);
    if (!selfClose) stack.push(name);
    if (out.length > 400) return "";
  }
  if (stack.length) return "";
  const joined = out.join("");
  return /<(path|rect|circle|ellipse|line|polyline|polygon)\b/.test(joined) ? joined : "";
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

/** `<defs>` needed by the graphics. Include once per SVG document. */
export const GRAPHIC_DEFS = `<defs><filter id="mgs" x="-25%" y="-25%" width="150%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="16"/><feOffset dy="14" result="b"/><feComponentTransfer><feFuncA type="linear" slope="0.5"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;

function glass(w: number, h: number, rx = 30): string {
  return (
    `<rect width="${w}" height="${h}" rx="${rx}" fill="${INK}" fill-opacity="0.93" filter="url(#mgs)"/>` +
    `<rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${rx}" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.5"/>`
  );
}

function paper(w: number, h: number, rx = 30): string {
  return `<rect width="${w}" height="${h}" rx="${rx}" fill="#FFFFFF" filter="url(#mgs)"/>`;
}

function txt(
  x: number,
  y: number,
  size: number,
  fill: string,
  content: string,
  extra = "",
  weight = 700,
): string {
  return `<text x="${n1(x)}" y="${n1(y)}" ${UI_FONT} font-weight="${weight}" font-size="${size}" fill="${fill}" dominant-baseline="central"${extra}>${esc(content)}</text>`;
}

function header(p: FramePopup, w: number, fallback: string): { svg: string; top: number } {
  const title = clip(p.title || fallback, 30);
  if (!title) return { svg: "", top: 34 };
  const size = fit(title, 28, w - 72, 20);
  return {
    svg:
      `<rect x="36" y="38" width="6" height="26" rx="3" fill="${p.color}"/>` +
      txt(54, 51, size, "#FFFFFF", title),
    top: 92,
  };
}

type Drawn = { w: number; h: number; body: string };

/* ------------------------------------------------------------------ */
/* Data graphics                                                       */
/* ------------------------------------------------------------------ */

function drawStat(p: FramePopup): Drawn {
  const label = clip(p.title, 28);
  const w = 460;
  const h = label ? 236 : 190;
  const value = countUp(clip(p.text, 12), easeOut(p.fill));
  const size = fit(p.text, 118, w - 72, 60);
  const numY = label ? 132 : 88;
  const barW = Math.max(10, (w - 72) * easeOut(p.fill));
  return {
    w,
    h,
    body:
      glass(w, h) +
      (label
        ? txt(36, 50, fit(label, 24, w - 72, 18), "#FFFFFF", label.toUpperCase(), ` fill-opacity="0.62" letter-spacing="1.5"`, 600)
        : "") +
      txt(36, numY, size, p.color, value, "", 800) +
      `<rect x="36" y="${h - 40}" width="${w - 72}" height="8" rx="4" fill="#FFFFFF" fill-opacity="0.1"/>` +
      `<rect x="36" y="${h - 40}" width="${n1(barW)}" height="8" rx="4" fill="${p.color}"/>`,
  };
}

function drawBars(p: FramePopup, showNumbers: boolean): Drawn {
  const labels = listItems(p, 4);
  const n = labels.length;
  const hasValues = showNumbers && p.values.length >= n && n > 0;
  const values = hasValues ? p.values.slice(0, n) : labels.map((_, i) => [100, 72, 50, 34][i] ?? 30);
  const max = Math.max(1, ...values.map((v) => Math.abs(v)));
  const w = 500;
  const head = header(p, w, hasValues ? "" : p.items.length ? p.text : "");
  const rowH = 64;
  const h = head.top + n * rowH + 16;
  const track = w - 72;
  const rows = labels
    .map((label, i) => {
      const prog = stagger(p.fill, i, n);
      const y = head.top + i * rowH;
      const bw = Math.max(8, track * (Math.abs(values[i]!) / max) * prog);
      const valueText = hasValues ? `${countUp(String(values[i]), prog)}${p.unit}` : "";
      return (
        txt(36, y + 12, 22, "#FFFFFF", clip(label, hasValues ? 24 : 32), ` fill-opacity="0.78"`, 600) +
        (valueText ? txt(w - 36, y + 12, 22, p.color, valueText, ` text-anchor="end"`, 800) : "") +
        `<rect x="36" y="${y + 30}" width="${track}" height="14" rx="7" fill="#FFFFFF" fill-opacity="0.1"/>` +
        `<rect x="36" y="${y + 30}" width="${n1(bw)}" height="14" rx="7" fill="${p.color}" fill-opacity="${i === 0 ? 1 : 0.62}"/>`
      );
    })
    .join("");
  return { w, h, body: glass(w, h) + head.svg + rows };
}

function drawMeter(p: FramePopup): Drawn {
  const pct = percentFrom(p);
  const label = clip(p.title || p.text.replace(/\d+(?:\.\d+)?\s*%?/, "").trim(), 22);
  const w = 320;
  const h = label ? 348 : 300;
  const r = 96;
  const circ = 2 * Math.PI * r;
  const prog = easeOut(p.fill);
  const dash = circ * (pct / 100) * prog;
  return {
    w,
    h,
    body:
      glass(w, h, 36) +
      `<circle cx="160" cy="150" r="${r}" fill="none" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="20"/>` +
      `<circle cx="160" cy="150" r="${r}" fill="none" stroke="${p.color}" stroke-width="20" stroke-linecap="round" stroke-dasharray="${n1(dash)} ${n1(circ)}" transform="rotate(-90 160 150)"/>` +
      txt(160, 150, 62, "#FFFFFF", `${Math.round(pct * prog)}%`, ` text-anchor="middle"`, 800) +
      (label ? txt(160, 300, fit(label, 26, w - 48, 18), "#FFFFFF", label, ` text-anchor="middle" fill-opacity="0.8"`, 600) : ""),
  };
}

function drawLine(p: FramePopup): Drawn {
  const values = p.values.length >= 2 ? p.values.slice(0, 12) : [18, 24, 22, 36, 48, 66, 96];
  const real = p.values.length >= 2;
  const w = 480;
  const head = header(p, w, p.text);
  const top = head.top + 4;
  const chartH = 150;
  const h = top + chartH + (p.items.length >= 2 ? 62 : 34);
  const x0 = 40;
  const x1 = w - 40;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => ({
    x: x0 + ((x1 - x0) * i) / (values.length - 1),
    y: top + chartH - ((v - min) / span) * (chartH - 16) - 4,
  }));
  let total = 0;
  const segs = pts.slice(1).map((pt, i) => {
    const len = Math.hypot(pt.x - pts[i]!.x, pt.y - pts[i]!.y);
    total += len;
    return len;
  });
  const prog = easeOut(p.fill);
  let remain = total * prog;
  let tip = pts[0]!;
  const drawn = [pts[0]!];
  for (let i = 0; i < segs.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (remain >= segs[i]!) {
      drawn.push(b);
      tip = b;
      remain -= segs[i]!;
    } else {
      const k = segs[i]! > 0 ? remain / segs[i]! : 0;
      tip = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      drawn.push(tip);
      break;
    }
  }
  const poly = drawn.map((pt) => `${n1(pt.x)},${n1(pt.y)}`).join(" ");
  const area = `${poly} ${n1(tip.x)},${top + chartH} ${x0},${top + chartH}`;
  const grid = [0, 0.5, 1]
    .map(
      (k) =>
        `<line x1="${x0}" y1="${n1(top + chartH * k)}" x2="${x1}" y2="${n1(top + chartH * k)}" stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="2"/>`,
    )
    .join("");
  const endLabel =
    real && prog > 0.92
      ? txt(x1, pts[pts.length - 1]!.y - 26, 24, p.color, `${values[values.length - 1]}${p.unit}`, ` text-anchor="end"`, 800)
      : "";
  const axis =
    p.items.length >= 2
      ? txt(x0, top + chartH + 30, 18, "#FFFFFF", clip(p.items[0]!, 14), ` fill-opacity="0.55"`, 600) +
        txt(x1, top + chartH + 30, 18, "#FFFFFF", clip(p.items[p.items.length - 1]!, 14), ` fill-opacity="0.55" text-anchor="end"`, 600)
      : "";
  return {
    w,
    h,
    body:
      glass(w, h) +
      head.svg +
      grid +
      `<polygon points="${area}" fill="${p.color}" fill-opacity="0.16"/>` +
      `<polyline points="${poly}" fill="none" stroke="${p.color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle cx="${n1(tip.x)}" cy="${n1(tip.y)}" r="10" fill="${p.color}" stroke="${INK}" stroke-width="4"/>` +
      endLabel +
      axis,
  };
}

function drawCompare(p: FramePopup): Drawn {
  const items = listItems(p, 2);
  const left = clip(items[0] ?? "Before", 16);
  const right = clip(items[1] ?? "After", 16);
  const lv = p.values.length >= 2 ? countUp(`${p.values[0]}${p.unit}`, easeOut(p.fill)) : "";
  const rvRaw = p.values.length >= 2 ? `${p.values[1]}${p.unit}` : "";
  const rv = rvRaw ? countUp(rvRaw, easeOut(c01((p.fill - 0.35) / 0.65))) : "";
  const w = 540;
  const head = header(p, w, p.items.length ? p.text : "");
  const top = head.top + 18;
  const boxW = 200;
  const boxH = 148;
  const h = top + boxH + 34;
  const p2 = easeBack(c01((p.fill - 0.35) / 0.65), 1.2);
  const o2 = easeOut((p.fill - 0.35) / 0.4);
  const arrow = easeOut((p.fill - 0.15) / 0.4);
  const pill = (x: number, label: string, on: boolean) =>
    `<g opacity="${on ? 1 : 0.85}">` +
    `<rect x="${x}" y="${top - 22}" width="${Math.round(tw(label, 14) + 22)}" height="22" rx="11" fill="${on ? p.color : "#FFFFFF"}" fill-opacity="${on ? 1 : 0.14}"/>` +
    txt(x + Math.round(tw(label, 14) + 22) / 2, top - 11, 14, on ? INK : "#FFFFFF", label, ` text-anchor="middle"`, 700) +
    `</g>`;
  const side = (x: number, big: string, small: string, on: boolean) => {
    const fg = on ? INK : "#FFFFFF";
    const bigText = big || small;
    const bigSize = fit(bigText, big ? 46 : 32, boxW - 28, 18);
    return (
      `<rect x="${x}" y="${top}" width="${boxW}" height="${boxH}" rx="22" fill="${on ? p.color : "#FFFFFF"}" fill-opacity="${on ? 1 : 0.08}"/>` +
      txt(x + boxW / 2, top + (big ? 62 : boxH / 2), bigSize, fg, bigText, ` text-anchor="middle"${on ? "" : ` fill-opacity="0.7"`}`, 800) +
      (big
        ? txt(x + boxW / 2, top + 112, fit(small, 20, boxW - 28, 14), fg, small, ` text-anchor="middle" fill-opacity="${on ? 0.75 : 0.5}"`, 600)
        : "")
    );
  };
  const ax = w / 2;
  const ay = top + boxH / 2;
  return {
    w,
    h,
    body:
      glass(w, h) +
      head.svg +
      pill(36, "BEFORE", false) +
      pill(w - 36 - Math.round(tw("AFTER", 14) + 22), "AFTER", true) +
      side(36, lv, left, false) +
      `<g opacity="${n1(arrow)}"><line x1="${ax - 18}" y1="${ay}" x2="${n1(ax - 18 + 30 * arrow)}" y2="${ay}" stroke="${p.color}" stroke-width="6" stroke-linecap="round"/><polygon points="${ax + 10},${ay - 12} ${ax + 26},${ay} ${ax + 10},${ay + 12}" fill="${p.color}"/></g>` +
      `<g opacity="${n1(o2)}" transform="translate(${n1((w - 36 - boxW / 2) * (1 - p2))} ${n1(ay * (1 - p2))}) scale(${p2.toFixed(3)})">${side(w - 36 - boxW, rv, right, true)}</g>`,
  };
}

/* ------------------------------------------------------------------ */
/* Lists                                                               */
/* ------------------------------------------------------------------ */

function drawChecklist(p: FramePopup): Drawn {
  const items = listItems(p, 4);
  const n = items.length;
  const w = 500;
  const head = header(p, w, p.items.length ? p.text : "");
  const rowH = 60;
  const h = head.top + n * rowH + 14;
  const rows = items
    .map((item, i) => {
      const prog = stagger(p.fill, i, n);
      const y = head.top + i * rowH;
      const done = prog > 0.55;
      const tick = c01((prog - 0.55) / 0.45);
      return (
        `<g opacity="${n1(0.25 + 0.75 * prog)}" transform="translate(${n1(18 * (1 - prog))} 0)">` +
        `<rect x="28" y="${y}" width="${w - 56}" height="50" rx="16" fill="#FFFFFF" fill-opacity="0.07"/>` +
        `<circle cx="58" cy="${y + 25}" r="15" fill="${done ? p.color : "none"}" stroke="${done ? p.color : "#FFFFFF"}" stroke-opacity="${done ? 1 : 0.35}" stroke-width="3"/>` +
        (done
          ? `<polyline points="51,${y + 25} 56,${y + 31} 66,${y + 19}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${n1(26 * tick)} 26"/>`
          : "") +
        txt(86, y + 25, fit(item, 25, w - 130, 17), "#FFFFFF", clip(item, 34), "", 600) +
        `</g>`
      );
    })
    .join("");
  return { w, h, body: glass(w, h) + head.svg + rows };
}

function drawChips(p: FramePopup): Drawn {
  const items = listItems(p, 6);
  const n = items.length;
  const w = 500;
  const head = header(p, w, p.items.length ? p.text : "");
  const size = 24;
  const chipH = 48;
  let cx = 32;
  let cy = head.top;
  const chips = items.map((raw, i) => {
    const item = clip(raw, 18);
    const cw = Math.round(tw(item, size) + 40);
    if (cx + cw > w - 32 && cx > 32) {
      cx = 32;
      cy += chipH + 12;
    }
    const prog = stagger(p.fill, i, n);
    const s = 0.6 + 0.4 * easeBack(prog, 1.8);
    const mx = cx + cw / 2;
    const my = cy + chipH / 2;
    const el =
      `<g opacity="${n1(c01(prog * 2))}" transform="translate(${n1(mx)} ${n1(my)}) scale(${s.toFixed(3)})">` +
      `<rect x="${n1(-cw / 2)}" y="${-chipH / 2}" width="${cw}" height="${chipH}" rx="${chipH / 2}" fill="${i % 2 === 0 ? p.color : "#FFFFFF"}" fill-opacity="${i % 2 === 0 ? 1 : 0.12}"/>` +
      txt(0, 0, size, i % 2 === 0 ? INK : "#FFFFFF", item, ` text-anchor="middle"`, 700) +
      `</g>`;
    cx += cw + 12;
    return el;
  });
  const h = cy + chipH + 30;
  return { w, h, body: glass(w, h) + head.svg + chips.join("") };
}

function drawSteps(p: FramePopup): Drawn {
  const items = listItems(p, 4);
  const n = Math.max(2, items.length);
  const w = 520;
  const head = header(p, w, p.items.length ? p.text : "");
  const y = head.top + 30;
  const h = y + 88;
  const x0 = 70;
  const x1 = w - 70;
  const prog = easeOut(p.fill);
  const nodes = Array.from({ length: n }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    const on = prog >= i / (n - 1) - 0.02;
    const label = clip(items[i] ?? `Step ${i + 1}`, 11);
    return (
      `<circle cx="${n1(x)}" cy="${y}" r="20" fill="${on ? p.color : INK}" stroke="${on ? p.color : "#FFFFFF"}" stroke-opacity="${on ? 1 : 0.3}" stroke-width="3"/>` +
      txt(x, y, 20, on ? INK : "#FFFFFF", String(i + 1), ` text-anchor="middle"`, 800) +
      txt(x, y + 46, fit(label, 19, (x1 - x0) / (n - 1) - 8, 13), "#FFFFFF", label, ` text-anchor="middle" fill-opacity="${on ? 0.95 : 0.5}"`, 600)
    );
  }).join("");
  return {
    w,
    h,
    body:
      glass(w, h) +
      head.svg +
      `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="6" stroke-linecap="round"/>` +
      `<line x1="${x0}" y1="${y}" x2="${n1(x0 + (x1 - x0) * prog)}" y2="${y}" stroke="${p.color}" stroke-width="6" stroke-linecap="round"/>` +
      nodes,
  };
}

function drawPrompt(p: FramePopup): Drawn {
  const full = clip(p.text, 90);
  const typed = Math.min(full.length, Math.floor(p.age * TYPE_CHARS_PER_SEC));
  const lines = wrap(full, 30, 3);
  const thumbs = p.items.slice(0, 2).map((t) => clip(t, 10));
  const thumbH = thumbs.length ? 88 : 0;
  const w = 500;
  const textTop = 78 + thumbH;
  const h = textTop + lines.length * 40 + 30;
  let left = typed;
  let cursor = "";
  const done = typed >= full.length;
  const rows = lines
    .map((line, i) => {
      const part = line.slice(0, Math.max(0, left));
      const here = left >= 0 && left <= line.length;
      if (here && !done) {
        const x = 36 + tw(part, 28, 0.53);
        cursor = `<rect x="${n1(x + 3)}" y="${textTop - 15 + i * 40}" width="4" height="30" rx="2" fill="${p.color}"/>`;
      }
      left -= line.length + 1;
      return part ? txt(36, textTop + i * 40, 28, "#15131C", part, "", 600) : "";
    })
    .join("");
  const thumbSvg = thumbs
    .map((label, i) => {
      const x = 36 + i * 96;
      const y = 68;
      const tint = i === 0 ? p.color : "#DAD6E2";
      return (
        `<g opacity="${n1(easeOut(c01(p.enter * 1.4)))}">` +
        `<rect x="${x}" y="${y}" width="84" height="72" rx="14" fill="${tint}" fill-opacity="${i === 0 ? 0.35 : 1}"/>` +
        `<rect x="${x + 8}" y="${y + 8}" width="68" height="44" rx="8" fill="${i === 0 ? p.color : "#C4C0CC"}" fill-opacity="0.55"/>` +
        txt(x + 42, y + 58, 12, "#6E6A7A", label || "photo", ` text-anchor="middle"`, 600) +
        `</g>`
      );
    })
    .join("");
  return {
    w,
    h,
    body:
      paper(w, h) +
      `<circle cx="48" cy="46" r="10" fill="${p.color}"/>` +
      txt(68, 46, 20, "#6E6A7A", clip(p.title || "You write", 26).toUpperCase(), ` letter-spacing="1.5"`, 700) +
      thumbSvg +
      rows +
      cursor +
      `<circle cx="${w - 50}" cy="${h - 46}" r="22" fill="${done ? p.color : "#DAD6E2"}"/>` +
      `<polyline points="${w - 58},${h - 44} ${w - 50},${h - 54} ${w - 42},${h - 44}" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<line x1="${w - 50}" y1="${h - 54}" x2="${w - 50}" y2="${h - 36}" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>`,
  };
}

/* ------------------------------------------------------------------ */
/* Tier board / explainer panel / CTA (ported from Faryal reel skills)  */
/* ------------------------------------------------------------------ */

function tierLetter(v: number): (typeof TIER_LETTERS)[number] {
  const i = Math.max(0, Math.min(TIER_LETTERS.length - 1, Math.round(v)));
  return TIER_LETTERS[i]!;
}

function drawTier(p: FramePopup): Drawn {
  const names = listItems(p, 6);
  const n = Math.max(1, names.length);
  const letters = names.map((_, i) =>
    tierLetter(p.values[i] ?? (i === 0 ? 0 : Math.min(5, i))),
  );
  const w = 920;
  const rowH = 54;
  const boardTop = 92;
  const boardH = boardTop + TIER_LETTERS.length * rowH + 28;
  const cardH = 118;
  const h = boardH + 28 + cardH;
  const title = clip(p.title || "Tier list", 28);
  const tag = clip(p.text, 22);

  // Which item is "live" for the front card (age-driven, Faryal style).
  const live = Math.min(n - 1, Math.max(0, Math.floor(p.age / 1.35)));
  const liveProg = c01((p.age - live * 1.35) / 1.35);
  const revealed = liveProg > 0.42; // badge flips ? → letter

  const rows = TIER_LETTERS.map((letter, ri) => {
    const y = boardTop + ri * rowH;
    const col = TIER_COLORS[letter];
    const inRow = names
      .map((name, i) => ({ name, letter: letters[i]!, i }))
      .filter((x) => x.letter === letter);
    const chips = inRow
      .map((x, k) => {
        const prog = stagger(p.fill, x.i, n);
        if (prog < 0.08) return "";
        const s = 0.7 + 0.3 * easeBack(c01((prog - 0.08) / 0.5), 1.6);
        const label = clip(x.name, 14);
        const cw = Math.round(tw(label, 18) + 28);
        const cx = 118 + k * (cw + 10) + cw / 2;
        return (
          `<g opacity="${n1(c01(prog * 2))}" transform="translate(${n1(cx)} ${n1(y + rowH / 2)}) scale(${s.toFixed(3)})">` +
          `<rect x="${n1(-cw / 2)}" y="-18" width="${cw}" height="36" rx="12" fill="#FFFFFF"/>` +
          txt(0, 0, fit(label, 18, cw - 16, 13), INK, label, ` text-anchor="middle"`, 700) +
          `</g>`
        );
      })
      .join("");
    return (
      `<rect x="28" y="${y}" width="${w - 56}" height="${rowH - 8}" rx="14" fill="#FFFFFF" fill-opacity="0.06"/>` +
      `<rect x="36" y="${y + 8}" width="52" height="${rowH - 24}" rx="10" fill="${col}"/>` +
      txt(62, y + rowH / 2 - 4, 22, letter === "B" || letter === "C" ? INK : "#FFFFFF", letter, ` text-anchor="middle"`, 800) +
      chips
    );
  }).join("");

  const liveName = clip(names[live] ?? "", 20);
  const liveLetter = letters[live]!;
  const liveCol = TIER_COLORS[liveLetter];
  const badge = revealed ? liveLetter : "?";
  const badgeCol = revealed ? liveCol : "#8A8696";
  const cardY = boardH + 16;
  const cardIn = easeBack(c01(p.enter), 1.4);
  const card =
    `<g opacity="${n1(0.35 + 0.65 * cardIn)}" transform="translate(0 ${n1(18 * (1 - cardIn))})">` +
    `<rect x="28" y="${cardY}" width="${w - 56}" height="${cardH}" rx="24" fill="#FFFFFF"/>` +
    `<circle cx="92" cy="${cardY + cardH / 2}" r="28" fill="${badgeCol}"/>` +
    txt(92, cardY + cardH / 2, revealed ? 26 : 30, revealed && (liveLetter === "B" || liveLetter === "C") ? INK : "#FFFFFF", badge, ` text-anchor="middle"`, 800) +
    txt(140, cardY + 42, fit(liveName, 30, w - 220, 20), INK, liveName, "", 800) +
    txt(140, cardY + 78, 20, "#6E6A7A", clip(p.title || "Ranking", 36), "", 600) +
    `</g>`;

  return {
    w,
    h,
    body:
      glass(w, h, 36) +
      txt(40, 44, fit(title, 30, w - 220, 20), "#FFFFFF", title, "", 800) +
      (tag
        ? `<rect x="${w - 36 - Math.round(tw(tag, 16) + 28)}" y="28" width="${Math.round(tw(tag, 16) + 28)}" height="30" rx="15" fill="${p.color}"/>` +
          txt(w - 36 - Math.round(tw(tag, 16) + 28) / 2, 43, 16, INK, tag, ` text-anchor="middle"`, 700)
        : "") +
      rows +
      card,
  };
}

function drawPanel(p: FramePopup): Drawn {
  const w = 1000;
  const title = clip(p.title || p.text, 34);
  const badge = clip(p.text && p.title ? p.text : "", 18);
  const items = listItems(p, 5);
  const vals = p.values.length
    ? p.values.slice(0, Math.max(items.length, 4))
    : items.map((_, i) => 30 + i * 15);
  const maxV = Math.max(1, ...vals, p.values.length ? 0 : 100);
  const chartTop = 120;
  const chartH = 220;
  const h = chartTop + chartH + 70;
  const prog = easeOut(p.fill);
  const isLine = vals.length >= 4 && items.length <= 2;
  let chart = "";
  if (isLine) {
    const pts = vals.map((v, i) => {
      const x = 60 + (i / Math.max(1, vals.length - 1)) * (w - 120);
      const y = chartTop + chartH - (v / maxV) * (chartH - 20) * prog;
      return { x, y, v };
    });
    const poly = pts.map((pt) => `${n1(pt.x)},${n1(pt.y)}`).join(" ");
    const area =
      `${n1(pts[0]!.x)},${chartTop + chartH} ` +
      poly +
      ` ${n1(pts[pts.length - 1]!.x)},${chartTop + chartH}`;
    chart =
      `<polygon points="${area}" fill="${p.color}" fill-opacity="0.18"/>` +
      `<polyline points="${poly}" fill="none" stroke="${p.color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` +
      pts
        .map((pt, i) => {
          const on = prog >= i / Math.max(1, vals.length - 1);
          return on
            ? `<circle cx="${n1(pt.x)}" cy="${n1(pt.y)}" r="8" fill="${p.color}"/>`
            : "";
        })
        .join("");
  } else {
    const n = Math.max(2, Math.min(5, vals.length || items.length));
    const gap = 18;
    const barW = Math.min(120, (w - 120 - gap * (n - 1)) / n);
    chart = Array.from({ length: n }, (_, i) => {
      const v = vals[i] ?? 40;
      const bh = ((v / maxV) * (chartH - 36)) * stagger(prog, i, n);
      const x = 60 + i * (barW + gap);
      const y = chartTop + chartH - bh;
      const label = clip(items[i] ?? "", 10);
      return (
        `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(barW)}" height="${n1(Math.max(4, bh))}" rx="14" fill="${p.color}"/>` +
        (label
          ? txt(x + barW / 2, chartTop + chartH + 28, fit(label, 18, barW + 8, 12), "#FFFFFF", label, ` text-anchor="middle" fill-opacity="0.85"`, 600)
          : "")
      );
    }).join("");
  }
  const tip = easeOut(c01(p.enter * 1.4));
  const badgeOn = easeBack(c01((p.fill - 0.72) / 0.28), 1.6);
  return {
    w,
    h,
    body:
      `<rect width="${w}" height="${h}" rx="36" fill="${INK}" fill-opacity="0.96" filter="url(#mgs)"/>` +
      `<rect x="40" y="36" width="70" height="28" rx="14" fill="${p.color}" opacity="${n1(tip)}"/>` +
      txt(75, 50, 14, INK, "TIP", ` text-anchor="middle"`, 800) +
      txt(130, 50, fit(title, 30, w - 280, 20), "#FFFFFF", title, "", 800) +
      (badge
        ? `<g opacity="${n1(badgeOn)}" transform="translate(${w - 40} 50) scale(${(0.7 + 0.3 * badgeOn).toFixed(3)})">` +
          `<rect x="${n1(-(tw(badge, 18) + 28))}" y="-18" width="${Math.round(tw(badge, 18) + 28)}" height="36" rx="18" fill="${p.color}"/>` +
          txt(-(tw(badge, 18) + 28) / 2, 0, 18, INK, badge, ` text-anchor="middle"`, 800) +
          `</g>`
        : "") +
      `<line x1="40" y1="88" x2="${n1(40 + (w - 80) * tip)}" y2="88" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="3" stroke-linecap="round"/>` +
      chart,
  };
}

function drawCta(p: FramePopup): Drawn {
  const title = clip(p.title || p.text || "Follow for more", 28);
  const sub = clip(p.title ? p.text : "that do the work for you", 36);
  const btn = clip(p.items[0] || "Follow", 14);
  const pressed = p.age >= 0.85;
  const bob = Math.sin(p.age * Math.PI * 1.1) * 5;
  const w = 480;
  const h = 210;
  const pulse = pressed ? 0.94 + 0.06 * easeOut(c01((p.age - 0.85) / 0.25)) : 1;
  const btnLabel = pressed ? "Following" : btn;
  const btnW = Math.round(tw(btnLabel, 22) + 56);
  return {
    w,
    h,
    body:
      `<g transform="translate(0 ${n1(bob)})">` +
      paper(w, h, 32) +
      `<circle cx="64" cy="64" r="28" fill="${p.color}"/>` +
      `<path d="M64 50 l4 10 11 1 -8 8 2 11 -9 -6 -9 6 2 -11 -8 -8 11 -1 z" fill="#FFFFFF"/>` +
      txt(108, 52, fit(title, 28, w - 150, 18), INK, title, "", 800) +
      txt(108, 86, fit(sub, 20, w - 150, 14), "#6E6A7A", sub, "", 600) +
      `<g transform="translate(${w / 2} ${h - 52}) scale(${pulse.toFixed(3)})">` +
      `<rect x="${n1(-btnW / 2)}" y="-28" width="${btnW}" height="56" rx="28" fill="${pressed ? p.color : p.color}" fill-opacity="${pressed ? 0.22 : 1}"/>` +
      txt(0, 0, 22, pressed ? p.color : INK, btnLabel, ` text-anchor="middle"`, 800) +
      `</g></g>`,
  };
}

function drawCover(p: FramePopup): Drawn {
  // Bold carousel cover (Faryal carousel-reel) - brand slide + optional polaroid strip.
  const lines = (p.items.length ? p.items : wrap(p.title || p.text, 14, 4)).slice(0, 4).map((l) => clip(l, 16));
  const mode = (p.unit || "bold").toLowerCase();
  const w = 440;
  const h = 560;
  const pop = easeBack(p.enter, 1.7);
  const footer = clip(p.text || "Swipe →", 16);
  if (mode === "polaroids") {
    const photos = lines.slice(0, 3);
    const cards = photos
      .map((cap, i) => {
        const prog = stagger(p.fill, i, photos.length);
        const x = 40 + i * 120;
        const y = 120 + (i % 2 === 0 ? 0 : 28);
        const rot = [-8, 4, -5][i] ?? 0;
        return (
          `<g opacity="${n1(c01(prog * 2))}" transform="translate(${x} ${y}) rotate(${rot}) scale(${(0.7 + 0.3 * easeBack(prog, 1.5)).toFixed(3)})">` +
          `<rect x="0" y="0" width="110" height="140" rx="8" fill="#FFFFFF" filter="url(#mgs)"/>` +
          `<rect x="10" y="10" width="90" height="90" rx="4" fill="${p.color}" fill-opacity="${0.35 + 0.2 * i}"/>` +
          txt(55, 122, fit(cap, 14, 90, 11), INK, cap, ` text-anchor="middle"`, 600) +
          `</g>`
        );
      })
      .join("");
    return {
      w,
      h,
      body:
        `<g transform="scale(${pop.toFixed(3)})">` +
        glass(w, h, 28) +
        txt(w / 2, 56, fit(p.title || "Mood", 28, w - 60, 18), "#FFFFFF", clip(p.title || "Mood", 22), ` text-anchor="middle"`, 800) +
        cards +
        txt(w / 2, h - 40, 18, "#FFFFFF", footer, ` text-anchor="middle" fill-opacity="0.7"`, 600) +
        `</g>`,
    };
  }
  // bold (default) + moodboard-ish swatches
  const lineSvg = lines
    .map((line, i) => {
      const prog = stagger(p.fill, i, lines.length);
      const y = 150 + i * 70;
      return (
        `<g opacity="${n1(c01(prog * 2))}" transform="translate(0 ${n1(16 * (1 - prog))})">` +
        txt(40, y, fit(line, 52, w - 80, 28), "#FFFFFF", line, "", 900) +
        `</g>`
      );
    })
    .join("");
  const swatches = [0, 1, 2, 3]
    .map((i) => {
      const colors = [p.color, "#FFFFFF", "#FFDE3C", "#39E1FF"];
      return `<rect x="${40 + i * 42}" y="${h - 110}" width="32" height="32" rx="8" fill="${colors[i]}" fill-opacity="${i === 1 ? 0.85 : 1}"/>`;
    })
    .join("");
  const btn = clip(p.title && p.text ? "" : "Save idea", 14) || "Save idea";
  return {
    w,
    h,
    body:
      `<g transform="scale(${pop.toFixed(3)})">` +
      `<rect width="${w}" height="${h}" rx="36" fill="${p.color}" filter="url(#mgs)"/>` +
      `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" rx="28" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>` +
      lineSvg +
      `<rect x="40" y="${h - 160}" width="${Math.round(tw(btn, 20) + 48)}" height="48" rx="24" fill="#FFFFFF"/>` +
      txt(40 + Math.round(tw(btn, 20) + 48) / 2, h - 136, 20, INK, btn, ` text-anchor="middle"`, 800) +
      swatches +
      txt(w - 40, h - 40, 18, "#FFFFFF", footer, ` text-anchor="end" fill-opacity="0.85"`, 600) +
      `</g>`,
  };
}

function drawSplit(p: FramePopup): Drawn {
  // Top chat panel with typed command + before/after preview cards (split-screen-reel analogue).
  const dark = (p.unit || "dark").toLowerCase() !== "light";
  const bg = dark ? "#141218" : "#F4F2F7";
  const ink = dark ? "#FFFFFF" : INK;
  const muted = dark ? "#9A96A6" : "#6E6A7A";
  const w = 1000;
  const h = 780;
  const cmd = clip(p.text.startsWith("/") ? p.text : `/${p.text || "edit"}`, 28);
  const typed = Math.min(cmd.length, Math.floor(p.age * 15)); // ~15 cps like the skill
  const shown = cmd.slice(0, typed);
  const before = clip(p.items[0] || "Before", 14);
  const after = clip(p.items[1] || "After", 14);
  const afterOn = easeBack(c01((p.fill - 0.4) / 0.55), 1.4);
  const intro = clip(p.title, 36);
  return {
    w,
    h,
    body:
      `<rect width="${w}" height="${h}" rx="40" fill="${bg}" filter="url(#mgs)"/>` +
      (intro ? txt(48, 48, fit(intro, 26, w - 100, 18), ink, intro, "", 700) : "") +
      // chat box
      `<rect x="48" y="90" width="${w - 96}" height="92" rx="24" fill="${dark ? "#1E1B24" : "#FFFFFF"}" stroke="${dark ? "#FFFFFF22" : "#00000014"}" stroke-width="2"/>` +
      txt(72, 136, 28, p.color, shown, "", 700) +
      (typed < cmd.length
        ? `<rect x="${n1(72 + tw(shown, 28, 0.53) + 4)}" y="118" width="4" height="34" rx="2" fill="${p.color}"/>`
        : "") +
      txt(w - 72, 136, 16, muted, clip(p.items[2] || "Claude", 14), ` text-anchor="end"`, 600) +
      // before / after cards
      `<g>` +
      `<rect x="48" y="220" width="430" height="480" rx="28" fill="${dark ? "#0C0C10" : "#E8E4EE"}"/>` +
      `<rect x="72" y="250" width="382" height="360" rx="20" fill="${p.color}" fill-opacity="0.2"/>` +
      txt(263, 440, 28, ink, before, ` text-anchor="middle" fill-opacity="0.85"`, 700) +
      `<rect x="72" y="630" width="110" height="32" rx="16" fill="${muted}" fill-opacity="0.25"/>` +
      txt(127, 646, 14, ink, "BEFORE", ` text-anchor="middle"`, 700) +
      `</g>` +
      `<g opacity="${n1(afterOn)}" transform="translate(${n1(80 * (1 - afterOn))} 0) scale(${(0.92 + 0.08 * afterOn).toFixed(3)})">` +
      `<rect x="522" y="220" width="430" height="480" rx="28" fill="${dark ? "#0C0C10" : "#E8E4EE"}"/>` +
      `<rect x="546" y="250" width="382" height="360" rx="20" fill="${p.color}" fill-opacity="0.55"/>` +
      txt(737, 440, 28, ink, after, ` text-anchor="middle"`, 800) +
      `<rect x="546" y="630" width="100" height="32" rx="16" fill="${p.color}"/>` +
      txt(596, 646, 14, INK, "AFTER", ` text-anchor="middle"`, 800) +
      `</g>`,
  };
}

function drawEndcard(p: FramePopup): Drawn {
  const headline = clip(p.title || p.text || "Follow for more", 28);
  const pill = clip(p.items[0] || "AI reel edits", 28);
  const sub = clip(p.text && p.title ? p.text : "+ more edits this week", 36);
  const handle = clip(p.items[1] || p.unit || "@you", 22);
  const w = 920;
  const h = 520;
  const logoOn = p.age >= 1.4;
  return {
    w,
    h,
    body:
      glass(w, h, 40) +
      txt(w / 2, 120, fit(headline, 56, w - 120, 32), "#FFFFFF", headline, ` text-anchor="middle"`, 900) +
      `<rect x="${n1(w / 2 - (tw(pill, 20) + 40) / 2)}" y="180" width="${Math.round(tw(pill, 20) + 40)}" height="48" rx="24" fill="${p.color}"/>` +
      txt(w / 2, 204, 20, INK, pill, ` text-anchor="middle"`, 800) +
      txt(w / 2, 280, fit(sub, 26, w - 140, 18), "#FFFFFF", sub, ` text-anchor="middle" fill-opacity="0.75"`, 600) +
      // inset face placeholder
      `<rect x="${w / 2 - 70}" y="320" width="140" height="120" rx="24" fill="#FFFFFF" fill-opacity="0.08"/>` +
      `<circle cx="${w / 2}" cy="370" r="28" fill="${p.color}" fill-opacity="0.8"/>` +
      (logoOn
        ? `<g opacity="${n1(easeOut(c01((p.age - 1.4) / 0.35)))}">` +
          `<circle cx="${w / 2}" cy="460" r="18" fill="${p.color}"/>` +
          txt(w / 2, 498, 22, "#FFFFFF", handle, ` text-anchor="middle"`, 700) +
          `</g>`
        : ""),
  };
}

/* ------------------------------------------------------------------ */
/* Illustration                                                        */
/* ------------------------------------------------------------------ */

function drawArt(p: FramePopup): Drawn | null {
  if (!p.svg) return null;
  const caption = clip(p.text, 26);
  const w = 380;
  const art = 300;
  const h = 40 + art + (caption ? 76 : 40);
  const prog = easeOut(p.fill * 1.4);
  const s = (art / 400) * (0.86 + 0.14 * prog);
  const off = 40 + (art - 400 * s) / 2;
  return {
    w,
    h,
    body:
      glass(w, h, 36) +
      `<g opacity="${n1(prog)}" transform="translate(${n1(off)} ${n1(off)}) scale(${s.toFixed(4)})" ${UI_FONT} font-weight="800" fill="#FFFFFF">${p.svg}</g>` +
      (caption
        ? txt(w / 2, h - 44, fit(caption, 28, w - 56, 18), "#FFFFFF", caption, ` text-anchor="middle"`, 700)
        : ""),
  };
}

/* ------------------------------------------------------------------ */
/* Kinetic type + stickers (use the caption font)                      */
/* ------------------------------------------------------------------ */

type TypeOpts = { font: string; charW: number; text: string };

function drawUnderline(p: FramePopup, o: TypeOpts): Drawn {
  const size = fit(o.text, 96, 620, 48, o.charW);
  const w = Math.min(680, Math.round(tw(o.text, size, o.charW)) + 20);
  const h = Math.round(size * 1.5);
  const lineW = Math.max(6, (w - 20) * easeOut(p.fill * 1.3));
  return {
    w,
    h,
    body:
      `<text x="${w / 2}" y="${n1(size * 0.6)}" ${o.font} font-size="${size}" fill="#FFFFFF" text-anchor="middle" dominant-baseline="central" stroke="#000000" stroke-width="${Math.round(size * 0.1)}" stroke-linejoin="round" paint-order="stroke fill">${esc(o.text)}</text>` +
      `<rect x="10" y="${n1(size * 1.22)}" width="${n1(lineW)}" height="12" rx="6" fill="${p.color}"/>`,
  };
}

/**
 * BYQ focus-frame-text-01 clone: viewfinder brackets tour words (DWELL 1.35s +
 * TRAVEL 0.45s). Focused word is sharp; others dim. Single-word fallback = static frame.
 */
function drawFocus(p: FramePopup, o: TypeOpts): Drawn {
  const words =
    p.items.length >= 2
      ? p.items.map((w) => clip(w, 14)).slice(0, 6)
      : o.text.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  const list = words.length ? words : [clip(o.text, 22)];
  const cycle = 1.35 + 0.45; // DWELL + TRAVEL from BYQ
  const idx = list.length > 1 ? Math.floor(p.age / cycle) % list.length : 0;
  const size = fit(list.join(" "), 64, 720, 34, o.charW);
  const gap = Math.round(size * 0.28);
  const widths = list.map((w) => Math.round(tw(w, size, o.charW)));
  const total = widths.reduce((s, w) => s + w, 0) + gap * (list.length - 1) + 48;
  const w = Math.min(760, total);
  const h = Math.round(size * 1.85);
  const arm = 18;
  const stroke = p.color;
  let x = 24;
  const parts: string[] = [];
  list.forEach((word, i) => {
    const ww = widths[i]!;
    const hot = i === idx;
    const opacity = hot ? 1 : 0.32;
    // Soft blur stand-in: faded + slightly smaller when not focused (SVG filters are heavy in ffmpeg).
    const fs = hot ? size : Math.round(size * 0.96);
    parts.push(
      `<text x="${x + ww / 2}" y="${h / 2}" ${o.font} font-size="${fs}" fill="#F6F3EC" fill-opacity="${opacity}" text-anchor="middle" dominant-baseline="central">${esc(word)}</text>`,
    );
    if (hot) {
      const fx = x - 12;
      const fy = h / 2 - size * 0.72;
      const fw = ww + 24;
      const fh = size * 1.45;
      parts.push(
        `<g stroke="${stroke}" stroke-width="4" stroke-linecap="square" fill="none" opacity="${n1(c01(p.enter * 2))}">` +
          `<path d="M${fx} ${fy + arm} V${fy} H${fx + arm}"/>` +
          `<path d="M${fx + fw - arm} ${fy} H${fx + fw} V${fy + arm}"/>` +
          `<path d="M${fx} ${fy + fh - arm} V${fy + fh} H${fx + arm}"/>` +
          `<path d="M${fx + fw - arm} ${fy + fh} H${fx + fw} V${fy + fh - arm}"/>` +
          `</g>`,
      );
    }
    x += ww + gap;
  });
  return { w, h, body: parts.join("") };
}

/** BYQ text-rotate-01: fixed lead-in + lime chip that cycles `items` every 2.2s. */
function drawRotate(p: FramePopup, o: TypeOpts): Drawn {
  const lead = clip((p.title || "Make it").trim() || "Make it", 18);
  const words = (p.items.length ? p.items : [o.text || "bold"]).map((w) => clip(w, 14));
  const idx = Math.floor(p.age / 2.2) % Math.max(1, words.length);
  const punch = words[idx] ?? "bold";
  // Char stagger in: BYQ uses 26ms * reverse index over ~0.62s
  const charProg = c01((p.age % 2.2) / 0.62);
  const size = fit(`${lead} ${punch}`, 70, 700, 36, o.charW);
  const leadW = Math.round(tw(lead, size, o.charW));
  const punchW = Math.round(tw(punch, size, o.charW) + size * 0.55);
  const gap = Math.round(size * 0.28);
  const w = Math.min(760, leadW + gap + punchW + 20);
  const h = Math.round(size * 1.55);
  const bh = Math.round(size * 1.2);
  const bx = leadW + gap;
  const by = (h - bh) / 2;
  const slide = (1 - easeOut(charProg)) * size * 0.9;
  return {
    w,
    h,
    body:
      `<text x="0" y="${h / 2}" ${o.font} font-size="${size}" fill="#F6F3EC" text-anchor="start" dominant-baseline="central">${esc(lead)}</text>` +
      `<rect x="${bx}" y="${by}" width="${punchW}" height="${bh}" rx="${Math.round(bh * 0.28)}" fill="${p.color}"/>` +
      `<text x="${bx + punchW / 2}" y="${h / 2 - slide}" ${o.font} font-size="${size}" fill="#040404" text-anchor="middle" dominant-baseline="central" opacity="${n1(easeOut(charProg))}">${esc(punch)}</text>`,
  };
}

/** BYQ flip-word-reveal-01: letters scramble then settle (COLUMN_STAGGER 70ms). */
function drawFlip(p: FramePopup, o: TypeOpts): Drawn {
  const from = clip((p.text || "SUPPLY").toUpperCase().replace(/[^A-Z0-9 ]/g, ""), 12);
  const to = clip((p.title || from).toUpperCase().replace(/[^A-Z0-9 ]/g, ""), 12);
  const len = Math.max(from.length, to.length, 1);
  const target = to.padEnd(len, " ").slice(0, len);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const FLIP = 0.26;
  const STAGGER = 0.07;
  const TUMBLES = 3;
  const size = fit(target, 88, 700, 42, o.charW);
  const cell = Math.round(size * 0.72);
  const w = cell * len + 16;
  const h = Math.round(size * 1.4);
  const cells = Array.from({ length: len }, (_, i) => {
    const startT = i * STAGGER;
    const local = p.age - startT;
    let ch = from[i] ?? " ";
    if (local > 0) {
      const step = Math.min(TUMBLES, Math.floor(local / FLIP));
      if (step >= TUMBLES) ch = target[i] ?? " ";
      else {
        // Deterministic “random” tumble per column/step
        const seed = (i * 17 + step * 31 + Math.floor(p.age * 10)) % alphabet.length;
        ch = alphabet[seed]!;
      }
    }
    const flipping = local > 0 && local < (TUMBLES + 1) * FLIP;
    const rot = flipping ? Math.min(180, ((local % FLIP) / FLIP) * 180) : 0;
    const scaleY = Math.max(0.15, Math.cos((rot * Math.PI) / 180));
    const x = 8 + i * cell + cell / 2;
    return (
      `<g transform="translate(${x} ${h / 2}) scale(1 ${scaleY.toFixed(3)})">` +
      `<text x="0" y="0" ${o.font} font-size="${size}" fill="#F6F3EC" text-anchor="middle" dominant-baseline="central">${esc(ch === " " ? "\u00a0" : ch)}</text>` +
      `</g>`
    );
  });
  return { w, h, body: cells.join("") };
}

/** BYQ kinetic-type-wall-01: stacked marquee rows; one lime accent row. */
function drawWall(p: FramePopup, o: TypeOpts): Drawn {
  const rows = (p.items.length ? p.items : [o.text, "BUILT TO MOVE", "NEVER SITS STILL", "CRAFT EVERY FRAME"])
    .map((r) => clip(r.toUpperCase(), 28))
    .slice(0, 6);
  const limeIdx = Math.min(rows.length - 1, Math.max(0, rows.findIndex((r) => r === o.text.toUpperCase())));
  const accentRow = limeIdx >= 0 ? limeIdx : Math.min(3, rows.length - 1);
  const rowH = 52;
  const w = 720;
  const h = rows.length * rowH;
  const body = rows
    .map((row, i) => {
      const dir = i % 2 === 0 ? -1 : 1;
      const speed = 40 + i * 12;
      const shift = ((p.age * speed * dir) % 400) - 200;
      const hot = i === accentRow;
      const op = hot ? 1 : 0.28;
      const attrs = hot
        ? `fill="${p.color}"`
        : `fill="none" stroke="#F6F3EC" stroke-opacity="0.45" stroke-width="1.5"`;
      return (
        `<g transform="translate(${shift} ${i * rowH + rowH / 2})" opacity="${op}">` +
        `<text x="0" y="0" ${o.font} font-size="44" ${attrs} text-anchor="start" dominant-baseline="central" letter-spacing="-1">${esc(row)}  ·  ${esc(row)}</text>` +
        `</g>`
      );
    })
    .join("");
  return {
    w,
    h,
    body: `<rect width="${w}" height="${h}" fill="#070708" fill-opacity="0.55" rx="12"/>${body}`,
  };
}

/** 21st.dev animbits/text-highlight: marker bar scaleX from left under punch word. */
function drawMarker(p: FramePopup, o: TypeOpts): Drawn {
  const lead = clip((p.title || "").trim(), 22);
  const punch = clip(o.text || "stand out", 18);
  const size = fit(`${lead} ${punch}`, 58, 680, 32, o.charW);
  const leadW = lead ? Math.round(tw(lead, size, o.charW)) : 0;
  const punchW = Math.round(tw(punch, size, o.charW));
  const gap = lead ? Math.round(size * 0.28) : 0;
  const w = Math.min(720, leadW + gap + punchW + 24);
  const h = Math.round(size * 1.7);
  const barH = Math.max(8, Math.round(size * 0.22));
  const barW = punchW * easeOut(p.fill);
  const bx = leadW + gap;
  const by = h / 2 + size * 0.35;
  return {
    w,
    h,
    body:
      (lead
        ? `<text x="0" y="${h / 2}" ${o.font} font-size="${size}" fill="#F6F3EC" text-anchor="start" dominant-baseline="central">${esc(lead)}</text>`
        : "") +
      `<rect x="${bx}" y="${by - barH}" width="${n1(barW)}" height="${barH}" rx="3" fill="${p.color}"/>` +
      `<text x="${bx}" y="${h / 2}" ${o.font} font-size="${size}" fill="#F6F3EC" text-anchor="start" dominant-baseline="central">${esc(punch)}</text>`,
  };
}

/** Aura / BYQ glassmorphism card for a short line. */
function drawGlass(p: FramePopup, o: TypeOpts): Drawn {
  const size = fit(o.text, 52, 520, 28, o.charW);
  const w = Math.min(600, Math.round(tw(o.text, size, o.charW)) + 88);
  const h = Math.round(size * 2.1);
  return {
    w,
    h,
    body:
      `<rect width="${w}" height="${h}" rx="24" fill="#FFFFFF" fill-opacity="0.14"/>` +
      `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="22.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="2"/>` +
      `<rect x="0" y="${h - 6}" width="${w * easeOut(p.fill)}" height="6" rx="3" fill="${p.color}"/>` +
      `<text x="${w / 2}" y="${h / 2 - 2}" ${o.font} font-size="${size}" fill="#FFFFFF" text-anchor="middle" dominant-baseline="central">${esc(o.text)}</text>`,
  };
}

function drawStack(p: FramePopup, o: TypeOpts): Drawn {
  const lines = (p.items.length ? p.items : wrap(o.text, 12, 3)).slice(0, 3).map((l) => clip(l, 18));
  const n = lines.length;
  const size = 44;
  const rowH = 76;
  const widths = lines.map((l) => Math.round(tw(l, size, o.charW)) + 56);
  const w = Math.min(640, Math.max(...widths));
  const h = n * rowH;
  const rows = lines
    .map((line, i) => {
      const prog = stagger(p.fill, i, n);
      const lw = Math.min(w, widths[i]!);
      const hot = i === Math.min(1, n - 1);
      const s = 0.7 + 0.3 * easeBack(prog, 1.6);
      return (
        `<g opacity="${n1(c01(prog * 2))}" transform="translate(${w / 2} ${i * rowH + rowH / 2}) scale(${s.toFixed(3)})">` +
        `<rect x="${n1(-lw / 2)}" y="-32" width="${lw}" height="64" rx="18" fill="${hot ? p.color : INK}" fill-opacity="${hot ? 1 : 0.92}"/>` +
        `<text x="0" y="0" ${o.font} font-size="${fit(line, size, lw - 40, 22, o.charW)}" fill="${hot ? INK : "#FFFFFF"}" text-anchor="middle" dominant-baseline="central">${esc(line)}</text>` +
        `</g>`
      );
    })
    .join("");
  return { w, h, body: rows };
}

function drawOrbit(p: FramePopup, o: TypeOpts): Drawn {
  const w = 260;
  const r = 96;
  const rot = (p.age * 110) % 360;
  const label = clip(o.text, 10);
  return {
    w,
    h: w,
    body:
      `<circle cx="130" cy="130" r="124" fill="${INK}" fill-opacity="0.9" filter="url(#mgs)"/>` +
      `<circle cx="130" cy="130" r="${r}" fill="none" stroke="${p.color}" stroke-opacity="0.4" stroke-width="3" stroke-dasharray="8 10"/>` +
      `<g transform="rotate(${n1(rot)} 130 130)">` +
      `<circle cx="130" cy="${130 - r}" r="13" fill="${p.color}"/>` +
      `<circle cx="${n1(130 + r * 0.866)}" cy="${130 + r * 0.5}" r="8" fill="#FFFFFF"/>` +
      `<circle cx="${n1(130 - r * 0.866)}" cy="${130 + r * 0.5}" r="8" fill="#FFFFFF" fill-opacity="0.6"/>` +
      `</g>` +
      `<text x="130" y="132" ${o.font} font-size="${fit(label, 36, 150, 18, o.charW)}" fill="#FFFFFF" text-anchor="middle" dominant-baseline="central">${esc(label)}</text>`,
  };
}

function drawSticker(p: FramePopup, o: TypeOpts): Drawn {
  const text = clip(o.text, 22);
  const size = fit(text, 64, 440, 34, o.charW);
  const pad = p.kind === "chip" ? 52 : 76;
  const w = Math.min(520, Math.round(tw(text, size, o.charW)) + pad);
  const h = Math.round(size * 1.5);
  const label = (fill: string, s = size) =>
    `<text x="${w / 2}" y="${h / 2}" ${o.font} font-size="${s}" fill="${fill}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text>`;
  if (p.kind === "burst") {
    const pts = Array.from({ length: 24 }, (_, i) => {
      const a = (Math.PI * 2 * i) / 24 - Math.PI / 2;
      const rr = i % 2 === 0 ? 1 : 0.82;
      return `${n1(w / 2 + Math.cos(a) * (w / 2 + 26) * rr)},${n1(h / 2 + Math.sin(a) * (h / 2 + 34) * rr)}`;
    }).join(" ");
    return {
      w: w + 52,
      h: h + 68,
      body: `<g transform="translate(26 34)"><polygon points="${pts}" fill="${p.color}" filter="url(#mgs)"/>${label(INK, Math.round(size * 0.86))}</g>`,
    };
  }
  if (p.kind === "arrow") {
    return {
      w: w + 40,
      h,
      body:
        `<rect width="${w}" height="${h}" rx="14" fill="${p.color}" filter="url(#mgs)"/>` +
        `<polygon points="${w - 2},${n1(h * 0.24)} ${w + 36},${h / 2} ${w - 2},${n1(h * 0.76)}" fill="${p.color}"/>` +
        label(INK),
    };
  }
  const rx = p.kind === "chip" ? h / 2 : 20;
  return {
    w,
    h,
    body: `<rect width="${w}" height="${h}" rx="${rx}" fill="${p.color}" filter="url(#mgs)"/>${label(INK)}`,
  };
}

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

/** Animated SVG fragment for one popup layer (expects GRAPHIC_DEFS in the doc). */
export function drawMotionGraphic(
  raw: FramePopup,
  opts: { font: string; charW: number; caseText: (s: string) => string },
): string {
  const p: FramePopup = { ...raw, color: safeColor(raw.color, "#FFE600") };
  const type: TypeOpts = { font: opts.font, charW: opts.charW, text: opts.caseText(p.text) };

  let d: Drawn | null;
  switch (p.kind) {
    case "stat":
      d = drawStat(p);
      break;
    case "bars":
      d = drawBars(p, true);
      break;
    case "card":
      d = drawBars(p, false);
      break;
    case "meter":
      d = drawMeter(p);
      break;
    case "line":
      d = drawLine(p);
      break;
    case "compare":
      d = drawCompare(p);
      break;
    case "tier":
      d = drawTier(p);
      break;
    case "panel":
      d = drawPanel(p);
      break;
    case "checklist":
      d = drawChecklist(p);
      break;
    case "chips":
      d = drawChips(p);
      break;
    case "steps":
      d = drawSteps(p);
      break;
    case "prompt":
      d = drawPrompt(p);
      break;
    case "cta":
      d = drawCta(p);
      break;
    case "cover":
      d = drawCover(p);
      break;
    case "split":
      d = drawSplit(p);
      break;
    case "endcard":
      d = drawEndcard(p);
      break;
    case "art":
      d = drawArt(p) ?? drawSticker({ ...p, kind: "badge" }, type);
      break;
    case "underline":
      d = drawUnderline(p, type);
      break;
    case "stack":
      d = drawStack(p, type);
      break;
    case "orbit":
      d = drawOrbit(p, type);
      break;
    case "focus":
      d = drawFocus(p, type);
      break;
    case "glass":
      d = drawGlass(p, type);
      break;
    case "rotate":
      d = drawRotate(p, type);
      break;
    case "flip":
      d = drawFlip(p, type);
      break;
    case "wall":
      d = drawWall(p, type);
      break;
    case "marker":
      d = drawMarker(p, type);
      break;
    default:
      d = drawSticker(p, type);
  }

  const wide = p.kind === "tier" || p.kind === "panel" || p.kind === "split";
  const base = Math.max(0.55, Math.min(wide ? 1.05 : 1.5, p.scale || (wide ? 0.92 : 1)));
  const w = d.w * base;
  const h = d.h * base;
  // Keep the whole card inside the Reels safe zone.
  const cx = Math.max(w / 2 + 24, Math.min(G_W - w / 2 - 24, G_W * (wide ? 0.5 : p.x)));
  const cy = Math.max((wide ? 160 : 210) + h / 2, Math.min(1480 - h / 2, G_H * (wide ? Math.min(p.y, 0.34) : p.y)));

  const enterAnim: MotionAnimId = isMotionAnimId(p.enterAnim) ? p.enterAnim : "pop";
  const exitAnim: MotionAnimId = isMotionAnimId(p.exitAnim) ? p.exitAnim : "fade";
  const pose = motionPose(p.enter, p.exit, enterAnim, exitAnim);
  if (pose.opacity <= 0.01) return "";
  const scale = base * pose.scale;

  return (
    `<g opacity="${pose.opacity.toFixed(2)}" transform="translate(${n1(cx + pose.tx)} ${n1(cy + pose.ty)}) scale(${scale.toFixed(3)}) translate(${n1(-d.w / 2)} ${n1(-d.h / 2)})">` +
    d.body +
    `</g>`
  );
}

/** A settled (fully built) frame for previews and idea thumbnails. */
export function settledPopup(
  p: Omit<FramePopup, "enter" | "fill" | "exit" | "age">,
): FramePopup {
  return { ...p, enter: 1, fill: 1, exit: 0, age: 10 };
}
