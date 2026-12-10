/**
 * Claude planner for Clip Content Machine queues.
 */

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  CLIP_GEN_BATCH_MAX,
  clampClipCount,
  clampClipDuration,
  formatViralPostsForClipGen,
  normalizeClipGenPlan,
  type ClipGenPlan,
  type ClipGenStyleId,
} from "@/lib/clip-gen-shared";

export type ClipGenPlanRequest = {
  goal: string;
  clipCount: number;
  niche?: string;
  audience?: string;
  businessName?: string;
  sourceText?: string;
  posts?: {
    title?: string;
    hook?: string;
    body?: string;
    coverText?: string;
    platform?: string;
    surface?: string;
    cta?: string;
  }[];
  defaultDurationSec?: number;
  style?: ClipGenStyleId;
};

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["strategyNote", "clips"],
  properties: {
    strategyNote: { type: "string" },
    clips: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "title",
          "stickyText",
          "body",
          "durationSec",
          "job",
          "why",
        ],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          stickyText: { type: "string" },
          body: { type: "string" },
          durationSec: { type: "number" },
          job: {
            type: "string",
            enum: ["reach", "trust", "proof", "desire"],
          },
          why: { type: "string" },
        },
      },
    },
  },
} as const;

function buildSourceBlock(req: ClipGenPlanRequest): string {
  const parts: string[] = [];
  if (req.posts?.length) {
    parts.push(
      "Platform posts (JSON):\n" +
        JSON.stringify(
          req.posts.slice(0, CLIP_GEN_BATCH_MAX),
          null,
          2,
        ).slice(0, 18000),
    );
    parts.push(
      "Flattened paste form:\n" +
        formatViralPostsForClipGen(req.posts, CLIP_GEN_BATCH_MAX),
    );
  }
  const text = String(req.sourceText ?? "").trim();
  if (text) {
    parts.push(`Source text / scripts / JSON:\n${text.slice(0, 16000)}`);
  }
  return parts.join("\n\n");
}

export async function planClipGenQueue(
  req: ClipGenPlanRequest,
): Promise<ClipGenPlan> {
  if (!getAnthropicApiKey()) {
    throw new Error(
      "Claude API key is not configured. Set ANTHROPIC_API_KEY or CLAUDEAPIKEY.",
    );
  }

  const goal = String(req.goal ?? "").trim();
  if (!goal) throw new Error("Goal is required.");

  const source = buildSourceBlock(req);
  if (!source.trim()) {
    throw new Error("Add source scripts, Viral posts, or paste JSON.");
  }

  const clipCount = clampClipCount(req.clipCount, 8);
  const defaultDurationSec = clampClipDuration(req.defaultDurationSec, 12);
  const skillMarkdown = loadSkillMarkdown("end-clip-content-machine");

  const raw = await claudeJsonCompletion<unknown>({
    skillMarkdown,
    systemExtra: [
      "You are END Software's clip content machine director.",
      "Plan sticky mid-screen B-roll captions only - not talking-head ASR karaoke.",
      "Caption style: soft multi-line centered mid text like lifestyle reels - 8 to 18 words total, about 3 to 5 words per line, even line lengths, never leave a single word alone on its own line, conversational.",
      "Never put Hook:/Beats:/CTA: labels on screen. Distill coverText and hooks into stickyText.",
      "Dissect source into the most useful captions for the stated goal.",
      `Return exactly ${clipCount} clips when the source supports it; invent tight variations only when needed to hit the count without repeating the same stickyText.`,
      "Never use em dashes or en dashes.",
      "Return only JSON matching the schema.",
    ].join(" "),
    userPrompt: [
      `Goal: ${goal}`,
      `Target batch size (pieces of content): ${clipCount}`,
      `Default duration hint (seconds): ${defaultDurationSec}`,
      req.businessName?.trim() ? `Business / creator: ${req.businessName.trim()}` : null,
      req.niche?.trim() ? `Niche: ${req.niche.trim()}` : null,
      req.audience?.trim() ? `Audience: ${req.audience.trim()}` : null,
      req.style ? `Preferred text style id: ${req.style}` : null,
      "",
      source,
      "",
      "Return strategyNote + clips[]. Each clip needs id, title, stickyText (multi-line caption OK), body, durationSec (6-24), job, why.",
    ]
      .filter((line) => line != null)
      .join("\n"),
    schema: PLAN_SCHEMA as unknown as Record<string, unknown>,
    // Large batches need more completion room (~120-180 tokens/clip).
    maxTokens: Math.min(16_000, Math.max(4096, clipCount * 220)),
  });

  const plan = normalizeClipGenPlan(raw, { clipCount, defaultDurationSec });
  if (!plan) {
    throw new Error("Claude returned an empty or invalid clip plan.");
  }
  return plan;
}
