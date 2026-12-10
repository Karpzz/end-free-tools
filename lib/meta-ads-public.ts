/**
 * Free Meta Ad Library client - no Meta developer token.
 *
 * Talks to the same public GraphQL the Ad Library website uses
 * (via got-scraping TLS impersonation). Inspired by MetaAdsCollector /
 * community scrapers. Fragile if Meta changes doc_ids; free.
 */

import { gotScraping } from "got-scraping";

import {
  daysBetween,
  scoreMetaAd,
  type AdsResearchInput,
  type MetaLibraryAd,
} from "@/lib/ads-research";

const GRAPHQL_URL = "https://www.facebook.com/api/graphql/";
const HOME_URL = "https://www.facebook.com/";
const LIBRARY_URL = "https://www.facebook.com/ads/library/";

/** Fallbacks - client prefers values extracted from homepage HTML. */
const DOC_ID_SEARCH = "25464068859919530"; // AdLibrarySearchPaginationQuery
const DOC_ID_TYPEAHEAD = "9755915494515334"; // useAdLibraryTypeaheadSuggestionDataSourceQuery

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

type Session = {
  lsd: string;
  rev: string;
  hsi: string;
  cookie: string;
};

type PublicAdRaw = {
  ad_archive_id?: string | number;
  page_id?: string | number;
  page_name?: string;
  is_active?: boolean;
  start_date?: number | string | null;
  end_date?: number | string | null;
  publisher_platform?: string[];
  collation_count?: number | null;
  snapshot?: {
    page_name?: string;
    page_id?: string | number;
    page_profile_picture_url?: string | null;
    body?: { text?: string } | string | null;
    title?: string | null;
    caption?: string | null;
    link_description?: string | null;
    link_url?: string | null;
    cta_text?: string | null;
    display_format?: string | null;
    images?: Array<{
      original_image_url?: string | null;
      resized_image_url?: string | null;
      watermarked_resized_image_url?: string | null;
    }>;
    videos?: Array<{
      video_preview_image_url?: string | null;
      video_hd_url?: string | null;
      video_sd_url?: string | null;
    }>;
    extra_images?: Array<{
      original_image_url?: string | null;
      resized_image_url?: string | null;
      watermarked_resized_image_url?: string | null;
    }>;
    extra_videos?: Array<{
      video_preview_image_url?: string | null;
    }>;
    cards?: Array<{
      body?: string;
      title?: string;
      link_description?: string;
      caption?: string;
      link_url?: string;
      cta_text?: string;
      original_image_url?: string | null;
      resized_image_url?: string | null;
      video_preview_image_url?: string | null;
    }>;
  };
};

function pickImageUrl(img: {
  resized_image_url?: string | null;
  original_image_url?: string | null;
  watermarked_resized_image_url?: string | null;
  video_preview_image_url?: string | null;
}): string | null {
  const url = (
    img.resized_image_url ||
    img.original_image_url ||
    img.watermarked_resized_image_url ||
    img.video_preview_image_url ||
    ""
  ).trim();
  return url || null;
}

function firstImageFromSnapshot(snap: NonNullable<PublicAdRaw["snapshot"]>): {
  imageUrl: string | null;
  isVideo: boolean;
} {
  for (const v of snap.videos || []) {
    const poster = v.video_preview_image_url?.trim();
    if (poster) return { imageUrl: poster, isVideo: true };
  }
  for (const v of snap.extra_videos || []) {
    const poster = v.video_preview_image_url?.trim();
    if (poster) return { imageUrl: poster, isVideo: true };
  }
  for (const img of snap.images || []) {
    const url = pickImageUrl(img);
    if (url) return { imageUrl: url, isVideo: false };
  }
  for (const img of snap.extra_images || []) {
    const url = pickImageUrl(img);
    if (url) return { imageUrl: url, isVideo: false };
  }
  for (const card of snap.cards || []) {
    const poster = card.video_preview_image_url?.trim();
    if (poster) return { imageUrl: poster, isVideo: true };
    const url = pickImageUrl(card);
    if (url) return { imageUrl: url, isVideo: false };
  }
  const fmt = (snap.display_format || "").toUpperCase();
  return {
    imageUrl: null,
    isVideo: fmt.includes("VIDEO") || fmt === "DCO",
  };
}

function extract(html: string, re: RegExp): string | null {
  const m = html.match(re);
  return m?.[1] ?? null;
}

function jazoestFromLsd(lsd: string): string {
  let total = 0;
  for (const c of lsd) total += c.charCodeAt(0);
  return String(2 + total);
}

