import { NextResponse } from "next/server";

import {
  DEFAULT_EDITING_MODULES,
  isEditingInput,
  isEditThemeId,
  normalizeModules,
  type EditingInput,
} from "@/lib/editing";
import { buildEditIdeas } from "@/lib/editing-director";
import { isValidJobId, jobExists, loadJobAnalysis, touchJob } from "@/lib/editing-jobs";

export const maxDuration = 300;

/**
 * POST { jobId, input?, theme?, avoid? }
 * → the vision director looks at a still from each part of the take and
 *   returns 3-5 graphic ideas per part plus a grade suggestion.
 */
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

  const base: EditingInput = isEditingInput(body.input)
    ? { ...body.input, modules: normalizeModules(body.input.modules) }
    : {
        businessName: "",
        niche: "",
        platform: "instagram-reel",
        modules: { ...DEFAULT_EDITING_MODULES },
      };
  const input: EditingInput = {
    ...base,
    theme: isEditThemeId(body.theme) ? body.theme : isEditThemeId(base.theme) ? base.theme : "high-energy",
  };
  const avoid = Array.isArray(body.avoid)
    ? (body.avoid as unknown[]).map((v) => String(v ?? "").slice(0, 60)).filter(Boolean).slice(0, 40)
    : undefined;

  try {
    await touchJob(jobId);
    const ideas = await buildEditIdeas({ jobId, input, analysis, avoid });
    return NextResponse.json({ ideas });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not build ideas.";
    console.error("[editing/ideas]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
