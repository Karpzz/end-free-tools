import type { BriefFormState } from "@/lib/brief-types";

/** Compact client context for image prompts (fits alongside design MD). */
export function briefFormToMockupContext(brief: BriefFormState): string {
  const lines: string[] = [];

  lines.push(`Business: ${brief.businessName || "(unnamed)"}`);
  lines.push(`Industry: ${brief.industry || "-"}`);
  lines.push(`Elevator pitch: ${brief.businessOneSentence || brief.initialIdea.slice(0, 400)}`);
  lines.push(
    `Location / reach: ${brief.businessLocation || "-"} | Serve: ${brief.serveAreas.join(", ") || "-"}`,
  );
  if (brief.websiteUrl) lines.push(`Existing site: ${brief.websiteUrl}`);
  if (brief.socialLinks.trim()) lines.push(`Social: ${brief.socialLinks.slice(0, 300)}`);

  lines.push(
    `Goals: main=${brief.mainGoal || "-"}, visitor action=${brief.visitorAction || "-"}`,
  );

  lines.push(`Audience: ${brief.idealCustomer.slice(0, 500)}`);
  lines.push(`Age: ${brief.ageRange || "-"} | Gender note: ${brief.genderNote || "-"}`);
  lines.push(`Customer type: ${brief.customerType || "-"}`);
  lines.push(`Their problem: ${brief.customerProblem.slice(0, 400)}`);
  lines.push(`Why you: ${brief.whyChooseYou.slice(0, 400)}`);

  lines.push(
    `Brand: logo=${brief.hasLogo || "?"}, colors=${brief.hasBrandColors || "?"}, feel=${brief.websiteFeel.join(", ") || "-"}`,
  );
  if (brief.inspirationSites.trim()) {
    lines.push(`Reference URLs: ${brief.inspirationSites.slice(0, 400)}`);
  }
  if (brief.whatYouLikeAboutSites.trim()) {
    lines.push(`Style notes: ${brief.whatYouLikeAboutSites.slice(0, 500)}`);
  }

  const svc = brief.services
    .filter((s) => s.name.trim())
    .map((s) => `${s.name}${s.price ? ` (${s.price})` : ""}: ${s.description.slice(0, 120)}`)
    .join(" | ");
  lines.push(`Services: ${svc || "-"}`);
  const hi = brief.services.find((s) => s.id === brief.highlightServiceId);
  if (hi?.name) lines.push(`Highlight service: ${hi.name}`);

  lines.push(
    `Content: photos=${brief.hasPhotos}, video=${brief.hasVideos}, testimonials=${brief.hasTestimonials}, reviews=${brief.hasReviews}, preference=${brief.contentPreference || "-"}`,
  );

  lines.push(
    `Pages: ${brief.pages.join(", ") || "-"} | Structure: ${brief.siteStructure || "-"}`,
  );
  lines.push(`Features: ${brief.features.join(", ") || "-"}`);

  lines.push(
    `Contact: ${brief.contactMethods.join(", ") || "-"} | Email: ${brief.contactEmail || "-"}`,
  );
  if (brief.formCollect.trim()) lines.push(`Form fields: ${brief.formCollect.slice(0, 300)}`);

  lines.push(
    `Preview prefs: ${brief.previewKind || "-"}, before build=${brief.previewBeforeBuild || "-"}`,
  );

  if (brief.mustInclude.trim()) lines.push(`Must include: ${brief.mustInclude.slice(0, 600)}`);
  if (brief.mustAvoid.trim()) lines.push(`Avoid: ${brief.mustAvoid.slice(0, 400)}`);

  return lines.join("\n");
}
