/**
 * Client-safe sticky caption SVG for Clip Content Machine.
 * Mid-frame captions only — no talking-head hooks.
 */

import { letterboxClipCenterY, LETTERBOX_BAR } from "@/lib/edit-hooks";
import {
  CAPTION_FONTS,
  CAPTION_SIZES,
  OUT_H,
  OUT_W,
  type CaptionFontId,
  type CaptionSizeId,
} from "@/lib/edit-overlay";
import { getStyleTemplate } from "@/lib/edit-style-templates";
import type {
  ClipGenCaptionDesign,
  ClipGenStyleId,
} from "@/lib/clip-gen-shared";

const W = OUT_W;
const H = OUT_H;

/** Short dummy sticky for style picker / phone preview cards. */
export const CLIP_GEN_PREVIEW_STICKY = "you got this now";

function applyCasing(
  text: string,
  casing: "lower" | "upper" | "default" | undefined,
  uppercase?: boolean,
): string {
  if (casing === "lower") return text.toLocaleLowerCase("en-US");
  if (casing === "upper" || uppercase) return text.toLocaleUpperCase("en-US");
  return text;
}

function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Soft sticky lines: ~4 words each, even lengths — no 4+1 orphan stacks. */
function wrapLines(
  text: string,
  maxChars: number,
  maxLines: number,
  targetWordsPerLine = 4,
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return [""];
  if (words.length === 1) return [words[0]!];

  const maxWords = Math.max(3, Math.min(5, targetWordsPerLine + 1));

  // Prefer even packs (~4 words). Drop line count rather than leave a 1-word tail.
  let lineCount = Math.min(
    maxLines,
    Math.max(1, Math.ceil(words.length / targetWordsPerLine)),
  );
  while (
    lineCount > 1 &&
    Math.floor(words.length / lineCount) < 2 &&
    words.length >= 2
  ) {
    lineCount -= 1;
  }
  // 6 words → 3+3 (not 5+1); 9 → 3+3+3; 5 → 3+2
  while (
    lineCount > 1 &&
    words.length - (lineCount - 1) * maxWords < 2
  ) {
    lineCount -= 1;
  }

  const lines: string[] = [];
  let idx = 0;
  for (let i = 0; i < lineCount; i++) {
    const remainingWords = words.length - idx;
    const remainingLines = lineCount - i;
    let take = Math.ceil(remainingWords / remainingLines);
    take = Math.max(1, Math.min(maxWords, take));

    // Keep last line from becoming a single word when we can steal earlier.
    const leftAfter = remainingWords - take;
    if (remainingLines > 1 && leftAfter === 1) {
      take = Math.max(2, take - 1);
    }

    const chunk: string[] = [];
    while (chunk.length < take && idx < words.length) {
      const trial = [...chunk, words[idx]!].join(" ");
      if (chunk.length > 0 && trial.length > maxChars) break;
      chunk.push(words[idx]!);
      idx += 1;
    }
    if (!chunk.length && idx < words.length) {
      chunk.push(words[idx]!);
      idx += 1;
    }
    if (chunk.length) lines.push(chunk.join(" "));
  }

  while (idx < words.length && lines.length < maxLines) {
    const rest: string[] = [];
    while (idx < words.length) {
      const trial = [...rest, words[idx]!].join(" ");
      if (rest.length > 0 && (trial.length > maxChars || rest.length >= maxWords)) {
        break;
      }
      rest.push(words[idx]!);
      idx += 1;
    }
    if (rest.length) lines.push(rest.join(" "));
    else break;
  }
  if (idx < words.length && lines.length) {
    lines[lines.length - 1] = `${lines[lines.length - 1]} ${words.slice(idx).join(" ")}`;
  }

  return balanceOrphanLines(lines, maxChars, maxWords);
}

