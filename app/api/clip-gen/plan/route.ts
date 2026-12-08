import { NextResponse } from "next/server";

import {
  clampClipCount,
  clampClipDuration,
  isClipGenStyleId,
  type ClipGenStyleId,
} from "@/lib/clip-gen-shared";
import {
  planClipGenQueue,
  type ClipGenPlanRequest,
} from "@/lib/clip-gen-planner";
import { getAnthropicApiKey } from "@/lib/claude";

export const maxDuration = 300;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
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

  const o = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const goal = String(o.goal ?? "").trim();
  if (!goal) {
    return NextResponse.json({ error: "Goal is required." }, { status: 400 });
  }

  const posts = Array.isArray(o.posts)
    ? (o.posts as ClipGenPlanRequest["posts"])
    : undefined;
  const sourceText = String(o.sourceText ?? "").trim();
  if (!sourceText && !(posts && posts.length)) {
    return NextResponse.json(
      { error: "Add source scripts, posts, or paste JSON." },
      { status: 400 },
    );
  }

  const styleRaw = String(o.style ?? "");
  const style: ClipGenStyleId | undefined = isClipGenStyleId(styleRaw)
    ? styleRaw
    : undefined;

  try {
    const plan = await planClipGenQueue({
      goal,
      clipCount: clampClipCount(o.clipCount, 8),
      niche: String(o.niche ?? "").trim() || undefined,
      audience: String(o.audience ?? "").trim() || undefined,
      businessName: String(o.businessName ?? "").trim() || undefined,
      sourceText: sourceText || undefined,
      posts,
      defaultDurationSec: clampClipDuration(o.defaultDurationSec, 12),
      style,
    });
    return NextResponse.json({ plan });
  } catch (e) {
    console.error("[clip-gen/plan]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Plan failed." },
      { status: 502 },
    );
  }
}
