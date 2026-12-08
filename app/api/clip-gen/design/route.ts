import { NextResponse } from "next/server";

import { getAnthropicApiKey } from "@/lib/claude";
import { designClipCaptions } from "@/lib/clip-gen-design";
import {
  clampClipDuration,
  isClipGenJobTag,
  isClipGenStyleId,
  normalizeCaptionDesign,
  type ClipGenPlannedClip,
} from "@/lib/clip-gen-shared";

export const maxDuration = 180;

export async function POST(req: Request) {
  if (!getAnthropicApiKey()) {
    return NextResponse.json(
      {
        error:
          "Claude API key is not configured. Set ANTHROPIC_API_KEY or CLAUDEAPIKEY.",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const o = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const list = Array.isArray(o.clips) ? o.clips : [];
  const clips: ClipGenPlannedClip[] = list
    .map((item, i) => {
      const c = (item && typeof item === "object" ? item : {}) as Record<
        string,
        unknown
      >;
      const sticky = String(c.stickyText ?? c.title ?? "").trim().slice(0, 180);
      // Keep client ids intact so designs merge back onto the queue.
      const idRaw = String(c.id ?? "")
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 48);
      const id = idRaw || `c${String(i + 1).padStart(2, "0")}`;
      return {
        id,
        title: String(c.title ?? sticky ?? `Clip ${i + 1}`)
          .trim()
          .slice(0, 80),
        stickyText: sticky || `Clip ${i + 1}`,
        body: String(c.body ?? "").trim().slice(0, 200),
        durationSec: clampClipDuration(c.durationSec, 12),
        job: isClipGenJobTag(c.job) ? c.job : "reach",
        why: String(c.why ?? "").trim().slice(0, 200),
        styleId: isClipGenStyleId(c.styleId) ? c.styleId : undefined,
        captionDesign: normalizeCaptionDesign(c.captionDesign),
      };
    })
    .filter((c) => c.stickyText);

  if (!clips.length) {
    return NextResponse.json(
      { error: "Add planned clips before asking END to design captions." },
      { status: 400 },
    );
  }

  try {
    const designs = await designClipCaptions({
      clips,
      goal: String(o.goal ?? "").trim() || undefined,
      niche: String(o.niche ?? "").trim() || undefined,
    });
    return NextResponse.json({ designs });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Caption design failed.",
      },
      { status: 500 },
    );
  }
}
