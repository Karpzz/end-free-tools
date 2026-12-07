import { NextResponse } from "next/server";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  loadSkillMarkdown,
} from "@/lib/claude";
import {
  chapterSystemExtra,
  chapterUserPrompt,
} from "@/lib/viral-scripts-chapters";
import {
  CHAPTER_ORDER,
  isStrategySpine,
  mergeChapterIntoResult,
  type StrategyChapterId,
} from "@/lib/viral-scripts-progressive";
import {
  isViralScriptsInput,
  normalizeViralScriptsResult,
  type ViralScriptsResult,
} from "@/lib/viral-scripts";

export const maxDuration = 120;

function isChapterId(x: unknown): x is StrategyChapterId {
  return typeof x === "string" && (CHAPTER_ORDER as string[]).includes(x);
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const o = body as {
    form?: unknown;
    spine?: unknown;
    chapter?: unknown;
    evidencePrompt?: unknown;
    prior?: unknown;
  };

  if (!isViralScriptsInput(o.form)) {
    return NextResponse.json({ error: "Invalid form." }, { status: 400 });
  }
  if (!isStrategySpine(o.spine)) {
    return NextResponse.json({ error: "Invalid spine." }, { status: 400 });
  }
  if (!isChapterId(o.chapter)) {
    return NextResponse.json({ error: "Invalid chapter." }, { status: 400 });
  }
  if (!getAnthropicApiKey()) {
    return NextResponse.json(
      { error: "Claude API key is not configured." },
      { status: 500 },
    );
  }

  const priorResult =
    normalizeViralScriptsResult(o.prior) ||
    ({
      summary: o.spine.summary,
      positioning: o.spine.positioning,
      startingPoint: {
        intro: "",
        facts: [],
        voice: o.spine.voice,
        oneLiner: [o.spine.positioning],
      },
      audience: { intro: "", segments: [], discipline: "" },
      stylePlaybook: { intro: "", references: [], synthesized: [] },
      videoMenu: [],
      contentPlanner: [],
      funnel: { intro: "", layers: [] },
      starterHooks: [],
      production: {
        rules: [],
        repurposing: "",
        metrics: [],
        guardrails: [],
      },
      platformPosts: [],
      thirtyDayStarter: [],
      nextActions: [],
    } satisfies ViralScriptsResult);

  try {
    const skillMarkdown = loadSkillMarkdown("end-viral-script-ideation");
    const chapter = o.chapter;
    const data = await claudeJsonCompletion<Record<string, unknown>>({
      skillMarkdown,
      systemExtra: chapterSystemExtra(),
      userPrompt: chapterUserPrompt({
        form: o.form,
        spine: o.spine,
        chapter,
        evidencePrompt:
          typeof o.evidencePrompt === "string" ? o.evidencePrompt : "",
        prior: {
          videoMenu: priorResult.videoMenu,
          platformPosts: priorResult.platformPosts,
          starterHooks: priorResult.starterHooks,
          startingPoint: priorResult.startingPoint,
        },
      }),
      skipSchema: true,
      maxTokens:
        chapter === "scripts" || chapter === "planner" ? 12000 : 6000,
    });

    const merged = mergeChapterIntoResult(priorResult, chapter, data);
    const normalized = normalizeViralScriptsResult(merged) || merged;

    return NextResponse.json({
      chapter,
      data,
      result: normalized,
    });
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Chapter generation failed.";
    console.error("[viral-scripts/chapter]", o.chapter, e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
