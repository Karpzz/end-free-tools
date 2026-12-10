import { NextResponse } from "next/server";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  isCompetitorResearchInput,
  type CompetitorResearchIntakeDraft,
} from "@/lib/competitor-research";
import { sseResponse } from "@/lib/generation-stream";
import {
  loadNichePrefill,
  nichePackToPromptContext,
  resolveNicheSlug,
} from "@/lib/niche-research-context";
import { buildPublicEvidencePrompt } from "@/lib/public-content";

export const maxDuration = 60;

const INTAKE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "primaryOffer",
    "idealCustomer",
    "customerProblem",
    "uniqueAdvantage",
    "contentGoal",
    "brandVoice",
  ],
  properties: {
    primaryOffer: { type: "string" },
    idealCustomer: { type: "string" },
    customerProblem: { type: "string" },
    uniqueAdvantage: { type: "string" },
    contentGoal: {
      type: "string",
      enum: ["leads", "bookings", "sales", "authority", "recruiting"],
    },
    brandVoice: { type: "string" },
  },
} as const;

const STEP_COUNT = 4;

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
          "businessName, niche, and location are required before AI can draft offer & audience.",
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
        percent: 6,
        label: "Reading your brief",
        stepIndex: 0,
        completedCount: 0,
      });

      const skillMarkdown = loadSkillMarkdown(
        "end-competitor-research-analyst",
      );
      const slug = resolveNicheSlug(body.nicheSlug, body.niche);
      const pack = slug ? loadNichePrefill(slug) : null;
      const nicheContext =
        slug && pack ? nichePackToPromptContext(slug, pack) : null;

      progress({
        percent: 18,
        label: nicheContext
          ? "Niche pack linked"
          : "No niche pack - using brief only",
        stepIndex: 0,
        completedCount: 1,
      });

      const links = body.socialLinks;
      const socialLines =
        links && typeof links === "object"
          ? (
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
              .map(([label, url]) => `${label}: ${String(url).trim()}`)
          : [];

      const { promptBlock: publicEvidence, snapshots } =
        await buildPublicEvidencePrompt({
          website: body.website,
          socialLinks: body.socialLinks,
          extraText: body.knownCompetitors,
          onSource: async (done, total, snap) => {
            const pct = 20 + Math.round((done / Math.max(total, 1)) * 35);
            progress({
              percent: pct,
              label: snap.ok
                ? `Fetched ${snap.label} (${done}/${total})`
                : `Skipped ${snap.label} (${done}/${total})`,
              stepIndex: 1,
              completedCount: 1,
            });
          },
        });

      progress({
        percent: 58,
        label: snapshots.length
          ? `Public scan done (${snapshots.filter((s) => s.ok).length}/${snapshots.length} ok)`
          : "No public URLs - drafting from brief",
        stepIndex: 1,
        completedCount: 2,
      });

      const userPrompt = [
        `Business: ${body.businessName.trim()}`,
        `Niche / industry: ${body.niche.trim()}`,
        `Market / location: ${body.location.trim()}`,
        body.website?.trim() ? `Website: ${body.website.trim()}` : null,
        body.platforms?.trim()
          ? `Priority platforms: ${body.platforms.trim()}`
          : null,
        body.postingCapacity?.trim()
          ? `Posting capacity preference: ${body.postingCapacity.trim()}`
          : null,
        body.knownCompetitors?.trim()
          ? `Known competitors: ${body.knownCompetitors.trim()}`
          : null,
        socialLines.length
          ? `Own social / page URLs:\n${socialLines.join("\n")}`
          : null,
        nicheContext ? `\n--- Niche pack context ---\n${nicheContext}` : null,
        publicEvidence,
        "",
        "Draft offer & audience intake fields for a content strategy tool.",
        "Be specific to this business and market - not generic agency filler.",
        "Write like a sharp operator brief - short, concrete, no AI filler words.",
        publicEvidence
          ? "Prefer facts, voice, and offers visible in the fetched public content. Do not contradict clear on-page claims."
          : "No public pages were fetched - infer carefully from niche + location without inventing fake credentials.",
        "primaryOffer: what they sell / book (1–3 sentences).",
        "idealCustomer: who buys and their situation.",
        "customerProblem: the pain that drives scroll / DM / booking.",
        "uniqueAdvantage: plausible differentiator for this niche + location.",
        "contentGoal: best primary goal for short-form content in this niche.",
        "brandVoice: 3–8 words describing how they should sound on camera.",
        "If a niche pack is provided, align with it but prefer the user's real business name and location.",
      ]
        .filter(Boolean)
        .join("\n");

      progress({
        percent: 62,
        label: "Claude is drafting offer & audience",
        stepIndex: 2,
        completedCount: 2,
      });

      const draft = await claudeJsonCompletion<CompetitorResearchIntakeDraft>({
        skillMarkdown,
        systemExtra:
          "You draft concise onboarding fields for END Software's competitor research tool. Follow the skill. Be specific, not generic. No AI filler.",
        userPrompt,
        schema: INTAKE_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 2048,
      });

      progress({
        percent: 92,
        label: "Packaging draft fields",
        stepIndex: STEP_COUNT - 1,
        completedCount: STEP_COUNT - 1,
      });

      progress({
        percent: 100,
        label: "Draft ready",
        stepIndex: STEP_COUNT - 1,
        completedCount: STEP_COUNT,
      });

      result({
        result: draft,
        meta: { nicheSlug: slug, nichePackMatched: Boolean(nicheContext) },
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Intake draft failed.";
      console.error("[competitor-research/intake]", e);
      error(message);
    }
  });
}
