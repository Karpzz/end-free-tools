/**
 * Meta Ad Library client.
 *
 * Primary: Graph API `/{version}/ads_archive` with META_AD_LIBRARY_TOKEN
 *   (or FACEBOOK_ACCESS_TOKEN / META_ACCESS_TOKEN) - user token + ID verify.
 * Fallback: RapidAPI host configured via RAPIDAPI_META_ADS_HOST.
 * Demo only when ADS_RESEARCH_DEMO=true, or no credentials in development.
 * Never silently demos after a live Meta auth failure.
 */

import {
  buildMetaLibrarySearchUrl,
  daysBetween,
  scoreMetaAd,
  type AdsResearchInput,
  type MetaLibraryAd,
} from "@/lib/ads-research";
import { getRapidApiKey } from "@/lib/instagram-rapidapi";
import { fetchPublicMetaLibraryAds } from "@/lib/meta-ads-public";

const GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || "v21.0";
const DEFAULT_FIELDS = [
  "id",
  "ad_creation_time",
  "ad_creative_bodies",
  "ad_creative_link_captions",
  "ad_creative_link_descriptions",
  "ad_creative_link_titles",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_snapshot_url",
  "page_id",
  "page_name",
  "publisher_platforms",
  "languages",
  "bylines",
  "eu_total_reach",
].join(",");

type GraphAd = {
  id?: string;
  page_id?: string;
  page_name?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_captions?: string[];
  ad_creative_link_descriptions?: string[];
  publisher_platforms?: string[];
  ad_snapshot_url?: string;
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  ad_creation_time?: string;
  eu_total_reach?: number;
};

export function getMetaAdLibraryToken(): string | null {
  return (
    process.env.META_AD_LIBRARY_TOKEN?.trim() ||
    process.env.FACEBOOK_ACCESS_TOKEN?.trim() ||
    process.env.META_ACCESS_TOKEN?.trim() ||
    process.env.FB_ACCESS_TOKEN?.trim() ||
    null
  );
}

export function getMetaAdsRapidHost(): string | null {
  return process.env.RAPIDAPI_META_ADS_HOST?.trim() || null;
}

function demoForced(): boolean {
  const raw = process.env.ADS_RESEARCH_DEMO?.trim().toLowerCase();
  return raw === "true" || raw === "1";
}

function demoAllowedWithoutCredentials(): boolean {
  const raw = process.env.ADS_RESEARCH_DEMO?.trim().toLowerCase();
  if (raw === "false" || raw === "0") return false;
  if (demoForced()) return true;
  // Only when nothing is configured - never after a live Meta/Rapid failure.
  return process.env.NODE_ENV === "development";
}

function isMetaAuthError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("session has expired") ||
    m.includes("error validating access token") ||
    m.includes("invalid oauth") ||
    m.includes("oauthexception") ||
    m.includes("(#190)") ||
    m.includes("code 190") ||
    m.includes("permission") ||
    m.includes("not authorized")
  );
}

function friendlyMetaAuthError(raw: string): Error {
  if (/session has expired|error validating access token/i.test(raw)) {
    return new Error(
      "Meta Ad Library token expired. Generate a fresh user token in Graph API Explorer (ads_read), exchange it for a long-lived token, then update META_AD_LIBRARY_TOKEN in .env and restart.",
    );
  }
  return new Error(
    `Meta Ad Library auth failed: ${raw}. Confirm identity at facebook.com/ID, then use a user token with Ad Library access.`,
  );
}

function libraryUrlForAd(adId: string, country: string): string {
  const params = new URLSearchParams({
    id: adId,
    country: country === "ALL" ? "US" : country,
  });
  return `https://www.facebook.com/ads/library/?${params.toString()}`;
}

