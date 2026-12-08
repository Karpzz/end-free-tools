import fs from "fs/promises";
import path from "path";

import { NextResponse } from "next/server";

import {
  createClipGenJob,
  isClipGenStyleId,
  parseClipGenScripts,
  writeClipGenMeta,
  type ClipGenAsset,
  type ClipGenJobMeta,
  type ClipGenScript,
  type ClipGenStyleId,
} from "@/lib/clip-gen-jobs";
import { renderClipGenJob } from "@/lib/clip-gen-render";
import {
  CLIP_GEN_BROLL_MAX,
  clampClipDuration,
  isClipGenBrollMode,
  isClipGenJobTag,
  isClipGenStyleId as isSharedStyleId,
  isClipGenStyleMode,
  normalizeCaptionDesign,
  plannedClipsToScripts,
  type ClipGenBrollMode,
  type ClipGenPlannedClip,
  type ClipGenStyleMode,
} from "@/lib/clip-gen-shared";
import {
  isBgMusicBedChoice,
  type BgMusicBedChoice,
} from "@/lib/edit-music-catalog";
import {
  isValidClipGenFindId,
  readClipGenFoundMeta,
  clipGenFoundDir,
} from "@/lib/clip-gen-find-clips";
import {
  CLIP_GEN_LOCAL_PACKS,
  isLocalPackId,
  listPackClips,
  LOCAL_PACK_LABELS,
  localPacksEnabled,
  type LocalPackId,
} from "@/lib/editing-pack";

/** Large batches (up to 30) render sequentially with ffmpeg. */
export const maxDuration = 900;

const VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
  "application/octet-stream",
]);
const STILL_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const MAX_BYTES = 120 * 1024 * 1024;
/** B-roll pool for a 30-video batch (uploads + local pack sample). */
const MAX_BROLL_CLIPS = CLIP_GEN_BROLL_MAX;

