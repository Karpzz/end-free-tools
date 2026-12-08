#!/usr/bin/env node
/**
 * Ingest "Luxury clips" dump → public/style-refs/luxury/
 * Dev-only B-roll pack for Clip Content Machine.
 *
 * Usage:
 *   node scripts/ingest-luxury-pack.mjs [sourceDir]
 */
import { createHash } from "crypto";
import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import { fileURLToPath } from "url";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "style-refs", "luxury");

const DEFAULT_SOURCES = [
  path.join(ROOT, "..", "MyIlliquid", "Luxury clips "),
  path.join(process.env.HOME || "", "Downloads", "Luxury clips "),
];

const VIDEO_EXT = new Set([".mp4", ".mov", ".m4v", ".webm"]);

function captionFromName(name) {
  return name
    .replace(/\.(mp4|mov|m4v|webm)$/i, "")
    .replace(/\(MP4\)/gi, "")
    .replace(/[_+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

function codeFor(index, basename) {
  const hash = createHash("sha1").update(basename).digest("hex").slice(0, 6);
  return `Lux${String(index).padStart(3, "0")}${hash}`.slice(0, 16);
}

async function probeDuration(file) {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        file,
      ],
      { timeout: 30000 },
    );
    const n = Number(stdout.trim());
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  } catch {
    return null;
  }
}

async function ensureThumb(src, destJpg) {
  try {
    await fs.access(destJpg);
    return true;
  } catch {
    /* make */
  }
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-ss",
        "0.8",
        "-i",
        src,
        "-frames:v",
        "1",
        "-q:v",
        "4",
        destJpg,
      ],
      { timeout: 60000 },
    );
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const srcArg = process.argv[2];
  let source = srcArg ? path.resolve(srcArg) : null;
  if (!source) {
    for (const candidate of DEFAULT_SOURCES) {
      try {
        await fs.access(candidate);
        source = candidate;
        break;
      } catch {
        /* next */
      }
    }
  }
  if (!source) {
    console.error("No Luxury clips folder found. Pass the path as argv[1].");
    process.exit(1);
  }

  await fs.mkdir(OUT, { recursive: true });
  const entries = await fs.readdir(source);
  const videos = entries
    .filter((f) => VIDEO_EXT.has(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b));

  console.log(`Source: ${source}`);
  console.log(`Videos: ${videos.length} → ${OUT}`);

  const index = [];
  let i = 0;
  for (const name of videos) {
    i += 1;
    const code = codeFor(i, name);
    const srcPath = path.join(source, name);
    const destMp4 = path.join(OUT, `${code}.mp4`);
    const destJpg = path.join(OUT, `${code}.jpg`);
    const caption = captionFromName(name);

    try {
      await fs.access(destMp4);
    } catch {
      // Normalize to .mp4 via stream copy when possible; remux mov → mp4.
      const ext = path.extname(name).toLowerCase();
      if (ext === ".mp4") {
        await fs.copyFile(srcPath, destMp4);
      } else {
        await execFileAsync(
          "ffmpeg",
          ["-y", "-i", srcPath, "-c", "copy", "-movflags", "+faststart", destMp4],
          { timeout: 180000 },
        );
      }
    }

    const hasThumb = await ensureThumb(destMp4, destJpg);
    const duration = await probeDuration(destMp4);
    index.push({
      code,
      url: "",
      caption,
      taken: 0,
      product: "clips",
      file: `${code}.mp4`,
      thumb: hasThumb ? `${code}.jpg` : null,
      duration,
      local: true,
      hasVideo: true,
      cleanBroll: true,
      onScreenText: "",
      hasCaptionPill: false,
      sourceName: name.slice(0, 180),
    });
    console.log(`[${i}/${videos.length}] ${code} · ${duration ?? "?"}s · ${caption.slice(0, 48)}`);
  }

  await fs.writeFile(path.join(OUT, "index.json"), JSON.stringify(index, null, 2));
  console.log(`Wrote ${index.length} clips → ${path.join(OUT, "index.json")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
