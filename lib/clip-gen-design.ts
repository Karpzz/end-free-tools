/**
 * Claude freeform sticky caption designs for Clip Content Machine.
 */

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  normalizeCaptionDesign,
  type ClipGenCaptionDesign,
  type ClipGenPlannedClip,
} from "@/lib/clip-gen-shared";

const DESIGN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["designs"],
  properties: {
    designs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "captionDesign"],
        properties: {
          id: { type: "string" },
          stickyText: { type: "string" },
          captionDesign: {
            type: "object",
            additionalProperties: false,
            required: [
              "fontFamily",
              "weight",
              "fill",
              "casing",
              "effect",
            ],
            properties: {
              fontFamily: { type: "string" },
              weight: { type: "number" },
              fill: { type: "string" },
              casing: { type: "string" },
              effect: { type: "string" },
              shadowColor: { type: "string" },
              strokeColor: { type: "string" },
              boxColor: { type: "string" },
              italic: { type: "boolean" },
              letterbox: { type: "boolean" },
              y: { type: "number" },
              sizeScale: { type: "number" },
              note: { type: "string" },
            },
          },
        },
      },
    },
  },
} as const;

export type ClipGenDesignResult = {
  id: string;
  captionDesign: ClipGenCaptionDesign;
  stickyText?: string;
};

export async function designClipCaptions(opts: {
  clips: ClipGenPlannedClip[];
  goal?: string;
  niche?: string;
}): Promise<ClipGenDesignResult[]> {
  if (!getAnthropicApiKey()) {
    throw new Error(
      "Claude API key is not configured. Set ANTHROPIC_API_KEY or CLAUDEAPIKEY.",
    );
  }
  if (!opts.clips.length) throw new Error("No clips to design.");

  const skillMarkdown = loadSkillMarkdown("end-clip-caption-design");
  const raw = await claudeJsonCompletion<{
    designs?: {
      id?: string;
      stickyText?: string;
      captionDesign?: unknown;
    }[];
  }>({
    skillMarkdown,
    systemExtra: [
      "You are END Software's caption art director for sticky mid B-roll posts.",
      "Invent freeform captionDesign objects - do not only copy Soft Lower or Letterbox.",
      "Keep text phone-readable, centered, multi-line friendly.",
      "Return only JSON matching the schema.",
    ].join(" "),
    userPrompt: [
      opts.goal?.trim() ? `Goal: ${opts.goal.trim()}` : null,
      opts.niche?.trim() ? `Niche: ${opts.niche.trim()}` : null,
      "",
      "Clips:",
      JSON.stringify(
        opts.clips.map((c) => ({
          id: c.id,
          title: c.title,
          stickyText: c.stickyText,
          job: c.job,
          durationSec: c.durationSec,
        })),
        null,
        2,
      ),
      "",
      "Return one design per clip id.",
    ]
      .filter((l) => l != null)
      .join("\n"),
    schema: DESIGN_SCHEMA as unknown as Record<string, unknown>,
    maxTokens: Math.min(12_000, Math.max(2500, opts.clips.length * 280)),
  });

  const list = Array.isArray(raw?.designs) ? raw.designs : [];
  const byId = new Map<string, ClipGenDesignResult>();
  const byIndex: (ClipGenDesignResult | undefined)[] = [];
  list.forEach((row, i) => {
    const design = normalizeCaptionDesign(row?.captionDesign);
    if (!design) return;
    const id = String(row?.id ?? "").trim() || opts.clips[i]?.id || `c${i + 1}`;
    const result: ClipGenDesignResult = {
      id,
      captionDesign: design,
      stickyText: row?.stickyText
        ? String(row.stickyText).trim().slice(0, 180)
        : undefined,
    };
    byId.set(id, result);
    byIndex[i] = result;
  });

  // Ensure every clip gets a design; fall back to a clean soft white look.
  return opts.clips.map((c, i) => {
    const hit = byId.get(c.id) ?? byIndex[i];
    if (hit) {
      return { ...hit, id: c.id };
    }
    return {
      id: c.id,
      captionDesign: {
        fontFamily: "Helvetica, Arial, sans-serif",
        weight: 600,
        fill: "#FFFFFF",
        casing: "lower",
        effect: "shadow",
        shadowColor: "#000000",
        y: 0.5,
        sizeScale: 0.95,
        note: "fallback soft lower",
      },
    };
  });
}
