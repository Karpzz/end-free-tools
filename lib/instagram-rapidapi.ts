/**
 * Instagram reels + posts via RapidAPI instagram-scraper-20251.
 * Env: RAPIDAPI_KEY, optional RAPIDAPI_IG_HOST
 *
 * Endpoints:
 * - GET /userreels/?username_or_id=&pagination_token=
 * - GET /userposts/?username_or_id=&pagination_token=
 * Items include thumbnail_url, video_url, caption, play/like counts.
 */

export type IgMediaKind = "reel" | "post";

export type IgMediaSummary = {
  kind: IgMediaKind;
  code: string;
  url: string;
  caption: string | null;
  playCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  viewCount: number | null;
  productType: string | null;
  countsDisabled: boolean;
  username: string | null;
  fullName: string | null;
  /** Direct CDN mp4 when present. */
  videoUrl: string | null;
  /** Cover / frame thumbnail. */
  thumbUrl: string | null;
  /** Unix seconds when the post was created. */
  takenAt: number | null;
  /** True when Instagram marks the item as pinned / timeline pinned. */
  isPinned: boolean;
  /** Owner avatar when the feed item embeds it. */
  ownerProfilePicUrl: string | null;
};

export type IgProfileFetchResult = {
  username: string;
  reels: IgMediaSummary[];
  posts: IgMediaSummary[];
  reelsPages: number;
  postsPages: number;
};

export type IgUserInfo = {
  username: string;
  fullName: string | null;
  biography: string | null;
  profilePicUrl: string | null;
  profileUrl: string;
  followerCount: number | null;
  followingCount: number | null;
  mediaCount: number | null;
};

const DEFAULT_HOST = "instagram-scraper-20251.p.rapidapi.com";
const MAX_ITEMS = 40;
const MAX_PAGES = 3;

export function getRapidApiKey(): string | null {
  return (
    process.env.RAPIDAPI_KEY?.trim() ||
    process.env.RAPID_API_KEY?.trim() ||
    null
  );
}

export function getIgRapidHost(): string {
  return (
    process.env.RAPIDAPI_IG_HOST?.trim() ||
    process.env.RAPIDAPI_HOST?.trim() ||
    DEFAULT_HOST
  );
}

/** Extract Instagram username from profile / reels / reel URLs. */
export function extractInstagramUsername(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^@?[A-Za-z0-9._]{1,30}$/.test(trimmed) && !trimmed.includes("/")) {
    return trimmed.replace(/^@/, "").toLowerCase();
  }

  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const u = new URL(withProto);
    if (!u.hostname.includes("instagram.com")) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    const skip = new Set([
      "reel",
      "reels",
      "p",
      "tv",
      "stories",
      "explore",
      "accounts",
    ]);
    if (skip.has(parts[0].toLowerCase())) return null;
    const user = parts[0].replace(/^@/, "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(user)) return null;
    return user.toLowerCase();
  } catch {
    return null;
  }
}

export async function fetchInstagramProfileContent(
  usernameOrUrl: string,
  opts?: { maxItems?: number; maxPages?: number },
): Promise<IgProfileFetchResult> {
  const apiKey = getRapidApiKey();
  if (!apiKey) {
    throw new Error(
      "RAPIDAPI_KEY is not configured. Add it to END-FreeTools/.env",
    );
  }

  const username = extractInstagramUsername(usernameOrUrl);
  if (!username) {
    throw new Error(
      "Could not parse Instagram username from URL (need profile or /reels/ link).",
    );
  }

  const host = getIgRapidHost();
  const maxItems = opts?.maxItems ?? MAX_ITEMS;
  const maxPages = opts?.maxPages ?? MAX_PAGES;

  const [reelsSettled, postsSettled] = await Promise.allSettled([
    paginateFeed({
      host,
      apiKey,
      username,
      maxItems,
      maxPages,
      path: "userreels",
      kind: "reel",
    }),
    paginateFeed({
      host,
      apiKey,
      username,
      maxItems,
      maxPages,
      path: "userposts",
      kind: "post",
    }),
  ]);

  const reelsResult =
    reelsSettled.status === "fulfilled"
      ? reelsSettled.value
      : { items: [], pagesFetched: 0 };
  const postsResult =
    postsSettled.status === "fulfilled"
      ? postsSettled.value
      : { items: [], pagesFetched: 0 };

  if (
    reelsSettled.status === "rejected" &&
    postsSettled.status === "rejected"
  ) {
    const reelErr =
      reelsSettled.reason instanceof Error
        ? reelsSettled.reason.message
        : "reels failed";
    const postErr =
      postsSettled.reason instanceof Error
        ? postsSettled.reason.message
        : "posts failed";
    throw new Error(
      `Instagram fetch failed - reels: ${reelErr}; posts: ${postErr}`,
    );
  }

  return {
    username,
    reels: reelsResult.items,
    posts: postsResult.items,
    reelsPages: reelsResult.pagesFetched,
    postsPages: postsResult.pagesFetched,
  };
}

