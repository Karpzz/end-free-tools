/**
 * Clip Generator render - sticky mid-screen script text over B-roll + BG music.
 * Text styles match Editing STYLE_TEMPLATES; sticky posts use smaller multi-line
 * centered captions (not talking-head hook scale).
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import sharp from "sharp";

import { embedCaptionFontsInSvg } from "@/lib/edit-fonts";
import { VIRAL_BEDS, type ViralBedId } from "@/lib/edit-music-catalog";
import { OUT_H, OUT_W } from "@/lib/edit-overlay";
import {
  planBatchBroll,
  resolveDirectedCuts,
  type DirectedBrollPlan,
} from "@/lib/clip-gen-broll-director";
import {
  clipGenAssetPath,
  clipGenJobDir,
  clipGenOutPath,
  readClipGenMeta,
  writeClipGenMeta,
} from "@/lib/clip-gen-jobs";
import { buildStickyScriptSvg } from "@/lib/clip-gen-sticky-svg";
import type {
  ClipGenCaptionDesign,
  ClipGenJobMeta,
  ClipGenStyleId,
} from "@/lib/clip-gen-shared";

export { buildStickyScriptSvg } from "@/lib/clip-gen-sticky-svg";

const execFileAsync = promisify(execFile);
const W = OUT_W;
const H = OUT_H;

/** Pure B-roll + mid caption: ~3s cuts (short-form research: 1.5–3.5s register window). */
const BROLL_SEG_TARGET = 3;
const BROLL_SEG_MIN = 2.2;
const BROLL_SEG_MAX = 3.6;

function resolveMusicFile(
  meta: Pick<
    ClipGenJobMeta,
    | "music"
    | "customMusicFile"
    | "customMusicLibrary"
    | "customMusicByScript"
  >,
  style: ClipGenStyleId,
  jobId: string,
  scriptId: string,
): string {
  const library = meta.customMusicLibrary ?? [];
  if (library.length) {
    const mapped = meta.customMusicByScript?.[scriptId];
    const idx =
      typeof mapped === "number" && mapped >= 0 && mapped < library.length
        ? mapped
        : Math.abs(
            Array.from(scriptId).reduce((a, c) => a + c.charCodeAt(0), 0),
          ) % library.length;
    const track = library[idx];
    if (track?.file) return clipGenAssetPath(jobId, track.file);
  }
  if (meta.music === "custom" && meta.customMusicFile) {
    return clipGenAssetPath(jobId, meta.customMusicFile);
  }
  let id: ViralBedId = "smooth-scroll";
  const choice = meta.music;
  if (
    choice !== "auto" &&
    choice !== "custom" &&
    choice !== "catalogue" &&
    choice !== "astryx" &&
    choice !== "original"
  ) {
    id = choice;
  } else if (
    style === "letterbox-serif" ||
    style === "soft-lower" ||
    style === "aspire-upper" ||
    style === "italic-impact"
  ) {
    id = "soft-focus";
  } else if (
    style === "glow-lower" ||
    style === "glass-block" ||
    style === "dual-pill-glow"
  ) {
    id = "night-drive";
  } else {
    id = "pulse-drive";
  }
  const bed = VIRAL_BEDS.find((b) => b.id === id) ?? VIRAL_BEDS[0]!;
  return path.join(process.cwd(), "public", "editing", "music", bed.file);
}

async function probeDurationSec(src: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        src,
      ],
      { timeout: 20_000, maxBuffer: 1024 * 1024 },
    );
    const n = Number(String(stdout).trim());
    return Number.isFinite(n) && n > 0.5 ? n : null;
  } catch {
    return null;
  }
}

async function probeHasAudio(src: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "a",
        "-show_entries",
        "stream=index",
        "-of",
        "csv=p=0",
        src,
      ],
      { timeout: 20_000, maxBuffer: 1024 * 1024 },
    );
    return String(stdout).trim().length > 0;
  } catch {
    return false;
  }
}

type CutPlanItem = {
  asset: ClipGenJobMeta["assets"][number];
  seekSec: number;
  segDur: number;
  seekHint?: number;
};

/** Shared across a batch so no two exports reuse the same cut sequence. */
type BatchVarietyState = {
  /** Ordered asset-file signatures already used by earlier videos. */
  usedSignatures: Set<string>;
  /** How often each pack file has been used as a cut across the batch. */
  useCount: Map<string, number>;
  /** Seek windows already taken from each source (batch-wide). */
  seeksByFile: Map<string, number[]>;
  /** Round-robin cursor for single-clip mode / pack rotation. */
  rotate: number;
};

