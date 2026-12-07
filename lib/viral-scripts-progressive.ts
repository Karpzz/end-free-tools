import type {
  ContentPlannerSlot,
  PlatformPost,
  StrategyFact,
  ViralScriptsInput,
  ViralScriptsResult,
  VideoMenuItem,
} from "@/lib/viral-scripts";
import { stripEmDashesDeep } from "@/lib/viral-scripts";

export const VIRAL_SCRIPTS_PROGRESS_KEY = "end.viral-scripts.progressive";

export type StrategyChapterId =
  | "start"
  | "audience"
  | "style"
  | "menu"
  | "hooks"
  | "scripts"
  | "planner"
  | "funnel"
  | "production"
  | "30day";

export type ChapterStatus = "pending" | "generating" | "ready" | "error";

/** Locked brief every chapter must obey - keeps voice/CTA/platforms consistent. */
export type StrategySpine = {
  summary: string;
  positioning: string;
  voice: string;
  audienceSummary: string;
  offerCta: string;
  contentPillars: { name: string; purpose: string; topics: string[] }[];
  platformRules: string;
  styleRules: string[];
  mustNotDo: string[];
  evidenceDigest: string;
  seedDigest: string;
};

export type ViralScriptsProgressivePayload = {
  form: ViralScriptsInput;
  spine: StrategySpine;
  result: ViralScriptsResult;
  chapters: Record<StrategyChapterId, ChapterStatus>;
  evidencePrompt: string;
  errors?: Partial<Record<StrategyChapterId, string>>;
  createdAt: number;
};

export const CHAPTER_ORDER: StrategyChapterId[] = [
  "start",
  "audience",
  "style",
  "menu",
  "hooks",
  "scripts",
  "planner",
  "funnel",
  "production",
  "30day",
];

/** Parallel waves - later waves get earlier chapter outputs for consistency. */
export const CHAPTER_WAVES: StrategyChapterId[][] = [
  ["start", "audience", "style"],
  ["menu", "hooks"],
  ["scripts"],
  ["planner"],
  ["funnel", "production", "30day"],
];

export function emptyChapters(
  status: ChapterStatus = "pending",
): Record<StrategyChapterId, ChapterStatus> {
  return {
    start: status,
    audience: status,
    style: status,
    menu: status,
    hooks: status,
    scripts: status,
    planner: status,
    funnel: status,
    production: status,
    "30day": status,
  };
}

export function resultFromSpine(spine: StrategySpine): ViralScriptsResult {
  return stripEmDashesDeep({
    summary: spine.summary,
    positioning: spine.positioning,
    startingPoint: {
      intro: "",
      facts: [] as StrategyFact[],
      voice: spine.voice,
      oneLiner: [spine.positioning],
    },
    audience: {
      intro: spine.audienceSummary,
      segments: [],
      discipline: "",
    },
    stylePlaybook: {
      intro: "",
      references: [],
      synthesized: spine.styleRules,
    },
    videoMenu: [],
    contentPlanner: [],
    funnel: { intro: "", layers: [] },
    starterHooks: [],
    production: {
      rules: [],
      repurposing: "",
      metrics: [],
      guardrails: spine.mustNotDo,
    },
    platformPosts: [],
    thirtyDayStarter: [],
    nextActions: [],
    contentPillars: spine.contentPillars,
  });
}

