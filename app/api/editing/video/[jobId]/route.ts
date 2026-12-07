import { execFile } from "child_process";
import { createReadStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import { Readable } from "stream";

import { NextResponse } from "next/server";

import {
  findSourceVideo,
  isJobVideoKind,
  isValidJobId,
  jobDir,
  jobVideoPath,
} from "@/lib/editing-jobs";

const execFileAsync = promisify(execFile);

async function resolvePath(
  jobId: string,
  kind: string,
  fileParam: string | null,
): Promise<string | null> {
  if (kind === "source") return findSourceVideo(jobId);
  if (kind === "asset") {
    if (!fileParam || !/^insert-[a-z0-9-]+\.(mp4|mov|webm|m4v)$/i.test(fileParam)) {
      return null;
    }
    return path.join(jobDir(jobId), fileParam);
  }
  if (isJobVideoKind(kind)) return jobVideoPath(jobId, kind);
  return null;
}

/** Cached JPEG poster for an insert clip (browser <video> often shows blank otherwise). */
async function ensureAssetPoster(videoPath: string): Promise<string | null> {
  const posterPath = `${videoPath}.poster.jpg`;
  const existing = await fs.stat(posterPath).catch(() => null);
  if (existing && existing.size > 200) return posterPath;
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-ss",
        "0.12",
        "-i",
        videoPath,
        "-frames:v",
        "1",
        "-vf",
        "scale=216:-2",
        "-q:v",
        "4",
        "-update",
        "1",
        posterPath,
      ],
      { timeout: 20_000, maxBuffer: 2 * 1024 * 1024 },
    );
    const st = await fs.stat(posterPath).catch(() => null);
    return st && st.size > 200 ? posterPath : null;
  } catch {
    await fs.rm(posterPath, { force: true }).catch(() => undefined);
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") ?? "edit";
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Invalid video id." }, { status: 400 });
  }

  const filePath = await resolvePath(jobId, kind, url.searchParams.get("file"));
  if (!filePath) {
    return NextResponse.json({ error: "Invalid video id." }, { status: 400 });
  }

  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat) {
    return NextResponse.json(
      { error: "Render not found or expired." },
      { status: 404 },
    );
  }

  // Still image for B-roll list thumbs
  if (kind === "asset" && url.searchParams.get("poster") === "1") {
    const poster = await ensureAssetPoster(filePath);
    if (!poster) {
      return NextResponse.json({ error: "Poster unavailable." }, { status: 404 });
    }
    const data = await fs.readFile(poster);
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(data.length),
        "Cache-Control": "private, max-age=86400",
      },
    });
  }

  const size = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === ".mov" || ext === ".m4v"
      ? "video/quicktime"
      : ext === ".webm"
        ? "video/webm"
        : "video/mp4";
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    // Source takes change rarely; bust via ?v= on the client URL instead.
    "Cache-Control": kind === "source" ? "private, max-age=60" : "private, max-age=3600",
  };
  if (url.searchParams.get("download") === "1") {
    headers["Content-Disposition"] = `attachment; filename="edit.mp4"`;
  }

  const range = request.headers.get("range");
  const match = range?.match(/bytes=(\d*)-(\d*)/);
  if (match) {
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (!Number.isFinite(start) || start >= size || start > end) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }
    const stream = createReadStream(filePath, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }

  const stream = createReadStream(filePath);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: { ...headers, "Content-Length": String(size) },
  });
}
