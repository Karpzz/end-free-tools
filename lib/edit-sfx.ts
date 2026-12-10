/**
 * Short hit SFX mixed under the voice track. Patterns adapted from Faryal
 * reel skills / tenfoldmarc (whoosh, pop, tick, boom, ding) - synthesised
 * with ffmpeg so we do not ship sample packs.
 */

import { execFile } from "node:child_process";
import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import type { PopupKind } from "@/lib/edit-graphics";
import type { EditPopup } from "@/lib/edit-overlay";

const execFileAsync = promisify(execFile);

export type SfxType = "pop" | "whoosh" | "tick" | "boom" | "ding" | "riser";

export type SfxCue = { t: number; type: SfxType; gain?: number };

const SFX_KINDS: Record<PopupKind, SfxType> = {
  stat: "ding",
  bars: "riser",
  meter: "riser",
  line: "riser",
  compare: "whoosh",
  tier: "boom",
  panel: "whoosh",
  checklist: "tick",
  chips: "pop",
  steps: "tick",
  prompt: "pop",
  cover: "whoosh",
  split: "whoosh",
  endcard: "ding",
  cta: "ding",
  art: "ding",
  underline: "tick",
  stack: "pop",
  focus: "tick",
  glass: "whoosh",
  rotate: "pop",
  flip: "tick",
  wall: "whoosh",
  marker: "whoosh",
  orbit: "whoosh",
  card: "riser",
  burst: "pop",
  arrow: "tick",
  chip: "pop",
  badge: "tick",
};

function mapType(kind: PopupKind): SfxType {
  return SFX_KINDS[kind] ?? "pop";
}

/** Build a short cue list from on-screen graphics (capped, attack-aligned). */
export function sfxCuesFromPopups(popups: EditPopup[], outDuration: number): SfxCue[] {
  const cues: SfxCue[] = [];
  let last = -1;
  for (const p of [...popups].sort((a, b) => a.start - b.start)) {
    if (p.start < 0.05 || p.start > outDuration - 0.05) continue;
    if (p.start - last < 0.55) continue;
    cues.push({
      t: Math.round(p.start * 100) / 100,
      type: mapType(p.kind),
      gain: p.kind === "tier" || p.kind === "panel" ? 0.45 : 0.32,
    });
    last = p.start;
    if (cues.length >= 10) break;
  }
  return cues;
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** Synthesize one SFX wav into `dir/sfx-<type>.wav` (cached). */
export async function ensureSfxWav(dir: string, type: SfxType): Promise<string> {
  await mkdir(dir, { recursive: true });
  const out = path.join(dir, `sfx-${type}.wav`);
  if (await exists(out)) return out;

  // Compact ffmpeg recipes - short, mono, 48k.
  const recipes: Record<SfxType, string[]> = {
    pop: [
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=880:duration=0.09",
      "-af",
      "afade=t=out:st=0.04:d=0.05,volume=0.9",
    ],
    tick: [
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=1600:duration=0.045",
      "-af",
      "afade=t=out:st=0.015:d=0.03,volume=0.7",
    ],
    ding: [
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=1174:duration=0.22",
      "-af",
      "afade=t=out:st=0.08:d=0.14,volume=0.75",
    ],
    boom: [
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=70:duration=0.28",
      "-af",
      "afade=t=out:st=0.05:d=0.22,lowpass=f=280,volume=1.1",
    ],
    whoosh: [
      "-f",
      "lavfi",
      "-i",
      "anoisesrc=color=pink:duration=0.28",
      "-af",
      "highpass=f=400,lowpass=f=3200,afade=t=in:st=0:d=0.04,afade=t=out:st=0.14:d=0.14,volume=0.55",
    ],
    riser: [
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=220:duration=0.4",
      "-af",
      "asetrate=48000*1.8,aresample=48000,afade=t=in:st=0:d=0.25,afade=t=out:st=0.3:d=0.1,volume=0.5",
    ],
  };

  const args = [...recipes[type], "-ac", "1", "-ar", "48000", "-y", out];
  await execFileAsync("ffmpeg", args, { timeout: 15_000, maxBuffer: 2_000_000 });
  return out;
}

/**
 * Build a delayed mix of SFX cues. Returns the path to a wav spanning
 * `durationSec`, or null when there is nothing to mix.
 */
export async function buildSfxTrack(
  workDir: string,
  cues: SfxCue[],
  durationSec: number,
): Promise<string | null> {
  if (!cues.length || durationSec < 0.3) return null;
  const cache = path.join(workDir, "sfx-cache");
  const types = [...new Set(cues.map((c) => c.type))];
  const files = new Map<SfxType, string>();
  for (const t of types) files.set(t, await ensureSfxWav(cache, t));

  const out = path.join(workDir, "sfx-mix.wav");
  const inputs: string[] = [];
  const filters: string[] = [];
  cues.forEach((c, i) => {
    const file = files.get(c.type)!;
    inputs.push("-i", file);
    const delayMs = Math.max(0, Math.round(c.t * 1000));
    const gain = Math.max(0.05, Math.min(0.8, c.gain ?? 0.35));
    filters.push(
      `[${i}:a]adelay=${delayMs}|${delayMs},volume=${gain.toFixed(2)},apad=whole_dur=${durationSec.toFixed(2)}[s${i}]`,
    );
  });
  const mixIn = cues.map((_, i) => `[s${i}]`).join("");
  filters.push(
    `${mixIn}amix=inputs=${cues.length}:duration=longest:normalize=0,atrim=0:${durationSec.toFixed(2)},asetpts=PTS-STARTPTS[out]`,
  );

  await execFileAsync(
    "ffmpeg",
    [...inputs, "-filter_complex", filters.join(";"), "-map", "[out]", "-ac", "1", "-ar", "48000", "-y", out],
    { timeout: 40_000, maxBuffer: 4_000_000 },
  );
  return out;
}
