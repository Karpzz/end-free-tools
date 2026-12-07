"use client";

import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clapperboard,
  Film,
  Globe2,
  Lightbulb,
  ListChecks,
  MapPin,
  Play,
  Quote,
  Radar,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { CompetitorMark } from "@/components/competitor-mark";
import { CompetitorResearchReportActions } from "@/components/competitor-research-report-actions";
import {
  DonutChart,
  HorizontalBars,
  RankedMetricBars,
} from "@/components/competitor-research-report-charts";
import { PlatformChipRow } from "@/components/platform-chip";
import {
  bucketOwnMedia,
  type CompetitorResearchEvidence,
  type CompetitorResearchInput,
  type CompetitorResearchResult,
  type EvidenceMediaItem,
  type RecommendedAngle,
} from "@/lib/competitor-research";
import { cn } from "@/lib/utils";

const panel = "border border-border bg-muted/15 dark:bg-muted/10";

const FUNNEL_LABEL: Record<string, string> = {
  top: "Top of funnel",
  middle: "Mid funnel",
  bottom: "Bottom funnel",
};

const GEO_LABEL: Record<string, string> = {
  local: "Local",
  national: "National",
  international: "International",
};

const CHART_COLORS = [
  "#0d9488", // teal
  "#2563eb", // blue
  "#d97706", // amber
  "#e11d48", // rose
  "#059669", // emerald
  "#7c3aed", // violet (accent only)
];

const FUNNEL_COLORS: Record<string, string> = {
  "Top of funnel": "#2563eb",
  "Mid funnel": "#d97706",
  "Bottom funnel": "#059669",
};

const GEO_COLORS: Record<string, string> = {
  Local: "#059669",
  National: "#2563eb",
  International: "#d97706",
  Unspecified: "#78716c",
};

const COVER_GRADIENTS = [
  "linear-gradient(160deg, #134e4a 0%, #0d9488 45%, #99f6e4 100%)",
  "linear-gradient(160deg, #1e3a8a 0%, #2563eb 48%, #93c5fd 100%)",
  "linear-gradient(155deg, #14532d 0%, #059669 40%, #86efac 100%)",
  "linear-gradient(155deg, #7c2d12 0%, #d97706 45%, #fcd34d 100%)",
  "linear-gradient(160deg, #881337 0%, #e11d48 45%, #fda4af 100%)",
  "linear-gradient(160deg, #172554 0%, #1e40af 48%, #93c5fd 100%)",
];

function SectionIndex({ n }: { n: string }) {
  return (
    <span className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
      {n}
    </span>
  );
}

function countMap(items: string[]) {
  const map = new Map<string, number>();
  for (const item of items) {
    const key = item.trim();
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({
      label,
      value,
      color: CHART_COLORS[i % CHART_COLORS.length]!,
    }));
}

