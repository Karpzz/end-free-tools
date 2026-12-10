/**
 * Best-effort Instagram media understanding:
 * download CDN video → sample frames (ffmpeg) → Whisper transcript → Claude vision.
 * Caps volume so free-tool generations stay affordable.
 */

import path from "path";

import { getAnthropicApiKey } from "@/lib/claude";
import type { IgMediaSummary } from "@/lib/instagram-rapidapi";
import {
  analyzeLocalVideoFile,
  clip,
  downloadVideoToFile,
  getOpenAiKey,
  withTempDir,
} from "@/lib/video-analyze";

export type IgMediaAnalysis = {
  code: string;
  url: string;
  caption: string | null;
  playCount: number | null;
  likeCount: number | null;
  transcript: string | null;
  visualBrief: string | null;
  hookGuess: string | null;
  formatGuess: string | null;
  whyItWorks: string | null;
  error?: string;
};

function analyzeEnabled(): boolean {
  const raw = process.env.IG_ANALYZE_ENABLED?.trim().toLowerCase();
  if (raw === "0" || raw === "false" || raw === "off") return false;
  return true;
}

function maxAnalyzeCount(): number {
  const n = Number(process.env.IG_ANALYZE_MAX ?? "3");
  if (!Number.isFinite(n) || n <= 0) return 3;
  return Math.min(5, Math.floor(n));
}

function engagementScore(m: IgMediaSummary): number {
  return (
    (m.playCount ?? 0) * 1 +
    (m.likeCount ?? 0) * 8 +
    (m.commentCount ?? 0) * 20
  );
}

/**
 * Analyze top outperformers that have a downloadable video URL.
 */
export async function analyzeTopIgMedia(
  media: IgMediaSummary[],
  opts?: {
    max?: number;
    onProgress?: (label: string, done: number, total: number) => void | Promise<void>;
  },
): Promise<IgMediaAnalysis[]> {
  if (!analyzeEnabled()) return [];
  if (!getOpenAiKey() || !getAnthropicApiKey()) return [];

  const max = opts?.max ?? maxAnalyzeCount();
  const candidates = [...media]
    .filter((m) => Boolean(m.videoUrl))
    .sort((a, b) => engagementScore(b) - engagementScore(a))
    .slice(0, max);

  if (!candidates.length) return [];

  const out: IgMediaAnalysis[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    await opts?.onProgress?.(
      `Watching / transcribing ${item.code} (${i + 1}/${candidates.length})`,
      i,
      candidates.length,
    );
    try {
      out.push(await analyzeOne(item));
    } catch (e) {
      out.push({
        code: item.code,
        url: item.url,
        caption: item.caption,
        playCount: item.playCount,
        likeCount: item.likeCount,
        transcript: null,
        visualBrief: null,
        hookGuess: null,
        formatGuess: null,
        whyItWorks: null,
        error: e instanceof Error ? e.message : "Analyze failed",
      });
    }
  }

  await opts?.onProgress?.(
    `Media analysis done (${out.filter((a) => !a.error).length}/${candidates.length})`,
    candidates.length,
    candidates.length,
  );

  return out;
}

export function formatIgAnalysesForPrompt(
  analyses: IgMediaAnalysis[],
): string | null {
  if (!analyses.length) return null;
  const blocks = analyses.map((a, idx) => {
    if (a.error) {
      return `${idx + 1}. ${a.url} - analysis failed: ${a.error}`;
    }
    return [
      `${idx + 1}. ${a.url}`,
      a.playCount != null || a.likeCount != null
        ? `Metrics: ${[
            a.playCount != null ? `${a.playCount.toLocaleString()} plays` : null,
            a.likeCount != null ? `${a.likeCount.toLocaleString()} likes` : null,
          ]
            .filter(Boolean)
            .join(", ")}`
        : null,
      a.caption ? `Caption: ${a.caption}` : null,
      a.hookGuess ? `Hook: ${a.hookGuess}` : null,
      a.formatGuess ? `Format: ${a.formatGuess}` : null,
      a.transcript ? `Transcript:\n${clip(a.transcript, 1200)}` : null,
      a.visualBrief ? `Visuals: ${a.visualBrief}` : null,
      a.whyItWorks ? `Why it works: ${a.whyItWorks}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  });

  return [
    "--- Watched Instagram media (transcript + frame understanding) ---",
    "These were actually downloaded, transcribed, and visually reviewed.",
    "Prefer these when explaining patterns, hooks, and script ideas.",
    "",
    ...blocks,
  ].join("\n\n");
}

async function analyzeOne(item: IgMediaSummary): Promise<IgMediaAnalysis> {
  if (!item.videoUrl) {
    throw new Error("No video URL on this media item");
  }

  return withTempDir("end-ig-", async (dir) => {
    const videoPath = path.join(dir, `${item.code}.mp4`);
    await downloadVideoToFile(item.videoUrl!, videoPath);
    const analyzed = await analyzeLocalVideoFile({
      videoPath,
      workDir: dir,
      fileName: `${item.code}.mp4`,
      frameCount: 4,
      purpose: "instagram",
      contextLines: [
        `Permalink: ${item.url}`,
        item.caption ? `Caption: ${item.caption}` : "Caption: (none)",
      ],
    });

    return {
      code: item.code,
      url: item.url,
      caption: item.caption,
      playCount: item.playCount,
      likeCount: item.likeCount,
      transcript: analyzed.transcript,
      visualBrief: analyzed.visualBrief,
      hookGuess: analyzed.hookGuess,
      formatGuess: analyzed.formatGuess,
      whyItWorks: analyzed.whyItWorks,
    };
  });
}
