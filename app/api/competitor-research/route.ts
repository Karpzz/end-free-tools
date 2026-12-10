import { NextResponse } from "next/server";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  enrichCompetitors,
  evidenceFromPublicSnapshots,
} from "@/lib/competitor-enrich";
import {
  CONTENT_GOAL_AI,
  isCompetitorResearchInput,
  POSTING_CAPACITY_AI,
  type CompetitorResearchResult,
} from "@/lib/competitor-research";
import { sseResponse } from "@/lib/generation-stream";
import {
  loadNichePrefill,
  nichePackToPromptContext,
  resolveNicheSlug,
} from "@/lib/niche-research-context";
import { buildPublicEvidencePrompt } from "@/lib/public-content";

export const maxDuration = 120;

const RESULT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "competitors",
    "marketGaps",
    "recommendedAngles",
    "contentPillars",
    "weeklyPlan",
    "patternInsights",
    "filmingNotes",
    "nextActions",
    "recommendedCadence",
    "cadenceRationale",
  ],
  properties: {
    summary: {
      type: "string",
      description:
        "Executive brief: 2 short paragraphs (blank line between). Diagnosis + what to do next. No AI filler.",
    },
    recommendedCadence: { type: "string" },
    cadenceRationale: { type: "string" },
    competitors: {
      type: "array",
      minItems: 10,
      maxItems: 10,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "website",
          "platformFocus",
          "contentAngles",
          "strengths",
          "weaknesses",
          "geoScope",
          "instagramHandle",
          "profileUrl",
          "imageUrl",
        ],
        properties: {
          name: { type: "string" },
          website: { type: ["string", "null"] },
          platformFocus: { type: "array", items: { type: "string" } },
          contentAngles: { type: "array", items: { type: "string" } },
          strengths: { type: "array", items: { type: "string" } },
          weaknesses: { type: "array", items: { type: "string" } },
          geoScope: {
            type: "string",
            enum: ["local", "national", "international"],
          },
          instagramHandle: {
            type: ["string", "null"],
            description: "Instagram username without @ when known",
          },
          profileUrl: {
            type: ["string", "null"],
            description: "Best public profile or site URL",
          },
          imageUrl: {
            type: ["string", "null"],
            description: "Always null - avatars are enriched server-side",
          },
        },
      },
    },
    marketGaps: {
      type: "array",
      minItems: 3,
      maxItems: 8,
      items: { type: "string" },
    },
    recommendedAngles: {
      type: "array",
      minItems: 5,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "hook", "why", "funnel", "format", "cta"],
        properties: {
          title: { type: "string" },
          hook: { type: "string" },
          why: { type: "string" },
          funnel: { type: "string", enum: ["top", "middle", "bottom"] },
          format: { type: "string" },
          cta: { type: "string" },
        },
      },
    },
    contentPillars: {
      type: "array",
      minItems: 3,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "purpose", "exampleTopics"],
        properties: {
          name: { type: "string" },
          purpose: { type: "string" },
          exampleTopics: {
            type: "array",
            minItems: 2,
            maxItems: 4,
            items: { type: "string" },
          },
        },
      },
    },
    weeklyPlan: {
      type: "array",
      minItems: 4,
      maxItems: 7,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["slot", "pillar", "format", "angleHint"],
        properties: {
          slot: { type: "string" },
          pillar: { type: "string" },
          format: { type: "string" },
          angleHint: { type: "string" },
        },
      },
    },
    patternInsights: {
      type: "array",
      minItems: 3,
      maxItems: 6,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["pattern", "evidence", "howToUse"],
        properties: {
          pattern: { type: "string" },
          evidence: { type: "string" },
          howToUse: { type: "string" },
        },
      },
    },
    filmingNotes: {
      type: "array",
      minItems: 3,
      maxItems: 6,
      items: { type: "string" },
    },
    nextActions: {
      type: "array",
      minItems: 3,
      maxItems: 6,
      items: { type: "string" },
    },
  },
} as const;