export function mergeChapterIntoResult(
  result: ViralScriptsResult,
  chapter: StrategyChapterId,
  data: unknown,
): ViralScriptsResult {
  const d = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const next = { ...result };

  if (chapter === "start") {
    const facts = Array.isArray(d.facts) ? (d.facts as StrategyFact[]) : [];
    next.startingPoint = {
      intro: String(d.intro ?? result.startingPoint.intro),
      facts: facts.filter((f) => f && typeof f === "object"),
      voice: String(d.voice ?? result.startingPoint.voice),
      oneLiner: Array.isArray(d.oneLiner)
        ? (d.oneLiner as string[]).filter((x) => typeof x === "string")
        : result.startingPoint.oneLiner,
    };
  } else if (chapter === "audience") {
    next.audience = {
      intro: String(d.intro ?? result.audience.intro),
      segments: Array.isArray(d.segments)
        ? (d.segments as ViralScriptsResult["audience"]["segments"])
        : result.audience.segments,
      discipline: String(d.discipline ?? result.audience.discipline),
    };
  } else if (chapter === "style") {
    next.stylePlaybook = {
      intro: String(d.intro ?? result.stylePlaybook.intro),
      references: Array.isArray(d.references)
        ? (d.references as ViralScriptsResult["stylePlaybook"]["references"])
        : result.stylePlaybook.references,
      synthesized: Array.isArray(d.synthesized)
        ? (d.synthesized as string[])
        : result.stylePlaybook.synthesized,
    };
  } else if (chapter === "menu") {
    next.videoMenu = Array.isArray(d.videoMenu)
      ? (d.videoMenu as VideoMenuItem[])
      : Array.isArray(d.items)
        ? (d.items as VideoMenuItem[])
        : result.videoMenu;
  } else if (chapter === "hooks") {
    next.starterHooks = Array.isArray(d.starterHooks)
      ? (d.starterHooks as string[])
      : Array.isArray(d.hooks)
        ? (d.hooks as string[])
        : result.starterHooks;
  } else if (chapter === "scripts") {
    next.platformPosts = Array.isArray(d.platformPosts)
      ? (d.platformPosts as PlatformPost[])
      : Array.isArray(d.posts)
        ? (d.posts as PlatformPost[])
        : result.platformPosts;
  } else if (chapter === "planner") {
    next.contentPlanner = Array.isArray(d.contentPlanner)
      ? (d.contentPlanner as ContentPlannerSlot[])
      : Array.isArray(d.slots)
        ? (d.slots as ContentPlannerSlot[])
        : result.contentPlanner;
  } else if (chapter === "funnel") {
    next.funnel = {
      intro: String(d.intro ?? result.funnel.intro),
      layers: Array.isArray(d.layers)
        ? (d.layers as ViralScriptsResult["funnel"]["layers"])
        : result.funnel.layers,
    };
  } else if (chapter === "production") {
    next.production = {
      rules: Array.isArray(d.rules)
        ? (d.rules as string[])
        : result.production.rules,
      repurposing: String(d.repurposing ?? result.production.repurposing),
      metrics: Array.isArray(d.metrics)
        ? (d.metrics as ViralScriptsResult["production"]["metrics"])
        : result.production.metrics,
      guardrails: Array.isArray(d.guardrails)
        ? (d.guardrails as string[])
        : result.production.guardrails,
    };
    if (Array.isArray(d.nextActions)) {
      next.nextActions = d.nextActions as string[];
    }
  } else if (chapter === "30day") {
    next.thirtyDayStarter = Array.isArray(d.thirtyDayStarter)
      ? (d.thirtyDayStarter as ViralScriptsResult["thirtyDayStarter"])
      : Array.isArray(d.weeks)
        ? (d.weeks as ViralScriptsResult["thirtyDayStarter"])
        : result.thirtyDayStarter;
  }

  return stripEmDashesDeep(next);
}

export function isStrategySpine(x: unknown): x is StrategySpine {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.summary === "string" &&
    typeof o.positioning === "string" &&
    typeof o.voice === "string" &&
    o.summary.trim().length > 0 &&
    o.positioning.trim().length > 0
  );
}

export function saveProgressivePayload(payload: ViralScriptsProgressivePayload) {
  try {
    sessionStorage.setItem(VIRAL_SCRIPTS_PROGRESS_KEY, JSON.stringify(payload));
    sessionStorage.setItem(
      "end.viral-scripts.result",
      JSON.stringify({ form: payload.form, result: payload.result }),
    );
  } catch {
    /* ignore quota */
  }
}

export function loadProgressivePayload(): ViralScriptsProgressivePayload | null {
  try {
    const raw = sessionStorage.getItem(VIRAL_SCRIPTS_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ViralScriptsProgressivePayload;
    if (!parsed?.form || !parsed?.spine || !parsed?.result || !parsed?.chapters) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
