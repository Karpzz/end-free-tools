/**
 * Script → TTS narration → 1080×1920 canvas MP4 → Whisper timings.
 * Feeds the same editing job / render / editor path as uploaded footage.
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import OpenAI from "openai";

import {
  isTtsVoiceId,
  MAX_SCRIPT_CHARS,
  type EditThemeId,
  type TtsVoiceId,
  type VideoAnalysis,
} from "@/lib/editing";
import { createJob, saveJobAnalysis } from "@/lib/editing-jobs";
import {
  getOpenAiKey,
  probeDuration,
  transcribeAudioDetailed,
  type TranscriptWord,
} from "@/lib/video-analyze";

const execFileAsync = promisify(execFile);

export { MAX_SCRIPT_CHARS, isTtsVoiceId, TTS_VOICES } from "@/lib/editing";
export type { TtsVoiceId } from "@/lib/editing";

function canvasColor(theme?: EditThemeId): string {
  switch (theme) {
    case "cartoony":
      return "0x1A0F2E";
    case "serious-podcast":
      return "0x111827";
    case "clean-minimal":
    case "soft-editorial":
      return "0x121212";
    case "high-energy":
    case "stat-board":
      return "0x0B1220";
    case "neon-kinetic":
      return "0x0A0618";
    case "news-flash":
      return "0x140A0A";
    case "manifesto":
      return "0x080808";
    case "big-type":
    default:
      return "0x0A0A0A";
  }
}

function tokenizeScript(script: string): string[] {
  return script
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w) => w.trim())
    .filter(Boolean);
}

/** Evenly space script words across duration when Whisper has no word timings. */
export function estimateWordsFromScript(
  script: string,
  durationSec: number,
): TranscriptWord[] {
  const tokens = tokenizeScript(script);
  if (!tokens.length || durationSec <= 0) return [];
  const pad = Math.min(0.35, durationSec * 0.04);
  const usable = Math.max(0.2, durationSec - pad * 2);
  const slot = usable / tokens.length;
  return tokens.map((word, i) => {
    const start = pad + i * slot;
    const end = Math.min(durationSec, start + Math.max(0.12, slot * 0.85));
    return {
      word,
      start: Math.round(start * 100) / 100,
      end: Math.round(end * 100) / 100,
    };
  });
}

async function synthesizeSpeech(args: {
  script: string;
  voice: TtsVoiceId;
  outPath: string;
}): Promise<void> {
  const apiKey = getOpenAiKey();
  if (!apiKey) throw new Error("Configure OPENAI_API_KEY for script-to-video voice.");

  const openai = new OpenAI({ apiKey });
  const model = process.env.OPENAI_TTS_MODEL?.trim() || "tts-1-hd";
  const speech = await openai.audio.speech.create({
    model,
    voice: args.voice,
    input: args.script,
    response_format: "mp3",
  });
  const buf = Buffer.from(await speech.arrayBuffer());
  if (!buf.length) throw new Error("Voice generation returned empty audio.");
  await fs.writeFile(args.outPath, buf);
}

async function muxCanvasVideo(args: {
  audioPath: string;
  outPath: string;
  durationSec: number;
  color: string;
}): Promise<void> {
  const duration = Math.max(0.8, args.durationSec + 0.15);
  const tmpOut = `${args.outPath}.part.mp4`;
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `color=c=${args.color}:s=1080x1920:d=${duration.toFixed(3)}`,
        "-i",
        args.audioPath,
        "-shortest",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        tmpOut,
      ],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
    );
  } catch (err) {
    const stderr =
      err && typeof err === "object" && "stderr" in err
        ? String((err as { stderr?: unknown }).stderr ?? "").slice(-1200)
        : "";
    console.error("[editing-generate] ffmpeg canvas failed", stderr);
    await fs.rm(tmpOut, { force: true });
    throw new Error("Could not build the script video canvas.");
  }
  await fs.rename(tmpOut, args.outPath);
}

export async function generateEditingJobFromScript(args: {
  script: string;
  voice?: TtsVoiceId;
  theme?: EditThemeId;
  businessName?: string;
  niche?: string;
}): Promise<VideoAnalysis> {
  const script = args.script.replace(/\s+/g, " ").trim();
  if (script.length < 12) {
    throw new Error("Script is too short — add at least a couple of sentences.");
  }
  if (script.length > MAX_SCRIPT_CHARS) {
    throw new Error(`Keep the script under ${MAX_SCRIPT_CHARS} characters.`);
  }

  const voice = args.voice && isTtsVoiceId(args.voice) ? args.voice : "nova";
  const { jobId, dir } = await createJob();
  const narrationPath = path.join(dir, "narration.mp3");
  const sourcePath = path.join(dir, "source.mp4");
  const wavPath = path.join(dir, "narration-16k.wav");

  await synthesizeSpeech({ script, voice, outPath: narrationPath });
  const audioDuration = await probeDuration(narrationPath);
  if (!Number.isFinite(audioDuration) || audioDuration < 0.5) {
    throw new Error("Voice audio came back empty. Try again.");
  }

  await muxCanvasVideo({
    audioPath: narrationPath,
    outPath: sourcePath,
    durationSec: audioDuration,
    color: canvasColor(args.theme),
  });

  const durationSec = await probeDuration(sourcePath);
  const { text, words: whispered } = await transcribeAudioDetailed(
    sourcePath,
    wavPath,
  );
  const words =
    whispered.length > 0
      ? whispered
      : estimateWordsFromScript(script, durationSec);

  const analysis: VideoAnalysis = {
    jobId,
    fileName: "script.mp4",
    durationSec,
    transcript: text || script,
    words,
    visualBrief:
      "Synthetic vertical canvas with AI voiceover from a written script. No talking-head subject — prefer front callouts, popups, charts, and captions over behind-head mattes.",
    hookGuess: tokenizeScript(script).slice(0, 6).join(" ") || null,
    formatGuess: "script-to-video",
    whyItWorks:
      "Word-timed captions and auto visuals carry the story on a clean branded canvas.",
    frameNotes: [
      `Voice: ${voice}`,
      args.businessName ? `Creator: ${args.businessName}` : null,
      args.niche ? `Topic: ${args.niche}` : null,
    ].filter(Boolean) as string[],
    captionLayout: {
      faceY: 0.5,
      faceTop: 0.42,
      faceBottom: 0.58,
      captionY: 0.62,
      hookY: 0.14,
      captionSlot: "mid",
    },
    analyzedAt: new Date().toISOString(),
  };

  await saveJobAnalysis(jobId, analysis);
  return analysis;
}
