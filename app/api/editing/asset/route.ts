import { randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";

import { NextResponse } from "next/server";

import {
  isValidJobId,
  jobDir,
  jobExists,
  touchJob,
} from "@/lib/editing-jobs";
import { stillToMp4 } from "@/lib/editing-stock";

export const maxDuration = 120;

const MAX_BYTES = 250 * 1_000_000;
const VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"]);
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/jpg"]);

function isVideoFile(file: File): boolean {
  if (file.type && VIDEO_TYPES.has(file.type)) return true;
  return /\.(mp4|mov|webm|m4v)$/i.test(file.name);
}

function isImageFile(file: File): boolean {
  if (file.type && IMAGE_TYPES.has(file.type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

/**
 * POST multipart: jobId + video|image → saves an insert clip on the job.
 * Photos are baked to `insert-<id>-still.mp4` with a one-shot Ken Burns push.
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const jobId = form.get("jobId");
  const file = form.get("video") ?? form.get("file") ?? form.get("image");
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Missing or invalid jobId." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Attach a video or photo as 'video' / 'file'." },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Keep uploads under 250MB." }, { status: 400 });
  }
  const asVideo = isVideoFile(file);
  const asImage = !asVideo && isImageFile(file);
  if (!asVideo && !asImage) {
    return NextResponse.json({
      error: "Use MP4, MOV, WebM, or a photo (JPG, PNG, WebP).",
    }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json(
      { error: "This upload expired. Upload the take again." },
      { status: 404 },
    );
  }

  const id = randomBytes(4).toString("hex");
  const dir = jobDir(jobId);
  const label = file.name.replace(/\.[^.]+$/, "").slice(0, 48) || (asImage ? "Photo" : "Clip");

  try {
    await touchJob(jobId);
    const buf = Buffer.from(await file.arrayBuffer());

    if (asImage) {
      const imgExt = (file.name.match(/\.(jpe?g|png|webp)$/i)?.[1] ?? "jpg").toLowerCase();
      const rawName = `upload-${id}.${imgExt === "jpeg" ? "jpg" : imgExt}`;
      const rawPath = path.join(dir, rawName);
      const filename = `insert-${id}-still.mp4`;
      const dest = path.join(dir, filename);
      await fs.writeFile(rawPath, buf);
      try {
        // ~2.4s bake matches the default cutaway slot; preview/export loop/hold as needed.
        await stillToMp4(rawPath, dest, 2.4, Number.parseInt(id.slice(0, 2), 16));
      } finally {
        await fs.rm(rawPath, { force: true });
      }
      return NextResponse.json({
        id,
        file: filename,
        label,
        kind: "still" as const,
        previewUrl: `/api/editing/video/${jobId}?kind=asset&file=${encodeURIComponent(filename)}`,
      });
    }

    const ext = (file.name.match(/\.(mp4|mov|webm|m4v)$/i)?.[1] ?? "mp4").toLowerCase();
    const filename = `insert-${id}.${ext}`;
    const dest = path.join(dir, filename);
    await fs.writeFile(dest, buf);
    return NextResponse.json({
      id,
      file: filename,
      label,
      kind: "video" as const,
      previewUrl: `/api/editing/video/${jobId}?kind=asset&file=${encodeURIComponent(filename)}`,
    });
  } catch (err) {
    console.error("[editing/asset]", err);
    return NextResponse.json(
      { error: asImage ? "Could not convert that photo." : "Could not save the clip." },
      { status: 500 },
    );
  }
}
