/**
 * Local ASTRYX Reels & Shorts audio library.
 * Default path: sibling MyIlliquid/music/ASTRYX Reels & Shorts Audio
 * Override with ASTRYX_MUSIC_DIR, or drop files in music/astryx/.
 */

import fs from "fs/promises";
import path from "path";

const AUDIO_EXT = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".webm"]);

export type AstryxTrack = {
  /** Stable id from basename (safe for forms). */
  id: string;
  name: string;
  absolute: string;
};

function candidateDirs(): string[] {
  const env = process.env.ASTRYX_MUSIC_DIR?.trim();
  return [
    env || "",
    path.join(process.cwd(), "music", "astryx"),
    path.join(process.cwd(), "music", "ASTRYX Reels & Shorts Audio"),
    path.join(
      process.cwd(),
      "..",
      "MyIlliquid",
      "music",
      "ASTRYX Reels & Shorts Audio",
    ),
  ].filter(Boolean);
}

let cachedRoot: string | null | undefined;
let cachedTracks: AstryxTrack[] | null = null;
let cachedAt = 0;
const CACHE_MS = 30_000;

export async function resolveAstryxMusicDir(): Promise<string | null> {
  if (cachedRoot !== undefined && Date.now() - cachedAt < CACHE_MS) {
    return cachedRoot;
  }
  for (const dir of candidateDirs()) {
    try {
      const st = await fs.stat(dir);
      if (st.isDirectory()) {
        cachedRoot = dir;
        cachedAt = Date.now();
        return dir;
      }
    } catch {
      /* try next */
    }
  }
  cachedRoot = null;
  cachedAt = Date.now();
  return null;
}

function trackIdFromName(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function listAstryxMusicTracks(): Promise<AstryxTrack[]> {
  if (cachedTracks && Date.now() - cachedAt < CACHE_MS) {
    return cachedTracks;
  }
  const root = await resolveAstryxMusicDir();
  if (!root) {
    cachedTracks = [];
    return [];
  }
  let entries: string[];
  try {
    entries = await fs.readdir(root);
  } catch {
    cachedTracks = [];
    return [];
  }

  const tracks: AstryxTrack[] = [];
  const usedIds = new Set<string>();
  for (const name of entries) {
    const ext = path.extname(name).toLowerCase();
    if (!AUDIO_EXT.has(ext)) continue;
    if (name.startsWith(".")) continue;
    const absolute = path.join(root, name);
    try {
      const st = await fs.stat(absolute);
      if (!st.isFile() || st.size < 8_000) continue;
    } catch {
      continue;
    }
    let id = trackIdFromName(name) || `track-${tracks.length}`;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${trackIdFromName(name)}-${n}`;
      n += 1;
    }
    usedIds.add(id);
    tracks.push({ id, name, absolute });
  }

  tracks.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  cachedTracks = tracks;
  cachedAt = Date.now();
  return tracks;
}

export async function astryxMusicAvailable(): Promise<boolean> {
  const tracks = await listAstryxMusicTracks();
  return tracks.length > 0;
}

export function findAstryxTrack(
  tracks: AstryxTrack[],
  idOrName: string,
): AstryxTrack | undefined {
  const key = idOrName.trim();
  if (!key) return undefined;
  return (
    tracks.find((t) => t.id === key) ||
    tracks.find((t) => t.name === key) ||
    tracks.find((t) => t.name.toLowerCase() === key.toLowerCase())
  );
}

export function shuffleAstryxTracks<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