function formatCount(n: number | null | undefined) {
  if (n == null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return n.toLocaleString();
}

function scoreMedia(m: EvidenceMediaItem) {
  return (m.playCount ?? 0) + (m.likeCount ?? 0) * 8;
}

function hashSeed(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function firstCaptionLine(text: string | null | undefined): string | null {
  if (!text?.trim()) return null;
  const line = text.split(/\n/)[0]?.trim() || text.trim();
  return line.length > 140 ? `${line.slice(0, 139).trimEnd()}…` : line;
}

function remakeHook(m: EvidenceMediaItem): string {
  return (
    m.hookGuess?.trim() ||
    firstCaptionLine(m.caption) ||
    m.code
  );
}

function remakeBody(m: EvidenceMediaItem): string | null {
  if (m.visualBrief?.trim()) return m.visualBrief.trim();
  if (m.transcriptExcerpt?.trim()) return m.transcriptExcerpt.trim();
  if (m.caption?.trim()) {
    const rest = m.caption
      .split(/\n/)
      .slice(1)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (rest) return rest.slice(0, 180) + (rest.length > 180 ? "…" : "");
    return m.caption.replace(/\s+/g, " ").slice(0, 180);
  }
  return null;
}

export function CompetitorResearchResults({
  form,
  result,
  evidence,
}: {
  form: CompetitorResearchInput;
  result: CompetitorResearchResult;
  evidence?: CompetitorResearchEvidence | null;
}) {
  const platforms = (form.platforms ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const contentAngles = Array.from(
    new Set(result.competitors.flatMap((c) => c.contentAngles)),
  );

  const platformMix = countMap(
    result.competitors.flatMap((c) =>
      c.platformFocus.length ? c.platformFocus : ["Unspecified"],
    ),
  );

  const funnelMix = countMap(
    result.recommendedAngles.map((a) => FUNNEL_LABEL[a.funnel] ?? a.funnel),
  ).map((s) => ({
    ...s,
    color: FUNNEL_COLORS[s.label] ?? s.color,
  }));

  const geoMix = countMap(
    result.competitors.map((c) => GEO_LABEL[c.geoScope ?? ""] ?? "Unspecified"),
  ).map((s) => ({
    ...s,
    color: GEO_COLORS[s.label] ?? s.color,
  }));

  const strengthCount = result.competitors.reduce(
    (n, c) => n + c.strengths.length,
    0,
  );
  const weaknessCount = result.competitors.reduce(
    (n, c) => n + c.weaknesses.length,
    0,
  );

  const mediaBuckets = useMemo(() => {
    if (!evidence?.ownMedia?.length) return null;
    return bucketOwnMedia(evidence.ownMedia);
  }, [evidence]);

  const engagementRows = useMemo(() => {
    if (!evidence?.ownMedia?.length) return [];
    return [...evidence.ownMedia]
      .filter((m) => m.playCount != null || m.likeCount != null)
      .sort((a, b) => scoreMedia(b) - scoreMedia(a))
      .slice(0, 8)
      .map((m, i, arr) => ({
        label:
          (m.caption || m.code).replace(/\s+/g, " ").slice(0, 42) +
          ((m.caption || m.code).length > 42 ? "…" : ""),
        value: m.playCount ?? m.likeCount ?? 0,
        tone:
          i < 2
            ? ("good" as const)
            : i >= arr.length - 2
              ? ("bad" as const)
              : ("neutral" as const),
      }));
  }, [evidence]);

  const stats = [
    {
      value: String(result.competitors.length),
      label: "Competitors",
      icon: Users,
    },
    {
      value: String(result.marketGaps.length),
      label: "Market gaps",
      icon: Target,
    },
    {
      value: String(result.recommendedAngles.length),
      label: "Publish angles",
      icon: Quote,
    },
    {
      value: evidence?.ownMedia?.length
        ? String(evidence.ownMedia.length)
        : String(result.contentPillars.length || platforms.length || "—"),
      label: evidence?.ownMedia?.length ? "Posts analyzed" : "Pillars",
      icon: Radar,
    },
  ] as const;

  const generatedAt = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const nav = [
    ["plan", "00 Plan"],
    ["analytics", "01 Analytics"],
    ["performance", "02 Your posts"],
    ["competitors", "03 Competitors"],
    ["patterns", "04 Patterns"],
    ["gaps", "05 Gaps"],
    ["pillars", "06 Pillars"],
    ["weekly", "07 Weekly"],
    ["publish", "08 Angles"],
    ["film", "09 Film"],
  ] as const;

  return (
    <div className="research-report mx-auto w-full max-w-4xl">
      <div className="report-print-masthead mb-8 hidden border-b border-border pb-5 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-medium tracking-[0.28em] text-muted-foreground uppercase">
              END Free Tools
            </p>
            <p className="mt-1 text-sm tracking-tight text-foreground">
              Competitor research + content strategy
            </p>
          </div>
          <p className="text-right text-[11px] text-muted-foreground">
            {generatedAt}
            <br />
            Confidential · for {form.businessName}
          </p>
        </div>
      </div>

      <div className="relative overflow-hidden border-b border-border pb-10">
        <div className="relative space-y-6">
          <div className="report-chrome flex flex-wrap items-center justify-between gap-3 print:hidden">
            <Link
              href="/tools/competitor-research"
              className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              ← Back to form
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Live
                </span>
                plan
              </span>
              <CompetitorResearchReportActions
                businessName={form.businessName}
              />
            </div>
          </div>

          <div className="report-hero max-w-3xl space-y-4">
            <p className="inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.22em] text-muted-foreground uppercase print:hidden">
              <Clapperboard className="size-3.5" aria-hidden />
              30-day content operating plan
            </p>
            <h1 className="report-title text-4xl tracking-tight md:text-5xl lg:text-[3.25rem]">
              {form.businessName}
            </h1>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground md:text-base">
              <span className="inline-flex items-center gap-1.5">
                <Target className="size-3.5 shrink-0" aria-hidden />
                {form.niche}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                {form.location}
              </span>
            </div>
            {form.website ? (
              <a
                href={form.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-foreground underline-offset-4 hover:underline"
              >
                <Globe2 className="size-3.5 opacity-70" aria-hidden />
                {form.website.replace(/^https?:\/\//, "")}
                <ArrowUpRight className="size-3.5 opacity-60" />
              </a>
            ) : null}
            {form.socialLinks ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {(
                  [
                    ["Instagram", form.socialLinks.instagram],
                    ["TikTok", form.socialLinks.tiktok],
                    ["YouTube", form.socialLinks.youtube],
                    ["X", form.socialLinks.x],
                    ["LinkedIn", form.socialLinks.linkedin],
                    ["Telegram", form.socialLinks.telegram],
                  ] as const
                )
                  .filter(([, url]) => url?.trim())
                  .map(([label, url]) => (
                    <a
                      key={label}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      {label}
                      <ArrowUpRight className="size-3 opacity-60" />
                    </a>
                  ))}
              </div>
            ) : null}
          </div>

          <dl className="report-stats grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border dark:bg-white/[0.06] sm:grid-cols-4">
            {stats.map((s) => (
              <div
                key={s.label}
                className="bg-background px-4 py-5 dark:bg-background"
              >
                <dt className="flex items-center gap-1.5 text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                  <s.icon className="size-3.5 print:hidden" aria-hidden />
                  {s.label}
                </dt>
                <dd className="mt-2 text-3xl tracking-tight tabular-nums md:text-4xl">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <section className="report-brief border-b border-border py-8 md:py-10">
        <p className="inline-flex items-center gap-2 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          <Lightbulb className="size-3.5 print:hidden" aria-hidden />
          Executive brief
        </p>
        <div className="mt-4 max-w-3xl space-y-4">
          {result.summary
            .split(/\n\s*\n/)
            .map((para) => para.trim())
            .filter(Boolean)
            .map((para) => (
              <p
                key={para.slice(0, 48)}
                className="text-base leading-relaxed text-foreground md:text-[17px] md:leading-relaxed"
              >
                {para}
              </p>
            ))}
        </div>
      </section>

      <nav
        aria-label="Report sections"
        className="report-chrome sticky top-14 z-20 -mx-1 mt-6 mb-10 overflow-x-auto border-y border-border bg-background/90 px-1 py-3 backdrop-blur-md print:hidden"
      >
        <ul className="flex min-w-max gap-1">
          {nav.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="block rounded-full px-3 py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="report-body space-y-16 pb-4 md:space-y-20">
        <section
          id="plan"
          className="report-section scroll-mt-28 space-y-5 print-break-inside-avoid"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <SectionIndex n="00" />
              <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                How to use this plan
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              One pass to orient. Then work from weekly plan → angles → film.
            </p>
          </div>

          <div className={cn(panel, "overflow-hidden")}>
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border px-5 py-5 md:px-7">
              <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                Treat this like a shoot brief, not a deck. Read once. Mark the
                gap you can own. Film from the angles list.
              </p>
              <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                3 moves · ~20 min
              </p>
            </div>
            <ol className="divide-y divide-border">
              {(
                [
                  {
                    n: "01",
                    title: "Map the field",
                    d: "Who owns which lane. Note the gap nobody is filming.",
                    href: "#competitors",
                    accent: "#0d9488",
                  },
                  {
                    n: "02",
                    title: "Study your proof",
                    d: "Best / weak / latest — keep the structure, drop the noise.",
                    href: "#performance",
                    accent: "#2563eb",
                  },
                  {
                    n: "03",
                    title: "Ship the week",
                    d: "Weekly slots first. Film the angles. Close the next actions.",
                    href: "#weekly",
                    accent: "#d97706",
                  },
                ] as const
              ).map((step) => (
                <li key={step.n}>
                  <a
                    href={step.href}
                    className="group grid gap-3 px-5 py-5 transition-colors hover:bg-muted/30 md:grid-cols-[3.5rem_minmax(0,14rem)_1fr_auto] md:items-baseline md:gap-6 md:px-7 md:py-6"
                  >
                    <span
                      className="font-mono text-sm tabular-nums tracking-tight"
                      style={{ color: step.accent }}
                    >
                      {step.n}
                    </span>
                    <span className="text-lg tracking-tight text-foreground md:text-xl">
                      {step.title}
                    </span>
                    <span className="text-sm leading-relaxed text-muted-foreground md:pt-1">
                      {step.d}
                    </span>
                    <ArrowUpRight className="hidden size-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground md:mt-1.5 md:block" />
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="analytics"
          className="report-section scroll-mt-28 space-y-5 print-break-inside-avoid"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <SectionIndex n="01" />
              <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                Market analytics
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Snapshot of rival mix, funnel coverage, and openings.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={cn(panel, "p-5 md:p-6")}>
              <HorizontalBars
                title="Platform presence across rivals"
                slices={platformMix}
              />
            </div>
            <div className={cn(panel, "p-5 md:p-6")}>
              <DonutChart
                title="Publish angles by funnel"
                slices={funnelMix}
                legend="bottom"
              />
            </div>
            <div className={cn(panel, "p-5 md:p-6")}>
              <DonutChart
                title="Competitor geo mix"
                slices={geoMix}
                legend="bottom"
              />
            </div>
            {engagementRows.length ? (
              <div className={cn(panel, "p-5 md:p-6")}>
                <RankedMetricBars
                  title={`Your post plays${evidence?.sourceLabel ? ` · ${evidence.sourceLabel}` : ""}`}
                  rows={engagementRows}
                  formatValue={formatCount}
                />
              </div>
            ) : (
              <div className={cn(panel, "p-5 md:p-6")}>
                <HorizontalBars
                  title="Content angles seen in rivals"
                  slices={countMap(contentAngles).slice(0, 6)}
                />
              </div>
            )}
          </div>

          <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border dark:bg-white/[0.06] sm:grid-cols-3">
            <InsightStat
              label="Strength signals"
              value={strengthCount}
              hint="Across mapped rivals"
            />
            <InsightStat
              label="Weakness openings"
              value={weaknessCount}
              hint="Exploit in creative"
            />
            <InsightStat
              label="Unique angle themes"
              value={contentAngles.length}
              hint="Seen in competitor creative"
            />
          </div>
        </section>

        {mediaBuckets ? (
          <section
            id="performance"
            className="report-section scroll-mt-28 space-y-8"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <SectionIndex n="02" />
                <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                  Your posts — proof board
                </h2>
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Best, weakest, and latest from{" "}
                {evidence?.sourceLabel || "your Instagram"} — use this to brief
                film & angles.
              </p>
            </div>

            <MediaBucket
              title="Best performing"
              icon={TrendingUp}
              tone="good"
              items={mediaBuckets.best}
              empty="No scored posts yet."
            />
            <MediaBucket
              title="Weakest / avoid repeating"
              icon={TrendingDown}
              tone="bad"
              items={mediaBuckets.worst}
              empty="No low performers tagged."
            />
            <MediaBucket
              title="Latest posts · by date (pins excluded)"
              icon={Film}
              tone="neutral"
              items={mediaBuckets.latest}
              empty="No recent posts."
            />
          </section>
        ) : null}

        <section
          id="competitors"
          className="report-section report-section-break scroll-mt-28 space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <SectionIndex n="03" />
              <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                Likely competitors
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Ten accounts to watch — who they are, where they win, where they
              leak.
            </p>
          </div>

          <ul className="space-y-4">
            {result.competitors.slice(0, 10).map((c, i) => (
              <li
                key={`${c.name}-${i}`}
                className={cn(panel, "print-break-inside-avoid overflow-hidden")}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 md:px-7">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <CompetitorMark
                      name={c.name}
                      website={c.website}
                      imageUrl={c.imageUrl}
                      instagramHandle={c.instagramHandle}
                    />
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-baseline gap-3">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <h3 className="text-xl tracking-tight md:text-2xl">
                          {c.name}
                        </h3>
                        {c.geoScope ? (
                          <span className="rounded-full border border-border px-2 py-0.5 text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
                            {GEO_LABEL[c.geoScope] ?? c.geoScope}
                          </span>
                        ) : null}
                      </div>
                      {c.instagramHandle ? (
                        <a
                          href={
                            c.profileUrl ||
                            `https://www.instagram.com/${c.instagramHandle}/`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                          @{c.instagramHandle}
                          <ArrowUpRight className="size-3.5" />
                        </a>
                      ) : c.website ? (
                        <a
                          href={c.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                          {c.website.replace(/^https?:\/\//, "")}
                          <ArrowUpRight className="size-3.5" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <PlatformChipRow platforms={c.platformFocus} />
                </div>

                <div className="grid md:grid-cols-3">
                  <div className="space-y-3 border-b border-border border-l-2 border-l-emerald-500/70 px-5 py-5 md:border-r md:border-b-0 md:px-7">
                    <p className="flex items-center gap-2 text-[11px] tracking-[0.16em] text-emerald-700 uppercase dark:text-emerald-400">
                      <Check className="size-3.5" />
                      Strengths
                    </p>
                    <ul className="space-y-2.5">
                      {c.strengths.map((item) => (
                        <li
                          key={item}
                          className="text-sm leading-relaxed text-emerald-950/80 dark:text-emerald-50/85"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-3 border-b border-border border-l-2 border-l-rose-500/70 px-5 py-5 md:border-r md:border-b-0 md:px-7">
                    <p className="text-[11px] tracking-[0.16em] text-rose-700 uppercase dark:text-rose-400">
                      Weaknesses
                    </p>
                    <ul className="space-y-2.5">
                      {c.weaknesses.map((item) => (
                        <li
                          key={item}
                          className="text-sm leading-relaxed text-rose-950/75 dark:text-rose-50/75"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-3 border-l-2 border-l-sky-500/70 px-5 py-5 md:px-7">
                    <p className="text-[11px] tracking-[0.16em] text-sky-700 uppercase dark:text-sky-400">
                      Content angles
                    </p>
                    <ul className="space-y-2.5">
                      {c.contentAngles.map((item) => (
                        <li
                          key={item}
                          className="text-sm leading-relaxed text-sky-950/80 dark:text-sky-50/85"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {result.patternInsights.length ? (
          <section
            id="patterns"
            className="report-section scroll-mt-28 space-y-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <SectionIndex n="04" />
                <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                  Winning patterns
                </h2>
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Steal the structure — not the words. Each card is a reusable
                play.
              </p>
            </div>
            <ul className="space-y-4">
              {result.patternInsights.map((p, i) => (
                <li
                  key={p.pattern}
                  className={cn(
                    panel,
                    "print-break-inside-avoid relative overflow-hidden",
                  )}
                >
                  <div
                    className="h-1.5 w-full"
                    style={{
                      background:
                        COVER_GRADIENTS[i % COVER_GRADIENTS.length],
                    }}
                  />
                  <div className="space-y-4 px-5 pt-5 pb-5 md:px-6">
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        PATTERN {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="rounded-full border border-border px-2 py-0.5 text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
                        Reuse
                      </span>
                    </div>
                    <h3 className="text-xl tracking-tight md:text-2xl">
                      {p.pattern}
                    </h3>
                    <div>
                      <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                        Why it works
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        {p.evidence}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-emerald-500/25 bg-emerald-500/5 px-5 py-4 md:px-6">
                    <p className="text-[11px] tracking-[0.14em] text-emerald-700 uppercase dark:text-emerald-400">
                      Do this
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                      {p.howToUse}
                    </p>
                    {form.socialLinks?.telegram?.trim() ? (
                      <ul className="mt-3 space-y-1 text-xs leading-relaxed text-emerald-900/80 dark:text-emerald-200/80">
                        <li>Hook = caption first line</li>
                        <li>Title Shorts with that hook</li>
                        <li>Bio + caption CTA → Telegram only</li>
                      </ul>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section id="gaps" className="report-section scroll-mt-28 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <SectionIndex n="05" />
              <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                Market gaps
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Openings you can own before they do.
            </p>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {result.marketGaps.map((gap, i) => (
              <li
                key={gap}
                className={cn(
                  panel,
                  "print-break-inside-avoid relative overflow-hidden border-l-2 border-l-emerald-500/70 px-5 py-6 md:px-6",
                )}
              >
                <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground">
                  GAP {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-3 text-base leading-relaxed text-foreground md:text-[17px]">
                  {gap}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {result.contentPillars.length ? (
          <section
            id="pillars"
            className="report-section scroll-mt-28 space-y-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <SectionIndex n="06" />
                <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                  Content pillars
                </h2>
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Repeatable lanes for this business, not one-off ideas.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {result.contentPillars.map((pillar, i) => (
                <a
                  key={`pillar-jump-${pillar.name}`}
                  href={`#pillar-${i + 1}`}
                  className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                >
                  <span className="font-mono text-[10px] tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {pillar.name}
                </a>
              ))}
            </div>

            <ul className="space-y-4">
              {result.contentPillars.map((pillar, i) => (
                <li
                  key={pillar.name}
                  id={`pillar-${i + 1}`}
                  className={cn(
                    panel,
                    "print-break-inside-avoid scroll-mt-28 overflow-hidden",
                  )}
                >
                  <div className="grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                    <div className="relative space-y-4 border-b border-border px-5 py-6 md:border-r md:border-b-0 md:px-7 md:py-7">
                      <div
                        className="absolute inset-y-0 left-0 w-1"
                        style={{
                          background:
                            COVER_GRADIENTS[i % COVER_GRADIENTS.length],
                        }}
                        aria-hidden
                      />
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                          Pillar {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="rounded-full border border-border px-2 py-0.5 text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
                          {pillar.exampleTopics.length} topic
                          {pillar.exampleTopics.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <h3 className="text-2xl tracking-tight md:text-3xl">
                        {pillar.name}
                      </h3>
                      <div>
                        <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                          Purpose
                        </p>
                        <p className="mt-2 text-sm leading-relaxed text-foreground/90 md:text-[15px]">
                          {pillar.purpose}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 px-5 py-6 md:px-7 md:py-7">
                      <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                        Example topics to film
                      </p>
                      <ol className="divide-y divide-border border border-border">
                        {pillar.exampleTopics.map((t, ti) => (
                          <li
                            key={t}
                            className="flex gap-3 px-4 py-3 text-sm leading-relaxed"
                          >
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {String(ti + 1).padStart(2, "0")}
                            </span>
                            <span className="text-foreground/90">{t}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {result.weeklyPlan.length ? (
          <section
            id="weekly"
            className="report-section scroll-mt-28 space-y-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <SectionIndex n="07" />
                <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                  Weekly plan
                </h2>
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                {result.recommendedCadence
                  ? `Built for ${result.recommendedCadence}.`
                  : "Cadence sized to this business."}
              </p>
            </div>
            {result.recommendedCadence || result.cadenceRationale ? (
              <div className={cn(panel, "px-5 py-5 md:px-7")}>
                {result.recommendedCadence ? (
                  <p className="text-lg tracking-tight text-foreground">
                    {result.recommendedCadence}
                  </p>
                ) : null}
                {result.cadenceRationale ? (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {result.cadenceRationale}
                  </p>
                ) : null}
              </div>
            ) : null}
            <ol className="divide-y divide-border border border-border">
              {result.weeklyPlan.map((item, i) => (
                <li
                  key={`${item.slot}-${item.angleHint}`}
                  className="grid gap-2 px-5 py-4 md:grid-cols-[7rem_1fr] md:gap-6 md:px-7 md:py-5"
                >
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CalendarDays className="size-3.5 shrink-0 print:hidden" />
                    <span className="font-mono text-[12px]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span>{item.slot}</span>
                  </div>
                  <div>
                    <p className="text-[15px] leading-relaxed text-foreground">
                      {item.angleHint}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.pillar} · {item.format}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section
          id="publish"
          className="report-section report-section-break scroll-mt-28 space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <SectionIndex n="08" />
              <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                Angles to publish
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Storyboard-ready covers + filmable hooks mapped to funnel stage.
            </p>
          </div>

          <ul className="space-y-4">
            {result.recommendedAngles.map((a, i) => (
              <li key={`${a.title}-${a.hook}`}>
                <AngleCard angle={a} index={i} />
              </li>
            ))}
          </ul>
        </section>

        {(result.filmingNotes.length ||
          result.nextActions.length ||
          mediaBuckets) && (
          <section
            id="film"
            className="report-section scroll-mt-28 space-y-8"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <SectionIndex n="09" />
                <h2 className="mt-1 text-2xl tracking-tight md:text-3xl">
                  Film & next moves
                </h2>
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Production notes grounded in what already worked — plus this
                week&apos;s checklist.
              </p>
            </div>

            {mediaBuckets?.best.length ? (
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                  <Play className="size-3.5 print:hidden" />
                  Remake from your winners
                </p>
                <ul className="grid gap-3 sm:grid-cols-3">
                  {mediaBuckets.best.map((m) => {
                    const hook = remakeHook(m);
                    const body = remakeBody(m);
                    return (
                      <li
                        key={`film-${m.code}`}
                        className={cn(panel, "overflow-hidden")}
                      >
                        <MediaThumb media={m} />
                        <div className="space-y-2 px-4 py-3">
                          <p className="text-sm leading-snug text-foreground">
                            Hook: “{hook}”
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Format ·{" "}
                            {m.formatGuess ||
                              (m.kind === "reel" ? "Reel / Short" : "Post")}
                          </p>
                          {body ? (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {body}
                            </p>
                          ) : null}
                          <a
                            href={m.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                          >
                            Open post
                            <ArrowUpRight className="size-3" />
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {result.filmingNotes.length ? (
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                  <Film className="size-3.5 print:hidden" />
                  Filming notes
                </p>
                <ul className="space-y-2">
                  {result.filmingNotes.map((note) => (
                    <li
                      key={note}
                      className={cn(panel, "px-5 py-4 text-sm leading-relaxed")}
                    >
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.nextActions.length ? (
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                  <ListChecks className="size-3.5 print:hidden" />
                  Next actions
                </p>
                <ol className="divide-y divide-border border border-border">
                  {result.nextActions.map((action, i) => (
                    <li
                      key={action}
                      className="flex gap-4 px-5 py-4 text-sm leading-relaxed md:px-7"
                    >
                      <span className="font-mono text-[12px] text-muted-foreground">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span>{action}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            {result.recommendedAngles.length ? (
              <ExamplePostsBlock
                angles={result.recommendedAngles.slice(0, 3)}
                telegramUrl={form.socialLinks?.telegram?.trim() || null}
                businessName={form.businessName}
              />
            ) : null}
          </section>
        )}
      </div>

      <div className="report-print-footer mt-12 hidden border-t border-border pt-4 print:block">
        <div className="flex items-center justify-between gap-4 text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
          <span>END Software · Free Tools</span>
          <span>Content strategy</span>
          <span>{form.businessName}</span>
        </div>
      </div>
    </div>
  );
}

function InsightStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint: string;
}) {
  return (
    <div className="bg-background px-5 py-5 dark:bg-background">
      <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-2 text-3xl tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function formatTakenAt(takenAt: number | null | undefined) {
  if (!takenAt || takenAt <= 0) return null;
  try {
    return new Date(takenAt * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

function MediaBucket({
  title,
  icon: Icon,
  tone,
  items,
  empty,
}: {
  title: string;
  icon: typeof TrendingUp;
  tone: "good" | "bad" | "neutral";
  items: EvidenceMediaItem[];
  empty: string;
}) {
  return (
    <div className="space-y-3">
      <p
        className={cn(
          "inline-flex items-center gap-2 text-[11px] tracking-[0.16em] uppercase",
          tone === "good" && "text-emerald-700 dark:text-emerald-400",
          tone === "bad" && "text-rose-700 dark:text-rose-400",
          tone === "neutral" && "text-muted-foreground",
        )}
      >
        <Icon className="size-3.5 print:hidden" />
        {title}
      </p>
      {items.length ? (
        <ul className="grid gap-3 sm:grid-cols-3">
          {items.map((m) => {
            const when = formatTakenAt(m.takenAt);
            return (
              <li
                key={`${tone}-${m.code}`}
                className={cn(panel, "overflow-hidden")}
              >
                <MediaThumb media={m} />
                <div className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {tone === "neutral" && when ? (
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {when}
                      </span>
                    ) : (
                      <>
                        <span className="font-mono tabular-nums text-sky-600 dark:text-sky-400">
                          {formatCount(m.playCount)}{" "}
                          <span className="font-sans tracking-wide">plays</span>
                        </span>
                        <span className="text-muted-foreground/40">·</span>
                        <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {formatCount(m.likeCount)}{" "}
                          <span className="font-sans tracking-wide">likes</span>
                        </span>
                      </>
                    )}
                  </div>
                  <p className="line-clamp-3 text-sm leading-snug text-foreground/90">
                    {firstCaptionLine(m.caption) ||
                      m.hookGuess ||
                      m.caption ||
                      m.code}
                  </p>
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Open post
                    <ArrowUpRight className="size-3" />
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}

function MediaThumb({ media }: { media: EvidenceMediaItem }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative aspect-[4/5] overflow-hidden bg-muted">
      {media.thumbUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={media.thumbUrl}
          alt=""
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="flex size-full items-end p-4 text-white"
          style={{
            background:
              COVER_GRADIENTS[hashSeed(media.code) % COVER_GRADIENTS.length],
          }}
        >
          <p className="line-clamp-4 text-sm leading-snug">
            {media.caption || media.code}
          </p>
        </div>
      )}
      {(media.videoUrl || media.kind === "reel") && (
        <span className="absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
          <Play className="size-3.5 fill-current" />
        </span>
      )}
    </div>
  );
}

function GeneratedCover({
  prompt,
  seed,
  layout,
  gradient,
  className,
}: {
  prompt: string;
  seed: number;
  layout: "portrait" | "landscape";
  gradient: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "fail">(
    "idle",
  );

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setSrc(null);
    void (async () => {
      try {
        const res = await fetch("/api/storyboard-cover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, seed, layout }),
        });
        const data = (await res.json().catch(() => null)) as {
          src?: string;
        } | null;
        if (cancelled) return;
        if (res.ok && data?.src) {
          setSrc(data.src);
          setStatus("ready");
        } else {
          setStatus("fail");
        }
      } catch {
        if (!cancelled) setStatus("fail");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [prompt, seed, layout]);

  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <div className="absolute inset-0" style={{ background: gradient }} />
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      {status === "loading" ? (
        <div className="absolute inset-0 flex items-end bg-black/25 p-3">
          <p className="text-[10px] tracking-[0.14em] text-white/80 uppercase">
            Generating cover…
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ExamplePostsBlock({
  angles,
  telegramUrl,
  businessName,
}: {
  angles: RecommendedAngle[];
  telegramUrl: string | null;
  businessName: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          <Clapperboard className="size-3.5 print:hidden" />
          Example posts to ship
        </p>
        <p className="text-xs text-muted-foreground">
          Hook as caption line 1 · Shorts titled with the hook
          {telegramUrl ? " · CTA → Telegram" : ""}
        </p>
      </div>
      <ul className="space-y-4">
        {angles.map((angle, i) => (
          <li key={`example-${angle.title}-${i}`}>
            <ExamplePostCard
              angle={angle}
              index={i}
              telegramUrl={telegramUrl}
              businessName={businessName}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExamplePostCard({
  angle,
  index,
  telegramUrl,
  businessName,
}: {
  angle: RecommendedAngle;
  index: number;
  telegramUrl: string | null;
  businessName: string;
}) {
  const seed = hashSeed(`example-${angle.title}-${angle.hook}`);
  const gradient = COVER_GRADIENTS[seed % COVER_GRADIENTS.length]!;
  const hook = angle.hook.trim();
  const shortsTitle = `Shorts: ${hook}`;
  const caption = [
    hook,
    "",
    angle.cta?.trim() || null,
    telegramUrl
      ? `Full breakdown in Telegram → ${telegramUrl.replace(/^https?:\/\//, "")}`
      : null,
  ]
    .filter((line) => line !== null)
    .join("\n");
  const script = [
    `Cold open: say “${hook}” on frame one.`,
    angle.why,
    telegramUrl
      ? `End card / spoken CTA: join the Telegram — not another social.`
      : angle.cta
        ? `CTA: ${angle.cta}`
        : null,
  ]
    .filter(Boolean)
    .join(" ");

  const coverPrompt = [
    `Cinematic vertical short-form thumbnail for ${businessName}.`,
    `Format: ${angle.format || "shorts"}.`,
    `Mood for hook: ${hook.slice(0, 100)}.`,
    "No text, no logos, no watermark, photoreal editorial lighting.",
  ].join(" ");

  const viralHref = `/tools/viral-scripts?hook=${encodeURIComponent(hook)}&title=${encodeURIComponent(shortsTitle)}`;

  return (
    <article className={cn(panel, "print-break-inside-avoid overflow-hidden")}>
      <div className="grid md:grid-cols-[minmax(0,220px)_1fr]">
        <GeneratedCover
          prompt={coverPrompt}
          seed={seed}
          layout="portrait"
          gradient={gradient}
          className="aspect-[3/4] max-h-[280px] md:aspect-auto md:min-h-full md:max-h-none"
        />
        <div className="space-y-4 px-5 py-5 md:px-7 md:py-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-muted-foreground">
              POST {String(index + 1).padStart(2, "0")}
            </span>
            {angle.format ? (
              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
                {angle.format}
              </span>
            ) : null}
          </div>
          <div>
            <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              Title
            </p>
            <h3 className="mt-1 text-lg tracking-tight text-foreground md:text-xl">
              {shortsTitle}
            </h3>
          </div>
          <div>
            <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              Caption
            </p>
            <pre className="mt-1 whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground/90">
              {caption}
            </pre>
          </div>
          <div>
            <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              Mini script
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {script}
            </p>
          </div>
          <Link
            href={viralHref}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 underline-offset-4 hover:underline dark:text-blue-400"
          >
            Expand with Viral Script & Ideation
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function AngleCard({
  angle,
  index,
}: {
  angle: RecommendedAngle;
  index: number;
}) {
  const seed = hashSeed(angle.title + angle.hook);
  const gradient = COVER_GRADIENTS[seed % COVER_GRADIENTS.length]!;

  return (
    <article
      className={cn(panel, "print-break-inside-avoid overflow-hidden")}
    >
      <header className="relative isolate min-h-[200px] overflow-hidden md:min-h-[240px]">
        <GeneratedCover
          prompt={[
            `Wide cinematic social storyboard banner.`,
            `Format: ${angle.format || "short form video"}.`,
            `Mood: ${angle.hook.slice(0, 90)}.`,
            "No text, no watermark, high contrast.",
          ].join(" ")}
          seed={seed}
          layout="landscape"
          gradient={gradient}
          className="absolute inset-0"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/25"
          aria-hidden
        />
        <div className="relative z-10 flex h-full min-h-[200px] flex-col justify-end gap-3 px-5 py-6 text-white md:min-h-[240px] md:px-7 md:py-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] tracking-[0.16em] text-white/70">
              ANGLE {String(index + 1).padStart(2, "0")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {angle.format ? (
                <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10px] tracking-[0.14em] uppercase backdrop-blur-sm">
                  {angle.format}
                </span>
              ) : null}
              <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10px] tracking-[0.14em] uppercase backdrop-blur-sm">
                {FUNNEL_LABEL[angle.funnel] ?? angle.funnel}
              </span>
            </div>
          </div>
          <h3 className="max-w-3xl text-2xl leading-snug tracking-tight md:text-3xl">
            {angle.title}
          </h3>
          <blockquote className="max-w-3xl border-l-2 border-white/45 pl-4 text-base leading-relaxed text-white/95 md:text-lg">
            “{angle.hook}”
          </blockquote>
        </div>
      </header>
      <div className="space-y-2 px-5 py-5 md:px-7">
        <p className="text-sm leading-relaxed text-muted-foreground md:text-[15px]">
          {angle.why}
        </p>
        {angle.cta ? (
          <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
            <span className="text-blue-600/70 dark:text-blue-400/70">
              CTA:{" "}
            </span>
            {angle.cta}
          </p>
        ) : null}
      </div>
    </article>
  );
}
