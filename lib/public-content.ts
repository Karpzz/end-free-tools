/**
 * Best-effort public page/channel fetch for grounding free-tool prompts.
 * Never invents content: failed fetches are reported as failed, not fabricated.
 */

export type PublicSourceKind =
  | "website"
  | "youtube"
  | "telegram"
  | "instagram"
  | "tiktok"
  | "x"
  | "linkedin"
  | "unknown";

export type PublicSourceInput = {
  label: string;
  url: string;
};

export type PublicMediaEvidenceItem = {
  code: string;
  url: string;
  kind: string;
  caption: string | null;
  playCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  thumbUrl: string | null;
  videoUrl: string | null;
  takenAt?: number | null;
  isPinned?: boolean;
  hookGuess?: string | null;
  formatGuess?: string | null;
  transcriptExcerpt?: string | null;
  visualBrief?: string | null;
};

export type PublicSourceSnapshot = {
  label: string;
  url: string;
  kind: PublicSourceKind;
  ok: boolean;
  title?: string;
  summary?: string;
  items?: string[];
  error?: string;
  /** Structured own-media rows when the source can supply them (IG). */
  mediaItems?: PublicMediaEvidenceItem[];
  profileImageUrl?: string | null;
  profileHandle?: string | null;
};

const FETCH_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 1_800_000;
const MAX_SUMMARY_CHARS = 2_400;
const MAX_ITEMS = 12;
const MAX_PROMPT_CHARS = 14_000;
const USER_AGENT =
  "Mozilla/5.0 (compatible; ENDFreeTools/1.0; +https://end.software) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export function classifyPublicUrl(raw: string): PublicSourceKind {
  const host = safeHostname(raw);
  if (!host) return "unknown";
  if (
    host.includes("youtube.com") ||
    host === "youtu.be" ||
    host.includes("youtube-nocookie.com")
  ) {
    return "youtube";
  }
  if (host === "t.me" || host.includes("telegram.me") || host.includes("telegram.org")) {
    return "telegram";
  }
  if (host.includes("instagram.com")) return "instagram";
  if (host.includes("tiktok.com")) return "tiktok";
  if (host === "x.com" || host === "twitter.com") return "x";
  if (host.includes("linkedin.com")) return "linkedin";
  return "website";
}