function textField(v: unknown): string {
  if (!v) return "";
  let s = "";
  if (typeof v === "string") s = v.trim();
  else if (typeof v === "object" && v && "text" in v) {
    s = String((v as { text?: unknown }).text ?? "").trim();
  }
  // Catalog / DCO placeholders aren't real copy.
  if (!s || /\{\{[^{}]+\}\}/.test(s)) return "";
  return s;
}

function unixToIso(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "string" && v.includes("-")) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  // Meta sends seconds.
  const ms = n > 1e12 ? n : n * 1000;
  return new Date(ms).toISOString();
}

async function bootstrapSession(): Promise<Session> {
  const res = await gotScraping({
    url: HOME_URL,
    headers: {
      "user-agent": USER_AGENT,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
      "sec-fetch-site": "none",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
    },
    responseType: "text",
  });
  if (res.statusCode >= 400) {
    throw new Error(`Meta homepage bootstrap failed (${res.statusCode})`);
  }
  const html = res.body;
  const lsd =
    extract(html, /\["LSD",\[\],\{"token":"([^"]+)"\}/) ||
    extract(html, /"LSD",\[\],\{"token":"([^"]+)"\}/) ||
    extract(html, /"lsd":"([^"]+)"/);
  if (!lsd) {
    throw new Error("Could not extract Meta LSD token from homepage");
  }
  const rev =
    extract(html, /"server_revision":(\d+)/) ||
    extract(html, /"__spin_r":(\d+)/) ||
    "1053716622";
  const hsi = extract(html, /"hsi":"(\d+)"/) || String(Date.now());
  const setCookie = res.headers["set-cookie"];
  const cookie = (Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [])
    .map((c) => String(c).split(";")[0])
    .filter(Boolean)
    .join("; ");

  return { lsd, rev, hsi, cookie };
}

