import { NextResponse } from "next/server";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  listNichePacks,
  loadNichePrefill,
  nichePackToPromptContext,
  resolveNicheSlug,
} from "@/lib/niche-research-context";
import {
  clampScriptCount,
  isNicheScriptsInput,
  nicheScriptsBriefReady,
  NICHE_SCRIPTS_SCHEMA,
  normalizeNicheScriptsResult,
  type NicheScriptsInput,
} from "@/lib/niche-scripts";
import { buildPublicEvidencePrompt } from "@/lib/public-content";

export const maxDuration = 120;

function briefBlock(input: NicheScriptsInput, scriptCount: number): string {
  return [
    `Business name: ${input.businessName.trim()}`,
    `Niche: ${input.niche.trim() || "(from pack)"}`,
    `Location / market: ${input.location.trim()}`,
    input.businessDescription?.trim()
      ? `Business description: ${input.businessDescription.trim()}`
      : null,
    input.audience?.trim() ? `Ideal customer: ${input.audience.trim()}` : null,
    input.customerProblem?.trim()
      ? `Customer problem: ${input.customerProblem.trim()}`
      : null,
    input.uniqueAdvantage?.trim()
      ? `Why choose them: ${input.uniqueAdvantage.trim()}`
      : null,
    input.services?.trim() ? `Services:\n${input.services.trim()}` : null,
    input.offer?.trim() ? `Offer / promo: ${input.offer.trim()}` : null,
    input.cta?.trim() ? `Preferred CTA: ${input.cta.trim()}` : null,
    input.contentGoal?.trim()
      ? `Content goal: ${input.contentGoal.trim()}`
      : null,
    input.brandVoice?.trim() ? `Brand voice: ${input.brandVoice.trim()}` : null,
    input.website?.trim() ? `Website: ${input.website.trim()}` : null,
    input.instagram?.trim() ? `Instagram: ${input.instagram.trim()}` : null,
    input.proofNotes?.trim()
      ? `Approved proof notes (only use these numbers/claims):\n${input.proofNotes.trim()}`
      : null,
    `Script count target: ${scriptCount}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!isNicheScriptsInput(body)) {
    return NextResponse.json(
      {
        error:
          "Business brief incomplete. Need niche, business name, and location at minimum.",
      },
      { status: 400 },
    );
  }

  const ready = nicheScriptsBriefReady(body);
  if (!ready.ok) {
    return NextResponse.json(
      {
        error: `Finish the business brief first. Missing: ${ready.missing.join(", ")}.`,
      },
      { status: 400 },
    );
  }

  if (!getAnthropicApiKey()) {
    return NextResponse.json(
      {
        error:
          "AI API key is not configured. Set ANTHROPIC_API_KEY or CLAUDEAPIKEY.",
      },
      { status: 500 },
    );
  }

  const input: NicheScriptsInput = {
    niche: body.niche.trim(),
    nicheSlug: body.nicheSlug?.trim() || undefined,
    businessName: body.businessName.trim(),
    location: body.location.trim(),
    businessDescription: body.businessDescription?.trim() || undefined,
    audience: body.audience?.trim() || undefined,
    customerProblem: body.customerProblem?.trim() || undefined,
    uniqueAdvantage: body.uniqueAdvantage?.trim() || undefined,
    services: body.services?.trim() || undefined,
    offer: body.offer?.trim() || undefined,
    cta: body.cta?.trim() || undefined,
    brandVoice: body.brandVoice?.trim() || undefined,
    contentGoal: body.contentGoal?.trim() || undefined,
    website: body.website?.trim() || undefined,
    instagram: body.instagram?.trim() || undefined,
    proofNotes: body.proofNotes?.trim() || undefined,
    scriptCount: clampScriptCount(body.scriptCount),
  };

  const scriptCount = clampScriptCount(input.scriptCount);
  const slug =
    resolveNicheSlug(input.nicheSlug, input.niche) ||
    listNichePacks()[0]?.slug ||
    null;

  if (!slug) {
    return NextResponse.json(
      { error: "No niche packs found on the server." },
      { status: 500 },
    );
  }

  const pack = loadNichePrefill(slug);
  const packs = listNichePacks();
  const label =
    packs.find((p) => p.slug === slug)?.label ||
    pack?.businessInfo?.industry ||
    slug;

  if (!pack) {
    return NextResponse.json(
      { error: `Niche pack "${slug}" could not be loaded.` },
      { status: 404 },
    );
  }

  try {
    const skillMarkdown = loadSkillMarkdown("end-niche-script-generator");
    const packContext = nichePackToPromptContext(slug, pack);
    const { promptBlock: publicEvidence } = await buildPublicEvidencePrompt({
      website: input.website,
      socialLinks: input.instagram
        ? { instagram: input.instagram }
        : undefined,
      extraText: [input.offer, input.proofNotes, input.businessDescription]
        .filter(Boolean)
        .join("\n"),
    });

    const raw = await claudeJsonCompletion<unknown>({
      skillMarkdown,
      systemExtra: [
        "You are END Software's niche script director.",
        "Prefer the operator's business brief over generic niche pack samples when they conflict.",
        "Use public evidence when present. Do not invent proof.",
        "Write filmable short-form scripts for Reels, TikTok, and Shorts.",
        "Never use em dashes or en dashes.",
        "Return only JSON matching the schema.",
      ].join(" "),
      userPrompt: [
        "OPERATOR BUSINESS BRIEF (primary source of truth):",
        briefBlock(input, scriptCount),
        "",
        "Matched niche pack context (defaults / industry patterns):",
        packContext,
        publicEvidence ? `\nPublic evidence:\n${publicEvidence}` : null,
        "",
        `Write about ${scriptCount} scripts plus a hook bank and next actions.`,
        `Set nicheSlug to "${slug}" and nicheLabel to "${label}".`,
        `Always use business name "${input.businessName}" on camera.`,
        `Market / location tone: ${input.location}.`,
        input.cta?.trim()
          ? `Default CTA language: ${input.cta.trim()}`
          : null,
      ]
        .filter(Boolean)
        .join("\n"),
      schema: NICHE_SCRIPTS_SCHEMA as unknown as Record<string, unknown>,
      maxTokens: 6144,
    });

    const result = normalizeNicheScriptsResult(raw, input, slug, label);
    if (!result.scripts.length) {
      return NextResponse.json(
        { error: "AI returned no usable scripts. Try again." },
        { status: 502 },
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("[niche-scripts]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Niche script generation failed.",
      },
      { status: 500 },
    );
  }
}
