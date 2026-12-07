import { NextResponse } from "next/server";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import { sseResponse } from "@/lib/generation-stream";
import {
  formatCatalogForPrompt,
  MRILIQUID_POSITION,
  MRILIQUID_STARTER_HOOKS,
  MRILIQUID_WEEKLY_TEMPLATE,
} from "@/lib/mrilliquid-strategy";
import { buildPublicEvidencePrompt } from "@/lib/public-content";
import {
  isViralScriptsInput,
  normalizeViralScriptsResult,
  toInstagramProfileUrl,
  type ViralScriptsResult,
} from "@/lib/viral-scripts";

export const maxDuration = 120;

/**
 * Full strategy packs are too large for Anthropic json_schema grammars
 * ("compiled grammar is too large"). Shape is enforced in the prompt +
 * normalizeViralScriptsResult instead of structured outputs.
 */
const STEP_COUNT = 5;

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

  return sseResponse(async ({ progress, result, error }) => {
    try {
      progress({
        percent: 4,
        label: "Validating brief",
        stepIndex: 0,
        completedCount: 0,
      });

      const usePlaybook = body.useOperatorPlaybook !== false;
      const skillMarkdown = loadSkillMarkdown("end-viral-script-ideation");

      progress({
        percent: 10,
        label: "Loaded viral script skill + format catalog",
        stepIndex: 0,
        completedCount: 1,
      });

      const instagramUrl = toInstagramProfileUrl(body.instagram);

      const { promptBlock: publicEvidence, snapshots: publicSnapshots } =
        await buildPublicEvidencePrompt({
          website: body.website,
          telegram: body.telegramCta,
          youtube: body.youtube,
          socialLinks: instagramUrl
            ? { instagram: instagramUrl }
            : undefined,
          extraText: [
            body.offer,
            body.seedAngles,
            body.telegramCta,
            body.instagram,
          ]
            .filter(Boolean)
            .join("\n"),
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

      progress({
        percent: publicSnapshots.length ? 42 : 40,
        label: publicSnapshots.length
          ? `Public scan done (${publicSnapshots.filter((s) => s.ok).length}/${publicSnapshots.length} ok)`
          : "No public URLs to scrape  -  continuing with brief",
        stepIndex: 1,
        completedCount: 2,
      });

      const userPrompt = [
        `Business: ${body.businessName.trim()}`,
        `Niche: ${body.niche.trim()}`,
        `Location / market: ${body.location.trim()}`,
        body.audience?.trim() ? `Audience: ${body.audience.trim()}` : null,
        body.offer?.trim() ? `Offer / funnel: ${body.offer.trim()}` : null,
        body.brandVoice?.trim()
          ? `Brand voice: ${body.brandVoice.trim()}`
          : null,
        body.contentGoal?.trim()
          ? `Content goal: ${body.contentGoal.trim()}`
          : null,
        `Platforms: ${body.platforms?.trim() || "Instagram, TikTok, YouTube"} (must mix all listed; never Instagram-only)`,
        body.postingCapacity?.trim()
          ? `Posting capacity: ${body.postingCapacity.trim()}`
          : null,
        body.website?.trim() ? `Website: ${body.website.trim()}` : null,
        body.instagram?.trim()
          ? `Instagram: ${body.instagram.trim()}${instagramUrl ? ` (${instagramUrl})` : ""}`
          : null,
        body.youtube?.trim() ? `YouTube: ${body.youtube.trim()}` : null,
        body.telegramCta?.trim()
          ? `Primary community CTA: ${body.telegramCta.trim()}`
          : null,
        body.seedAngles?.trim()
          ? `Seed angles from competitor research:\n${body.seedAngles.trim()}`
          : null,
        body.researchBrief?.trim()
          ? `\n--- Attached competitor research brief ---\n${body.researchBrief.trim().slice(0, 20_000)}`
          : null,
        publicEvidence,
        "",
        usePlaybook
          ? [
              "Use the MR. Illiquid / operator playbook below as the structural brain.",
              "Adapt hooks and scripts to THIS business name and niche, but keep the format menu, cadence logic, funnel layers, and production rules.",
              body.researchBrief?.trim()
                ? "A competitor research brief is attached  -  treat it as primary evidence for gaps, patterns, hooks, and CTAs. Prefer its angles over generic playbook examples."
                : null,
              publicEvidence
                ? "When public evidence is present, override playbook persona details with THIS creator's real voice, offers, and themes."
                : null,
              "",
              `Position: ${MRILIQUID_POSITION.oneLiner}`,
              `Style: ${MRILIQUID_POSITION.style}`,
              `Rules:\n${MRILIQUID_POSITION.rules.map((r) => `- ${r}`).join("\n")}`,
              `Audience segments:\n${MRILIQUID_POSITION.audience
                .map(
                  (a) =>
                    `- ${a.segment}: wants ${a.want}; responds to ${a.respondTo}`,
                )
                .join("\n")}`,
              `Funnel:\n${MRILIQUID_POSITION.funnel
                .map((f) => `- ${f.layer}: ${f.role} → CTA ${f.cta}`)
                .join("\n")}`,
              "",
              "Format catalog:",
              formatCatalogForPrompt(),
              "",
              `Weekly template:\n${MRILIQUID_WEEKLY_TEMPLATE.map(
                (d) => `${d.day}: formats ${d.formats.join("+")} (${d.job})`,
              ).join("\n")}`,
              "",
              `Example hook patterns (adapt, do not copy blindly):\n${MRILIQUID_STARTER_HOOKS.map(
                (h) => `- ${h}`,
              ).join("\n")}`,
            ]
              .filter(Boolean)
              .join("\n")
          : "Generate a practical viral script + ideation pack for short-form content without the operator playbook.",
        "",
        "Output a full printable CONTENT STRATEGY (same spine as the MR. Illiquid strategy doc), adapted to THIS creator:",
        "- summary: 4-7 sentence case for the strategy",
        "- positioning: one-line brand position",
        "- startingPoint: facts table (what public record shows + what it means); voice = a 'His Voice, In His Own Words' paragraph quoting/paraphrasing their real public posts and tone; oneLiner bullets",
        "- audience: who follows them, segment table, message discipline note",
        "- stylePlaybook: 2-3 style references (borrow / do not borrow) + synthesized style bullets",
        "- videoMenu: 10-12 formats, part 1=reach/identity, part 2=proof, part 3=lifestyle/machine - use catalog ids when playbook is on",
        "- contentPlanner: 12-14 slots across Mon-Sun. MUST mix Instagram + TikTok + YouTube every week (not Instagram-only). Include Reel/Story/Feed, TikTok, Short, and at least one Long-form slot.",
        "- funnel: layers with role + CTA per layer (Instagram, TikTok, YouTube, Telegram/close as relevant)",
        "- starterHooks: 8-10 first-line hooks worth stealing",
        "- production: 3-5 rules, one short repurposing paragraph, 3-4 metrics, 2-3 guardrails",
        "- platformPosts: exactly 12 posts. HARD MIX: 5 Instagram (Reels + Stories + Feed), 4 TikTok, 3 YouTube (2 Shorts + 1 Long-form). platform MUST be exactly one of: Instagram, TikTok, YouTube, Telegram. surface MUST be one of: Reel, Story, Feed post, TikTok, Short, Long-form, Carousel.",
        "- each platformPost needs thumbnailBrief: 1 sentence for the visual setting (location, framing, wardrobe, lighting).",
        "- thirtyDayStarter: Week 1-4 ramp spanning IG + TikTok + YouTube",
        "- nextActions: 3-5 film-this-week actions across platforms",
        "KEEP JSON COMPACT: platformPosts.body = 2-4 short spoken lines max. filmingNotes one sentence. No trailing commas. Valid JSON only.",
        "coverText: 3-5 words max for thumbnail overlay.",
        "Never invent fake revenue numbers - use placeholders like [number] when proof is required.",
        "CRITICAL STYLE: Never use Unicode em dashes or en dashes. Use commas, periods, colons, or a regular ASCII hyphen (-) only.",
        publicEvidence
          ? "CTAs should match real destinations found in the fetched public content when available."
          : null,
      ]
        .filter(Boolean)
        .join("\n");

      progress({
        percent: 48,
        label: "Claude is writing the strategy (no sub-progress while waiting)",
        stepIndex: 2,
        completedCount: 2,
      });

      const packRaw = await claudeJsonCompletion<ViralScriptsResult>({
        skillMarkdown,
        systemExtra: [
          "You are END Software's content strategy director.",
          "You write full content strategies in the same chapter structure as the MR. Illiquid operator strategy: Starting Point, Audience, Style Playbook, Video Menu, Weekly Cadence / Planner, Funnel, Hooks, Production, plus platform-specific recommended posts.",
          "Always cover Instagram, TikTok, and YouTube as first-class platforms in planner and posts. Never collapse everything into one platform.",
          "Be direct, commercial, and specific. Prefer fetched public evidence over invented brand details.",
          "Never use em dashes or en dashes in any string. Use ASCII hyphen or rewrite the sentence.",
          "Respond with one JSON object only. Required top-level keys: summary, positioning, startingPoint, audience, stylePlaybook, videoMenu, contentPlanner, funnel, starterHooks, production, platformPosts, thirtyDayStarter, nextActions.",
        ].join(" "),
        userPrompt,
        skipSchema: true,
        maxTokens: 24000,
      });

      const pack = normalizeViralScriptsResult(packRaw);
      if (!pack) {
        throw new Error("Strategy response was incomplete. Try again.");
      }

      progress({
        percent: 94,
        label: "Packaging content strategy",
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
        result: pack,
        meta: {
          publicSources: publicSnapshots.map((s) => ({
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
      const message = e instanceof Error ? e.message : "Ideation failed.";
      console.error("[viral-scripts]", e);
      error(message);
    }
  });
}