async function graphql(
  session: Session,
  opts: {
    docId: string;
    friendlyName: string;
    variables: Record<string, unknown>;
    referer: string;
  },
): Promise<unknown> {
  const body = new URLSearchParams({
    av: "0",
    __aaid: "0",
    __user: "0",
    __a: "1",
    __req: "1",
    dpr: "1",
    __ccg: "GOOD",
    __rev: session.rev,
    __hsi: session.hsi,
    __comet_req: "94",
    lsd: session.lsd,
    jazoest: jazoestFromLsd(session.lsd),
    __spin_r: session.rev,
    __spin_b: "trunk",
    __spin_t: String(Math.floor(Date.now() / 1000)),
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: opts.friendlyName,
    server_timestamps: "true",
    variables: JSON.stringify(opts.variables),
    doc_id: opts.docId,
  });

  const headers: Record<string, string> = {
    "user-agent": USER_AGENT,
    "content-type": "application/x-www-form-urlencoded",
    accept: "*/*",
    origin: "https://www.facebook.com",
    referer: opts.referer,
    "x-fb-friendly-name": opts.friendlyName,
    "x-fb-lsd": session.lsd,
  };
  if (session.cookie) headers.cookie = session.cookie;

  const res = await gotScraping({
    url: GRAPHQL_URL,
    method: "POST",
    headers,
    body: body.toString(),
    responseType: "text",
  });

  let text = res.body;
  if (text.startsWith("for (;;);")) text = text.slice(9);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Meta GraphQL returned non-JSON (${res.statusCode})`);
  }

  const obj = json as Record<string, unknown>;
  if (obj.error != null) {
    throw new Error(
      `Meta GraphQL error ${String(obj.error)}: ${String(obj.errorDescription || obj.errorSummary || "request failed")}`,
    );
  }
  if (Array.isArray(obj.errors) && obj.errors.length) {
    const first = obj.errors[0] as { message?: string };
    throw new Error(first.message || "Meta GraphQL returned errors");
  }
  return json;
}

function libraryUrlForAd(adId: string, country: string): string {
  const params = new URLSearchParams({
    id: adId,
    country: country === "ALL" ? "US" : country,
  });
  return `${LIBRARY_URL}?${params.toString()}`;
}

function normalizePublicAd(raw: PublicAdRaw, country: string): MetaLibraryAd | null {
  const id = String(raw.ad_archive_id ?? "").trim();
  if (!id) return null;
  const snap = raw.snapshot || {};
  const bodies: string[] = [];
  const titles: string[] = [];
  const captions: string[] = [];
  const descriptions: string[] = [];

  const body = textField(snap.body);
  if (body) bodies.push(body);
  if (snap.title?.trim()) titles.push(snap.title.trim());
  if (snap.caption?.trim()) captions.push(snap.caption.trim());
  if (snap.link_description?.trim()) descriptions.push(snap.link_description.trim());

  let ctaText = snap.cta_text?.trim() || null;
  let linkUrl = snap.link_url?.trim() || null;

  for (const card of snap.cards || []) {
    if (card.body?.trim()) bodies.push(card.body.trim());
    if (card.title?.trim()) titles.push(card.title.trim());
    if (card.caption?.trim()) captions.push(card.caption.trim());
    if (card.link_description?.trim()) descriptions.push(card.link_description.trim());
    if (!ctaText && card.cta_text?.trim()) ctaText = card.cta_text.trim();
    if (!linkUrl && card.link_url?.trim()) linkUrl = card.link_url.trim();
  }

  const { imageUrl, isVideo } = firstImageFromSnapshot(snap);
  const pageProfilePictureUrl = snap.page_profile_picture_url?.trim() || null;

  const start = unixToIso(raw.start_date);
  const stop = raw.is_active === false ? unixToIso(raw.end_date) : unixToIso(raw.end_date);
  // Active ads often still have an end_date window; treat still-active as open.
  const stopForDays = raw.is_active ? null : stop;
  const days = daysBetween(start, stopForDays);

  const base = {
    id,
    pageId: raw.page_id != null ? String(raw.page_id) : snap.page_id != null ? String(snap.page_id) : null,
    pageName: (raw.page_name || snap.page_name || "").trim() || null,
    bodies: [...new Set(bodies)],
    titles: [...new Set(titles)],
    captions: [...new Set(captions)],
    descriptions: [...new Set(descriptions)],
    platforms: (raw.publisher_platform || []).map(String),
    snapshotUrl: libraryUrlForAd(id, country),
    libraryUrl: libraryUrlForAd(id, country),
    startTime: start,
    stopTime: raw.is_active ? null : stop,
    creationTime: start,
    daysActive: days,
    euTotalReach: null as number | null,
    imageUrl,
    pageProfilePictureUrl,
    ctaText,
    linkUrl,
    isVideo,
  };
  const { score, reasons } = scoreMetaAd(base);
  const extra: string[] = [];
  if (typeof raw.collation_count === "number" && raw.collation_count > 1) {
    extra.push(`${raw.collation_count} versions of this creative`);
  }
  return {
    ...base,
    performanceScore: score + (typeof raw.collation_count === "number" && raw.collation_count > 1 ? 4 : 0),
    performanceReasons: [...reasons, ...extra],
  };
}

function collectRawAds(payload: unknown): PublicAdRaw[] {
  const out: PublicAdRaw[] = [];
  const root = payload as {
    data?: {
      ad_library_main?: {
        search_results_connection?: {
          edges?: Array<{
            node?: { collated_results?: PublicAdRaw[]; collatedResults?: PublicAdRaw[] };
          }>;
        };
      };
    };
  };
  const edges = root?.data?.ad_library_main?.search_results_connection?.edges || [];
  for (const edge of edges) {
    const node = edge?.node;
    const rows = node?.collated_results || node?.collatedResults || [];
    for (const row of rows) {
      if (row && (row.ad_archive_id != null || row.snapshot)) out.push(row);
    }
  }
  return out;
}

type TypeaheadPage = { pageId: string; pageName: string };

function parseTypeahead(payload: unknown): TypeaheadPage[] {
  const out: TypeaheadPage[] = [];
  const walk = (node: unknown, depth = 0) => {
    if (!node || depth > 8) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    // Prefer real Ad Library typeahead rows (page_id + name).
    const pageId = o.page_id ?? o.pageId;
    const pageName = o.page_name ?? o.pageName ?? o.name;
    if (
      pageId != null &&
      typeof pageName === "string" &&
      pageName.trim() &&
      String(pageId).length >= 5
    ) {
      out.push({ pageId: String(pageId), pageName: pageName.trim() });
    }
    for (const v of Object.values(o)) walk(v, depth + 1);
  };
  walk(payload);
  // Dedupe by page id, keep first (best match usually first).
  const seen = new Set<string>();
  return out.filter((p) => {
    if (seen.has(p.pageId)) return false;
    seen.add(p.pageId);
    return true;
  });
}

async function resolveCompetitorPage(
  session: Session,
  query: string,
  country: string,
): Promise<TypeaheadPage | null> {
  const payload = await graphql(session, {
    docId: DOC_ID_TYPEAHEAD,
    friendlyName: "useAdLibraryTypeaheadSuggestionDataSourceQuery",
    variables: {
      queryString: query,
      country,
      adType: "ALL",
      isMobile: false,
    },
    referer: `${LIBRARY_URL}?active_status=active&ad_type=all&country=${country}&q=${encodeURIComponent(query)}`,
  });
  const pages = parseTypeahead(payload);
  if (!pages.length) return null;
  const q = query.trim().toLowerCase();
  const exact =
    pages.find((p) => p.pageName.toLowerCase() === q) ||
    pages.find((p) => p.pageName.toLowerCase().startsWith(q)) ||
    pages[0];
  return exact || null;
}

async function searchAdsPage(
  session: Session,
  opts: {
    query: string;
    country: string;
    activeStatus: string;
    pageIds?: string[];
    searchType: "KEYWORD_UNORDERED" | "PAGE";
    sortByImpressions: boolean;
    first: number;
  },
): Promise<PublicAdRaw[]> {
  const variables: Record<string, unknown> = {
    activeStatus: opts.activeStatus,
    adType: "ALL",
    bylines: [],
    collationToken: crypto.randomUUID(),
    contentLanguages: [],
    countries: [opts.country === "ALL" ? "US" : opts.country],
    excludedIDs: [],
    first: Math.min(30, Math.max(5, opts.first)),
    isTargetedCountry: false,
    location: null,
    mediaType: "ALL",
    multiCountryFilterMode: null,
    pageIDs: opts.pageIds || [],
    potentialReachInput: [],
    publisherPlatforms: [],
    queryString: opts.searchType === "PAGE" ? "" : opts.query,
    regions: [],
    searchType: opts.searchType,
    sessionID: crypto.randomUUID(),
    source: null,
    startDate: null,
    v: "fbece7",
    viewAllPageID: opts.searchType === "PAGE" && opts.pageIds?.[0] ? opts.pageIds[0] : "0",
  };
  if (opts.sortByImpressions) {
    variables.sortData = {
      direction: "DESCENDING",
      mode: "SORT_BY_TOTAL_IMPRESSIONS",
    };
  }

  const payload = await graphql(session, {
    docId: DOC_ID_SEARCH,
    friendlyName: "AdLibrarySearchPaginationQuery",
    variables,
    referer: `${LIBRARY_URL}?active_status=${opts.activeStatus.toLowerCase()}&ad_type=all&country=${opts.country}&q=${encodeURIComponent(opts.query)}`,
  });
  return collectRawAds(payload);
}

export async function fetchPublicMetaLibraryAds(
  input: AdsResearchInput,
  limit = 30,
): Promise<MetaLibraryAd[]> {
  const country = input.country === "ALL" ? "US" : input.country;
  const activeStatus = input.activeStatus || "ACTIVE";
  const mode = input.mode === "competitor" ? "competitor" : "niche";
  const session = await bootstrapSession();

  let raw: PublicAdRaw[] = [];

  if (mode === "competitor") {
    const page = await resolveCompetitorPage(session, input.query.trim(), country);
    if (page) {
      raw = await searchAdsPage(session, {
        query: input.query.trim(),
        country,
        activeStatus,
        pageIds: [page.pageId],
        searchType: "PAGE",
        sortByImpressions: true,
        first: limit,
      });
      // Stamp page name when snapshot omits it.
      raw = raw.map((r) => ({
        ...r,
        page_name: r.page_name || page.pageName,
        page_id: r.page_id || page.pageId,
      }));
    }
    // Fallback: keyword search if typeahead misses.
    if (!raw.length) {
      raw = await searchAdsPage(session, {
        query: input.query.trim(),
        country,
        activeStatus,
        searchType: "KEYWORD_UNORDERED",
        sortByImpressions: true,
        first: limit,
      });
    }
  } else {
    raw = await searchAdsPage(session, {
      query: input.query.trim(),
      country,
      activeStatus,
      searchType: "KEYWORD_UNORDERED",
      sortByImpressions: true,
      first: limit,
    });
  }

  const ads = raw
    .map((row) => normalizePublicAd(row, country))
    .filter((ad): ad is MetaLibraryAd => Boolean(ad));

  // Dedupe by archive id, keep highest score.
  const byId = new Map<string, MetaLibraryAd>();
  for (const ad of ads) {
    const prev = byId.get(ad.id);
    if (!prev || ad.performanceScore > prev.performanceScore) byId.set(ad.id, ad);
  }

  return [...byId.values()].sort((a, b) => {
    if (b.performanceScore !== a.performanceScore) {
      return b.performanceScore - a.performanceScore;
    }
    return b.daysActive - a.daysActive;
  });
}