function normalizeAd(raw: GraphAd, country: string): MetaLibraryAd {
  const id = String(raw.id || "").trim();
  const start = raw.ad_delivery_start_time || raw.ad_creation_time || null;
  const stop = raw.ad_delivery_stop_time || null;
  const days = daysBetween(start, stop);
  const base = {
    id,
    pageId: raw.page_id ? String(raw.page_id) : null,
    pageName: raw.page_name?.trim() || null,
    bodies: (raw.ad_creative_bodies || []).map((s) => String(s).trim()).filter(Boolean),
    titles: (raw.ad_creative_link_titles || []).map((s) => String(s).trim()).filter(Boolean),
    captions: (raw.ad_creative_link_captions || [])
      .map((s) => String(s).trim())
      .filter(Boolean),
    descriptions: (raw.ad_creative_link_descriptions || [])
      .map((s) => String(s).trim())
      .filter(Boolean),
    platforms: (raw.publisher_platforms || []).map((s) => String(s)),
    snapshotUrl: raw.ad_snapshot_url?.trim() || null,
    libraryUrl: id ? libraryUrlForAd(id, country) : buildMetaLibrarySearchUrl({
      query: raw.page_name || "ad",
      country: (country as AdsResearchInput["country"]) || "US",
      activeStatus: "ALL",
    }),
    startTime: start,
    stopTime: stop,
    creationTime: raw.ad_creation_time || null,
    daysActive: days,
    euTotalReach:
      typeof raw.eu_total_reach === "number" && Number.isFinite(raw.eu_total_reach)
        ? raw.eu_total_reach
        : null,
  };
  const { score, reasons } = scoreMetaAd(base);
  return { ...base, performanceScore: score, performanceReasons: reasons };
}

async function fetchGraphAds(input: AdsResearchInput, limit: number): Promise<MetaLibraryAd[]> {
  const token = getMetaAdLibraryToken();
  if (!token) throw new Error("META_AD_LIBRARY_TOKEN is not configured");

  const countries =
    input.country === "ALL" ? '["US","GB","CA","AU","DE"]' : `["${input.country}"]`;

  const params = new URLSearchParams({
    access_token: token,
    ad_reached_countries: countries,
    ad_type: "ALL",
    ad_active_status: input.activeStatus,
    fields: DEFAULT_FIELDS,
    limit: String(Math.min(50, Math.max(5, limit))),
  });

  const pageIds = (input.pageIds || "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  if (pageIds.length) {
    params.set("search_page_ids", JSON.stringify(pageIds));
  } else {
    params.set("search_terms", input.query.trim().slice(0, 100));
    params.set("search_type", "KEYWORD_UNORDERED");
  }

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/ads_archive?${params}`;
  const res = await fetch(url, { next: { revalidate: 0 } });
  const json = (await res.json()) as {
    data?: GraphAd[];
    error?: { message?: string; code?: number; type?: string };
  };

  if (!res.ok || json.error) {
    const msg =
      json.error?.message ||
      `Meta Ad Library Graph error (${res.status})`;
    throw new Error(msg);
  }

  return (json.data || [])
    .map((row) => normalizeAd(row, input.country))
    .filter((ad) => ad.id);
}

/** Flexible RapidAPI adapter - expects a JSON list under common keys. */
async function fetchRapidAds(input: AdsResearchInput, limit: number): Promise<MetaLibraryAd[]> {
  const key = getRapidApiKey();
  const host = getMetaAdsRapidHost();
  if (!key || !host) {
    throw new Error("RAPIDAPI_META_ADS_HOST / RAPIDAPI_KEY not configured");
  }

  const pathTemplate =
    process.env.RAPIDAPI_META_ADS_PATH?.trim() ||
    "/search?query={query}&country={country}&status={status}&limit={limit}";

  const path = pathTemplate
    .replaceAll("{query}", encodeURIComponent(input.query.trim()))
    .replaceAll("{country}", encodeURIComponent(input.country === "ALL" ? "US" : input.country))
    .replaceAll("{status}", encodeURIComponent(input.activeStatus.toLowerCase()))
    .replaceAll("{limit}", encodeURIComponent(String(limit)));

  const url = `https://${host}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, {
    headers: {
      "x-rapidapi-key": key,
      "x-rapidapi-host": host,
    },
    next: { revalidate: 0 },
  });
  const json = (await res.json()) as unknown;
  if (!res.ok) {
    throw new Error(`RapidAPI Meta Ads error (${res.status})`);
  }

  const rows = extractRapidRows(json).slice(0, limit);
  return rows
    .map((row) => normalizeAd(mapRapidRow(row), input.country))
    .filter((ad) => ad.id);
}

