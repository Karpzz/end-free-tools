/** Client-safe Clip Generator types + parsers (no Node fs). */

import type { BgMusicBedChoice } from "@/lib/edit-music-catalog";
import {
  isStyleTemplateId,
  STYLE_TEMPLATES,
  type StyleTemplateId,
} from "@/lib/edit-style-templates";

export const CLIP_GEN_IMPORT_KEY = "end.clip-gen.import";

/** Same catalog as the Editing style templates. */
export type ClipGenStyleId = StyleTemplateId;

export type ClipGenJobTag = "reach" | "trust" | "proof" | "desire";

/** How caption looks are chosen for a batch. */
export type ClipGenStyleMode =
  | "pick"
  | "random-all"
  | "random-each"
  | "end-decide";

/**
 * Freeform sticky caption paint - used when END decides (Claude)
 * or as an override on a script. Not limited to Editing templates.
 */
export type ClipGenCaptionDesign = {
  fontFamily: string;
  weight: number;
  fill: string;
  casing: "lower" | "upper" | "default";
  effect: "shadow" | "glow" | "stroke" | "box" | "glass" | "none";
  shadowColor?: string;
  strokeColor?: string;
  boxColor?: string;
  italic?: boolean;
  letterbox?: boolean;
  /** Horizontal center 0-1 (drag). */
  x?: number;
  /** Vertical center 0-1 (drag). */
  y?: number;
  /** Relative sticky size (corner resize). */
  sizeScale?: number;
  note?: string;
};

export type ClipGenScript = {
  id: string;
  title: string;
  /** Mid-screen sticky punch - what gets burned into the MP4. */
  stickyText?: string;
  body: string;
  /** Per-clip length; falls back to job meta.durationSec. */
  durationSec?: number;
  job?: ClipGenJobTag;
  why?: string;
  /** Per-clip template override (random-each / pick). */
  styleId?: ClipGenStyleId;
  /** Freeform Claude design (end-decide). Wins over styleId when set. */
  captionDesign?: ClipGenCaptionDesign;
};

export type ClipGenAsset = {
  file: string;
  kind: "video" | "still";
  originalName: string;
};

export type ClipGenVideoStatus = "pending" | "rendering" | "ready" | "error";

export type ClipGenVideoResult = {
  scriptId: string;
  title: string;
  status: ClipGenVideoStatus;
  outFile?: string;
  error?: string;
  durationSec?: number;
  job?: ClipGenJobTag;
};

/** How B-roll is cut into each output video. */
export type ClipGenBrollMode = "cuts" | "single";

export function isClipGenBrollMode(v: unknown): v is ClipGenBrollMode {
  return v === "cuts" || v === "single";
}

export type ClipGenJobMeta = {
  createdAt: string;
  updatedAt: string;
  status: "queued" | "rendering" | "ready" | "error";
  style: ClipGenStyleId;
  styleMode?: ClipGenStyleMode;
  /**
   * Built-in bed id, `"auto"`, `"custom"` (one uploaded bed),
   * `"catalogue"` (mix from `customMusicLibrary` per clip),
   * `"astryx"` (local ASTRYX Reels & Shorts library),
   * or `"original"` (keep B-roll source audio, no bed).
   */
  music: BgMusicBedChoice | "custom" | "catalogue" | "astryx" | "original";
  /** Job-local uploaded bed filename under `assets/` (e.g. `bg-music.mp3`). */
  customMusicFile?: string;
  /** Original filename for UI / results. */
  customMusicName?: string;
  /** Uploaded catalogue tracks for this job (`music/00.mp3`, …). */
  customMusicLibrary?: { file: string; name: string }[];
  /** scriptId → index into `customMusicLibrary`. */
  customMusicByScript?: Record<string, number>;
  /** Default duration when a script omits durationSec. */
  durationSec: number;
  /**
   * cuts = stitch ~3s segments from several pack clips (default).
   * single = one B-roll clip holds for the whole take.
   */
  brollMode?: ClipGenBrollMode;
  goal?: string;
  strategyNote?: string;
  scripts: ClipGenScript[];
  assets: ClipGenAsset[];
  videos: ClipGenVideoResult[];
  error?: string;
};

export type ClipGenPlannedClip = {
  id: string;
  title: string;
  stickyText: string;
  body: string;
  durationSec: number;
  job: ClipGenJobTag;
  why: string;
  styleId?: ClipGenStyleId;
  captionDesign?: ClipGenCaptionDesign;
};

export type ClipGenPlan = {
  strategyNote: string;
  clips: ClipGenPlannedClip[];
};

export type ClipGenImportPayload = {
  goal?: string;
  niche?: string;
  audience?: string;
  businessName?: string;
  contentGoal?: string;
  posts?: {
    title?: string;
    hook?: string;
    body?: string;
    coverText?: string;
    platform?: string;
    surface?: string;
    cta?: string;
  }[];
  sourceText?: string;
  clipCount?: number;
  /** Set when coming from end.clip-blast-pack (soft-lower sticky captions). */
  fromBlastPack?: boolean;
};

