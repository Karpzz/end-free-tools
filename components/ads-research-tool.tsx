"use client";

import { ArrowRight, Loader2, Search } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  NichePickerModal,
  type NicheListItem,
} from "@/components/niche-picker-modal";
import { Button } from "@/components/ui/button";
import {
  ADS_RESEARCH_RESULT_KEY,
  type AdsResearchInput,
  type AdsResearchMode,
  type AdsResearchResult,
} from "@/lib/ads-research";
import {
  ADS_RESEARCH_NICHE_CHIPS,
  CLIP_GEN_VERTICAL_LABELS,
} from "@/lib/clip-gen-niches";
import { cn } from "@/lib/utils";

const COMPETITOR_SUGGESTIONS = [
  "Nike",
  "Gymshark",
  "Shopify",
  "Duolingo",
  "Notion",
] as const;

function slugifyNiche(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const isDev = process.env.NODE_ENV === "development";

export function AdsResearchTool() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<AdsResearchMode>("niche");
  const [query, setQuery] = useState(isDev ? "Gyms" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nichePickerOpen, setNichePickerOpen] = useState(false);

  const nicheItems = useMemo<NicheListItem[]>(
    () =>
      CLIP_GEN_VERTICAL_LABELS.map((label) => ({
        slug: slugifyNiche(label),
        label,
      })),
    [],
  );

  useEffect(() => {
    inputRef.current?.focus();
  }, [mode]);

  async function runSearch(raw: string, nextMode: AdsResearchMode = mode) {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(
        nextMode === "competitor"
          ? "Type a competitor or brand name."
          : "Type a niche to search.",
      );
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setNichePickerOpen(false);
    const payload: AdsResearchInput = {
      query: trimmed,
      mode: nextMode,
      country: "US",
      activeStatus: "ACTIVE",
    };
    try {
      const res = await fetch("/api/ads-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as AdsResearchResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Ads research failed");
      }
      sessionStorage.setItem(ADS_RESEARCH_RESULT_KEY, JSON.stringify(data));
      router.push("/tools/ads-research/results");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ads research failed");
      setBusy(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runSearch(query);
  }

  return (
    <div className="flex min-h-[min(72vh,40rem)] flex-1 flex-col items-center justify-center px-1 py-8">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1.5 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase shadow-sm">
          <Image
            src="/icon-512.png?v=mi-1"
            alt=""
            width={16}
            height={16}
            className="size-4 rounded-sm object-cover"
            unoptimized
            aria-hidden
          />
          Ads Research
        </div>

        <h1 className="text-balance text-3xl font-light tracking-tight md:text-5xl">
          Find Winning Ads
        </h1>
        <p className="mt-3 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground md:text-base">
          Search a niche or competitor. We pull live Meta ads and break down
          the hooks, angles, and creative patterns behind the winners.
        </p>

        <div
          className="mt-7 inline-flex rounded-xl border border-border bg-muted/30 p-1"
          role="tablist"
          aria-label="Search mode"
        >
          {(
            [
              { id: "competitor", label: "Competitor" },
              { id: "niche", label: "Niche" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              disabled={busy}
              onClick={() => {
                setMode(tab.id);
                setError(null);
                setNichePickerOpen(false);
                setQuery(
                  isDev
                    ? tab.id === "competitor"
                      ? "Nike"
                      : "Gyms"
                    : "",
                );
              }}
              className={cn(
                "rounded-lg px-4 py-1.5 text-sm transition",
                mode === tab.id
                  ? "bg-background font-medium text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-5 w-full">
          <label className="sr-only" htmlFor="ads-research-query">
            {mode === "competitor" ? "Competitor" : "Niche"}
          </label>
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-1.5 shadow-sm transition focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
            <span className="pl-3 text-muted-foreground" aria-hidden>
              <Search className="size-4" />
            </span>
            <input
              id="ads-research-query"
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === "competitor"
                  ? "Search a competitor…"
                  : "Search a niche…"
              }
              className="min-w-0 flex-1 bg-transparent py-2.5 text-left text-sm outline-none placeholder:text-muted-foreground md:text-[15px]"
              disabled={busy}
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              type="submit"
              disabled={busy}
              className="h-10 shrink-0 rounded-xl px-4"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Searching
                </>
              ) : (
                <>
                  Search
                  <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </Button>
          </div>
        </form>

        {error ? (
          <p
            role="alert"
            className="mt-4 w-full rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-left text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            Try
          </span>
          {mode === "competitor"
            ? COMPETITOR_SUGGESTIONS.map((name) => (
                <button
                  key={name}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setQuery(name);
                    void runSearch(name, "competitor");
                  }}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition hover:border-foreground/25 hover:bg-muted/50 hover:text-foreground disabled:opacity-50"
                >
                  {name}
                </button>
              ))
            : ADS_RESEARCH_NICHE_CHIPS.map((name) => (
                <button
                  key={name}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setQuery(name);
                    void runSearch(name, "niche");
                  }}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition hover:border-foreground/25 hover:bg-muted/50 hover:text-foreground disabled:opacity-50"
                >
                  {name}
                </button>
              ))}
          {mode === "niche" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setNichePickerOpen(true)}
              className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground transition hover:border-foreground/25 hover:bg-muted/50 disabled:opacity-50"
            >
              View all
            </button>
          ) : null}
        </div>

        <p className="mt-8 text-[11px] text-muted-foreground">
          {mode === "competitor"
            ? "Competitor Page Ads · Ranked By Longevity + Platforms"
            : "Niche Keyword Ads · Sorted By Impressions + Longevity"}
        </p>
      </div>

      <NichePickerModal
        open={nichePickerOpen}
        onClose={() => setNichePickerOpen(false)}
        onPick={(_slug, item) => {
          setMode("niche");
          setQuery(item.label);
          void runSearch(item.label, "niche");
        }}
        loadingSlug={busy ? "searching" : null}
        items={nicheItems}
        title="Choose a niche"
        description="Pick from our verticals or brands. We pull live Meta ads for that niche."
        hideSlug
      />
    </div>
  );
}
