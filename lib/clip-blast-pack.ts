/**
 * Clip blast pack - mass export from Viral Scripts (+ optional Competitor Research)
 * for Clip Content Machine / external AI.
 */

import {
  CLIP_GEN_BATCH_MAX,
  clampClipCount,
  formatViralPostsForClipGen,
  type ClipGenImportPayload,
} from "@/lib/clip-gen-shared";
import {
  COMPETITOR_RESEARCH_RESULT_KEY,
  normalizeCompetitorResearchResult,
  type CompetitorResearchPayload,
} from "@/lib/competitor-research";
import type { PlatformPost, ViralScriptsInput, ViralScriptsResult } from "@/lib/viral-scripts";

export const CLIP_BLAST_PACK_KIND = "end.clip-blast-pack" as const;

export type ClipBlastPackPost = {
  title: string;
  hook: string;
  body: string;
  coverText: string;
  platform: string;
  surface: string;
  cta: string;
  filmingNotes?: string;
};

export type ClipBlastPackCompetitor = {
  summary: string;
  marketGaps: string[];
  patternInsights: { pattern: string; howToUse: string }[];
  recommendedAngles: { title: string; hook: string; funnel?: string; format?: string; cta?: string }[];
};

export type ClipBlastPack = {
  kind: typeof CLIP_BLAST_PACK_KIND;
  version: 1;
  exportedAt: string;
  form: {
    businessName?: string;
    niche?: string;
    audience?: string;
    contentGoal?: string;
    offer?: string;
    brandVoice?: string;
  };
  posts: ClipBlastPackPost[];
  strategy: {
    summary?: string;
    starterHooks?: string[];
    positioning?: string;
  };
  competitor?: ClipBlastPackCompetitor;
  clipCount: number;
};

function slugify(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 48) || "blast"
  );
}

function slimPost(p: PlatformPost | ClipBlastPackPost): ClipBlastPackPost {
  return {
    title: String(p.title ?? "").trim().slice(0, 120),
    hook: String(p.hook ?? "").trim().slice(0, 280),
    body: String(p.body ?? "").trim().slice(0, 800),
    coverText: String(p.coverText ?? "").trim().slice(0, 160),
    platform: String(p.platform ?? "").trim().slice(0, 40),
    surface: String(p.surface ?? "").trim().slice(0, 40),
    cta: String(p.cta ?? "").trim().slice(0, 160),
    filmingNotes: String(
      "filmingNotes" in p ? (p.filmingNotes ?? "") : "",
    )
      .trim()
      .slice(0, 200) || undefined,
  };
}

/** Compact competitor slice for blast packs (session or payload). */
export function compactCompetitorForBlast(
  payload: CompetitorResearchPayload | null | undefined,
): ClipBlastPackCompetitor | undefined {
  const result = normalizeCompetitorResearchResult(payload?.result);
  if (!result?.summary?.trim()) return undefined;
  return {
    summary: result.summary.trim().slice(0, 1200),
    marketGaps: (result.marketGaps ?? []).slice(0, 8).map((g) => String(g).slice(0, 200)),
    patternInsights: (result.patternInsights ?? []).slice(0, 8).map((p) => ({
      pattern: String(p.pattern ?? "").slice(0, 120),
      howToUse: String(p.howToUse ?? "").slice(0, 240),
    })),
    recommendedAngles: (result.recommendedAngles ?? []).slice(0, 12).map((a) => ({
      title: String(a.title ?? "").slice(0, 100),
      hook: String(a.hook ?? "").slice(0, 200),
      funnel: a.funnel ? String(a.funnel).slice(0, 40) : undefined,
      format: a.format ? String(a.format).slice(0, 40) : undefined,
      cta: a.cta ? String(a.cta).slice(0, 120) : undefined,
    })),
  };
}

/** Read competitor research from sessionStorage when present. */
export function loadSessionCompetitorForBlast(): ClipBlastPackCompetitor | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(COMPETITOR_RESEARCH_RESULT_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as CompetitorResearchPayload;
    return compactCompetitorForBlast(parsed);
  } catch {
    return undefined;
  }
}

