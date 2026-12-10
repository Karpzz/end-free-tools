/**
 * Person mattes for "text behind subject" callouts.
 * Samples the source at a low fps over behind-callout ranges, runs
 * @imgly/background-removal-node, and writes transparent PNG cutouts that
 * sit above the behind-text layer (preview + export).
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import { removeBackground } from "@imgly/background-removal-node";
import sharp from "sharp";

import {
  hasBehindCallouts,
  keptRanges,
  mapToOutput,
  OUT_H,
  OUT_W,
  type EditDoc,
} from "@/lib/edit-overlay";
import { jobDir } from "@/lib/editing-jobs";

const execFileAsync = promisify(execFile);
/** One cutout per source frame so the body never lags the type. */
export const MATTE_FPS = 30;
const STEP = 1 / MATTE_FPS;

type Sample = { srcT: number; outT: number };

/** Snap source time to the matte grid so preview/export share one cache. */
export function quantizeMatteTime(t: number): number {
  return Math.round(Math.max(0, t) / STEP) * STEP;
}

function matteCacheDir(jobId: string): string {
  return path.join(jobDir(jobId), "matte-cache");
}

export function matteFilePath(jobId: string, t: number): string {
  const key = quantizeMatteTime(t).toFixed(2);
  // pe- = person cutout with hard core + soft feather (Object Matte style).
  return path.join(matteCacheDir(jobId), `pe-${key}.png`);
}

/** White person / transparent hole - for CSS / canvas alpha mask. */
export function matteMaskFilePath(jobId: string, t: number): string {
  const key = quantizeMatteTime(t).toFixed(2);
  // me- = alpha with hard core + soft hair feather.
  return path.join(matteCacheDir(jobId), `me-${key}.png`);
}

/**
 * Object-Matte style edge: hard person core so type cannot seep through the
 * body, then a short soft feather so hair/shoulders don't look like a sticker.
 */
function hardenAlpha(
  data: Buffer,
  width: number,
  height: number,
  grow = 1,
  feather = 2,
): void {
  const n = width * height;
  const hard = new Uint8Array(n);
  for (let p = 0, i = 3; p < n; p++, i += 4) hard[p] = data[i]! >= 110 ? 1 : 0;

  // Grow the solid core a touch so soft rembg fringes don't open holes.
  const core = new Uint8Array(n);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let on = 0;
      for (let dy = -grow; dy <= grow && !on; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        const row = yy * width;
        for (let dx = -grow; dx <= grow; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          if (hard[row + xx]) {
            on = 1;
            break;
          }
        }
      }
      core[y * width + x] = on;
    }
  }

  // Feather only the outer ring (distance from core → alpha ramp).
  const out = new Uint8Array(n);
  const r = Math.max(0, feather);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (core[i]) {
        out[i] = 255;
        continue;
      }
      if (r === 0) {
        out[i] = 0;
        continue;
      }
      let best = r + 1;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        const row = yy * width;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          if (!core[row + xx]) continue;
          const d = Math.hypot(dx, dy);
          if (d < best) best = d;
        }
      }
      out[i] = best > r ? 0 : Math.round(255 * (1 - best / (r + 0.001)));
    }
  }
  for (let p = 0, i = 3; p < n; p++, i += 4) data[i] = out[p]!;
}

function behindSamples(doc: EditDoc): Sample[] {
  // Cut a person matte on every grid frame the behind callout is live -
  // including empty/placeholder text so toggling Behind always arms cutouts.
  const ranges = doc.callouts.filter((c) => c.depth === "behind");
  const kept = keptRanges(doc.cuts, doc.durationSec);
  const marks = new Set<number>();
  for (const r of ranges) {
    const start = Math.min(r.start, r.end);
    const end = Math.max(r.start, r.end);
    for (let t = start; t <= end + 1e-6; t += STEP) {
      marks.add(quantizeMatteTime(t));
    }
    marks.add(quantizeMatteTime(end));
  }
  return [...marks]
    .sort((a, b) => a - b)
    .filter((t) => !doc.cuts.some((c) => t >= c.start && t < c.end))
    .map((srcT) => ({ srcT, outT: mapToOutput(kept, srcT) }));
}

async function extractFrame(sourcePath: string, t: number, outPath: string): Promise<void> {
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      t.toFixed(3),
      "-i",
      sourcePath,
      "-frames:v",
      "1",
      "-vf",
      `scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=increase,crop=${OUT_W}:${OUT_H}`,
      outPath,
    ],
    { timeout: 30_000 },
  );
}

