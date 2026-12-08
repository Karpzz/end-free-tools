/**
 * Local B-roll packs — footage under public/style-refs/<pack>/.
 * Dev-only (see localPacksEnabled).
 *
 * - @mr.iliquid — lifestyle / cars / jets
 * - @Luxury — luxury lifestyle dump (Clip Machine)
 * - @viashaan — kinetic edit style refs
 */

import fs from "fs/promises";
import path from "path";

import { localPacksEnabled } from "@/lib/editing-stock-public";

export { localPacksEnabled };

export type LocalPackId = "mriliquid" | "luxury" | "viashaan";

export type LocalPackClip = {
  code: string;
  file: string;
  /** "video" (.mp4) or "photo" (still .jpg used as Ken Burns B-roll). */
  kind: "video" | "photo";
  thumb: string | null;
  caption: string;
  duration: number | null;
  absolute: string;
  publicThumb: string | null;
  publicVideo: string;
};

const PACK_DIRS: Record<LocalPackId, string> = {
  mriliquid: path.join(process.cwd(), "public", "style-refs", "mriliquid"),
  luxury: path.join(process.cwd(), "public", "style-refs", "luxury"),
  viashaan: path.join(process.cwd(), "public", "style-refs", "viashaan"),
};

export const LOCAL_PACK_LABELS: Record<LocalPackId, string> = {
  mriliquid: "@mr.iliquid",
  luxury: "@Luxury",
  viashaan: "@viashaan",
};

/** Packs offered in Clip Content Machine (dev). */
export const CLIP_GEN_LOCAL_PACKS: LocalPackId[] = ["mriliquid", "luxury"];

export const DEFAULT_LOCAL_PACK: LocalPackId = "mriliquid";

const CODE_RE = /^[A-Za-z0-9_-]{5,24}$/;

/** Parse Instagram post/reel URLs (or bare shortcodes) for pack lookup. */
export function parseInstagramPackRef(raw: string): {
  shortcode: string | null;
  /** 1-based carousel index from ?img_index= — null if absent. */
  imgIndex: number | null;
} {
  const text = raw.trim();
  if (!text) return { shortcode: null, imgIndex: null };

  let imgIndex: number | null = null;
  const imgMatch = text.match(/[?&]img_index=(\d+)/i);
  if (imgMatch) {
    const n = Number(imgMatch[1]);
    if (Number.isFinite(n) && n >= 1) imgIndex = Math.floor(n);
  }

  const urlCode = text.match(
    /instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]{5,24})/i,
  );
  if (urlCode?.[1]) return { shortcode: urlCode[1], imgIndex };

  const bare = text.match(/^\/?(?:p|reel|tv)\/([A-Za-z0-9_-]{5,24})\/?/i);
  if (bare?.[1]) return { shortcode: bare[1], imgIndex };

  if (/^[A-Za-z0-9_-]{8,24}$/.test(text) && !/\s/.test(text)) {
    return { shortcode: text, imgIndex };
  }

  return { shortcode: null, imgIndex };
}

export function isLocalPackId(v: unknown): v is LocalPackId {
  return v === "mriliquid" || v === "luxury" || v === "viashaan";
}

/** True when index marks the clip as usable B-roll with no on-screen captions. */
export function isCaptionFreePackMeta(meta: Record<string, unknown>): boolean {
  if (meta.cleanBroll !== true) return false;
  if (meta.hasCaptionPill === true) return false;
  const onScreen = String(meta.onScreenText ?? "").trim();
  if (onScreen.length > 0) return false;
  return true;
}

