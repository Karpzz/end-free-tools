/**
 * Vision director for the Editing tool. Splits the take into parts, pulls a
 * still for each, and asks Claude (with the frames) for 3-5 different graphic
 * ideas per part: what to show, where it fits around the speaker, and when.
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";

import {
  claudeJsonCompletion,
  getAnthropicApiKey,
  getClaudeModel,
  loadSkillMarkdown,
  type ClaudeImage,
} from "@/lib/claude";
import { GRADE_LOOKS, isGradeLookId, sanitizeAdjust, type GradeAdjust } from "@/lib/edit-grade";
import { POPUP_KIND_META } from "@/lib/edit-graphics";
import type { EditIdeasPlan, GradeSuggestion, GraphicIdea, IdeaBeat } from "@/lib/edit-ideas";
import type { EditPopup } from "@/lib/edit-overlay";
import { EDIT_THEMES, type EditingInput, type VideoAnalysis } from "@/lib/editing";
import { findSourceVideo, jobDir, jobVideoPath } from "@/lib/editing-jobs";
import { sanitizeRecipePopup } from "@/lib/editing-render";
import type { TranscriptWord } from "@/lib/video-analyze";

const execFileAsync = promisify(execFile);

const MAX_BEATS = 10;
const BEATS_PER_CALL = 4;

type RawBeat = { start: number; end: number; spoken: string };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Split the transcript into parts at sentence ends and pauses (about 3-7s each). */
export function splitBeats(words: TranscriptWord[], durationSec: number, transcript?: string | null): RawBeat[] {
  if (!words.length) {
    const n = Math.max(1, Math.min(MAX_BEATS, Math.round(durationSec / 5)));
    const text = (transcript ?? "").split(/\s+/).filter(Boolean);
    return Array.from({ length: n }, (_, i) => ({
      start: r2((durationSec * i) / n),
      end: r2((durationSec * (i + 1)) / n),
      spoken: text
        .slice(Math.floor((text.length * i) / n), Math.floor((text.length * (i + 1)) / n))
        .join(" "),
    }));
  }

  let beats: { start: number; end: number; words: string[] }[] = [];
  let cur: { start: number; end: number; words: string[] } | null = null;
  words.forEach((w, i) => {
    if (!cur) cur = { start: w.start, end: w.end, words: [] };
    cur.words.push(w.word);
    cur.end = w.end;
    const len = cur.end - cur.start;
    const next = words[i + 1];
    const sentenceEnd = /[.!?]["')]?$/.test(w.word.trim());
    const pause = next ? next.start - w.end > 0.55 : true;
    if (!next || len >= 7 || (len >= 2.5 && (sentenceEnd || pause))) {
      beats.push(cur);
      cur = null;
    }
  });

  // Fold very short parts into a neighbour, then cap the count.
  const mergeAt = (i: number) => {
    const a = beats[i]!;
    const b = beats[i + 1]!;
    beats.splice(i, 2, { start: a.start, end: b.end, words: [...a.words, ...b.words] });
  };
  for (let i = beats.length - 1; i >= 0 && beats.length > 1; i--) {
    if (beats[i]!.end - beats[i]!.start < 1.6) mergeAt(Math.max(0, i === beats.length - 1 ? i - 1 : i));
  }
  while (beats.length > MAX_BEATS) {
    let best = 0;
    let bestLen = Infinity;
    for (let i = 0; i < beats.length - 1; i++) {
      const len = beats[i + 1]!.end - beats[i]!.start;
      if (len < bestLen) {
        bestLen = len;
        best = i;
      }
    }
    mergeAt(best);
  }
  beats = beats.filter((b) => b.words.length);

  return beats.map((b, i) => ({
    start: r2(i === 0 ? Math.min(b.start, 0.2) : b.start),
    end: r2(i === beats.length - 1 ? Math.max(b.end, Math.min(durationSec, b.end + 0.6)) : beats[i + 1]!.start),
    spoken: b.words.join(" ").replace(/\s+/g, " ").trim(),
  }));
}

/** Path to a cached JPEG still of the take at `t` (optionally with ffmpeg filters applied). */
export async function jobFrame(args: {
  jobId: string;
  t: number;
  width?: number;
  filters?: string[];
  cacheKey?: string;
}): Promise<string | null> {
  const dir = jobDir(args.jobId);
  const width = args.width ?? 432;
  const stamp = Math.max(0, Math.round(args.t * 100));
  const hiResEarly = width >= 720;
  const ext = hiResEarly ? "png" : "jpg";
  const name = `frame-${stamp}-${width}${args.cacheKey ? `-${args.cacheKey}` : ""}.${ext}`;
  const out = path.join(dir, name);
  if (await fs.stat(out).catch(() => null)) return out;

  const preview = jobVideoPath(args.jobId, "preview");
  const source = await findSourceVideo(args.jobId);
  // Hi-res requests (thumbnail export) must read the source — the 720 preview
  // proxy was being upscaled and looked muddy / over-filtered.
  const hiRes = width >= 720;
  const input = hiRes
    ? source ?? ((await fs.stat(preview).catch(() => null)) ? preview : null)
    : (await fs.stat(preview).catch(() => null))
      ? preview
      : source;
  if (!input) return null;

  // Hi-res: PNG + full-range RGB so stills match the player (JPEG/tv-range looked dim).
  // Low-res colour thumbs stay fast JPEGs.
  const h = Math.round((width * 16) / 9);
  const vf = hiRes
    ? [
        `scale=${width}:${h}:force_original_aspect_ratio=increase`,
        `crop=${width}:${h}`,
        ...(args.filters ?? []),
        "format=rgb24",
      ].join(",")
    : [
        "scale=720:1280:force_original_aspect_ratio=increase",
        "crop=720:1280",
        ...(args.filters ?? []),
        `scale=${width}:-2`,
      ].join(",");
  const tmp = `${out}.${process.pid}.${Date.now()}.${ext}`;
  try {
    const argsFf = [
      "-y",
      "-ss",
      Math.max(0, args.t).toFixed(2),
      "-i",
      input,
      "-frames:v",
      "1",
      "-vf",
      vf,
    ];
    if (!hiRes) argsFf.push("-q:v", "4");
    argsFf.push(tmp);
    await execFileAsync("ffmpeg", argsFf, {
      timeout: 30_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    await fs.rename(tmp, out);
    return out;
  } catch (err) {
    await fs.rm(tmp, { force: true });
    console.warn("[editing-director] frame failed", args.t, err instanceof Error ? err.message : err);
    return null;
  }
}

const KIND_GUIDE = [
  "stat: one big number that counts up. text = the number as spoken (\"$12,400\", \"3x\", \"87%\"), title = what it measures.",
  "meter: percent ring. values = [percent], title = label.",
  "bars: labelled bar chart. title, items (2-4 labels), values (same length), unit. ONLY with numbers the speaker gives.",
  "line: trend line that draws on. title, values (4-8 points), unit, items = [first axis label, last axis label]. ONLY for a trend the speaker describes; keep values to what is said.",
  "compare: before/after. items = [before label, after label]; optional values = [before, after] + unit.",
  "tier: ranking board. title = what is ranked, text = short tag, items = names in speak order, values = tier index 0=S 1=A 2=B 3=C 4=D 5=F. x=0.5 y=0.22, dwell 5-8s. Only when the speaker ranks things.",
  "panel: full-width explainer. title = tip, text = short badge, items+values for the chart, unit when spoken. x=0.5 y=0.28. Use when teaching a trend or process.",
  "checklist: rows that tick in. title + items (2-4 short lines).",
  "chips: tag pills. title + items (3-6 one or two word tags).",
  "steps: numbered path. title + items (2-4 one-word steps).",
  "prompt: chat card that types out. text = the sentence typed (max 80 chars), title = who is typing (\"You ask\", \"Type this\"). items = optional 1-2 photo attachment labels (carousel).",
  "cover: carousel cover that pops in. items = 2-4 big cover lines, text = Swipe → or FOR THIS CAROUSEL, unit = bold|polaroids, color = brand. Place top-left (x≈0.28 y≈0.26).",
  "split: top chat panel with before/after. text = /command (≤24 chars), title = intro, items = [before, after, optional model], unit = dark|light, x=0.5 y≈0.32. One at a time, dwell 3.5-5s.",
  "endcard: closing card. title = headline, items = [pill label, @handle], text = subtitle. Place near the end.",
  "cta: follow card. title = headline, text = subtitle, items = [button label]. Place near the end when they ask to follow.",
  "art: a small custom illustration you draw. svg = SVG shapes in a 400x400 box, text = short caption.",
  "underline: one punchy word or two with a growing underline. text only.",
  "stack: 2-3 stacked short lines revealed in order. items = the lines.",
  "arrow: pointer label aimed at something visible in the frame. text only.",
  "CLONE KINDS (ported from BYQ Supply / 21st.dev / Aura / Dribbble — prefer at least 1 per part when type energy fits):",
  "rotate: BYQ text-rotate. title = lead-in (\"Make it\"), items = cycling punch words, text = first punch, color = #C5EF57. Dwell 3.5-5s.",
  "focus: BYQ focus-frame. items = words to tour with brackets (2-5 words), text = full line, color = lime. Dwell 4-6s.",
  "flip: BYQ flip-word. text = FROM word, title = TO word (same length when possible). Dwell 3-4s.",
  "wall: BYQ kinetic type wall. items = 4-6 marquee rows, text = the lime accent row. x=0.5 y≈0.22. Dwell 4-5s.",
  "glass: Aura/BYQ frosted card. text = short line. Soft colour.",
  "marker: 21st text-highlight. title = lead phrase, text = highlighted punch, color = #FDE047.",
].join("\n");

function chunkPrompt(args: {
  input: EditingInput;
  analysis: VideoAnalysis;
  beats: (RawBeat & { id: string })[];
  allBeats: (RawBeat & { id: string })[];
  withFrames: boolean;
  wantGrade: boolean;
  avoid?: string;
}): string {
  const { input, analysis, beats, allBeats, withFrames, wantGrade } = args;
  const theme = EDIT_THEMES.find((t) => t.id === input.theme) ?? EDIT_THEMES[0]!;
  return [
    withFrames
      ? "You are looking at stills from a vertical (9:16) talking video, one per part, each labelled with its part id and time range."
      : "You only have the transcript for this vertical (9:16) video (no frames).",
    "For EACH part listed under PARTS, propose 3 to 5 DIFFERENT motion-graphic ideas an editor could drop on screen while that part plays. Ideas within a part must use different kinds and take different angles (the number, the list, the contrast, the process, the viewer's question, a visual metaphor).",
    "",
    `Style pack: ${theme.label}. ${theme.directorNotes}`,
    `Palette (use these hex colours): ${theme.colors.join(", ")}`,
    `Kinds this pack leans on (put them first when they fit): ${theme.popupKinds.join(", ")}`,
    "Prefer clone kinds (rotate, focus, flip, wall, glass, marker) for at least one idea in each part when the line is a phrase, claim, or reframe — not only charts.",
    input.businessName ? `Business: ${input.businessName}` : null,
    input.niche ? `Niche: ${input.niche}` : null,
    analysis.visualBrief ? `Earlier visual read: ${analysis.visualBrief}` : null,
    "",
    "GRAPHIC KINDS",
    KIND_GUIDE,
    "",
    "RULES",
    "- Each graphic must add information or clarity: summarise what is being said in your own tight words. Never just repeat a single spoken word in a box.",
    "- Never invent statistics. Charts and numbers only when the speaker says or directly implies them. With no numbers, use checklist, steps, compare, prompt, tier (only with spoken ranks), panel, art, or clone kinetic type (rotate/focus/flip/wall/glass/marker).",
    "- Text is short: titles max 28 chars, items max 26 chars, 2-4 items (focus items = words; wall items = rows; rotate items = punch words).",
    withFrames
      ? "- PLACEMENT: look at the frame. Find where the speaker's head and body are and put the graphic in clear space beside or above them. x and y are the graphic's centre as 0-1 fractions of the frame (x 0 = left, y 0 = top). Cards are roughly 45% of the frame wide. Never cover the face. Stay between y 0.16 and 0.6; captions sit near y 0.74."
      : "- PLACEMENT: x and y are the graphic's centre as 0-1 fractions. Assume a centred speaker: use x 0.27 or 0.73 and y 0.2-0.32.",
    "- TIMING: start (seconds) is when the speaker begins that idea, inside the part. end is 2.2-4.5s later (tier/panel 5-8s; focus/rotate/wall 3.5-5.5s). Kinetic type (underline, stack, arrow, marker) can be 1.2-2.5s. Prompt-cards: pair prompt then result ~1s later.",
    "- art svg: only <g>, <path>, <rect>, <circle>, <ellipse>, <line>, <polyline>, <polygon>, <text>. Flat fills and strokes with palette colours plus #FFFFFF. No gradients, filters, images or scripts. 4-14 elements, bold simple shapes that read at small size, centred in the 400x400 box, transparent background. Include at least one art idea in roughly every other part, when a concrete object or metaphor fits.",
    "- label: 3-6 word name for the idea. why: one short sentence on why it helps the viewer here — mention BYQ/21st/Aura when using a clone kind.",
    "- broll: for each part, a concrete 3-6 word stock footage search for a cutaway that shows what is being talked about (objects, places, actions; no abstract words), or \"\" if staying on the speaker is better.",
    wantGrade
      ? `- grade: ${withFrames ? "judge the footage in the frames (exposure, colour cast, flatness, noise)" : "suggest a safe default"} and suggest a look from [${GRADE_LOOKS.map((g) => g.id).join(", ")}] plus adjust values: exposure, contrast, saturation, temperature (each -1..1, usually within ±0.4), vignette, sharpen, denoise (each 0..1). reason: one sentence on what you saw.`
      : null,
    args.avoid ? `- Do not repeat these earlier ideas: ${args.avoid}` : null,
    "",
    "FULL TRANSCRIPT BY PART (for context)",
    ...allBeats.map((b) => `${b.id} [${b.start.toFixed(1)}-${b.end.toFixed(1)}s] ${b.spoken}`),
    "",
    `PARTS TO DESIGN: ${beats.map((b) => b.id).join(", ")}`,
    "",
    "Return ONE JSON object:",
    `{${wantGrade ? '"grade":{"look":"cinematic","adjust":{"exposure":0.1,"contrast":0.15,"saturation":0.1,"temperature":0.05,"vignette":0.2,"sharpen":0.3,"denoise":0},"reason":"..."},' : ""}"beats":[{"id":"p1","summary":"what this part is about","broll":"barista pouring latte art","ideas":[{"label":"...","why":"...","kind":"checklist","title":"...","text":"","items":["..."],"values":[],"unit":"","color":"#FFE600","x":0.27,"y":0.26,"start":1.2,"end":4.4,"svg":""}]}]}`,
  ]
    .filter((l) => l != null)
    .join("\n");
}

function sanitizeGrade(raw: unknown): GradeSuggestion | null {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!o) return null;
  const adjust = sanitizeAdjust(o.adjust);
  // Keep suggestions inside a tasteful range.
  const soft = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
  const tuned: GradeAdjust = {
    exposure: soft(adjust.exposure, 0.6),
    contrast: soft(adjust.contrast, 0.6),
    saturation: soft(adjust.saturation, 0.6),
    temperature: soft(adjust.temperature, 0.6),
    vignette: Math.min(0.6, adjust.vignette),
    sharpen: Math.min(0.7, adjust.sharpen),
    denoise: Math.min(0.6, adjust.denoise),
  };
  return {
    look: isGradeLookId(o.look) ? o.look : "neutral",
    adjust: tuned,
    reason: String(o.reason ?? "").replace(/[\u2013\u2014]/g, "-").trim().slice(0, 200),
  };
}

function sanitizeIdeas(raw: unknown, beat: RawBeat & { id: string }, durationSec: number, colors: string[]): GraphicIdea[] {
  if (!Array.isArray(raw)) return [];
  const out: GraphicIdea[] = [];
  const seen = new Set<string>();
  for (const item of raw as Record<string, unknown>[]) {
    if (!item || typeof item !== "object") continue;
    const start = Number(item.start);
    const latest = Math.max(beat.start, Math.min(beat.end - 0.6, durationSec - 1));
    const fixedStart = Number.isFinite(start) ? Math.max(beat.start, Math.min(latest, start)) : beat.start + 0.2;
    const len = Number.isFinite(Number(item.end)) && Number.isFinite(start) ? Number(item.end) - start : NaN;
    const popup = sanitizeRecipePopup(
      { ...item, start: fixedStart, end: Number.isFinite(len) && len > 0 ? fixedStart + len : undefined },
      durationSec,
    );
    if (!popup) continue;
    const key = `${popup.kind}|${popup.text}|${popup.title ?? ""}|${(popup.items ?? []).join(",")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const meta = POPUP_KIND_META.find((k) => k.id === popup.kind);
    out.push({
      id: `${beat.id}-${out.length + 1}`,
      label:
        String(item.label ?? "").replace(/[\u2013\u2014]/g, "-").trim().slice(0, 48) ||
        meta?.label ||
        "Graphic",
      why: String(item.why ?? "").replace(/[\u2013\u2014]/g, "-").trim().slice(0, 140),
      popup: { ...popup, color: popup.color ?? colors[out.length % colors.length] } as EditPopup,
    });
    if (out.length >= 5) break;
  }
  return out;
}

/** Transcript-only fallback when no model key is configured. */
function heuristicIdeas(beat: RawBeat & { id: string }, durationSec: number, colors: string[]): GraphicIdea[] {
  const words = beat.spoken
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}$%]+|[^\p{L}\p{N}$%]+$/gu, ""))
    .filter(Boolean);
  const number = words.find((w) => /\d/.test(w));
  const strong = [...new Set(words.filter((w) => w.length >= 6))].slice(0, 5);
  const start = beat.start + 0.2;
  const raw: Record<string, unknown>[] = [];
  if (number) {
    const at = words.indexOf(number);
    raw.push({
      label: "Count-up stat",
      why: "The number is the point of this line.",
      kind: /%$/.test(number) ? "meter" : "stat",
      text: number,
      title: words.slice(Math.max(0, at - 3), at).join(" "),
      x: 0.27,
      y: 0.26,
      start,
      end: start + 2.6,
    });
  }
  if (strong.length >= 3) {
    raw.push({
      label: "Key words as tags",
      why: "Lets a skimming viewer catch the topic.",
      kind: "chips",
      items: strong.slice(0, 4),
      text: strong[0],
      x: 0.73,
      y: 0.26,
      start,
      end: start + 2.6,
    });
    raw.push({
      label: "Stacked phrase",
      why: "Kinetic type for the strongest words.",
      kind: "stack",
      items: strong.slice(0, 3),
      text: strong[0],
      x: 0.5,
      y: 0.24,
      start,
      end: start + 2,
    });
  }
  if (strong[0]) {
    raw.push({
      label: "Underline the key word",
      why: "One-word punch on the main idea.",
      kind: "underline",
      text: strong[0],
      x: 0.5,
      y: 0.28,
      start,
      end: start + 1.5,
    });
    raw.push({
      label: "BYQ text rotate",
      why: "Cloned from BYQ text-rotate — lime chip cycles the punch.",
      kind: "rotate",
      title: "Make it",
      text: strong[0].slice(0, 14),
      items: [strong[0].slice(0, 14), ...(strong.slice(1, 4).map((w) => w.slice(0, 14)))],
      color: "#C5EF57",
      x: 0.5,
      y: 0.26,
      start,
      end: start + 3.8,
    });
    raw.push({
      label: "BYQ focus frame",
      why: "Cloned from BYQ focus-frame — brackets tour the phrase.",
      kind: "focus",
      text: strong.slice(0, 4).join(" "),
      items: strong.slice(0, 4),
      color: "#C5EF57",
      x: 0.5,
      y: 0.24,
      start: start + 0.15,
      end: start + 4.5,
    });
    raw.push({
      label: "21st marker highlight",
      why: "Cloned from 21st text-highlight — marker under the punch.",
      kind: "marker",
      title: strong.slice(0, 2).join(" ").slice(0, 22) || "The point",
      text: strong[0].slice(0, 18),
      color: "#FDE047",
      x: 0.5,
      y: 0.28,
      start: start + 0.1,
      end: start + 2.4,
    });
  }
  return sanitizeIdeas(raw, beat, durationSec, colors);
}

export async function buildEditIdeas(args: {
  jobId: string;
  input: EditingInput;
  analysis: VideoAnalysis;
  /** Labels of ideas already shown, when asking for a fresh set. */
  avoid?: string[];
}): Promise<EditIdeasPlan> {
  const { jobId, input, analysis } = args;
  const durationSec = Math.max(0.5, analysis.durationSec);
  const theme = EDIT_THEMES.find((t) => t.id === input.theme) ?? EDIT_THEMES[0]!;
  const colors = theme.colors.filter((c) => c.toUpperCase() !== "#0B0B0B");
  const beats = splitBeats(analysis.words ?? [], durationSec, analysis.transcript).map((b, i) => ({
    ...b,
    id: `p${i + 1}`,
  }));
  const frameTimes = beats.map((b) => r2(Math.min(durationSec - 0.1, b.start + Math.min(1.2, (b.end - b.start) / 2))));
  const model = process.env.EDITING_DIRECTOR_MODEL?.trim() || getClaudeModel();

  const toBeat = (b: (typeof beats)[number], i: number, ideas: GraphicIdea[], summary = "", broll = ""): IdeaBeat => ({
    id: b.id,
    start: b.start,
    end: b.end,
    spoken: b.spoken.slice(0, 400),
    summary,
    frameT: frameTimes[i]!,
    broll,
    ideas,
  });

  if (!getAnthropicApiKey()) {
    return {
      beats: beats.map((b, i) => toBeat(b, i, heuristicIdeas(b, durationSec, colors))),
      grade: null,
      vision: false,
      model: "none",
      createdAt: new Date().toISOString(),
    };
  }

  // One still per part, sent with its label so placement is grounded in the frame.
  const frames = await Promise.all(
    frameTimes.map(async (t): Promise<string | null> => {
      const file = await jobFrame({ jobId, t });
      if (!file) return null;
      return (await fs.readFile(file)).toString("base64");
    }),
  );
  const vision = frames.some(Boolean);

  const chunks: (typeof beats)[] = [];
  for (let i = 0; i < beats.length; i += BEATS_PER_CALL) chunks.push(beats.slice(i, i + BEATS_PER_CALL));

  const skill = loadSkillMarkdown("end-editing-render");
  const results = await Promise.all(
    chunks.map(async (chunk, ci) => {
      const images: ClaudeImage[] = chunk.flatMap((b) => {
        const data = frames[beats.indexOf(b)];
        return data
          ? [
              {
                label: `Part ${b.id}, ${b.start.toFixed(1)}-${b.end.toFixed(1)}s. Frame is 9:16; x 0 = left edge, y 0 = top edge.`,
                mediaType: "image/jpeg" as const,
                data,
              },
            ]
          : [];
      });
      try {
        return await claudeJsonCompletion<Record<string, unknown>>({
          model,
          skillMarkdown: skill,
          skipSchema: true,
          maxTokens: 9000,
          images,
          systemExtra:
            "You are a senior short-form video editor and motion designer. You look at the actual frames, then design specific, useful on-screen graphics. Compact JSON only.",
          userPrompt: chunkPrompt({
            input,
            analysis,
            beats: chunk,
            allBeats: beats,
            withFrames: images.length > 0,
            wantGrade: ci === 0,
            avoid: args.avoid?.slice(0, 40).join("; "),
          }),
        });
      } catch (err) {
        console.error("[editing-director] ideas call failed", err);
        return null;
      }
    }),
  );

  const byId = new Map<string, Record<string, unknown>>();
  for (const res of results) {
    const list = Array.isArray(res?.beats) ? (res!.beats as Record<string, unknown>[]) : [];
    for (const b of list) if (b && typeof b.id === "string") byId.set(b.id, b);
  }
  if (!byId.size && results.every((r) => r === null)) {
    throw new Error("The director could not read this take. Try again.");
  }

  const tidy = (v: unknown, max: number) =>
    String(v ?? "").replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim().slice(0, max);

  return {
    beats: beats.map((b, i) => {
      const raw = byId.get(b.id);
      const ideas = sanitizeIdeas(raw?.ideas, b, durationSec, colors);
      return toBeat(
        b,
        i,
        ideas.length ? ideas : heuristicIdeas(b, durationSec, colors),
        tidy(raw?.summary, 140),
        tidy(raw?.broll, 60),
      );
    }),
    grade: sanitizeGrade(results[0]?.grade),
    vision,
    model,
    createdAt: new Date().toISOString(),
  };
}

/** First idea of each part, spaced so graphics never pile up. */
export function topIdeaPopups(plan: EditIdeasPlan, max = 12): EditPopup[] {
  const out: EditPopup[] = [];
  for (const beat of plan.beats) {
    const idea = beat.ideas[0];
    if (!idea) continue;
    const prev = out[out.length - 1];
    if (prev && idea.popup.start < prev.end + 0.3) continue;
    out.push({ ...idea.popup });
    if (out.length >= max) break;
  }
  return out;
}

/** Look at three stills and suggest a look + slider values for this footage. */
export async function suggestGrade(args: {
  jobId: string;
  durationSec: number;
}): Promise<GradeSuggestion | null> {
  if (!getAnthropicApiKey()) return null;
  const times = [0.15, 0.5, 0.85].map((k) => r2(args.durationSec * k));
  const images: ClaudeImage[] = [];
  for (const t of times) {
    const file = await jobFrame({ jobId: args.jobId, t });
    if (file) {
      images.push({
        label: `Frame at ${t.toFixed(1)}s`,
        mediaType: "image/jpeg",
        data: (await fs.readFile(file)).toString("base64"),
      });
    }
  }
  if (!images.length) return null;
  const raw = await claudeJsonCompletion<Record<string, unknown>>({
    model: process.env.EDITING_DIRECTOR_MODEL?.trim() || getClaudeModel(),
    skipSchema: true,
    maxTokens: 500,
    images,
    systemExtra: "You are a colourist grading short-form talking video. JSON only.",
    userPrompt: [
      "Look at these frames from one vertical video and judge exposure, white balance / colour cast, contrast, saturation, skin tones and noise.",
      `Pick the look that suits it from [${GRADE_LOOKS.map((g) => `${g.id} (${g.hint})`).join(", ")}] and set corrective adjust values on top.`,
      "adjust: exposure, contrast, saturation, temperature are -1..1 (negative temperature = cooler). Keep them subtle, usually within ±0.35; correct problems rather than stylise. vignette, sharpen, denoise are 0..1; use denoise only if the footage is visibly noisy.",
      "reason: one or two short sentences naming what you saw and what the grade fixes.",
      'Return {"look":"cinematic","adjust":{"exposure":0.1,"contrast":0.15,"saturation":0.05,"temperature":-0.05,"vignette":0.2,"sharpen":0.3,"denoise":0},"reason":"..."}',
    ].join("\n"),
  });
  return sanitizeGrade(raw);
}
