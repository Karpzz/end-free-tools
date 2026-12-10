import { NextResponse } from "next/server";

import {
  astryxMusicAvailable,
  listAstryxMusicTracks,
  resolveAstryxMusicDir,
} from "@/lib/astryx-music-library";

/** GET → ASTRYX local library status + track names (no audio bytes). */
export async function GET() {
  const available = await astryxMusicAvailable();
  if (!available) {
    return NextResponse.json({
      available: false,
      total: 0,
      tracks: [] as { id: string; name: string }[],
      root: null as string | null,
    });
  }
  const tracks = await listAstryxMusicTracks();
  const root = await resolveAstryxMusicDir();
  return NextResponse.json({
    available: true,
    total: tracks.length,
    root,
    tracks: tracks.map((t) => ({ id: t.id, name: t.name })),
  });
}