/** Split pasted scripts: `---` or blank-line blocks. */
export function parseClipGenScripts(raw: string): ClipGenScript[] {
  const text = String(raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];
  const chunks = text.includes("\n---")
    ? text.split(/\n---+\n/).map((c) => c.trim()).filter(Boolean)
    : text.split(/\n{2,}/).map((c) => c.trim()).filter(Boolean);
  return chunks.slice(0, 20).map((chunk, i) => {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    const title = (lines[0] ?? `Script ${i + 1}`).slice(0, 80);
    const body =
      lines.length > 1 ? lines.slice(1).join("\n").slice(0, 400) : title;
    return {
      id: `s${String(i + 1).padStart(2, "0")}`,
      title,
      body,
    };
  });
}

export const CLIP_GEN_STYLES: {
  id: ClipGenStyleId;
  label: string;
  hint: string;
  previewImage: string;
}[] = STYLE_TEMPLATES.map((t) => ({
  id: t.id,
  label: t.label,
  hint: t.hint,
  previewImage: t.previewImage,
}));

export function isClipGenStyleId(v: unknown): v is ClipGenStyleId {
  return isStyleTemplateId(v);
}

export function isClipGenStyleMode(v: unknown): v is ClipGenStyleMode {
  return (
    v === "pick" ||
    v === "random-all" ||
    v === "random-each" ||
    v === "end-decide"
  );
}

export function clipGenStylePreview(id: ClipGenStyleId): string {
  return (
    CLIP_GEN_STYLES.find((s) => s.id === id)?.previewImage ??
    CLIP_GEN_STYLES[0]!.previewImage
  );
}

export function randomClipGenStyleId(
  exclude?: ClipGenStyleId | null,
): ClipGenStyleId {
  const pool = CLIP_GEN_STYLES.map((s) => s.id).filter((id) => id !== exclude);
  const list = pool.length ? pool : CLIP_GEN_STYLES.map((s) => s.id);
  return list[Math.floor(Math.random() * list.length)]!;
}

/** Shuffle styles across N clips - unique first, then no consecutive duplicates. */
export function assignDistinctClipGenStyles(count: number): ClipGenStyleId[] {
  const ids = CLIP_GEN_STYLES.map((s) => s.id);
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const out: ClipGenStyleId[] = [];
  for (let i = 0; i < count; i++) {
    if (i < shuffled.length) {
      out.push(shuffled[i]!);
      continue;
    }
    out.push(randomClipGenStyleId(out[i - 1] ?? null));
  }
  return out;
}

export function normalizeCaptionDesign(
  raw: unknown,
): ClipGenCaptionDesign | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const effectRaw = String(o.effect ?? "shadow");
  const effect = (
    [
      "shadow",
      "glow",
      "stroke",
      "box",
      "glass",
      "none",
    ] as const
  ).includes(effectRaw as ClipGenCaptionDesign["effect"])
    ? (effectRaw as ClipGenCaptionDesign["effect"])
    : "shadow";
  const casingRaw = String(o.casing ?? "default");
  const casing =
    casingRaw === "lower" || casingRaw === "upper" || casingRaw === "default"
      ? casingRaw
      : "default";
  const weight = Number(o.weight);
  const x = Number(o.x);
  const y = Number(o.y);
  const sizeScale = Number(o.sizeScale);
  const fill = String(o.fill ?? "#FFFFFF").trim() || "#FFFFFF";
  const fontFamily =
    String(o.fontFamily ?? "Helvetica, Arial, sans-serif").trim() ||
    "Helvetica, Arial, sans-serif";
  return {
    fontFamily: fontFamily.slice(0, 120),
    weight: Number.isFinite(weight)
      ? Math.max(300, Math.min(900, Math.round(weight)))
      : 600,
    fill: fill.slice(0, 32),
    casing,
    effect,
    shadowColor: o.shadowColor
      ? String(o.shadowColor).trim().slice(0, 32)
      : "#000000",
    strokeColor: o.strokeColor
      ? String(o.strokeColor).trim().slice(0, 32)
      : "#000000",
    boxColor: o.boxColor ? String(o.boxColor).trim().slice(0, 32) : "#0B0B0B",
    italic: Boolean(o.italic),
    letterbox: Boolean(o.letterbox),
    x: Number.isFinite(x) ? Math.max(0.08, Math.min(0.92, x)) : 0.5,
    y: Number.isFinite(y) ? Math.max(0.12, Math.min(0.9, y)) : 0.5,
    sizeScale: Number.isFinite(sizeScale)
      ? Math.max(0.45, Math.min(2.4, sizeScale))
      : 1,
    note: o.note ? String(o.note).trim().slice(0, 160) : undefined,
  };
}

export function isClipGenJobTag(v: unknown): v is ClipGenJobTag {
  return v === "reach" || v === "trust" || v === "proof" || v === "desire";
}

