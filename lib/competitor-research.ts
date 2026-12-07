export const COMPETITOR_RESEARCH_RESULT_KEY = "end.competitor-research.result";

export type ContentGoal =
  | "leads"
  | "bookings"
  | "sales"
  | "authority"
  | "recruiting";

export type CompetitorResearchInput = {
  businessName: string;
  niche: string;
  location: string;
  website?: string;
  knownCompetitors?: string;
  platforms?: string;
  /** Matched niche pack slug from data/niches */
  nicheSlug?: string;
  primaryOffer?: string;
  idealCustomer?: string;
  customerProblem?: string;
  uniqueAdvantage?: string;
  contentGoal?: ContentGoal | string;
  postingCapacity?: string;
  brandVoice?: string;
  /** Optional profile / page URLs for platforms they already run */
  socialLinks?: {
    instagram?: string;
    tiktok?: string;
    youtube?: string;
    x?: string;
    linkedin?: string;
    telegram?: string;
  };
};

export type CompetitorProfile = {
  name: string;
  website: string | null;
  platformFocus: string[];
  contentAngles: string[];
  strengths: string[];
  weaknesses: string[];
  geoScope?: "local" | "national" | "international";
  /** Instagram @handle when known */
  instagramHandle?: string | null;
  /** Profile / channel URL when known */
  profileUrl?: string | null;
  /** Avatar / logo URL (enriched server-side when possible) */
  imageUrl?: string | null;
};

export type EvidenceMediaItem = {
  code: string;
  url: string;
  kind: "reel" | "post" | string;
  caption: string | null;
  playCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  thumbUrl: string | null;
  videoUrl: string | null;
  takenAt?: number | null;
  isPinned?: boolean;
  bucket?: "best" | "worst" | "latest";
  hookGuess?: string | null;
  formatGuess?: string | null;
  transcriptExcerpt?: string | null;
  visualBrief?: string | null;
};

export type CompetitorResearchEvidence = {
  ownMedia: EvidenceMediaItem[];
  sourceLabel?: string | null;
};

export type RecommendedAngle = {
  title: string;
  hook: string;
  why: string;
  funnel: "top" | "middle" | "bottom";
  format?: string;
  cta?: string;
};

export type ContentPillar = {
  name: string;
  purpose: string;
  exampleTopics: string[];
};

export type WeeklyPlanItem = {
  slot: string;
  pillar: string;
  format: string;
  angleHint: string;
};

export type PatternInsight = {
  pattern: string;
  evidence: string;
  howToUse: string;
};

export type CompetitorResearchResult = {
  summary: string;
  competitors: CompetitorProfile[];
  marketGaps: string[];
  recommendedAngles: RecommendedAngle[];
  contentPillars: ContentPillar[];
  weeklyPlan: WeeklyPlanItem[];
  patternInsights: PatternInsight[];
  filmingNotes: string[];
  nextActions: string[];
  /** Optimal cadence when intake asked AI to decide, or echoed fixed capacity */
  recommendedCadence?: string;
  cadenceRationale?: string;
};

export type CompetitorResearchPayload = {
  form: CompetitorResearchInput;
  result: CompetitorResearchResult;
  evidence?: CompetitorResearchEvidence | null;
};

export function isCompetitorResearchInput(
  x: unknown,
): x is CompetitorResearchInput {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.businessName === "string" &&
    typeof o.niche === "string" &&
    typeof o.location === "string" &&
    o.businessName.trim().length > 0 &&
    o.niche.trim().length > 0 &&
    o.location.trim().length > 0
  );
}

/** Soft-normalize older session payloads missing strategy fields. */
export function normalizeCompetitorResearchResult(
  raw: unknown,
): CompetitorResearchResult | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Partial<CompetitorResearchResult>;
  if (
    typeof o.summary !== "string" ||
    !Array.isArray(o.competitors) ||
    !Array.isArray(o.marketGaps) ||
    !Array.isArray(o.recommendedAngles)
  ) {
    return null;
  }
  const competitors = Array.isArray(o.competitors)
    ? o.competitors.map((c) => ({
        ...c,
        instagramHandle:
          typeof c.instagramHandle === "string" ? c.instagramHandle : null,
        profileUrl: typeof c.profileUrl === "string" ? c.profileUrl : null,
        imageUrl: typeof c.imageUrl === "string" ? c.imageUrl : null,
      }))
    : [];

  return {
    summary: o.summary,
    competitors,
    marketGaps: o.marketGaps,
    recommendedAngles: o.recommendedAngles,
    contentPillars: Array.isArray(o.contentPillars) ? o.contentPillars : [],
    weeklyPlan: Array.isArray(o.weeklyPlan) ? o.weeklyPlan : [],
    patternInsights: Array.isArray(o.patternInsights) ? o.patternInsights : [],
    filmingNotes: Array.isArray(o.filmingNotes) ? o.filmingNotes : [],
    nextActions: Array.isArray(o.nextActions) ? o.nextActions : [],
    recommendedCadence:
      typeof o.recommendedCadence === "string" ? o.recommendedCadence : undefined,
    cadenceRationale:
      typeof o.cadenceRationale === "string" ? o.cadenceRationale : undefined,
  };
}

export function normalizeCompetitorResearchEvidence(
  raw: unknown,
): CompetitorResearchEvidence | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<CompetitorResearchEvidence>;
  if (!Array.isArray(o.ownMedia)) return null;
  return {
    ownMedia: o.ownMedia,
    sourceLabel: typeof o.sourceLabel === "string" ? o.sourceLabel : null,
  };
}

/** Bucket own media into best / worst / latest for the report. */
export function bucketOwnMedia(
  items: EvidenceMediaItem[],
): {
  best: EvidenceMediaItem[];
  worst: EvidenceMediaItem[];
  latest: EvidenceMediaItem[];
} {
  const scored = items
    .filter((m) => m.playCount != null || m.likeCount != null)
    .map((m) => ({
      ...m,
      _score: (m.playCount ?? 0) + (m.likeCount ?? 0) * 8,
    }))
    .sort((a, b) => b._score - a._score);

  const best = scored.slice(0, 3).map(({ _score, ...m }) => ({
    ...m,
    bucket: "best" as const,
  }));
  const worst = [...scored]
    .reverse()
    .slice(0, 3)
    .map(({ _score, ...m }) => ({ ...m, bucket: "worst" as const }));

  // Latest = newest by timestamp, excluding pinned (pins float to top of IG feeds).
  const unpinned = items.filter((m) => !m.isPinned);
  const dated = [...unpinned]
    .filter((m) => typeof m.takenAt === "number" && (m.takenAt as number) > 0)
    .sort((a, b) => (b.takenAt ?? 0) - (a.takenAt ?? 0));
  const latestSource =
    dated.length >= 3
      ? dated
      : dated.length
        ? [
            ...dated,
            ...unpinned.filter((m) => !dated.some((d) => d.code === m.code)),
          ]
        : unpinned.length
          ? unpinned
          : items;
  const latest = latestSource.slice(0, 3).map((m) => ({
    ...m,
    bucket: "latest" as const,
  }));

  return { best, worst, latest };
}

/** Sentinel value: model should pick optimal volume for niche + goal. */
export const POSTING_CAPACITY_AI = "ai-optimal";

/** Sentinel: model picks the primary content goal. */
export const CONTENT_GOAL_AI = "ai-optimal";

export type CompetitorResearchIntakeDraft = {
  primaryOffer: string;
  idealCustomer: string;
  customerProblem: string;
  uniqueAdvantage: string;
  contentGoal: ContentGoal;
  brandVoice: string;
};
