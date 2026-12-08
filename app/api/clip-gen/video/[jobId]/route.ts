import { createReadStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { Readable } from "stream";

import { NextResponse } from "next/server";

import {
  clipGenJobDir,
  clipGenJobExists,
  isValidClipGenJobId,
} from "@/lib/clip-gen-jobs";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await ctx.params;
  if (!isValidClipGenJobId(jobId) || !(await clipGenJobExists(jobId))) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  const url = new URL(req.url);
  const file = String(url.searchParams.get("file") ?? "").replace(
    /[^a-zA-Z0-9._-]/g,
    "",
  );
  if (!file || !file.endsWith(".mp4")) {
    return NextResponse.json({ error: "Missing file." }, { status: 400 });
  }
  const filePath = path.join(clipGenJobDir(jobId), "out", file);
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat) {
    return NextResponse.json({ error: "Video not ready." }, { status: 404 });
  }

  const size = stat.size;
  const range = req.headers.get("range");
  const headers: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=60",
  };

  if (range) {
    const m = range.match(/bytes=(\d+)-(\d*)/);
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Number(m[2]) : size - 1;
      if (start < size && end < size && start <= end) {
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
    }
  }

  const stream = createReadStream(filePath);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: { ...headers, "Content-Length": String(size) },
  });
}
