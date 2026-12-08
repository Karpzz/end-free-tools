import { NextResponse } from "next/server";

import {
  DEFAULT_EDITING_MODULES,
  isEditingInput,
  normalizeModules,
  type EditingInput,
} from "@/lib/editing";
import { isValidJobId, jobExists, loadJobAnalysis, touchJob } from "@/lib/editing-jobs";
import {
  isLocalPackId,
  listPackClips,
  LOCAL_PACK_LABELS,
  localPacksEnabled,
  packProviderId,
  type LocalPackId,
} from "@/lib/editing-pack";
import {
  isStockProvider,
  planStockInserts,
  placeStockOption,
  searchStock,
  stockProviderLabel,
  withPublicMomentThumbs,
  withPublicThumbs,
  type StockHint,
  type StockOption,
  type StockProvider,
} from "@/lib/editing-stock";

export const maxDuration = 300;

/**
 * POST { jobId, action: "plan", input?, maxInserts?, hints? }
 *   → picks moments, searches, vision-ranks thumbnails, places the winners.
 * POST { jobId, action: "search", query }
 *   → candidates for a manual search.
 * POST { jobId, action: "use", provider, id, start, end, mode?, label? }
 *   → downloads one candidate and returns it as an insert clip.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const jobId = body.jobId;
  if (!isValidJobId(jobId)) {
    return NextResponse.json({ error: "Missing or invalid jobId." }, { status: 400 });
  }
  if (!(await jobExists(jobId))) {
    return NextResponse.json({ error: "This upload expired. Upload again." }, { status: 404 });
  }
  const analysis = await loadJobAnalysis(jobId);
  if (!analysis) {
    return NextResponse.json({ error: "Missing analysis for this job." }, { status: 404 });
  }
  const duration = Math.max(0.5, analysis.durationSec);
  const action = typeof body.action === "string" ? body.action : "plan";
  const sourceRaw = typeof body.source === "string" ? body.source : "all";
  const source =
    sourceRaw === "web" || sourceRaw === "pack" || sourceRaw === "all" ? sourceRaw : "all";
  const provider = stockProviderLabel(source);

  try {
    await touchJob(jobId);

    if (action === "search") {
      const options = withPublicThumbs(
        await searchStock(String(body.query ?? ""), source === "web" ? 12 : 8, source),
      );
      return NextResponse.json({ options, provider, source });
    }

    if (action === "pack") {
      if (!localPacksEnabled()) {
        return NextResponse.json(
          { error: "Local packs are only available in development." },
          { status: 403 },
        );
      }
      const packRaw = String(body.pack ?? "mriliquid").toLowerCase();
      const pack: LocalPackId = isLocalPackId(packRaw) ? packRaw : "mriliquid";
      const clips = await listPackClips(pack);
      const provider = packProviderId(pack);
      const label = LOCAL_PACK_LABELS[pack];
      const options: StockOption[] = withPublicThumbs(
        clips.map((c) => ({
          provider,
          id: c.code,
          kind: (c.kind === "photo" ? "photo" : "video") as "photo" | "video",
          title: (c.caption.split("\n")[0] || c.code).slice(0, 60),
          thumb: c.publicThumb || `/style-refs/${pack}/${c.code}.jpg`,
          credit: `${label} / local pack`,
        })),
      );
      return NextResponse.json({
        options,
        provider: `${label} pack`,
        total: clips.length,
        pack,
      });
    }

    if (action === "use") {
      const start = Number(body.start);
      const end = Number(body.end);
      if (
        !isStockProvider(body.provider) ||
        typeof body.id !== "string" ||
        !Number.isFinite(start) ||
        !Number.isFinite(end)
      ) {
        return NextResponse.json({ error: "Invalid stock selection." }, { status: 400 });
      }
      const s = Math.max(0, Math.min(duration - 0.5, start));
      const insert = await placeStockOption({
        jobId,
        provider: body.provider,
        id: body.id,
        start: s,
        end: Math.max(s + 0.8, Math.min(duration, end, s + 8)),
        mode: body.mode === "pip" ? "pip" : "cutaway",
        label: typeof body.label === "string" ? body.label : undefined,
      });
      return NextResponse.json({ insert, provider });
    }

    const input: EditingInput = isEditingInput(body.input)
      ? { ...body.input, modules: normalizeModules(body.input.modules) }
      : {
          businessName: "",
          niche: "",
          platform: "instagram-reel",
          modules: { ...DEFAULT_EDITING_MODULES },
        };
    const maxInserts =
      typeof body.maxInserts === "number" && Number.isFinite(body.maxInserts)
        ? Math.max(1, Math.min(6, Math.floor(body.maxInserts)))
        : 4;
    const hints: StockHint[] = Array.isArray(body.hints)
      ? (body.hints as Record<string, unknown>[])
          .map((h) => ({
            start: Number(h?.start),
            end: Number(h?.end),
            query: String(h?.query ?? "").slice(0, 80),
          }))
          .filter((h) => Number.isFinite(h.start) && h.query.trim())
          .slice(0, 12)
      : [];

    const result = await planStockInserts({ jobId, input, analysis, maxInserts, hints });
    return NextResponse.json({
      ...result,
      moments: withPublicMomentThumbs(result.moments),
      provider,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "B-roll search failed.";
    console.error("[editing/stock]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
