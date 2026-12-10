import type { BriefFormState, PageOption } from "@/lib/brief-types";

/** `footer` is not a brief checkbox; we always generate it after chosen pages. */
export type SectionScene = {
  title: string;
  instruction: string;
  page: Exclude<PageOption, "home"> | "footer";
};

const PAGE_LABEL: Record<PageOption, string> = {
  home: "Home",
  about: "About",
  services: "Services",
  gallery: "Gallery",
  testimonials: "Testimonials",
  contact: "Contact",
  booking: "Booking",
  pricing: "Pricing",
  faq: "FAQ",
};

/** Desktop section UI instructions (not hero). Supreme palette. */
const SECTION_INSTRUCTION: Record<Exclude<PageOption, "home">, string> = {
  about:
    "Desktop ABOUT section only: founder/story layout, refined serif pull-quote optional, sans body columns, gold divider accents sparingly, portrait or abstract premium image slot, spacious. Flat UI mockup.",
  services:
    "Desktop SERVICES section only: elegant service cards or horizontal list rows, black/white with gold CTAs or micro-links, generous padding, short titles + subtle descriptions tied to client offerings. Flat UI mockup.",
  gallery:
    "Desktop GALLERY section only: masonry or editorial image grid for premium work, minimal chrome, black or white background, gold hover hint subtle. Flat UI mockup.",
  testimonials:
    "Desktop TESTIMONIALS / TRUST section only: luxury quotes, serif quote marks, attribution minimal, optional stats row, lots of whitespace. Flat UI mockup.",
  contact:
    "Desktop CONTACT section only: refined form layout + gold submit, phone/email rows elegant, optional map placeholder block minimal. Flat UI mockup.",
  booking:
    "Desktop BOOKING section only: calendar or step strip UI suggestion, gold primary actions, calm luxury spacing, clear time-slot affordances. Flat UI mockup.",
  pricing:
    "Desktop PRICING section only: three-tier cards minimal, gold featured tier accent subtle, sans pricing typography crisp. Flat UI mockup.",
  faq:
    "Desktop FAQ section only: accordion list minimal dividers, serif questions sans answers, gold chevron hints. Flat UI mockup.",
};

const FOOTER_SCENE: SectionScene = {
  page: "footer",
  title: "Footer",
  instruction:
    "Desktop SITE FOOTER only (full width): luxury minimal black or white bar, multi-column links (Services, About, Contact-style labels), small legal/copyright line, optional subtle gold divider or micro accent on hover states only, social icons monochrome. Spacious padding, not cluttered. Flat UI mockup.",
};

/**
 * One mockup per page checked in the brief under “Which pages do you want?”
 * (Home excluded - covered by hero pass). Order matches the brief `pages` array.
 * A **Footer** frame is always appended last.
 */
export function getSectionScenesForBrief(brief: BriefFormState): SectionScene[] {
  const ordered: Exclude<PageOption, "home">[] = [];
  const seen = new Set<PageOption>();

  for (const p of brief.pages) {
    if (p === "home") continue;
    if (seen.has(p)) continue;
    seen.add(p);
    ordered.push(p);
  }

  const pageScenes: SectionScene[] = ordered.map((page) => ({
    page,
    title: PAGE_LABEL[page],
    instruction: SECTION_INSTRUCTION[page],
  }));

  return [...pageScenes, FOOTER_SCENE];
}