function extractRapidRows(json: unknown): Record<string, unknown>[] {
  if (Array.isArray(json)) return json as Record<string, unknown>[];
  if (!json || typeof json !== "object") return [];
  const obj = json as Record<string, unknown>;
  for (const key of ["data", "ads", "results", "items", "response"]) {
    const v = obj[key];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
    if (v && typeof v === "object") {
      const nested = v as Record<string, unknown>;
      if (Array.isArray(nested.data)) return nested.data as Record<string, unknown>[];
      if (Array.isArray(nested.ads)) return nested.ads as Record<string, unknown>[];
    }
  }
  return [];
}

function mapRapidRow(row: Record<string, unknown>): GraphAd {
  const asArr = (v: unknown): string[] => {
    if (Array.isArray(v)) return v.map(String);
    if (typeof v === "string" && v.trim()) return [v.trim()];
    return [];
  };
  return {
    id: String(row.id || row.ad_archive_id || row.adArchiveID || row.ad_id || ""),
    page_id: row.page_id != null ? String(row.page_id) : row.pageId != null ? String(row.pageId) : undefined,
    page_name: String(row.page_name || row.pageName || row.advertiser || "") || undefined,
    ad_creative_bodies: asArr(row.ad_creative_bodies || row.body || row.bodies || row.ad_text),
    ad_creative_link_titles: asArr(row.ad_creative_link_titles || row.title || row.titles),
    ad_creative_link_captions: asArr(row.ad_creative_link_captions || row.caption),
    ad_creative_link_descriptions: asArr(
      row.ad_creative_link_descriptions || row.description,
    ),
    publisher_platforms: asArr(row.publisher_platforms || row.platforms),
    ad_snapshot_url: String(row.ad_snapshot_url || row.snapshot_url || row.snapshotUrl || "") || undefined,
    ad_delivery_start_time: String(
      row.ad_delivery_start_time || row.start_date || row.startDate || "",
    ) || undefined,
    ad_delivery_stop_time: String(
      row.ad_delivery_stop_time || row.end_date || row.endDate || "",
    ) || undefined,
    ad_creation_time: String(row.ad_creation_time || row.created_at || "") || undefined,
    eu_total_reach:
      typeof row.eu_total_reach === "number"
        ? row.eu_total_reach
        : typeof row.euTotalReach === "number"
          ? row.euTotalReach
          : undefined,
  };
}

