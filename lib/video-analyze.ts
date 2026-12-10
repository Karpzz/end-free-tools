/**
 * Shared short-form video analysis: ffmpeg frames, Whisper transcript, Claude vision.
 * Used by Instagram outperformer analysis and the Editing free tool.
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";

import OpenAI from "openai";
import { toFile } from "openai";

import {
  createAnthropicClient,
  getAnthropicApiKey,
  getClaudeModel,
} from "@/lib/claude";
import {
  inferCaptionLayout,
  sanitizeCaptionLayout,
  type CaptionLayoutHint,
} from "@/lib/edit-caption-layout";
import { repairWordTimings } from "@/lib/edit-overlay";

const execFileAsync = promisify(execFile);

export const MAX_VIDEO_BYTES = 250_000_000;

export type VideoVisionBrief = {
  visualBrief: string | null;
  hookGuess: string | null;
  formatGuess: string | null;
  whyItWorks: string | null;
  frameNotes: string[];
  /** Face-aware burn-in placement from the sampled frames. */
  captionLayout: CaptionLayoutHint | null;
};

export type TranscriptWord = {
  word: string;
  start: number;
  end: number;
};

export type AnalyzedVideo = {
  durationSec: number;
  transcript: string | null;
  /** Word-level timings (seconds) when Whisper verbose_json succeeds. */
  words?: TranscriptWord[];
  visualBrief: string | null;
  hookGuess: string | null;
  formatGuess: string | null;
  whyItWorks: string | null;
  frameNotes: string[];
  fileName: string;
  /** Where burn-ins should sit so they stay clear of the speaker. */
  captionLayout?: CaptionLayoutHint | null;
};

export function getOpenAiKey(): string | null {
  return process.env.OPENAI_API_KEY?.trim() || null;
}

export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function safeParseJson(text: string): Record<string, unknown> | null {
  try {
    if (text.startsWith("{") && text.endsWith("}")) {
      return JSON.parse(text) as Record<string, unknown>;
    }
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenced?.[1]) return JSON.parse(fenced[1]) as Record<string, unknown>;
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

export async function withTempDir<T>(
  prefix: string,
  fn: (dir: string) => Promise<T>,
): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function downloadVideoToFile(
  url: string,
  dest: string,
  opts?: { referer?: string; maxBytes?: number },
): Promise<void> {
  const maxBytes = opts?.maxBytes ?? MAX_VIDEO_BYTES;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Referer: opts?.referer ?? "https://www.instagram.com/",
      },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Video download HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 10_000) throw new Error("Video download too small");
    if (buf.byteLength > maxBytes) {
      throw new Error("Video too large to analyze in free-tool path");
    }
    await fs.writeFile(dest, buf);
  } finally {
    clearTimeout(timer);
  }
}

export async function writeUploadToFile(
  file: File | Blob,
  dest: string,
  opts?: { maxBytes?: number },
): Promise<number> {
  const maxBytes = opts?.maxBytes ?? MAX_VIDEO_BYTES;
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.byteLength < 5_000) throw new Error("Video file too small.");
  if (buf.byteLength > maxBytes) {
    throw new Error(
      `Video too large (max ${Math.floor(maxBytes / 1_000_000)}MB).`,
    );
  }
  await fs.writeFile(dest, buf);
  return buf.byteLength;
}

export async function probeDuration(videoPath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=nw=1:nk=1",
        videoPath,
      ],
      { timeout: 15_000 },
    );
    const n = Number(stdout.trim());
    return Number.isFinite(n) && n > 0 ? n : 12;
  } catch {
    return 12;
  }
}

export async function extractFrames(
  videoPath: string,
  dir: string,
  count: number,
): Promise<string[]> {
  const duration = await probeDuration(videoPath);
  const interval = Math.max(1, Math.floor(duration / Math.max(count, 1)));
  const pattern = path.join(dir, "frame_%02d.jpg");
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        videoPath,
        "-vf",
        `fps=1/${interval},scale=768:-2`,
        "-frames:v",
        String(count),
        "-q:v",
        "4",
        pattern,
      ],
      { timeout: 60_000 },
    );
  } catch {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        videoPath,
        "-vf",
        "fps=1,scale=768:-2",
        "-frames:v",
        String(count),
        "-q:v",
        "4",
        pattern,
      ],
      { timeout: 60_000 },
    );
  }

  const files = (await fs.readdir(dir))
    .filter((f) => f.startsWith("frame_") && f.endsWith(".jpg"))
    .sort()
    .map((f) => path.join(dir, f));
  return files.slice(0, count);
}

export async function transcribeAudio(
  videoPath: string,
  audioPath: string,
): Promise<string | null> {
  const detailed = await transcribeAudioDetailed(videoPath, audioPath);
  return detailed.text;
}

/**
 * Transcript plus word timings. Word granularity requires whisper-1, so the
 * detailed call ignores OPENAI_TRANSCRIBE_MODEL and falls back to plain text
 * with that model if verbose_json fails.
 */
