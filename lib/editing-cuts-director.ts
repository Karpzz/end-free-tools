/**
 * Claude cut director - keeps only common-sense removals (head/tail fluff,
 * long dead air, false starts). Rejects breath pauses and micro jump-cuts.
 */

import fs from "fs/promises";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  getClaudeModel,
  loadSkillMarkdown,
  type ClaudeImage,
} from "@/lib/claude";
import {
  cutOptsForPacing,
  silenceCuts,
  type CutPacingId,
  type EditRange,
  type EditWord,
} from "@/lib/edit-overlay";
import type { EditingInput, VideoAnalysis } from "@/lib/editing";
import { jobFrame } from "@/lib/editing-director";

const r2 = (n: number) => Math.round(n * 100) / 100;

function clip(c: EditRange, durationSec: number): EditRange | null {
  const start = r2(Math.max(0, c.start));
  const end = r2(Math.min(durationSec, c.end));
  if (end - start < 0.35) return null;
  return { start, end };
}

function mergeCuts(cuts: EditRange[], durationSec: number): EditRange[] {
  const sorted = [...cuts].sort((a, b) => a.start - b.start);
  const out: EditRange[] = [];
  for (const c of sorted) {
    const next = clip(c, durationSec);
    if (!next) continue;
    const prev = out[out.length - 1];
    if (prev && next.start <= prev.end + 0.1) {
      prev.end = Math.max(prev.end, next.end);
    } else {
      out.push(next);
    }
  }
  return out;
}

/** Heuristic candidates - already conservative. */
export function proposeCuts(args: {
  words: EditWord[];
  durationSec: number;
  pacing?: CutPacingId | string | null;
}): EditRange[] {
  return silenceCuts(args.words, args.durationSec, cutOptsForPacing(args.pacing));
}

/**
 * Ask Claude which proposed cuts to keep, using transcript + stills at joins.
 * Falls back to the heuristic list when the API is offline or the call fails.
 */
export async function refineCutsWithClaude(args: {
  jobId: string;
  analysis: VideoAnalysis;
  input?: EditingInput;
  proposed?: EditRange[];
}): Promise<EditRange[]> {
  const durationSec = Math.max(0.5, args.analysis.durationSec);
  const words = args.analysis.words ?? [];
  const proposed =
    args.proposed?.length
      ? args.proposed
      : proposeCuts({
          words,
          durationSec,
          pacing: args.input?.pacing ?? "smooth",
        });

  if (!proposed.length || !words.length) return proposed;
  if (!getAnthropicApiKey()) return proposed;

  // Sample stills at the join (end of cut ≈ resume frame) for up to 6 cuts.
  const sample = proposed
    .slice()
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .slice(0, 6);

  const frames = await Promise.all(
    sample.map(async (c) => {
      const t = Math.min(durationSec - 0.05, Math.max(0.05, c.end));
      const file = await jobFrame({ jobId: args.jobId, t, width: 432 });
      if (!file) return null;
      return {
        cut: c,
        data: (await fs.readFile(file)).toString("base64"),
        t,
      };
    }),
  );

  const images: ClaudeImage[] = frames
    .filter(Boolean)
    .map((f) => ({
      label: `Resume frame after cut ${f!.cut.start.toFixed(2)}-${f!.cut.end.toFixed(2)}s (join @ ${f!.t.toFixed(2)}s). Prefer cuts where pose/gaze match across the join.`,
      mediaType: "image/jpeg" as const,
      data: f!.data,
    }));

  const spoken = words
    .map((w) => `${w.start.toFixed(2)} ${w.word}`)
    .join(" | ")
    .slice(0, 3500);

  const catalog = proposed
    .map(
      (c, i) =>
        `${i}: ${c.start.toFixed(2)}-${c.end.toFixed(2)} (${(c.end - c.start).toFixed(2)}s)`,
    )
    .join("\n");

  try {
    const raw = await claudeJsonCompletion<{
      keepIndexes?: number[];
      cuts?: { start: number; end: number }[];
      reason?: string;
    }>({
      model: process.env.EDITING_CUTS_MODEL?.trim() || getClaudeModel(),
      skillMarkdown: loadSkillMarkdown("end-editing-cuts"),
      maxTokens: 900,
      images,
      systemExtra:
        "You are a senior short-form editor. Prefer fewer, invisible cuts. Never approve breath pauses or micro jump-cuts.",
      userPrompt: [
        `Duration: ${durationSec.toFixed(1)}s`,
        `Creator: ${args.input?.businessName?.trim() || "n/a"}`,
        `Pacing preset: ${args.input?.pacing || "smooth"}`,
        `\nWord timeline (start word):\n${spoken}`,
        `\nProposed cuts (index: start-end):\n${catalog}`,
        `\nReturn JSON: { "keepIndexes": [0,2], "reason": "short" }`,
        `Only keepIndexes that are true mistakes, long dead air, or useless head/tail.`,
        `If unsure, omit the index (keep the speech).`,
      ].join("\n"),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["keepIndexes", "reason"],
        properties: {
          keepIndexes: { type: "array", items: { type: "number" } },
          reason: { type: "string" },
        },
      },
    });

    const indexes = Array.isArray(raw.keepIndexes)
      ? raw.keepIndexes
          .map((n) => Math.round(Number(n)))
          .filter((n) => n >= 0 && n < proposed.length)
      : [];

    // Empty keep list from Claude → trust heuristic (model may over-prune).
    if (!indexes.length) return proposed;

    const kept = mergeCuts(
      indexes.map((i) => proposed[i]!),
      durationSec,
    );
    return kept.length ? kept : proposed;
  } catch (err) {
    console.error("[editing-cuts-director] refine failed", err);
    return proposed;
  }
}

/** Build final cuts for a first render - heuristic, then Claude refine when possible. */
export async function buildSmartCuts(args: {
  jobId: string;
  analysis: VideoAnalysis;
  input?: EditingInput;
}): Promise<EditRange[]> {
  const proposed = proposeCuts({
    words: args.analysis.words ?? [],
    durationSec: args.analysis.durationSec,
    pacing: args.input?.pacing ?? "smooth",
  });
  return refineCutsWithClaude({
    jobId: args.jobId,
    analysis: args.analysis,
    input: args.input,
    proposed,
  });
}
