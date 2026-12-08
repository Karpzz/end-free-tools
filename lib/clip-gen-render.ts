/**
 * Clip Generator render — sticky mid-screen script text over B-roll + BG music.
 * Text styles match Editing STYLE_TEMPLATES; sticky posts use smaller multi-line
 * centered captions (not talking-head hook scale).
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import sharp from "sharp";

import { embedCaptionFontsInSvg } from "@/lib/edit-fonts";
import {
  VIRAL_BEDS,
  type BgMusicBedChoice,
  type ViralBedId,
} from "@/lib/edit-music-catalog";
import { OUT_H, OUT_W } from "@/lib/edit-overlay";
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

function resolveMusicFile(choice: BgMusicBedChoice, style: ClipGenStyleId): string {
  let id: ViralBedId = "smooth-scroll";
  if (choice !== "auto") {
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

type CutPlanItem = {
  asset: ClipGenJobMeta["assets"][number];
  seekSec: number;
  segDur: number;
};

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
): number {
  if (!duration || duration <= segDur + 0.35) return 0;
  const maxStart = Math.max(0, duration - segDur - 0.1);
  for (let attempt = 0; attempt < 10; attempt++) {
    const s = Math.random() * maxStart;
    if (used.every((u) => Math.abs(u - s) >= Math.min(1.2, segDur * 0.45))) {
      return s;
    }
  }
  return Math.random() * maxStart;
}

/**
 * Build a real multi-cut plan: N segments covering durationSec.
 * Avoids consecutive duplicate files when the pack has alternatives.
 */
function buildCutPlan(
  assets: ClipGenJobMeta["assets"],
  durationSec: number,
  mode: ClipGenJobMeta["brollMode"] = "cuts",
): CutPlanItem[] {
  if (!assets.length) return [];

  if (mode === "single") {
    return [
      {
        asset: shuffleInPlace([...assets])[0]!,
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

  const pool = shuffleInPlace([...assets]);
  const picked: ClipGenJobMeta["assets"] = [];
  let guard = 0;
  while (picked.length < count && guard < count * 40) {
    guard += 1;
    const last = picked[picked.length - 1]?.file;
    const candidates = pool.filter((a) => a.file !== last);
    const choice =
      (candidates.length ? shuffleInPlace([...candidates])[0] : null) ??
      shuffleInPlace([...pool])[0]!;
    picked.push(choice);
    // Rotate pool so we don't hammer the same head of the list.
    shuffleInPlace(pool);
  }

  // Seek is finalized in the render loop after probing each source.
  return picked.map((asset) => ({ asset, seekSec: 0, segDur }));
}

async function normalizeSegment(
  src: string,
  out: string,
  segDur: number,
  isStill: boolean,
  seekSec: number,
  sourceDuration: number | null,
): Promise<void> {
  const vf = [
    `scale=${W}:${H}:force_original_aspect_ratio=increase`,
    `crop=${W}:${H}`,
    "setsar=1",
    "fps=30",
    "format=yuv420p",
  ].join(",");

  if (isStill) {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-loop",
        "1",
        "-i",
        src,
        "-t",
        segDur.toFixed(3),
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

  const longEnough =
    sourceDuration != null && sourceDuration >= segDur + 0.25;
  // Long enough: hard cut from a seek. Short: loop to fill the segment.
  const args = longEnough
    ? [
        "-y",
        "-ss",
        Math.max(0, seekSec).toFixed(3),
        "-i",
        src,
        "-t",
        segDur.toFixed(3),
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
        segDur.toFixed(3),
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
}

/** Stitch equalized segments with filter concat (no demuxer/copy flakiness). */
async function concatSegments(
  segments: string[],
  outPath: string,
  durationSec: number,
): Promise<void> {
  if (!segments.length) throw new Error("No B-roll segments to concat.");
  if (segments.length === 1) {
    await execFileAsync(
      "ffmpeg",
      [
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
}): Promise<string> {
  const { jobId, meta, scriptId, stickyText } = opts;
  const work = path.join(clipGenJobDir(jobId), "work", scriptId);
  await fs.rm(work, { recursive: true, force: true });
  await fs.mkdir(work, { recursive: true });

  const script = meta.scripts.find((s) => s.id === scriptId);
  const durationSec = Math.max(
    6,
    Math.min(30, script?.durationSec ?? meta.durationSec ?? 12),
  );
  if (!meta.assets.length) throw new Error("No clips in pack.");
  const brollMode = meta.brollMode === "single" ? "single" : "cuts";
  const plan = buildCutPlan(meta.assets, durationSec, brollMode);
  if (!plan.length) throw new Error("No B-roll cuts planned.");

  const seeksByFile = new Map<string, number[]>();
  const segments: string[] = [];
  const cutLog: { file: string; seek: number; dur: number }[] = [];

  for (let i = 0; i < plan.length; i++) {
    const cut = plan[i]!;
    const src = clipGenAssetPath(jobId, cut.asset.file);
    const seg = path.join(work, `seg${String(i).padStart(2, "0")}.mp4`);
    const isStill = cut.asset.kind === "still";
    const sourceDuration = isStill ? null : await probeDurationSec(src);
    const used = seeksByFile.get(cut.asset.file) ?? [];
    const seek = isStill
      ? 0
      : pickSeekSec(sourceDuration, cut.segDur, used);
    used.push(seek);
    seeksByFile.set(cut.asset.file, used);

    await normalizeSegment(
      src,
      seg,
      cut.segDur,
      isStill,
      seek,
      sourceDuration,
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
    JSON.stringify({ mode: brollMode, durationSec, cuts: cutLog }, null, 2),
  );

  const concatPath = path.join(work, "base.mp4");
  await concatSegments(segments, concatPath, durationSec);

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

  const musicPath = resolveMusicFile(meta.music, styleId);
  const outPath = clipGenOutPath(jobId, scriptId);
  const fadeOutStart = Math.max(0.5, durationSec - 0.7).toFixed(3);

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-i",
      concatPath,
      "-loop",
      "1",
      "-t",
      durationSec.toFixed(3),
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
        `[2:a]atrim=0:${durationSec.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.35,afade=t=out:st=${fadeOutStart}:d=0.65,volume=0.22[a]`,
      ].join(";"),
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

  return outPath;
}

/** Render every script in the job (sequential to keep ffmpeg load sane). */
export async function renderClipGenJob(jobId: string): Promise<ClipGenJobMeta> {
  const meta = await readClipGenMeta(jobId);
  if (!meta) throw new Error("Job not found.");
  if (!meta.assets.length) throw new Error("Upload at least one clip.");
  if (!meta.scripts.length) throw new Error("Add at least one script.");

  meta.status = "rendering";
  meta.error = undefined;
  await writeClipGenMeta(jobId, meta);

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
}