/** Merge / rebalance so we never paint a lonely one-word line when avoidable. */
function balanceOrphanLines(
  lines: string[],
  maxChars: number,
  maxWords: number,
): string[] {
  const parts = lines
    .map((l) => l.split(/\s+/).filter(Boolean))
    .filter((p) => p.length > 0);
  if (parts.length < 2) return parts.map((p) => p.join(" "));

  for (let i = parts.length - 1; i > 0; i--) {
    if (parts[i]!.length !== 1) continue;
    const prev = parts[i - 1]!;
    const merged = [...prev, ...parts[i]!];
    if (merged.length <= maxWords && merged.join(" ").length <= maxChars) {
      parts[i - 1] = merged;
      parts.splice(i, 1);
      continue;
    }
    // Split evenly across the two lines (e.g. 5+1 → 3+3, 4+1 → 3+2).
    const mid = Math.ceil(merged.length / 2);
    parts[i - 1] = merged.slice(0, mid);
    parts[i] = merged.slice(mid);
  }

  return parts.map((p) => p.join(" "));
}

type StickyPaint = {
  family: string;
  weight: number;
  fill: string;
  casing: "lower" | "upper" | "default";
  effect: ClipGenCaptionDesign["effect"];
  shadow: string;
  stroke: string;
  boxColor: string;
  italic: boolean;
  letterbox: boolean;
  y: number;
  sizeScale: number;
  charW: number;
  templateId?: ClipGenStyleId;
};

function paintFromTemplate(style: ClipGenStyleId): StickyPaint {
  const template = getStyleTemplate(style);
  const look = template.captionLook;
  const fontId = (look.font || "clean") as CaptionFontId;
  const font =
    CAPTION_FONTS.find((f) => f.id === fontId) ??
    CAPTION_FONTS.find((f) => f.id === "clean")!;
  return {
    family: font.family,
    weight: look.bold === false ? Math.min(500, font.weight) : font.weight,
    fill: look.textColor || "#FFFFFF",
    casing:
      look.casing === "lower" || look.casing === "upper" ? look.casing : "default",
    effect: (look.effect as StickyPaint["effect"]) || "shadow",
    shadow: look.shadowColor || "#000000",
    stroke: look.strokeColor || "#000000",
    boxColor: look.boxColor || "#0B0B0B",
    italic: Boolean(look.italic),
    letterbox: style === "letterbox-serif",
    y:
      typeof look.y === "number" && Number.isFinite(look.y)
        ? Math.max(0.35, Math.min(0.65, look.y))
        : 0.5,
    sizeScale:
      typeof look.scale === "number" && Number.isFinite(look.scale)
        ? look.scale
        : 1,
    charW: font.charW || 0.56,
    templateId: style,
  };
}

function paintFromDesign(design: ClipGenCaptionDesign): StickyPaint {
  return {
    family: design.fontFamily,
    weight: design.weight,
    fill: design.fill,
    casing: design.casing,
    effect: design.effect,
    shadow: design.shadowColor || "#000000",
    stroke: design.strokeColor || "#000000",
    boxColor: design.boxColor || "#0B0B0B",
    italic: Boolean(design.italic),
    letterbox: Boolean(design.letterbox),
    y: typeof design.y === "number" ? design.y : 0.5,
    sizeScale: typeof design.sizeScale === "number" ? design.sizeScale : 1,
    charW: 0.56,
  };
}

/**
 * Sticky mid-frame SVG for B-roll posts: smaller type, more lines, dead-center.
 * Template paint or freeform Claude captionDesign. No hooks.
 */
