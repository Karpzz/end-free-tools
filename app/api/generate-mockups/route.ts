import OpenAI from "openai";
import { NextResponse } from "next/server";

import type { BriefFormState } from "@/lib/brief-types";
import { HERO_STYLE_VARIANTS } from "@/lib/mockup-hero-variants";
import {
  buildHeroVariantPrompt,
  buildSectionMockupPrompt,
} from "@/lib/mockup-prompt";
import { getSectionScenesForBrief } from "@/lib/mockup-section-scenes";

export const maxDuration = 300;

function isBriefPayload(x: unknown): x is BriefFormState {
  return (
    typeof x === "object" &&
    x !== null &&
    "initialIdea" in x &&
    typeof (x as BriefFormState).initialIdea === "string" &&
    Array.isArray((x as BriefFormState).services)
  );
}

async function generateOneImage(
  prompt: string,
  layout: "landscape" | "portrait",
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }

  const model =
    process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-1";
  const openai = new OpenAI({ apiKey });
  const isGptImage = model.startsWith("gpt-image");

  const size = isGptImage
    ? layout === "portrait"
      ? "1024x1536"
      : "1536x1024"
    : layout === "portrait"
      ? "1024x1792"
      : "1792x1024";

  const res = await openai.images.generate({
    model,
    prompt,
    n: 1,
    size,
    quality: isGptImage ? "medium" : "hd",
    ...(isGptImage
      ? { output_format: "png" as const }
      : { response_format: "url" as const }),
  });

  const img = res.data?.[0];
  if (!img) throw new Error("EMPTY_IMAGE_RESPONSE");
  if (img.b64_json) {
    return `data:image/png;base64,${img.b64_json}`;
  }
  if (img.url) return img.url;
  throw new Error("NO_IMAGE_URL_OR_B64");
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const brief = (body as { brief?: unknown }).brief;
  if (!isBriefPayload(brief)) {
    return NextResponse.json({ error: "Invalid brief payload" }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "OPENAI_API_KEY is missing or empty. Add OPENAI_API_KEY to `.env` or `.env.local` in this project (next to package.json), then restart `next dev`.",
      },
      { status: 503 },
    );
  }

  const phase =
    (body as { phase?: string }).phase === "sections" ? "sections" : "heroes";

  const mockups: { title: string; src: string }[] = [];

  try {
    if (phase === "heroes") {
      for (let i = 0; i < HERO_STYLE_VARIANTS.length; i++) {
        const variant = HERO_STYLE_VARIANTS[i]!;
        const prompt = buildHeroVariantPrompt(brief, variant);
        const src = await generateOneImage(prompt, "landscape");
        mockups.push({ title: variant.title, src });
        if (i < HERO_STYLE_VARIANTS.length - 1) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    } else {
      const idx = (body as { selectedHeroStyleIndex?: unknown })
        .selectedHeroStyleIndex;
      if (
        typeof idx !== "number" ||
        !Number.isInteger(idx) ||
        idx < 0 ||
        idx >= HERO_STYLE_VARIANTS.length
      ) {
        return NextResponse.json(
          {
            error:
              "selectedHeroStyleIndex must be an integer 0-4 for phase sections.",
          },
          { status: 400 },
        );
      }

      const hero = HERO_STYLE_VARIANTS[idx]!;
      const sections = getSectionScenesForBrief(brief);

      for (let i = 0; i < sections.length; i++) {
        const section = sections[i]!;
        const prompt = buildSectionMockupPrompt(brief, section, hero);
        const src = await generateOneImage(prompt, "landscape");
        mockups.push({ title: section.title, src });
        if (i < sections.length - 1) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    return NextResponse.json({ mockups, phase });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Generation failed";
    console.error("[generate-mockups]", e);
    return NextResponse.json(
      { error: message, mockups, phase },
      { status: message === "MISSING_API_KEY" ? 503 : 500 },
    );
  }
}