export function extractUrlsFromText(text: string | undefined | null): string[] {
  if (!text?.trim()) return [];
  const matches = text.match(/https?:\/\/[^\s<>"'`)\]]+/gi) ?? [];
  return dedupeUrls(matches.map(cleanTrailingPunctuation));
}

export function collectInputUrls(parts: {
  website?: string | null;
  telegram?: string | null;
  youtube?: string | null;
  socialLinks?: Record<string, string | undefined | null> | null;
  extraText?: string | null;
  extraUrls?: string[] | null;
}): PublicSourceInput[] {
  const out: PublicSourceInput[] = [];
  const push = (label: string, url?: string | null) => {
    const normalized = normalizeHttpUrl(url);
    if (!normalized) return;
    out.push({ label, url: normalized });
  };

  push("Website", parts.website);
  push("Telegram", parts.telegram);
  push("YouTube", parts.youtube);

  const social = parts.socialLinks;
  if (social) {
    push("Instagram", social.instagram);
    push("TikTok", social.tiktok);
    push("YouTube", social.youtube);
    push("X", social.x);
    push("LinkedIn", social.linkedin);
    push("Telegram", social.telegram);
  }

  for (const url of parts.extraUrls ?? []) push("Reference", url);
  for (const url of extractUrlsFromText(parts.extraText)) {
    push("Reference", url);
  }

  // Website field often holds a Telegram / YT link - keep one entry per URL
  const seen = new Set<string>();
  return out.filter((item) => {
    const key = item.url.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchPublicSources(
  inputs: PublicSourceInput[],
  onSource?: (
    done: number,
    total: number,
    snap: PublicSourceSnapshot,
  ) => void | Promise<void>,
): Promise<PublicSourceSnapshot[]> {
  const limited = inputs.slice(0, 8);
  let completed = 0;
  return Promise.all(
    limited.map(async (input) => {
      const snap = await fetchOneSource(input);
      completed += 1;
      await onSource?.(completed, limited.length, snap);
      return snap;
    }),
  );
}

export function formatPublicSourcesForPrompt(
  snapshots: PublicSourceSnapshot[],
): string | null {
  if (!snapshots.length) return null;

  const blocks: string[] = [
    "--- Fetched public content (best-effort scrape; prefer this over invention) ---",
    "Rules: Ground positioning, voice, offers, CTAs, and content themes in SUCCESSFUL fetches below.",
    "If a source failed, do not invent what is on that page. Say evidence is thin for that channel.",
    "Never invent view counts, subscriber counts, or post URLs that are not present below.",
  ];

  for (const s of snapshots) {
    if (s.ok) {
      const lines = [
        `[OK] ${s.label} (${s.kind}): ${s.url}`,
        s.title ? `Title: ${s.title}` : null,
        s.summary ? `Summary:\n${s.summary}` : null,
        s.items?.length
          ? `Recent / extracted items:\n${s.items.map((i) => `- ${i}`).join("\n")}`
          : null,
      ].filter(Boolean);
      blocks.push(lines.join("\n"));
    } else {
      blocks.push(
        `[FAILED] ${s.label} (${s.kind}): ${s.url}\nReason: ${s.error ?? "unavailable"}`,
      );
    }
  }

  let text = blocks.join("\n\n");
  if (text.length > MAX_PROMPT_CHARS) {
    text = `${text.slice(0, MAX_PROMPT_CHARS)}\n\n[truncated public evidence for length]`;
  }
  return text;
}

export async function buildPublicEvidencePrompt(parts: {
  website?: string | null;
  telegram?: string | null;
  youtube?: string | null;
  socialLinks?: Record<string, string | undefined | null> | null;
  extraText?: string | null;
  extraUrls?: string[] | null;
  onSource?: (
    done: number,
    total: number,
    snap: PublicSourceSnapshot,
  ) => void | Promise<void>;
}): Promise<{
  snapshots: PublicSourceSnapshot[];
  promptBlock: string | null;
}> {
  const inputs = collectInputUrls(parts);
  if (!inputs.length) return { snapshots: [], promptBlock: null };
  const snapshots = await fetchPublicSources(inputs, parts.onSource);
  return {
    snapshots,
    promptBlock: formatPublicSourcesForPrompt(snapshots),
  };
}

async function fetchOneSource(
  input: PublicSourceInput,
): Promise<PublicSourceSnapshot> {
  const kind = classifyPublicUrl(input.url);
  try {
    switch (kind) {
      case "youtube":
        return await fetchYouTube(input);
      case "telegram":
        return await fetchTelegram(input);
      case "instagram":
        return await fetchInstagram(input);
      case "tiktok":
      case "x":
      case "linkedin":
      case "website":
      case "unknown":
      default:
        return await fetchGenericPage(input, kind);
    }
  } catch (e) {
    return {
      label: input.label,
      url: input.url,
      kind,
      ok: false,
      error: e instanceof Error ? e.message : "Fetch failed",
    };
  }
}

async function fetchInstagram(
  input: PublicSourceInput,
): Promise<PublicSourceSnapshot> {
  const {
    getRapidApiKey,
    fetchInstagramProfileContent,
    formatIgProfileForPrompt,
  } = await import("@/lib/instagram-rapidapi");

  if (!getRapidApiKey()) {
    // Fall back to fragile HTML meta scrape when RapidAPI is not configured
    return fetchGenericPage(input, "instagram");
  }

  try {
    const result = await fetchInstagramProfileContent(input.url, {
      maxItems: 40,
      maxPages: 3,
    });
    if (!result.reels.length && !result.posts.length) {
      return {
        label: input.label,
        url: input.url,
        kind: "instagram",
        ok: false,
        error: `No posts or reels returned for @${result.username}`,
      };
    }
    const formatted = formatIgProfileForPrompt(result);

    // Watch top outperformers that have CDN video URLs (transcript + frames).
    let analysisBlock: string | null = null;
    const analysisByCode = new Map<
      string,
      {
        hookGuess: string | null;
        formatGuess: string | null;
        transcriptExcerpt: string | null;
        visualBrief: string | null;
      }
    >();
    try {
      const { analyzeTopIgMedia, formatIgAnalysesForPrompt } = await import(
        "@/lib/ig-media-analyze"
      );
      const merged = [...result.reels, ...result.posts];
      const analyses = await analyzeTopIgMedia(merged);
      analysisBlock = formatIgAnalysesForPrompt(analyses);
      for (const a of analyses) {
        analysisByCode.set(a.code, {
          hookGuess: a.hookGuess,
          formatGuess: a.formatGuess,
          transcriptExcerpt: a.transcript
            ? a.transcript.replace(/\s+/g, " ").slice(0, 280)
            : null,
          visualBrief: a.visualBrief,
        });
      }
    } catch {
      analysisBlock = null;
    }

    let profileImageUrl: string | null = null;
    try {
      const { fetchInstagramUserInfo } = await import(
        "@/lib/instagram-rapidapi"
      );
      const info = await fetchInstagramUserInfo(result.username);
      profileImageUrl = info?.profilePicUrl ?? null;
    } catch {
      profileImageUrl = null;
    }

    const seen = new Set<string>();
    const mediaItems: PublicMediaEvidenceItem[] = [];
    for (const m of [...result.reels, ...result.posts]) {
      if (seen.has(m.code)) continue;
      seen.add(m.code);
      const a = analysisByCode.get(m.code);
      mediaItems.push({
        code: m.code,
        url: m.url,
        kind: m.kind,
        caption: m.caption,
        playCount: m.playCount,
        likeCount: m.likeCount,
        commentCount: m.commentCount,
        thumbUrl: m.thumbUrl,
        videoUrl: m.videoUrl,
        takenAt: m.takenAt,
        isPinned: m.isPinned,
        hookGuess: a?.hookGuess ?? null,
        formatGuess: a?.formatGuess ?? null,
        transcriptExcerpt: a?.transcriptExcerpt ?? null,
        visualBrief: a?.visualBrief ?? null,
      });
    }

    return {
      label: input.label,
      url: `https://www.instagram.com/${result.username}/`,
      kind: "instagram",
      ok: true,
      title: formatted.title,
      summary: [formatted.summary, analysisBlock]
        .filter(Boolean)
        .join("\n\n"),
      items: formatted.items,
      mediaItems,
      profileImageUrl,
      profileHandle: result.username,
    };
  } catch (e) {
    // Soft-fail to generic page so generation still runs
    const fallback = await fetchGenericPage(input, "instagram");
    if (fallback.ok) return fallback;
    return {
      label: input.label,
      url: input.url,
      kind: "instagram",
      ok: false,
      error:
        e instanceof Error ? e.message : "Instagram posts/reels fetch failed",
    };
  }
}

async function fetchYouTube(
  input: PublicSourceInput,
): Promise<PublicSourceSnapshot> {
  const html = await fetchText(input.url);
  const title =
    decodeEntities(metaContent(html, "og:title") || htmlTitle(html)) ||
    undefined;
  const description =
    decodeEntities(
      metaContent(html, "og:description") ||
        metaName(html, "description") ||
        "",
    ) || undefined;

  const channelId = extractYouTubeChannelId(html, input.url);
  const items: string[] = [];

  if (channelId) {
    try {
      const rss = await fetchText(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
      );
      const entries = [...rss.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(
        0,
        MAX_ITEMS,
      );
      for (const [, entry] of entries) {
        const vTitle = decodeEntities(
          entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "",
        );
        const link =
          entry.match(/<link[^>]+href="([^"]+)"/)?.[1] ??
          entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
        const desc = decodeEntities(
          entry.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ??
            "",
        )
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 180);
        if (vTitle) {
          items.push(
            [vTitle, link ? `(${link})` : null, desc ? `- ${desc}` : null]
              .filter(Boolean)
              .join(" "),
          );
        }
      }
    } catch {
      // RSS optional
    }
  }

  // Single video page: keep title + description even without RSS
  if (!items.length && title) {
    items.push(title);
  }

  if (!title && !description && !items.length) {
    return {
      label: input.label,
      url: input.url,
      kind: "youtube",
      ok: false,
      error: "Could not extract public YouTube metadata",
    };
  }

  return {
    label: input.label,
    url: input.url,
    kind: "youtube",
    ok: true,
    title,
    summary: clip(
      [
        description,
        channelId ? `Channel ID: ${channelId}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      MAX_SUMMARY_CHARS,
    ),
    items: items.length ? items : undefined,
  };
}

async function fetchTelegram(
  input: PublicSourceInput,
): Promise<PublicSourceSnapshot> {
  const previewUrl = toTelegramPreviewUrl(input.url);
  if (!previewUrl) {
    return {
      label: input.label,
      url: input.url,
      kind: "telegram",
      ok: false,
      error:
        "Invite-only or private Telegram links rarely expose public posts; could not build a public preview URL",
    };
  }

  const html = await fetchText(previewUrl);
  const title =
    decodeEntities(htmlTitle(html) || metaContent(html, "og:title")) ||
    undefined;
  const description =
    decodeEntities(
      metaContent(html, "og:description") ||
        metaName(html, "description") ||
        "",
    ) || undefined;

  const rawMsgs = [
    ...html.matchAll(
      /class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/g,
    ),
  ]
    .map((m) => stripTags(m[1] ?? "").replace(/\s+/g, " ").trim())
    .filter((t) => t.length > 8)
    .slice(0, MAX_ITEMS);

  if (!title && !description && !rawMsgs.length) {
    return {
      label: input.label,
      url: input.url,
      kind: "telegram",
      ok: false,
      error: "No public Telegram posts visible (private/invite or blocked)",
    };
  }

  return {
    label: input.label,
    url: previewUrl,
    kind: "telegram",
    ok: true,
    title,
    summary: clip(description ?? "", MAX_SUMMARY_CHARS) || undefined,
    items: rawMsgs.length ? rawMsgs.map((m) => clip(m, 280)) : undefined,
  };
}

async function fetchGenericPage(
  input: PublicSourceInput,
  kind: PublicSourceKind,
): Promise<PublicSourceSnapshot> {
  const html = await fetchText(input.url);
  const title =
    decodeEntities(
      metaContent(html, "og:title") ||
        metaContent(html, "twitter:title") ||
        htmlTitle(html),
    ) || undefined;
  const description =
    decodeEntities(
      metaContent(html, "og:description") ||
        metaContent(html, "twitter:description") ||
        metaName(html, "description") ||
        "",
    ) || undefined;

  const bodyText = extractVisibleText(html);
  const summary = clip(
    [description, bodyText].filter(Boolean).join("\n\n"),
    MAX_SUMMARY_CHARS,
  );

  // Platform pages sometimes bury useful JSON strings
  const items: string[] = [];
  if (kind === "instagram" || kind === "tiktok") {
    const jsonBlobs = html.match(
      /"biography":"((?:\\.|[^"\\])*)"|"signature":"((?:\\.|[^"\\])*)"|"desc":"((?:\\.|[^"\\])*)"/g,
    );
    if (jsonBlobs) {
      for (const blob of jsonBlobs.slice(0, 6)) {
        const m = blob.match(/:"((?:\\.|[^"\\])*)"/);
        if (!m?.[1]) continue;
        const decoded = decodeJsonString(m[1]).replace(/\s+/g, " ").trim();
        if (decoded.length > 12) items.push(clip(decoded, 220));
      }
    }
  }

  const usefulSummary =
    summary &&
    summary.length > 40 &&
    !/^(log in|sign up|instagram|tiktok|linkedin|x\.com)/i.test(summary)
      ? summary
      : "";
  const usefulTitle =
    title &&
    !/^(instagram|tiktok|linkedin|x|twitter|log in|sign up)\b/i.test(title)
      ? title
      : title && usefulSummary
        ? title
        : undefined;

  if (!usefulTitle && !usefulSummary && !items.length) {
    return {
      label: input.label,
      url: input.url,
      kind,
      ok: false,
      error:
        kind === "instagram" || kind === "tiktok" || kind === "x"
          ? "Public profile text blocked or empty (login wall / sparse meta)"
          : "Page returned no extractable public text",
    };
  }

  return {
    label: input.label,
    url: input.url,
    kind,
    ok: true,
    title: usefulTitle || title,
    summary: usefulSummary || undefined,
    items: items.length ? dedupePreserve(items).slice(0, 8) : undefined,
  };
}

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.8",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    const slice = buf.byteLength > MAX_HTML_BYTES ? buf.slice(0, MAX_HTML_BYTES) : buf;
    return new TextDecoder("utf-8", { fatal: false }).decode(slice);
  } finally {
    clearTimeout(timer);
  }
}

function toTelegramPreviewUrl(url: string): string | null {
  try {
    const u = new URL(normalizeHttpUrl(url) ?? url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    // Private invite hashes
    if (parts[0]?.startsWith("+") || parts[0] === "joinchat") return null;
    const username = parts[0]?.replace(/^@/, "");
    if (!username || !/^[A-Za-z0-9_]{3,}$/.test(username)) return null;
    if (parts[0] === "s" && parts[1]) {
      return `https://t.me/s/${parts[1]}`;
    }
    return `https://t.me/s/${username}`;
  } catch {
    return null;
  }
}

function extractYouTubeChannelId(html: string, url: string): string | null {
  const fromUrl = url.match(/youtube\.com\/channel\/(UC[\w-]+)/i)?.[1];
  if (fromUrl) return fromUrl;

  const patterns = [
    /"externalId":"(UC[\w-]+)"/,
    /"channelId":"(UC[\w-]+)"/,
    /youtube\.com\/channel\/(UC[\w-]+)/i,
    /<meta[^>]+itemprop="channelId"[^>]+content="(UC[\w-]+)"/i,
    /browse_id":"(UC[\w-]+)"/,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

function extractVisibleText(html: string): string {
  let cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const main =
    cleaned.match(/<main[\s\S]*?<\/main>/i)?.[0] ||
    cleaned.match(/<article[\s\S]*?<\/article>/i)?.[0] ||
    cleaned.match(/<body[\s\S]*?<\/body>/i)?.[0] ||
    cleaned;

  return clip(stripTags(main).replace(/\s+/g, " ").trim(), MAX_SUMMARY_CHARS);
}

function htmlTitle(html: string): string {
  return stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
}

function metaContent(html: string, property: string): string {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escapeRegExp(property)}["'][^>]+content=["']([^"']*)["'][^>]*>|<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escapeRegExp(property)}["'][^>]*>`,
    "i",
  );
  const m = html.match(re);
  return (m?.[1] || m?.[2] || "").trim();
}

function metaName(html: string, name: string): string {
  return metaContent(html, name);
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " "));
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCharCode(parseInt(n, 16)),
    );
}

function decodeJsonString(s: string): string {
  try {
    return JSON.parse(`"${s}"`);
  } catch {
    return s.replace(/\\n/g, " ").replace(/\\"/g, '"');
  }
}

function normalizeHttpUrl(url?: string | null): string | null {
  if (!url?.trim()) return null;
  let raw = url.trim();
  if (!/^https?:\/\//i.test(raw)) {
    if (/^(t\.me|telegram\.me)\//i.test(raw)) raw = `https://${raw}`;
    else if (/^www\./i.test(raw)) raw = `https://${raw}`;
    else if (/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/|$)/.test(raw))
      raw = `https://${raw}`;
    else return null;
  }
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function safeHostname(url: string): string | null {
  try {
    return new URL(normalizeHttpUrl(url) ?? url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function cleanTrailingPunctuation(url: string): string {
  return url.replace(/[),.;]+$/g, "");
}

function dedupeUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of urls) {
    const n = normalizeHttpUrl(u);
    if (!n) continue;
    const key = n.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(n);
  }
  return out;
}

function dedupePreserve(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
