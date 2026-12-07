import { NextResponse } from "next/server";

import { suggestGrade } from "@/lib/editing-director";
import { isValidJobId, jobExists, loadJobAnalysis, touchJob } from "@/lib/editing-jobs";

export const maxDuration = 120;

/** POST { jobId } → a look + slider suggestion from Claude looking at the footage. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const jobId = body.jobId;
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Missing or invalid jobId." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json({ error: "This upload expired. Upload again." }, { status: 404 });
  }
  const analysis = await loadJobAnalysis(jobId);
  if (!analysis) {
    return NextResponse.json({ error: "Missing analysis for this job." }, { status: 404 });
  }
  try {
    await touchJob(jobId);
    const grade = await suggestGrade({ jobId, durationSec: Math.max(0.5, analysis.durationSec) });
    if (!grade) {
      return NextResponse.json(
        { error: "Auto grade needs a Claude API key and readable footage." },
        { status: 400 },
      );
    }
    return NextResponse.json({ grade });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auto grade failed.";
    console.error("[editing/grade]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
