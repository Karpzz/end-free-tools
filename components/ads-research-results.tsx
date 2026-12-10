"use client";

import { ChevronDown, Play, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import {
  ADS_RESEARCH_RESULT_KEY,
  type AdsResearchInsight,
  type AdsResearchResult,
  type MetaLibraryAd,
} from "@/lib/ads-research";
import { cn } from "@/lib/utils";

const PATTERN_GROUPS = [
  { key: "hooks", title: "Top hooks", openByDefault: true },
  { key: "offers", title: "Offer patterns", openByDefault: true },
  { key: "creative", title: "Creative patterns", openByDefault: true },
  { key: "steal", title: "What to steal", openByDefault: true },
  { key: "avoid", title: "What to avoid", openByDefault: true },
] as const;

type PatternKey = (typeof PATTERN_GROUPS)[number]["key"];

function itemsForPattern(insight: AdsResearchInsight, key: PatternKey) {
  switch (key) {
    case "hooks":
      return insight.topHooks;
    case "offers":
      return insight.offerPatterns;
    case "creative":
      return insight.creativePatterns;
    case "steal":
      return insight.whatToSteal;
    case "avoid":
      return insight.whatToAvoid;
  }
}

function PatternsSection({ insight }: { insight: AdsResearchInsight }) {
  const groups = PATTERN_GROUPS.map((g) => ({
    ...g,
    items: itemsForPattern(insight, g.key).filter(Boolean),
  })).filter((g) => g.items.length > 0);

  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g) => [g.key, g.openByDefault])),
  );

  const expandAll = () =>
    setOpen(Object.fromEntries(groups.map((g) => [g.key, true])));
  const collapseAll = () =>
    setOpen(Object.fromEntries(groups.map((g) => [g.key, false])));

  return (
    <section className="border-y border-border py-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)] lg:gap-12">
        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
            Patterns
          </h2>
          <p className="text-lg font-light leading-snug tracking-tight text-foreground md:text-xl">
            {insight.summary}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={expandAll}
              className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase underline-offset-4 hover:text-foreground hover:underline"
            >
              Expand all
            </button>
            <span className="text-muted-foreground/40" aria-hidden>
              ·
            </span>
            <button
              type="button"
              onClick={collapseAll}
              className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase underline-offset-4 hover:text-foreground hover:underline"
            >
              Collapse all
            </button>
          </div>
        </div>

        <div className="min-w-0 divide-y divide-border border-y border-border">
          {groups.map((group) => {
            const isOpen = open[group.key] ?? false;
            const preview = group.items[0] || "";
            return (
              <div key={group.key} className="min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    setOpen((prev) => ({ ...prev, [group.key]: !isOpen }))
                  }
                  aria-expanded={isOpen}
                  className="flex w-full items-start gap-3 py-4 text-left transition-colors hover:bg-muted/30"
                >
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center gap-2.5">
                      <span className="text-[13px] font-semibold tracking-[0.16em] text-foreground uppercase">
                        {group.title}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {String(group.items.length).padStart(2, "0")}
                      </span>
                    </span>
                    {!isOpen ? (
                      <span className="block truncate text-[14px] leading-snug text-muted-foreground">
                        {preview}
                      </span>
                    ) : null}
                  </span>
                  <ChevronDown
                    className={cn(
                      "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                      isOpen && "rotate-180",
                    )}
                    aria-hidden
                  />
                </button>
                {isOpen ? (
                  <ol className="mb-5 divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {group.items.map((item, i) => (
                      <li
                        key={`${group.key}-${i}`}
                        className="flex gap-4 px-5 py-4 text-[15px] leading-relaxed"
                      >
                        <span className="shrink-0 font-mono text-[12px] text-muted-foreground">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function formatReach(n: number | null) {
  if (n == null) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M EU reach`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k EU reach`;
  return `${n} EU reach`;
}

function formatStarted(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function hostLabel(url: string | null | undefined) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || null;
  }
}

function initials(name: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || "").join("") || "?";
}

/** Proxy Meta CDN images so creatives render (fbcdn blocks many hotlinks). */
function proxiedCreativeUrl(url: string | null | undefined) {
  if (!url) return null;
  if (url.startsWith("/")) return url;
  try {
    const host = new URL(url).hostname;
    if (
      !/(?:fbcdn\.net|facebook\.com|fbsbx\.com|cdninstagram\.com)$/i.test(host) &&
      !host.endsWith(".fbcdn.net") &&
      !host.endsWith(".facebook.com") &&
      !host.endsWith(".fbsbx.com") &&
      !host.endsWith(".cdninstagram.com")
    ) {
      return url;
    }
  } catch {
    return null;
  }
  return `/api/ads-research/creative?u=${encodeURIComponent(url)}`;
}

function PlatformIcon({ platform }: { platform: string }) {
  const p = platform.toLowerCase().replace(/[\s_-]+/g, "");
  const common = "size-3.5 text-muted-foreground";
  if (p.includes("instagram")) {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="currentColor" aria-hidden>
        <path d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm5 5.2A4.8 4.8 0 1 0 16.8 12 4.8 4.8 0 0 0 12 7.2zm0 7.7A2.9 2.9 0 1 1 14.9 12 2.9 2.9 0 0 1 12 14.9zm5.35-8.85a1.15 1.15 0 1 0 1.15 1.15 1.15 1.15 0 0 0-1.15-1.15z" />
      </svg>
    );
  }
  if (p.includes("messenger")) {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="currentColor" aria-hidden>
        <path d="M12 2C6.5 2 2 6.1 2 11.2c0 2.9 1.4 5.4 3.7 7.1V22l3.4-1.9c.9.2 1.9.4 2.9.4 5.5 0 10-4.1 10-9.3S17.5 2 12 2zm1.1 12.5-2.5-2.7-4.9 2.7 5.4-5.7 2.6 2.7 4.8-2.7-5.4 5.7z" />
      </svg>
    );
  }
  if (p.includes("audience") || p === "an" || p.includes("audiencenetwork")) {
    return (
      <svg viewBox="0 0 24 24" className={common} fill="currentColor" aria-hidden>
        <path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />
      </svg>
    );
  }
  // Facebook / default
  return (
    <svg viewBox="0 0 24 24" className={common} fill="currentColor" aria-hidden>
      <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.2c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.4v3.2h2.7V22h3.4z" />
    </svg>
  );
}

const metaMuted = "text-muted-foreground";
const metaInk = "text-foreground";
const metaChip =
  "rounded-md bg-secondary px-3 py-1.5 text-[12px] font-semibold text-secondary-foreground";
const metaBtn =
  "flex w-full items-center justify-center rounded-md bg-secondary px-3 py-1.5 text-[13px] font-semibold text-secondary-foreground transition-colors hover:bg-secondary/80";

function AdCard({ ad }: { ad: MetaLibraryAd }) {
  const active = !ad.stopTime;
  const body = ad.bodies[0] || "Creative in Meta Ad Library";
  const headline = ad.titles[0] || null;
  const description = ad.descriptions[0] || ad.captions[0] || null;
  const cta = ad.ctaText || "See details";
  const started = formatStarted(ad.startTime);
  const domain = hostLabel(ad.linkUrl || ad.captions[0] || null);
  const reach = formatReach(ad.euTotalReach);
  const creativeSrc = proxiedCreativeUrl(ad.imageUrl);
  const avatarSrc = proxiedCreativeUrl(ad.pageProfilePictureUrl);

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-sm">
      {/* Meta Ad Library meta header */}
      <div className="space-y-2.5 border-b border-border px-3.5 py-3">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold leading-none">
          <span
            className={cn(
              "inline-block size-2 rounded-full",
              active ? "bg-emerald-500" : "bg-muted-foreground",
            )}
            aria-hidden
          />
          <span
            className={
              active
                ? "text-emerald-600 dark:text-emerald-400"
                : metaMuted
            }
          >
            {active ? "Active" : "Inactive"}
          </span>
        </div>

        <dl className={cn("space-y-1 text-[12px] leading-snug", metaInk)}>
          <div>
            <dt className={cn("inline", metaMuted)}>Library ID: </dt>
            <dd className="inline">{ad.id}</dd>
          </div>
          {started ? (
            <div>
              <dt className={cn("inline", metaMuted)}>Started running on </dt>
              <dd className="inline">{started}</dd>
              {ad.daysActive > 0 ? (
                <span className={metaMuted}> · {ad.daysActive}d</span>
              ) : null}
            </div>
          ) : null}
          {reach ? (
            <div>
              <dt className={cn("inline", metaMuted)}>EU reach: </dt>
              <dd className="inline">{reach.replace(" EU reach", "")}</dd>
            </div>
          ) : null}
          {ad.platforms.length ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              <dt className={metaMuted}>Platforms</dt>
              <dd className="flex items-center gap-1">
                {ad.platforms.map((p) => (
                  <span key={p} title={p} className="inline-flex">
                    <PlatformIcon platform={p} />
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
        </dl>

        <a href={ad.libraryUrl} target="_blank" rel="noreferrer" className={metaBtn}>
          See ad details
        </a>
      </div>

      {/* Sponsored post preview */}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center gap-2.5 px-3.5 pt-3">
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarSrc}
              alt=""
              className="size-9 rounded-full object-cover"
            />
          ) : (
            <span className="inline-flex size-9 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground">
              {initials(ad.pageName)}
            </span>
          )}
          <div className="min-w-0 leading-tight">
            <p className={cn("truncate text-[13px] font-semibold", metaInk)}>
              {ad.pageName || "Unknown page"}
            </p>
            <p className={cn("text-[12px]", metaMuted)}>Sponsored</p>
          </div>
        </div>

        <p
          className={cn(
            "line-clamp-5 whitespace-pre-wrap px-3.5 py-2.5 text-[13px] leading-[1.35]",
            metaInk,
          )}
        >
          {body}
        </p>

        <div className="relative mt-auto aspect-[4/5] max-h-[360px] w-full overflow-hidden bg-muted">
          {creativeSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={creativeSrc}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-1 px-6 text-center">
              <p className={cn("text-[13px] font-medium", metaMuted)}>
                Creative preview unavailable
              </p>
              <p className="text-[12px] text-muted-foreground/80">
                Open ad details to view the full snapshot
              </p>
            </div>
          )}
          {ad.isVideo && creativeSrc ? (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md">
                <Play className="size-5 fill-current" />
              </span>
            </span>
          ) : null}
        </div>

        {(headline || description || domain) && (
          <div className="flex items-center gap-3 border-t border-border bg-muted/60 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              {domain ? (
                <p
                  className={cn(
                    "truncate text-[11px] tracking-wide uppercase",
                    metaMuted,
                  )}
                >
                  {domain}
                </p>
              ) : null}
              {headline ? (
                <p className={cn("truncate text-[13px] font-semibold", metaInk)}>
                  {headline}
                </p>
              ) : null}
              {description ? (
                <p className={cn("line-clamp-1 text-[12px]", metaMuted)}>
                  {description}
                </p>
              ) : null}
            </div>
            <span className={cn("shrink-0", metaChip)}>{cta}</span>
          </div>
        )}
      </div>
    </article>
  );
}

