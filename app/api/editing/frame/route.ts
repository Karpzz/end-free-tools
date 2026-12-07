import fs from "fs/promises";

import { NextResponse } from "next/server";

import { ffmpegGradeFilters, isGradeLookId } from "@/lib/edit-grade";
import { jobFrame } from "@/lib/editing-director";
import { isValidJobId, jobExists } from "@/lib/editing-jobs";

export const maxDuration = 60;

/**
 * GET ?jobId&t[&look][&w] → JPEG still of the take at `t` seconds.
 * `look` grades with the export ffmpeg chain (colour picker thumbs).
 * `w` requests a wider still (e.g. 1080 for thumbnail export) — default stays
 * small so the colour panel stays fast.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jobId = url.searchParams.get("jobId");
  const t = Number(url.searchParams.get("t") ?? "0");
  const look = url.searchParams.get("look");
  const wRaw = Number(url.searchParams.get("w") ?? "0");
  if (!isValidJobId(jobId) || !Number.isFinite(t) || t < 0 || t > 3600) {
    return NextResponse.json({ error: "Invalid frame request." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json({ error: "This upload expired." }, { status: 404 });
  }

  const graded = look && isGradeLookId(look) && look !== "neutral" ? look : null;
  // Colour-picker thumbs stay tiny; thumbnail builder passes w=1080+.
  const width = Number.isFinite(wRaw) && wRaw >= 540
    ? Math.min(1920, Math.round(wRaw))
    : graded || look === "neutral"
      ? 270
      : 432;
  const file = await jobFrame({
    jobId,
    t,
    width,
    filters: graded ? ffmpegGradeFilters(graded) : undefined,
    // v3 = full-range PNG for hi-res (avoids dim limited-range JPEGs)
    cacheKey: graded ? `${graded}-w${width}-v3` : `w${width}-v3`,
  });
  if (!file) return NextResponse.json({ error: "Frame not available." }, { status: 404 });

  const data = await fs.readFile(file);
  const isPng = file.endsWith(".png");
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": isPng ? "image/png" : "image/jpeg",
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
