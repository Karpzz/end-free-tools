/**
 * On-disk jobs for Clip Generator: clip pack + scripts → batch MP4s.
 * Lives under tmp/clip-gen-jobs/<jobId>/. Server-only (fs).
 */

import { randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";

import type { ClipGenJobMeta } from "@/lib/clip-gen-shared";

export {
  CLIP_GEN_STYLES,
  isClipGenStyleId,
  parseClipGenScripts,
  type ClipGenAsset,
  type ClipGenJobMeta,
  type ClipGenScript,
  type ClipGenStyleId,
  type ClipGenVideoResult,
  type ClipGenVideoStatus,
} from "@/lib/clip-gen-shared";

export const CLIP_GEN_TTL_MS = 48 * 60 * 60 * 1000;
const JOB_ID_RE = /^[a-f0-9]{24}$/;

export function clipGenJobsRoot(): string {
  return path.join(process.cwd(), "tmp", "clip-gen-jobs");
}

export function isValidClipGenJobId(id: unknown): id is string {
  return typeof id === "string" && JOB_ID_RE.test(id);
}

export function clipGenJobDir(jobId: string): string {
  if (!isValidClipGenJobId(jobId)) throw new Error("Invalid job id.");
  return path.join(clipGenJobsRoot(), jobId);
}

function metaPath(jobId: string): string {
  return path.join(clipGenJobDir(jobId), "meta.json");
}

export async function purgeExpiredClipGenJobs(now = Date.now()): Promise<void> {
  const root = clipGenJobsRoot();
  let entries: string[];
  try {
    entries = await fs.readdir(root);
  } catch {
    return;
  }
  await Promise.all(
    entries.map(async (name) => {
      if (!isValidClipGenJobId(name)) return;
      const dir = path.join(root, name);
      try {
        const stat = await fs.stat(dir);
        if (now - stat.mtimeMs > CLIP_GEN_TTL_MS) {
          await fs.rm(dir, { recursive: true, force: true });
        }
      } catch {
        /* gone */
      }
    }),
  );
}

export async function createClipGenJob(): Promise<{ jobId: string; dir: string }> {
  await purgeExpiredClipGenJobs();
  const jobId = randomBytes(12).toString("hex");
  const dir = clipGenJobDir(jobId);
  await fs.mkdir(path.join(dir, "assets"), { recursive: true });
  await fs.mkdir(path.join(dir, "out"), { recursive: true });
  return { jobId, dir };
}

export async function clipGenJobExists(jobId: string): Promise<boolean> {
  if (!isValidClipGenJobId(jobId)) return false;
  try {
    const stat = await fs.stat(clipGenJobDir(jobId));
    return Date.now() - stat.mtimeMs <= CLIP_GEN_TTL_MS;
  } catch {
    return false;
  }
}

export async function readClipGenMeta(jobId: string): Promise<ClipGenJobMeta | null> {
  try {
    const raw = await fs.readFile(metaPath(jobId), "utf8");
    return JSON.parse(raw) as ClipGenJobMeta;
  } catch {
    return null;
  }
}

export async function writeClipGenMeta(
  jobId: string,
  meta: ClipGenJobMeta,
): Promise<void> {
  const next = { ...meta, updatedAt: new Date().toISOString() };
  await fs.writeFile(metaPath(jobId), `${JSON.stringify(next, null, 2)}\n`);
  const now = new Date();
  await fs.utimes(clipGenJobDir(jobId), now, now).catch(() => undefined);
}

export function clipGenOutPath(jobId: string, scriptId: string): string {
  return path.join(clipGenJobDir(jobId), "out", `${scriptId}.mp4`);
}

export function clipGenAssetPath(jobId: string, file: string): string {
  return path.join(clipGenJobDir(jobId), "assets", file);
}