/** In-flight cutouts so parallel preview requests share one rembg call. */
const inflight = new Map<string, Promise<string | null>>();

/**
 * Person-only PNG (transparent background) at source time `t`.
 * Cached under the job's matte-cache folder.
 */
export async function ensurePersonCutout(args: {
  jobId: string;
  sourcePath: string;
  t: number;
}): Promise<string | null> {
  const q = quantizeMatteTime(args.t);
  const out = matteFilePath(args.jobId, q);
  const key = `${args.jobId}:${q.toFixed(2)}`;

  const existing = await fs.stat(out).catch(() => null);
  if (existing && existing.size > 400) return out;

  const pending = inflight.get(key);
  if (pending) return pending;

  const work = (async () => {
    await fs.mkdir(matteCacheDir(args.jobId), { recursive: true });
    const raw = path.join(matteCacheDir(args.jobId), `raw-${q.toFixed(2)}.jpg`);
    try {
      await extractFrame(args.sourcePath, q, raw);
      const buf = await fs.readFile(raw);
      const cutout = await removeBackground(
        new Blob([new Uint8Array(buf)], { type: "image/jpeg" }),
      );
      const bytes = Buffer.from(await cutout.arrayBuffer());
      // Fit cover to the 9:16 crop, then hard-edge + dilate so type
      // cannot seep through a soft fringe.
      const { data, info } = await sharp(bytes)
        .ensureAlpha()
        .resize(OUT_W, OUT_H, { fit: "cover", position: "centre" })
        .raw()
        .toBuffer({ resolveWithObject: true });
      hardenAlpha(data, info.width, info.height);
      await sharp(data, {
        raw: { width: info.width, height: info.height, channels: 4 },
      })
        .png()
        .toFile(out);

      // Preview mask: opaque white person + transparent hole (alpha channel).
      // CSS mask-image (alpha) punches the live video so behind-text shows through.
      const maskOut = matteMaskFilePath(args.jobId, q);
      const maskRaw = Buffer.alloc(info.width * info.height * 4);
      for (let i = 0, j = 0; i < data.length; i += 4, j += 4) {
        const a = data[i + 3]!;
        maskRaw[j] = 255;
        maskRaw[j + 1] = 255;
        maskRaw[j + 2] = 255;
        maskRaw[j + 3] = a;
      }
      await sharp(maskRaw, {
        raw: { width: info.width, height: info.height, channels: 4 },
      })
        .png()
        .toFile(maskOut);

      await fs.rm(raw, { force: true });
      const st = await fs.stat(out).catch(() => null);
      return st && st.size > 400 ? out : null;
    } catch (err) {
      console.warn("[edit-matte] cutout failed", q, err);
      await fs.rm(raw, { force: true }).catch(() => undefined);
      await fs.rm(out, { force: true }).catch(() => undefined);
      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, work);
  return work;
}

/** Prefetch cutouts across a source-time window (preview warm / export). */
export async function warmPersonMattes(args: {
  jobId: string;
  sourcePath: string;
  start: number;
  end: number;
  /** Coarser step for preview warm (default export grid). */
  stepSec?: number;
}): Promise<number> {
  const step = args.stepSec && args.stepSec > 0 ? args.stepSec : STEP;
  const start = Math.round(Math.max(0, args.start) / step) * step;
  const end = Math.max(start, args.end);
  let ok = 0;
  for (let t = start; t <= end + 1e-6; t += step) {
    const file = await ensurePersonCutout({
      jobId: args.jobId,
      sourcePath: args.sourcePath,
      t,
    });
    if (file) ok += 1;
  }
  return ok;
}

async function writeLumaMaskFromCutout(cutoutPath: string, maskPath: string): Promise<boolean> {
  try {
    const { data, info } = await sharp(cutoutPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    // RGBA: white body, alpha = person. Works with CSS mask-image alpha mode.
    const maskRaw = Buffer.alloc(info.width * info.height * 4);
    for (let i = 0, j = 0; i < data.length; i += 4, j += 4) {
      const a = data[i + 3]!;
      maskRaw[j] = 255;
      maskRaw[j + 1] = 255;
      maskRaw[j + 2] = 255;
      maskRaw[j + 3] = a;
    }
    await sharp(maskRaw, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toFile(maskPath);
    const st = await fs.stat(maskPath).catch(() => null);
    return Boolean(st && st.size > 200);
  } catch (err) {
    console.warn("[edit-matte] mask failed", err);
    return false;
  }
}

/** Path to luminance mask PNG (builds cutout + mask if needed). */
export async function ensurePersonMask(args: {
  jobId: string;
  sourcePath: string;
  t: number;
}): Promise<string | null> {
  const q = quantizeMatteTime(args.t);
  const mask = matteMaskFilePath(args.jobId, q);
  const existing = await fs.stat(mask).catch(() => null);
  if (existing && existing.size > 200) return mask;

  const cut = await ensurePersonCutout(args);
  if (!cut) return null;

  // Cutout may have been cached before masks existed - derive mask now.
  const again = await fs.stat(mask).catch(() => null);
  if (again && again.size > 200) return mask;
  const ok = await writeLumaMaskFromCutout(cut, mask);
  return ok ? mask : null;
}

/**
 * Builds an ffconcat of person-foreground PNGs timed on the OUTPUT timeline.
 * Returns null when there are no behind callouts.
 */
export async function writePersonMatteStream(args: {
  workDir: string;
  sourcePath: string;
  doc: EditDoc;
  outDuration: number;
  jobId?: string;
}): Promise<string | null> {
  if (!hasBehindCallouts(args.doc)) return null;

  const samples = behindSamples(args.doc);
  if (!samples.length) return null;

  const jobId =
    args.jobId ??
    (path.basename(args.workDir).match(/^[a-f0-9]{16,}$/i) ? path.basename(args.workDir) : null);

  const dir = path.join(args.workDir, "matte");
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });

  const blank = path.join(dir, "blank.png");
  await sharp({
    create: {
      width: OUT_W,
      height: OUT_H,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toFile(blank);

  const lines = ["ffconcat version 1.0"];
  let cursor = 0;
  let lastFile = blank;

  const pushHold = (until: number, file: string) => {
    const dur = until - cursor;
    if (dur < 0.01) return;
    lines.push(`file '${path.basename(file)}'`, `duration ${dur.toFixed(3)}`);
    cursor = until;
    lastFile = file;
  };

  for (const sample of samples) {
    if (sample.outT > cursor + 0.01) pushHold(sample.outT, blank);

    let file = blank;
    if (jobId) {
      const cut = await ensurePersonCutout({
        jobId,
        sourcePath: args.sourcePath,
        t: sample.srcT,
      });
      if (cut) {
        // Copy into concat dir so relative ffconcat paths stay local.
        const local = path.join(dir, `p-${quantizeMatteTime(sample.srcT).toFixed(2)}.png`);
        await fs.copyFile(cut, local);
        file = local;
      }
    } else {
      const raw = path.join(dir, `raw-${sample.srcT.toFixed(2)}.jpg`);
      const out = path.join(dir, `p-${sample.srcT.toFixed(2)}.png`);
      try {
        await extractFrame(args.sourcePath, sample.srcT, raw);
        const buf = await fs.readFile(raw);
        const cutout = await removeBackground(
          new Blob([new Uint8Array(buf)], { type: "image/jpeg" }),
        );
        const bytes = Buffer.from(await cutout.arrayBuffer());
        const { data, info } = await sharp(bytes)
          .ensureAlpha()
          .resize(OUT_W, OUT_H, { fit: "cover", position: "centre" })
          .raw()
          .toBuffer({ resolveWithObject: true });
        hardenAlpha(data, info.width, info.height);
        await sharp(data, {
          raw: { width: info.width, height: info.height, channels: 4 },
        })
          .png()
          .toFile(out);
        await fs.rm(raw, { force: true });
        file = out;
      } catch (err) {
        console.warn("[edit-matte] frame failed", sample.srcT, err);
        file = blank;
      }
    }

    const next = samples.find((s) => s.outT > sample.outT);
    const holdTo = next ? next.outT : Math.min(args.outDuration, sample.outT + STEP);
    pushHold(holdTo, file);
  }

  if (cursor < args.outDuration - 0.01) pushHold(args.outDuration, blank);
  lines.push(`file '${path.basename(lastFile)}'`);

  const listPath = path.join(dir, "matte.ffconcat");
  await fs.writeFile(listPath, lines.join("\n"));
  return listPath;
}
