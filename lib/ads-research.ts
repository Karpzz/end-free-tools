/** Ads Research - types + client helpers (Meta Ad Library). */

export const ADS_RESEARCH_RESULT_KEY = "end.ads-research.result";

export type AdsResearchCountry =
  | "US"
  | "GB"
  | "CA"
  | "AU"
  | "DE"
  | "FR"
  | "NL"
  | "AE"
  | "ALL";

export type AdsResearchActiveStatus = "ACTIVE" | "INACTIVE" | "ALL";

export type AdsResearchMode = "competitor" | "niche";

export type AdsResearchInput = {
  /** Brand / product / competitor keyword, or niche phrase. */
  query: string;
  /** competitor = resolve Page + their ads; niche = keyword winners by impressions. */
  mode?: AdsResearchMode;
  /** Optional Facebook Page ID(s), comma-separated (up to 10). */
  pageIds?: string;
  country: AdsResearchCountry;
  activeStatus: AdsResearchActiveStatus;
  /** Optional niche context for Claude analysis. */
  niche?: string;
  /** What you're trying to learn (hooks, offers, creative). */
  goal?: string;
};

export type MetaLibraryAd = {
  id: string;
  pageId: string | null;
  pageName: string | null;
  bodies: string[];
  titles: string[];
  captions: string[];
  descriptions: string[];
  platforms: string[];
  snapshotUrl: string | null;
  libraryUrl: string;
  startTime: string | null;
  stopTime: string | null;
  creationTime: string | null;
  /** Days the ad has been (or was) delivering. */
  daysActive: number;
  /** EU transparency reach when Meta returns it. */
  euTotalReach: number | null;
  /** Heuristic score used to rank “top performing”. */
  performanceScore: number;
  performanceReasons: string[];
  /** First creative image / video poster when Meta returns one. */
  imageUrl?: string | null;
  /** Page avatar when present on the public snapshot. */
  pageProfilePictureUrl?: string | null;
  /** CTA button label (Shop Now, Learn More, …). */
  ctaText?: string | null;
  /** Landing / caption link when present. */
  linkUrl?: string | null;
  /** True when the creative is a video (or has a video poster). */
  isVideo?: boolean;
};

export type AdsResearchInsight = {
  summary: string;
  topHooks: string[];
  offerPatterns: string[];
  creativePatterns: string[];
  whatToSteal: string[];
  whatToAvoid: string[];
};

export type AdsResearchResult = {
  input: AdsResearchInput;
  fetchedAt: string;
  source: "meta-public" | "meta-graph" | "rapidapi" | "demo";
  totalReturned: number;
  ads: MetaLibraryAd[];
  insight: AdsResearchInsight | null;
  librarySearchUrl: string;
};

export function isAdsResearchInput(value: unknown): value is AdsResearchInput {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.query === "string" &&
    v.query.trim().length > 0 &&
    typeof v.country === "string" &&
    typeof v.activeStatus === "string"
  );
}

export function buildMetaLibrarySearchUrl(input: AdsResearchInput): string {
  const params = new URLSearchParams({
    active_status: input.activeStatus.toLowerCase(),
    ad_type: "all",
    country: input.country === "ALL" ? "ALL" : input.country,
    is_targeted_country: "false",
    media_type: "all",
    q: input.query.trim(),
    search_type: "keyword_unordered",
  });
  return `https://www.facebook.com/ads/library/?${params.toString()}`;
}

export function daysBetween(startIso: string | null, stopIso: string | null): number {
  if (!startIso) return 0;
  const start = Date.parse(startIso);
  if (Number.isNaN(start)) return 0;
  const end = stopIso ? Date.parse(stopIso) : Date.now();
  if (Number.isNaN(end)) return 0;
  return Math.max(0, Math.round((end - start) / (1000 * 60 * 60 * 24)));
}

/** Rank ads without private spend - long-running + multi-platform + reach win. */
export function scoreMetaAd(ad: Omit<MetaLibraryAd, "performanceScore" | "performanceReasons">): {
  score: number;
  reasons: string[];
} {
  const reasons: string[] = [];
  let score = 0;

  if (ad.daysActive >= 90) {
    score += 40;
    reasons.push("Running 90+ days (usually a winner)");
  } else if (ad.daysActive >= 30) {
    score += 28;
    reasons.push("Running 30+ days");
  } else if (ad.daysActive >= 14) {
    score += 16;
    reasons.push("Running 2+ weeks");
  } else if (ad.daysActive >= 7) {
    score += 8;
    reasons.push("Running 1+ week");
  }

  const platforms = ad.platforms.map((p) => p.toLowerCase());
  if (platforms.includes("instagram")) {
    score += 12;
    reasons.push("On Instagram");
  }
  if (platforms.includes("facebook")) {
    score += 8;
    reasons.push("On Facebook");
  }
  if (platforms.length >= 2) {
    score += 10;
    reasons.push("Multi-platform");
  }

  if (ad.euTotalReach != null) {
    if (ad.euTotalReach >= 1_000_000) {
      score += 30;
      reasons.push("EU reach 1M+");
    } else if (ad.euTotalReach >= 100_000) {
      score += 20;
      reasons.push("EU reach 100k+");
    } else if (ad.euTotalReach >= 10_000) {
      score += 10;
      reasons.push("EU reach 10k+");
    }
  }

  const copyLen = ad.bodies.join(" ").length + ad.titles.join(" ").length;
  if (copyLen >= 40) {
    score += 6;
    reasons.push("Has readable creative copy");
  }

  if (!ad.stopTime) {
    score += 6;
    reasons.push("Still active");
  }

  return { score, reasons };
}
