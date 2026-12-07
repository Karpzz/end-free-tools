import path from "path";

import { NextResponse } from "next/server";

import { getAnthropicApiKey } from "@/lib/claude";
import type { VideoAnalysis } from "@/lib/editing";
import { createJob, saveJobAnalysis } from "@/lib/editing-jobs";
import {
  analyzeLocalVideoFile,
  getOpenAiKey,
  MAX_VIDEO_BYTES,
  withTempDir,
  writeUploadToFile,
} from "@/lib/video-analyze";

export const maxDuration = 120;

const ALLOWED_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
  "application/octet-stream",
]);

function extFromName(name: string): string {
  const m = name.toLowerCase().match(/\.(mp4|mov|webm|m4v)$/);
  return m?.[1] ?? "mp4";
}

export async function POST(req: Request) {
  if (!getOpenAiKey() && !getAnthropicApiKey()) {
    return NextResponse.json(
      {
        error:
          "Configure OPENAI_API_KEY (Whisper) and ANTHROPIC_API_KEY / CLAUDEAPIKEY for analysis.",
      },
      { status: 500 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart form data with a video file." },
      { status: 400 },
    );
  }

  const file = form.get("video");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Missing video file field named \"video\"." },
      { status: 400 },
    );
  }

  if (file.size > MAX_VIDEO_BYTES) {
    return NextResponse.json(
      {
        error: `Video too large (max ${Math.floor(MAX_VIDEO_BYTES / 1_000_000)}MB).`,
      },
      { status: 400 },
    );
  }

  const type = (file.type || "").toLowerCase();
  const name = file.name || "upload.mp4";
  if (type && !ALLOWED_TYPES.has(type) && !/\.(mp4|mov|webm|m4v)$/i.test(name)) {
    return NextResponse.json(
      { error: "Use MP4, MOV, or WebM short-form video." },
      { status: 400 },
    );
  }

  try {
    const { jobId, dir: jobPath } = await createJob();
    const videoPath = path.join(jobPath, `source.${extFromName(name)}`);
    await writeUploadToFile(file, videoPath);

    const analysis = await withTempDir("end-edit-", async (dir) => {
      const analyzed = await analyzeLocalVideoFile({
        videoPath,
        workDir: dir,
        fileName: name,
        frameCount: 6,
        purpose: "editing",
        contextLines: [`File: ${name}`, `Bytes: ${file.size}`],
      });
      const out: VideoAnalysis = {
        ...analyzed,
        jobId,
        analyzedAt: new Date().toISOString(),
      };
      return out;
    });
    await saveJobAnalysis(jobId, analysis);

    if (!analysis.transcript && !analysis.visualBrief) {
      return NextResponse.json(
        {
          error:
            "Could not transcribe or read frames. Check ffmpeg/ffprobe, OPENAI_API_KEY, and ANTHROPIC_API_KEY.",
          analysis,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({ analysis });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Video analysis failed.";
    console.error("[editing/analyze]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
