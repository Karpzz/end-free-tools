export const VIRAL_SCRIPTS_RESULT_KEY = "end.viral-scripts.result";

export type ViralScriptsInput = {
  businessName: string;
  niche: string;
  location: string;
  audience?: string;
  offer?: string;
  brandVoice?: string;
  contentGoal?: string;
  platforms?: string;
  postingCapacity?: string;
  /** When true, lean hard on Mr Illiquid operator playbook */
  useOperatorPlaybook?: boolean;
  /** Optional angles/gaps from competitor research to seed ideation */
  seedAngles?: string;
  /**
   * Full competitor research brief (from session import or dragged JSON/text).
   * Grounds hooks, pillars, and scripts in prior analysis.
   */
  researchBrief?: string;
  telegramCta?: string;
  /** Optional public URLs - server best-effort scrapes these for grounding */
  website?: string;
  youtube?: string;
  /** Instagram @handle or profile URL - scraped for reels/posts grounding */
  instagram?: string;
};

/** Normalize @handle or URL into a profile URL for public scraping. */
export function toInstagramProfileUrl(
  value?: string | null,
): string | null {
  if (!value?.trim()) return null;
  let raw = value.trim();
  if (/instagram\.com/i.test(raw)) {
    if (!/^https?:\/\//i.test(raw)) raw = `https://${raw.replace(/^\/\//, "")}`;
    try {
      return new URL(raw).toString();
    } catch {
      return null;
    }
  }
  const handle = raw.replace(/^@/, "").replace(/\/+$/, "").split(/[/?#]/)[0];
  if (!handle || !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
  return `https://www.instagram.com/${handle}/`;
}

export type FormatJob = "reach" | "trust" | "proof" | "desire";

export type StrategyFact = {
  fact: string;
  meaning: string;
};

export type AudienceSegment = {
  segment: string;
  want: string;
  respondTo: string;
};

export type StyleReference = {
  reference: string;
  borrow: string;
  doNotBorrow: string;
};

export type VideoMenuItem = {
  id: string;
  name: string;
  /** 1 = reach, 2 = proof, 3 = lifestyle/machine */
  part: 1 | 2 | 3;
  job: FormatJob | string;
  duration: string;
  cadence: string;
  description: string;
  hookPattern: string;
};

export type FunnelLayer = {
  layer: string;
  role: string;
  cta: string;
};

export type MetricRow = {
  metric: string;
  tellsYou: string;
  healthy: string;
};

export type ContentPlannerSlot = {
  day: string;
  platform: string;
  /** Reel | Story | Feed post | TikTok | Short | Long-form | Carousel */
  surface: string;
  formatName: string;
  job: string;
  hook: string;
  notes: string;
};

export type PlatformPost = {
  platform: string;
  /** Reel | Story | Feed post | TikTok | Short | Long-form | Carousel */
  surface: string;
  formatName: string;
  job: FormatJob | string;
  title: string;
  hook: string;
  body: string;
  cta: string;
  coverText: string;
  filmingNotes: string;
  /** Visual setting for AI thumbnail: location, camera, wardrobe, lighting */
  thumbnailBrief?: string;
};

export type WeekDayPlan = {
  day: string;
  formatName: string;
  job: string;
  hook: string;
  notes: string;
};

/** @deprecated Prefer PlatformPost - kept for older session payloads */
export type ScriptPiece = {
  formatId: string;
  formatName: string;
  job: FormatJob;
  platform: string;
  duration: string;
  hook: string;
  body: string;
  cta: string;
  filmingNotes: string;
  coverText: string;
};

export type ThirtyDayWeek = {
  week: string;
  title: string;
  body: string;
};

export type ViralScriptsResult = {
  summary: string;
  positioning: string;
  startingPoint: {
    intro: string;
    facts: StrategyFact[];
    voice: string;
    oneLiner: string[];
  };
  audience: {
    intro: string;
    segments: AudienceSegment[];
    discipline: string;
  };
  stylePlaybook: {
    intro: string;
    references: StyleReference[];
    synthesized: string[];
  };
  videoMenu: VideoMenuItem[];
  contentPlanner: ContentPlannerSlot[];
  funnel: {
    intro: string;
    layers: FunnelLayer[];
  };
  starterHooks: string[];
  production: {
    rules: string[];
    repurposing: string;
    metrics: MetricRow[];
    guardrails: string[];
  };
  platformPosts: PlatformPost[];
  thirtyDayStarter: ThirtyDayWeek[];
  nextActions: string[];
  /** Legacy fields - still accepted / filled by normalize */
  contentPillars?: { name: string; purpose: string; topics: string[] }[];
  scripts?: ScriptPiece[];
  weeklyPlan?: WeekDayPlan[];
  productionRules?: string[];
};

export type ViralScriptsPayload = {
  form: ViralScriptsInput;
  result: ViralScriptsResult;
};

export function isViralScriptsInput(x: unknown): x is ViralScriptsInput {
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

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string")
    : [];
}

/** Ban em/en dashes in model output. */
export function stripEmDashes(text: string): string {
  return text
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, "-")
    .replace(/\u2212/g, "-")
    .replace(/ {2,}/g, " ")
    .trim();
}

export function stripEmDashesDeep<T>(value: T): T {
  if (typeof value === "string") return stripEmDashes(value) as T;
  if (Array.isArray(value)) return value.map((v) => stripEmDashesDeep(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = stripEmDashesDeep(v);
    }
    return out as T;
  }
  return value;
}

function canonicalizePlatform(platform: string, surface: string): string {
  const surf = surface.toLowerCase();
  if (/tiktok/.test(surf) && !/instagram|youtube|reel|story/.test(surf)) {
    return "TikTok";
  }
  if (/long-?form|long form/.test(surf)) return "YouTube";
  if (/\bshorts?\b/.test(surf) && !/reel|instagram/.test(surf)) return "YouTube";
  if (/story|reel|feed|carousel/.test(surf)) return "Instagram";

  const first =
    platform
      .split(/[,/&+]|(?:\s+and\s+)|(?:\s+[·•|]\s+)/i)
      .map((s) => s.trim())
      .find(Boolean) || platform;
  const chunk = first.toLowerCase();
  if (/tiktok/.test(chunk)) return "TikTok";
  if (/youtube|yt\b/.test(chunk)) return "YouTube";
  if (/telegram|t\.me/.test(chunk)) return "Telegram";
  if (/linked\s?in/.test(chunk)) return "LinkedIn";
  if (/instagram|\big\b|reel/.test(chunk)) return "Instagram";

  const full = platform.toLowerCase();
  if (/instagram/.test(full)) return "Instagram";
  if (/tiktok/.test(full)) return "TikTok";
  if (/youtube/.test(full)) return "YouTube";
  if (/telegram/.test(full)) return "Telegram";
  return first.replace(/\s*\(.*\)\s*/g, "").trim() || "Instagram";
}

function canonicalizeSurface(surface: string, platform: string): string {
  const s = `${surface} ${platform}`.toLowerCase();
  if (/stor(y|ies)/.test(s)) return "Story";
  if (/carousel|feed post|quote|still/.test(s)) return "Feed post";
  if (/long-?form|long form/.test(s)) return "Long-form";
  if (/\bshorts?\b/.test(s)) return "Short";
  if (/tiktok/.test(s) && !/reel|instagram/.test(surface.toLowerCase())) {
    return "TikTok";
  }
  if (/reel/.test(s)) return "Reel";
  return surface.split(/[,/]/)[0]?.trim() || "Reel";
}

function inferPart(job: string, index: number): 1 | 2 | 3 {
  if (job === "proof") return 2;
  if (job === "desire") return 3;
  if (index >= 9) return 3;
  if (index >= 5) return 2;
  return 1;
}

function scriptsToPlatformPosts(scripts: ScriptPiece[]): PlatformPost[] {
  return scripts.map((s) => {
    const surface = canonicalizeSurface(
      /yt|youtube|long/i.test(s.platform + s.duration)
        ? /short/i.test(s.duration)
          ? "Short"
          : "Long-form"
        : /tiktok/i.test(s.platform)
          ? "TikTok"
          : /story/i.test(s.duration)
            ? "Story"
            : /carousel|still|quote/i.test(s.formatName)
              ? "Feed post"
              : "Reel",
      s.platform || "",
    );
    const platform = canonicalizePlatform(s.platform || "Instagram", surface);
    const filmingNotes = s.filmingNotes || "";
    const coverText = s.coverText || "";
    return {
      platform,
      surface,
      formatName: s.formatName,
      job: s.job,
      title: s.formatName,
      hook: s.hook,
      body: s.body,
      cta: s.cta,
      coverText,
      filmingNotes,
      thumbnailBrief: [
        filmingNotes.slice(0, 140),
        coverText ? `Cover text idea: ${coverText}` : "",
      ]
        .filter(Boolean)
        .join(". "),
    };
  });
}

function weeklyToPlanner(plan: WeekDayPlan[]): ContentPlannerSlot[] {
  return plan.map((d) => ({
    day: d.day,
    platform: "Instagram",
    surface: "Reel",
    formatName: d.formatName,
    job: d.job,
    hook: d.hook,
    notes: d.notes,
  }));
}

export function normalizeViralScriptsResult(
  raw: unknown,
): ViralScriptsResult | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;

  const summary = asString(o.summary);
  const positioning = asString(o.positioning);
  if (!summary || !positioning) return null;

  const legacyScripts = Array.isArray(o.scripts)
    ? (o.scripts as ScriptPiece[])
    : [];
  const legacyWeekly = Array.isArray(o.weeklyPlan)
    ? (o.weeklyPlan as WeekDayPlan[])
    : [];

  const platformPostsRaw = Array.isArray(o.platformPosts)
    ? (o.platformPosts as PlatformPost[])
    : [];
  const platformPosts =
    platformPostsRaw.length > 0
      ? platformPostsRaw.map((p) => {
          const surface = canonicalizeSurface(
            asString(p.surface, "Reel"),
            asString(p.platform, ""),
          );
          const platform = canonicalizePlatform(
            asString(p.platform, "Instagram"),
            surface,
          );
          return {
            platform,
            surface,
            formatName: asString(p.formatName, "Format"),
            job: asString(p.job, "reach"),
            title: asString(p.title, asString(p.formatName, "Post")),
            hook: asString(p.hook),
            body: asString(p.body),
            cta: asString(p.cta),
            coverText: asString(p.coverText),
            filmingNotes: asString(p.filmingNotes),
            thumbnailBrief: asString(
              (p as PlatformPost).thumbnailBrief,
              [
                asString(p.filmingNotes).slice(0, 120),
                asString(p.coverText)
                  ? `Cover text idea: ${asString(p.coverText)}`
                  : "",
              ]
                .filter(Boolean)
                .join(". "),
            ),
          };
        })
      : scriptsToPlatformPosts(legacyScripts);

  const contentPlannerRaw = Array.isArray(o.contentPlanner)
    ? (o.contentPlanner as ContentPlannerSlot[])
    : [];
  const contentPlanner =
    contentPlannerRaw.length > 0
      ? contentPlannerRaw.map((s) => {
          const surface = canonicalizeSurface(
            asString(s.surface, "Reel"),
            asString(s.platform, ""),
          );
          return {
            day: asString(s.day),
            platform: canonicalizePlatform(
              asString(s.platform, "Instagram"),
              surface,
            ),
            surface,
            formatName: asString(s.formatName),
            job: asString(s.job),
            hook: asString(s.hook),
            notes: asString(s.notes),
          };
        })
      : weeklyToPlanner(legacyWeekly);

  // Progressive packs may have spine-only data before chapters finish.
  // Still require summary + positioning (checked above).

  const startingRaw =
    o.startingPoint && typeof o.startingPoint === "object"
      ? (o.startingPoint as Record<string, unknown>)
      : null;
  const startingPoint = {
    intro: asString(startingRaw?.intro, summary),
    facts: Array.isArray(startingRaw?.facts)
      ? (startingRaw!.facts as StrategyFact[])
          .filter((f) => f && typeof f === "object")
          .map((f) => ({
            fact: asString(f.fact),
            meaning: asString(f.meaning),
          }))
          .filter((f) => f.fact)
      : [],
    voice: asString(startingRaw?.voice),
    oneLiner: asStringArray(startingRaw?.oneLiner).length
      ? asStringArray(startingRaw?.oneLiner)
      : [positioning],
  };

  const audienceRaw =
    o.audience && typeof o.audience === "object"
      ? (o.audience as Record<string, unknown>)
      : null;
  const audience = {
    intro: asString(audienceRaw?.intro),
    segments: Array.isArray(audienceRaw?.segments)
      ? (audienceRaw!.segments as AudienceSegment[])
          .filter((s) => s && typeof s === "object")
          .map((s) => ({
            segment: asString(s.segment),
            want: asString(s.want),
            respondTo: asString(s.respondTo),
          }))
          .filter((s) => s.segment)
      : [],
    discipline: asString(audienceRaw?.discipline),
  };

  const styleRaw =
    o.stylePlaybook && typeof o.stylePlaybook === "object"
      ? (o.stylePlaybook as Record<string, unknown>)
      : null;
  const stylePlaybook = {
    intro: asString(styleRaw?.intro),
    references: Array.isArray(styleRaw?.references)
      ? (styleRaw!.references as StyleReference[])
          .filter((r) => r && typeof r === "object")
          .map((r) => ({
            reference: asString(r.reference),
            borrow: asString(r.borrow),
            doNotBorrow: asString(r.doNotBorrow),
          }))
          .filter((r) => r.reference)
      : [],
    synthesized: asStringArray(styleRaw?.synthesized),
  };

  const videoMenu = Array.isArray(o.videoMenu)
    ? (o.videoMenu as VideoMenuItem[])
        .filter((v) => v && typeof v === "object")
        .map((v, i) => ({
          id: asString(v.id, String(i + 1).padStart(2, "0")),
          name: asString(v.name, "Format"),
          part: ([1, 2, 3].includes(Number(v.part))
            ? Number(v.part)
            : inferPart(asString(v.job), i)) as 1 | 2 | 3,
          job: asString(v.job, "reach"),
          duration: asString(v.duration),
          cadence: asString(v.cadence),
          description: asString(v.description),
          hookPattern: asString(v.hookPattern),
        }))
    : [];

  const funnelRaw =
    o.funnel && typeof o.funnel === "object"
      ? (o.funnel as Record<string, unknown>)
      : null;
  const funnel = {
    intro: asString(funnelRaw?.intro),
    layers: Array.isArray(funnelRaw?.layers)
      ? (funnelRaw!.layers as FunnelLayer[])
          .filter((l) => l && typeof l === "object")
          .map((l) => ({
            layer: asString(l.layer),
            role: asString(l.role),
            cta: asString(l.cta),
          }))
          .filter((l) => l.layer)
      : [],
  };

  const productionRaw =
    o.production && typeof o.production === "object"
      ? (o.production as Record<string, unknown>)
      : null;
  const productionRulesLegacy = asStringArray(o.productionRules);
  const production = {
    rules: asStringArray(productionRaw?.rules).length
      ? asStringArray(productionRaw?.rules)
      : productionRulesLegacy,
    repurposing: asString(productionRaw?.repurposing),
    metrics: Array.isArray(productionRaw?.metrics)
      ? (productionRaw!.metrics as MetricRow[])
          .filter((m) => m && typeof m === "object")
          .map((m) => ({
            metric: asString(m.metric),
            tellsYou: asString(m.tellsYou),
            healthy: asString(m.healthy),
          }))
          .filter((m) => m.metric)
      : [],
    guardrails: asStringArray(productionRaw?.guardrails),
  };

  const thirtyDayStarter = Array.isArray(o.thirtyDayStarter)
    ? (o.thirtyDayStarter as ThirtyDayWeek[])
        .filter((w) => w && typeof w === "object")
        .map((w) => ({
          week: asString(w.week),
          title: asString(w.title),
          body: asString(w.body),
        }))
        .filter((w) => w.week || w.title)
    : [];

  return stripEmDashesDeep({
    summary,
    positioning,
    startingPoint,
    audience,
    stylePlaybook,
    videoMenu,
    contentPlanner,
    funnel,
    starterHooks: asStringArray(o.starterHooks),
    production,
    platformPosts,
    thirtyDayStarter,
    nextActions: asStringArray(o.nextActions),
    contentPillars: Array.isArray(o.contentPillars)
      ? (o.contentPillars as ViralScriptsResult["contentPillars"])
      : [],
    scripts: legacyScripts,
    weeklyPlan: legacyWeekly,
    productionRules: productionRulesLegacy,
  });
}
