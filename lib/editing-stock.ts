/**
 * B-roll for the Editing tool.
 *
 * 1. Claude reads the transcript and writes a concrete search per moment
 *    ("barista pouring latte art", not "coffee cinematic").
 * 2. Each search prefers the local @mr.iliquid pack (caption-free posts), then
 *    fans out across Pexels, Unsplash, Pixabay (when keys are set) and Openverse.
 * 3. Claude looks at the candidate thumbnails and picks the one that actually
 *    shows the moment, preferring pack footage and rejecting text-heavy clips.
 * 4. The pick becomes a 1080x1920 clip; the other candidates are returned so
 *    the editor can swap with one click.
 */

import { execFile } from "child_process";
import { randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import { claudeJsonCompletion, getAnthropicApiKey, type ClaudeImage } from "@/lib/claude";
import type { EditInsert } from "@/lib/edit-overlay";
import type { EditingInput, VideoAnalysis } from "@/lib/editing";
import { jobDir } from "@/lib/editing-jobs";
import {
  DEFAULT_LOCAL_PACK,
  listPackClips,
  packFromProvider,
  packMediaPath,
  packProviderId,
  parseInstagramPackRef,
  searchPackClips,
  type LocalPackId,
} from "@/lib/editing-pack";
import { localPacksEnabled } from "@/lib/editing-stock-public";

const execFileAsync = promisify(execFile);

export type StockProvider =
  | "pexels-video"
  | "pexels-photo"
  | "unsplash"
  | "pixabay-photo"
  | "pixabay-video"
  | "openverse"
  | "pack-mriliquid"
  | "pack-luxury"
  | "pack-viashaan";

export type StockOption = {
  provider: StockProvider;
  id: string;
  kind: "video" | "photo";
  title: string;
  thumb: string;
  credit: string;
};

export type StockMoment = {
  start: number;
  end: number;
  query: string;
  reason: string;
  options: StockOption[];
  /** `provider:id` of the option that was placed, if any. */
  chosen: string | null;
};

export type StockHint = { start: number; end: number; query: string };

const UA = "ENDFreeTools/1.0 (editing b-roll)";
const r2 = (n: number) => Math.round(n * 100) / 100;

function pexelsKey(): string | null {
  return process.env.PEXELS_API_KEY?.trim() || null;
}
function unsplashKey(): string | null {
  return (
    process.env.UNSPLASH_ACCESS_KEY?.trim() ||
    process.env.UNSPLASH_API_KEY?.trim() ||
    null
  );
}
function pixabayKey(): string | null {
  return process.env.PIXABAY_API_KEY?.trim() || null;
}

export type StockSearchSource = "all" | "web" | "pack";

export function stockProviderLabel(source: StockSearchSource = "all"): string {
  const packsOn = localPacksEnabled();
  const web: string[] = [];
  if (pexelsKey()) web.push("Pexels");
  if (unsplashKey()) web.push("Unsplash");
  if (pixabayKey()) web.push("Pixabay");
  web.push("Openverse");
  if (source === "pack") {
    return packsOn ? "@mr.iliquid · @Luxury packs" : web.join(" · ") || "Web stock";
  }
  if (source === "web" || !packsOn) return web.join(" · ") || "Web stock";
  return ["@mr.iliquid · @Luxury packs", ...web].join(" · ");
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": UA, ...headers },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.warn("[editing-stock]", res.status, url.split("?")[0]);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    console.warn("[editing-stock] fetch failed", url.split("?")[0], err instanceof Error ? err.message : err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

type PexelsVideoFile = { link?: string; width?: number; height?: number; file_type?: string };
type PexelsVideo = {
  id?: number;
  image?: string;
  duration?: number;
  url?: string;
  user?: { name?: string };
  video_files?: PexelsVideoFile[];
};
type PexelsPhoto = {
  id?: number;
  alt?: string;
  photographer?: string;
  src?: { large2x?: string; portrait?: string; large?: string; medium?: string };
};
type OpenverseHit = {
  id?: string;
  title?: string;
  url?: string;
  thumbnail?: string;
  creator?: string;
  license?: string;
  width?: number;
  height?: number;
};
type UnsplashPhoto = {
  id?: string;
  description?: string | null;
  alt_description?: string | null;
  urls?: { raw?: string; full?: string; regular?: string; small?: string; thumb?: string };
  links?: { download_location?: string };
  user?: { name?: string; username?: string };
};
type PixabayPhoto = {
  id?: number;
  tags?: string;
  previewURL?: string;
  webformatURL?: string;
  largeImageURL?: string;
  fullHDURL?: string;
  imageURL?: string;
  user?: string;
};
type PixabayVideoSize = { url?: string; width?: number; height?: number };
type PixabayVideo = {
  id?: number;
  tags?: string;
  picture_id?: string;
  user?: string;
  videos?: {
    large?: PixabayVideoSize;
    medium?: PixabayVideoSize;
    small?: PixabayVideoSize;
    tiny?: PixabayVideoSize;
  };
};

function pexelsVideoOption(v: PexelsVideo): StockOption | null {
  if (!v.id || !v.image) return null;
  const slug = (v.url ?? "").split("/").filter(Boolean).pop() ?? "";
  return {
    provider: "pexels-video",
    id: String(v.id),
    kind: "video",
    title: slug.replace(/-\d+$/, "").replace(/-/g, " ").slice(0, 60) || "Pexels video",
    thumb: v.image,
    credit: `${v.user?.name ?? "Pexels"} / Pexels`,
  };
}

function pexelsPhotoOption(p: PexelsPhoto): StockOption | null {
  const thumb = p.src?.medium ?? p.src?.large;
  if (!p.id || !thumb) return null;
  return {
    provider: "pexels-photo",
    id: String(p.id),
    kind: "photo",
    title: (p.alt ?? "Pexels photo").slice(0, 60),
    thumb,
    credit: `${p.photographer ?? "Pexels"} / Pexels`,
  };
}

function openverseOption(r: OpenverseHit): StockOption | null {
  if (!r.id || !r.url?.startsWith("http")) return null;
  return {
    provider: "openverse",
    id: String(r.id),
    kind: "photo",
    title: String(r.title ?? "Photo").slice(0, 60),
    thumb: String(r.thumbnail ?? r.url),
    credit: `${r.creator ?? "Unknown"} / ${String(r.license ?? "cc").toUpperCase()}`,
  };
}

function unsplashOption(p: UnsplashPhoto): StockOption | null {
  const thumb = p.urls?.small ?? p.urls?.thumb ?? p.urls?.regular;
  if (!p.id || !thumb) return null;
  return {
    provider: "unsplash",
    id: p.id,
    kind: "photo",
    title: (p.alt_description ?? p.description ?? "Unsplash photo").slice(0, 60),
    thumb,
    credit: `${p.user?.name ?? p.user?.username ?? "Unsplash"} / Unsplash`,
  };
}

function pixabayPhotoOption(p: PixabayPhoto): StockOption | null {
  const thumb = p.previewURL ?? p.webformatURL;
  if (!p.id || !thumb) return null;
  return {
    provider: "pixabay-photo",
    id: String(p.id),
    kind: "photo",
    title: (p.tags ?? "Pixabay photo").split(",")[0]!.trim().slice(0, 60) || "Pixabay photo",
    thumb,
    credit: `${p.user ?? "Pixabay"} / Pixabay`,
  };
}

function pixabayVideoOption(v: PixabayVideo): StockOption | null {
  if (!v.id || !v.picture_id) return null;
  return {
    provider: "pixabay-video",
    id: String(v.id),
    kind: "video",
    title: (v.tags ?? "Pixabay video").split(",")[0]!.trim().slice(0, 60) || "Pixabay video",
    thumb: `https://i.vimeocdn.com/video/${v.picture_id}_640x360.jpg`,
    credit: `${v.user ?? "Pixabay"} / Pixabay`,
  };
}

async function openverseSearch(query: string, limit: number): Promise<StockOption[]> {
  const run = async (tall: boolean) => {
    const url = new URL("https://api.openverse.org/v1/images/");
    url.searchParams.set("q", query);
    url.searchParams.set("page_size", String(Math.min(20, limit * 2)));
    url.searchParams.set("license_type", "commercial");
    url.searchParams.set("category", "photograph");
    url.searchParams.set("size", "large");
    url.searchParams.set("mature", "false");
    if (tall) url.searchParams.set("aspect_ratio", "tall");
    const json = await getJson<{ results?: OpenverseHit[] }>(url.toString());
    return (json?.results ?? [])
      .filter((r) => !r.width || r.width >= 900)
      .map(openverseOption)
      .filter((o): o is StockOption => Boolean(o));
  };
  const tall = await run(true);
  if (tall.length >= Math.min(3, limit)) return tall.slice(0, limit);
  const any = await run(false);
  const seen = new Set(tall.map((o) => o.id));
  return [...tall, ...any.filter((o) => !seen.has(o.id))].slice(0, limit);
}

async function pexelsSearch(query: string, limit: number): Promise<StockOption[]> {
  const key = pexelsKey();
  if (!key) return [];
  const auth = { Authorization: key };
  const q = encodeURIComponent(query);
  const [videos, photos] = await Promise.all([
    getJson<{ videos?: PexelsVideo[] }>(
      `https://api.pexels.com/videos/search?query=${q}&orientation=portrait&per_page=${Math.min(limit, 8)}`,
      auth,
    ),
    getJson<{ photos?: PexelsPhoto[] }>(
      `https://api.pexels.com/v1/search?query=${q}&orientation=portrait&per_page=${Math.min(limit, 8)}`,
      auth,
    ),
  ]);
  const v = (videos?.videos ?? []).map(pexelsVideoOption).filter((o): o is StockOption => Boolean(o));
  const p = (photos?.photos ?? []).map(pexelsPhotoOption).filter((o): o is StockOption => Boolean(o));
  return [...v, ...p].slice(0, limit);
}

async function unsplashSearch(query: string, limit: number): Promise<StockOption[]> {
  const key = unsplashKey();
  if (!key) return [];
  const url = new URL("https://api.unsplash.com/search/photos");
  url.searchParams.set("query", query);
  url.searchParams.set("orientation", "portrait");
  url.searchParams.set("per_page", String(Math.min(30, Math.max(3, limit))));
  url.searchParams.set("content_filter", "high");
  const json = await getJson<{ results?: UnsplashPhoto[] }>(url.toString(), {
    Authorization: `Client-ID ${key}`,
    "Accept-Version": "v1",
  });
  return (json?.results ?? [])
    .map(unsplashOption)
    .filter((o): o is StockOption => Boolean(o))
    .slice(0, limit);
}

async function pixabaySearch(query: string, limit: number): Promise<StockOption[]> {
  const key = pixabayKey();
  if (!key) return [];
  const q = encodeURIComponent(query);
  const [photos, videos] = await Promise.all([
    getJson<{ hits?: PixabayPhoto[] }>(
      `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${q}&image_type=photo&orientation=vertical&safesearch=true&per_page=${Math.min(20, Math.max(3, limit))}`,
    ),
    getJson<{ hits?: PixabayVideo[] }>(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${q}&safesearch=true&per_page=${Math.min(20, Math.max(3, Math.ceil(limit / 2)))}`,
    ),
  ]);
  const p = (photos?.hits ?? []).map(pixabayPhotoOption).filter((o): o is StockOption => Boolean(o));
  const v = (videos?.hits ?? []).map(pixabayVideoOption).filter((o): o is StockOption => Boolean(o));
  return [...v, ...p].slice(0, limit);
}

/** Round-robin merge so one API doesn't dominate the picker. */
function interleave(groups: StockOption[][], limit: number): StockOption[] {
  const out: StockOption[] = [];
  const seen = new Set<string>();
  let i = 0;
  let progressed = true;
  while (out.length < limit && progressed) {
    progressed = false;
    for (const g of groups) {
      if (i >= g.length) continue;
      const o = g[i]!;
      const key = `${o.provider}:${o.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(o);
        if (out.length >= limit) break;
      }
      progressed = true;
    }
    i += 1;
  }
  return out;
}

async function packSearch(query: string, limit: number, pack: LocalPackId = DEFAULT_LOCAL_PACK): Promise<StockOption[]> {
  const clips = await searchPackClips(query, limit, pack);
  const provider = packProviderId(pack);
  const credit =
    pack === "mriliquid"
      ? "@mr.iliquid / local pack"
      : pack === "luxury"
        ? "@Luxury / local pack"
        : "@viashaan / local pack";
  return clips.map((c) => ({
    provider,
    id: c.code,
    kind: c.kind === "photo" ? ("photo" as const) : ("video" as const),
    title: (c.caption.split("\n")[0] || c.code).slice(0, 60),
    thumb: c.publicThumb || c.publicVideo,
    credit,
  }));
}

/** Candidates across libraries. `web` skips @mr.iliquid; `pack` is local only. */
export async function searchStock(
  query: string,
  limit = 8,
  source: StockSearchSource = "all",
): Promise<StockOption[]> {
  const q = query.replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!q) return [];
  const ig = parseInstagramPackRef(q);
  const per = Math.max(3, Math.ceil(limit * 0.75));
  // IG shortcode / carousel URL → keep room for every local slide.
  const packLimit = ig.shortcode
    ? Math.max(limit, 12)
    : Math.max(4, Math.min(limit, Math.ceil(limit * 0.65)));
  const packsOn = localPacksEnabled();
  const effectiveSource: StockSearchSource =
    !packsOn && source === "pack" ? "web" : !packsOn ? "web" : source;
  const totalLimit =
    ig.shortcode && effectiveSource !== "web"
      ? Math.max(limit, packLimit)
      : limit;
  const wantPack = packsOn && effectiveSource !== "web";
  const wantWeb =
    effectiveSource !== "pack" && !(ig.shortcode && effectiveSource === "all");
  // IG shortcode in "all" still prefers pack-only; web mode always hits the web.
  const webOn =
    effectiveSource === "web" ? true : wantWeb && !ig.shortcode;

  const [packMr, packLux, pexels, unsplash, pixabay, open] = await Promise.all([
    wantPack ? packSearch(q, packLimit, "mriliquid") : Promise.resolve([] as StockOption[]),
    wantPack ? packSearch(q, Math.max(3, Math.floor(packLimit / 2)), "luxury") : Promise.resolve([] as StockOption[]),
    webOn ? pexelsSearch(q, per) : Promise.resolve([] as StockOption[]),
    webOn ? unsplashSearch(q, per) : Promise.resolve([] as StockOption[]),
    webOn ? pixabaySearch(q, per) : Promise.resolve([] as StockOption[]),
    webOn ? openverseSearch(q, Math.max(per, effectiveSource === "web" ? limit : per)) : Promise.resolve([] as StockOption[]),
  ]);
  const pack = [...packMr, ...packLux];

  if (effectiveSource === "web") {
    return interleave([pexels, unsplash, pixabay, open], totalLimit);
  }
  if (effectiveSource === "pack") {
    return pack.slice(0, totalLimit);
  }

  // Prefer local packs first, then interleave generic stock.
  const packFirst = pack.slice(0, packLimit);
  if (ig.shortcode && packFirst.length) return packFirst.slice(0, totalLimit);
  const rest = interleave(
    [pexels, unsplash, pixabay, open],
    Math.max(0, totalLimit - packFirst.length),
  );
  return [...packFirst, ...rest].slice(0, totalLimit);
}

const PROVIDERS: StockProvider[] = [
  "pexels-video",
  "pexels-photo",
  "unsplash",
  "pixabay-photo",
  "pixabay-video",
  "openverse",
  "pack-mriliquid",
  "pack-luxury",
  "pack-viashaan",
];

function packIdFromProvider(provider: StockProvider): LocalPackId | null {
  return packFromProvider(provider);
}

export function isStockProvider(v: unknown): v is StockProvider {
  return typeof v === "string" && (PROVIDERS as string[]).includes(v);
}

export {
  ensurePublicStockThumb,
  publicStockThumb,
  withPublicMomentThumbs,
  withPublicThumbs,
} from "@/lib/editing-stock-public";

/** Resolve a thumbnail URL for proxying to the browser. */
export async function resolveStockThumb(
  provider: StockProvider,
  id: string,
): Promise<string | null> {
  const pack = packIdFromProvider(provider);
  if (pack) {
    const clips = await listPackClips(pack);
    const hit = clips.find((c) => c.code === id);
    if (!hit) return null;
    // Absolute file URL for vision fetch — use public path via localhost relative resolve below.
    return hit.publicThumb
      ? path.join(process.cwd(), "public", hit.publicThumb.replace(/^\//, ""))
      : hit.absolute;
  }
  if (provider === "openverse") {
    if (!/^[a-f0-9-]{8,64}$/i.test(id)) return null;
    return `https://api.openverse.org/v1/images/${id}/thumb/`;
  }
  if (provider === "unsplash") {
    if (!/^[A-Za-z0-9_-]{6,24}$/.test(id)) return null;
    const key = unsplashKey();
    if (!key) return null;
    const p = await getJson<UnsplashPhoto>(`https://api.unsplash.com/photos/${id}`, {
      Authorization: `Client-ID ${key}`,
      "Accept-Version": "v1",
    });
    return p?.urls?.small ?? p?.urls?.thumb ?? p?.urls?.regular ?? null;
  }
  if (provider === "pixabay-photo") {
    if (!/^\d{1,12}$/.test(id)) return null;
    const key = pixabayKey();
    if (!key) return null;
    const json = await getJson<{ hits?: PixabayPhoto[] }>(
      `https://pixabay.com/api/?key=${encodeURIComponent(key)}&id=${id}`,
    );
    const hit = json?.hits?.[0];
    return hit?.previewURL ?? hit?.webformatURL ?? null;
  }
  if (provider === "pixabay-video") {
    if (!/^\d{1,12}$/.test(id)) return null;
    const key = pixabayKey();
    if (!key) return null;
    const json = await getJson<{ hits?: PixabayVideo[] }>(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&id=${id}`,
    );
    const hit = json?.hits?.[0];
    if (!hit?.picture_id) return null;
    return `https://i.vimeocdn.com/video/${hit.picture_id}_640x360.jpg`;
  }
  const key = pexelsKey();
  if (!key || !/^\d{1,12}$/.test(id)) return null;
  const auth = { Authorization: key };
  if (provider === "pexels-photo") {
    const p = await getJson<PexelsPhoto>(`https://api.pexels.com/v1/photos/${id}`, auth);
    return p?.src?.medium ?? p?.src?.large ?? p?.src?.portrait ?? null;
  }
  const v = await getJson<PexelsVideo>(`https://api.pexels.com/videos/videos/${id}`, auth);
  return v?.image ?? null;
}

/** Fetch thumb bytes for the proxy route (or vision). */
export async function fetchStockThumbBytes(
  provider: StockProvider,
  id: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  const pack = packIdFromProvider(provider);
  if (pack) {
    try {
      const clips = await listPackClips(pack);
      const hit = clips.find((c) => c.code === id);
      if (!hit) return null;
      const file = hit.thumb
        ? path.join(process.cwd(), "public", "style-refs", pack, hit.thumb)
        : null;
      if (!file) return null;
      const body = await fs.readFile(file);
      if (body.length < 200 || body.length > 2_000_000) return null;
      return { body, contentType: "image/jpeg" };
    } catch {
      return null;
    }
  }
  const url = await resolveStockThumb(provider, id);
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: { Accept: "image/*,*/*", "User-Agent": UA },
      signal: AbortSignal.timeout(15_000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
    if (!type.startsWith("image/")) return null;
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length < 200 || body.length > 2_000_000) return null;
    return { body, contentType: type };
  } catch {
    return null;
  }
}

/** Resolve an option to a downloadable file by re-reading it from the provider. */
async function resolveDownload(
  provider: StockProvider,
  id: string,
): Promise<{ url: string; kind: "video" | "photo"; title: string; localPath?: string } | null> {
  const pack = packIdFromProvider(provider);
  if (pack) {
    const media = await packMediaPath(pack, id);
    if (!media) return null;
    const clips = await listPackClips(pack);
    const hit = clips.find((c) => c.code === id);
    return {
      url: `file://${media.absolute}`,
      kind: media.kind,
      title: (hit?.caption.split("\n")[0] || id).slice(0, 60),
      localPath: media.absolute,
    };
  }
  if (provider === "openverse") {
    if (!/^[a-f0-9-]{8,64}$/i.test(id)) return null;
    const hit = await getJson<OpenverseHit>(`https://api.openverse.org/v1/images/${id}/`);
    return hit?.url?.startsWith("https://")
      ? { url: hit.url, kind: "photo", title: String(hit.title ?? "Photo") }
      : null;
  }
  if (provider === "unsplash") {
    if (!/^[A-Za-z0-9_-]{6,24}$/.test(id)) return null;
    const key = unsplashKey();
    if (!key) return null;
    const auth = { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" };
    const p = await getJson<UnsplashPhoto>(`https://api.unsplash.com/photos/${id}`, auth);
    if (!p?.urls) return null;
    // Required by Unsplash guidelines — ping download_location, then use CDN URL.
    if (p.links?.download_location) {
      await getJson<unknown>(p.links.download_location, auth).catch(() => null);
    }
    const url = p.urls.regular ?? p.urls.full ?? p.urls.raw;
    return url
      ? {
          url,
          kind: "photo",
          title: p.alt_description ?? p.description ?? "Unsplash photo",
        }
      : null;
  }
  if (provider === "pixabay-photo") {
    if (!/^\d{1,12}$/.test(id)) return null;
    const key = pixabayKey();
    if (!key) return null;
    const json = await getJson<{ hits?: PixabayPhoto[] }>(
      `https://pixabay.com/api/?key=${encodeURIComponent(key)}&id=${id}`,
    );
    const hit = json?.hits?.[0];
    const url = hit?.fullHDURL ?? hit?.largeImageURL ?? hit?.imageURL ?? hit?.webformatURL;
    return url
      ? { url, kind: "photo", title: (hit?.tags ?? "Pixabay photo").split(",")[0]!.trim() }
      : null;
  }
  if (provider === "pixabay-video") {
    if (!/^\d{1,12}$/.test(id)) return null;
    const key = pixabayKey();
    if (!key) return null;
    const json = await getJson<{ hits?: PixabayVideo[] }>(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&id=${id}`,
    );
    const hit = json?.hits?.[0];
    const vids = hit?.videos;
    const pick =
      (vids?.medium?.width && vids.medium.width >= 720 ? vids.medium : null) ||
      vids?.large ||
      vids?.medium ||
      vids?.small;
    return pick?.url
      ? {
          url: pick.url,
          kind: "video",
          title: (hit?.tags ?? "Pixabay video").split(",")[0]!.trim(),
        }
      : null;
  }
  const key = pexelsKey();
  if (!key || !/^\d{1,12}$/.test(id)) return null;
  const auth = { Authorization: key };
  if (provider === "pexels-photo") {
    const p = await getJson<PexelsPhoto>(`https://api.pexels.com/v1/photos/${id}`, auth);
    const url = p?.src?.large2x ?? p?.src?.portrait ?? p?.src?.large;
    return url ? { url, kind: "photo", title: p?.alt ?? "Pexels photo" } : null;
  }
  const v = await getJson<PexelsVideo>(`https://api.pexels.com/videos/videos/${id}`, auth);
  const files = (v?.video_files ?? [])
    .filter((f) => f.link && (f.file_type ?? "video/mp4") === "video/mp4" && f.width && f.height)
    .sort((a, b) => {
      const score = (f: PexelsVideoFile) => (f.width! >= 1080 ? f.width! : 100_000 - f.width!);
      return score(a) - score(b);
    });
  return files[0]?.link ? { url: files[0].link, kind: "video", title: "Pexels video" } : null;
}

/* ------------------------------------------------------------------ */
/* Files                                                               */
/* ------------------------------------------------------------------ */

async function downloadFile(url: string, dest: string, maxBytes: number): Promise<void> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(60_000),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1500) throw new Error("Downloaded file too small");
  if (buf.length > maxBytes) throw new Error("Downloaded file too large");
  await fs.writeFile(dest, buf);
}

/** Bake a photo into a 9:16 MP4 with one ease-in-out Ken Burns push. */
export async function stillToMp4(
  imagePath: string,
  outPath: string,
  durationSec: number,
  seed: number,
): Promise<void> {
  // One ease-in-out push across the whole slot (+ pad so the HTML player
  // never hits EOF / loop before the cutaway ends).
  const dur = Math.max(0.8, Math.min(20, durationSec + 0.45));
  const frames = Math.max(24, Math.round(dur * 30));
  const tmp = `${outPath}.part.mp4`;
  const zoomIn = seed % 2 === 0;
  const z = zoomIn
    ? `1+0.18*(1-cos(PI*on/${frames}))/2`
    : `1.18-0.18*(1-cos(PI*on/${frames}))/2`;
  const vf = [
    "scale=2160:3840:force_original_aspect_ratio=increase:flags=lanczos",
    "crop=2160:3840",
    `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30`,
    "setsar=1",
  ].join(",");
  await execFileAsync(
    "ffmpeg",
    ["-y", "-loop", "1", "-i", imagePath, "-t", dur.toFixed(2), "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", tmp],
    { timeout: 180_000, maxBuffer: 8 * 1024 * 1024 },
  );
  await fs.rename(tmp, outPath);
}

async function videoToClip(videoPath: string, outPath: string, durationSec: number): Promise<void> {
  const dur = Math.max(0.8, Math.min(20, durationSec + 0.12));
  const tmp = `${outPath}.part.mp4`;
  await execFileAsync(
    "ffmpeg",
    ["-y", "-stream_loop", "-1", "-i", videoPath, "-t", dur.toFixed(2), "-vf", "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1,fps=30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", tmp],
    { timeout: 180_000, maxBuffer: 8 * 1024 * 1024 },
  );
  await fs.rename(tmp, outPath);
}

/**
 * Materialize a stock option as a full MP4 at destPath (pack copy, web download,
 * or Ken Burns still). Used by Clip Machine auto-find and editing inserts.
 */
export async function downloadStockAsMp4(
  provider: StockProvider,
  id: string,
  destPath: string,
  stillDurationSec = 4,
): Promise<{ kind: "video" | "still"; title: string }> {
  if (
    (provider === "pack-mriliquid" ||
      provider === "pack-luxury" ||
      provider === "pack-viashaan") &&
    !localPacksEnabled()
  ) {
    throw new Error("Local packs are only available in development.");
  }
  const dl = await resolveDownload(provider, id);
  if (!dl) throw new Error("That stock item is no longer available.");
  if (dl.kind === "video") {
    if (dl.localPath) await fs.copyFile(dl.localPath, destPath);
    else await downloadFile(dl.url, destPath, 120 * 1024 * 1024);
    return { kind: "video", title: dl.title };
  }
  const raw = `${destPath}.img`;
  try {
    if (dl.localPath) await fs.copyFile(dl.localPath, raw);
    else await downloadFile(dl.url, raw, 30 * 1024 * 1024);
    const seed = Number.parseInt(id.replace(/\D/g, "").slice(0, 4) || "12", 10);
    await stillToMp4(raw, destPath, stillDurationSec, seed);
  } finally {
    await fs.rm(raw, { force: true });
  }
  return { kind: "still", title: dl.title };
}

/** Download one option and turn it into an insert clip in the job folder. */
export async function placeStockOption(args: {
  jobId: string;
  provider: StockProvider;
  id: string;
  start: number;
  end: number;
  mode?: "cutaway" | "pip";
  label?: string;
}): Promise<EditInsert> {
  if (
    (args.provider === "pack-mriliquid" ||
      args.provider === "pack-luxury" ||
      args.provider === "pack-viashaan") &&
    !localPacksEnabled()
  ) {
    throw new Error("Local packs are only available in development.");
  }
  const dl = await resolveDownload(args.provider, args.id);
  if (!dl) throw new Error("That stock item is no longer available.");
  const dir = jobDir(args.jobId);
  const id = randomBytes(4).toString("hex");
  const isStill = dl.kind !== "video";
  const raw = path.join(dir, `stock-${id}.${dl.kind === "video" ? "mp4" : "img"}`);
  const mp4Name = isStill ? `insert-${id}-still.mp4` : `insert-${id}.mp4`;
  const duration = Math.max(0.8, args.end - args.start);
  if (dl.localPath) {
    await fs.copyFile(dl.localPath, raw);
  } else {
    await downloadFile(dl.url, raw, dl.kind === "video" ? 120 * 1024 * 1024 : 30 * 1024 * 1024);
  }
  try {
    if (isStill) await stillToMp4(raw, path.join(dir, mp4Name), duration, Number.parseInt(id.slice(0, 2), 16));
    else await videoToClip(raw, path.join(dir, mp4Name), duration);
  } finally {
    await fs.rm(raw, { force: true });
  }
  return {
    id,
    file: mp4Name,
    label: (args.label || dl.title || "B-roll").slice(0, 40),
    start: r2(args.start),
    end: r2(args.end),
    mode: args.mode === "pip" ? "pip" : "cutaway",
    kind: isStill ? "still" : "video",
  };
}

/* ------------------------------------------------------------------ */
/* Planning                                                            */
/* ------------------------------------------------------------------ */

function cleanWord(w: string): string {
  return w.replace(/^[^\p{L}\p{N}$%]+|[^\p{L}\p{N}$%]+$/gu, "");
}

async function planMoments(args: {
  input: EditingInput;
  analysis: VideoAnalysis;
  max: number;
}): Promise<{ start: number; end: number; query: string; reason: string }[]> {
  const { analysis, input, max } = args;
  const duration = analysis.durationSec;
  const words = analysis.words ?? [];
  if (!getAnthropicApiKey()) return [];
  const lines = words.length
    ? words.slice(0, 400).map((w) => `${w.start.toFixed(1)}|${cleanWord(w.word)}`).join(" ")
    : (analysis.transcript ?? "");
  try {
    const raw = await claudeJsonCompletion<{ moments?: unknown }>({
      skipSchema: true,
      maxTokens: 1500,
      systemExtra: "You are a short-form B-roll editor. JSON only.",
      userPrompt: [
        `Pick up to ${max} moments in this ${duration.toFixed(1)}s talking video where cutting away to B-roll would SHOW what the speaker is describing.`,
        "Only pick moments that name something filmable: an object, place, action or scene. Skip abstract lines, the first 1.5s (hook) and the last 2s (CTA).",
        "Primary B-roll library is @mr.iliquid (luxury cars, supercars, jets, garage, wealth lifestyle). Prefer queries that fit that pack when the line is about money, success, lifestyle, cars, travel, or flex — e.g. \"luxury supercar night drive\", \"private jet window\", \"bentley daily suv\".",
        "Otherwise query: 3-6 words describing what is physically in the shot (\"woman typing laptop cafe\"). No abstract words (success, growth, mindset), no brand names, no \"cinematic\".",
        "start/end: seconds on the source timeline, 1.5-3s long, starting when the speaker says the thing. At least 3s between moments.",
        input.niche ? `Niche: ${input.niche}` : null,
        "",
        words.length ? `Transcript (time|word): ${lines}` : `Transcript: ${lines}`,
        "",
        'Return {"moments":[{"start":7.2,"end":9.6,"query":"airplane taking off runway","reason":"He compares starting out to a plane at take-off"}]}',
      ]
        .filter((l) => l != null)
        .join("\n"),
    });
    return Array.isArray(raw.moments) ? (raw.moments as Record<string, unknown>[]).map((m) => ({
      start: Number(m.start),
      end: Number(m.end),
      query: String(m.query ?? ""),
      reason: String(m.reason ?? ""),
    })) : [];
  } catch (err) {
    console.warn("[editing-stock] moment planning failed", err);
    return [];
  }
}

async function thumbImage(
  option: StockOption,
): Promise<{ mediaType: ClaudeImage["mediaType"]; data: string } | null> {
  // Local pack thumbs are relative (/style-refs/...) — read from disk, not fetch.
  if (
    option.provider === "pack-mriliquid" ||
    option.provider === "pack-luxury" ||
    option.provider === "pack-viashaan"
  ) {
    try {
      const bytes = await fetchStockThumbBytes(option.provider, option.id);
      if (!bytes) return null;
      const type = bytes.contentType;
      if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
      if (bytes.body.length < 500 || bytes.body.length > 1_500_000) return null;
      return { mediaType: type, data: bytes.body.toString("base64") };
    } catch {
      return null;
    }
  }
  const url = option.thumb.startsWith("http")
    ? option.thumb
    : option.thumb.startsWith("/")
      ? null
      : option.thumb;
  if (!url) {
    try {
      const bytes = await fetchStockThumbBytes(option.provider, option.id);
      if (!bytes) return null;
      const type = bytes.contentType;
      if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
      return { mediaType: type, data: bytes.body.toString("base64") };
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
    if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500 || buf.length > 1_500_000) return null;
    return { mediaType: type, data: buf.toString("base64") };
  } catch {
    return null;
  }
}

/** Claude looks at every candidate thumbnail and returns the best index per moment (or -1). */
async function rankByVision(moments: StockMoment[]): Promise<number[] | null> {
  if (!getAnthropicApiKey()) return null;
  const images: ClaudeImage[] = [];
  await Promise.all(
    moments.map(async (m, mi) => {
      const thumbs = await Promise.all(m.options.slice(0, 5).map((o) => thumbImage(o)));
      thumbs.forEach((t, oi) => {
        if (t) images.push({ label: `M${mi + 1} option ${oi}`, ...t });
      });
    }),
  );
  if (!images.length) return null;
  images.sort((a, b) => (a.label ?? "").localeCompare(b.label ?? "", "en", { numeric: true }));
  try {
    const raw = await claudeJsonCompletion<{ picks?: unknown }>({
      skipSchema: true,
      maxTokens: 800,
      images,
      systemExtra: "You are a picky short-form video editor choosing B-roll. JSON only.",
      userPrompt: [
        "Each image above is a B-roll candidate labelled with its moment (M1, M2, ...) and option number.",
        "For each moment choose the ONE option that looks best as a full-screen vertical cutaway.",
        "Strongly prefer @mr.iliquid pack options (credit listed below) — lifestyle cars, jets, garage, wealth vibe — when they are present, even as mood cutaways that aren't a literal match.",
        "Reject watermarks, heavy burned-in captions/text, logos, collages, clip-art, or low quality. If nothing is good enough, return -1.",
        "",
        ...moments.map((m, i) => {
          const opts = m.options
            .slice(0, 5)
            .map((o, oi) => `  option ${oi}: ${o.credit} — ${o.title}`)
            .join("\n");
          return `M${i + 1}: wants "${m.query}"${m.reason ? ` (${m.reason})` : ""}\n${opts}`;
        }),
        "",
        `Return {"picks":[{"moment":1,"option":2,"why":"..."}]} with one entry per moment.`,
      ].join("\n"),
    });
    const picks = new Array<number>(moments.length).fill(-1);
    if (Array.isArray(raw.picks)) {
      for (const p of raw.picks as Record<string, unknown>[]) {
        const mi = Math.floor(Number(p.moment)) - 1;
        const oi = Math.floor(Number(p.option));
        if (mi >= 0 && mi < moments.length && oi >= 0 && oi < moments[mi]!.options.length) picks[mi] = oi;
      }
    }
    // If vision skipped a moment that has a pack clip, use the pack.
    for (let mi = 0; mi < picks.length; mi++) {
      if (picks[mi]! >= 0) continue;
      const packIdx = moments[mi]!.options.findIndex((o) => o.provider === "pack-mriliquid");
      if (packIdx >= 0) picks[mi] = packIdx;
    }
    return picks;
  } catch (err) {
    console.warn("[editing-stock] vision ranking failed", err);
    return null;
  }
}

export async function planStockInserts(args: {
  jobId: string;
  input: EditingInput;
  analysis: VideoAnalysis;
  maxInserts?: number;
  /** Moments already chosen by the director (per-part b-roll searches). */
  hints?: StockHint[];
}): Promise<{ inserts: EditInsert[]; moments: StockMoment[]; ranked: boolean }> {
  const max = Math.max(1, Math.min(6, args.maxInserts ?? 4));
  const duration = args.analysis.durationSec;

  let planned = (args.hints ?? []).map((h) => ({ ...h, reason: "" }));
  if (!planned.length) planned = await planMoments({ input: args.input, analysis: args.analysis, max });
  if (!planned.length) {
    throw new Error("Could not find moments that suit B-roll. Search for a clip manually instead.");
  }

  const spaced: typeof planned = [];
  for (const m of planned
    .map((m) => {
      // Match engage cutaway rhythm (~1.7–2.6s holds, ~1.5s+ speaker between).
      const start = Math.max(0.5, Math.min(duration - 1, m.start));
      const len = Math.max(1.6, Math.min(2.7, (Number.isFinite(m.end) ? m.end : start + 2.1) - start));
      return { ...m, start: r2(start), end: r2(Math.min(duration, start + len)), query: m.query.trim().slice(0, 80) };
    })
    .filter((m) => m.query && Number.isFinite(m.start))
    .sort((a, b) => a.start - b.start)) {
    const prev = spaced[spaced.length - 1];
    if (prev && m.start < prev.end + 1.5) continue;
    spaced.push(m);
  }
  // Spread across the take rather than taking the first few.
  const chosen =
    spaced.length <= max
      ? spaced
      : Array.from({ length: max }, (_, i) => spaced[Math.round((i * (spaced.length - 1)) / (max - 1 || 1))]!);

  const moments: StockMoment[] = await Promise.all(
    [...new Set(chosen)].map(async (m) => ({
      start: m.start,
      end: m.end,
      query: m.query,
      reason: m.reason.slice(0, 140),
      options: await searchStock(m.query, 6),
      chosen: null,
    })),
  );
  const withOptions = moments.filter((m) => m.options.length);
  if (!withOptions.length) throw new Error("No stock results for this take. Try a manual search.");

  const picks = await rankByVision(withOptions);
  const inserts: EditInsert[] = [];
  await Promise.all(
    withOptions.map(async (m, i) => {
      const packIdx = m.options.findIndex((o) => o.provider === "pack-mriliquid");
      let index = picks ? picks[i]! : packIdx >= 0 ? packIdx : 0;
      // Default / fallback: use @mr.iliquid when vision didn't run or skipped.
      if (index < 0 && packIdx >= 0) index = packIdx;
      if (index < 0) return;
      const option = m.options[index]!;
      try {
        inserts.push(
          await placeStockOption({
            jobId: args.jobId,
            provider: option.provider,
            id: option.id,
            start: m.start,
            end: m.end,
            label: m.query,
          }),
        );
        m.chosen = `${option.provider}:${option.id}`;
      } catch (err) {
        console.warn("[editing-stock] could not place", m.query, err instanceof Error ? err.message : err);
      }
    }),
  );
  inserts.sort((a, b) => a.start - b.start);
  return { inserts, moments: withOptions, ranked: Boolean(picks) };
}
