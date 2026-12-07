import { NextResponse } from "next/server";

import { fetchStockThumbBytes, isStockProvider } from "@/lib/editing-stock";

export const maxDuration = 30;

/**
 * GET ?provider=&id=
 * Proxies stock thumbnails. Openverse/Flickr return 403 when hotlinked
 * from the browser; we fetch server-side with our UA and stream bytes.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const provider = searchParams.get("provider");
  const id = searchParams.get("id");
  if (!isStockProvider(provider) || !id || id.length > 80) {
    return NextResponse.json({ error: "Invalid thumb request." }, { status: 400 });
  }

  const thumb = await fetchStockThumbBytes(provider, id);
  if (!thumb) {
    return NextResponse.json({ error: "Thumb unavailable." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(thumb.body), {
    status: 200,
    headers: {
      "Content-Type": thumb.contentType,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