export async function transcribeAudioDetailed(
  videoPath: string,
  audioPath: string,
): Promise<{ text: string | null; words: TranscriptWord[] }> {
  const empty = { text: null, words: [] as TranscriptWord[] };
  const apiKey = getOpenAiKey();
  if (!apiKey) return empty;

  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        videoPath,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        audioPath,
      ],
      { timeout: 60_000 },
    );
  } catch {
    return empty;
  }

  const openai = new OpenAI({ apiKey });
  const audio = await fs.readFile(audioPath);

  try {
    const result = await openai.audio.transcriptions.create({
      file: await toFile(audio, "audio.wav"),
      model: "whisper-1",
      response_format: "verbose_json",
      timestamp_granularities: ["word", "segment"],
    });
    const words: TranscriptWord[] = repairWordTimings(
      (result.words ?? [])
        .map((w) => ({
          word: String(w.word ?? "").trim(),
          start: Number(w.start),
          end: Number(w.end),
        }))
        .filter(
          (w) =>
            w.word &&
            Number.isFinite(w.start) &&
            Number.isFinite(w.end) &&
            w.end >= w.start,
        ),
    );
    const text = result.text?.trim() || null;
    if (text) return { text, words };
  } catch (err) {
    console.warn("[video-analyze] verbose_json transcription failed", err);
  }

  try {
    const result = await openai.audio.transcriptions.create({
      file: await toFile(audio, "audio.wav"),
      model: process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "whisper-1",
    });
    return { text: result.text?.trim() || null, words: [] };
  } catch {
    return empty;
  }
}

export async function visionBriefFromFrames(args: {
  framePaths: string[];
  transcript: string | null;
  contextLines?: string[];
  purpose?: "instagram" | "editing";
}): Promise<VideoVisionBrief> {
  if (!getAnthropicApiKey()) {
    return {
      visualBrief: null,
      hookGuess: null,
      formatGuess: null,
      whyItWorks: null,
      frameNotes: [],
      captionLayout: null,
    };
  }

  const client = createAnthropicClient();
  const content: Array<
    | { type: "text"; text: string }
    | {
        type: "image";
        source: {
          type: "base64";
          media_type: "image/jpeg";
          data: string;
        };
      }
  > = [];

  for (const framePath of args.framePaths.slice(0, 6)) {
    const buf = await fs.readFile(framePath);
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: buf.toString("base64"),
      },
    });
  }

  const purpose =
    args.purpose === "editing"
      ? "You are analysing raw footage for a CapCut editing plan."
      : "You are analysing an Instagram reel/post for a content strategist.";

  content.push({
    type: "text",
    text: [
      purpose,
      ...(args.contextLines ?? []),
      args.transcript
        ? `Audio transcript:\n${clip(args.transcript, 3000)}`
        : "Audio transcript: (unavailable)",
      "",
      "Return ONLY JSON with keys:",
      'hookGuess (string) - first-line spoken or on-screen hook',
      'formatGuess (string) - e.g. talking-head, B-roll+VO, walking monologue',
      'visualBrief (string) - 2-4 sentences on framing, setting, overlays, energy',
      'whyItWorks (string) - 1-3 sentences on retention / edit opportunities',
      "frameNotes (string[]) - one short note per sampled frame in order",
      "captionLayout (object) - where on-screen text should sit so it NEVER covers the face:",
      "  faceTop, faceBottom, faceY - 0-1 vertical fractions of the frame (average across frames)",
      "  captionY - best centre Y for burn-in captions (readable, clear of face/mouth)",
      "  hookY - best centre Y for the opening hook (usually top band 0.10-0.18)",
      "  captionSlot - one of: above-head | mid | chest | lower | bottom",
      "Rules for captionLayout: talking-head close-up → lower or chest (captionY ≈ 0.68-0.76);",
      "face low in frame → above-head; full-body / standing → mid/chest; no person → mid.",
      "Prefer the largest empty band that stays between y 0.22 and 0.82.",
    ].join("\n"),
  });

  const message = await client.messages.create({
    model: getClaudeModel(),
    max_tokens: 1400,
    messages: [{ role: "user", content }],
  });

  const text = message.content
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("\n")
    .trim();

  const parsed = safeParseJson(text);
  const frameNotes = Array.isArray(parsed?.frameNotes)
    ? parsed!.frameNotes.filter((x): x is string => typeof x === "string")
    : [];

  const captionLayout =
    sanitizeCaptionLayout(parsed?.captionLayout) ??
    inferCaptionLayout(
      typeof parsed?.formatGuess === "string" ? parsed.formatGuess : null,
    );

  return {
    visualBrief:
      typeof parsed?.visualBrief === "string" ? parsed.visualBrief : text || null,
    hookGuess: typeof parsed?.hookGuess === "string" ? parsed.hookGuess : null,
    formatGuess:
      typeof parsed?.formatGuess === "string" ? parsed.formatGuess : null,
    whyItWorks:
      typeof parsed?.whyItWorks === "string" ? parsed.whyItWorks : null,
    frameNotes,
    captionLayout,
  };
}

/**
 * Full analyze path for a local video file already written to disk.
 */
export async function analyzeLocalVideoFile(args: {
  videoPath: string;
  workDir: string;
  fileName: string;
  frameCount?: number;
  purpose?: "instagram" | "editing";
  contextLines?: string[];
}): Promise<AnalyzedVideo> {
  const frameCount = args.frameCount ?? 6;
  const audioPath = path.join(args.workDir, "audio.wav");
  const durationSec = await probeDuration(args.videoPath);
  const frames = await extractFrames(args.videoPath, args.workDir, frameCount);
  const { text: transcript, words } = await transcribeAudioDetailed(
    args.videoPath,
    audioPath,
  );
  const vision = await visionBriefFromFrames({
    framePaths: frames,
    transcript,
    purpose: args.purpose ?? "editing",
    contextLines: args.contextLines,
  });

  return {
    durationSec: Math.round(durationSec * 10) / 10,
    transcript,
    words,
    visualBrief: vision.visualBrief,
    hookGuess: vision.hookGuess,
    formatGuess: vision.formatGuess,
    whyItWorks: vision.whyItWorks,
    frameNotes: vision.frameNotes,
    fileName: args.fileName,
    captionLayout:
      vision.captionLayout ?? inferCaptionLayout(vision.formatGuess),
  };
}