export async function listPackClips(pack: LocalPackId = DEFAULT_LOCAL_PACK): Promise<LocalPackClip[]> {
  if (!localPacksEnabled()) return [];

  const dir = PACK_DIRS[pack];
  let index: Record<string, unknown>[] = [];
  try {
    const raw = await fs.readFile(path.join(dir, "index.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) index = parsed as Record<string, unknown>[];
  } catch {
    index = [];
  }
  const byCode = new Map<string, Record<string, unknown>>();
  for (const row of index) {
    const code = String(row.code ?? "");
    if (CODE_RE.test(code)) byCode.set(code, row);
  }

  let files: string[] = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    return [];
  }

  const out: LocalPackClip[] = [];
  const seen = new Set<string>();

  for (const file of files) {
    const isMp4 = file.endsWith(".mp4");
    const isJpg = file.endsWith(".jpg");
    if (!isMp4 && !isJpg) continue;
    const code = file.replace(/\.(mp4|jpg)$/i, "");
    if (!CODE_RE.test(code) || seen.has(code)) continue;
    const meta = byCode.get(code);
    // Index is the source of truth after audio-only filtering.
    if (!meta) continue;

    const kind: "video" | "photo" =
      meta.kind === "photo" || meta.hasVideo === false || (isJpg && !files.includes(`${code}.mp4`))
        ? "photo"
        : "video";

    // Prefer the real media file: mp4 for videos, jpg for photo posts.
    // Skip bare thumbs of videos (jpg next to an mp4) unless indexed as photo.
    if (kind === "video" && isJpg) continue;
    if (kind === "photo" && isMp4) continue;
    if (kind === "photo" && !isJpg) continue;
    if (kind === "video" && !isMp4) continue;

    // Videos: caption-free B-roll only — no burned-in text / pills / OCR hits.
    // Photos/carousels: include every slide (user picks in Editing).
    // Luxury dump is pre-filtered B-roll (cleanBroll stamped at ingest).
    if (
      (pack === "mriliquid" || pack === "luxury") &&
      kind === "video" &&
      !isCaptionFreePackMeta(meta)
    ) {
      continue;
    }

    seen.add(code);
    const absolute = path.join(dir, kind === "video" ? `${code}.mp4` : `${code}.jpg`);
    const thumbName = `${code}.jpg`;
    const hasThumb = await fs
      .access(path.join(dir, thumbName))
      .then(() => true)
      .catch(() => false);
    out.push({
      code,
      file: kind === "video" ? `${code}.mp4` : `${code}.jpg`,
      kind,
      thumb: hasThumb ? thumbName : null,
      caption: String(meta.caption ?? "").slice(0, 220),
      duration:
        typeof meta.duration === "number" && Number.isFinite(meta.duration)
          ? meta.duration
          : null,
      absolute,
      publicThumb: hasThumb ? `/style-refs/${pack}/${thumbName}` : null,
      publicVideo: `/style-refs/${pack}/${kind === "video" ? `${code}.mp4` : `${code}.jpg`}`,
    });
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

/** Rank pack clips against a free-text B-roll query (caption + code tokens). */
export async function searchPackClips(
  query: string,
  limit = 6,
  pack: LocalPackId = DEFAULT_LOCAL_PACK,
): Promise<LocalPackClip[]> {
  const ig = parseInstagramPackRef(query);
  const q = query.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const tokens = q.split(" ").filter((t) => t.length > 2);
  const clips = await listPackClips(pack);
  if (!clips.length) return [];

  // Exact IG post / carousel: surface every slide, preferred img_index first.
  if (ig.shortcode) {
    const code = ig.shortcode;
    const wantedSlide = ig.imgIndex != null ? Math.max(0, ig.imgIndex - 1) : null;
    const hits = clips
      .filter(
        (c) =>
          c.code === code ||
          c.code.startsWith(`${code}-s`) ||
          c.code.toLowerCase() === code.toLowerCase() ||
          c.code.toLowerCase().startsWith(`${code.toLowerCase()}-s`),
      )
      .sort((a, b) => {
        const slideOf = (c: LocalPackClip) => {
          const m = c.code.match(/-s(\d+)$/i);
          return m ? Number(m[1]) : -1;
        };
        const sa = slideOf(a);
        const sb = slideOf(b);
        if (wantedSlide != null) {
          const da = sa === wantedSlide ? -1000 : Math.abs(sa - wantedSlide);
          const db = sb === wantedSlide ? -1000 : Math.abs(sb - wantedSlide);
          if (da !== db) return da - db;
        }
        if (sa !== sb) return sa - sb;
        return a.code.localeCompare(b.code);
      });
    if (hits.length) {
      const cap = Math.max(limit, Math.min(12, hits.length));
      return hits.slice(0, cap);
    }
  }

  if (!tokens.length) {
    // Prefer mid-length lifestyle clips over ultra-long talking-heads; photos OK.
    return [...clips]
      .sort((a, b) => {
        const score = (c: LocalPackClip) => {
          if (c.kind === "photo") return 1.5;
          const d = c.duration ?? 12;
          if (d >= 3 && d <= 22) return 2;
          if (d > 40) return -1;
          return 0;
        };
        return score(b) - score(a);
      })
      .slice(0, limit);
  }

  const lifestyleQuery =
    /luxury|supercar|car|jet|wealth|money|rich|flex|garage|drive|lifestyle|success|business|owner|travel|island|bentley|lambo|mclaren|cigar|gym|plane/i.test(
      q,
    );
  const scored = clips
    .map((c) => {
      const hay = `${c.caption} ${c.code}`.toLowerCase();
      let score = 0;
      for (const t of tokens) if (hay.includes(t)) score += 2;
      // Prefer lifestyle / cars / travel motion for generic B-roll.
      if (
        /car|lambo|aventador|svj|sf90|bentley|sto|purosangue|senna|hypercar|wing|garage|jet|island|kuwait|luxury|chase|carbon|batman|daily|supercar|rr\b|cigar|488|plane|cave/i.test(
          c.caption,
        )
      )
        score += lifestyleQuery ? 4 : 2;
      if (/trip|travel|vibe|life|archive|memory|queenstown|germany|croatia|rarotonga/i.test(c.caption))
        score += 1;
      if (c.kind === "photo") score += 0.5;
      // De-prioritize pure talking-head "Comment X" tutorial hooks as cutaways.
      if (/^comment\s+/i.test(c.caption.trim())) score -= 1;
      const d = c.duration ?? 12;
      if (c.kind === "video") {
        if (d > 45) score -= 1;
        if (d >= 3 && d <= 20) score += 0.5;
      }
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked = (scored.length ? scored.map((x) => x.c) : clips).slice(0, limit);
  return picked;
}

export function packAbsolutePath(pack: LocalPackId, code: string): string | null {
  if (!CODE_RE.test(code)) return null;
  return path.join(PACK_DIRS[pack], `${code}.mp4`);
}

/** Resolve video or photo asset on disk for a pack code. */
export async function packMediaPath(
  pack: LocalPackId,
  code: string,
): Promise<{ absolute: string; kind: "video" | "photo" } | null> {
  if (!CODE_RE.test(code)) return null;
  const dir = PACK_DIRS[pack];
  const mp4 = path.join(dir, `${code}.mp4`);
  const jpg = path.join(dir, `${code}.jpg`);
  try {
    await fs.access(mp4);
    return { absolute: mp4, kind: "video" };
  } catch {
    /* try photo */
  }
  try {
    await fs.access(jpg);
    return { absolute: jpg, kind: "photo" };
  } catch {
    return null;
  }
}

export type PackProviderId =
  | "pack-mriliquid"
  | "pack-luxury"
  | "pack-viashaan";

export function packProviderId(pack: LocalPackId): PackProviderId {
  if (pack === "mriliquid") return "pack-mriliquid";
  if (pack === "luxury") return "pack-luxury";
  return "pack-viashaan";
}

export function packFromProvider(provider: string): LocalPackId | null {
  if (provider === "pack-mriliquid") return "mriliquid";
  if (provider === "pack-luxury") return "luxury";
  if (provider === "pack-viashaan") return "viashaan";
  return null;
}