export function buildStickyScriptSvg(
  body: string,
  style: ClipGenStyleId,
  design?: ClipGenCaptionDesign | null,
): string {
  const paint = design ? paintFromDesign(design) : paintFromTemplate(style);
  const sizePreset =
    CAPTION_SIZES.find((s) => s.id === ("sm" as CaptionSizeId)) ??
    CAPTION_SIZES[0]!;

  // Sticky posts sit quieter than talking-head hooks — bias down so 4–5 words fit.
  const fontSize = Math.round(
    Math.max(30, Math.min(52, sizePreset.captions * paint.sizeScale * 0.58)),
  );
  // Wide enough for ~4–5 words per line on 1080.
  const maxChars = Math.max(18, Math.floor((W * 0.9) / (fontSize * paint.charW)));
  const maxLines = 8;
  // Layout owns breaks — flatten model newlines so we don't keep 4+1 orphans.
  const raw = applyCasing(
    (body.replace(/\r\n/g, "\n").trim() || "…").replace(/\n+/g, " "),
    paint.casing,
  );
  const lines = wrapLines(raw, maxChars, maxLines, 4);

  const lineGap = Math.round(fontSize * 1.28);
  const cy = paint.letterbox
    ? Math.round(H * letterboxClipCenterY())
    : Math.round(H * paint.y);
  const startY = cy - ((lines.length - 1) * lineGap) / 2;
  const barH = Math.round(H * LETTERBOX_BAR);

  const longest = lines.reduce((a, b) => (a.length >= b.length ? a : b), "");
  const approxW = Math.round(
    Math.max(1, longest.length) * fontSize * paint.charW + fontSize * 0.5,
  );
  const blockH = Math.round(lines.length * lineGap + fontSize * 0.35);
  const blockTop = Math.round(startY - fontSize * 0.55);

  let backdrop = "";
  if (
    paint.effect === "box" ||
    paint.templateId === "white-pill" ||
    paint.templateId === "pink-pill"
  ) {
    const padX = Math.round(fontSize * 0.55);
    const padY = Math.round(fontSize * 0.35);
    const rx = Math.round(fontSize * 0.35);
    backdrop = `<rect x="${W / 2 - approxW / 2 - padX}" y="${blockTop - padY}" width="${approxW + padX * 2}" height="${blockH + padY * 2}" rx="${rx}" fill="${esc(paint.boxColor)}" fill-opacity="${paint.templateId === "pink-pill" ? 0.92 : 0.78}"/>`;
  } else if (paint.effect === "glass" || paint.templateId === "glass-block") {
    const padX = Math.round(fontSize * 0.6);
    const padY = Math.round(fontSize * 0.4);
    const rx = Math.round(fontSize * 0.28);
    backdrop = `<rect x="${W / 2 - approxW / 2 - padX}" y="${blockTop - padY}" width="${approxW + padX * 2}" height="${blockH + padY * 2}" rx="${rx}" fill="#FFFFFF" fill-opacity="0.14"/>`;
  }

  const textNodes = lines
    .map((line, i) => {
      const y = Math.round(startY + i * lineGap);
      const attrs = `font-family="${esc(paint.family)}" font-style="${paint.italic ? "italic" : "normal"}" font-weight="${paint.weight}" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central"`;
      let under = "";
      if (paint.effect === "glow") {
        under = `<text x="${W / 2}" y="${y}" ${attrs} fill="${esc(paint.shadow)}" fill-opacity="0.55" filter="url(#glow)">${esc(line)}</text>`;
      } else if (
        paint.effect === "shadow" ||
        paint.effect === "box" ||
        paint.effect === "glass"
      ) {
        under = `<text x="${W / 2 + 2}" y="${y + 3}" ${attrs} fill="${esc(paint.shadow)}" fill-opacity="0.65">${esc(line)}</text>`;
      } else if (paint.effect === "stroke") {
        under = `<text x="${W / 2}" y="${y}" ${attrs} fill="none" stroke="${esc(paint.stroke)}" stroke-width="${Math.max(4, Math.round(fontSize * 0.1))}" stroke-linejoin="round">${esc(line)}</text>`;
      }
      const main =
        paint.effect === "stroke"
          ? `<text x="${W / 2}" y="${y}" ${attrs} fill="${esc(paint.fill)}" stroke="${esc(paint.stroke)}" stroke-width="${Math.max(4, Math.round(fontSize * 0.1))}" stroke-linejoin="round" paint-order="stroke fill">${esc(line)}</text>`
          : `<text x="${W / 2}" y="${y}" ${attrs} fill="${esc(paint.fill)}">${esc(line)}</text>`;
      return `${under}${main}`;
    })
    .join("");

  const bars = paint.letterbox
    ? `<rect x="0" y="0" width="${W}" height="${barH}" fill="#000"/><rect x="0" y="${H - barH}" width="${W}" height="${barH}" fill="#000"/>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="7" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  ${bars}
  ${backdrop}
  ${textNodes}
</svg>`;
}