export function clampClipDuration(n: unknown, fallback = 12): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(6, Math.min(24, Math.round(v)));
}

/**
 * Max pieces of content in one Clip Machine batch (plan + render).
 * Presets stay at 6–30; Custom unlocks up to this ceiling.
 */
export const CLIP_GEN_BATCH_MAX = 300;
export const CLIP_GEN_BATCH_PRESETS = [6, 12, 20, 30] as const;
/** Highest preset chip - above this is Custom territory. */
export const CLIP_GEN_BATCH_PRESET_MAX = 30;
/** B-roll pool size for large batches (uploads + local pack sample). */
export const CLIP_GEN_BROLL_MAX = 180;

export function clampClipCount(n: unknown, fallback = 8): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(1, Math.min(CLIP_GEN_BATCH_MAX, Math.round(v)));
}

export function isClipGenBatchPreset(n: number): boolean {
  return (CLIP_GEN_BATCH_PRESETS as readonly number[]).includes(n);
}

/** Turn Viral Script platform posts into Clip Gen paste blocks. */
export function formatViralPostsForClipGen(
  posts: {
    title?: string;
    hook?: string;
    body?: string;
    coverText?: string;
    platform?: string;
    surface?: string;
  }[],
  limit = CLIP_GEN_BATCH_MAX,
): string {
  return posts
    .slice(0, limit)
    .map((p, i) => {
      const title =
        (p.coverText || p.hook || p.title || `Script ${i + 1}`)
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80) || `Script ${i + 1}`;
      const bodyParts = [p.hook, p.body]
        .map((s) => String(s ?? "").trim())
        .filter(Boolean);
      const body =
        bodyParts
          .filter((line, idx) => !(idx === 0 && line === title))
          .join("\n")
          .slice(0, 400) || title;
      return `${title}\n${body}`;
    })
    .join("\n\n---\n\n");
}

export function plannedClipsToScripts(
  clips: ClipGenPlannedClip[],
): ClipGenScript[] {
  return clips.map((c, i) => {
    const sticky = (c.stickyText || c.title || "").trim().slice(0, 180);
    const extra = (c.body || "").trim();
    const body =
      extra && extra.toLowerCase() !== sticky.toLowerCase()
        ? extra.slice(0, 400)
        : sticky.slice(0, 400);
    return {
      id: c.id || `c${String(i + 1).padStart(2, "0")}`,
      title: (c.title || sticky || `Clip ${i + 1}`).slice(0, 80),
      stickyText: sticky || undefined,
      body: body || sticky || `Clip ${i + 1}`,
      durationSec: clampClipDuration(c.durationSec),
      job: isClipGenJobTag(c.job) ? c.job : undefined,
      why: c.why?.slice(0, 200),
      styleId: isClipGenStyleId(c.styleId) ? c.styleId : undefined,
      captionDesign: normalizeCaptionDesign(c.captionDesign),
    };
  });
}

export function saveClipGenImport(data: ClipGenImportPayload) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(CLIP_GEN_IMPORT_KEY, JSON.stringify(data));
}

export function loadClipGenImport(): ClipGenImportPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CLIP_GEN_IMPORT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ClipGenImportPayload;
  } catch {
    return null;
  }
}

export function clearClipGenImport() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(CLIP_GEN_IMPORT_KEY);
}

export function normalizeClipGenPlan(
  raw: unknown,
  opts: { clipCount: number; defaultDurationSec: number },
): ClipGenPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const list = Array.isArray(o.clips) ? o.clips : [];
  if (!list.length) return null;

  const clips: ClipGenPlannedClip[] = list
    .slice(0, opts.clipCount)
    .map((item, i) => {
      const c = (item && typeof item === "object" ? item : {}) as Record<
        string,
        unknown
      >;
      const stickyText = String(c.stickyText ?? c.title ?? "")
        .trim()
        .slice(0, 180);
      const title = String(c.title ?? stickyText ?? `Clip ${i + 1}`)
        .trim()
        .slice(0, 80);
      const body = String(c.body ?? "").trim().slice(0, 200);
      const idRaw = String(c.id ?? "").trim();
      const id = /^[a-zA-Z0-9_-]{1,24}$/.test(idRaw)
        ? idRaw
        : `c${String(i + 1).padStart(2, "0")}`;
      return {
        id,
        title: title || `Clip ${i + 1}`,
        stickyText: stickyText || title || `Clip ${i + 1}`,
        body,
        durationSec: clampClipDuration(c.durationSec, opts.defaultDurationSec),
        job: isClipGenJobTag(c.job) ? c.job : "reach",
        why: String(c.why ?? "").trim().slice(0, 200),
      };
    })
    .filter((c) => c.stickyText);

  if (!clips.length) return null;
  return {
    strategyNote: String(o.strategyNote ?? "").trim().slice(0, 500),
    clips,
  };
}
