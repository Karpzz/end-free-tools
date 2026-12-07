import {
  formatCatalogForPrompt,
  MRILIQUID_POSITION,
  MRILIQUID_STARTER_HOOKS,
  MRILIQUID_WEEKLY_TEMPLATE,
} from "@/lib/mrilliquid-strategy";
import type { ViralScriptsInput, ViralScriptsResult } from "@/lib/viral-scripts";
import type {
  StrategyChapterId,
  StrategySpine,
} from "@/lib/viral-scripts-progressive";

export function briefBlock(form: ViralScriptsInput): string {
  return [
    `Business: ${form.businessName.trim()}`,
    `Niche: ${form.niche.trim()}`,
    `Location / market: ${form.location.trim()}`,
    form.audience?.trim() ? `Audience: ${form.audience.trim()}` : null,
    form.offer?.trim() ? `Offer / funnel: ${form.offer.trim()}` : null,
    form.brandVoice?.trim() ? `Brand voice: ${form.brandVoice.trim()}` : null,
    form.contentGoal?.trim() ? `Content goal: ${form.contentGoal.trim()}` : null,
    `Platforms: ${form.platforms?.trim() || "Instagram, TikTok, YouTube"}`,
    form.telegramCta?.trim()
      ? `Primary community CTA: ${form.telegramCta.trim()}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function spineContextBlock(spine: StrategySpine): string {
  return [
    "=== LOCKED STRATEGY SPINE (do not contradict) ===",
    `Positioning: ${spine.positioning}`,
    `Summary: ${spine.summary}`,
    `Voice: ${spine.voice}`,
    `Audience: ${spine.audienceSummary}`,
    `Offer / CTA: ${spine.offerCta}`,
    `Platform rules: ${spine.platformRules}`,
    spine.contentPillars?.length
      ? `Pillars:\n${spine.contentPillars
          .map(
            (p) =>
              `- ${p.name}: ${p.purpose} (${(p.topics || []).join(", ")})`,
          )
          .join("\n")}`
      : null,
    spine.styleRules?.length
      ? `Style rules:\n${spine.styleRules.map((r) => `- ${r}`).join("\n")}`
      : null,
    spine.mustNotDo?.length
      ? `Must not do:\n${spine.mustNotDo.map((r) => `- ${r}`).join("\n")}`
      : null,
    spine.evidenceDigest?.trim()
      ? `Evidence digest:\n${spine.evidenceDigest.trim()}`
      : null,
    spine.seedDigest?.trim()
      ? `Research / seed digest:\n${spine.seedDigest.trim()}`
      : null,
    "=== END SPINE ===",
  ]
    .filter(Boolean)
    .join("\n");
}

export function chapterSystemExtra(): string {
  return [
    "You are END Software's content strategy director.",
    "Obey the LOCKED STRATEGY SPINE exactly: same voice, CTA, positioning, platform mix, and offer.",
    "Do not invent a new brand position. Do not switch platforms. Do not go off-topic.",
    "Never use Unicode em dashes or en dashes. Use commas, periods, colons, or ASCII hyphen (-) only.",
    "Return ONLY valid JSON for this chapter. No markdown fences.",
  ].join(" ");
}

export function chapterUserPrompt(opts: {
  form: ViralScriptsInput;
  spine: StrategySpine;
  chapter: StrategyChapterId;
  evidencePrompt: string;
  prior: Pick<
    ViralScriptsResult,
    "videoMenu" | "platformPosts" | "starterHooks" | "startingPoint"
  >;
}): string {
  const { form, spine, chapter, evidencePrompt, prior } = opts;
  const playbook = form.useOperatorPlaybook !== false;
  const base = [
    briefBlock(form),
    "",
    spineContextBlock(spine),
    evidencePrompt ? `\nPublic evidence:\n${evidencePrompt}` : null,
    playbook
      ? [
          "",
          `Operator position:\n${MRILIQUID_POSITION}`,
          "",
          "Format catalog (use when relevant):",
          formatCatalogForPrompt(),
        ].join("\n")
      : null,
    "",
    "CRITICAL STYLE: No em dashes or en dashes. Compact valid JSON only.",
  ]
    .filter(Boolean)
    .join("\n");

  if (chapter === "start") {
    return `${base}

Write JSON for Starting Point only:
{
  "intro": "2-4 sentences",
  "facts": [{"fact":"...","meaning":"..."}] (3-5 rows from evidence / brief),
  "voice": "His Voice paragraph - paraphrase their real public tone",
  "oneLiner": ["...","..."] (2-3 bullets)
}
Stay locked to spine positioning and voice.`;
  }

  if (chapter === "audience") {
    return `${base}

Write JSON for Audience only:
{
  "intro": "...",
  "segments": [{"segment":"...","want":"...","respondTo":"..."}] (2-4),
  "discipline": "message discipline note"
}
Segments must match spine.audienceSummary.`;
  }

  if (chapter === "style") {
    return `${base}

Write JSON for Style Playbook only:
{
  "intro": "...",
  "references": [{"reference":"...","borrow":"...","doNotBorrow":"..."}] (2-3),
  "synthesized": ["..."] (3-5 bullets aligned to spine.styleRules)
}`;
  }

  if (chapter === "menu") {
    return `${base}

Write JSON for Video Menu only:
{
  "videoMenu": [{
    "id":"01","name":"...","part":1,"job":"reach|trust|proof|desire",
    "duration":"...","cadence":"...","description":"...","hookPattern":"..."
  }]
}
Return 10-12 formats. Part 1 reach/identity, part 2 proof, part 3 lifestyle/machine.
${playbook ? "Prefer catalog ids when they fit." : ""}`;
  }

  if (chapter === "hooks") {
    return `${base}

Write JSON for starter hooks only:
{ "starterHooks": ["hook1", "..."] }
Return 8-10 first-line hooks in spine voice. No em dashes.
${playbook ? `Example patterns to adapt (do not copy blindly):\n${MRILIQUID_STARTER_HOOKS.map((h) => `- ${h}`).join("\n")}` : ""}`;
  }

  if (chapter === "scripts") {
    const menuHint = prior.videoMenu?.length
      ? `Use these formats when relevant:\n${prior.videoMenu
          .slice(0, 12)
          .map((m) => `- ${m.id} ${m.name} (${m.job})`)
          .join("\n")}`
      : "";
    const hooksHint = prior.starterHooks?.length
      ? `Prefer rotating these hooks / close variants:\n${prior.starterHooks
          .slice(0, 10)
          .map((h) => `- ${h}`)
          .join("\n")}`
      : "";
    return `${base}

${menuHint}

${hooksHint}

Write JSON for recommended posts only:
{
  "platformPosts": [{
    "platform":"Instagram|TikTok|YouTube|Telegram",
    "surface":"Reel|Story|Feed post|TikTok|Short|Long-form|Carousel",
    "formatName":"...","job":"reach|trust|proof|desire","title":"...",
    "hook":"...","body":"2-4 short spoken lines","cta":"...",
    "coverText":"3-5 words","filmingNotes":"one sentence",
    "thumbnailBrief":"one sentence visual setting"
  }]
}
Exactly 12 posts. HARD MIX: 5 Instagram (Reel+Story+Feed), 4 TikTok, 3 YouTube (2 Shorts + 1 Long-form).
CTA must match spine.offerCta. Voice must match spine.voice.`;
  }

  if (chapter === "planner") {
    const postsHint = prior.platformPosts?.length
      ? `Reuse hooks/titles from these posts where possible:\n${prior.platformPosts
          .slice(0, 12)
          .map(
            (p) =>
              `- [${p.platform}/${p.surface}] ${p.title || p.formatName}: ${p.hook}`,
          )
          .join("\n")}`
      : "";
    return `${base}

${postsHint}

Weekly template hint:
${MRILIQUID_WEEKLY_TEMPLATE.map(
  (d) => `${d.day}: formats ${d.formats.join("+")} (${d.job})`,
).join("\n")}

Write JSON for planner only:
{
  "contentPlanner": [{
    "day":"Mon|Tue|...","platform":"Instagram|TikTok|YouTube",
    "surface":"Reel|Story|Feed post|TikTok|Short|Long-form|Carousel",
    "formatName":"...","job":"...","hook":"...","notes":"..."
  }]
}
12-14 slots. Mix Instagram + TikTok + YouTube every week. Align hooks with scripts above.`;
  }

  if (chapter === "funnel") {
    return `${base}

Write JSON for Funnel only:
{
  "intro":"...",
  "layers":[{"layer":"...","role":"...","cta":"..."}] (3-5)
}
CTAs must match spine.offerCta. Include IG / TikTok / YouTube roles.`;
  }

  if (chapter === "production") {
    return `${base}

Write JSON for Production + next actions:
{
  "rules":["..."] (3-5),
  "repurposing":"one short paragraph / chain",
  "metrics":[{"metric":"...","tellsYou":"...","healthy":"..."}] (3-4),
  "guardrails":["..."] (2-3, aligned to spine.mustNotDo),
  "nextActions":["..."] (3-5 film-this-week actions across platforms)
}`;
  }

  // 30day
  return `${base}

Write JSON for 30-day starter only:
{
  "thirtyDayStarter": [
    {"week":"Week 1","title":"...","body":"..."},
    {"week":"Week 2","title":"...","body":"..."},
    {"week":"Week 3","title":"...","body":"..."},
    {"week":"Week 4","title":"...","body":"..."}
  ]
}
Ramp across IG + TikTok + YouTube. Stay on spine.`;
}

export const SPINE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "positioning",
    "voice",
    "audienceSummary",
    "offerCta",
    "contentPillars",
    "platformRules",
    "styleRules",
    "mustNotDo",
    "evidenceDigest",
    "seedDigest",
  ],
  properties: {
    summary: { type: "string" },
    positioning: { type: "string" },
    voice: { type: "string" },
    audienceSummary: { type: "string" },
    offerCta: { type: "string" },
    contentPillars: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "purpose", "topics"],
        properties: {
          name: { type: "string" },
          purpose: { type: "string" },
          topics: { type: "array", items: { type: "string" } },
        },
      },
    },
    platformRules: { type: "string" },
    styleRules: { type: "array", items: { type: "string" } },
    mustNotDo: { type: "array", items: { type: "string" } },
    evidenceDigest: { type: "string" },
    seedDigest: { type: "string" },
  },
} as const;
