import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

const NICHE_DIR = path.join(process.cwd(), "data", "niches");

function humanizeSlug(slug: string): string {
  if (slug === "of-creators") return "OF Creators";
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .replace(/\bSaas\b/i, "SaaS")
    .replace(/\bApi\b/i, "API")
    .replace(/\bSeo\b/i, "SEO")
    .replace(/\bCpa\b/i, "CPA")
    .replace(/\bMma\b/i, "MMA")
    .replace(/\bHvac\b/i, "HVAC")
    .replace(/\bIv\b/i, "IV")
    .replace(/\bOf\b/, "OF");
}

export async function GET() {
  try {
    const names = fs.readdirSync(NICHE_DIR).filter((f) => f.endsWith(".json"));
    const niches = names
      .map((f) => {
        const slug = f.replace(/\.json$/i, "");
        return { slug, label: humanizeSlug(slug) };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
    return NextResponse.json({ niches });
  } catch {
    return NextResponse.json(
      { error: "Failed to list niches" },
      { status: 500 },
    );
  }
}
