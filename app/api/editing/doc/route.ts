import fs from "fs/promises";
import path from "path";

import { NextResponse } from "next/server";

import type { EditDoc } from "@/lib/edit-overlay";
import type { EditingInput } from "@/lib/editing";
import {
  isValidJobId,
  jobDir,
  jobExists,
  saveJobEdit,
  touchJob,
} from "@/lib/editing-jobs";

export const maxDuration = 30;

/** GET ?jobId= → latest edit.json on disk (if any). */
export async function GET(req: Request) {
  const jobId = new URL(req.url).searchParams.get("jobId");
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Invalid job." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json(
      { error: "This project expired or was removed." },
      { status: 404 },
    );
  }
  try {
    const raw = await fs.readFile(path.join(jobDir(jobId), "edit.json"), "utf8");
    const edit = JSON.parse(raw) as EditDoc;
    await touchJob(jobId);
    return NextResponse.json({ edit });
  } catch {
    return NextResponse.json({ edit: null });
  }
}

/** PUT { jobId, edit, input? } → persist editor doc so reloads can reopen it. */
export async function PUT(req: Request) {
  let body: { jobId?: string; edit?: EditDoc; input?: EditingInput };
  try {
    body = (await req.json()) as {
      jobId?: string;
      edit?: EditDoc;
      input?: EditingInput;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const jobId = body.jobId;
  if (!isValidJobId(jobId) || !body.edit || typeof body.edit !== "object") {
    return NextResponse.json({ error: "Invalid save." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json(
      { error: "This project expired or was removed." },
      { status: 404 },
    );
  }
  await saveJobEdit(jobId, body.edit);
  if (body.input && typeof body.input === "object") {
    await fs
      .writeFile(
        path.join(jobDir(jobId), "input.json"),
        `${JSON.stringify(body.input)}\n`,
      )
      .catch(() => undefined);
  }
  await touchJob(jobId);
  return NextResponse.json({ ok: true });
}
