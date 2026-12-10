"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import {
  BRAND_AUTOFILL_ITEMS,
  BRAND_AUTOFILL_SLUGS,
} from "@/lib/brand-autofill";
import { nicheIconForLabel, nicheMarkUrlForLabel } from "@/lib/niche-icons";
import { cn } from "@/lib/utils";

export type NicheListItem = { slug: string; label: string };

function NicheRow({
  n,
  loadingSlug,
  hideSlug,
  onPick,
}: {
  n: NicheListItem;
  loadingSlug: string | null;
  hideSlug: boolean;
  onPick: (slug: string, item: NicheListItem) => void;
}) {
  const busy = loadingSlug === n.slug;
  const markUrl = nicheMarkUrlForLabel(n.label, n.slug);
  const Icon = nicheIconForLabel(n.label, n.slug);
  return (
    <li>
      <button
        type="button"
        disabled={!!loadingSlug}
        onClick={() => onPick(n.slug, n)}
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
          "hover:bg-muted/70 disabled:opacity-50",
          busy && "bg-muted/50",
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background text-muted-foreground">
            {markUrl ? (
              <span
                aria-hidden
                className="size-3.5 bg-current"
                style={{
                  WebkitMaskImage: `url(${markUrl})`,
                  maskImage: `url(${markUrl})`,
                  WebkitMaskSize: "contain",
                  maskSize: "contain",
                  WebkitMaskRepeat: "no-repeat",
                  maskRepeat: "no-repeat",
                  WebkitMaskPosition: "center",
                  maskPosition: "center",
                }}
              />
            ) : (
              <Icon className="size-3.5" aria-hidden />
            )}
          </span>
          <span className="truncate text-foreground">{n.label}</span>
        </span>
        {busy ? (
          <span className="shrink-0 text-muted-foreground text-xs">
            Applying…
          </span>
        ) : hideSlug ? (
          <span className="shrink-0 text-muted-foreground text-xs">Select</span>
        ) : (
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
            {n.slug}
          </span>
        )}
      </button>
    </li>
  );
}

export function NichePickerModal({
  open,
  onClose,
  onPick,
  loadingSlug,
  applyError,
  items: itemsProp,
  title = "Choose a niche",
  description = "Prefills the brief from saved niche data. Your original idea is kept when possible.",
  hideSlug = false,
  /** Brands pinned under the niche list. Pass [] to hide. Default: Astryx / Connor / Mr Illiquid. */
  footerItems = BRAND_AUTOFILL_ITEMS,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (slug: string, item: NicheListItem) => void;
  loadingSlug: string | null;
  applyError?: string | null;
  /** When set, skip /api/niches and use this list. */
  items?: NicheListItem[];
  title?: string;
  description?: string;
  hideSlug?: boolean;
  footerItems?: NicheListItem[];
}) {
  const [fetchedItems, setFetchedItems] = useState<NicheListItem[]>([]);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const [query, setQuery] = useState("");
  const items = itemsProp ?? fetchedItems;
  const footerSlugs = useMemo(
    () => new Set(footerItems.map((f) => f.slug)),
    [footerItems],
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    if (itemsProp) {
      setLoadState("idle");
      return;
    }
    setLoadState("loading");
    fetch("/api/niches")
      .then((r) => {
        if (!r.ok) throw new Error("bad status");
        return r.json() as Promise<{ niches?: NicheListItem[] }>;
      })
      .then((d) => {
        if (!Array.isArray(d.niches)) throw new Error("bad shape");
        setFetchedItems(d.niches);
        setLoadState("idle");
      })
      .catch(() => {
        setFetchedItems([]);
        setLoadState("error");
      });
  }, [open, itemsProp]);

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const main = items.filter(
      (x) => !footerSlugs.has(x.slug) && !BRAND_AUTOFILL_SLUGS.has(x.slug),
    );
    if (!q) return main;
    return main.filter(
      (x) => x.slug.includes(q) || x.label.toLowerCase().includes(q),
    );
  }, [items, query, footerSlugs]);

  const filteredFooter = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return footerItems;
    return footerItems.filter(
      (x) => x.slug.includes(q) || x.label.toLowerCase().includes(q),
    );
  }, [footerItems, query]);

  if (!open || typeof document === "undefined") return null;

  const empty =
    loadState !== "loading" &&
    loadState !== "error" &&
    filtered.length === 0 &&
    filteredFooter.length === 0;

  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center overflow-hidden p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/35 backdrop-blur-xl backdrop-saturate-150"
        aria-label="Close niche picker"
        onClick={loadingSlug ? undefined : onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="niche-picker-title"
        className="relative z-10 flex max-h-[min(85vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
      >
        <div className="border-b border-border px-4 py-3 md:px-5">
          <h2
            id="niche-picker-title"
            className="font-medium text-foreground text-base"
          >
            {title}
          </h2>
          <p className="mt-0.5 text-muted-foreground text-xs">{description}</p>
          <input
            type="search"
            autoComplete="off"
            placeholder="Search niches…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={cn(
              "mt-3 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none",
              "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
            )}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2 md:px-3">
          {loadState === "loading" && (
            <p className="px-2 py-6 text-center text-muted-foreground text-sm">
              Loading niches…
            </p>
          )}
          {loadState === "error" && (
            <p className="px-2 py-6 text-center text-destructive text-sm">
              Could not load niches. Try again.
            </p>
          )}
          {empty ? (
            <p className="px-2 py-6 text-center text-muted-foreground text-sm">
              No matches.
            </p>
          ) : null}
          <ul className="space-y-0.5">
            {filtered.map((n) => (
              <NicheRow
                key={n.slug}
                n={n}
                loadingSlug={loadingSlug}
                hideSlug={hideSlug}
                onPick={onPick}
              />
            ))}
          </ul>
          {filteredFooter.length > 0 ? (
            <div className="mt-3 border-t border-border pt-2">
              <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Brands
              </p>
              <ul className="space-y-0.5">
                {filteredFooter.map((n) => (
                  <NicheRow
                    key={n.slug}
                    n={n}
                    loadingSlug={loadingSlug}
                    hideSlug={hideSlug}
                    onPick={onPick}
                  />
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="space-y-2 border-t border-border px-4 py-3">
          {applyError ? (
            <p className="text-destructive text-sm">{applyError}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!!loadingSlug}
              onClick={onClose}
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
