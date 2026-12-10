"use client";

import {
  ArrowDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  GalleryVerticalEnd,
  Images,
  LoaderCircle,
  Lock,
  Minus,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ViralScriptsReportActions } from "@/components/viral-scripts-report-actions";
import { buttonVariants } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import {
  blastPackToClipGenImport,
  buildClipBlastPack,
  downloadClipBlastPack,
  loadSessionCompetitorForBlast,
} from "@/lib/clip-blast-pack";
import { saveClipGenImport } from "@/lib/clip-gen-shared";
import {
  saveEditingImport,
  type EditingPlatform,
} from "@/lib/editing";
import type {
  ContentPlannerSlot,
  PlatformPost,
  ViralScriptsInput,
  ViralScriptsResult,
  VideoMenuItem,
} from "@/lib/viral-scripts";
import type {
  ChapterStatus,
  StrategyChapterId,
} from "@/lib/viral-scripts-progressive";
import { cn } from "@/lib/utils";

function platformToEditing(platform: string, surface: string): EditingPlatform {
  const blob = `${platform} ${surface}`.toLowerCase();
  if (blob.includes("tiktok")) return "tiktok";
  if (blob.includes("youtube") || blob.includes("short")) return "youtube-short";
  return "instagram-reel";
}

type PlatCode = "IG" | "TT" | "YT" | "LI" | "TG";

function toPlatCode(platform: string): PlatCode | null {
  const p = platform.toLowerCase();
  if (p.includes("instagram") || p === "ig") return "IG";
  if (p.includes("tiktok") || p === "tt") return "TT";
  if (p.includes("youtube") || p === "yt") return "YT";
  if (p.includes("linkedin") || p === "li") return "LI";
  if (p.includes("telegram") || p === "tg") return "TG";
  return null;
}

/** Same glyphs + brand colors as MyIlliquid `Plat`. */
const PLAT_GLYPH: Record<PlatCode, ReactNode> = {
  IG: (
    <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.05" fill="#fff" stroke="none" />
    </svg>
  ),
  TT: (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
    </svg>
  ),
  YT: (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="2" y="5.5" width="20" height="13" rx="4" fill="#fff" />
      <path d="M10 9.3v5.4L15 12z" fill="#e62117" />
    </svg>
  ),
  LI: (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.554V9h3.565v11.452z" />
    </svg>
  ),
  TG: (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M21.5 4.3 3.7 11.2c-1.2.5-1.2 1.1-.2 1.4l4.6 1.4 1.8 5.4c.2.7.4.9 1 .9.6 0 .9-.3 1.2-.6l2.6-2.5 5.1 3.8c.9.5 1.6.2 1.8-.9L23 5.5c.3-1.2-.5-1.7-1.5-1.2zM9.2 13.8l9.3-5.9c.4-.3.8-.1.5.2l-7.5 6.8-.3 3.1-1.9-4.2z" />
    </svg>
  ),
};

const PLAT_BG: Record<PlatCode, string> = {
  IG: "linear-gradient(135deg, #8a3ab9, #e95950 60%, #fccc63)",
  TT: "#111",
  YT: "#e62117",
  LI: "#0a66c2",
  TG: "#229ED9",
};

/* ─── Derived script row ─── */

type ScriptRow = {
  id: string;
  title: string;
  hook: string;
  body: string;
  beats: string[];
  cta: string;
  type: string;
  job: string;
  status: "Ready to film" | "Idea";
  length: string;
  platform: string;
  surface: string;
  formatName: string;
  coverText: string;
  filmingNotes: string;
  thumbnailBrief: string;
};

const JOB_TYPE: Record<string, string> = {
  reach: "Viral",
  trust: "Top funnel",
  proof: "Middle funnel",
  desire: "Desire",
};

const JOB_LABEL: Record<string, string> = {
  reach: "Reach",
  trust: "Trust",
  proof: "Proof",
  desire: "Desire",
};

/** MyIlliquid script-type palette mapped onto format jobs. */
const JOB_TONE: Record<
  string,
  { bg: string; text: string; ring: string; dot: string }
> = {
  reach: {
    bg: "bg-[#d9501e]/12",
    text: "text-[#d9501e]",
    ring: "ring-[#d9501e]/25",
    dot: "bg-[#d9501e]",
  },
  trust: {
    bg: "bg-[#1f9d55]/12",
    text: "text-[#1f9d55]",
    ring: "ring-[#1f9d55]/25",
    dot: "bg-[#1f9d55]",
  },
  proof: {
    bg: "bg-[#3b6cf0]/12",
    text: "text-[#3b6cf0]",
    ring: "ring-[#3b6cf0]/25",
    dot: "bg-[#3b6cf0]",
  },
  desire: {
    bg: "bg-[#c9448b]/12",
    text: "text-[#c9448b]",
    ring: "ring-[#c9448b]/25",
    dot: "bg-[#c9448b]",
  },
};

function jobTone(job: string) {
  const key = job.toLowerCase();
  return JOB_TONE[key] || {
    bg: "bg-muted",
    text: "text-muted-foreground",
    ring: "ring-border",
    dot: "bg-muted-foreground",
  };
}

const MENU_PART_META: Record<1 | 2 | 3, { title: string; desc: string }> = {
  1: {
    title: "The Video Menu, Part One.",
    desc: "Reach and identity formats. Grow the account first.",
  },
  2: {
    title: "The Video Menu, Part Two.",
    desc: "Proof formats. In this niche, proof is the product.",
  },
  3: {
    title: "The Video Menu, Part Three.",
    desc: "Lifestyle and machine formats - desire with a lesson, never flex alone.",
  },
};

const COVER_GRADIENTS = [
  "linear-gradient(160deg, #134e4a 0%, #0d9488 45%, #99f6e4 100%)",
  "linear-gradient(160deg, #1e3a8a 0%, #2563eb 48%, #93c5fd 100%)",
  "linear-gradient(155deg, #14532d 0%, #059669 40%, #86efac 100%)",
  "linear-gradient(155deg, #7c2d12 0%, #d97706 45%, #fcd34d 100%)",
  "linear-gradient(160deg, #881337 0%, #e11d48 45%, #fda4af 100%)",
  "linear-gradient(160deg, #172554 0%, #1e40af 48%, #93c5fd 100%)",
];