export function AdsResearchResults() {
  const [result, setResult] = useState<AdsResearchResult | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(ADS_RESEARCH_RESULT_KEY);
      if (!raw) {
        setMissing(true);
        return;
      }
      setResult(JSON.parse(raw) as AdsResearchResult);
    } catch {
      setMissing(true);
    }
  }, []);

  if (missing) {
    return (
      <div className="space-y-4 py-10">
        <h1 className="text-2xl tracking-tight">No ads research loaded</h1>
        <p className="text-sm text-muted-foreground">
          Run a search first - results are kept in this browser session.
        </p>
        <Link
          href="/tools/ads-research"
          className={cn(buttonVariants(), "rounded-full")}
        >
          Back to Ads Research
        </Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="py-16 text-sm text-muted-foreground">Loading results…</div>
    );
  }

  const insight = result.insight;

  return (
    <div className="space-y-8 pb-16">
      <header className="flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.22em] text-muted-foreground uppercase">
            Ads Research · {result.source}
          </p>
          <h1 className="text-3xl tracking-tight md:text-4xl">
            {result.input.query}
          </h1>
          <p className="text-sm text-muted-foreground">
            {result.ads.length} ranked creatives ·{" "}
            {result.input.mode === "competitor" ? "Competitor" : "Niche"} ·{" "}
            {result.input.country} · {result.input.activeStatus.toLowerCase()}
            {result.source === "demo"
              ? " · demo data (ADS_RESEARCH_DEMO=true)"
              : result.source === "meta-public"
                ? " · live public Meta Ad Library"
                : result.source === "meta-graph"
                  ? " · live Meta Graph API"
                  : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={result.librarySearchUrl}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}
          >
            Meta Ad Library
          </a>
          <Link
            href="/tools/ads-research"
            className={cn(buttonVariants(), "rounded-full gap-1.5")}
          >
            <RefreshCw className="size-3.5" />
            New search
          </Link>
        </div>
      </header>

      {insight ? (
        <PatternsSection insight={insight} />
      ) : null}

      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
            Ad Library results
          </h2>
          <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            Longevity + platforms + public reach · not private ROAS
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {result.ads.map((ad) => (
            <AdCard key={ad.id} ad={ad} />
          ))}
        </div>
      </section>
    </div>
  );
}