export function buildClipBlastPack(opts: {
  form: Pick<
    ViralScriptsInput,
    | "businessName"
    | "niche"
    | "audience"
    | "contentGoal"
    | "offer"
    | "brandVoice"
  >;
  result: Pick<
    ViralScriptsResult,
    "summary" | "positioning" | "starterHooks" | "platformPosts"
  >;
  competitor?: ClipBlastPackCompetitor | null;
  clipCount?: number;
}): ClipBlastPack {
  const posts = (opts.result.platformPosts ?? [])
    .map(slimPost)
    .filter((p) => p.hook || p.coverText || p.title || p.body)
    .slice(0, CLIP_GEN_BATCH_MAX);

  const clipCount = clampClipCount(
    opts.clipCount ?? Math.max(6, posts.length),
    Math.min(CLIP_GEN_BATCH_MAX, Math.max(6, posts.length || 8)),
  );

  return {
    kind: CLIP_BLAST_PACK_KIND,
    version: 1,
    exportedAt: new Date().toISOString(),
    form: {
      businessName: opts.form.businessName?.trim() || undefined,
      niche: opts.form.niche?.trim() || undefined,
      audience: opts.form.audience?.trim() || undefined,
      contentGoal: opts.form.contentGoal?.trim() || undefined,
      offer: opts.form.offer?.trim() || undefined,
      brandVoice: opts.form.brandVoice?.trim() || undefined,
    },
    posts,
    strategy: {
      summary: opts.result.summary?.trim().slice(0, 1500) || undefined,
      positioning: opts.result.positioning?.trim().slice(0, 800) || undefined,
      starterHooks: (opts.result.starterHooks ?? [])
        .slice(0, 16)
        .map((h) => String(h).trim().slice(0, 160))
        .filter(Boolean),
    },
    competitor: opts.competitor || undefined,
    clipCount,
  };
}

export function parseClipBlastPack(raw: unknown): ClipBlastPack | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.kind !== CLIP_BLAST_PACK_KIND) return null;
  const formRaw =
    o.form && typeof o.form === "object"
      ? (o.form as Record<string, unknown>)
      : {};
  const postsRaw = Array.isArray(o.posts) ? o.posts : [];
  const posts = postsRaw
    .map((item) => {
      const p = (item && typeof item === "object" ? item : {}) as Record<
        string,
        unknown
      >;
      return slimPost({
        title: String(p.title ?? ""),
        hook: String(p.hook ?? ""),
        body: String(p.body ?? ""),
        coverText: String(p.coverText ?? ""),
        platform: String(p.platform ?? ""),
        surface: String(p.surface ?? ""),
        cta: String(p.cta ?? ""),
        filmingNotes: String(p.filmingNotes ?? ""),
        formatName: "",
        job: "reach",
      });
    })
    .filter((p) => p.hook || p.coverText || p.title || p.body)
    .slice(0, CLIP_GEN_BATCH_MAX);

  if (!posts.length) return null;

  const strategyRaw =
    o.strategy && typeof o.strategy === "object"
      ? (o.strategy as Record<string, unknown>)
      : {};
  const competitorRaw =
    o.competitor && typeof o.competitor === "object"
      ? (o.competitor as Record<string, unknown>)
      : null;

  let competitor: ClipBlastPackCompetitor | undefined;
  if (competitorRaw && typeof competitorRaw.summary === "string") {
    competitor = {
      summary: competitorRaw.summary.trim().slice(0, 1200),
      marketGaps: Array.isArray(competitorRaw.marketGaps)
        ? competitorRaw.marketGaps.map((g) => String(g).slice(0, 200)).slice(0, 8)
        : [],
      patternInsights: Array.isArray(competitorRaw.patternInsights)
        ? competitorRaw.patternInsights
            .slice(0, 8)
            .map((item) => {
              const p = (item && typeof item === "object" ? item : {}) as Record<
                string,
                unknown
              >;
              return {
                pattern: String(p.pattern ?? "").slice(0, 120),
                howToUse: String(p.howToUse ?? "").slice(0, 240),
              };
            })
            .filter((p) => p.pattern)
        : [],
      recommendedAngles: Array.isArray(competitorRaw.recommendedAngles)
        ? competitorRaw.recommendedAngles
            .slice(0, 12)
            .map((item) => {
              const a = (item && typeof item === "object" ? item : {}) as Record<
                string,
                unknown
              >;
              return {
                title: String(a.title ?? "").slice(0, 100),
                hook: String(a.hook ?? "").slice(0, 200),
                funnel: a.funnel ? String(a.funnel).slice(0, 40) : undefined,
                format: a.format ? String(a.format).slice(0, 40) : undefined,
                cta: a.cta ? String(a.cta).slice(0, 120) : undefined,
              };
            })
            .filter((a) => a.title || a.hook)
        : [],
    };
  }

  return {
    kind: CLIP_BLAST_PACK_KIND,
    version: 1,
    exportedAt:
      typeof o.exportedAt === "string"
        ? o.exportedAt
        : new Date().toISOString(),
    form: {
      businessName: String(formRaw.businessName ?? "").trim() || undefined,
      niche: String(formRaw.niche ?? "").trim() || undefined,
      audience: String(formRaw.audience ?? "").trim() || undefined,
      contentGoal: String(formRaw.contentGoal ?? "").trim() || undefined,
      offer: String(formRaw.offer ?? "").trim() || undefined,
      brandVoice: String(formRaw.brandVoice ?? "").trim() || undefined,
    },
    posts,
    strategy: {
      summary: String(strategyRaw.summary ?? "").trim().slice(0, 1500) || undefined,
      positioning:
        String(strategyRaw.positioning ?? "").trim().slice(0, 800) || undefined,
      starterHooks: Array.isArray(strategyRaw.starterHooks)
        ? strategyRaw.starterHooks
            .map((h) => String(h).trim().slice(0, 160))
            .filter(Boolean)
            .slice(0, 16)
        : [],
    },
    competitor,
    clipCount: clampClipCount(
      o.clipCount,
      Math.min(CLIP_GEN_BATCH_MAX, Math.max(6, posts.length)),
    ),
  };
}

