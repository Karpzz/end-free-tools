import { NextResponse } from "next/server";

import { resolveCompetitorAvatar } from "@/lib/resolve-competitor-avatar";

export const maxDuration = 30;

/**
 * Resolve + proxy a competitor face so the report can show real avatars
 * (Instagram CDN often blocks hotlinks from the browser).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ig = url.searchParams.get("ig");
  const name = url.searchParams.get("n");
  const website = url.searchParams.get("w");
  const profileUrl = url.searchParams.get("p");

  if (!ig && !name && !website && !profileUrl) {
    return NextResponse.json(
      { error: "Pass ig, n, w, and/or p query params." },
      { status: 400 },
    );
  }

  try {
    const resolved = await resolveCompetitorAvatar({
      instagramHandle: ig,
      name,
      website,
      profileUrl,
    });
    if (!resolved) {
      return new NextResponse(null, { status: 404 });
    }

    const img = await fetch(resolved, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; ENDFreeTools/1.0; +https://end.software)",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        Referer: "https://www.instagram.com/",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });

    if (!img.ok) {
      return new NextResponse(null, { status: 404 });
    }

    const contentType = img.headers.get("content-type") || "image/jpeg";
    const buf = await img.arrayBuffer();
    if (!buf.byteLength) {
      return new NextResponse(null, { status: 404 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (e) {
    console.error("[competitor-avatar]", e);
    return new NextResponse(null, { status: 404 });
  }
}
