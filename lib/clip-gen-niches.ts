/**
 * Clip Gen Auto-fill niches - verticals + brand presets.
 * Verticals first; Astryx / Connor / Mr Illiquid pinned at the bottom.
 */

import type { ClipGenStyleId } from "@/lib/clip-gen-shared";

export type ClipGenNichePreset = {
  id: string;
  label: string;
  /** Short line under the name in the picker. */
  hint: string;
  group: "featured" | "vertical";
  goal: string;
  niche: string;
  audience: string;
  businessName: string;
  clipCount: number;
  defaultDurationSec: number;
  style: ClipGenStyleId;
  sourceText: string;
};

function slug(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function verticalScripts(label: string): string {
  const lower = label.toLowerCase();
  return [
    `${label} still posting like it's 2019`,
    `Pretty feed. Empty calendar. Your ${lower} is invisible to buyers who actually pay.`,
    "",
    "---",
    "",
    "Authority beats ads",
    `People book ${lower} that look inevitable. Not the ones that look busy.`,
    "",
    "---",
    "",
    "Show the receipt",
    "Proof over flex. Operators buy systems. Tourists buy vibes.",
    "",
    "---",
    "",
    "One CTA. One chat.",
    "The feed is for attention. The inbox is for money. Send them somewhere you answer.",
    "",
    "---",
    "",
    "Stop guessing content",
    `Pick a lane for ${lower}. Repeat it until the market finishes your sentences.`,
    "",
    "---",
    "",
    "Volume with a point",
    "Daily clips without a close is just expensive entertainment.",
  ].join("\n");
}

function verticalPreset(label: string): ClipGenNichePreset {
  return {
    id: slug(label),
    label,
    hint: "Vertical · Reels & Shorts brief",
    group: "vertical",
    goal: `Book enquiries and calls for ${label.toLowerCase()}`,
    niche: label,
    audience: `Owners and operators of ${label.toLowerCase()} who want demand on autopilot`,
    businessName: label,
    clipCount: 12,
    defaultDurationSec: 10,
    style: "soft-lower",
    sourceText: verticalScripts(label),
  };
}

/** Astryx studio brand - company voice from astryx.vip / AstryxAI company truth. */
const ASTRYX: ClipGenNichePreset = {
  id: "astryx",
  label: "Astryx",
  hint: "Studio · web, apps, SaaS",
  group: "featured",
  goal: "Book discovery calls for brand sites, web apps, and product builds",
  niche: "Software studio / product design",
  audience:
    "Founders who want brand-grade digital products without agency bloat",
  businessName: "Astryx",
  clipCount: 12,
  defaultDurationSec: 10,
  style: "aspire-upper",
  sourceText: [
    "Agency bloat is not a strategy",
    "You do not need twelve people to ship a site. You need taste, systems, and a ship date.",
    "",
    "---",
    "",
    "Brand-grade. Not template-grade.",
    "Astryx builds fast websites, web apps, and SaaS - clear UX, maintainable code, outcomes you can measure.",
    "",
    "---",
    "",
    "Proof over pitch decks",
    "Portfolio is the close. One Water. Dialed Health. MDN. TSC. Show the work.",
    "",
    "---",
    "",
    "Founders do not buy vibes",
    "They buy a studio that ships. Boutique product team. No fluff retainers.",
    "",
    "---",
    "",
    "AI that does work",
    "Automations are not content tips. They are operating systems for sales, ops, and delivery.",
    "",
    "---",
    "",
    "Book the call",
    "astryx.vip - if your product deserves better than a theme, talk to us.",
  ].join("\n"),
};

/**
 * Connor personal brand - Mr Illiquid directness, software-owner POV,
 * pushing Astryx (not a content agency flex).
 */
const ASTRYX_CONNOR: ClipGenNichePreset = {
  id: "astryx-connor",
  label: "Astryx Connor",
  hint: "Personal brand · founder / AI systems",
  group: "featured",
  goal:
    "Build Connor's personal brand authority and pipeline into Astryx discovery calls",
  niche: "Software founder personal brand",
  audience:
    "Founders and operators who respect builders - want AI systems, not content coaches",
  businessName: "Connor · Astryx",
  clipCount: 12,
  defaultDurationSec: 10,
  style: "soft-lower",
  sourceText: [
    "I do not sell content. I sell systems.",
    "I run a software studio. If your income dies when you sleep, you own a job - not a company.",
    "",
    "---",
    "",
    "Dev who ships beats guru who posts",
    "I build sites, apps, and AI automations for founders who are done with agency theatre.",
    "",
    "---",
    "",
    "One business can keep you broke",
    "Astryx is the vehicle. Personal brand is the distribution. The product is still software.",
    "",
    "---",
    "",
    "AI automations are leverage",
    "Not another Notion template. Agents that find leads, draft outreach, and keep delivery moving.",
    "",
    "---",
    "",
    "Receipts over lifestyle",
    "Show the deploy. Show the client. Show the margin. Operators buy proof.",
    "",
    "---",
    "",
    "Soft life is a tax",
    "Hard skills compound. Shipping compounds. Posting without a product is cosplay.",
    "",
    "---",
    "",
    "DM if you want it built",
    "Web. Apps. Automations. Astryx. Connor. Book the call or keep guessing.",
  ].join("\n"),
};

/** Mr Illiquid operator personal brand - agency systems + Telegram funnel. */
const MR_ILLIQUID: ClipGenNichePreset = {
  id: "mr-illiquid",
  label: "Mr Illiquid",
  hint: "Operator · agency systems / Telegram",
  group: "featured",
  goal: "Drive follows into Telegram and applications with proof-led operator content",
  niche: "Personal brand / content agency operator",
  audience:
    "Young men ~18-30: agency builders, wanna-be operators, and comfortable young men who need lifestyle + lesson",
  businessName: "Mr Illiquid",
  clipCount: 12,
  defaultDurationSec: 12,
  style: "soft-lower",
  sourceText: [
    "Most creators are soft",
    "They teach without proof and flex without a lesson. If you want money and standards, stop watching entertainers.",
    "",
    "---",
    "",
    "Follow an operator",
    "One hard opinion per clip. Proof over flex. Numbers on screen. One CTA.",
    "",
    "---",
    "",
    "Agency builders want the system",
    "Offers. DM outreach. Pricing. Client acquisition. Not vibes.",
    "",
    "---",
    "",
    "Lifestyle only works with a lesson",
    "Cars and freedom are the hook. The close is standards and the next step.",
    "",
    "---",
    "",
    "Telegram is the home",
    "Instagram for discovery. Telegram for daily contact. Apply when ready.",
    "",
    "---",
    "",
    "Join the Telegram",
    "Build in public. Borrow structure. Never invent controversy. Hit the link.",
  ].join("\n"),
};

/** Same order as ASTRYX By Niche audio CSV (+ featured brands). */
export const CLIP_GEN_VERTICAL_LABELS = [
  "Supercar rental companies",
  "Car dealerships",
  "Private jet companies",
  "Restaurants",
  "Gyms",
  "Padel clubs",
  "Golf clubs",
  "Health clubs",
  "Mechanics",
  "Hair salons",
  "Nail salons",
  "Luxury watch dealers",
  "Jewellery brands",
  "Law firms",
  "Accounting firms",
  "Nightclubs",
  "Cigar lounges",
  "Spas",
  "Veterinary clinics",
  "Real estate companies",
  "Supplement brands",
  "Beach clubs",
  "Dental clinics",
  "Chiropractors",
  "Botox & aesthetic clinics",
  "Plastic surgery clinics",
  "Car detailing companies",
  "PPF & car wrapping companies",
  "Car tuning shops",
  "Yacht rental companies",
  "Chauffeur services",
  "Helicopter charter companies",
  "Motorbike dealerships",
  "Architecture firms",
  "Luxury furniture brands",
  "Private members clubs",
  "Concierge services",
  "Travel agencies",
  "Hair transplant clinics",
  "Longevity clinics",
  "Physiotherapy clinics",
  "Perfume brands",
  "Tennis clubs",
  "Equestrian clubs",
  "Private shooting clubs",
  "Pilates studios",
  "Wedding planners",
  "Private chef companies",
  "Business setup companies",
  "Security firms",
  "Personal brands",
  "Coaches & consultants",
  "OF Creators",
] as const;

export const CLIP_GEN_NICHE_PRESETS: ClipGenNichePreset[] = [
  ...CLIP_GEN_VERTICAL_LABELS.map(verticalPreset),
  ASTRYX,
  ASTRYX_CONNOR,
  MR_ILLIQUID,
];

/** Short row of niches for Ads Research (rest live in View all). */
export const ADS_RESEARCH_NICHE_CHIPS = [
  "Gyms",
  "Spas",
  "Real estate companies",
  "Dental clinics",
  "Coaches & consultants",
] as const;

export function getClipGenNichePreset(
  id: string,
): ClipGenNichePreset | undefined {
  return CLIP_GEN_NICHE_PRESETS.find((n) => n.id === id);
}
