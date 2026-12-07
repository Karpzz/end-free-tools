import { NextResponse } from "next/server";

import { sanitizeEditDoc, type EditDoc } from "@/lib/edit-overlay";
import {
  isEditingInput,
  isEditStyleId,
  isEditThemeId,
  normalizeEditElements,
  normalizeModules,
  type EditingInput,
  type RenderedVideo,
} from "@/lib/editing";
import {
  findSourceVideo,
  isValidJobId,
  jobDir,
  jobExists,
  jobVideoPath,
  loadJobAnalysis,
  markJobKept,
  saveJobEdit,
  touchJob,
} from "@/lib/editing-jobs";
import type { EditIdeasPlan } from "@/lib/edit-ideas";
import { buildEditIdeas, topIdeaPopups } from "@/lib/editing-director";
import {
  buildRenderRecipe,
  docFromRecipe,
  ensurePreviewProxy,
  renderEditDoc,
} from "@/lib/editing-render";

export const maxDuration = 300;

function videoUrl(jobId: string, kind: "edit" | "preview", stamp: number): string {
  return `/api/editing/video/${jobId}?kind=${kind}&v=${stamp}`;
}

/**
 * POST { jobId, styleId, input }  → first render: Claude picks emphasis,
 *   callouts and zooms; returns the editable doc + MP4 + preview proxy.
 * POST { jobId, edit }            → export the edited doc as a new MP4.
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
    return NextResponse.json(
      { error: "This upload expired. Upload the take again to keep editing." },
      { status: 404 },
    );
  }
  const sourcePath = await findSourceVideo(jobId);
  const analysis = await loadJobAnalysis(jobId);
  if (!sourcePath || !analysis) {
    return NextResponse.json(
      { error: "Footage for this job is missing. Upload again." },
      { status: 404 },
    );
  }

  const durationSec = Math.max(0.5, analysis.durationSec);
  let doc: EditDoc;
  let ideas: EditIdeasPlan | null = null;
  if (body.edit) {
    doc = sanitizeEditDoc(body.edit, analysis.words ?? [], durationSec);
  } else {
    if (!isEditStyleId(body.styleId) || !isEditingInput(body.input)) {
      return NextResponse.json(
        { error: "Require styleId (motion | captions) and input, or an edit doc." },
        { status: 400 },
      );
    }
    const raw = body.input;
    const intensity =
      typeof raw.visualIntensity === "number" && Number.isFinite(raw.visualIntensity)
        ? Math.max(0, Math.min(100, raw.visualIntensity))
        : 70;
    const input: EditingInput = {
      ...raw,
      editStyle: body.styleId,
      modules: normalizeModules(raw.modules),
      theme: isEditThemeId(raw.theme) ? raw.theme : "big-type",
      elements: normalizeEditElements(raw.elements),
      visualIntensity: intensity,
      autoVisuals: raw.autoVisuals !== false && intensity > 0,
    };
    // Motion edits get the vision director: it looks at a still from each part
    // and designs the graphics. The text recipe still drives captions, hook and zooms.
    const elements = normalizeEditElements(input.elements);
    const wantGraphics =
      body.styleId === "motion" &&
      input.autoVisuals !== false &&
      (elements.popups || elements.motion || elements.charts);
    const [recipe, plan] = await Promise.all([
      buildRenderRecipe({ styleId: body.styleId, input, analysis }),
      wantGraphics
        ? ensurePreviewProxy(sourcePath, jobVideoPath(jobId, "preview"))
            .then(() => buildEditIdeas({ jobId, input, analysis }))
            .catch((err) => {
              console.error("[editing/render] director failed, using text recipe", err);
              return null;
            })
        : Promise.resolve(null),
    ]);
    doc = docFromRecipe({ recipe, styleId: body.styleId, analysis, input });
    if (plan?.beats.some((b) => b.ideas.length)) {
      ideas = plan;
      const cap = Math.max(2, Math.round(12 * (intensity / 100)));
      const popups = topIdeaPopups(plan, cap);
      if (popups.length) doc = sanitizeEditDoc({ ...doc, popups }, analysis.words ?? [], durationSec);
    }
  }

  // Optional window for "Render this part" (5s check from playhead).
  const rangeStart = Number(body.rangeStart);
  const rangeEnd = Number(body.rangeEnd);
  const partial = body.partial === true && Number.isFinite(rangeStart) && Number.isFinite(rangeEnd);
  if (partial) {
    const a = Math.max(0, Math.min(durationSec - 0.4, rangeStart));
    const b = Math.max(a + 0.4, Math.min(durationSec, rangeEnd));
    const windowCuts = [
      ...(a > 0.04 ? [{ start: 0, end: a }] : []),
      ...(b < durationSec - 0.04 ? [{ start: b, end: durationSec }] : []),
    ];
    doc = sanitizeEditDoc(
      {
        ...doc,
        cuts: [...doc.cuts, ...windowCuts],
      },
      analysis.words ?? [],
      durationSec,
    );
  }

  try {
    await touchJob(jobId);
    const previewPath = jobVideoPath(jobId, "preview");
    await Promise.all([
      ensurePreviewProxy(sourcePath, previewPath),
      renderEditDoc({
        workDir: jobDir(jobId),
        sourcePath,
        outPath: jobVideoPath(jobId, "edit"),
        doc,
        jobId,
      }),
    ]);
    if (!partial) await saveJobEdit(jobId, doc);
    else await markJobKept(jobId).catch(() => undefined);

    const now = Date.now();
    const video: RenderedVideo = {
      styleId: doc.styleId,
      videoUrl: videoUrl(jobId, "edit", now),
      renderedAt: new Date(now).toISOString(),
    };
    return NextResponse.json({
      video,
      edit: doc,
      ideas,
      previewUrl: videoUrl(jobId, "preview", 1),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Render failed.";
    console.error("[editing/render]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
