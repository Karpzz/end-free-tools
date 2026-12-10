/**
 * Plans distinct B-roll cut sequences per script in a Clip Gen batch.
 * Uses Claude when available; always falls back to a hard diversity heuristic
 * so two exports never share the same ordered cut list when the pack allows.
 */

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  getClaudeModel,
} from "@/lib/claude";
import type { ClipGenAsset, ClipGenBrollMode } from "@/lib/clip-gen-shared";

export type DirectedCut = {
  file: string;
  /** Soft hint 0–1 through the source; render finalizes after probe. */
  seekHint?: number;
};

export type DirectedBrollPlan = Record<string, DirectedCut[]>;

type ScriptBrief = {
  id: string;
  title: string;
  stickyText: string;
  durationSec: number;
  job?: string;
};

const SEG_TARGET = 3;

function cutCountForDuration(durationSec: number): number {
  return Math.max(3, Math.min(8, Math.round(durationSec / SEG_TARGET) || 3));
}

function signatureOf(cuts: DirectedCut[]): string {
  return cuts.map((c) => c.file).join(">");
}

function setKey(cuts: DirectedCut[]): string {
  return [...new Set(cuts.map((c) => c.file))].sort().join("|");
}

function jaccard(a: DirectedCut[], b: DirectedCut[]): number {
  const A = new Set(a.map((c) => c.file));
  const B = new Set(b.map((c) => c.file));
  if (!A.size && !B.size) return 1;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  const union = A.size + B.size - inter;
  return union ? inter / union : 0;
}

/** Deterministic pack-aware plans: unique sequences + spread file usage. */
export function planBatchBrollHeuristic(args: {
  scripts: ScriptBrief[];
  assets: ClipGenAsset[];
  mode: ClipGenBrollMode;
}): DirectedBrollPlan {
  const assets = args.assets.filter((a) => a?.file);
  const out: DirectedBrollPlan = {};
  if (!assets.length || !args.scripts.length) return out;

  const useCount = new Map<string, number>();
  const usedSigs = new Set<string>();
  const usedSets = new Set<string>();
  const prior: DirectedCut[][] = [];

  for (let si = 0; si < args.scripts.length; si++) {
    const script = args.scripts[si]!;
    const n =
      args.mode === "single" ? 1 : cutCountForDuration(script.durationSec);

    let best: DirectedCut[] = [];
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 28; attempt++) {
      const rotated = [
        ...assets.slice((si + attempt) % assets.length),
        ...assets.slice(0, (si + attempt) % assets.length),
      ];
      // Prefer least-used first, then light shuffle among ties.
      const ranked = [...rotated].sort((a, b) => {
        const da = useCount.get(a.file) ?? 0;
        const db = useCount.get(b.file) ?? 0;
        if (da !== db) return da - db;
        return Math.random() - 0.5;
      });

      const picked: DirectedCut[] = [];
      const temp = new Map(useCount);
      for (let i = 0; i < n; i++) {
        const last = picked[picked.length - 1]?.file;
        const pool = ranked.filter((a) => a.file !== last);
        const list = pool.length ? pool : ranked;
        list.sort(
          (a, b) => (temp.get(a.file) ?? 0) - (temp.get(b.file) ?? 0),
        );
        const choice = list[0] ?? ranked[i % ranked.length]!;
        // Spread seek hints so the same file isn't reused at 0s.
        const priorSeeks = prior
          .flat()
          .filter((c) => c.file === choice.file)
          .map((c) => c.seekHint ?? 0);
        let seekHint = ((si * 0.17 + i * 0.23 + attempt * 0.09) % 0.82) + 0.05;
        for (let t = 0; t < 8; t++) {
          const cand = (seekHint + t * 0.11) % 0.85;
          if (priorSeeks.every((p) => Math.abs(p - cand) >= 0.12)) {
            seekHint = cand;
            break;
          }
        }
        picked.push({ file: choice.file, seekHint });
        temp.set(choice.file, (temp.get(choice.file) ?? 0) + 1);
      }

      const sig = signatureOf(picked);
      const sk = setKey(picked);
      if (usedSigs.has(sig)) continue;
      // Soft-reject near-identical file sets when pack has alternatives.
      if (
        assets.length >= n + 2 &&
        (usedSets.has(sk) ||
          prior.some((p) => jaccard(p, picked) > 0.72))
      ) {
        continue;
      }

      const uniqueBonus = new Set(picked.map((c) => c.file)).size;
      const freshBonus = picked.reduce(
        (s, c) => s + (useCount.has(c.file) ? 0 : 1),
        0,
      );
      const score = uniqueBonus * 3 + freshBonus * 2 - attempt * 0.01;
      if (score > bestScore) {
        bestScore = score;
        best = picked;
      }
      if (uniqueBonus >= Math.min(n, assets.length) && freshBonus >= 1) {
        best = picked;
        break;
      }
    }

    if (!best.length) {
      // Last resort: rotated single-file slices still vary seek hints.
      best = Array.from({ length: n }, (_, i) => {
        const asset = assets[(si + i) % assets.length]!;
        return {
          file: asset.file,
          seekHint: ((si * 0.2 + i * 0.25) % 0.8) + 0.05,
        };
      });
    }

    out[script.id] = best;
    usedSigs.add(signatureOf(best));
    usedSets.add(setKey(best));
    prior.push(best);
    for (const c of best) {
      useCount.set(c.file, (useCount.get(c.file) ?? 0) + 1);
    }
  }

  return out;
}

