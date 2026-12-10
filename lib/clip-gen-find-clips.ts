/**
 * Auto-find B-roll for Clip Machine from source scripts / goal.
 * Plans visual search queries → stock search → downloads into tmp/clip-gen-found.
 */

import { randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";

import { claudeJsonCompletion, getAnthropicApiKey } from "@/lib/claude";
import { CLIP_GEN_BROLL_MAX } from "@/lib/clip-gen-shared";
import {
  downloadStockAsMp4,
  searchStock,
  withPublicThumbs,
  type StockOption,
  type StockProvider,
} from "@/lib/editing-stock";

const FIND_ID_RE = /^[a-f0-9]{24}$/;
const FIND_TTL_MS = 6 * 60 * 60 * 1000;
/** Keep auto-find snappy - still enough for multi-cut batches. */
export const CLIP_GEN_FIND_MAX = Math.min(48, CLIP_GEN_BROLL_MAX);

export type ClipGenFoundClip = {
  file: string;
  title: string;
  thumb: string | null;
  provider: StockProvider;
  id: string;
  kind: "video" | "still";
};

export type ClipGenFoundMeta = {
  findId: string;
  createdAt: string;
  queries: string[];
  clips: ClipGenFoundClip[];
};

export function isValidClipGenFindId(id: unknown): id is string {
  return typeof id === "string" && FIND_ID_RE.test(id);
}

export function clipGenFoundRoot(): string {
  return path.join(process.cwd(), "tmp", "clip-gen-found");
}

export function clipGenFoundDir(findId: string): string {
  if (!isValidClipGenFindId(findId)) throw new Error("Invalid find id.");
  return path.join(clipGenFoundRoot(), findId);
}

export async function purgeExpiredClipGenFinds(now = Date.now()): Promise<void> {
  const root = clipGenFoundRoot();
  let entries: string[];
  try {
    entries = await fs.readdir(root);
  } catch {
    return;
  }
  await Promise.all(
    entries.map(async (name) => {
      if (!isValidClipGenFindId(name)) return;
      const dir = path.join(root, name);
      try {
        const stat = await fs.stat(dir);
        if (now - stat.mtimeMs > FIND_TTL_MS) {
          await fs.rm(dir, { recursive: true, force: true });
        }
      } catch {
        /* gone */
      }
    }),
  );
}

export async function readClipGenFoundMeta(
  findId: string,
): Promise<ClipGenFoundMeta | null> {
  if (!isValidClipGenFindId(findId)) return null;
  try {
    const raw = await fs.readFile(
      path.join(clipGenFoundDir(findId), "meta.json"),
      "utf8",
    );
    return JSON.parse(raw) as ClipGenFoundMeta;
  } catch {
    return null;
  }
}

function fallbackQueries(sourceText: string, niche?: string): string[] {
  const lines = sourceText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l && !/^-+$/.test(l) && l.length > 8)
    .slice(0, 8);
  const base = lines.map((l) =>
    l
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter((w) => w.length > 2)
      .slice(0, 5)
      .join(" "),
  );
  const seeded = [
    niche ? `${niche} lifestyle` : "",
    "luxury car night city",
    "private jet cabin window",
    "person working laptop desk",
    "city skyline dusk aerial",
    "handshake business meeting",
  ].filter(Boolean);
  return [...base, ...seeded].filter(Boolean).slice(0, 8);
}

async function planSearchQueries(args: {
  sourceText: string;
  goal?: string;
  niche?: string;
  audience?: string;
  maxQueries: number;
}): Promise<string[]> {
  const source = args.sourceText.trim().slice(0, 6000);
  if (!source) return fallbackQueries("", args.niche);

  if (!getAnthropicApiKey()) {
    return fallbackQueries(source, args.niche);
  }

  try {
    const raw = await claudeJsonCompletion<{ queries?: unknown }>({
      skipSchema: true,
      maxTokens: 900,
      systemExtra:
        "You plan B-roll search queries for short-form sticky caption videos. JSON only.",
      userPrompt: [
        `Write ${args.maxQueries} concrete stock-video search queries that match this source.`,
        "Each query: 3 to 6 words, filmable objects/places/actions only.",
        "No abstract words (mindset, growth, success, vibes). No brand names. No cinematic.",
        "Prefer lifestyle / wealth / work / travel / cars when the source fits; otherwise match the niche literally.",
        "Diversify - do not repeat the same scene.",
        args.goal ? `Goal: ${args.goal}` : null,
        args.niche ? `Niche: ${args.niche}` : null,
        args.audience ? `Audience: ${args.audience}` : null,
        "",
        "Source:",
        source,
        "",
        'Return {"queries":["luxury supercar night drive","woman typing laptop cafe"]}',
      ]
        .filter((l) => l != null)
        .join("\n"),
    });
    const list = Array.isArray(raw.queries)
      ? raw.queries
          .map((q) => String(q ?? "").replace(/[\u2013\u2014]/g, "-").trim())
          .filter((q) => q.length >= 6 && q.length <= 80)
      : [];
    if (list.length) return [...new Set(list)].slice(0, args.maxQueries);
  } catch (err) {
    console.warn("[clip-gen-find] query plan failed", err);
  }
  return fallbackQueries(source, args.niche);
}