function cutSignature(items: CutPlanItem[]): string {
  return items.map((c) => c.asset.file).join(">");
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** Prefer a fresh in-point; keep used windows apart when the same file repeats. */
function pickSeekSec(
  duration: number | null,
  segDur: number,
  used: number[],
  seekHint?: number,
): number {
  if (!duration || duration <= segDur + 0.35) return 0;
  const maxStart = Math.max(0, duration - segDur - 0.1);
  if (typeof seekHint === "number" && Number.isFinite(seekHint)) {
    const hinted = Math.min(maxStart, Math.max(0, seekHint * maxStart));
    if (used.every((u) => Math.abs(u - hinted) >= Math.min(1.2, segDur * 0.4))) {
      return hinted;
    }
  }
  for (let attempt = 0; attempt < 14; attempt++) {
    const s = Math.random() * maxStart;
    if (used.every((u) => Math.abs(u - s) >= Math.min(1.4, segDur * 0.5))) {
      return s;
    }
  }
  // Fall back to the furthest gap from existing seeks.
  if (used.length && maxStart > 0.2) {
    let best = 0;
    let bestDist = -1;
    for (let i = 0; i < 12; i++) {
      const s = (i / 11) * maxStart;
      const dist = used.reduce(
        (m, u) => Math.min(m, Math.abs(u - s)),
        Number.POSITIVE_INFINITY,
      );
      if (dist > bestDist) {
        bestDist = dist;
        best = s;
      }
    }
    return best;
  }
  return Math.random() * maxStart;
}

function planFromDirected(
  directed: DirectedBrollPlan[string] | undefined,
  assets: ClipGenJobMeta["assets"],
  durationSec: number,
  mode: ClipGenJobMeta["brollMode"],
  variety?: BatchVarietyState,
): CutPlanItem[] {
  const resolved = resolveDirectedCuts(directed, assets);
  if (!resolved.length) {
    return buildCutPlan(assets, durationSec, mode, variety);
  }
  if (mode === "single") {
    const first = resolved[0]!;
    return [{ asset: first.asset, seekSec: 0, segDur: durationSec }];
  }
  const count = Math.max(
    3,
    Math.min(8, Math.round(durationSec / BROLL_SEG_TARGET) || 3),
  );
  const segDur = Math.max(
    BROLL_SEG_MIN,
    Math.min(BROLL_SEG_MAX, durationSec / count),
  );
  const items = resolved.slice(0, count).map((r) => ({
    asset: r.asset,
    seekSec: 0,
    segDur,
    seekHint: r.seekHint,
  }));
  // Pad if Claude returned fewer cuts than needed.
  while (items.length < count) {
    const fallback = buildCutPlan(assets, durationSec, mode, variety);
    const next = fallback[items.length % Math.max(1, fallback.length)];
    if (!next) break;
    items.push({ ...next, seekHint: undefined });
  }
  return items;
}

function pickLeastUsedAsset(
  pool: ClipGenJobMeta["assets"],
  useCount: Map<string, number>,
  excludeFile?: string,
): ClipGenJobMeta["assets"][number] {
  const candidates = excludeFile
    ? pool.filter((a) => a.file !== excludeFile)
    : pool;
  const list = candidates.length ? candidates : pool;
  let best = list[0]!;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const a of list) {
    const score = useCount.get(a.file) ?? 0;
    // Light jitter so ties don't always pick the same file.
    const jitter = Math.random() * 0.35;
    if (score + jitter < bestScore) {
      bestScore = score + jitter;
      best = a;
    }
  }
  return best;
}

/**
 * Build a multi-cut plan covering durationSec.
 * Avoids consecutive duplicate files and prefers underused pack clips so
 * videos in the same batch don't all land on the same sequence.
 */
