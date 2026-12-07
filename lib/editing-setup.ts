/**
 * Local toolchain check for the Editing tool.
 * One pipeline: ffmpeg + OpenAI Whisper (word timings) + sharp SVG overlays.
 * Playwright / HyperFrames are not required — preview and export share svgForState.
 */

import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export type SetupCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
  required: boolean;
};

async function which(bin: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("/usr/bin/which", [bin], { timeout: 5_000 });
    const p = stdout.trim();
    return p || null;
  } catch {
    return null;
  }
}

async function binVersion(bin: string, args: string[]): Promise<string | null> {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, { timeout: 8_000 });
    const text = `${stdout}\n${stderr}`.trim().split("\n")[0] ?? "";
    return text.slice(0, 120) || null;
  } catch {
    return null;
  }
}

export async function checkEditingSetup(): Promise<{
  ready: boolean;
  pipeline: string;
  checks: SetupCheck[];
}> {
  const ffmpegPath = await which("ffmpeg");
  const ffprobePath = await which("ffprobe");
  const pythonPath = await which("python3");
  const ffmpegVer = ffmpegPath ? await binVersion(ffmpegPath, ["-version"]) : null;
  const pythonVer = pythonPath ? await binVersion(pythonPath, ["--version"]) : null;

  let sharpOk = false;
  let sharpDetail = "Not installed";
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sharp = require("sharp");
    const v = typeof sharp?.versions?.sharp === "string" ? sharp.versions.sharp : "ok";
    sharpOk = true;
    sharpDetail = `sharp ${v} (SVG → PNG overlays)`;
  } catch {
    sharpDetail = "Run npm install (sharp is required for text/graphics)";
  }

  const openaiKey = Boolean(process.env.OPENAI_API_KEY?.trim());
  const anthropicKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  const checks: SetupCheck[] = [
    {
      id: "ffmpeg",
      label: "ffmpeg",
      ok: Boolean(ffmpegPath && ffmpegVer),
      detail: ffmpegVer ?? "Install with: brew install ffmpeg",
      required: true,
    },
    {
      id: "ffprobe",
      label: "ffprobe",
      ok: Boolean(ffprobePath),
      detail: ffprobePath ?? "Ships with ffmpeg",
      required: true,
    },
    {
      id: "whisper",
      label: "Word-level transcriber",
      ok: openaiKey,
      detail: openaiKey
        ? "OpenAI Whisper API (whisper-1 + word timestamps)"
        : "Set OPENAI_API_KEY for word-level captions",
      required: true,
    },
    {
      id: "sharp",
      label: "Graphics renderer",
      ok: sharpOk,
      detail: sharpDetail,
      required: true,
    },
    {
      id: "claude",
      label: "Director (Claude)",
      ok: anthropicKey,
      detail: anthropicKey
        ? "ANTHROPIC_API_KEY set — vision graphics / B-roll ranking"
        : "Optional — heuristic graphics without it",
      required: false,
    },
    {
      id: "python",
      label: "Python",
      ok: Boolean(pythonPath),
      detail: pythonVer
        ? `${pythonVer} (optional — not used by this pipeline)`
        : "Optional — not required",
      required: false,
    },
    {
      id: "playwright",
      label: "Playwright / HyperFrames",
      ok: true,
      detail: "Not needed — one SVG pipeline for preview + export",
      required: false,
    },
  ];

  return {
    ready: checks.filter((c) => c.required).every((c) => c.ok),
    pipeline: "Whisper words → EditDoc → svgForState (preview + sharp PNG) → ffmpeg",
    checks,
  };
}
