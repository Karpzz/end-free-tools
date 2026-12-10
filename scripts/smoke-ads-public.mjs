/**
 * Smoke-test free public Meta Ad Library fetch.
 * Usage: node scripts/smoke-ads-public.mjs
 */
import { gotScraping } from "got-scraping";

const DOC_ID = "25464068859919530";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function extract(html, re) {
  const m = html.match(re);
  return m?.[1] ?? null;
}

async function search(query, sort = true) {
  const home = await gotScraping({
    url: "https://www.facebook.com/",
    headers: {
      "user-agent": UA,
      accept: "text/html",
      "sec-fetch-site": "none",
    },
    responseType: "text",
  });
  const html = home.body;
  const lsd =
    extract(html, /\["LSD",\[\],\{"token":"([^"]+)"\}/) ||
    extract(html, /"lsd":"([^"]+)"/);
  const rev = extract(html, /"server_revision":(\d+)/) || "1053716622";
  const hsi = extract(html, /"hsi":"(\d+)"/) || String(Date.now());
  if (!lsd) throw new Error("no lsd");
  const jazoest = String(2 + [...lsd].reduce((s, c) => s + c.charCodeAt(0), 0));
  const variables = {
    activeStatus: "ACTIVE",
    adType: "ALL",
    bylines: [],
    collationToken: crypto.randomUUID(),
    contentLanguages: [],
    countries: ["US"],
    excludedIDs: [],
    first: 5,
    isTargetedCountry: false,
    location: null,
    mediaType: "ALL",
    multiCountryFilterMode: null,
    pageIDs: [],
    potentialReachInput: [],
    publisherPlatforms: [],
    queryString: query,
    regions: [],
    searchType: "KEYWORD_UNORDERED",
    sessionID: crypto.randomUUID(),
    source: null,
    startDate: null,
    v: "fbece7",
    viewAllPageID: "0",
  };
  if (sort) {
    variables.sortData = {
      direction: "DESCENDING",
      mode: "SORT_BY_TOTAL_IMPRESSIONS",
    };
  }
  const body = new URLSearchParams({
    av: "0",
    __aaid: "0",
    __user: "0",
    __a: "1",
    __req: "1",
    dpr: "1",
    __ccg: "GOOD",
    __rev: rev,
    __hsi: hsi,
    __comet_req: "94",
    lsd,
    jazoest,
    __spin_r: rev,
    __spin_b: "trunk",
    __spin_t: String(Math.floor(Date.now() / 1000)),
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: "AdLibrarySearchPaginationQuery",
    server_timestamps: "true",
    variables: JSON.stringify(variables),
    doc_id: DOC_ID,
  });
  const res = await gotScraping({
    url: "https://www.facebook.com/api/graphql/",
    method: "POST",
    headers: {
      "user-agent": UA,
      "content-type": "application/x-www-form-urlencoded",
      origin: "https://www.facebook.com",
      referer: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&q=${encodeURIComponent(query)}`,
      "x-fb-friendly-name": "AdLibrarySearchPaginationQuery",
      "x-fb-lsd": lsd,
    },
    body: body.toString(),
    responseType: "text",
  });
  let text = res.body;
  if (text.startsWith("for (;;);")) text = text.slice(9);
  const json = JSON.parse(text);
  const edges =
    json?.data?.ad_library_main?.search_results_connection?.edges || [];
  return edges.flatMap((e) => e?.node?.collated_results || []).filter(Boolean);
}

const niche = await search("meal prep");
console.log("NICHE", niche.length);
for (const ad of niche.slice(0, 3)) {
  console.log(
    "-",
    ad.page_name || ad.snapshot?.page_name,
    (ad.snapshot?.body?.text || ad.snapshot?.title || "").slice(0, 70),
  );
}
const brand = await search("Gymshark");
console.log("BRAND", brand.length);
for (const ad of brand.slice(0, 3)) {
  console.log(
    "-",
    ad.page_name || ad.snapshot?.page_name,
    (ad.snapshot?.body?.text || ad.snapshot?.title || "").slice(0, 70),
  );
}
