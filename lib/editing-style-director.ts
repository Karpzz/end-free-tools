/**
 * Claude style director — picks the best curated caption/hook pack for a take
 * (template + caption Y + hook font) using stills + transcript + the style-pick skill.
 */

import fs from "fs/promises";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  getClaudeModel,
  loadSkillMarkdown,
  type ClaudeImage,
} from "@/lib/claude";
import { inferCaptionLayout } from "@/lib/edit-caption-layout";
import { letterboxClipCenterY } from "@/lib/edit-hooks";
import { CAPTION_FONTS, type CaptionFontId, type EditDoc } from "@/lib/edit-overlay";
import {
  STYLE_TEMPLATES,
  applyStyleTemplate,
  isStyleTemplateId,
  type StyleTemplateId,
} from "@/lib/edit-style-templates";
import type { EditingInput, VideoAnalysis } from "@/lib/editing";
import { jobFrame } from "@/lib/editing-director";

export const AUTO_STYLE_TEMPLATE = "auto";

export type StylePick = {
  styleTemplate: StyleTemplateId;
  captionY: number;
  hookFont: CaptionFontId;
  reason: string;
  vision: boolean;
  model: string;
};

const HOOK_FONT_IDS = new Set(CAPTION_FONTS.map((f) => f.id));

function clampY(n: number): number {
  if (!Number.isFinite(n)) return 0.58;
  return Math.max(0.22, Math.min(0.82, Math.round(n * 100) / 100));
}

function isHookFont(v: unknown): v is CaptionFontId {
  return typeof v === "string" && HOOK_FONT_IDS.has(v);
}

export function wantsAutoStyle(input: Pick<EditingInput, "styleTemplate">): boolean {
  const id = String(input.styleTemplate ?? "").trim();
  return !id || id === AUTO_STYLE_TEMPLATE || !isStyleTemplateId(id);
}

/** Cheap fallback when Claude is offline — uses formatGuess / transcript cues. */
export function heuristicStylePick(analysis: VideoAnalysis): StylePick {
  const layout =
    analysis.captionLayout ?? inferCaptionLayout(analysis.formatGuess ?? null);
  const fmt = `${analysis.formatGuess ?? ""} ${analysis.transcript ?? ""}`.toLowerCase();
  let styleTemplate: StyleTemplateId = "dual-pill";
  let hookFont: CaptionFontId = "clean";

  if (/cinema|letterbox|podcast|candle|moody|dark room|red light/.test(fmt)) {
    styleTemplate = "letterbox-serif";
    hookFont = "clean";
  } else if (/car|selfie|flashy|once\b|glass|aggressive/.test(fmt)) {
    styleTemplate = "glass-block";
    hookFont = "futura";
  } else if (/karaoke|tutorial|tip\b|list/.test(fmt)) {
    styleTemplate = "bare-karaoke";
    hookFont = "clean";
  } else if (/manifesto|uppercase|hustle|grind/.test(fmt)) {
    styleTemplate = "aspire-upper";
    hookFont = "clean";
  } else if (/calm|advice|soft|quiet/.test(fmt)) {
    styleTemplate = "soft-lower";
    hookFont = "clean";
  } else if (layout.captionSlot === "lower" || layout.captionSlot === "chest") {
    styleTemplate = "dual-pill";
    hookFont = "clean";
  }

  const captionY =
    styleTemplate === "letterbox-serif"
      ? letterboxClipCenterY()
      : clampY(layout.captionY ?? 0.62);

  return {
    styleTemplate,
    captionY,
    hookFont,
    reason: "Heuristic pick from format / transcript cues.",
    vision: false,
    model: "none",
  };
}

function sanitizePick(raw: Record<string, unknown> | null, analysis: VideoAnalysis): StylePick {
  const fallback = heuristicStylePick(analysis);
  if (!raw) return fallback;
  const styleTemplate = isStyleTemplateId(raw.styleTemplate)
    ? raw.styleTemplate
    : fallback.styleTemplate;
  const pack = STYLE_TEMPLATES.find((t) => t.id === styleTemplate);
  const defaultHook =
    (pack?.hookLook.font as CaptionFontId | undefined) || fallback.hookFont;
  const hookFont = isHookFont(raw.hookFont) ? raw.hookFont : defaultHook;
  const captionY =
    styleTemplate === "letterbox-serif"
      ? letterboxClipCenterY()
      : clampY(typeof raw.captionY === "number" ? raw.captionY : fallback.captionY);
  const reason = String(raw.reason ?? fallback.reason)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  return {
    styleTemplate,
    captionY,
    hookFont,
    reason: reason || fallback.reason,
    vision: true,
    model: getClaudeModel(),
  };
}