function buildCutPlan(
  assets: ClipGenJobMeta["assets"],
  durationSec: number,
  mode: ClipGenJobMeta["brollMode"] = "cuts",
  variety?: BatchVarietyState,
): CutPlanItem[] {
  if (!assets.length) return [];

  const useCount = variety?.useCount ?? new Map<string, number>();

  if (mode === "single") {
    const rotated = [...assets];
    if (variety) {
      const start = variety.rotate % rotated.length;
      variety.rotate += 1;
      const ordered = [
        ...rotated.slice(start),
        ...rotated.slice(0, start),
      ];
      // Prefer a file this batch hasn't used yet as the hero clip.
      const unused = ordered.filter((a) => (useCount.get(a.file) ?? 0) === 0);
      const asset = unused[0] ?? pickLeastUsedAsset(ordered, useCount);
      return [{ asset, seekSec: 0, segDur: durationSec }];
    }
    return [
      {
        asset: shuffleInPlace(rotated)[0]!,
        seekSec: 0,
        segDur: durationSec,
      },
    ];
  }

  const count = Math.max(
    3,
    Math.min(8, Math.round(durationSec / BROLL_SEG_TARGET) || 3),
  );
  const segDur = Math.max(
    BROLL_SEG_MIN,
    Math.min(BROLL_SEG_MAX, durationSec / count),
  );

  const avoid = variety?.usedSignatures;
  let best: ClipGenJobMeta["assets"] = [];

  for (let attempt = 0; attempt < 18; attempt++) {
    const pool = [...assets];
    if (variety) {
      const start = (variety.rotate + attempt) % pool.length;
      const rotated = [...pool.slice(start), ...pool.slice(0, start)];
      shuffleInPlace(rotated);
      // Bias early picks toward least-used files.
      rotated.sort((a, b) => {
        const da = useCount.get(a.file) ?? 0;
        const db = useCount.get(b.file) ?? 0;
        if (da !== db) return da - db;
        return Math.random() - 0.5;
      });
      pool.splice(0, pool.length, ...rotated);
    } else {
      shuffleInPlace(pool);
    }

    const picked: ClipGenJobMeta["assets"] = [];
    let guard = 0;
    while (picked.length < count && guard < count * 40) {
      guard += 1;
      const last = picked[picked.length - 1]?.file;
      const choice = pickLeastUsedAsset(pool, useCount, last);
      // Temporarily bump so intra-plan picks also spread.
      useCount.set(choice.file, (useCount.get(choice.file) ?? 0) + 1);
      picked.push(choice);
    }
    // Roll back temp bumps from this attempt; real counts apply after accept.
    for (const a of picked) {
      useCount.set(a.file, Math.max(0, (useCount.get(a.file) ?? 1) - 1));
    }

    const sig = picked.map((a) => a.file).join(">");
    if (!avoid?.has(sig)) {
      best = picked;
      break;
    }
    if (!best.length) best = picked;
  }

  if (variety) variety.rotate += 1;

  // Seek is finalized in the render loop after probing each source.
  return best.map((asset) => ({ asset, seekSec: 0, segDur }));
}

