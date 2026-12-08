export type FreeTool = {
  slug: string;
  title: string;
  description: string;
  status: "live" | "soon";
  href: string;
  tag: string;
  highlights?: string[];
  /** Hide from /tools catalog and nav (route may still exist). */
  hidden?: boolean;
};

export const FREE_TOOLS: FreeTool[] = [
  {
    slug: "competitor-research",
    title: "Competitor research",
    description:
      "Onboard a business, map rivals and gaps, then export a printable content strategy PDF.",
    status: "live",
    href: "/tools/competitor-research",
    tag: "Research",
    highlights: [
      "Strategy intake",
      "Pillars + weekly plan",
      "PDF report",
    ],
  },
  {
    slug: "lander-mockups",
    title: "Lander mockups",
    description:
      "Brief your offer and generate AI page mockups - hero directions and section frames.",
    status: "live",
    href: "/brief",
    tag: "Pages",
    highlights: ["Hero directions", "Section frames", "Brief wizard"],
    hidden: true,
  },
  {
    slug: "viral-scripts",
    title: "Viral script & ideation",
    description:
      "Hooks, format menu, filmable scripts, and a weekly content plan from the operator playbook.",
    status: "live",
    href: "/tools/viral-scripts",
    tag: "Scripts",
    highlights: ["14 formats", "Weekly cadence", "PDF pack"],
  },
  {
    slug: "editing",
    title: "Editing Workflow",
    description:
      "Upload A Take, Auto-Add Motion Visuals, Then Edit Fonts, Popups, Behind-Head Type, Inserts, And Cuts Live.",
    status: "live",
    href: "/tools/editing",
    tag: "Editing",
    highlights: ["Auto Visuals", "Live Editor", "MP4 Export"],
  },
  {
    slug: "clip-generator",
    title: "Clip Generator",
    description:
      "Goal-driven clip machine: import Viral Scripts, Claude builds a visual queue with per-clip length, then batch-render sticky 9:16 clips.",
    status: "live",
    href: "/tools/clip-generator",
    tag: "Clips",
    highlights: ["Scripts over B-roll", "Sticky mid text", "Batch MP4s"],
  },
  {
    slug: "niche-scripts",
    title: "Niche script generator",
    description:
      "Industry-specific scripts with hooks, CTAs, and filming notes.",
    status: "soon",
    href: "/tools",
    tag: "Scripts",
    highlights: ["Niche packs", "CTAs", "Filming notes"],
  },
];

export function getVisibleTools() {
  return FREE_TOOLS.filter((t) => !t.hidden);
}

export function getLiveTools() {
  return getVisibleTools().filter((t) => t.status === "live");
}

export function getSoonTools() {
  return getVisibleTools().filter((t) => t.status === "soon");
}
