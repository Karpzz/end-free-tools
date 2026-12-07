import fs from "fs/promises";
import path from "path";

import { NextResponse } from "next/server";

import type { EditDoc } from "@/lib/edit-overlay";
import { DEFAULT_EDITING_INPUT } from "@/lib/editing";
import {
  isValidJobId,
  jobDir,
  jobExists,
  jobVideoPath,
  listEditingJobs,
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

    let savedInput = null as typeof DEFAULT_EDITING_INPUT | null;
    try {
      const raw = await fs.readFile(path.join(dir, "input.json"), "utf8");
      savedInput = JSON.parse(raw) as typeof DEFAULT_EDITING_INPUT;
    } catch {
      /* optional */
    }

    const hasExport = Boolean(await fs.stat(jobVideoPath(jobId, "edit")).catch(() => null));
    const hasPreview = Boolean(
      await fs.stat(jobVideoPath(jobId, "preview")).catch(() => null),
    );
    const stamp = Date.now();
    const previewUrl = hasPreview
      ? `/api/editing/video/${jobId}?kind=preview&v=${stamp}`
      : `/api/editing/video/${jobId}?kind=edit&v=${stamp}`;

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