/** Best-effort profile metadata (avatar, bio, counts). Soft-fails to null. */
export async function fetchInstagramUserInfo(
  usernameOrUrl: string,
): Promise<IgUserInfo | null> {
  const apiKey = getRapidApiKey();
  if (!apiKey) return null;

  const username = extractInstagramUsername(usernameOrUrl);
  if (!username) return null;

  const host = getIgRapidHost();
  // 20251 accepts several query shapes - try the ones that match working feed endpoints.
  const paramVariants = [
    { username_or_id: username },
    { username_or_id_or_url: username },
    { username },
  ] as const;

  for (const params of paramVariants) {
    try {
      const url = new URL(`https://${host}/userinfo/`);
      for (const [k, v] of Object.entries(params)) {
        url.searchParams.set(k, v);
      }
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: {
          "x-rapidapi-key": apiKey,
          "x-rapidapi-host": host,
        },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const user = unwrapUserInfo(json);
      if (!user) continue;

      const pic =
        firstString(user, [
          "profile_pic_url_hd",
          "profile_pic_url",
          "profile_pic",
          "profilePicUrl",
        ]) || null;
      if (!pic) continue;

      const handle =
        firstString(user, ["username", "user_name"])?.replace(/^@/, "") ||
        username;

      return {
        username: handle,
        fullName: firstString(user, ["full_name", "fullName", "name"]),
        biography: firstString(user, [
          "biography",
          "bio",
          "biography_with_entities",
        ]),
        profilePicUrl: pic,
        profileUrl: `https://www.instagram.com/${handle}/`,
        followerCount: numOrNull(
          user.follower_count ?? user.followers ?? user.edge_followed_by,
        ),
        followingCount: numOrNull(
          user.following_count ?? user.following ?? user.edge_follow,
        ),
        mediaCount: numOrNull(user.media_count ?? user.posts_count),
      };
    } catch {
      /* try next param shape */
    }
  }

  // Fallback: first reel/post often embeds the owner's profile_pic_url.
  try {
    const feed = await fetchInstagramProfileContent(username, {
      maxItems: 4,
      maxPages: 1,
    });
    const pic = extractOwnerPicFromFeed(feed);
    if (pic) {
      return {
        username,
        fullName:
          feed.reels.find((r) => r.fullName)?.fullName ||
          feed.posts.find((p) => p.fullName)?.fullName ||
          null,
        biography: null,
        profilePicUrl: pic,
        profileUrl: `https://www.instagram.com/${username}/`,
        followerCount: null,
        followingCount: null,
        mediaCount: null,
      };
    }
  } catch {
    /* ignore */
  }

  return null;
}

function extractOwnerPicFromFeed(feed: IgProfileFetchResult): string | null {
  for (const m of [...feed.reels, ...feed.posts]) {
    if (m.ownerProfilePicUrl?.startsWith("http")) return m.ownerProfilePicUrl;
  }
  return null;
}

function unwrapUserInfo(json: unknown): Record<string, unknown> | null {
  if (!json || typeof json !== "object") return null;
  const root = json as Record<string, unknown>;
  const candidates = [
    root.data,
    root.user,
    root.result,
    (root.data as Record<string, unknown> | undefined)?.user,
    (root.data as Record<string, unknown> | undefined)?.data,
    root,
  ];
  for (const c of candidates) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    if (
      typeof o.username === "string" ||
      typeof o.profile_pic_url === "string" ||
      typeof o.profile_pic_url_hd === "string" ||
      typeof o.pk === "string" ||
      typeof o.pk === "number" ||
      typeof o.id === "string"
    ) {
      return o;
    }
  }
  return null;
}

