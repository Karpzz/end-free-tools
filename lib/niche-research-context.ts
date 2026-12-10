import fs from "fs";
import path from "path";

import type { NichePrefillJSON } from "@/lib/niche-prefill-types";

const NICHE_DIR = path.join(process.cwd(), "data", "niches");

function humanizeSlug(slug: string): string {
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
    .replace(/\bIv\b/i, "IV");
}

function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type NicheListItem = { slug: string; label: string };

export function listNichePacks(): NicheListItem[] {
  try {
    return fs
      .readdirSync(NICHE_DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        const slug = f.replace(/\.json$/i, "");
        return { slug, label: humanizeSlug(slug) };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch {
    return [];
  }
}

/** Resolve a niche pack by explicit slug or fuzzy label/industry match. */
export function resolveNicheSlug(
  nicheSlug: string | undefined,
  nicheText: string,
): string | null {
  const packs = listNichePacks();
  if (!packs.length) return null;

  if (nicheSlug?.trim()) {
    const exact = packs.find((p) => p.slug === nicheSlug.trim());
    if (exact) return exact.slug;
  }

  const q = normalize(nicheText);
  if (!q) return null;

  const exactLabel = packs.find((p) => normalize(p.label) === q);
  if (exactLabel) return exactLabel.slug;

  const contains = packs.filter(
    (p) =>
      normalize(p.label).includes(q) ||
      q.includes(normalize(p.label)) ||
      p.slug.split("-").every((part) => q.includes(part)),
  );
  if (contains.length === 1) return contains[0]!.slug;

  // Score by token overlap
  const qTokens = new Set(q.split(" ").filter(Boolean));
  let best: { slug: string; score: number } | null = null;
  for (const p of packs) {
    const tokens = new Set(normalize(p.label).split(" ").filter(Boolean));
    let hit = 0;
    for (const t of qTokens) if (tokens.has(t)) hit += 1;
    const score = hit / Math.max(tokens.size, qTokens.size);
    if (score >= 0.5 && (!best || score > best.score)) {
      best = { slug: p.slug, score };
    }
  }
  return best?.slug ?? null;
}

export function loadNichePrefill(slug: string): NichePrefillJSON | null {
  const fp = path.join(NICHE_DIR, `${slug}.json`);
  const resolved = path.resolve(fp);
  if (!resolved.startsWith(`${path.resolve(NICHE_DIR)}${path.sep}`)) {
    return null;
  }
  if (!fs.existsSync(resolved)) return null;
  try {
    return JSON.parse(fs.readFileSync(resolved, "utf8")) as NichePrefillJSON;
  } catch {
    return null;
  }
}

/** Compact niche pack → prompt context for strategy generation. */
export function nichePackToPromptContext(
  slug: string,
  pack: NichePrefillJSON,
): string {
  const bi = pack.businessInfo;
  const aud = pack.targetAudience;
  const goal = pack.websiteGoal;
  const services = (pack.services ?? [])
    .slice(0, 6)
    .map((s) => `${s.name}${s.description ? `: ${s.description}` : ""}`)
    .join("; ");
  const feel = pack.brandStyle?.websiteFeel?.join(", ");
  const must = pack.finalNotes?.mustInclude?.join("; ");
  const avoidNotes = pack.finalNotes as
    | { mustAvoid?: string[]; avoid?: string[] }
    | undefined;
  const avoid = (avoidNotes?.mustAvoid ?? avoidNotes?.avoid)?.join("; ");

  return [
    `Matched niche pack: ${slug}`,
    bi?.industry ? `Industry label: ${bi.industry}` : null,
    bi?.businessDescription
      ? `Typical business description: ${bi.businessDescription}`
      : null,
    aud?.idealCustomer ? `Typical ICP: ${aud.idealCustomer}` : null,
    aud?.problem ? `Typical customer problem: ${aud.problem}` : null,
    aud?.whyChooseYou ? `Typical differentiator: ${aud.whyChooseYou}` : null,
    goal?.mainGoal ? `Typical conversion goal: ${goal.mainGoal}` : null,
    goal?.ctaText ? `Typical CTA: ${goal.ctaText}` : null,
    services ? `Typical services: ${services}` : null,
    feel ? `Brand feel: ${feel}` : null,
    must ? `Must include: ${must}` : null,
    avoid ? `Must avoid: ${avoid}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
