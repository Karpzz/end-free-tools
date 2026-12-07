import fs from "fs/promises";
import path from "path";

import { NextResponse } from "next/server";

import {
  inferCaptionLayout,
  resolveCaptionY,
  resolveHookY,
} from "@/lib/edit-caption-layout";
import { letterboxClipCenterY } from "@/lib/edit-hooks";
import type { EditDoc } from "@/lib/edit-overlay";
import { DEFAULT_EDITING_INPUT } from "@/lib/editing";
import {
  findSourceVideo,
  isValidJobId,
  jobDir,
  jobExists,
  jobVideoPath,
  listEditingJobs,
  loadJobAnalysis,
  markJobKept,
  touchJob,
} from "@/lib/editing-jobs";

/**
 * GET → recent saved jobs still on disk.
 * GET ?jobId= → reopen payload (session-shaped) for that job.
 * DELETE ?jobId= → remove a project folder from disk.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jobId = url.searchParams.get("jobId");
  const limit = Number(url.searchParams.get("limit") ?? "16");

  if (jobId) {
    if (!isValidJobId(jobId)) {
      return NextResponse.json({ error: "Invalid job." }, { status: 400 });
    }
    if (!(await jobExists(jobId))) {
      return NextResponse.json(
        { error: "This project expired or was removed." },
        { status: 404 },
      );
    }
    await touchJob(jobId);
    await markJobKept(jobId).catch(() => undefined);

    const dir = jobDir(jobId);
    const editRaw = await fs
      .readFile(path.join(dir, "edit.json"), "utf8")
      .catch(() =>
        fs.readFile(path.join(dir, "edit.LOCKED.json"), "utf8").catch(() => null),
      );
    if (!editRaw) {
      return NextResponse.json(
        {
          error: "No saved edit on this project yet. Open it once and hit Save.",
        },
        { status: 404 },
      );
    }
    let edit: EditDoc;
    try {
      edit = JSON.parse(editRaw) as EditDoc;
    } catch {
      return NextResponse.json({ error: "Saved edit is corrupted." }, { status: 500 });
    }

    // Hydrate face-aware layout from analysis so reopened jobs place captions
    // clear of the speaker (mid / lower / above-head) when picking templates.
    // Letterbox stays clip-centred — never shove into a lower-third.
    const isLetterbox =
      edit.layers?.letterbox === true || edit.hookTemplate === "letterbox";
    if (!edit.captionLayout) {
      const analysis = await loadJobAnalysis(jobId);
      const layout =
        analysis?.captionLayout ?? inferCaptionLayout(analysis?.formatGuess ?? null);
      edit = {
        ...edit,
        captionLayout: layout,
        look: {
          ...edit.look,
          y: isLetterbox
            ? letterboxClipCenterY()
            : resolveCaptionY(edit.look?.y ?? 0.55, layout),
        },
        hookLook: {
          ...edit.hookLook,
          y: resolveHookY(edit.hookLook?.y ?? 0.14),
        },
      };
    } else if (isLetterbox && edit.look) {
      const cy = letterboxClipCenterY();
      if (Math.abs((edit.look.y ?? 0) - cy) > 0.01) {
        edit = { ...edit, look: { ...edit.look, y: cy } };
      }
      if (edit.hookLook) {
        const topY = resolveHookY(edit.hookLook.y ?? 0.14);
        if (Math.abs((edit.hookLook.y ?? 0) - topY) > 0.01) {
          edit = { ...edit, hookLook: { ...edit.hookLook, y: topY } };
        }
      }
    } else if (edit.hookLook) {
      // Keep hooks pinned to the top even on older saved docs.
      const topY = resolveHookY(edit.hookLook.y ?? 0.14);
      if (Math.abs((edit.hookLook.y ?? 0) - topY) > 0.01) {
        edit = {
          ...edit,
          hookLook: { ...edit.hookLook, y: topY },
        };
      }
    }

    let savedInput = null as typeof DEFAULT_EDITING_INPUT | null;
    try {
      const raw = await fs.readFile(path.join(dir, "input.json"), "utf8");
      savedInput = JSON.parse(raw) as typeof DEFAULT_EDITING_INPUT;
    } catch {
      /* optional */
    }

    const hasExport = Boolean(await fs.stat(jobVideoPath(jobId, "edit")).catch(() => null));
    const sourcePath = await findSourceVideo(jobId);
    const stamp = Date.now();
    // Live source URL stays stable so editor saves don't remount <video>.
    // Export MP4 can keep a bust stamp so a fresh render is visible immediately.
    const previewUrl = sourcePath
      ? `/api/editing/video/${jobId}?kind=source&v=source`
      : hasExport
        ? `/api/editing/video/${jobId}?kind=edit&v=${stamp}`
        : `/api/editing/video/${jobId}?kind=preview&v=${stamp}`;

    return NextResponse.json({
      session: {
        jobId,
        input: {
          ...DEFAULT_EDITING_INPUT,
          ...(savedInput ?? {}),
          editStyle: edit.styleId ?? savedInput?.editStyle ?? "captions",
        },
        previewUrl,
        edit,
        exported: hasExport
          ? {
              styleId: edit.styleId,
              videoUrl: `/api/editing/video/${jobId}?kind=edit&v=${stamp}`,
              renderedAt: new Date().toISOString(),
            }
          : undefined,
        exportedKey: hasExport ? JSON.stringify(edit) : undefined,
        createdAt: new Date().toISOString(),
      },
    });
  }

  const jobs = await listEditingJobs(Number.isFinite(limit) ? limit : 16);
  return NextResponse.json({ jobs });
}

export async function DELETE(req: Request) {
  const jobId = new URL(req.url).searchParams.get("jobId");
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Invalid job." }, { status: 400 });
  }
  const dir = jobDir(jobId);
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    return NextResponse.json({ error: "Could not remove project." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