function validateClaudePlan(
  raw: unknown,
  scripts: ScriptBrief[],
  assets: ClipGenAsset[],
  mode: ClipGenBrollMode,
): DirectedBrollPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const plans = (raw as { plans?: unknown }).plans;
  if (!Array.isArray(plans)) return null;
  const byFile = new Map(assets.map((a) => [a.file, a]));
  const out: DirectedBrollPlan = {};
  const usedSigs = new Set<string>();

  for (const script of scripts) {
    const row = plans.find(
      (p) =>
        p &&
        typeof p === "object" &&
        String((p as { scriptId?: unknown }).scriptId ?? "") === script.id,
    ) as { cuts?: unknown } | undefined;
    if (!row || !Array.isArray(row.cuts) || !row.cuts.length) return null;

    const want = mode === "single" ? 1 : cutCountForDuration(script.durationSec);
    const cuts: DirectedCut[] = [];
    for (const c of row.cuts.slice(0, want)) {
      if (!c || typeof c !== "object") continue;
      const file = String((c as { file?: unknown }).file ?? "");
      if (!byFile.has(file)) continue;
      const seekRaw = Number((c as { seekHint?: unknown }).seekHint);
      const seekHint = Number.isFinite(seekRaw)
        ? Math.max(0, Math.min(0.9, seekRaw))
        : undefined;
      const last = cuts[cuts.length - 1]?.file;
      if (last === file && byFile.size > 1) continue;
      cuts.push({ file, seekHint });
    }
    while (cuts.length < want) {
      const fallback = assets[(cuts.length + scripts.indexOf(script)) % assets.length]!;
      if (cuts[cuts.length - 1]?.file === fallback.file && assets.length > 1) {
        const alt = assets.find((a) => a.file !== fallback.file) ?? fallback;
        cuts.push({ file: alt.file, seekHint: 0.2 + cuts.length * 0.1 });
      } else {
        cuts.push({
          file: fallback.file,
          seekHint: 0.15 + cuts.length * 0.12,
        });
      }
    }
    const sig = signatureOf(cuts);
    if (usedSigs.has(sig) && assets.length > want) return null;
    usedSigs.add(sig);
    out[script.id] = cuts;
  }

  return Object.keys(out).length === scripts.length ? out : null;
}

/**
 * Ask Claude for unique cut lists per script. Falls back to heuristic on
 * missing key / failure / invalid plan.
 */
