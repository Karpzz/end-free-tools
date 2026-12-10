/**
 * Import competitor research into Viral Script & Ideation.
 */

import {
  COMPETITOR_RESEARCH_RESULT_KEY,
  normalizeCompetitorResearchEvidence,
  normalizeCompetitorResearchResult,
  type CompetitorResearchPayload,
  type CompetitorResearchResult,
} from "@/lib/competitor-research";

export type ImportedResearch = {
  label: string;
  briefText: string;
  /** Form fields we can autofill on the viral tool */
  autofill: {
    businessName?: string;
    niche?: string;
    location?: string;
    audience?: string;
    offer?: string;
    brandVoice?: string;
    contentGoal?: string;
    platforms?: string;
    website?: string;
    telegramCta?: string;
    youtube?: string;
    instagram?: string;
    seedAngles?: string;
  };
};

function formatResultBrief(
  result: CompetitorResearchResult,
  sourceLabel: string,
): string {
  const lines: string[] = [
    `Competitor research brief (${sourceLabel})`,
    "",
    "Executive summary:",
    result.summary,
    "",
  ];

  if (result.competitors?.length) {
    lines.push("Competitors:");
    for (const c of result.competitors.slice(0, 10)) {
      lines.push(
        `- ${c.name}${c.instagramHandle ? ` (@${c.instagramHandle})` : ""} [${c.geoScope || "n/a"}]`,
      );
      if (c.strengths?.length) {
        lines.push(`  Strengths: ${c.strengths.slice(0, 3).join("; ")}`);
      }
      if (c.weaknesses?.length) {
        lines.push(`  Weaknesses: ${c.weaknesses.slice(0, 3).join("; ")}`);
      }
      if (c.contentAngles?.length) {
        lines.push(`  Angles: ${c.contentAngles.slice(0, 3).join("; ")}`);
      }
    }
    lines.push("");
  }

  if (result.marketGaps?.length) {
    lines.push("Market gaps:");
    for (const g of result.marketGaps) lines.push(`- ${g}`);
    lines.push("");
  }

  if (result.patternInsights?.length) {
    lines.push("Winning patterns:");
    for (const p of result.patternInsights) {
      lines.push(`- ${p.pattern}: ${p.howToUse}`);
    }
    lines.push("");
  }

  if (result.contentPillars?.length) {
    lines.push("Content pillars:");
    for (const p of result.contentPillars) {
      lines.push(
        `- ${p.name}: ${p.purpose}${
          p.exampleTopics?.length
            ? ` (topics: ${p.exampleTopics.join(", ")})`
            : ""
        }`,
      );
    }
    lines.push("");
  }

  if (result.recommendedAngles?.length) {
    lines.push("Publish angles (hooks):");
    for (const a of result.recommendedAngles) {
      lines.push(
        `- ${a.title} [${a.funnel}/${a.format || "short"}]: "${a.hook}" - CTA: ${a.cta || "n/a"}`,
      );
    }
    lines.push("");
  }

  if (result.filmingNotes?.length) {
    lines.push("Filming notes:");
    for (const n of result.filmingNotes) lines.push(`- ${n}`);
    lines.push("");
  }

  if (result.nextActions?.length) {
    lines.push("Next actions:");
    for (const n of result.nextActions) lines.push(`- ${n}`);
  }

  return lines.join("\n").trim();
}

function payloadFromUnknown(raw: unknown): CompetitorResearchPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as CompetitorResearchPayload;
  const result = normalizeCompetitorResearchResult(o.result);
  if (!result || !o.form) return null;
  return {
    form: o.form,
    result,
    evidence: normalizeCompetitorResearchEvidence(o.evidence),
  };
}

export function importFromCompetitorPayload(
  payload: CompetitorResearchPayload,
  label = "session research",
): ImportedResearch {
  const { form, result } = payload;
  const seedAngles = [
    ...(result.marketGaps || []).map((g) => `Gap: ${g}`),
    ...(result.recommendedAngles || []).map(
      (a) => `${a.title}: "${a.hook}"`,
    ),
  ].join("\n");

  return {
    label,
    briefText: formatResultBrief(result, label),
    autofill: {
      businessName: form.businessName,
      niche: form.niche,
      location: form.location,
      audience: form.idealCustomer,
      offer: form.primaryOffer,
      brandVoice: form.brandVoice,
      contentGoal:
        form.contentGoal && form.contentGoal !== "ai-optimal"
          ? String(form.contentGoal)
          : undefined,
      platforms: form.platforms,
      website: form.website,
      telegramCta: form.socialLinks?.telegram,
      youtube: form.socialLinks?.youtube,
      instagram: form.socialLinks?.instagram,
      seedAngles: seedAngles || undefined,
    },
  };
}

export function loadLastCompetitorResearchFromSession(): ImportedResearch | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(COMPETITOR_RESEARCH_RESULT_KEY);
    if (!raw) return null;
    const payload = payloadFromUnknown(JSON.parse(raw));
    if (!payload) return null;
    return importFromCompetitorPayload(payload, "last competitor research run");
  } catch {
    return null;
  }
}

export async function importResearchFromFile(
  file: File,
): Promise<ImportedResearch> {
  const name = file.name || "uploaded file";
  const text = await file.text();
  const trimmed = text.trim();
  if (!trimmed) throw new Error("File is empty.");

  // JSON payload from END Free Tools export / session dump
  if (
    trimmed.startsWith("{") &&
    (name.endsWith(".json") || trimmed.includes('"result"'))
  ) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const payload = payloadFromUnknown(parsed);
      if (payload) {
        return importFromCompetitorPayload(payload, name);
      }
      // Bare result object
      const resultOnly = normalizeCompetitorResearchResult(parsed);
      if (resultOnly) {
        return {
          label: name,
          briefText: formatResultBrief(resultOnly, name),
          autofill: {},
        };
      }
    } catch {
      /* treat as plain text below */
    }
  }

  // Plain text / markdown / printed brief paste
  if (trimmed.length < 40) {
    throw new Error("File looks too short to be a research brief.");
  }

  return {
    label: name,
    briefText: trimmed.slice(0, 24_000),
    autofill: {},
  };
}

export function downloadCompetitorResearchJson(
  payload: CompetitorResearchPayload,
  businessName: string,
) {
  const slug =
    businessName
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "") || "research";
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}.competitor-research.json`;
  a.click();
  URL.revokeObjectURL(url);
}