function pickDiverse(
  pools: StockOption[][],
  limit: number,
): StockOption[] {
  const seen = new Set<string>();
  const out: StockOption[] = [];
  const preferVideo = (o: StockOption) => (o.kind === "video" ? 0 : 1);

  // Round-robin across query pools so one query doesn't dominate.
  let progress = true;
  while (out.length < limit && progress) {
    progress = false;
    for (const pool of pools) {
      if (out.length >= limit) break;
      const sorted = [...pool].sort((a, b) => preferVideo(a) - preferVideo(b));
      const next = sorted.find((o) => !seen.has(`${o.provider}:${o.id}`));
      if (!next) continue;
      seen.add(`${next.provider}:${next.id}`);
      out.push(next);
      progress = true;
    }
  }
  return out;
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R | null>,
): Promise<R[]> {
  const out: R[] = [];
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      const hit = await fn(items[idx]!, idx);
      if (hit) out.push(hit);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return out;
}

export async function findClipsFromSource(args: {
  sourceText: string;
  goal?: string;
  niche?: string;
  audience?: string;
  count?: number;
}): Promise<ClipGenFoundMeta> {
  await purgeExpiredClipGenFinds();

  const count = Math.max(
    8,
    Math.min(CLIP_GEN_FIND_MAX, Math.floor(args.count ?? 24)),
  );
  const queries = await planSearchQueries({
    sourceText: args.sourceText,
    goal: args.goal,
    niche: args.niche,
    audience: args.audience,
    maxQueries: Math.min(10, Math.max(5, Math.ceil(count / 4))),
  });

  const pools = await Promise.all(
    queries.map((q) => searchStock(q, 8, "all")),
  );
  const candidates = withPublicThumbs(pickDiverse(pools, count + 8));
  if (!candidates.length) {
    throw new Error(
      "No stock clips matched this source. Try richer scripts or upload your own pack.",
    );
  }

  const findId = randomBytes(12).toString("hex");
  const dir = clipGenFoundDir(findId);
  const assetsDir = path.join(dir, "assets");
  await fs.mkdir(assetsDir, { recursive: true });

  const downloaded = await mapPool(
    candidates.slice(0, Math.min(candidates.length, count + 12)),
    4,
    async (opt, index) => {
      const tmp = path.join(assetsDir, `tmp-${index}.mp4`);
      try {
        const baked = await downloadStockAsMp4(opt.provider, opt.id, tmp, 4);
        return { tmp, opt, baked };
      } catch (err) {
        await fs.rm(tmp, { force: true }).catch(() => undefined);
        console.warn(
          "[clip-gen-find] download failed",
          opt.provider,
          opt.id,
          err instanceof Error ? err.message : err,
        );
        return null;
      }
    },
  );

  const compacted: ClipGenFoundClip[] = [];
  for (const hit of downloaded) {
    if (compacted.length >= count) {
      await fs.rm(hit.tmp, { force: true }).catch(() => undefined);
      continue;
    }
    const file = `clip${String(compacted.length).padStart(2, "0")}.mp4`;
    await fs.rename(hit.tmp, path.join(assetsDir, file));
    compacted.push({
      file,
      title: (hit.opt.title || hit.baked.title || file).slice(0, 80),
      thumb: hit.opt.thumb || null,
      provider: hit.opt.provider,
      id: hit.opt.id,
      kind: hit.baked.kind,
    });
  }

  if (!compacted.length) {
    await fs.rm(dir, { recursive: true, force: true });
    throw new Error("Found candidates but downloads failed. Try again.");
  }

  const meta: ClipGenFoundMeta = {
    findId,
    createdAt: new Date().toISOString(),
    queries,
    clips: compacted,
  };
  await fs.writeFile(
    path.join(dir, "meta.json"),
    `${JSON.stringify(meta, null, 2)}\n`,
  );
  return meta;
}
