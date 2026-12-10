import { NextResponse } from "next/server";

export const maxDuration = 20;

const ALLOWED_HOST_RE =
  /(?:^|\.)((?:fbcdn\.net)|(?:facebook\.com)|(?:fbsbx\.com)|(?:cdninstagram\.com))$/i;

function isAllowedCreativeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    if (!ALLOWED_HOST_RE.test(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

/**
 * Proxy Meta Ad Library creative / avatar images.
 * fbcdn often blocks hotlinks from the browser; fetch server-side.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u");
  if (!raw || raw.length > 2500) {
    return NextResponse.json({ error: "Missing or invalid u" }, { status: 400 });
  }

  const target = isAllowedCreativeUrl(raw);
  if (!target) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 400 });
  }

  try {
    const img = await fetch(target.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        Referer: "https://www.facebook.com/ads/library/",
        Origin: "https://www.facebook.com",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });

    if (!img.ok) {
      return new NextResponse(null, { status: 404 });
    }

    const contentType = img.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return new NextResponse(null, { status: 404 });
    }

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
    console.error("[ads-research/creative]", e);
    return new NextResponse(null, { status: 404 });
  }
}