async function normalizeSegment(
  src: string,
  out: string,
  segDur: number,
  isStill: boolean,
  seekSec: number,
  sourceDuration: number | null,
  keepAudio: boolean,
): Promise<void> {
  const vf = [
    `scale=${W}:${H}:force_original_aspect_ratio=increase`,
    `crop=${W}:${H}`,
    "setsar=1",
    "fps=30",
    "format=yuv420p",
  ].join(",");
  const af =
    "aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,aresample=async=1:first_pts=0";
  const dur = segDur.toFixed(3);

  if (isStill) {
    if (!keepAudio) {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-loop",
          "1",
          "-i",
          src,
          "-t",
          dur,
          "-vf",
          vf,
          "-an",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-pix_fmt",
          "yuv420p",
          out,
        ],
        { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
      );
      return;
    }
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-loop",
        "1",
        "-i",
        src,
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-t",
        dur,
        "-vf",
        vf,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-shortest",
        "-pix_fmt",
        "yuv420p",
        out,
      ],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
    );
    return;
  }

  const longEnough =
    sourceDuration != null && sourceDuration >= segDur + 0.25;
  const hasAudio = keepAudio ? await probeHasAudio(src) : false;

  if (!keepAudio) {
    const args = longEnough
      ? [
          "-y",
          "-ss",
          Math.max(0, seekSec).toFixed(3),
          "-i",
          src,
          "-t",
          dur,
          "-vf",
          vf,
          "-an",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-pix_fmt",
          "yuv420p",
          out,
        ]
      : [
          "-y",
          "-stream_loop",
          "-1",
          "-i",
          src,
          "-t",
          dur,
          "-vf",
          vf,
          "-an",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-pix_fmt",
          "yuv420p",
          out,
        ];
    await execFileAsync("ffmpeg", args, {
      timeout: 120_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    return;
  }

  // Keep source audio (or silence if the clip is mute).
  const args = hasAudio
    ? longEnough
      ? [
          "-y",
          "-ss",
          Math.max(0, seekSec).toFixed(3),
          "-i",
          src,
          "-t",
          dur,
          "-vf",
          vf,
          "-af",
          af,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-c:a",
          "aac",
          "-b:a",
          "160k",
          "-pix_fmt",
          "yuv420p",
          out,
        ]
      : [
          "-y",
          "-stream_loop",
          "-1",
          "-i",
          src,
          "-t",
          dur,
          "-vf",
          vf,
          "-af",
          af,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-c:a",
          "aac",
          "-b:a",
          "160k",
          "-pix_fmt",
          "yuv420p",
          out,
        ]
    : longEnough
      ? [
          "-y",
          "-ss",
          Math.max(0, seekSec).toFixed(3),
          "-i",
          src,
          "-f",
          "lavfi",
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=44100",
          "-t",
          dur,
          "-vf",
          vf,
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-c:a",
          "aac",
          "-b:a",
          "160k",
          "-shortest",
          "-pix_fmt",
          "yuv420p",
          out,
        ]
      : [
          "-y",
          "-stream_loop",
          "-1",
          "-i",
          src,
          "-f",
          "lavfi",
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=44100",
          "-t",
          dur,
          "-vf",
          vf,
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "20",
          "-c:a",
          "aac",
          "-b:a",
          "160k",
          "-shortest",
          "-pix_fmt",
          "yuv420p",
          out,
        ];

  await execFileAsync("ffmpeg", args, {
    timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024,
  });
}

/** Stitch equalized segments with filter concat (no demuxer/copy flakiness). */
async function concatSegments(
  segments: string[],
  outPath: string,
  durationSec: number,
  keepAudio: boolean,
): Promise<void> {
  if (!segments.length) throw new Error("No B-roll segments to concat.");
  if (segments.length === 1) {
    await execFileAsync(
      "ffmpeg",
      keepAudio
        ? [
            "-y",
            "-i",
            segments[0]!,
            "-t",
            durationSec.toFixed(3),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "20",
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-pix_fmt",
            "yuv420p",
            outPath,
          ]
        : [
            "-y",
            "-i",
            segments[0]!,
            "-t",
            durationSec.toFixed(3),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "20",
            "-an",
            "-pix_fmt",
            "yuv420p",
            outPath,
          ],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
    );
    return;
  }

  const inputArgs: string[] = [];
  for (const seg of segments) {
    inputArgs.push("-i", seg);
  }
  const n = segments.length;
  if (keepAudio) {
    const labels = Array.from(
      { length: n },
      (_, i) => `[${i}:v][${i}:a]`,
    ).join("");
    const filter = `${labels}concat=n=${n}:v=1:a=1[v][a]`;
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        ...inputArgs,
        "-filter_complex",
        filter,
        "-map",
        "[v]",
        "-map",
        "[a]",
        "-t",
        durationSec.toFixed(3),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-pix_fmt",
        "yuv420p",
        outPath,
      ],
      { timeout: 180_000, maxBuffer: 12 * 1024 * 1024 },
    );
    return;
  }

  const labels = Array.from({ length: n }, (_, i) => `[${i}:v]`).join("");
  const filter = `${labels}concat=n=${n}:v=1:a=0[v]`;

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      ...inputArgs,
      "-filter_complex",
      filter,
      "-map",
      "[v]",
      "-t",
      durationSec.toFixed(3),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-an",
      "-pix_fmt",
      "yuv420p",
      outPath,
    ],
    { timeout: 180_000, maxBuffer: 12 * 1024 * 1024 },
  );
}

