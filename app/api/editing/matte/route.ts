import fs from "fs/promises";

import { NextResponse } from "next/server";

import {
  ensurePersonCutout,
  ensurePersonMask,
  quantizeMatteTime,
  warmPersonMattes,
} from "@/lib/edit-matte";
import {
  findSourceVideo,
  isValidJobId,
  jobExists,
  jobVideoPath,
} from "@/lib/editing-jobs";

export const maxDuration = 120;

async function matteExtractPath(jobId: string, preferPreview: boolean): Promise<string | null> {
  if (preferPreview) {
    const previewPath = jobVideoPath(jobId, "preview");
    const st = await fs.stat(previewPath).catch(() => null);
    if (st?.isFile()) return previewPath;
  }
  return findSourceVideo(jobId);
}

/**
 * GET ?jobId&t[&preview=1] → PNG at source time `t`.
 * Default: RGBA person cutout (export).
 * preview=1: alpha mask for the live person layer (extract from preview.mp4
 * so the silhouette lines up with what the editor is playing).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jobId = url.searchParams.get("jobId");
  const t = Number(url.searchParams.get("t") ?? "0");
  const preview = url.searchParams.get("preview") === "1";
  if (!isValidJobId(jobId) || !Number.isFinite(t) || t < 0 || t > 3600) {
    return NextResponse.json({ error: "Invalid matte request." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json({ error: "This upload expired." }, { status: 404 });
  }

  const sourcePath = await matteExtractPath(jobId, preview);
  if (!sourcePath) {
    return NextResponse.json({ error: "Source video missing." }, { status: 404 });
  }

  const file = preview
    ? await ensurePersonMask({ jobId, sourcePath, t })
    : await ensurePersonCutout({ jobId, sourcePath, t });
  if (!file) {
    return NextResponse.json({ error: "Could not cut out person." }, { status: 502 });
  }

  const data = await fs.readFile(file);
  const q = quantizeMatteTime(t);
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Matte-Time": q.toFixed(2),
      "X-Matte-Kind": preview ? "mask" : "cutout",
    },
  });
}

/**
 * POST { jobId, start, end } → warm cutouts across a behind-callout window.
 */
export async function POST(req: Request) {
  let body: { jobId?: string; start?: number; end?: number };
  try {
    body = (await req.json()) as { jobId?: string; start?: number; end?: number };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const jobId = body.jobId;
  const start = Number(body.start ?? 0);
  const end = Number(body.end ?? start);
  if (!isValidJobId(jobId) || !Number.isFinite(start) || !Number.isFinite(end)) {
    return NextResponse.json({ error: "Invalid warm request." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json({ error: "This upload expired." }, { status: 404 });
  }
  // Warm from the same proxy the editor plays so masks register.
  const sourcePath = await matteExtractPath(jobId, true);
  if (!sourcePath) {
    return NextResponse.json({ error: "Source video missing." }, { status: 404 });
  }

  const count = await warmPersonMattes({
    jobId,
    sourcePath,
    start: Math.max(0, Math.min(start, end)),
    end: Math.max(start, end),
  });
  return NextResponse.json({ ok: true, count });
}
