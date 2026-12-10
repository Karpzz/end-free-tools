import type { CompetitorResearchInput } from "@/lib/competitor-research";
import type { NichePrefillJSON } from "@/lib/niche-prefill-types";
import type { NicheScriptsInput } from "@/lib/niche-scripts";
import type { ViralScriptsInput } from "@/lib/viral-scripts";

function asJson(raw: unknown): NichePrefillJSON {
  return (typeof raw === "object" && raw !== null ? raw : {}) as NichePrefillJSON;
}

function joinLocation(location?: string, serviceArea?: string): string {
  const loc = location?.trim() || "";
  const area = serviceArea?.trim() || "";
  if (loc && area && !loc.toLowerCase().includes(area.toLowerCase())) {
    return `${loc} (${area})`;
  }
  return loc || area || "Local area";
}

function offerFromNiche(j: NichePrefillJSON): string {
  const highlighted = j.highlightedService?.trim();
  const names = (j.services ?? [])
    .map((s) => s.name.trim())
    .filter(Boolean);
  const cta = j.websiteGoal?.ctaText?.trim();
  const parts: string[] = [];
  if (highlighted) parts.push(highlighted);
  else if (names[0]) parts.push(names[0]);
  if (names.length > 1) {
    parts.push(`Also: ${names.slice(0, 4).join(", ")}`);
  }
  if (cta) parts.push(`CTA: ${cta}`);
  const desc = j.businessInfo?.businessDescription?.trim();
  if (!parts.length && desc) return desc;
  if (desc && parts.length) return `${desc} ${parts.join(". ")}`;
  return parts.join(". ") || desc || "";
}

function brandVoiceFromNiche(j: NichePrefillJSON): string {
  const feel = j.brandStyle?.websiteFeel?.filter(Boolean) ?? [];
  if (!feel.length) return "";
  return `${feel.join(", ")} tone - clear, trustworthy, and on-brand for the niche`;
}

function contentGoalFromNiche(raw?: string): string {
  if (!raw) return "leads";
  const t = raw.trim().toLowerCase();
  if (t.includes("book") || t.includes("appointment") || t.includes("consult"))
    return "bookings";
  if (t.includes("sell") || t.includes("product") || t.includes("sales"))
    return "sales";
  if (t.includes("authority") || t.includes("brand") || t.includes("showcase"))
    return "authority";
  if (t.includes("recruit") || t.includes("hire") || t.includes("talent"))
    return "recruiting";
  return "leads";
}

function pickSocial(
  links: string[] | undefined,
  kind: "instagram" | "youtube" | "tiktok" | "telegram" | "linkedin" | "x",
): string {
  if (!links?.length) return "";
  const patterns: Record<typeof kind, RegExp> = {
    instagram: /instagram\.com|^\s*@/i,
    youtube: /youtube\.com|youtu\.be/i,
    tiktok: /tiktok\.com/i,
    telegram: /t\.me|telegram/i,
    linkedin: /linkedin\.com/i,
    x: /(?:twitter|x)\.com/i,
  };
  const hit = links.find((l) => patterns[kind].test(l));
  return hit?.trim() || "";
}

function firstWebsite(j: NichePrefillJSON): string {
  const w = j.businessInfo?.website;
  if (typeof w === "string" && w.trim()) return w.trim();
  return "";
}

/** Map a niche pack JSON into Viral Scripts form fields. */
export function nichePrefillToViralScriptsForm(
  raw: unknown,
  prev: ViralScriptsInput,
): ViralScriptsInput {
  const j = asJson(raw);
  const bi = j.businessInfo;
  const ta = j.targetAudience ?? {};
  const social = bi?.socialMedia;

  const audienceBits = [ta.idealCustomer, ta.problem]
    .map((s) => s?.trim())
    .filter(Boolean);

  return {
    ...prev,
    businessName: bi?.businessName?.trim() || prev.businessName,
    niche: bi?.industry?.trim() || prev.niche,
    location: joinLocation(bi?.location, bi?.serviceArea),
    audience: audienceBits.join(" ") || prev.audience || "",
    offer: offerFromNiche(j) || prev.offer || "",
    brandVoice: brandVoiceFromNiche(j) || prev.brandVoice || "",
    contentGoal: contentGoalFromNiche(j.websiteGoal?.mainGoal),
    platforms: prev.platforms || "Instagram, TikTok, YouTube",
    postingCapacity: prev.postingCapacity || "AI picks optimal",
    website: firstWebsite(j) || prev.website || "",
    instagram: pickSocial(social, "instagram") || prev.instagram || "",
    youtube: pickSocial(social, "youtube") || prev.youtube || "",
    telegramCta: pickSocial(social, "telegram") || prev.telegramCta || "",
  };
}