function firstString(
  obj: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

/** @deprecated Prefer fetchInstagramProfileContent */
export async function fetchInstagramUserReels(
  usernameOrUrl: string,
  opts?: { maxReels?: number; maxPages?: number },
): Promise<{
  username: string;
  reels: IgMediaSummary[];
  pagesFetched: number;
}> {
  const result = await fetchInstagramProfileContent(usernameOrUrl, {
    maxItems: opts?.maxReels,
    maxPages: opts?.maxPages,
  });
  return {
    username: result.username,
    reels: result.reels,
    pagesFetched: result.reelsPages,
  };
}

async function paginateFeed(args: {
  host: string;
  apiKey: string;
  username: string;
  maxItems: number;
  maxPages: number;
  path: "userreels" | "userposts";
  kind: IgMediaKind;
}): Promise<{ items: IgMediaSummary[]; pagesFetched: number }> {
  const items: IgMediaSummary[] = [];
  let paginationToken = "";
  let pagesFetched = 0;

  while (pagesFetched < args.maxPages && items.length < args.maxItems) {
    const page = await fetchFeedPage({
      host: args.host,
      apiKey: args.apiKey,
      username: args.username,
      paginationToken,
      path: args.path,
      kind: args.kind,
    });
    pagesFetched += 1;

    for (const item of page.items) {
      if (items.some((r) => r.code === item.code)) continue;
      items.push(item);
      if (items.length >= args.maxItems) break;
    }

    if (!page.paginationToken || page.items.length === 0) break;
    paginationToken = page.paginationToken;
  }

  return { items, pagesFetched };
}

async function fetchFeedPage(args: {
  host: string;
  apiKey: string;
  username: string;
  paginationToken: string;
  path: "userreels" | "userposts";
  kind: IgMediaKind;
}): Promise<{ items: IgMediaSummary[]; paginationToken: string }> {
  const url = new URL(`https://${args.host}/${args.path}/`);
  url.searchParams.set("username_or_id", args.username);
  if (args.paginationToken) {
    url.searchParams.set("pagination_token", args.paginationToken);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "x-rapidapi-host": args.host,
        "x-rapidapi-key": args.apiKey,
      },
      signal: controller.signal,
      cache: "no-store",
    });

    const text = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        `Instagram ${args.path} API returned non-JSON (HTTP ${res.status})`,
      );
    }

    const apiError = readApiError(data);
    if (!res.ok || apiError) {
      throw new Error(
        apiError || `Instagram ${args.path} API HTTP ${res.status}`,
      );
    }

    const root = data as {
      data?: { items?: unknown[]; count?: number };
      pagination_token?: string;
      items?: unknown[];
    };
    const rawList = Array.isArray(root.data?.items)
      ? root.data.items
      : Array.isArray(root.items)
        ? root.items
        : [];

    const items = rawList
      .map((raw) => parseMediaItem(raw, args.kind))
      .filter((r): r is IgMediaSummary => Boolean(r));

    return {
      items,
      paginationToken:
        typeof root.pagination_token === "string" ? root.pagination_token : "",
    };
  } finally {
    clearTimeout(timer);
  }
}

function readApiError(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  for (const key of ["error", "message", "detail"]) {
    if (typeof o[key] === "string" && o[key]) {
      // RapidAPI sometimes returns generic OK messages - ignore empty/noise
      const msg = o[key] as string;
      if (/not found|required|invalid|denied|unauthorized|limit/i.test(msg)) {
        return msg;
      }
      if (key === "error") return msg;
    }
  }
  return null;
}

function parseMediaItem(
  raw: unknown,
  kind: IgMediaKind,
): IgMediaSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;

  // Support both flat 20251 items and older node/media nesting.
  const media =
    item.node && typeof item.node === "object"
      ? ((item.node as Record<string, unknown>).media &&
        typeof (item.node as Record<string, unknown>).media === "object"
          ? ((item.node as Record<string, unknown>).media as Record<
              string,
              unknown
            >)
          : (item.node as Record<string, unknown>))
      : item;

  const code = typeof media.code === "string" ? media.code : null;
  if (!code) return null;

  const user =
    media.user && typeof media.user === "object"
      ? (media.user as Record<string, unknown>)
      : {};

  const productType =
    typeof media.product_type === "string" ? media.product_type : null;
  const isReel = kind === "reel" || productType === "clips";
  const permalink = isReel
    ? `https://www.instagram.com/reel/${code}/`
    : `https://www.instagram.com/p/${code}/`;

  return {
    kind: isReel ? "reel" : "post",
    code,
    url: permalink,
    caption: extractCaption(media.caption),
    playCount:
      numOrNull(media.play_count) ??
      numOrNull(media.ig_play_count) ??
      numOrNull(media.fb_play_count),
    likeCount: numOrNull(media.like_count) ?? numOrNull(media.ig_like_count),
    commentCount:
      numOrNull(media.comment_count) ?? numOrNull(media.ig_comment_count),
    viewCount: numOrNull(media.view_count),
    productType,
    countsDisabled: Boolean(media.like_and_view_counts_disabled),
    username: typeof user.username === "string" ? user.username : null,
    fullName: typeof user.full_name === "string" ? user.full_name : null,
    videoUrl: extractVideoUrl(media),
    thumbUrl: extractThumbUrl(media),
    takenAt: extractTakenAt(media),
    isPinned: extractIsPinned(media),
    ownerProfilePicUrl:
      firstString(user, [
        "profile_pic_url_hd",
        "profile_pic_url",
        "profile_pic",
      ]) || null,
  };
}

