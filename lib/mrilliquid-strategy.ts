/**
 * Canonical format + cadence brain from MRILIQUID-Content-Strategy.pdf
 * Used by Viral Script & Ideation to generate hooks, scripts, and weekly plans.
 */

export type FormatJob = "reach" | "trust" | "proof" | "desire";

export type StrategyFormat = {
  id: string;
  name: string;
  job: FormatJob;
  duration: string;
  cadence: string;
  description: string;
  hookPattern: string;
};

export const MRILIQUID_POSITION = {
  oneLiner:
    "Not a guru. An operator building something in public, who says what he actually thinks.",
  rules: [
    "Every video ends with proof (numbers, screenshots, systems) or a strong opinion a viewer can repeat.",
    "Speak to the operator he wants to become, not the lifestyle he wants to rent.",
    "Borrow Tate directness + Gadzi structure; never copy the persona or invent controversy.",
    "One idea, one proof point or hard opinion, one CTA per video. Never stack CTAs.",
    "Income claims must be true and documented. No flex without a lesson.",
  ],
  audience: [
    {
      segment: "Agency builders",
      want: "Exact system: offers, DM outreach, pricing, client acquisition",
      respondTo: "Playbook reveals, scripts, numbers, proof screenshots",
    },
    {
      segment: "Wanna-be operators",
      want: "Direction and standards",
      respondTo: "Opinions, rules, discipline, do-this-not-that",
    },
    {
      segment: "Comfortable young men",
      want: "Proof of the life: cars, freedom, status",
      respondTo: "Lifestyle with a lesson attached, never flex alone",
    },
  ],
  funnel: [
    { layer: "Instagram", role: "Discovery, identity, reach", cta: "Follow + join Telegram" },
    { layer: "Telegram", role: "Community, daily contact", cta: "Link in bio / keyword DM" },
    { layer: "YouTube", role: "Long-form trust", cta: "Watch full video / subscribe" },
    { layer: "Close", role: "Agency application / software waitlist", cta: "DM keyword / apply" },
  ],
  style:
    "Build in public: Tate directness in delivery, Gadzi structure in teaching, own proof underneath. Close talking head, walking/car monologues, one-to-ones, captions burned in, numbers on screen.",
} as const;