function extFromName(name: string, kind: "video" | "still"): string {
  const m = name.toLowerCase().match(/\.(mp4|mov|webm|m4v|jpg|jpeg|png|webp|heic)$/);
  if (m) return m[1] === "jpeg" ? "jpg" : m[1]!;
  return kind === "still" ? "jpg" : "mp4";
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart form with scripts + clips." },
      { status: 400 },
    );
  }

  const scriptsJsonRaw = String(form.get("scriptsJson") ?? "").trim();
  let scripts: ClipGenScript[] = [];
  if (scriptsJsonRaw) {
    try {
      const parsed = JSON.parse(scriptsJsonRaw) as unknown;
      if (Array.isArray(parsed)) {
        const asPlanned = parsed.map((item, i) => {
          const c = (item && typeof item === "object" ? item : {}) as Record<
            string,
            unknown
          >;
          return {
            id: String(c.id ?? `c${String(i + 1).padStart(2, "0")}`),
            title: String(c.title ?? c.stickyText ?? `Clip ${i + 1}`),
            stickyText: String(c.stickyText ?? c.title ?? "").slice(0, 180),
            body: String(c.body ?? ""),
            durationSec: clampClipDuration(c.durationSec, 12),
            job: isClipGenJobTag(c.job) ? c.job : "reach",
            why: String(c.why ?? ""),
            styleId: isSharedStyleId(c.styleId) ? c.styleId : undefined,
            captionDesign: normalizeCaptionDesign(c.captionDesign),
          } satisfies ClipGenPlannedClip;
        });
        scripts = plannedClipsToScripts(asPlanned);
      }
    } catch {
      scripts = [];
    }
  }
  if (!scripts.length) {
    const scriptsRaw = String(form.get("scripts") ?? "").trim();
    scripts = parseClipGenScripts(scriptsRaw);
  }
  if (!scripts.length) {
    return NextResponse.json(
      { error: "Add at least one planned clip or paste scripts." },
      { status: 400 },
    );
  }

  const styleRaw = String(form.get("style") ?? "soft-lower");
  const style: ClipGenStyleId = isClipGenStyleId(styleRaw) ? styleRaw : "soft-lower";
  const styleModeRaw = String(form.get("styleMode") ?? "pick");
  const styleMode: ClipGenStyleMode = isClipGenStyleMode(styleModeRaw)
    ? styleModeRaw
    : "pick";
  const musicRaw = String(form.get("music") ?? "auto");
  const music: BgMusicBedChoice = isBgMusicBedChoice(musicRaw) ? musicRaw : "auto";
  const durationSec = clampClipDuration(form.get("durationSec"), 12);
  const brollRaw = String(form.get("brollMode") ?? "cuts");
  const brollMode: ClipGenBrollMode = isClipGenBrollMode(brollRaw)
    ? brollRaw
    : "cuts";
  const goal = String(form.get("goal") ?? "").trim().slice(0, 500) || undefined;
  const strategyNote =
    String(form.get("strategyNote") ?? "").trim().slice(0, 500) || undefined;

  const packRaw = String(form.get("pack") ?? "").trim().toLowerCase();
  const localPack: LocalPackId | null =
    isLocalPackId(packRaw) && CLIP_GEN_LOCAL_PACKS.includes(packRaw)
      ? packRaw
      : null;
  if (localPack && !localPacksEnabled()) {
    return NextResponse.json(
      { error: "Local pack pull is only available in development." },
      { status: 403 },
    );
  }

  const foundIdRaw = String(form.get("foundId") ?? "").trim();
  const foundId = isValidClipGenFindId(foundIdRaw) ? foundIdRaw : null;
  const foundMeta = foundId ? await readClipGenFoundMeta(foundId) : null;
  if (foundId && !foundMeta?.clips.length) {
    return NextResponse.json(
      { error: "Auto-found clips expired. Run Auto find again." },
      { status: 404 },
    );
  }

  const files = form.getAll("clips").filter((f): f is File => f instanceof File);
  if (!localPack && !foundMeta && !files.length) {
    return NextResponse.json(
      { error: "Upload clips, auto-find from source, or pull a local pack." },
      { status: 400 },
    );
  }
  if (files.length > MAX_BROLL_CLIPS) {
    return NextResponse.json(
      { error: `Max ${MAX_BROLL_CLIPS} uploaded B-roll files.` },
      { status: 400 },
    );
  }

  const { jobId, dir } = await createClipGenJob();
  const assets: ClipGenAsset[] = [];

  if (localPack) {
    const clips = (await listPackClips(localPack)).filter((c) => c.kind === "video");
    if (!clips.length) {
      return NextResponse.json(
        {
          error: `No B-roll found for ${LOCAL_PACK_LABELS[localPack]} under public/style-refs/${localPack}.`,
        },
        { status: 404 },
      );
    }
    const picked = shuffle(clips).slice(0, MAX_BROLL_CLIPS);
    for (let i = 0; i < picked.length; i++) {
      const clip = picked[i]!;
      const filename = `clip${String(i).padStart(2, "0")}.mp4`;
      await fs.copyFile(clip.absolute, path.join(dir, "assets", filename));
      assets.push({
        file: filename,
        kind: "video",
        originalName: clip.file.slice(0, 120),
      });
    }
  } else if (foundMeta && foundId) {
    const foundDir = path.join(clipGenFoundDir(foundId), "assets");
    const picked = foundMeta.clips.slice(0, MAX_BROLL_CLIPS);
    for (let i = 0; i < picked.length; i++) {
      const clip = picked[i]!;
      const filename = `clip${String(i).padStart(2, "0")}.mp4`;
      await fs.copyFile(
        path.join(foundDir, clip.file),
        path.join(dir, "assets", filename),
      );
      assets.push({
        file: filename,
        kind: "video",
        originalName: (clip.title || clip.file).slice(0, 120),
      });
    }
  }

  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `File too large (max ${Math.floor(MAX_BYTES / 1e6)}MB): ${file.name}` },
        { status: 400 },
      );
    }
    const type = (file.type || "").toLowerCase();
    const name = file.name || `clip-${i}`;
    const isStill =
      STILL_TYPES.has(type) || /\.(jpe?g|png|webp|heic)$/i.test(name);
    const isVideo =
      VIDEO_TYPES.has(type) || /\.(mp4|mov|webm|m4v)$/i.test(name);
    if (!isStill && !isVideo) {
      return NextResponse.json(
        { error: `Unsupported file: ${name}. Use MP4/MOV/WebM or JPG/PNG.` },
        { status: 400 },
      );
    }
    const kind = isStill ? "still" : "video";
    const filename = `clip${String(assets.length).padStart(2, "0")}.${extFromName(name, kind)}`;
    const buf = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(dir, "assets", filename), buf);
    assets.push({ file: filename, kind, originalName: name.slice(0, 120) });
  }

  const meta: ClipGenJobMeta = {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: "queued",
    style,
    styleMode,
    music,
    durationSec,
    brollMode,
    goal,
    strategyNote,
    scripts,
    assets,
    videos: scripts.map((s) => ({
      scriptId: s.id,
      title: s.title,
      status: "pending",
      durationSec: s.durationSec ?? durationSec,
      job: s.job,
    })),
  };
  await writeClipGenMeta(jobId, meta);

  // Kick render in-request for v1 (same pattern as short editing renders).
  try {
    const done = await renderClipGenJob(jobId);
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
    });
  } catch (err) {
    return NextResponse.json(
      {
        jobId,
        error: err instanceof Error ? err.message : "Render failed.",
      },
      { status: 500 },
    );
  }
}