export async function planBatchBroll(args: {
  scripts: ScriptBrief[];
  assets: ClipGenAsset[];
  mode?: ClipGenBrollMode;
  goal?: string;
}): Promise<DirectedBrollPlan> {
  const mode = args.mode === "single" ? "single" : "cuts";
  const heuristic = planBatchBrollHeuristic({
    scripts: args.scripts,
    assets: args.assets,
    mode,
  });
  if (!args.scripts.length || !args.assets.length) return heuristic;
  if (!getAnthropicApiKey()) return heuristic;

  const catalog = args.assets
    .map(
      (a, i) =>
        `${i}. file=${a.file} kind=${a.kind} name=${(a.originalName || a.file).slice(0, 80)}`,
    )
    .join("\n");
  const briefs = args.scripts
    .map((s, i) => {
      const n = mode === "single" ? 1 : cutCountForDuration(s.durationSec);
      return `${i}. id=${s.id} job=${s.job || "?"} dur=${s.durationSec}s cuts=${n} title=${JSON.stringify(s.title.slice(0, 80))} sticky=${JSON.stringify((s.stickyText || "").slice(0, 100))}`;
    })
    .join("\n");

  try {
    const raw = await claudeJsonCompletion<{
      plans?: {
        scriptId: string;
        cuts: { file: string; seekHint?: number }[];
      }[];
      reason?: string;
    }>({
      model: process.env.CLIP_GEN_BROLL_MODEL?.trim() || getClaudeModel(),
      maxTokens: 2200,
      systemExtra: [
        "You are a short-form B-roll editor for Instagram Reels / YouTube Shorts.",
        "Each output video MUST use a different ordered sequence of pack files.",
        "Do not reuse the same ordered cut list. Prefer underused files.",
        "Avoid consecutive duplicate files when alternatives exist.",
        "seekHint is 0–1 through the source clip (0=start). Vary seekHint when the same file appears in different videos.",
        "Only use file ids from the catalog exactly as given.",
      ].join(" "),
      userPrompt: [
        `Mode: ${mode}`,
        args.goal ? `Batch goal: ${args.goal.slice(0, 200)}` : "",
        `\nPack catalog:\n${catalog}`,
        `\nScripts (plan cuts for each):\n${briefs}`,
        `\nReturn JSON: { "plans": [ { "scriptId": "...", "cuts": [ { "file": "exact-file", "seekHint": 0.2 } ] } ], "reason": "short" }`,
        `Include every scriptId exactly once. cuts length must match the cuts= count (or 1 in single mode).`,
      ]
        .filter(Boolean)
        .join("\n"),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["plans", "reason"],
        properties: {
          reason: { type: "string" },
          plans: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["scriptId", "cuts"],
              properties: {
                scriptId: { type: "string" },
                cuts: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["file"],
                    properties: {
                      file: { type: "string" },
                      seekHint: { type: "number" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const validated = validateClaudePlan(raw, args.scripts, args.assets, mode);
    if (validated) {
      // Merge any missing scripts from heuristic.
      for (const s of args.scripts) {
        if (!validated[s.id]?.length && heuristic[s.id]) {
          validated[s.id] = heuristic[s.id]!;
        }
      }
      return validated;
    }
  } catch (err) {
    console.error("[clip-gen-broll-director] Claude plan failed", err);
  }

  return heuristic;
}

/** Resolve directed cuts against the live asset list. */
export function resolveDirectedCuts(
  directed: DirectedCut[] | undefined,
  assets: ClipGenAsset[],
): { asset: ClipGenAsset; seekHint?: number }[] {
  if (!directed?.length || !assets.length) return [];
  const byFile = new Map(assets.map((a) => [a.file, a]));
  const out: { asset: ClipGenAsset; seekHint?: number }[] = [];
  for (const c of directed) {
    const asset = byFile.get(c.file);
    if (!asset) continue;
    out.push({ asset, seekHint: c.seekHint });
  }
  return out;
}
