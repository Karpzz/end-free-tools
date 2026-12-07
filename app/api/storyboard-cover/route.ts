import { createHash } from "crypto";

import { NextResponse } from "next/server";

export const maxDuration = 60;

/** Simple in-memory cache so the same angle doesn't re-bill on refresh. */
const cache = new Map<string, string>();
const CACHE_MAX = 80;

function cacheKey(prompt: string, seed: number, layout: string, model: string) {
  return createHash("sha256")
    .update(`${model}:${layout}:${seed}:${prompt}`)
    .digest("hex")
    .slice(0, 32);
}

function remember(key: string, src: string) {
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  cache.set(key, src);
}

function pollinationsKey() {
  return (
    process.env.POLLINATIONS_API_KEY?.trim() ||
    process.env.POLLINATIONS_KEY?.trim() ||
    ""
  );
}

function fluxModel() {
  return process.env.POLLINATIONS_IMAGE_MODEL?.trim() || "flux";
}

/** Flux via Pollinations (POLLINATIONS_API_KEY). */
async function fluxCover(
  prompt: string,
  seed: number,
  layout: "portrait" | "landscape",
): Promise<string | null> {
  const width = layout === "portrait" ? 768 : 1280;
  const height = layout === "portrait" ? 1024 : 720;
  const key = pollinationsKey();
  const model = fluxModel();
  const url = new URL(
    "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt),
  );
  url.searchParams.set("width", String(width));
  url.searchParams.set("height", String(height));
  url.searchParams.set("nologo", "true");
  url.searchParams.set("seed", String(seed));
  url.searchParams.set("model", model);
  url.searchParams.set("enhance", "true");
  if (key) url.searchParams.set("key", key);

  const headers: Record<string, string> = {
    Accept: "image/*",
    "User-Agent": "ENDFreeTools/1.0",
  };
  if (key) headers.Authorization = `Bearer ${key}`;

  const res = await fetch(url.toString(), {
    headers,
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    console.error("[storyboard-cover] flux status", res.status);
    return null;
  }
  const ct = res.headers.get("content-type") || "";
  if (!ct.startsWith("image/")) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength < 2_000) return null;
  return `data:${ct};base64,${buf.toString("base64")}`;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const o = body as {
    prompt?: unknown;
    seed?: unknown;
    layout?: unknown;
  };
  const prompt = typeof o.prompt === "string" ? o.prompt.trim() : "";
  if (prompt.length < 8) {
    return NextResponse.json({ error: "prompt required" }, { status: 400 });
  }
  const seed =
    typeof o.seed === "number" && Number.isFinite(o.seed)
      ? Math.abs(Math.floor(o.seed))
      : 1;
  const layout = o.layout === "landscape" ? "landscape" : "portrait";
  const model = fluxModel();
  const key = cacheKey(prompt, seed, layout, model);

  const hit = cache.get(key);
  if (hit) {
    return NextResponse.json({ src: hit, provider: "cache", model });
  }

  try {
    const src = await fluxCover(prompt, seed, layout);
    if (src) {
      remember(key, src);
      return NextResponse.json({ src, provider: "flux", model });
    }
  } catch (e) {
    console.error("[storyboard-cover] flux", e);
  }

  return NextResponse.json(
    {
      error:
        "Could not generate Flux cover. Check POLLINATIONS_API_KEY and try again.",
    },
    { status: 503 },
  );
}
