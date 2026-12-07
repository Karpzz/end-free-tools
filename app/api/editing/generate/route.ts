import { NextResponse } from "next/server";

import { generateEditingJobFromScript } from "@/lib/editing-generate";
import {
  isEditThemeId,
  isTtsVoiceId,
  MAX_SCRIPT_CHARS,
} from "@/lib/editing";
import { getOpenAiKey } from "@/lib/video-analyze";

export const maxDuration = 180;

/**
 * POST { script, voice?, theme?, businessName?, niche? }
 * → TTS + canvas MP4 job with Whisper word timings (same shape as /analyze).
 */
export async function POST(req: Request) {
  if (!getOpenAiKey()) {
    return NextResponse.json(
      { error: "Configure OPENAI_API_KEY for script-to-video voice + timings." },
      { status: 500 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const script = typeof body.script === "string" ? body.script.trim() : "";
  if (script.length < 12) {
    return NextResponse.json(
      { error: "Paste a short-form script (at least a couple of sentences)." },
      { status: 400 },
    );
  }
  if (script.length > MAX_SCRIPT_CHARS) {
    return NextResponse.json(
      { error: `Keep the script under ${MAX_SCRIPT_CHARS} characters.` },
      { status: 400 },
    );
  }

  const voice = isTtsVoiceId(body.voice) ? body.voice : "nova";
  const theme = isEditThemeId(body.theme) ? body.theme : undefined;
  const businessName =
    typeof body.businessName === "string" ? body.businessName.trim() : "";
  const niche = typeof body.niche === "string" ? body.niche.trim() : "";

  try {
    const analysis = await generateEditingJobFromScript({
      script,
      voice,
      theme,
      businessName,
      niche,
    });
    return NextResponse.json({ analysis });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Script video generation failed.";
    console.error("[editing/generate]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
