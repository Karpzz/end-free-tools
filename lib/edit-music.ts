/**
 * Viral BG beds for export - off by default on the EditDoc.
 * Picks the best curated bed for the current look / duration.
 */

import fs from "fs";
import path from "path";

import {
  VIRAL_BEDS,
  pickViralBed,
  resolveBgMusicBed,
  type BgMusicBedChoice,
  type ViralBed,
  type ViralBedId,
} from "@/lib/edit-music-catalog";

export { VIRAL_BEDS, pickViralBed, resolveBgMusicBed };
export type { BgMusicBedChoice, ViralBed, ViralBedId };

const MUSIC_DIR = path.join(process.cwd(), "public", "editing", "music");

export function viralBedPath(id: ViralBedId): string | null {
  const bed = VIRAL_BEDS.find((b) => b.id === id) ?? VIRAL_BEDS[0]!;
  const abs = path.join(MUSIC_DIR, bed.file);
  return fs.existsSync(abs) ? abs : null;
}

/** Resolve a real file for export, falling back across the catalog. */
export function resolveViralBedFile(preferred: ViralBedId): string | null {
  const order: ViralBedId[] = [
    preferred,
    ...VIRAL_BEDS.map((b) => b.id).filter((id) => id !== preferred),
  ];
  for (const id of order) {
    const p = viralBedPath(id);
    if (p) return p;
  }
  return null;
}
