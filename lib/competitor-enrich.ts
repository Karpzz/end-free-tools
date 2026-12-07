/**
 * Enrich competitor profiles with free/public avatars and normalize handles.
 */

import { freeAvatarUrl } from "@/lib/avatar-urls";
import type {
  CompetitorProfile,
  CompetitorResearchEvidence,
  EvidenceMediaItem,
} from "@/lib/competitor-research";
import type { PublicSourceSnapshot } from "@/lib/public-content";

function cleanHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.trim().match(/@?([A-Za-z0-9._]{2,30})/);
  return m?.[1]?.toLowerCase() ?? null;
}

function guessHandleFromName(name: string): string | null {
  const trimmed = name.trim();
  if (/^@?[A-Za-z0-9._]{2,30}$/.test(trimmed)) {
    return trimmed.replace(/^@/, "").toLowerCase();
  }
  // "Gary Vaynerchuk" → try common slug forms later via Unavatar google;
  // only return a handle-like token when it looks like one.
  const compact = trimmed.toLowerCase().replace(/[^a-z0-9._]/g, "");
  if (compact.length >= 3 && compact.length <= 30 && /[a-z]/.test(compact)) {
    return compact;
  }
  return null;
}

export { freeAvatarUrl };

export function evidenceFromPublicSnapshots(
  snapshots: PublicSourceSnapshot[],
): CompetitorResearchEvidence | null {
  const ig = snapshots.find(
    (s) => s.ok && s.kind === "instagram" && (s.mediaItems?.length ?? 0) > 0,
  );
  if (!ig?.mediaItems?.length) return null;

  const ownMedia: EvidenceMediaItem[] = ig.mediaItems.map((m) => ({
    code: m.code,
    url: m.url,
    kind: m.kind,
    caption: m.caption,
    playCount: m.playCount,
    likeCount: m.likeCount,
    commentCount: m.commentCount,
    thumbUrl: m.thumbUrl,
    videoUrl: m.videoUrl,
    takenAt: m.takenAt ?? null,
    isPinned: Boolean(m.isPinned),
    hookGuess: m.hookGuess ?? null,
    formatGuess: m.formatGuess ?? null,
    transcriptExcerpt: m.transcriptExcerpt ?? null,
    visualBrief: m.visualBrief ?? null,
  }));

  return {
    ownMedia,
    sourceLabel: ig.profileHandle
      ? `@${ig.profileHandle}`
      : ig.title || ig.label,
  };
}

/**
 * Normalize to 10 competitors and attach real avatar URLs from the open web.
 */
export async function enrichCompetitors(
  competitors: CompetitorProfile[],
  opts?: { knownCompetitorsText?: string },
): Promise<CompetitorProfile[]> {
  const knownHandles = extractHandles(opts?.knownCompetitorsText);

  const list = competitors.slice(0, 10).map((c) => {
    const fromKnown =
      knownHandles.find((h) =>
        c.name.toLowerCase().includes(h.replace(/\./g, "")),
      ) ||
      knownHandles.find((h) =>
        (c.instagramHandle || "").toLowerCase().includes(h),
      );

    const handle =
      cleanHandle(c.instagramHandle) ||
      fromKnown ||
      guessHandleFromName(c.name);

    const profileUrl =
      c.profileUrl ||
      (handle ? `https://www.instagram.com/${handle}/` : null) ||
      c.website;

    return {
      ...c,
      instagramHandle: handle,
      profileUrl,
      imageUrl: c.imageUrl?.startsWith("http") ? c.imageUrl : null,
    };
  });

  const { resolveCompetitorAvatar } = await import(
    "@/lib/resolve-competitor-avatar"
  );

  const upgraded = await Promise.all(
    list.map(async (c) => {
      try {
        const pic = await resolveCompetitorAvatar({
          name: c.name,
          instagramHandle: c.instagramHandle,
          website: c.website,
          profileUrl: c.profileUrl,
        });
        if (!pic) {
          return {
            ...c,
            imageUrl:
              freeAvatarUrl({
                name: c.name,
                instagramHandle: c.instagramHandle,
                website: c.website,
              }) || c.imageUrl,
          };
        }
        return {
          ...c,
          imageUrl: pic,
        };
      } catch {
        return {
          ...c,
          imageUrl:
            freeAvatarUrl({
              name: c.name,
              instagramHandle: c.instagramHandle,
              website: c.website,
            }) || c.imageUrl,
        };
      }
    }),
  );

  return upgraded;
}

function extractHandles(text?: string): string[] {
  if (!text) return [];
  const matches = text.match(/@([A-Za-z0-9._]{2,30})/g) || [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}