/** Map a niche pack JSON into Niche Script Generator brief fields. */
export function nichePrefillToNicheScriptsForm(
  raw: unknown,
  prev: NicheScriptsInput,
  slug: string,
): NicheScriptsInput {
  const j = asJson(raw);
  const bi = j.businessInfo;
  const ta = j.targetAudience ?? {};
  const goal = j.websiteGoal ?? {};
  const social = bi?.socialMedia;
  const serviceLines = (j.services ?? [])
    .map((s) => {
      const name = s.name?.trim();
      if (!name) return "";
      const desc = s.description?.trim();
      return desc ? `${name}: ${desc}` : name;
    })
    .filter(Boolean);

  return {
    ...prev,
    nicheSlug: slug || prev.nicheSlug,
    niche: bi?.industry?.trim() || prev.niche,
    businessName: bi?.businessName?.trim() || prev.businessName,
    location: joinLocation(bi?.location, bi?.serviceArea),
    businessDescription:
      bi?.businessDescription?.trim() || prev.businessDescription || "",
    audience: ta.idealCustomer?.trim() || prev.audience || "",
    customerProblem: ta.problem?.trim() || prev.customerProblem || "",
    uniqueAdvantage: ta.whyChooseYou?.trim() || prev.uniqueAdvantage || "",
    services: serviceLines.join("\n") || prev.services || "",
    offer: offerFromNiche(j) || prev.offer || "",
    cta: goal.ctaText?.trim() || goal.primaryAction?.trim() || prev.cta || "",
    brandVoice: brandVoiceFromNiche(j) || prev.brandVoice || "",
    contentGoal:
      goal.mainGoal?.trim() ||
      contentGoalFromNiche(goal.mainGoal) ||
      prev.contentGoal ||
      "",
    website: firstWebsite(j) || prev.website || "",
    instagram: pickSocial(social, "instagram") || prev.instagram || "",
    proofNotes: prev.proofNotes || "",
    scriptCount: prev.scriptCount ?? 8,
  };
}

/** Map a niche pack JSON into Competitor Research form fields. */
export function nichePrefillToCompetitorResearchForm(
  raw: unknown,
  prev: CompetitorResearchInput,
  slug: string,
): CompetitorResearchInput {
  const j = asJson(raw);
  const bi = j.businessInfo;
  const ta = j.targetAudience ?? {};
  const social = bi?.socialMedia;
  const why = ta.whyChooseYou?.trim();

  return {
    ...prev,
    businessName: bi?.businessName?.trim() || prev.businessName,
    niche: bi?.industry?.trim() || prev.niche,
    nicheSlug: slug || prev.nicheSlug || "",
    location: joinLocation(bi?.location, bi?.serviceArea),
    website: firstWebsite(j) || prev.website || "",
    primaryOffer: offerFromNiche(j) || prev.primaryOffer || "",
    idealCustomer: ta.idealCustomer?.trim() || prev.idealCustomer || "",
    customerProblem: ta.problem?.trim() || prev.customerProblem || "",
    uniqueAdvantage: why || prev.uniqueAdvantage || "",
    contentGoal: contentGoalFromNiche(j.websiteGoal?.mainGoal),
    brandVoice: brandVoiceFromNiche(j) || prev.brandVoice || "",
    platforms: prev.platforms || "Instagram, TikTok, YouTube",
    socialLinks: {
      instagram:
        pickSocial(social, "instagram") || prev.socialLinks?.instagram || "",
      tiktok: pickSocial(social, "tiktok") || prev.socialLinks?.tiktok || "",
      youtube: pickSocial(social, "youtube") || prev.socialLinks?.youtube || "",
      x: pickSocial(social, "x") || prev.socialLinks?.x || "",
      linkedin:
        pickSocial(social, "linkedin") || prev.socialLinks?.linkedin || "",
      telegram:
        pickSocial(social, "telegram") || prev.socialLinks?.telegram || "",
    },
  };
}