async function renderOneVideo(opts: {
  jobId: string;
  meta: ClipGenJobMeta;
  scriptId: string;
  stickyText: string;
  variety: BatchVarietyState;
  directed?: DirectedBrollPlan;
}): Promise<string> {
  const { jobId, meta, scriptId, stickyText, variety, directed } = opts;
  const work = path.join(clipGenJobDir(jobId), "work", scriptId);
  await fs.rm(work, { recursive: true, force: true });
  await fs.mkdir(work, { recursive: true });

  const script = meta.scripts.find((s) => s.id === scriptId);
  const durationSec = Math.max(
    6,
    Math.min(30, script?.durationSec ?? meta.durationSec ?? 12),
  );
  if (!meta.assets.length) throw new Error("No clips in pack.");
  const keepAudio = meta.music === "original";
  const brollMode = meta.brollMode === "single" ? "single" : "cuts";
  const plan = planFromDirected(
    directed?.[scriptId],
    meta.assets,
    durationSec,
    brollMode,
    variety,
  );
  if (!plan.length) throw new Error("No B-roll cuts planned.");

  const sig = cutSignature(plan);
  variety.usedSignatures.add(sig);

  const segments: string[] = [];
  const cutLog: { file: string; seek: number; dur: number }[] = [];

  for (let i = 0; i < plan.length; i++) {
    const cut = plan[i]!;
    const src = clipGenAssetPath(jobId, cut.asset.file);
    const seg = path.join(work, `seg${String(i).padStart(2, "0")}.mp4`);
    const isStill = cut.asset.kind === "still";
    const sourceDuration = isStill ? null : await probeDurationSec(src);
    const used = variety.seeksByFile.get(cut.asset.file) ?? [];
    const seek = isStill
      ? 0
      : pickSeekSec(sourceDuration, cut.segDur, used, cut.seekHint);
    used.push(seek);
    variety.seeksByFile.set(cut.asset.file, used);
    variety.useCount.set(
      cut.asset.file,
      (variety.useCount.get(cut.asset.file) ?? 0) + 1,
    );

    await normalizeSegment(
      src,
      seg,
      cut.segDur,
      isStill,
      seek,
      sourceDuration,
      keepAudio,
    );
    segments.push(seg);
    cutLog.push({
      file: cut.asset.file,
      seek: Math.round(seek * 100) / 100,
      dur: Math.round(cut.segDur * 100) / 100,
    });
  }

  await fs.writeFile(
    path.join(work, "cuts.json"),
    JSON.stringify(
      { mode: brollMode, durationSec, signature: sig, cuts: cutLog },
      null,
      2,
    ),
  );

  const concatPath = path.join(work, "base.mp4");
  await concatSegments(segments, concatPath, durationSec, keepAudio);

  const styleId =
    (script?.styleId && script.styleId) || meta.style || "soft-lower";
  const svg = buildStickyScriptSvg(
    stickyText,
    styleId,
    script?.captionDesign ?? null,
  );
  const overlayPng = path.join(work, "text.png");
  await sharp(Buffer.from(embedCaptionFontsInSvg(svg)))
    .png({ compressionLevel: 2 })
    .toFile(overlayPng);

  const outPath = clipGenOutPath(jobId, scriptId);
  const fadeOutStart = Math.max(0.5, durationSec - 0.7).toFixed(3);
  const dur = durationSec.toFixed(3);

  if (keepAudio) {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        concatPath,
        "-loop",
        "1",
        "-t",
        dur,
        "-i",
        overlayPng,
        "-filter_complex",
        [
          `[0:v]fps=30,format=yuv420p[base]`,
          `[1:v]format=rgba[ov]`,
          `[base][ov]overlay=0:0:format=auto,format=yuv420p[v]`,
          `[0:a]atrim=0:${dur},asetpts=PTS-STARTPTS,afade=t=in:d=0.2,afade=t=out:st=${fadeOutStart}:d=0.65,volume=1[a]`,
        ].join(";"),
        "-map",
        "[v]",
        "-map",
        "[a]",
        "-t",
        dur,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "19",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-movflags",
        "+faststart",
        "-pix_fmt",
        "yuv420p",
        outPath,
      ],
      { timeout: 240_000, maxBuffer: 12 * 1024 * 1024 },
    );
  } else {
    const musicPath = resolveMusicFile(meta, styleId, jobId, scriptId);
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        concatPath,
        "-loop",
        "1",
        "-t",
        dur,
        "-i",
        overlayPng,
        "-stream_loop",
        "-1",
        "-i",
        musicPath,
        "-filter_complex",
        [
          `[0:v]fps=30,format=yuv420p[base]`,
          `[1:v]format=rgba[ov]`,
          `[base][ov]overlay=0:0:format=auto,format=yuv420p[v]`,
          `[2:a]atrim=0:${dur},asetpts=PTS-STARTPTS,afade=t=in:d=0.35,afade=t=out:st=${fadeOutStart}:d=0.65,volume=0.22[a]`,
        ].join(";"),
        "-map",
        "[v]",
        "-map",
        "[a]",
        "-t",
        dur,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "19",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-movflags",
        "+faststart",
        "-pix_fmt",
        "yuv420p",
        outPath,
      ],
      { timeout: 240_000, maxBuffer: 12 * 1024 * 1024 },
    );
  }

  return outPath;
}