/** Try parse from object or JSON string (paste). */
export function tryParseClipBlastPack(raw: unknown): ClipBlastPack | null {
  if (typeof raw === "string") {
    const text = raw.trim();
    if (!text.startsWith("{") || !text.includes(CLIP_BLAST_PACK_KIND)) {
      return null;
    }
    try {
      return parseClipBlastPack(JSON.parse(text));
    } catch {
      return null;
    }
  }
  return parseClipBlastPack(raw);
}

export function blastPackToClipGenImport(
  pack: ClipBlastPack,
): ClipGenImportPayload {
  const goal =
    pack.form.contentGoal?.trim() ||
    (pack.form.businessName && pack.form.niche
      ? `Grow ${pack.form.businessName} with short-form clips in ${pack.form.niche}`
      : "Convert attention into trust and next steps");

  const strategyBits = [
    pack.strategy.summary ? `Strategy: ${pack.strategy.summary}` : "",
    pack.strategy.positioning
      ? `Positioning: ${pack.strategy.positioning}`
      : "",
    pack.competitor?.summary
      ? `Competitor brief: ${pack.competitor.summary}`
      : "",
    pack.competitor?.marketGaps?.length
      ? `Market gaps:\n${pack.competitor.marketGaps.map((g) => `- ${g}`).join("\n")}`
      : "",
    pack.strategy.starterHooks?.length
      ? `Starter hooks:\n${pack.strategy.starterHooks.map((h) => `- ${h}`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    goal,
    contentGoal: pack.form.contentGoal,
    niche: pack.form.niche,
    audience: pack.form.audience,
    businessName: pack.form.businessName,
    posts: pack.posts.map((p) => ({
      title: p.title,
      hook: p.hook,
      body: p.body,
      coverText: p.coverText,
      platform: p.platform,
      surface: p.surface,
      cta: p.cta,
    })),
    sourceText: [
      formatViralPostsForClipGen(pack.posts, CLIP_GEN_BATCH_MAX),
      strategyBits,
    ]
      .filter(Boolean)
      .join("\n\n---\n\n"),
    clipCount: pack.clipCount,
    fromBlastPack: true,
  };
}

export function downloadClipBlastPack(pack: ClipBlastPack) {
  const slug = slugify(pack.form.businessName || pack.form.niche || "blast");
  const blob = new Blob([JSON.stringify(pack, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `end-blast-pack-${slug}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
