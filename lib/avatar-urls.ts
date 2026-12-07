/** Free public avatar / logo URL helpers (client-safe). */

function domainFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function cleanHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.trim().match(/@?([A-Za-z0-9._]{2,30})/);
  return m?.[1]?.toLowerCase() ?? null;
}

export function freeAvatarUrl(opts: {
  instagramHandle?: string | null;
  website?: string | null;
  imageUrl?: string | null;
  name?: string | null;
}): string | null {
  const candidates = competitorAvatarCandidates(opts);
  return candidates[0] ?? null;
}

/** Ordered image candidates for competitor faces / marks. */
export function competitorAvatarCandidates(opts: {
  name?: string | null;
  imageUrl?: string | null;
  instagramHandle?: string | null;
  website?: string | null;
}): string[] {
  const list: string[] = [];
  const push = (u: string | null | undefined) => {
    if (u && (u.startsWith("http") || u.startsWith("/")) && !list.includes(u)) {
      list.push(u);
    }
  };

  push(opts.imageUrl);

  const handle = cleanHandle(opts.instagramHandle);
  const name = opts.name?.trim() || "";

  if (handle || name || opts.website) {
    const qs = new URLSearchParams();
    if (handle) qs.set("ig", handle);
    if (name) qs.set("n", name);
    if (opts.website) qs.set("w", opts.website);
    push(`/api/competitor-avatar?${qs.toString()}`);
  }

  if (handle) {
    push(`https://unavatar.io/instagram/${encodeURIComponent(handle)}`);
    push(`https://unavatar.io/${encodeURIComponent(handle)}`);
  }

  if (name) {
    push(`https://unavatar.io/google/${encodeURIComponent(name)}`);
  }

  const domain = domainFromUrl(opts.website);
  if (domain) {
    push(`https://unavatar.io/${encodeURIComponent(domain)}`);
    push(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
    );
  }

  return list;
}
