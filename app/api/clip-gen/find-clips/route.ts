import { NextResponse } from "next/server";

import {
  CLIP_GEN_FIND_MAX,
  findClipsFromSource,
} from "@/lib/clip-gen-find-clips";
import { CLIP_GEN_BATCH_MAX, clampClipCount } from "@/lib/clip-gen-shared";

export const maxDuration = 300;

/**
 * POST { sourceText, goal?, niche?, audience?, clipCount? }
 * → plans visual searches from source, downloads a B-roll pool.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const sourceText = String(body.sourceText ?? "").trim();
  if (sourceText.length < 12) {
    return NextResponse.json(
      { error: "Add source scripts first so we can match B-roll." },
      { status: 400 },
    );
  }

  const clipCount = clampClipCount(body.clipCount, 12);
  // ~3 B-roll assets per planned video, capped for download time.
  const count = Math.min(
    CLIP_GEN_FIND_MAX,
    Math.max(12, Math.min(CLIP_GEN_BATCH_MAX * 2, clipCount * 3)),
  );

  try {
    const found = await findClipsFromSource({
      sourceText,
      goal: String(body.goal ?? "").trim().slice(0, 500) || undefined,
      niche: String(body.niche ?? "").trim().slice(0, 120) || undefined,
      audience: String(body.audience ?? "").trim().slice(0, 120) || undefined,
      count,
    });

    return NextResponse.json({
      findId: found.findId,
      pack: "found",
      label: "Auto-found from source",
      total: found.clips.length,
      queries: found.queries,
      sample: found.clips.map((c) => ({
        code: c.file.replace(/\.mp4$/i, ""),
        thumb: c.thumb,
        title: c.title,
        video: null,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not auto-find clips.",
      },
      { status: 500 },
    );
  }
}
