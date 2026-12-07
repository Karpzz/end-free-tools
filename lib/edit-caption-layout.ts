/**
 * Face-aware caption / hook placement. Vision (or a format heuristic) finds
 * where the speaker sits; we pick a readable Y that never covers the face.
 */

export type CaptionLayoutHint = {
  /** Face centre Y (0 = top, 1 = bottom). */
  faceY: number;
  faceTop: number;
  faceBottom: number;
  /** Suggested caption centre when the template has no preference. */
  captionY: number;
  /** Suggested opening hook centre. */
  hookY: number;
  /** Human slot: above-head | mid | chest | lower | bottom */
  captionSlot: "above-head" | "mid" | "chest" | "lower" | "bottom";
};

function clamp01(n: number, lo = 0, hi = 1): number {
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

/** Rough caption / hook block half-height as a fraction of the frame. */
const CAPTION_HALF = 0.055;
const FACE_PAD = 0.045;

function overlapsBand(
  y: number,
  half: number,
  top: number,
  bottom: number,
): boolean {
  return y + half > top && y - half < bottom;
}

/**
 * Heuristic when vision is unavailable — talking-head → lower third,
 * script/canvas → mid, wide/full-body → chest.
 */
export function inferCaptionLayout(formatGuess?: string | null): CaptionLayoutHint {
  const fmt = (formatGuess ?? "").toLowerCase();
  if (/script|canvas|b-?roll|vo\b|voice.?over|graphic/.test(fmt)) {
    return {
      faceY: 0.5,
      faceTop: 0.42,
      faceBottom: 0.58,
      captionY: 0.62,
      hookY: 0.14,
      captionSlot: "mid",
    };
  }
  if (/full.?body|walking|wide|standing|outdoor/.test(fmt)) {
    return {
      faceY: 0.28,
      faceTop: 0.12,
      faceBottom: 0.4,
      captionY: 0.58,
      hookY: 0.12,
      captionSlot: "chest",
    };
  }
  // Default: phone talking-head — face upper-mid, captions lower third.
  return {
    faceY: 0.36,
    faceTop: 0.16,
    faceBottom: 0.5,
    captionY: 0.7,
    hookY: 0.14,
    captionSlot: "lower",
  };
}

export function sanitizeCaptionLayout(raw: unknown): CaptionLayoutHint | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const faceTop = clamp01(Number(o.faceTop), 0.02, 0.85);
  const faceBottom = clamp01(Number(o.faceBottom), faceTop + 0.08, 0.95);
  const faceY = clamp01(Number(o.faceY) || (faceTop + faceBottom) / 2, faceTop, faceBottom);
  const captionY = clamp01(Number(o.captionY) || 0.7, 0.2, 0.84);
  const hookY = clamp01(Number(o.hookY) || 0.14, 0.08, 0.32);
  const slotRaw = String(o.captionSlot ?? "");
  const captionSlot = (
    ["above-head", "mid", "chest", "lower", "bottom"] as const
  ).includes(slotRaw as CaptionLayoutHint["captionSlot"])
    ? (slotRaw as CaptionLayoutHint["captionSlot"])
    : captionY < 0.35
      ? "above-head"
      : captionY < 0.55
        ? "mid"
        : captionY < 0.65
          ? "chest"
          : captionY < 0.76
            ? "lower"
            : "bottom";
  return { faceY, faceTop, faceBottom, captionY, hookY, captionSlot };
}

/**
 * Keep the template's preferred Y when the face is clear; otherwise shift to
 * the nearest readable slot (above head, under chin, mid, lower, bottom).
 */
export function resolveCaptionY(
  preferredY: number,
  layout: CaptionLayoutHint,
): number {
  const pref = clamp01(preferredY, 0.2, 0.84);
  const top = clamp01(layout.faceTop - FACE_PAD);
  const bot = clamp01(layout.faceBottom + FACE_PAD);
  if (!overlapsBand(pref, CAPTION_HALF, top, bot)) return pref;

  const candidates = [
    clamp01(layout.faceTop - 0.11, 0.18, 0.4), // above head
    clamp01(layout.faceBottom + 0.11, 0.45, 0.72), // under chin / chest
    0.55,
    layout.captionY,
    0.7,
    0.78,
  ]
    .map((y) => clamp01(y, 0.2, 0.84))
    .filter((y) => !overlapsBand(y, CAPTION_HALF, top, bot));

  if (!candidates.length) {
    // Face dominates — park captions at the lower safe edge.
    return clamp01(Math.max(bot + CAPTION_HALF + 0.02, 0.72), 0.2, 0.84);
  }

  candidates.sort((a, b) => Math.abs(a - pref) - Math.abs(b - pref));
  return candidates[0]!;
}

/**
 * Opening hooks always sit in the top band. Face layout only moves captions —
 * never slides the hook into mid-frame.
 */
export function resolveHookY(preferredY: number, _layout?: CaptionLayoutHint | null): number {
  const pref = Number.isFinite(preferredY) ? preferredY : 0.14;
  return clamp01(pref, 0.1, 0.18);
}
