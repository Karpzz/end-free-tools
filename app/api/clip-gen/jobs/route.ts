import { NextResponse } from "next/server";

import {
  clipGenJobExists,
  isValidClipGenJobId,
  readClipGenMeta,
} from "@/lib/clip-gen-jobs";
import { renderClipGenJob } from "@/lib/clip-gen-render";

export const maxDuration = 900;

/** GET ?jobId= → job status + download URLs */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jobId = url.searchParams.get("jobId");
  if (!isValidClipGenJobId(jobId) || !(await clipGenJobExists(jobId!))) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  const meta = await readClipGenMeta(jobId!);
  if (!meta) {
    return NextResponse.json({ error: "Job meta missing." }, { status: 404 });
  }
  return NextResponse.json({
    jobId,
    status: meta.status,
    style: meta.style,
    music: meta.music,
    customMusicName: meta.customMusicName,
    durationSec: meta.durationSec,
    goal: meta.goal,
    strategyNote: meta.strategyNote,
    scripts: meta.scripts,
    assets: meta.assets.map((a) => ({
      file: a.file,
      kind: a.kind,
      originalName: a.originalName,
    })),
    videos: meta.videos.map((v) => ({
      ...v,
      url:
        v.status === "ready"
          ? `/api/clip-gen/video/${jobId}?file=${encodeURIComponent(v.outFile || `${v.scriptId}.mp4`)}`
          : null,
    })),
    error: meta.error,
  });
}

/** POST { jobId } → re-run render */
export async function POST(req: Request) {
  let body: { jobId?: string };
  try {
    body = (await req.json()) as { jobId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const jobId = body.jobId;
  if (!isValidClipGenJobId(jobId) || !(await clipGenJobExists(jobId!))) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  try {
    // If another request already holds the render lock, return current meta
    // so the progress UI can keep polling without a 500.
    const existing = await readClipGenMeta(jobId!);
    if (existing?.status === "rendering") {
      return NextResponse.json({
        jobId,
        status: existing.status,
        videos: existing.videos.map((v) => ({
          ...v,
          url:
            v.status === "ready"
              ? `/api/clip-gen/video/${jobId}?file=${encodeURIComponent(v.outFile || `${v.scriptId}.mp4`)}`
              : null,
        })),
        error: existing.error,
      });
    }
    const done = await renderClipGenJob(jobId!);
    return NextResponse.json({
      jobId,
      status: done.status,
      videos: done.videos.map((v) => ({
        ...v,
        url:
          v.status === "ready"
            ? `/api/clip-gen/video/${jobId}?file=${encodeURIComponent(v.outFile || `${v.scriptId}.mp4`)}`
            : null,
      })),
      error: done.error,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Render failed." },
      { status: 500 },
    );
  }
}