const STEP_COUNT = 5;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isCompetitorResearchInput(body)) {
    return NextResponse.json(
      {
        error:
          "businessName, niche, and location are required non-empty strings.",
      },
      { status: 400 },
    );
  }

  if (!getAnthropicApiKey()) {
    return NextResponse.json(
      {
        error:
          "Claude API key is not configured. Set ANTHROPIC_API_KEY or CLAUDEAPIKEY.",
      },
      { status: 500 },
    );
  }

  return sseResponse(async ({ progress, result, error }) => {
    try {
      progress({
        percent: 4,
        label: "Validating intake",
        stepIndex: 0,
        completedCount: 0,
      });

      const skillMarkdown = loadSkillMarkdown("end-competitor-research-analyst");
      const slug = resolveNicheSlug(body.nicheSlug, body.niche);
      const pack = slug ? loadNichePrefill(slug) : null;
      const nicheContext =
        slug && pack ? nichePackToPromptContext(slug, pack) : null;

      progress({
        percent: 10,
        label: nicheContext
          ? "Loaded niche pack"
          : "No niche pack match - using brief only",
        stepIndex: 0,
        completedCount: 1,
      });

      const known = body.knownCompetitors?.trim();
      const website = body.website?.trim();
      const platforms = body.platforms?.trim();

      const { promptBlock: publicEvidence, snapshots: publicSnapshots } =
        await buildPublicEvidencePrompt({
          website: body.website,
          socialLinks: body.socialLinks,
          extraText: body.knownCompetitors,
          onSource: async (done, total, snap) => {
            const pct = 12 + Math.round((done / Math.max(total, 1)) * 28);
            progress({
              percent: pct,
              label: snap.ok
                ? `Fetched ${snap.label} (${done}/${total})`
                : `Could not fetch ${snap.label} (${done}/${total})`,
              stepIndex: 1,
              completedCount: 1,
            });
          },
        });

      if (!publicSnapshots.length) {
        progress({
          percent: 40,
          label: "No public URLs to scrape - continuing with brief",
          stepIndex: 1,
          completedCount: 2,
        });
      } else {
        progress({
          percent: 42,
          label: `Public scan done (${publicSnapshots.filter((s) => s.ok).length}/${publicSnapshots.length} ok)`,
          stepIndex: 1,
          completedCount: 2,
        });
      }

      const userPrompt = [
        `Business: ${body.businessName.trim()}`,
        `Niche / industry: ${body.niche.trim()}`,
        `Market / location: ${body.location.trim()}`,
        website ? `Website: ${website}` : null,
        platforms ? `Priority platforms: ${platforms}` : null,
        known ? `Known competitors / accounts: ${known}` : null,
        body.primaryOffer?.trim()
          ? `Primary offer / services: ${body.primaryOffer.trim()}`
          : null,
        body.idealCustomer?.trim()
          ? `Ideal customer: ${body.idealCustomer.trim()}`
          : null,
        body.customerProblem?.trim()
          ? `Customer problem: ${body.customerProblem.trim()}`
          : null,
        body.uniqueAdvantage?.trim()
          ? `Unique advantage: ${body.uniqueAdvantage.trim()}`
          : null,
        body.contentGoal?.trim() === CONTENT_GOAL_AI
          ? "Content goal: AI should pick the best primary goal for this niche and offer (leads, bookings, sales, authority, or recruiting) and reflect it in angles/CTAs."
          : body.contentGoal?.trim()
            ? `Content goal: ${body.contentGoal.trim()}`
            : null,
        body.postingCapacity?.trim() === POSTING_CAPACITY_AI
          ? "Posting capacity: AI should choose the optimal sustainable volume for this niche, platforms, goal, and likely production reality. Set recommendedCadence (e.g. \"5 short-form videos / week\") and cadenceRationale, then size weeklyPlan to match."
          : body.postingCapacity?.trim()
            ? `Posting capacity (fixed by user): ${body.postingCapacity.trim()}. Echo it in recommendedCadence, briefly justify fit in cadenceRationale, and size weeklyPlan to match.`
            : "Posting capacity not set - choose an optimal recommendedCadence and size weeklyPlan to match.",
        body.brandVoice?.trim()
          ? `Brand voice: ${body.brandVoice.trim()}`
          : null,
        (() => {
          const links = body.socialLinks;
          if (!links || typeof links !== "object") return null;
          const lines = (
            [
              ["Instagram", links.instagram],
              ["TikTok", links.tiktok],
              ["YouTube", links.youtube],
              ["X", links.x],
              ["LinkedIn", links.linkedin],
              ["Telegram", links.telegram],
            ] as const
          )
            .filter(
              ([, url]) => typeof url === "string" && url.trim().length > 0,
            )
            .map(([label, url]) => `${label}: ${String(url).trim()}`);
          return lines.length
            ? `Own social / page URLs:\n${lines.join("\n")}`
            : null;
        })(),
        nicheContext ? `\n--- Niche pack context ---\n${nicheContext}` : null,
        publicEvidence,
        "",
        "Produce a practical competitor research + content strategy brief for a content marketing operator.",
        "This must feel like an operating document they can print as a PDF and execute for 30 days.",
        publicEvidence
          ? "Public evidence was fetched for the URLs above. Mirror the creator's real voice, offer, and themes. Competitors may still use category priors when not linked - label those as category priors, not scraped pages."
          : "No public URLs were fetchable. Mark this as a prior-based brief (v0) and do not invent profile contents.",
        "Return exactly 10 competitors (no more, no fewer).",
        "Prefer real accounts from knownCompetitors / public evidence when present. Fill remaining slots with credible niche rivals for this location.",
        "Set instagramHandle to the real public Instagram username whenever you know or can confidently infer it (username only, no @). Prefer famous creators' actual handles (e.g. garyvee, not 'Gary Vaynerchuk'). If unknown, null.",
        "Set profileUrl to Instagram / site URL when known; otherwise null. Always set imageUrl to null (server fills avatars from the handle).",
        "Mix local and category/international rivals when useful; label geoScope accurately.",
        "Focus on short-form content: hooks, formats, pillars, weekly cadence, filming notes, and convert-ready CTAs.",
        "Do not invent fake URLs - use null for website when unknown.",
        "When own Instagram media + analysis is present, patternInsights and filmingNotes must reference real outperformers (best / weak / recent) by theme - do not invent view counts.",
        "Tailor everything to the intake above - no generic 'post consistently' advice.",
        (() => {
          const tg = body.socialLinks?.telegram?.trim();
          return tg
            ? `Primary owned channel is Telegram (${tg}). In patternInsights.howToUse, recommendedAngles hooks/CTAs, and filmingNotes: (1) make the hook the caption's first line, (2) title Shorts with that hook, (3) point every bio and caption CTA to Telegram - never to Instagram/TikTok/YouTube as the destination.`
            : "In patternInsights.howToUse: make the hook the caption's first line, and title Shorts with that hook. CTA to the operator's primary owned channel when known.";
        })(),
        "",
        "summary (executive brief) voice rules:",
        "- Write like a content director Slack note to the operator - blunt, specific, useful.",
        "- Exactly 2 short paragraphs separated by a blank line (\\n\\n).",
        "- Para 1: the diagnosis (what is winning in this niche / what this account is missing), naming real platforms, formats, or rivals when known.",
        "- Para 2: the move for the next 30 days (cadence, pillars, or gap to own) - one clear bet, not a laundry list.",
        "- Ban: 'In today's…', 'landscape', 'leverage', 'robust', 'comprehensive', 'delve', 'it's important to', 'plays a crucial role', 'unlock', 'elevate', 'empower', 'cutting-edge', restating the business name + niche as an intro, and any sentence that could fit any brand.",
        "- Prefer short sentences and concrete nouns over adjectives.",
      ]
        .filter(Boolean)
        .join("\n");

      progress({
        percent: 48,
        label: "Claude is writing the strategy (no sub-progress while waiting)",
        stepIndex: 2,
        completedCount: 2,
      });

      const research = await claudeJsonCompletion<CompetitorResearchResult>({
        skillMarkdown,
        systemExtra: [
          "You are END Software's competitor research and content strategy analyst.",
          "Be specific, commercial, and actionable for short-form content operators.",
          "The summary field is an executive brief: two short paragraphs, director voice, zero AI filler. Lead with diagnosis, then the 30-day move.",
          "Publish angles need filmable first-line hooks and clear CTAs.",
          "Weekly plan must match recommendedCadence. If the user fixed a capacity, honour it; if they asked AI to decide, pick a realistic optimal volume for the niche (not maximal hype).",
        ].join(" "),
        userPrompt,
        schema: RESULT_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 8192,
      });

      progress({
        percent: 90,
        label: "Enriching competitor photos",
        stepIndex: STEP_COUNT - 2,
        completedCount: STEP_COUNT - 2,
      });

      const competitors = await enrichCompetitors(research.competitors, {
        knownCompetitorsText: body.knownCompetitors,
      });
      const evidence = evidenceFromPublicSnapshots(publicSnapshots);
      const packaged: CompetitorResearchResult = {
        ...research,
        competitors,
      };

      progress({
        percent: 96,
        label: "Packaging report",
        stepIndex: STEP_COUNT - 1,
        completedCount: STEP_COUNT - 1,
      });

      progress({
        percent: 100,
        label: "Complete",
        stepIndex: STEP_COUNT - 1,
        completedCount: STEP_COUNT,
      });

      result({
        result: packaged,
        meta: {
          nicheSlug: slug,
          nichePackMatched: Boolean(nicheContext),
          evidence,
          publicSources: publicSnapshots.map((s) => ({
            label: s.label,
            url: s.url,
            kind: s.kind,
            ok: s.ok,
            title: s.title ?? null,
            error: s.error ?? null,
            mediaCount: s.mediaItems?.length ?? 0,
          })),
        },
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Research failed.";
      console.error("[competitor-research]", e);
      error(message);
    }
  });
}
