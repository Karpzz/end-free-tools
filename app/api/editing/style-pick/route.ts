import { NextResponse } from "next/server";

import { sanitizeEditDoc, type EditDoc } from "@/lib/edit-overlay";
import {
  findSourceVideo,
  isValidJobId,
  jobExists,
  jobVideoPath,
  loadJobAnalysis,
  saveJobEdit,
  touchJob,
} from "@/lib/editing-jobs";
import { ensurePreviewProxy } from "@/lib/editing-render";
import {
  applyStylePick,
  pickEditStyle,
} from "@/lib/editing-style-director";
import { DEFAULT_EDITING_INPUT, type EditingInput } from "@/lib/editing";

export const maxDuration = 120;

/**
 * POST { jobId, edit?, input? } → Claude picks best template / caption Y / hook font
 * and returns the updated edit doc (saved when edit was provided or already on disk).
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const jobId = body?.jobId;
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Missing or invalid jobId." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json({ error: "This project expired." }, { status: 404 });
  }

  const sourcePath = await findSourceVideo(jobId);
  const analysis = await loadJobAnalysis(jobId);
  if (!sourcePath || !analysis) {
    return NextResponse.json({ error: "Footage missing for this job." }, { status: 404 });
  }

  const input = {
    ...DEFAULT_EDITING_INPUT,
    ...((body.input && typeof body.input === "object" ? body.input : {}) as EditingInput),
  };

  try {
    await touchJob(jobId);
    await ensurePreviewProxy(sourcePath, jobVideoPath(jobId, "preview"));
    const pick = await pickEditStyle({ jobId, analysis, input });

    let edit: EditDoc | null = null;
    if (body.edit && typeof body.edit === "object") {
      edit = sanitizeEditDoc(
        applyStylePick(body.edit as EditDoc, pick),
        analysis.words ?? [],
        analysis.durationSec,
      );
      await saveJobEdit(jobId, edit);
    }

    return NextResponse.json({ pick, edit });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Style pick failed.";
    console.error("[editing/style-pick]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
