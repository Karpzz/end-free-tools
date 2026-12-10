import { NextRequest, NextResponse } from "next/server";

import {
  CLIP_GEN_LOCAL_PACKS,
  isLocalPackId,
  listPackClips,
  LOCAL_PACK_LABELS,
  localPacksEnabled,
  type LocalPackId,
} from "@/lib/editing-pack";

/** Dev-only: preview a local B-roll pack for Clip Generator. */
export async function GET(req: NextRequest) {
  if (!localPacksEnabled()) {
    return NextResponse.json({ error: "Dev only." }, { status: 403 });
  }

  const raw = (req.nextUrl.searchParams.get("pack") || "mriliquid").toLowerCase();
  const pack: LocalPackId = isLocalPackId(raw) ? raw : "mriliquid";
  if (!CLIP_GEN_LOCAL_PACKS.includes(pack)) {
    return NextResponse.json(
      { error: `Pack not available for Clip Machine. Use: ${CLIP_GEN_LOCAL_PACKS.join(", ")}` },
      { status: 400 },
    );
  }

  const clips = await listPackClips(pack);
  const videos = clips.filter((c) => c.kind === "video");
  // Full pack for View all - UI collapses the grid.
  const sample = videos.map((c) => ({
    code: c.code,
    kind: c.kind,
    thumb: c.publicThumb,
    video: c.publicVideo,
    duration: c.duration,
  }));

  return NextResponse.json({
    pack,
    label: LOCAL_PACK_LABELS[pack],
    captionFree: true,
    total: videos.length,
    sample,
  });
}