/** Apply a style pick onto an edit doc (template + caption Y + hook font). */
export function applyStylePick(doc: EditDoc, pick: StylePick): EditDoc {
  const next = applyStyleTemplate(doc, pick.styleTemplate);
  const letterbox = pick.styleTemplate === "letterbox-serif";
  return {
    ...next,
    look: {
      ...next.look,
      y: letterbox ? letterboxClipCenterY() : pick.captionY,
    },
    hookLook: {
      ...next.hookLook,
      font: pick.hookFont || next.hookLook.font,
    },
  };
}

/**
 * Look at mid + early stills and pick the best pack.
 * Falls back to heuristics when the API key is missing or the call fails.
 */
export async function pickEditStyle(args: {
  jobId: string;
  analysis: VideoAnalysis;
  input?: EditingInput;
}): Promise<StylePick> {
  const { jobId, analysis } = args;
  const durationSec = Math.max(0.5, analysis.durationSec);
  const fallback = heuristicStylePick(analysis);

  if (!getAnthropicApiKey()) return fallback;

  const times = [
    Math.min(durationSec * 0.12, Math.max(0.2, durationSec - 0.2)),
    Math.min(durationSec * 0.45, Math.max(0.4, durationSec - 0.15)),
  ];

  const frames = await Promise.all(
    times.map(async (t) => {
      const file = await jobFrame({ jobId, t, width: 540 });
      if (!file) return null;
      return (await fs.readFile(file)).toString("base64");
    }),
  );
  const images: ClaudeImage[] = frames
    .map((data, i) =>
      data
        ? {
            label: `Still ${i + 1} @ ${times[i]!.toFixed(1)}s (9:16). y=0 top, y=1 bottom.`,
            mediaType: "image/jpeg" as const,
            data,
          }
        : null,
    )
    .filter(Boolean) as ClaudeImage[];

  const catalog = STYLE_TEMPLATES.map(
    (t) => `- ${t.id}: ${t.label} — ${t.hint}. ${t.summary}`,
  ).join("\n");
  const fonts = CAPTION_FONTS.map((f) => `${f.id} (${f.label}, ${f.kind})`).join(", ");
  const layout = analysis.captionLayout;
  const spoken = (analysis.transcript ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 900);

  try {
    const raw = await claudeJsonCompletion<Record<string, unknown>>({
      model: process.env.EDITING_STYLE_MODEL?.trim() || getClaudeModel(),
      skillMarkdown: loadSkillMarkdown("end-editing-style-pick"),
      maxTokens: 600,
      images,
      systemExtra:
        "You are a senior short-form editor for Mr Illiquid. Pick one curated pack that fits the footage. Compact JSON only.",
      userPrompt: [
        `Creator: ${args.input?.businessName?.trim() || "n/a"}`,
        `Niche: ${args.input?.niche?.trim() || "n/a"}`,
        `Brand voice: ${args.input?.brandVoice?.trim() || "n/a"}`,
        `Format guess: ${analysis.formatGuess ?? "unknown"}`,
        `Duration: ${durationSec.toFixed(1)}s`,
        layout
          ? `Face band: top=${layout.faceTop.toFixed(2)} bottom=${layout.faceBottom.toFixed(2)} suggestedCaptionY=${layout.captionY.toFixed(2)} slot=${layout.captionSlot}`
          : "Face band: unknown",
        `Transcript (trim):\n${spoken || "(none)"}`,
        `\nPack catalog:\n${catalog}`,
        `\nHook fonts: ${fonts}`,
        `\nReturn JSON: { "styleTemplate": "<id>", "captionY": 0.0-1.0, "hookFont": "<id>", "reason": "<short>" }`,
      ].join("\n"),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["styleTemplate", "captionY", "hookFont", "reason"],
        properties: {
          styleTemplate: {
            type: "string",
            enum: STYLE_TEMPLATES.map((t) => t.id),
          },
          captionY: { type: "number" },
          hookFont: { type: "string" },
          reason: { type: "string" },
        },
      },
    });
    const pick = sanitizePick(raw, analysis);
    return { ...pick, vision: images.length > 0, model: getClaudeModel() };
  } catch (err) {
    console.error("[editing-style-director] pick failed", err);
    return fallback;
  }
}
