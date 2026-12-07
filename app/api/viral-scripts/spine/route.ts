import { NextResponse } from "next/server";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import { MRILIQUID_POSITION } from "@/lib/mrilliquid-strategy";
import { buildPublicEvidencePrompt } from "@/lib/public-content";
import {
  briefBlock,
  SPINE_SCHEMA,
} from "@/lib/viral-scripts-chapters";
import {
  emptyChapters,
  isStrategySpine,
  resultFromSpine,
  type StrategySpine,
  type ViralScriptsProgressivePayload,
} from "@/lib/viral-scripts-progressive";
import {
  isViralScriptsInput,
  toInstagramProfileUrl,
} from "@/lib/viral-scripts";

export const maxDuration = 120;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isViralScriptsInput(body)) {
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

  try {
    const form = body;
    const instagramUrl = toInstagramProfileUrl(form.instagram);
    const { promptBlock: publicEvidence, snapshots } =
      await buildPublicEvidencePrompt({
        website: form.website,
        telegram: form.telegramCta,
        youtube: form.youtube,
        socialLinks: instagramUrl ? { instagram: instagramUrl } : undefined,
        extraText: [
          form.offer,
          form.seedAngles,
          form.telegramCta,
          form.instagram,
          form.researchBrief,
        ]
          .filter(Boolean)
          .join("\n"),
      });

    const skillMarkdown = loadSkillMarkdown("end-viral-script-ideation");
    const playbook = form.useOperatorPlaybook !== false;

    const spineRaw = await claudeJsonCompletion<StrategySpine>({
      skillMarkdown,
      systemExtra: [
        "You are END Software's content strategy director.",
        "Build a LOCKED STRATEGY SPINE the rest of the pack will obey.",
        "Be specific to this creator. Prefer public evidence over invention.",
        "Platforms must stay Instagram + TikTok + YouTube as first-class.",
        "Never use em dashes or en dashes.",
        "Return only JSON matching the spine schema.",
      ].join(" "),
      userPrompt: [
        briefBlock(form),
        form.instagram?.trim()
          ? `Instagram: ${form.instagram.trim()}`
          : null,
        form.youtube?.trim() ? `YouTube: ${form.youtube.trim()}` : null,
        form.website?.trim() ? `Website: ${form.website.trim()}` : null,
        form.seedAngles?.trim()
          ? `Seed angles:\n${form.seedAngles.trim()}`
          : null,
        form.researchBrief?.trim()
          ? `Research brief (compress into seedDigest):\n${form.researchBrief.trim().slice(0, 12000)}`
          : null,
        publicEvidence ? `\nPublic evidence:\n${publicEvidence}` : null,
        playbook ? `\nOperator position:\n${MRILIQUID_POSITION}` : null,
        "",
        "Create the spine JSON with:",
        "- summary: 4-6 sentence strategy case",
        "- positioning: one line",
        "- voice: paragraph for on-camera tone",
        "- audienceSummary: who they speak to",
        "- offerCta: single primary CTA / funnel destination",
        "- contentPillars: 3-5 pillars with purpose + topics",
        "- platformRules: hard rule that every week mixes Instagram, TikTok, YouTube surfaces",
        "- styleRules: 3-5 bullets",
        "- mustNotDo: 2-4 guardrails",
        "- evidenceDigest: short digest of fetched public content (or 'thin evidence')",
        "- seedDigest: short digest of research / seed angles (or empty string)",
      ]
        .filter(Boolean)
        .join("\n"),
      schema: SPINE_SCHEMA as unknown as Record<string, unknown>,
      maxTokens: 4096,
    });

    if (!isStrategySpine(spineRaw)) {
      return NextResponse.json(
        { error: "Spine response was incomplete. Try again." },
        { status: 502 },
      );
    }

    const spine: StrategySpine = {
      summary: spineRaw.summary,
      positioning: spineRaw.positioning,
      voice: spineRaw.voice || "",
      audienceSummary: spineRaw.audienceSummary || form.audience || "",
      offerCta:
        spineRaw.offerCta || form.telegramCta || form.offer || "Follow for more",
      contentPillars: Array.isArray(spineRaw.contentPillars)
        ? spineRaw.contentPillars
        : [],
      platformRules:
        spineRaw.platformRules ||
        "Mix Instagram, TikTok, and YouTube every week. Never Instagram-only.",
      styleRules: Array.isArray(spineRaw.styleRules) ? spineRaw.styleRules : [],
      mustNotDo: Array.isArray(spineRaw.mustNotDo) ? spineRaw.mustNotDo : [],
      evidenceDigest: spineRaw.evidenceDigest || "",
      seedDigest: spineRaw.seedDigest || "",
    };

    const payload: ViralScriptsProgressivePayload = {
      form,
      spine,
      result: resultFromSpine(spine),
      chapters: emptyChapters("pending"),
      evidencePrompt: publicEvidence || "",
      createdAt: Date.now(),
    };

    return NextResponse.json({
      payload,
      meta: {
        publicSources: snapshots.map((s) => ({
          label: s.label,
          url: s.url,
          kind: s.kind,
          ok: s.ok,
          title: s.title ?? null,
          error: s.error ?? null,
        })),
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Spine generation failed.";
    console.error("[viral-scripts/spine]", e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