/** Curated Unsplash stills - matched to thumbnail briefs for script covers. */
const STOCK_PHOTOS: { tags: string[]; id: string }[] = [
  { tags: ["office", "desk", "laptop", "work"], id: "1497366754035-f200968a6e72" },
  { tags: ["city", "skyline", "night", "urban"], id: "1480714378408-67cf0d13bc1b" },
  { tags: ["car", "luxury", "drive", "vehicle"], id: "1492144534655-ae79c964c9d7" },
  { tags: ["gym", "fitness", "train", "athlete"], id: "1517836357463-d25dfeac3438" },
  { tags: ["money", "cash", "finance", "watch"], id: "1579621970563-ebec7560ff3e" },
  { tags: ["man", "portrait", "suit", "founder"], id: "1507003211169-0a1dd7228f2d" },
  { tags: ["studio", "mic", "podcast", "camera"], id: "1598488035139-bdbb2231ce04" },
  { tags: ["travel", "airport", "hotel", "passport"], id: "1436491865332-7a61a109cc05" },
  { tags: ["beach", "ocean", "lifestyle", "sun"], id: "1507525428034-b723cf961d3e" },
  { tags: ["meeting", "team", "boardroom", "agency"], id: "1556761175-b413da4baf72" },
  { tags: ["phone", "screen", "social", "mobile"], id: "1512941937669-90a1b58e7e9c" },
  { tags: ["home", "apartment", "interior", "sofa"], id: "1493809842364-78817add7ffb" },
  { tags: ["street", "walk", "night", "neon"], id: "1514565131-fce0801e5785" },
  { tags: ["food", "restaurant", "kitchen", "chef"], id: "1414235077428-338989a2e8c0" },
  { tags: ["book", "library", "study", "write"], id: "1521587760476-6c12a4b040da" },
  { tags: ["handshake", "deal", "client", "close"], id: "1521791136064-7986c2920216" },
  { tags: ["laptop", "code", "screen", "dark"], id: "1517694712202-14dd9538aa97" },
  { tags: ["crowd", "event", "stage", "talk"], id: "1540575467063-178a50c2df87" },
  { tags: ["default", "cinematic", "moody", "light"], id: "1485846234645-a62644f84728" },
];

function hashSeed(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pickStockPhoto(prompt: string, seed: number, layout: "portrait" | "landscape") {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  let best = STOCK_PHOTOS[STOCK_PHOTOS.length - 1]!;
  let bestScore = -1;
  for (const photo of STOCK_PHOTOS) {
    let score = 0;
    for (const tag of photo.tags) {
      if (words.some((w) => w.includes(tag) || tag.includes(w))) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = photo;
    }
  }
  // Stable variant among near-ties using seed.
  const tied = STOCK_PHOTOS.filter((p) => {
    let score = 0;
    for (const tag of p.tags) {
      if (words.some((w) => w.includes(tag) || tag.includes(w))) score += 2;
    }
    return score === bestScore;
  });
  const chosen = tied[seed % tied.length] || best;
  const w = layout === "portrait" ? 768 : 1280;
  const h = layout === "portrait" ? 1024 : 720;
  return `https://images.unsplash.com/photo-${chosen.id}?auto=format&fit=crop&w=${w}&h=${h}&q=80`;
}

function GeneratedCover({
  prompt,
  seed,
  layout,
  coverText,
  className,
}: {
  prompt: string;
  seed: number;
  layout: "portrait" | "landscape";
  coverText?: string;
  className?: string;
}) {
  const gradient = COVER_GRADIENTS[seed % COVER_GRADIENTS.length]!;
  const src = useMemo(
    () => pickStockPhoto(prompt, seed, layout),
    [prompt, seed, layout],
  );

  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <div className="absolute inset-0" style={{ background: gradient }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="absolute inset-0 size-full object-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
      {coverText ? (
        <p className="absolute inset-x-3 bottom-3 text-center text-[13px] font-semibold tracking-tight text-white drop-shadow md:text-sm">
          {coverText}
        </p>
      ) : null}
    </div>
  );
}

function estimateLength(surface: string, filmingNotes: string): string {
  const s = `${surface} ${filmingNotes}`.toLowerCase();
  if (/long|10-20|20-60|framework/.test(s)) return "8:00";
  if (/story/.test(s)) return "0:15";
  if (/hot take|15-45/.test(s)) return "0:25";
  if (/short/.test(s)) return "0:40";
  if (/still|carousel|feed|quote/.test(s)) return "Still";
  if (/tiktok/.test(s)) return "0:35";
  return "0:45";
}

function bodyToBeats(body: string, filmingNotes: string): string[] {
  const paras = body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paras.length >= 2) return paras.slice(0, 5);
  const sentences = body
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
  if (sentences.length >= 2) return sentences.slice(0, 5);
  if (filmingNotes.trim()) {
    return filmingNotes
      .split(/[.;]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
  }
  return body.trim() ? [body.trim()] : [];
}

const PLATFORM_ORDER = [
  "Instagram",
  "TikTok",
  "YouTube",
  "Telegram",
  "LinkedIn",
] as const;

/** Collapse Claude's multi-platform blobs into one canonical platform. */
function normalizePlatform(platform: string, surface: string): string {
  const surf = surface.toLowerCase();
  if (/tiktok/.test(surf) && !/instagram|youtube|reel|story/.test(surf)) {
    return "TikTok";
  }
  if (/long-?form|long form/.test(surf)) return "YouTube";
  if (/\bshorts?\b/.test(surf) && !/reel|instagram/.test(surf)) return "YouTube";
  if (/story|reel|feed|carousel/.test(surf)) return "Instagram";

  const first =
    platform
      .split(/[,/&+]|(?:\s+and\s+)|(?:\s+[·•|]\s+)/i)
      .map((s) => s.trim())
      .find(Boolean) || platform;
  const chunk = first.toLowerCase();
  if (/tiktok/.test(chunk)) return "TikTok";
  if (/youtube|yt\b/.test(chunk)) return "YouTube";
  if (/telegram|t\.me/.test(chunk)) return "Telegram";
  if (/linked\s?in/.test(chunk)) return "LinkedIn";
  if (/instagram|\big\b|reel/.test(chunk)) return "Instagram";

  const full = platform.toLowerCase();
  if (/instagram/.test(full)) return "Instagram";
  if (/tiktok/.test(full)) return "TikTok";
  if (/youtube/.test(full)) return "YouTube";
  if (/telegram/.test(full)) return "Telegram";
  return first.replace(/\s*\(.*\)\s*/g, "").trim() || "Instagram";
}

function normalizeSurface(surface: string, platform: string): string {
  const s = `${surface} ${platform}`.toLowerCase();
  if (/stor(y|ies)/.test(s)) return "Story";
  if (/carousel|feed post|quote|still/.test(s)) return "Feed post";
  if (/long-?form|long form/.test(s)) return "Long-form";
  if (/\bshorts?\b/.test(s)) return "Short";
  if (/tiktok/.test(s) && !/reel|instagram/.test(surface.toLowerCase())) {
    return "TikTok";
  }
  if (/reel/.test(s)) return "Reel";
  const first = surface.split(/[,/]/)[0]?.trim();
  return first || "Reel";
}

function postsToRows(posts: PlatformPost[]): ScriptRow[] {
  return posts.map((p, i) => {
    const job = String(p.job || "reach").toLowerCase();
    const platform = normalizePlatform(p.platform || "", p.surface || "");
    const surface = normalizeSurface(p.surface || "", p.platform || "");
    return {
      id: `SCR-${String(1000 + posts.length - i).padStart(4, "0")}`,
      title: p.title || p.formatName || "Untitled",
      hook: p.hook,
      body: p.body,
      beats: bodyToBeats(p.body, p.filmingNotes),
      cta: p.cta,
      type: JOB_TYPE[job] || JOB_LABEL[job] || p.job || "Viral",
      job,
      status: "Ready to film" as const,
      length: estimateLength(surface, p.filmingNotes),
      platform,
      surface,
      formatName: p.formatName,
      coverText: p.coverText,
      filmingNotes: p.filmingNotes,
      thumbnailBrief:
        p.thumbnailBrief?.trim() ||
        [p.filmingNotes, p.coverText ? `Cover: ${p.coverText}` : ""]
          .filter(Boolean)
          .join(". ")
          .slice(0, 220),
    };
  });
}

function statusTone(status: string) {
  if (status === "Ready to film") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (status === "Filmed") return "bg-sky-500/15 text-sky-700 dark:text-sky-400";
  if (status === "Drafted") return "bg-amber-500/15 text-amber-800 dark:text-amber-400";
  return "bg-muted text-muted-foreground";
}

function PlatformGlyph({ platform }: { platform: string }) {
  const code = toPlatCode(platform);
  if (!code) {
    return (
      <span className="inline-grid size-[22px] shrink-0 place-items-center rounded-[7px] border border-border text-[9px] font-medium">
        {platform.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <span
      className="inline-grid size-[22px] shrink-0 place-items-center rounded-[7px] text-white [&_svg]:size-[13px]"
      style={{ background: PLAT_BG[code] }}
      title={platform}
    >
      {PLAT_GLYPH[code]}
    </span>
  );
}

function StatusPill({ value }: { value: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
        statusTone(value),
      )}
    >
      <i className="size-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {value}
    </span>
  );
}

function CheckBox({
  state,
  onClick,
  onDark,
}: {
  state: boolean | "mixed";
  onClick: () => void;
  onDark?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex size-4 items-center justify-center rounded border",
        onDark
          ? "border-background/40 text-background"
          : "border-border",
        state === true &&
          (onDark
            ? "border-background bg-background text-foreground"
            : "border-primary bg-primary text-primary-foreground"),
        state === "mixed" &&
          (onDark ? "border-background/60 bg-background/20" : "border-primary/50 bg-muted"),
      )}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label="Select"
    >
      {state === true ? <Check className="size-2.5" strokeWidth={3} /> : null}
      {state === "mixed" ? <Minus className="size-2.5" strokeWidth={3} /> : null}
    </button>
  );
}

function StratTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: string[][];
}) {
  if (!rows.length) return null;
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead>
          <tr className="bg-primary text-primary-foreground">
            {headers.map((h) => (
              <th
                key={h}
                className="px-3 py-2.5 text-[10px] font-medium tracking-[0.12em] uppercase"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border align-top">
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={cn(
                    "px-3 py-3 text-[13px] leading-relaxed",
                    j === 0 ? "font-medium" : "text-foreground/85",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionHead({
  n,
  title,
  desc,
}: {
  n?: string;
  title: string;
  desc?: string;
}) {
  return (
    <div className="mb-6 border-b border-border pb-4">
      <h2 className="report-title text-2xl tracking-tight md:text-3xl">
        {n ? (
          <span className="mr-3 font-sans text-[15px] font-bold tracking-normal md:text-lg">
            {n}
          </span>
        ) : null}
        {title}
      </h2>
      {desc ? (
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{desc}</p>
      ) : null}
    </div>
  );
}

function splitRuleLine(rule: string): { title: string; detail?: string } {
  const colon = rule.match(/^([^:]{3,56}):\s+(.+)$/);
  if (colon?.[1] && colon[2]) {
    return { title: colon[1].trim(), detail: colon[2].trim() };
  }
  const dash = rule.match(/^(.{3,56}?)\s+-\s+(.+)$/);
  if (dash?.[1] && dash[2] && dash[1].split(" ").length <= 8) {
    return { title: dash[1].trim(), detail: dash[2].trim() };
  }
  return { title: rule.trim() };
}

function repurposeSteps(text: string): string[] {
  const parts = text
    .split(/\s*(?:→|->|⇒|then|,?\s+then\s+)\s*/i)
    .map((s) => s.replace(/^[\d.)\s-]+/, "").trim())
    .filter((s) => s.length > 1);
  return parts.length >= 2 ? parts : [text.trim()];
}

function groupPlannerByDay(slots: ContentPlannerSlot[]) {
  const order: string[] = [];
  const map = new Map<string, ContentPlannerSlot[]>();
  for (const s of slots) {
    const key = s.day || "Anytime";
    if (!map.has(key)) {
      order.push(key);
      map.set(key, []);
    }
    map.get(key)!.push(s);
  }
  return order.map((day) => ({ day, slots: map.get(day)! }));
}

function menuByPart(menu: VideoMenuItem[]) {
  return ([1, 2, 3] as const).map((part) => ({
    part,
    ...MENU_PART_META[part],
    items: menu.filter((m) => m.part === part),
  }));
}

function ScriptsWorkspace({
  rows,
  form,
}: {
  rows: ScriptRow[];
  form: ViralScriptsInput;
}) {
  const [tab, setTab] = useState<"All" | string>("All");
  const [activeId, setActiveId] = useState(rows[0]?.id ?? "");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const platforms = useMemo(() => {
    const present = new Set(rows.map((r) => r.platform));
    const ordered: string[] = PLATFORM_ORDER.filter((p) => present.has(p));
    for (const p of present) {
      if (!ordered.includes(p)) ordered.push(p);
    }
    return ordered;
  }, [rows]);

  const types = useMemo(() => {
    const order = ["Viral", "Top funnel", "Middle funnel", "Desire"];
    const present = new Set(rows.map((r) => r.type));
    return [
      ...order.filter((t) => present.has(t)),
      ...Array.from(present).filter((t) => !order.includes(t)),
    ];
  }, [rows]);

  const tabKind = useMemo(() => {
    if (tab === "All") return "all" as const;
    if (platforms.includes(tab)) return "platform" as const;
    return "type" as const;
  }, [tab, platforms]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (tab === "All") return true;
      if (tabKind === "platform") return r.platform === tab;
      return r.type === tab;
    });
  }, [rows, tab, tabKind]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages);
  const slice = filtered.slice((cur - 1) * pageSize, cur * pageSize);
  const active =
    filtered.find((r) => r.id === activeId) ??
    filtered[0] ??
    rows[0] ??
    null;

  const allOn = slice.length > 0 && slice.every((r) => sel.has(r.id));
  const someOn = slice.some((r) => sel.has(r.id));

  const sendToEditing = () => {
    if (!active) return;
    const scriptContext = [
      `Title: ${active.title}`,
      `Platform: ${active.platform} / ${active.surface}`,
      `Format: ${active.formatName} (${active.job})`,
      "",
      `Hook: ${active.hook}`,
      "",
      "Body:",
      active.body,
      "",
      `CTA: ${active.cta}`,
      active.coverText ? `Cover text: ${active.coverText}` : "",
      active.filmingNotes ? `Film notes: ${active.filmingNotes}` : "",
      active.thumbnailBrief ? `Thumbnail: ${active.thumbnailBrief}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    saveEditingImport({
      label: active.title || active.hook.slice(0, 48) || "Script",
      businessName: form.businessName,
      niche: form.niche,
      platform: platformToEditing(active.platform, active.surface),
      scriptContext,
      sourcePostId: active.id,
      offer: form.offer,
      brandVoice: form.brandVoice,
      cta: active.cta || form.telegramCta,
    });
    window.location.href = "/tools/editing?importScripts=1";
  };

  const copyActive = async () => {
    if (!active) return;
    const text = [
      active.title,
      "",
      `Hook: ${active.hook}`,
      "",
      "Beats:",
      ...active.beats.map((b, i) => `${String(i + 1).padStart(2, "0")} ${b}`),
      "",
      `CTA: ${active.cta}`,
      active.filmingNotes ? `Film: ${active.filmingNotes}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const tabItems: { id: string; label: string; count: number }[] = [
    { id: "All", label: "All", count: rows.length },
    ...platforms.map((p) => ({
      id: p,
      label: p,
      count: rows.filter((r) => r.platform === p).length,
    })),
    ...types.map((t) => ({
      id: `type:${t}`,
      label: t,
      count: rows.filter((r) => r.type === t).length,
    })),
  ];

  const activeTabId =
    tab === "All"
      ? "All"
      : tabKind === "type"
        ? `type:${tab}`
        : tab;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {tabItems.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id.startsWith("type:") ? t.id.slice(5) : t.id);
              setPage(1);
            }}
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
              activeTabId === t.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="truncate">{t.label}</span>
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-px text-[10px] tabular-nums",
                activeTabId === t.id ? "bg-background/20" : "bg-muted",
              )}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-border">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="w-10 px-3 py-2.5">
                    <CheckBox
                      onDark
                      state={allOn ? true : someOn ? "mixed" : false}
                      onClick={() =>
                        setSel((s) => {
                          const n = new Set(s);
                          slice.forEach((r) =>
                            allOn ? n.delete(r.id) : n.add(r.id),
                          );
                          return n;
                        })
                      }
                    />
                  </th>
                  {["Script", "Type", "Platform", "Length", "Status"].map(
                    (h) => (
                      <th
                        key={h}
                        className={cn(
                          "px-3 py-2.5 text-[10px] font-medium tracking-[0.12em] uppercase",
                          h === "Length" && "text-right",
                        )}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {slice.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setActiveId(r.id)}
                    className={cn(
                      "cursor-pointer border-t border-border transition-colors",
                      activeId === r.id
                        ? "bg-muted/50 shadow-[inset_3px_0_0_0_var(--foreground)]"
                        : "hover:bg-muted/30",
                      sel.has(r.id) &&
                        activeId !== r.id &&
                        "bg-muted/20",
                    )}
                  >
                    <td className="px-3 py-3">
                      <CheckBox
                        state={sel.has(r.id)}
                        onClick={() =>
                          setSel((s) => {
                            const n = new Set(s);
                            n.has(r.id) ? n.delete(r.id) : n.add(r.id);
                            return n;
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium tracking-tight text-foreground">
                        {r.title}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {r.id}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] whitespace-nowrap">
                        {r.type}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <PlatformGlyph platform={r.platform} />
                        <span className="text-[13px]">
                          {r.platform}
                          {r.surface ? (
                            <span className="text-muted-foreground/70">
                              {" "}
                              · {r.surface}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-[12px] text-muted-foreground">
                      {r.length}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <StatusPill value={r.status} />
                    </td>
                  </tr>
                ))}
                {!slice.length ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-16 text-center text-sm text-muted-foreground"
                    >
                      No scripts in this tab.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
            <label className="inline-flex items-center gap-2">
              Rows per page
              <Dropdown
                ariaLabel="Rows per page"
                size="sm"
                value={String(pageSize)}
                onChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
                options={[5, 8, 12, 20].map((n) => ({
                  value: String(n),
                  label: String(n),
                }))}
                className="w-[72px]"
                triggerClassName="rounded-lg"
              />
            </label>
            <div className="flex items-center gap-2">
              <span>
                {filtered.length
                  ? `${(cur - 1) * pageSize + 1}-${Math.min(cur * pageSize, filtered.length)} of ${filtered.length}`
                  : "0 of 0"}
              </span>
              <button
                type="button"
                disabled={cur <= 1}
                className="rounded-md border border-border p-1 disabled:opacity-40"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                disabled={cur >= pages}
                className="rounded-md border border-border p-1 disabled:opacity-40"
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Detail panel */}
        <aside className="sticky top-20 flex max-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-xl border border-border bg-background print:hidden">
          {active ? (
            <>
              <GeneratedCover
                key={active.id}
                prompt={[
                  `Cinematic ${/long/i.test(active.surface) ? "widescreen YouTube" : "vertical short-form"} thumbnail for ${active.platform} ${active.surface}.`,
                  active.thumbnailBrief || active.filmingNotes,
                  `Mood for hook: ${active.hook.slice(0, 100)}.`,
                  "Photoreal, editorial lighting, no logos, no watermark, no unreadable text.",
                ]
                  .filter(Boolean)
                  .join(" ")}
                seed={hashSeed(active.id + active.hook)}
                layout={/long/i.test(active.surface) ? "landscape" : "portrait"}
                coverText={active.coverText}
                className={cn(
                  "w-full shrink-0",
                  /long/i.test(active.surface)
                    ? "aspect-[16/9] max-h-[180px]"
                    : "aspect-[3/4] max-h-[220px]",
                )}
              />
              <div className="border-b border-border px-5 py-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="font-mono tracking-wide">{active.id}</span>
                  <StatusPill value={active.status} />
                </div>
                <h3 className="mt-2 text-xl font-medium tracking-tight">
                  {active.title}
                </h3>
              </div>
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                <div>
                  <div className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
                    Hook
                  </div>
                  <div className="rounded-xl border-l-4 border-l-primary bg-primary px-4 py-3.5 text-[15px] font-medium leading-snug tracking-tight text-primary-foreground">
                    {active.hook}
                  </div>
                </div>
                {active.beats.length ? (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
                      Beats
                    </div>
                    <ol className="space-y-2">
                      {active.beats.map((b, i) => (
                        <li
                          key={`${i}-${b.slice(0, 24)}`}
                          className="flex gap-2.5 text-[13px] leading-relaxed text-foreground/85"
                        >
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
                <div>
                  <div className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
                    Call to action
                  </div>
                  <p className="text-[13px] leading-relaxed text-foreground">
                    {active.cta}
                  </p>
                </div>
                {active.filmingNotes ? (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
                      Film notes
                    </div>
                    <p className="text-[13px] leading-relaxed text-foreground/90">
                      {active.filmingNotes}
                    </p>
                  </div>
                ) : null}
                {active.thumbnailBrief ? (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
                      Thumbnail / setting
                    </div>
                    <p className="text-[13px] leading-relaxed text-foreground/90">
                      {active.thumbnailBrief}
                    </p>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px]">
                    {active.type}
                  </span>
                  <span className="rounded-md border border-border px-2 py-0.5 font-mono text-[11px]">
                    {active.length}
                  </span>
                  {active.coverText ? (
                    <span className="text-[11px] text-muted-foreground">
                      Cover: {active.coverText}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
                <button
                  type="button"
                  onClick={() => void copyActive()}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "rounded-lg font-normal",
                  )}
                >
                  <Copy className="size-3.5" />
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  disabled
                  title="Teleprompter arrives later"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "rounded-lg font-normal opacity-60",
                  )}
                >
                  <Lock className="size-3" />
                  Teleprompter
                </button>
                <button
                  type="button"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "rounded-lg font-normal",
                  )}
                  onClick={sendToEditing}
                >
                  <Clapperboard className="size-3.5" />
                  Send to Editing
                </button>
                <button
                  type="button"
                  className={cn(
                    buttonVariants({ size: "sm" }),
                    "ml-auto rounded-lg font-normal",
                  )}
                  onClick={() => void copyActive()}
                >
                  <Clapperboard className="size-3.5" />
                  Ready to film
                </button>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No script selected.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

type MainTab =
  | "scripts"
  | "start"
  | "audience"
  | "style"
  | "menu"
  | "planner"
  | "funnel"
  | "hooks"
  | "production"
  | "30day";

function StrategyDoc({
  tab,
  result,
}: {
  tab: Exclude<MainTab, "scripts">;
  result: ViralScriptsResult;
}) {
  const plannerDays = groupPlannerByDay(result.contentPlanner);
  const menuParts = menuByPart(result.videoMenu);

  if (tab === "start") {
    return (
      <div className="space-y-6">
        <SectionHead
          title="The Starting Point."
          desc={
            result.startingPoint.intro ||
            "What the public record already shows, before any format is chosen."
          }
        />
        <StratTable
          headers={["Fact", "What It Means For Content"]}
          rows={result.startingPoint.facts.map((f) => [f.fact, f.meaning])}
        />
        {result.startingPoint.voice ? (
          <div>
            <h3 className="text-sm font-medium">
              His Voice, In His Own Words
            </h3>
            <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-foreground/90">
              {result.startingPoint.voice}
            </p>
          </div>
        ) : null}
        {result.startingPoint.oneLiner.length || result.positioning ? (
          <section className="relative py-2">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              The one-line position
            </p>
            <div className="relative mt-5 border-l-2 border-primary pl-5 md:pl-7">
              <p
                aria-hidden
                className="pointer-events-none absolute -top-6 -left-1 select-none font-serif text-6xl leading-none text-foreground/10 md:text-7xl"
              >
                “
              </p>
              <p className="relative max-w-3xl text-[1.65rem] font-medium leading-[1.15] tracking-tight md:text-[2rem]">
                {result.positioning || result.startingPoint.oneLiner[0]}
              </p>
            </div>
            {result.startingPoint.oneLiner.filter(
              (line) => line !== result.positioning,
            ).length ? (
              <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                {result.startingPoint.oneLiner
                  .filter((line) => line !== result.positioning)
                  .map((line, i) => (
                    <li
                      key={`${i}-${line.slice(0, 24)}`}
                      className="border-t border-border pt-3"
                    >
                      <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
                        {line}
                      </p>
                    </li>
                  ))}
              </ul>
            ) : null}
          </section>
        ) : null}
      </div>
    );
  }

  if (tab === "audience") {
    return (
      <div className="space-y-6">
        <SectionHead
          n="01"
          title="Who Follows Them."
          desc={result.audience.intro}
        />
        <StratTable
          headers={["Segment", "What They Want", "What They Respond To"]}
          rows={result.audience.segments.map((s) => [
            s.segment,
            s.want,
            s.respondTo,
          ])}
        />
        {result.audience.discipline ? (
          <p className="text-sm text-muted-foreground">
            Message discipline: {result.audience.discipline}
          </p>
        ) : null}
      </div>
    );
  }

  if (tab === "style") {
    return (
      <div className="space-y-6">
        <SectionHead
          n="02"
          title="The Style Playbook."
          desc={result.stylePlaybook.intro}
        />
        <StratTable
          headers={["Reference", "Borrow", "Do Not Borrow"]}
          rows={result.stylePlaybook.references.map((r) => [
            r.reference,
            r.borrow,
            r.doNotBorrow,
          ])}
        />
        {result.stylePlaybook.synthesized.length ? (
          <section className="rounded-2xl border border-border bg-muted/25">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-3.5 md:px-6">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Synthesized style
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Rules to shoot and speak by - distilled from the references
                  above.
                </p>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {result.stylePlaybook.synthesized.length} rules
              </span>
            </div>
            <ol className="divide-y divide-border">
              {result.stylePlaybook.synthesized.map((line, i) => {
                const { title, detail } = splitRuleLine(line);
                return (
                  <li
                    key={`${i}-${line.slice(0, 24)}`}
                    className="flex gap-4 px-5 py-4 md:gap-5 md:px-6 md:py-5"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-[11px] tabular-nums">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 pt-1">
                      <p className="text-[15px] font-medium leading-snug tracking-tight">
                        {title}
                      </p>
                      {detail ? (
                        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                          {detail}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </div>
    );
  }

  if (tab === "menu") {
    return (
      <div className="space-y-12">
        {menuParts.map(({ part, title, desc, items }) =>
          items.length ? (
            <div key={part} className="space-y-5">
              <SectionHead n="03" title={title} desc={desc} />
              <ul className="divide-y divide-border border-y border-border">
                {items.map((f) => {
                  const tone = f.job ? jobTone(f.job) : null;
                  return (
                  <li key={f.id + f.name} className="py-5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-[13px] font-semibold">
                        {f.id} /
                      </span>
                      <h3 className="text-base font-medium md:text-lg">
                        {f.name}
                      </h3>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {f.duration ? (
                        <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium tracking-[0.12em] text-foreground/80 uppercase">
                          {f.duration}
                        </span>
                      ) : null}
                      {f.cadence ? (
                        <span className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                          {f.cadence}
                        </span>
                      ) : null}
                      {f.job && tone ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] uppercase ring-1 ring-inset",
                            tone.bg,
                            tone.text,
                            tone.ring,
                          )}
                        >
                          <i
                            className={cn("size-1.5 rounded-full", tone.dot)}
                            aria-hidden
                          />
                          {JOB_LABEL[f.job] ?? f.job}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-foreground/90">
                      {f.description}
                    </p>
                    {f.hookPattern ? (
                      <p className="mt-3 border-l-2 border-amber-500 pl-3 text-sm leading-relaxed">
                        <span className="font-medium tracking-wide text-amber-700 uppercase dark:text-amber-400">
                          Hook pattern
                        </span>
                        <span className="mt-1 block text-[15px] font-medium text-foreground">
                          “{f.hookPattern}”
                        </span>
                      </p>
                    ) : null}
                  </li>
                  );
                })}
              </ul>
            </div>
          ) : null,
        )}
      </div>
    );
  }

  if (tab === "planner") {
    return (
      <div className="space-y-6">
        <SectionHead
          n="04"
          title="The Weekly Cadence."
          desc="Content planner - one batch week across Instagram, TikTok, and YouTube."
        />
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                {["Day", "Platform", "Surface", "Format", "Job", "Hook"].map(
                  (h) => (
                    <th
                      key={h}
                      className="px-3 py-2.5 text-[10px] font-medium tracking-[0.12em] uppercase"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {plannerDays.flatMap(({ day, slots }) =>
                slots.map((s, i) => (
                  <tr
                    key={`${day}-${s.hook}-${i}`}
                    className="border-t border-border align-top"
                  >
                    <td className="px-3 py-3 font-medium">
                      {i === 0 ? day : ""}
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1.5">
                        <PlatformGlyph platform={s.platform} />
                        {s.platform}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {s.surface}
                    </td>
                    <td className="px-3 py-3">{s.formatName}</td>
                    <td className="px-3 py-3 text-muted-foreground">{s.job}</td>
                    <td className="px-3 py-3 text-[13px] leading-relaxed">
                      {s.hook}
                      {s.notes ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {s.notes}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === "funnel") {
    return (
      <div className="space-y-6">
        <SectionHead n="05" title="The Funnel." desc={result.funnel.intro} />
        <StratTable
          headers={["Layer", "Role", "CTA In Every Post"]}
          rows={result.funnel.layers.map((l) => [l.layer, l.role, l.cta])}
        />
      </div>
    );
  }

  if (tab === "hooks") {
    return (
      <div className="space-y-6">
        <SectionHead
          n="06"
          title="Hooks Worth Stealing."
          desc="First-line patterns. Adapt the blanks."
        />
        <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {result.starterHooks.map((h, i) => (
            <li
              key={h}
              className="flex gap-4 px-5 py-4 text-[15px] leading-relaxed"
            >
              <span className="font-mono text-[12px] text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{h}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (tab === "production") {
    const chain = result.production.repurposing
      ? repurposeSteps(result.production.repurposing)
      : [];

    return (
      <div className="space-y-10">
        <SectionHead
          n="07"
          title="Production, Repurposing, Metrics."
          desc="How you shoot, cut, post, and judge the week - without overthinking it."
        />

        {result.production.rules.length ? (
          <section>
            <div className="mb-4 flex items-end justify-between gap-3">
              <h3 className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Production rules
              </h3>
              <span className="font-mono text-[11px] text-muted-foreground">
                {result.production.rules.length} steps
              </span>
            </div>
            <ol className="relative space-y-0">
              {result.production.rules.map((r, i) => {
                const { title, detail } = splitRuleLine(r);
                const last = i === result.production.rules.length - 1;
                return (
                  <li key={r} className="relative flex gap-4 pb-6 last:pb-0">
                    {!last ? (
                      <span
                        aria-hidden
                        className="absolute top-8 bottom-0 left-[15px] w-px bg-border"
                      />
                    ) : null}
                    <span className="relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-[11px] font-medium tabular-nums">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 pt-1">
                      <p className="text-[15px] font-medium leading-snug tracking-tight">
                        {title}
                      </p>
                      {detail ? (
                        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                          {detail}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}

        {chain.length ? (
          <section>
            <h3 className="mb-4 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Repurposing chain
            </h3>
            <ol className="flex flex-col">
              {chain.map((step, i) => (
                <li key={`${i}-${step.slice(0, 24)}`} className="flex flex-col">
                  <div className="flex gap-3 rounded-xl border border-border bg-muted/25 px-4 py-3.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-[10px] tabular-nums text-muted-foreground">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <p className="pt-1 text-sm leading-relaxed text-foreground">
                      {step}
                    </p>
                  </div>
                  {i < chain.length - 1 ? (
                    <div className="flex justify-center py-1.5" aria-hidden>
                      <ArrowDown className="size-3.5 text-muted-foreground" />
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {result.production.metrics.length ? (
          <section>
            <h3 className="mb-4 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              What to watch
            </h3>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {result.production.metrics.map((m) => (
                <li
                  key={m.metric}
                  className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,1fr)] sm:gap-5 sm:px-5"
                >
                  <div>
                    <p className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase sm:hidden">
                      Metric
                    </p>
                    <p className="text-sm font-medium leading-snug">{m.metric}</p>
                  </div>
                  <div>
                    <p className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                      Tells you
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/85">
                      {m.tellsYou}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                      Healthy
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/85">
                      {m.healthy}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {result.production.guardrails.length ? (
          <section>
            <h3 className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              <ShieldAlert className="size-3.5" aria-hidden />
              Guardrails
            </h3>
            <ul className="space-y-2">
              {result.production.guardrails.map((g) => (
                <li
                  key={g}
                  className="flex gap-3 rounded-xl border border-border px-4 py-3.5"
                >
                  <Minus
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <p className="text-sm leading-relaxed text-foreground/90">{g}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {result.nextActions.length ? (
          <section>
            <div className="mb-4 flex items-end justify-between gap-3">
              <h3 className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Do this week
              </h3>
              <span className="font-mono text-[11px] text-muted-foreground">
                {result.nextActions.length} actions
              </span>
            </div>
            <ol className="space-y-2">
              {result.nextActions.map((a, i) => (
                <li
                  key={a}
                  className="flex gap-3 rounded-xl border border-border bg-background px-4 py-3.5"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-[10px] text-primary-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <p className="pt-1 text-sm leading-relaxed">{a}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHead
        title="The 30-Day Starter."
        desc="Four weeks. One format layer added per week."
      />
      <ol className="divide-y divide-border border-y border-border">
        {result.thirtyDayStarter.map((w) => (
          <li key={w.week} className="py-5">
            <p className="text-[15px]">
              <span className="font-semibold">{w.week} / </span>
              <span className="font-medium">{w.title}</span>
            </p>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {w.body}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ChapterCreating({
  label,
  status,
  error,
}: {
  label: string;
  status: ChapterStatus;
  error?: string;
}) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-6 py-16 text-center">
      {status === "error" ? (
        <>
          <p className="text-sm font-medium text-destructive">
            Could not create {label}
          </p>
          <p className="mt-2 max-w-md text-xs text-muted-foreground">
            {error || "Try regenerating this strategy."}
          </p>
        </>
      ) : (
        <>
          <LoaderCircle
            className="size-6 animate-spin text-muted-foreground"
            aria-hidden
          />
          <p className="mt-4 text-sm font-medium tracking-tight">
            Creating {label}...
          </p>
          <p className="mt-1.5 max-w-sm text-xs text-muted-foreground">
            Locked to your strategy spine so voice, CTA, and platforms stay
            consistent.
          </p>
        </>
      )}
    </div>
  );
}

export function ViralScriptsResults({
  form,
  result,
  chapters,
  chapterErrors,
}: {
  form: ViralScriptsInput;
  result: ViralScriptsResult;
  chapters?: Partial<Record<StrategyChapterId, ChapterStatus>>;
  chapterErrors?: Partial<Record<StrategyChapterId, string>>;
}) {
  const [mainTab, setMainTab] = useState<MainTab>("start");
  const rows = useMemo(
    () => postsToRows(result.platformPosts),
    [result.platformPosts],
  );
  const readyCount = rows.filter((r) => r.status === "Ready to film").length;

  const statusOf = (id: StrategyChapterId): ChapterStatus =>
    chapters?.[id] || "ready";

  const mainTabs: { id: MainTab; label: string; count?: number }[] = [
    { id: "start", label: "Starting Point" },
    { id: "audience", label: "01 Audience" },
    { id: "style", label: "02 Style" },
    { id: "menu", label: "03 Menu" },
    { id: "scripts", label: "Scripts", count: rows.length || undefined },
    { id: "planner", label: "04 Planner" },
    { id: "funnel", label: "05 Funnel" },
    { id: "hooks", label: "06 Hooks" },
    { id: "production", label: "07 Production" },
    { id: "30day" as const, label: "30-Day" },
  ];

  const activeLabel =
    mainTabs.find((t) => t.id === mainTab)?.label ?? "Starting Point";
  const activeStatus =
    mainTab === "scripts"
      ? statusOf("scripts")
      : statusOf(mainTab as StrategyChapterId);
  const sectionReady = activeStatus === "ready";

  return (
    <div className="research-report mx-auto w-full max-w-[1400px]">
      <div className="report-chrome mb-6 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <Link
            href="/tools/viral-scripts"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ← Back to form
          </Link>
          <h1 className="mt-3 text-3xl font-medium tracking-tight md:text-4xl">
            {activeLabel}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {rows.length
              ? `${rows.length} scripts for ${form.businessName} · ${readyCount} ready to film`
              : `Strategy for ${form.businessName}`}
            <span className="text-muted-foreground/70">
              {" "}
              · {form.niche}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViralScriptsReportActions businessName={form.businessName} />
        </div>
      </div>

      {result.platformPosts.length ? (
        <div className="report-chrome relative mb-6 overflow-hidden rounded-2xl border border-border print:hidden">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 70% 120% at 0% 0%, rgba(255,255,255,0.55), transparent 60%), linear-gradient(90deg, color-mix(in oklab, var(--muted) 35%, transparent), transparent)",
            }}
          />
          <div className="relative flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
                <Images className="size-3.5 opacity-70" aria-hidden />
                Clip content machine
              </p>
              <p className="text-base font-medium tracking-tight md:text-lg">
                Blast up to{" "}
                {Math.min(30, Math.max(6, result.platformPosts.length))} posts
                as sticky mid captions
              </p>
              <p className="max-w-xl text-sm text-muted-foreground">
                {form.contentGoal?.trim()
                  ? `Goal: ${form.contentGoal.trim()}`
                  : `Push ${form.businessName} toward the audience in ${form.niche}.`}{" "}
                Export a JSON blast pack (Viral + Competitor when available) for
                Clip Machine or external AI - multi-line centered captions over
                B-roll, not talking-head scripts.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {result.platformPosts.slice(0, 6).map((p, i) => (
                  <span
                    key={`${p.title}-${i}`}
                    className="max-w-[9.5rem] truncate rounded-full border border-black/8 bg-white/80 px-2.5 py-1 text-[11px] shadow-sm dark:border-white/10 dark:bg-white/10"
                    title={p.hook || p.title}
                  >
                    {(p.coverText || p.hook || p.title || `Post ${i + 1}`).slice(
                      0,
                      42,
                    )}
                  </span>
                ))}
                {result.platformPosts.length > 6 ? (
                  <span className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground">
                    +{result.platformPosts.length - 6} more
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 self-start sm:self-center">
              <button
                type="button"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "gap-2",
                )}
                onClick={() => {
                  const pack = buildClipBlastPack({
                    form,
                    result,
                    competitor: loadSessionCompetitorForBlast(),
                  });
                  downloadClipBlastPack(pack);
                }}
              >
                <Download className="size-4" aria-hidden />
                Export blast pack
              </button>
              <button
                type="button"
                className={cn(buttonVariants({ size: "lg" }), "gap-2")}
                onClick={() => {
                  const pack = buildClipBlastPack({
                    form,
                    result,
                    competitor: loadSessionCompetitorForBlast(),
                  });
                  saveClipGenImport(blastPackToClipGenImport(pack));
                  window.location.href = "/tools/clip-generator?import=1";
                }}
              >
                <GalleryVerticalEnd className="size-4" aria-hidden />
                Open clip machine
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mb-8 hidden border-b border-border pb-8 print:block">
        <p className="text-[11px] tracking-[0.28em] text-muted-foreground uppercase">
          Content Strategy / {new Date().getFullYear()}
        </p>
        <h1 className="report-title mt-3 text-4xl">
          {form.businessName}. A Strategy For The Operator.
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
          {result.summary}
        </p>
      </div>

      {/* Mobile section switcher */}
      <div className="report-chrome mb-4 print:hidden md:hidden">
        <Dropdown
          ariaLabel="Strategy section"
          value={mainTab}
          onChange={(v) => setMainTab(v as MainTab)}
          options={mainTabs.map((t) => ({
            value: t.id,
            label: t.count !== undefined ? `${t.label} (${t.count})` : t.label,
          }))}
          triggerClassName="rounded-lg"
        />
      </div>

      <div className="flex items-start gap-8 lg:gap-10">
        <aside className="report-chrome sticky top-20 hidden w-52 shrink-0 self-start print:hidden md:block lg:w-56">
          <p className="mb-3 px-2 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Strategy
          </p>
          <nav className="flex flex-col gap-0.5" aria-label="Strategy sections">
            {mainTabs.map((t) => {
              const active = mainTab === t.id;
              const st =
                t.id === "scripts"
                  ? statusOf("scripts")
                  : statusOf(t.id as StrategyChapterId);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMainTab(t.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span className={cn("truncate", active && "font-medium")}>
                    {t.label}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {st === "generating" || st === "pending" ? (
                      <LoaderCircle
                        className={cn(
                          "size-3.5 animate-spin",
                          active ? "text-primary-foreground/80" : "text-muted-foreground",
                        )}
                        aria-label="Creating"
                      />
                    ) : st === "ready" && t.count !== undefined ? (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-px text-[10px] tabular-nums",
                          active
                            ? "bg-background/20"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {t.count}
                      </span>
                    ) : st === "ready" ? (
                      <Check
                        className={cn(
                          "size-3.5",
                          active ? "text-primary-foreground/80" : "text-muted-foreground",
                        )}
                        aria-hidden
                      />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="report-body min-w-0 flex-1 pb-4">
          {!sectionReady ? (
            <ChapterCreating
              label={activeLabel}
              status={activeStatus}
              error={
                mainTab === "scripts"
                  ? chapterErrors?.scripts
                  : chapterErrors?.[mainTab as StrategyChapterId]
              }
            />
          ) : mainTab === "scripts" ? (
            rows.length ? (
              <ScriptsWorkspace rows={rows} form={form} />
            ) : (
              <ChapterCreating label="Scripts" status="generating" />
            )
          ) : (
            <div className="mx-auto max-w-4xl">
              <StrategyDoc tab={mainTab} result={result} />
            </div>
          )}
        </div>
      </div>

      <div className="mt-10 hidden space-y-16 print:block">
        <StrategyDoc tab="start" result={result} />
        <StrategyDoc tab="audience" result={result} />
        <StrategyDoc tab="style" result={result} />
        <StrategyDoc tab="menu" result={result} />
        <StrategyDoc tab="planner" result={result} />
        <StrategyDoc tab="funnel" result={result} />
        <StrategyDoc tab="hooks" result={result} />
        <StrategyDoc tab="production" result={result} />
        {result.thirtyDayStarter.length ? (
          <StrategyDoc tab="30day" result={result} />
        ) : null}
      </div>
    </div>
  );
}
