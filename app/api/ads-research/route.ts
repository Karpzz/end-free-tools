import { NextResponse } from "next/server";

import {
  buildMetaLibrarySearchUrl,
  isAdsResearchInput,
  type AdsResearchInsight,
  type AdsResearchMode,
  type AdsResearchResult,
} from "@/lib/ads-research";
import {
  claudeJsonCompletion,
  getAnthropicApiKey,
} from "@/lib/claude";
import { fetchMetaLibraryAds } from "@/lib/meta-ads-library";

export const maxDuration = 90;

const MODE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["mode", "reason"],
  properties: {
    mode: { type: "string", enum: ["competitor", "niche"] },
    reason: { type: "string" },
  },
} as const;

const INSIGHT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "topHooks",
    "offerPatterns",
    "creativePatterns",
    "whatToSteal",
    "whatToAvoid",
  ],
  properties: {
    summary: { type: "string" },
    topHooks: { type: "array", items: { type: "string" } },
    offerPatterns: { type: "array", items: { type: "string" } },
    creativePatterns: { type: "array", items: { type: "string" } },
    whatToSteal: { type: "array", items: { type: "string" } },
    whatToAvoid: { type: "array", items: { type: "string" } },
  },
} as const;

function heuristicMode(query: string): AdsResearchMode {
  const q = query.trim();
  const words = q.split(/\s+/).filter(Boolean);
  // Multi-word product/category phrases are usually niches.
  if (words.length >= 2) return "niche";
  // Single proper-looking token → treat as competitor/brand.
  if (/^[A-Z0-9]/.test(q) || /^[A-Za-z0-9.&'-]+$/.test(q)) return "competitor";
  return "niche";
}

async function resolveSearchMode(query: string): Promise<{
  mode: AdsResearchMode;
  reason: string;
}> {
  if (!getAnthropicApiKey()) {
    const mode = heuristicMode(query);
    return {
      mode,
      reason:
        mode === "competitor"
          ? "Heuristic: looks like a brand / page name"
          : "Heuristic: looks like a niche / product phrase",
    };
  }
  try {
    const classified = await claudeJsonCompletion<{
      mode: AdsResearchMode;
      reason: string;
    }>({
      systemExtra: `You route Ads Research queries for END Free Tools.
competitor = a specific brand, company, creator, or Facebook/Instagram advertiser page (Nike, Gymshark, MrBeast, Shopify).
niche = a product category, offer, or problem people advertise (meal prep, sleep gummies, posture corrector, dating app).
If both could fit, prefer competitor for named brands and niche for descriptive phrases.
Keep reason under 12 words.`,
      userPrompt: JSON.stringify({ query }),
      schema: MODE_SCHEMA,
      maxTokens: 200,
    });
    if (classified.mode === "competitor" || classified.mode === "niche") {
      return {
        mode: classified.mode,
        reason: String(classified.reason || "").trim() || `Classified as ${classified.mode}`,
      };
    }
  } catch {
    // fall through
  }
  const mode = heuristicMode(query);
  return { mode, reason: `Fallback heuristic → ${mode}` };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!isAdsResearchInput(body)) {
      return NextResponse.json(
        { error: "Provide query, country, and activeStatus." },
        { status: 400 },
      );
    }

    const forcedMode =
      body.mode === "competitor" || body.mode === "niche" ? body.mode : null;
    const classified = forcedMode
      ? { mode: forcedMode, reason: `Forced ${forcedMode}` }
      : await resolveSearchMode(body.query.trim());

    const input = {
      query: body.query.trim(),
      mode: classified.mode,
      pageIds: body.pageIds?.trim() || undefined,
      country: body.country,
      activeStatus: body.activeStatus,
      niche: body.niche?.trim() || undefined,
      goal:
        body.goal?.trim() ||
        (classified.mode === "competitor"
          ? "Find this competitor's longest-running / top creatives"
          : "Find top-performing ads in this niche by longevity and impressions"),
    };

    const { ads, source } = await fetchMetaLibraryAds(input, 36);
    const top = ads.slice(0, 24);

    let insight: AdsResearchInsight | null = null;
    if (top.length && getAnthropicApiKey()) {
      try {
        insight = await claudeJsonCompletion<AdsResearchInsight>({
          systemExtra: `You are an ads creative strategist for END Free Tools.
Search was classified as ${classified.mode} (${classified.reason}).
Analyze Meta Ad Library creatives. Meta rarely exposes spend for commercial ads - treat longevity, multi-platform presence, and EU reach (when present) as performance proxies.
Be concrete. No filler. Tie insights back to the ${classified.mode === "competitor" ? "competitor's" : "niche's"} winning patterns.`,
          userPrompt: JSON.stringify({
            brief: {
              query: input.query,
              mode: classified.mode,
              modeReason: classified.reason,
              niche: input.niche || null,
              goal: input.goal,
              country: input.country,
            },
            rankedAds: top.slice(0, 16).map((ad) => ({
              page: ad.pageName,
              score: ad.performanceScore,
              reasons: ad.performanceReasons,
              daysActive: ad.daysActive,
              platforms: ad.platforms,
              titles: ad.titles,
              bodies: ad.bodies.slice(0, 2),
              euTotalReach: ad.euTotalReach,
              stillActive: !ad.stopTime,
            })),
          }),
          schema: INSIGHT_SCHEMA,
        });
      } catch {
        insight = null;
      }
    }

    if (!insight && top.length) {
      insight = {
        summary: `Pulled ${top.length} Meta Ad Library creatives for “${input.query}” (${classified.mode}). Ranked by longevity, platforms, and public reach signals - not private ROAS.`,
        topHooks: top
          .flatMap((ad) => ad.bodies)
          .map((b) => b.split("\n")[0]!.trim())
          .filter(Boolean)
          .slice(0, 6),
        offerPatterns: top
          .flatMap((ad) => ad.titles)
          .filter(Boolean)
          .slice(0, 6),
        creativePatterns: [
          ...new Set(
            top.flatMap((ad) =>
              ad.platforms.map((p) => p.toLowerCase()),
            ),
          ),
        ].map((p) => `Heavy on ${p}`),
        whatToSteal: top.slice(0, 3).map(
          (ad) =>
            `${ad.pageName || "Advertiser"}: ${ad.performanceReasons[0] || "long-running creative"}`,
        ),
        whatToAvoid: [
          "Copying expired short tests that never scaled",
          "Judging winners by likes - Meta Library rank ≠ engagement vanity",
        ],
      };
    }

    const result: AdsResearchResult = {
      input,
      fetchedAt: new Date().toISOString(),
      source,
      totalReturned: ads.length,
      ads: top,
      insight,
      librarySearchUrl: buildMetaLibrarySearchUrl(input),
    };

    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Ads research failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