/** Render every script in the job (sequential to keep ffmpeg load sane). */
export async function renderClipGenJob(jobId: string): Promise<ClipGenJobMeta> {
  const meta = await readClipGenMeta(jobId);
  if (!meta) throw new Error("Job not found.");
  if (!meta.assets.length) throw new Error("Upload at least one clip.");
  if (!meta.scripts.length) throw new Error("Add at least one script.");

  // Concurrent POSTs (progress UI + results page) should not double-run ffmpeg.
  if (meta.status === "rendering") {
    return meta;
  }

  const lockPath = path.join(clipGenJobDir(jobId), ".render.lock");
  try {
    await fs.writeFile(lockPath, `${process.pid}:${Date.now()}`, {
      flag: "wx",
    });
  } catch {
    // Clear abandoned locks from crashed requests (Netlify cold kills, etc.).
    try {
      const raw = await fs.readFile(lockPath, "utf8");
      const ts = Number(raw.split(":")[1] || 0);
      if (ts && Date.now() - ts > 20 * 60 * 1000) {
        await fs.unlink(lockPath).catch(() => {});
        await fs.writeFile(lockPath, `${process.pid}:${Date.now()}`, {
          flag: "wx",
        });
      } else {
        const latest = await readClipGenMeta(jobId);
        if (!latest) throw new Error("Job not found.");
        return latest;
      }
    } catch {
      const latest = await readClipGenMeta(jobId);
      if (!latest) throw new Error("Job not found.");
      return latest;
    }
  }

  try {
    meta.status = "rendering";
    meta.error = undefined;
    await writeClipGenMeta(jobId, meta);

    // Shared across the batch: distinct cut sequences + spread seeks/files.
    const variety: BatchVarietyState = {
      usedSignatures: new Set(),
      useCount: new Map(),
      seeksByFile: new Map(),
      rotate: Math.floor(Math.random() * Math.max(1, meta.assets.length)),
    };

    const brollMode = meta.brollMode === "single" ? "single" : "cuts";
    const directed = await planBatchBroll({
      scripts: meta.scripts.map((s) => ({
        id: s.id,
        title: s.title || s.id,
        stickyText: s.stickyText || s.title || "",
        durationSec: s.durationSec ?? meta.durationSec ?? 12,
        job: s.job,
      })),
      assets: meta.assets,
      mode: brollMode,
      goal: meta.goal,
    });
    await fs.writeFile(
      path.join(clipGenJobDir(jobId), "broll-plan.json"),
      `${JSON.stringify({ mode: brollMode, plans: directed }, null, 2)}\n`,
    );

    for (let i = 0; i < meta.videos.length; i++) {
      const v = meta.videos[i]!;
      const scriptIndex = meta.scripts.findIndex((s) => s.id === v.scriptId);
      const script = scriptIndex >= 0 ? meta.scripts[scriptIndex]! : undefined;
      if (!script) continue;
      v.status = "rendering";
      v.error = undefined;
      await writeClipGenMeta(jobId, meta);
      try {
        const sticky =
          (script.stickyText || "").trim() ||
          (script.title || "").trim() ||
          (script.body || "").trim().split("\n")[0] ||
          script.id;
        await renderOneVideo({
          jobId,
          meta,
          scriptId: script.id,
          stickyText: sticky,
          variety,
          directed,
        });
        v.status = "ready";
        v.outFile = `${script.id}.mp4`;
        v.durationSec = script.durationSec ?? meta.durationSec;
        v.job = script.job;
      } catch (err) {
        v.status = "error";
        v.error = err instanceof Error ? err.message : "Render failed.";
        console.error("[clip-gen] render failed", script.id, err);
      }
      await writeClipGenMeta(jobId, meta);
    }

    const anyReady = meta.videos.some((v) => v.status === "ready");
    const allDone = meta.videos.every(
      (v) => v.status === "ready" || v.status === "error",
    );
    meta.status = !anyReady && allDone ? "error" : anyReady ? "ready" : "error";
    if (meta.status === "error" && !meta.error) {
      meta.error = "All renders failed.";
    }
    await writeClipGenMeta(jobId, meta);
    return meta;
  } finally {
    await fs.unlink(lockPath).catch(() => {});
  }
}
