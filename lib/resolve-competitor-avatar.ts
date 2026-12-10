/**
 * Resolve a competitor face / logo from the open web.
 * Prefer Instagram profile pics, then Unavatar, then site og:image / icons.
 */

const UA =
  "Mozilla/5.0 (compatible; ENDFreeTools/1.0; +https://end.software) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function cleanHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/instagram\.com/i.test(trimmed)) {
    try {
      const u = new URL(
        /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`,
      );
      const part = u.pathname.split("/").filter(Boolean)[0];
      if (part && /^[A-Za-z0-9._]{2,30}$/.test(part)) {
        return part.toLowerCase();
      }
    } catch {
      /* fall through */
    }
  }
  const m = trimmed.match(/@?([A-Za-z0-9._]{2,30})/);
  return m?.[1]?.toLowerCase() ?? null;
}

function domainFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function slugHandleFromName(name: string): string | null {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, "")
    .slice(0, 30);
  return slug.length >= 2 ? slug : null;
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { "User-Agent": UA, Accept: "image/*,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return false;
    const ct = res.headers.get("content-type") || "";
    // Unavatar sometimes returns SVG placeholder - still usable.
    return ct.startsWith("image/") || ct.includes("octet-stream");
  } catch {
    return false;
  }
}

async function scrapeOgImage(pageUrl: string): Promise<string | null> {
  try {
    const res = await fetch(pageUrl, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 400_000);
    const patterns = [
      /property=["']og:image:secure_url["'][^>]*content=["']([^"']+)["']/i,
      /content=["']([^"']+)["'][^>]*property=["']og:image:secure_url["']/i,
      /property=["']og:image["'][^>]*content=["']([^"']+)["']/i,
      /content=["']([^"']+)["'][^>]*property=["']og:image["']/i,
      /name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i,
      /content=["']([^"']+)["'][^>]*name=["']twitter:image["']/i,
    ];
    for (const re of patterns) {
      const m = html.match(re);
      const url = m?.[1]?.trim();
      if (url?.startsWith("http")) return url;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export async function resolveCompetitorAvatar(opts: {
  name?: string | null;
  instagramHandle?: string | null;
  website?: string | null;
  profileUrl?: string | null;
}): Promise<string | null> {
  const handle =
    cleanHandle(opts.instagramHandle) ||
    cleanHandle(opts.profileUrl || "") ||
    slugHandleFromName(opts.name || "");

  // 1) RapidAPI Instagram profile pic (HD when available).
  if (handle) {
    try {
      const { fetchInstagramUserInfo, getRapidApiKey } = await import(
        "@/lib/instagram-rapidapi"
      );
      if (getRapidApiKey()) {
        const info = await fetchInstagramUserInfo(handle);
        if (info?.profilePicUrl?.startsWith("http")) {
          return info.profilePicUrl;
        }
      }
    } catch {
      /* continue */
    }
  }

  // 2) Unavatar providers (free, no key).
  const unavatarCandidates: string[] = [];
  if (handle) {
    unavatarCandidates.push(
      `https://unavatar.io/instagram/${encodeURIComponent(handle)}?fallback=false`,
      `https://unavatar.io/youtube/${encodeURIComponent(handle)}?fallback=false`,
      `https://unavatar.io/tiktok/${encodeURIComponent(handle)}?fallback=false`,
      `https://unavatar.io/twitter/${encodeURIComponent(handle)}?fallback=false`,
      `https://unavatar.io/${encodeURIComponent(handle)}`,
    );
  }
  const domain = domainFromUrl(opts.website) || domainFromUrl(opts.profileUrl);
  if (domain) {
    unavatarCandidates.push(`https://unavatar.io/${encodeURIComponent(domain)}`);
  }
  if (opts.name?.trim()) {
    unavatarCandidates.push(
      `https://unavatar.io/google/${encodeURIComponent(opts.name.trim())}`,
    );
  }

  for (const url of unavatarCandidates) {
    if (await headOk(url)) return url;
  }

  // 3) Scrape og:image from Instagram profile or website.
  if (handle) {
    const og = await scrapeOgImage(`https://www.instagram.com/${handle}/`);
    if (og) return og;
  }
  if (opts.website?.startsWith("http")) {
    const og = await scrapeOgImage(opts.website);
    if (og) return og;
  }
  if (opts.profileUrl?.startsWith("http")) {
    const og = await scrapeOgImage(opts.profileUrl);
    if (og) return og;
  }

  // 4) Site icon as last resort (not a face, but better than initials).
  if (domain) {
    const icon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
    if (await headOk(icon)) return icon;
  }

  return null;
}