export const MRILIQUID_FORMATS: StrategyFormat[] = [
  {
    id: "01",
    name: "Sit-Down Opinionated Takes",
    job: "reach",
    duration: "Reel 30-90s",
    cadence: "3x / week",
    description:
      "One strong opinion per clip, seated, eyes on lens. States one rule (money, discipline, standards, sales).",
    hookPattern: "Most men will never build anything because they will never hear this.",
  },
  {
    id: "02",
    name: "One-to-One Sit-Down Conversations",
    job: "trust",
    duration: "20-60 min + clips",
    cadence: "Weekly",
    description:
      "Two chairs, minimal questions. Guest built / broke / failed / would never do again. Full on YouTube, clips to IG.",
    hookPattern: "I asked him one question. The answer is the content.",
  },
  {
    id: "03",
    name: "Car Talks and Walking Monologues",
    job: "reach",
    duration: "Reel 30-120s",
    cadence: "Daily raw volume",
    description:
      "Phone, zero setup. Lessons from the day, follower questions, standards just enforced.",
    hookPattern: "Driving home. One thing I will not compromise on.",
  },
  {
    id: "04",
    name: "Q and A Answer Videos",
    job: "trust",
    duration: "Reel 45-120s",
    cadence: "As needed",
    description: "One follower question per video. Builds loyalty and next-month topic research.",
    hookPattern: "Someone asked me this. Here is the real answer.",
  },
  {
    id: "05",
    name: "Lesson Frameworks",
    job: "trust",
    duration: "Reel or YT 2-8 min",
    cadence: "Weekly",
    description:
      "Numbered list lessons ported to video. One lesson per short, full list on YouTube.",
    hookPattern: "Nobody tells you this, so I will.",
  },
  {
    id: "06",
    name: "Build In Public Updates",
    job: "proof",
    duration: "Reel or YT 2-6 min",
    cadence: "Weekly",
    description:
      "0 to $1M/month challenge: revenue, pipeline, clients, spend, what failed. Numbers on screen.",
    hookPattern: "This week the agency made [number]. Here is exactly where it came from.",
  },
  {
    id: "07",
    name: "Sales and DM Playbook Reveals",
    job: "proof",
    duration: "Reel 60-180s",
    cadence: "Biweekly",
    description:
      "Outreach machines, scripts, qualification, numbers. Screen recordings blurred where needed.",
    hookPattern: "The cheat code no agency will admit: here is the screenshot.",
  },
  {
    id: "08",
    name: "The Story",
    job: "trust",
    duration: "YT 10-20 min + clips",
    cadence: "Monthly / evergreen",
    description:
      "Sold two companies, why agency, why software. Chronological with a lesson at each turn.",
    hookPattern: "I sold two companies. This is what I would do starting from zero tomorrow.",
  },
  {
    id: "09",
    name: "Teardowns",
    job: "proof",
    duration: "Reel or YT 3-10 min",
    cadence: "Weekly",
    description:
      "Break down a business model, lander, DM script, or famous offer. What works vs scam/lie.",
    hookPattern: "You do not have a traffic problem. You have an offer problem.",
  },
  {
    id: "10",
    name: "Lifestyle Vlogs With A Lesson",
    job: "desire",
    duration: "Reel 60-180s or vlog",
    cadence: "Weekly",
    description:
      "Cars, travel, watches, meetings — each narrated with exactly one lesson.",
    hookPattern: "If you want my life, stop asking how. Ask what I did first.",
  },
  {
    id: "11",
    name: "Agency Ops Behind The Scenes",
    job: "proof",
    duration: "Reel 45-120s",
    cadence: "Weekly",
    description: "Setters training, delivery, team, systems. Unsexy and therefore credible.",
    hookPattern: "This is the unsexy part that makes the money.",
  },
  {
    id: "12",
    name: "Hot Takes",
    job: "reach",
    duration: "Reel 15-45s",
    cadence: "2-3x / week",
    description:
      "One polarizing but defensible claim about business, money, or men.",
    hookPattern: "Poverty is not a bank balance. It is a thinking pattern.",
  },
  {
    id: "13",
    name: "Quote Posts and Carousels",
    job: "reach",
    duration: "Still / carousel",
    cadence: "Daily secondary",
    description:
      "Stills and quotes clipped from recorded takes — no separate photo shoots.",
    hookPattern: "One rule I enforce with every client, and it is non-negotiable.",
  },
  {
    id: "14",
    name: "Guest One-to-Ones",
    job: "trust",
    duration: "YT 30-60 min + clips",
    cadence: "Weekly / biweekly",
    description:
      "Operators and founders as guests. Borrowed reach + compounding library.",
    hookPattern: "He built [X]. I asked what broke first.",
  },
];

export const MRILIQUID_WEEKLY_TEMPLATE = [
  { day: "Monday", formats: ["01", "12"], job: "Reach, sets the week" },
  { day: "Tuesday", formats: ["03"], job: "Raw volume" },
  { day: "Wednesday", formats: ["05", "13"], job: "Saves, shares, search" },
  { day: "Thursday", formats: ["06"], job: "Trust, story" },
  { day: "Friday", formats: ["02"], job: "Authority" },
  { day: "Saturday", formats: ["04"], job: "Community" },
  { day: "Sunday", formats: ["10", "11"], job: "Desire and proof" },
] as const;

export const MRILIQUID_STARTER_HOOKS = [
  "Most men will never build anything, and here is exactly why.",
  "Nobody tells you this, so I will: [one hard truth about money].",
  "I sold two companies. This is what I would do starting from zero tomorrow.",
  "You do not have a traffic problem. You have an offer problem.",
  "The cheat code no agency will admit: [the system], here is the screenshot.",
  "What I stopped doing that made me more money.",
  "This week the agency made [number]. Here is exactly where it came from.",
  "If you want my life, stop asking how. Ask what I did first.",
  "Poverty is not a bank balance. It is a thinking pattern.",
  "One rule I enforce with every client, and it is non-negotiable.",
] as const;

export function formatCatalogForPrompt(): string {
  return MRILIQUID_FORMATS.map(
    (f) =>
      `${f.id} ${f.name} [${f.job}] · ${f.duration} · ${f.cadence}\n  ${f.description}\n  Hook pattern: ${f.hookPattern}`,
  ).join("\n");
}