function demoAds(input: AdsResearchInput): MetaLibraryAd[] {
  const q = input.query.trim() || "Competitor";
  const samples: GraphAd[] = [
    {
      id: "demo-1001",
      page_id: "1001",
      page_name: `${q} Official`,
      ad_creative_bodies: [
        `Most ${q} brands post content. We post offers.\n\nWatch how we turn one hook into 7 ads.`,
      ],
      ad_creative_link_titles: ["Steal this ad system"],
      publisher_platforms: ["instagram", "facebook"],
      ad_delivery_start_time: new Date(Date.now() - 1000 * 60 * 60 * 24 * 64).toISOString(),
      ad_snapshot_url: buildMetaLibrarySearchUrl(input),
      eu_total_reach: 240000,
    },
    {
      id: "demo-1002",
      page_id: "1002",
      page_name: `${q} Growth`,
      ad_creative_bodies: [
        "POV: your competitor has been running the same UGC ad for 11 weeks.",
      ],
      ad_creative_link_titles: ["Book a demo"],
      publisher_platforms: ["instagram"],
      ad_delivery_start_time: new Date(Date.now() - 1000 * 60 * 60 * 24 * 77).toISOString(),
      ad_snapshot_url: buildMetaLibrarySearchUrl(input),
    },
    {
      id: "demo-1003",
      page_id: "1003",
      page_name: `${q} Lab`,
      ad_creative_bodies: [
        "Before / after. No voiceover tricks. Just the offer + proof.",
      ],
      ad_creative_link_titles: ["See pricing"],
      publisher_platforms: ["facebook", "instagram", "messenger"],
      ad_delivery_start_time: new Date(Date.now() - 1000 * 60 * 60 * 24 * 21).toISOString(),
      ad_delivery_stop_time: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    },
    {
      id: "demo-1004",
      page_id: "1001",
      page_name: `${q} Official`,
      ad_creative_bodies: ["Stop guessing creatives. Rank ads by longevity + platforms."],
      ad_creative_link_titles: ["Free teardown"],
      publisher_platforms: ["instagram"],
      ad_delivery_start_time: new Date(Date.now() - 1000 * 60 * 60 * 24 * 12).toISOString(),
      eu_total_reach: 18000,
    },
    {
      id: "demo-1005",
      page_id: "1004",
      page_name: `${q} Daily`,
      ad_creative_bodies: ["3 hooks. 1 landing page. Kill losers in 72 hours."],
      ad_creative_link_titles: ["Open the playbook"],
      publisher_platforms: ["facebook"],
      ad_delivery_start_time: new Date(Date.now() - 1000 * 60 * 60 * 24 * 45).toISOString(),
    },
  ];
  return samples.map((row) => normalizeAd(row, input.country));
}

export type MetaAdsFetchResult = {
  ads: MetaLibraryAd[];
  source: "meta-public" | "meta-graph" | "rapidapi" | "demo";
};

export async function fetchMetaLibraryAds(
  input: AdsResearchInput,
  limit = 30,
): Promise<MetaAdsFetchResult> {
  const errors: string[] = [];
  const hasMetaToken = Boolean(getMetaAdLibraryToken());
  const hasRapid =
    Boolean(getMetaAdsRapidHost()) && Boolean(getRapidApiKey());

  if (demoForced()) {
    return { ads: rankAds(demoAds(input)), source: "demo" };
  }

  // Free public Ad Library scrape first (no paid keys / Meta token).
  let publicAttempted = false;
  try {
    publicAttempted = true;
    const ads = await fetchPublicMetaLibraryAds(input, limit);
    if (ads.length) {
      return { ads: rankAds(ads), source: "meta-public" };
    }
    errors.push("No live ads matched that search in the Meta Ad Library.");
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }

  if (hasMetaToken) {
    try {
      const ads = await fetchGraphAds(input, limit);
      return { ads: rankAds(ads), source: "meta-graph" };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(msg);
      // Auth failures should not silently become fake demo creatives.
      if (isMetaAuthError(msg) && !errors.some((x) => x.includes("Public Meta"))) {
        throw friendlyMetaAuthError(msg);
      }
    }
  }

  if (hasRapid) {
    try {
      const ads = await fetchRapidAds(input, limit);
      return { ads: rankAds(ads), source: "rapidapi" };
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  // Only use demo when we never reached the public library (and no other creds).
  if (
    !publicAttempted &&
    !hasMetaToken &&
    !hasRapid &&
    demoAllowedWithoutCredentials()
  ) {
    return { ads: rankAds(demoAds(input)), source: "demo" };
  }

  throw new Error(
    errors[0] ||
      "Could not load ads from the public Meta Ad Library. Try again in a minute.",
  );
}

function rankAds(ads: MetaLibraryAd[]): MetaLibraryAd[] {
  return [...ads].sort((a, b) => {
    if (b.performanceScore !== a.performanceScore) {
      return b.performanceScore - a.performanceScore;
    }
    return b.daysActive - a.daysActive;
  });
}
