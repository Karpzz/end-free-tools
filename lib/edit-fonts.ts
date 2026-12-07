/**
 * Local caption fonts (END homepage + mr.iliquid + White Pill Inter).
 * Files live in /public/caption-fonts — preview uses CSS @font-face;
 * export embeds the same faces into SVG for sharp/librsvg.
 */

import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

export const CAPTION_FONT_DIR = path.join(process.cwd(), "public", "caption-fonts");

type Face = {
  family: string;
  file: string;
  weight: number;
  style?: "normal" | "italic";
};

/** Faces used by brand / Google downloads — sharp needs file:// URLs. */
const FACES: Face[] = [
  { family: "Inter", file: "Inter-Regular.otf", weight: 400 },
  { family: "Inter", file: "Inter-Medium.otf", weight: 500 },
  { family: "Inter", file: "Inter-SemiBold.otf", weight: 600 },
  { family: "Inter", file: "Inter-Bold.otf", weight: 700 },
  { family: "Inter", file: "Inter-Italic.otf", weight: 400, style: "italic" },
  { family: "Inter", file: "Inter-MediumItalic.otf", weight: 500, style: "italic" },
  { family: "Inter", file: "Inter-SemiBoldItalic.otf", weight: 600, style: "italic" },
  { family: "Inter", file: "Inter-BoldItalic.otf", weight: 700, style: "italic" },
  { family: "Raleway", file: "Raleway-Regular.woff2", weight: 400 },
  { family: "Raleway", file: "Raleway-SemiBold.ttf", weight: 600 },
  { family: "Raleway", file: "Raleway-Bold.ttf", weight: 700 },
  { family: "Geist", file: "Geist-Regular.woff2", weight: 400 },
  { family: "Geist", file: "Geist-SemiBold.woff2", weight: 600 },
  { family: "Geist", file: "Geist-Bold.woff2", weight: 700 },
  { family: "Area Normal", file: "AreaNormal-SemiBold.otf", weight: 600 },
  { family: "Neue Haas Grotesk", file: "NeueHaasDisplay-Roman.ttf", weight: 400 },
];

function faceUrl(file: string): string | null {
  const abs = path.join(CAPTION_FONT_DIR, file);
  if (!fs.existsSync(abs)) return null;
  return pathToFileURL(abs).href;
}

/** CSS @font-face block for browser preview (relative public URLs). */
export function captionFontsBrowserCss(): string {
  const lines: string[] = [];
  for (const f of FACES) {
    const publicPath = `/caption-fonts/${encodeURIComponent(f.file).replace(/%2F/g, "/")}`;
    // Keep readable paths for simple filenames.
    const href = `/caption-fonts/${f.file}`;
    const fmt = f.file.endsWith(".woff2")
      ? "woff2"
      : f.file.endsWith(".otf")
        ? "opentype"
        : "truetype";
    lines.push(
      `@font-face{font-family:'${f.family}';font-style:${f.style ?? "normal"};font-weight:${f.weight};font-display:swap;src:url('${href}') format('${fmt}');}`,
    );
    void publicPath;
  }
  return lines.join("\n");
}

/** Inject local @font-face rules into an SVG so sharp can paint custom type. */
export function embedCaptionFontsInSvg(svg: string): string {
  const rules: string[] = [];
  for (const f of FACES) {
    const url = faceUrl(f.file);
    if (!url) continue;
    const fmt = f.file.endsWith(".woff2")
      ? "woff2"
      : f.file.endsWith(".otf")
        ? "opentype"
        : "truetype";
    rules.push(
      `@font-face{font-family:'${f.family}';font-style:${f.style ?? "normal"};font-weight:${f.weight};src:url('${url}') format('${fmt}');}`,
    );
  }
  if (!rules.length) return svg;
  const style = `<defs><style type="text/css"><![CDATA[${rules.join("")}]]></style></defs>`;
  if (svg.includes("<defs>")) {
    return svg.replace("<defs>", `<defs><style type="text/css"><![CDATA[${rules.join("")}]]></style>`);
  }
  return svg.replace(/<svg([^>]*)>/, `<svg$1>${style}`);
}