function extractTakenAt(media: Record<string, unknown>): number | null {
  const candidates = [
    media.taken_at,
    media.taken_at_ts,
    media.device_timestamp,
    media.caption && typeof media.caption === "object"
      ? (media.caption as Record<string, unknown>).created_at
      : null,
  ];
  for (const raw of candidates) {
    const n = numOrNull(raw);
    if (n == null) continue;
    // Instagram usually returns seconds; some feeds use ms.
    return n > 10_000_000_000 ? Math.floor(n / 1000) : n;
  }
  return null;
}

function extractIsPinned(media: Record<string, unknown>): boolean {
  if (media.is_pinned === true || media.pinned === true) return true;
  if (media.timeline_pinned_user_ids != null) {
    const ids = media.timeline_pinned_user_ids;
    if (Array.isArray(ids) && ids.length > 0) return true;
    if (typeof ids === "string" && ids.trim()) return true;
  }
  if (Array.isArray(media.clips_tab_pinned_user_ids)) {
    if ((media.clips_tab_pinned_user_ids as unknown[]).length > 0) return true;
  }
  return false;
}

function extractCaption(caption: unknown): string | null {
  if (!caption) return null;
  if (typeof caption === "string") {
    const t = caption.trim();
    return t || null;
  }
  if (typeof caption === "object" && caption) {
    const text = (caption as { text?: unknown }).text;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  return null;
}

function extractVideoUrl(media: Record<string, unknown>): string | null {
  if (typeof media.video_url === "string" && media.video_url.startsWith("http")) {
    return media.video_url;
  }
  const direct = firstVideoFromVersions(media.video_versions);
  if (direct) return direct;

  const carousel = Array.isArray(media.carousel_media)
    ? media.carousel_media
    : [];
  for (const slide of carousel) {
    if (!slide || typeof slide !== "object") continue;
    const s = slide as Record<string, unknown>;
    if (typeof s.video_url === "string" && s.video_url.startsWith("http")) {
      return s.video_url;
    }
    const url = firstVideoFromVersions(s.video_versions);
    if (url) return url;
  }
  return null;
}

function firstVideoFromVersions(versions: unknown): string | null {
  if (!Array.isArray(versions)) return null;
  const ranked = versions
    .filter(
      (v): v is Record<string, unknown> => Boolean(v) && typeof v === "object",
    )
    .map((v) => ({
      url: typeof v.url === "string" ? v.url : null,
      width: typeof v.width === "number" ? v.width : 0,
    }))
    .filter((v) => v.url)
    .sort((a, b) => b.width - a.width);
  return ranked[0]?.url ?? null;
}

function extractThumbUrl(media: Record<string, unknown>): string | null {
  for (const key of ["thumbnail_url", "display_uri", "display_url", "image_url"]) {
    const v = media[key];
    if (typeof v === "string" && v.startsWith("http")) return v;
  }

  // 20251 uses image_versions (not always image_versions2)
  const versions = media.image_versions2 ?? media.image_versions;
  const bag =
    versions && typeof versions === "object"
      ? (versions as Record<string, unknown>)
      : null;
  const candidates = Array.isArray(bag?.candidates)
    ? bag.candidates
    : Array.isArray(versions)
      ? versions
      : [];
  const ranked = candidates
    .filter(
      (v): v is Record<string, unknown> => Boolean(v) && typeof v === "object",
    )
    .map((v) => ({
      url: typeof v.url === "string" ? v.url : null,
      width: typeof v.width === "number" ? v.width : 0,
    }))
    .filter((v) => v.url)
    .sort((a, b) => b.width - a.width);
  if (ranked[0]?.url) return ranked[0].url;

  const carousel = Array.isArray(media.carousel_media)
    ? media.carousel_media
    : [];
  for (const slide of carousel) {
    if (!slide || typeof slide !== "object") continue;
    const nested = extractThumbUrl(slide as Record<string, unknown>);
    if (nested) return nested;
  }
  return null;
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function engagementScore(m: IgMediaSummary): number {
  return (
    (m.playCount ?? 0) * 1 +
    (m.likeCount ?? 0) * 8 +
    (m.commentCount ?? 0) * 20
  );
}

/** Format reels + posts for Claude prompt grounding. */
export function formatIgProfileForPrompt(result: IgProfileFetchResult): {
  title: string;
  summary: string;
  items: string[];
} {
  const all = dedupeByCode([...result.reels, ...result.posts]);
  const sorted = [...all].sort(
    (a, b) => engagementScore(b) - engagementScore(a),
  );

  const withCaptions = sorted.filter((m) => m.caption);
  const withVideo = sorted.filter((m) => m.videoUrl);
  const plays = sorted
    .map((m) => m.playCount)
    .filter((n): n is number => n != null);
  const likes = sorted
    .map((m) => m.likeCount)
    .filter((n): n is number => n != null);

  const displayName =
    sorted.find((m) => m.fullName)?.fullName ||
    result.reels.find((m) => m.fullName)?.fullName ||
    result.posts.find((m) => m.fullName)?.fullName;

  const title = [
    displayName,
    `Instagram @${result.username}`,
    `${result.reels.length} reels + ${result.posts.length} posts`,
  ]
    .filter(Boolean)
    .join(" · ");

  const summary = [
    `Instagram @${result.username}`,
    `Fetched ${result.reels.length} reels (${result.reelsPages} page(s)) and ${result.posts.length} posts (${result.postsPages} page(s)) via instagram-scraper-20251.`,
    plays.length
      ? `Plays - top ${Math.max(...plays).toLocaleString()} · avg ${Math.round(plays.reduce((a, b) => a + b, 0) / plays.length).toLocaleString()}`
      : null,
    likes.length
      ? `Likes - top ${Math.max(...likes).toLocaleString()} · avg ${Math.round(likes.reduce((a, b) => a + b, 0) / likes.length).toLocaleString()}`
      : null,
    `${withCaptions.length} with captions · ${withVideo.length} with downloadable video.`,
  ]
    .filter(Boolean)
    .join("\n");

  const items = sorted.slice(0, 28).map((m) => {
    const stats = [
      m.kind,
      m.playCount != null ? `${m.playCount.toLocaleString()} plays` : null,
      m.likeCount != null ? `${m.likeCount.toLocaleString()} likes` : null,
      m.commentCount != null
        ? `${m.commentCount.toLocaleString()} comments`
        : null,
      m.videoUrl ? "has_video" : null,
    ]
      .filter(Boolean)
      .join(", ");
    const caption = m.caption
      ? ` - "${clip(m.caption.replace(/\s+/g, " "), 160)}"`
      : "";
    return `${m.url} (${stats})${caption}`;
  });

  return { title, summary, items };
}

/** @deprecated Prefer formatIgProfileForPrompt */
export function formatIgReelsForPrompt(result: {
  username: string;
  reels: IgMediaSummary[];
  pagesFetched: number;
}): {
  title: string;
  summary: string;
  items: string[];
} {
  return formatIgProfileForPrompt({
    username: result.username,
    reels: result.reels,
    posts: [],
    reelsPages: result.pagesFetched,
    postsPages: 0,
  });
}

function dedupeByCode(items: IgMediaSummary[]): IgMediaSummary[] {
  const seen = new Set<string>();
  const out: IgMediaSummary[] = [];
  for (const item of items) {
    if (seen.has(item.code)) {
      const idx = out.findIndex((x) => x.code === item.code);
      if (idx >= 0) {
        const prev = out[idx];
        out[idx] = {
          ...prev,
          caption: prev.caption || item.caption,
          playCount: prev.playCount ?? item.playCount,
          likeCount: pickMaxNull(prev.likeCount, item.likeCount),
          commentCount: pickMaxNull(prev.commentCount, item.commentCount),
          viewCount: prev.viewCount ?? item.viewCount,
          fullName: prev.fullName || item.fullName,
          username: prev.username || item.username,
          videoUrl: prev.videoUrl || item.videoUrl,
          thumbUrl: prev.thumbUrl || item.thumbUrl,
          takenAt: prev.takenAt ?? item.takenAt,
          isPinned: prev.isPinned || item.isPinned,
          ownerProfilePicUrl:
            prev.ownerProfilePicUrl || item.ownerProfilePicUrl,
        };
      }
      continue;
    }
    seen.add(item.code);
    out.push(item);
  }
  return out;
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function pickMaxNull(a: number | null, b: number | null): number | null {
  if (a == null && b == null) return null;
  return Math.max(a ?? 0, b ?? 0);
}
