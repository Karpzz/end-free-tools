/**
 * Client-safe stock thumb helpers (no Node builtins).
 * Openverse/Flickr block browser hotlinks - always use the same-origin proxy.
 */

/**
 * Local @mr.iliquid / @Luxury / @viashaan packs - development only.
 * Safe for client + server (Next inlines NODE_ENV at build).
 */
export function localPacksEnabled(): boolean {
  return process.env.NODE_ENV === "development";
}

export type StockProviderPublic =
  | "pexels-video"
  | "pexels-photo"
  | "unsplash"
  | "pixabay-photo"
  | "pixabay-video"
  | "openverse"
  | "pack-mriliquid"
  | "pack-luxury"
  | "pack-viashaan";

export function publicStockThumb(option: {
  provider: string;
  id: string;
}): string {
  if (option.provider === "pack-mriliquid") {
    return `/style-refs/mriliquid/${encodeURIComponent(option.id)}.jpg`;
  }
  if (option.provider === "pack-luxury") {
    return `/style-refs/luxury/${encodeURIComponent(option.id)}.jpg`;
  }
  if (option.provider === "pack-viashaan") {
    return `/style-refs/viashaan/${encodeURIComponent(option.id)}.jpg`;
  }
  return `/api/editing/stock/thumb?provider=${encodeURIComponent(option.provider)}&id=${encodeURIComponent(option.id)}`;
}

export function ensurePublicStockThumb<T extends { provider: string; id: string; thumb: string }>(
  option: T,
): T {
  if (option.thumb.startsWith("/api/editing/stock/thumb")) return option;
  if (
    (option.provider === "pack-mriliquid" ||
      option.provider === "pack-luxury" ||
      option.provider === "pack-viashaan") &&
    option.thumb.startsWith("/style-refs/")
  )
    return option;
  return { ...option, thumb: publicStockThumb(option) };
}

export function withPublicThumbs<T extends { provider: string; id: string; thumb: string }>(
  options: T[],
): T[] {
  return options.map(ensurePublicStockThumb);
}

export function withPublicMomentThumbs<
  T extends { options: Array<{ provider: string; id: string; thumb: string }> },
>(moments: T[]): T[] {
  return moments.map((m) => ({ ...m, options: withPublicThumbs(m.options) }));
}
