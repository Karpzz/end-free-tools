/**
 * Colour grade + enhance settings shared by the live editor (CSS approximation)
 * and the ffmpeg export (exact). Looks are fixed recipes; adjust sliders stack
 * on top of whichever look is active.
 */

export type GradeLookId =
  | "neutral"
  | "warm"
  | "contrast"
  | "cinematic"
  | "film"
  | "cool"
  | "vivid"
  | "moody"
  | "golden"
  | "mono";

export type GradeAdjust = {
  /** -1..1 */
  exposure: number;
  /** -1..1 */
  contrast: number;
  /** -1..1 */
  saturation: number;
  /** -1 (cool) .. 1 (warm) */
  temperature: number;
  /** 0..1 */
  vignette: number;
  /** 0..1, export only */
  sharpen: number;
  /** 0..1, export only */
  denoise: number;
};

export type OutputHeight = 1920 | 2560 | 3840;

export type OutputSettings = {
  /** Export height for a 9:16 frame. 1920 = 1080p, 2560 = 1440p, 3840 = 4K. */
  height: OutputHeight;
};

export const DEFAULT_ADJUST: GradeAdjust = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  vignette: 0,
  sharpen: 0,
  denoise: 0,
};

export const DEFAULT_OUTPUT: OutputSettings = { height: 1920 };

export const OUTPUT_SIZES: { height: OutputHeight; width: number; label: string; hint: string }[] = [
  { height: 1920, width: 1080, label: "1080p", hint: "Standard" },
  { height: 2560, width: 1440, label: "1440p", hint: "2K upscale" },
  { height: 3840, width: 2160, label: "4K", hint: "Slowest export" },
];

export const GRADE_LOOKS: {
  id: GradeLookId;
  label: string;
  hint: string;
  ffmpeg: string | null;
  /** Tuned to track the ffmpeg recipe so live ≈ export. */
  css: string;
}[] = [
  { id: "neutral", label: "Off", hint: "No colour grade", ffmpeg: null, css: "none" },
  {
    id: "warm",
    label: "Warm",
    hint: "Soft gold",
    ffmpeg: "colorbalance=rs=0.05:gs=0.01:bs=-0.06,eq=saturation=1.08",
    css: "sepia(0.07) saturate(1.08) hue-rotate(-2deg)",
  },
  {
    id: "contrast",
    label: "Punchy",
    hint: "Contrast + colour",
    ffmpeg: "eq=contrast=1.15:saturation=1.18:brightness=-0.01",
    css: "contrast(1.15) saturate(1.18) brightness(0.99)",
  },
  {
    id: "cinematic",
    label: "Cinematic",
    hint: "Teal shadows, warm skin",
    ffmpeg:
      "colorbalance=rs=-0.07:bs=0.08:rm=0.03:bm=-0.02:rh=0.08:bh=-0.09,eq=contrast=1.1:saturation=1.06",
    // Was heavy sepia - export is teal/warm balance, not orange wash.
    css: "saturate(1.06) contrast(1.1) hue-rotate(8deg) brightness(0.99)",
  },
  {
    id: "film",
    label: "Film",
    hint: "Lifted blacks, faded",
    ffmpeg:
      "curves=all='0/0.05 0.5/0.5 1/0.96',eq=saturation=0.86,colorbalance=rs=0.03:gs=0.02:bh=-0.05",
    css: "contrast(0.94) saturate(0.86) brightness(1.04) sepia(0.05)",
  },
  {
    id: "cool",
    label: "Cool",
    hint: "Clean blue",
    ffmpeg: "colorbalance=rs=-0.05:bs=0.06:rh=-0.03:bh=0.05,eq=saturation=1.02:contrast=1.04",
    css: "saturate(1.02) contrast(1.04) hue-rotate(8deg)",
  },
  {
    id: "vivid",
    label: "Vivid",
    hint: "Colour pop",
    // vibrance≠saturate - keep the CSS bump mild so live doesn't blow past export.
    ffmpeg: "vibrance=intensity=0.4,eq=contrast=1.07",
    css: "saturate(1.16) contrast(1.07)",
  },
  {
    id: "moody",
    label: "Moody",
    hint: "Dark, desaturated",
    ffmpeg: "eq=brightness=-0.035:contrast=1.2:saturation=0.86,colorbalance=bs=0.05:rh=0.03",
    css: "brightness(0.965) contrast(1.2) saturate(0.86) hue-rotate(4deg)",
  },
  {
    id: "golden",
    label: "Golden",
    hint: "Sunset warmth",
    ffmpeg:
      "colorbalance=rs=0.06:rm=0.06:rh=0.07:bs=-0.05:bm=-0.05:bh=-0.08,eq=saturation=1.12:gamma=1.03",
    css: "sepia(0.14) saturate(1.12) hue-rotate(-6deg) brightness(1.02)",
  },
  {
    id: "mono",
    label: "Mono",
    hint: "Black and white",
    ffmpeg: "hue=s=0,eq=contrast=1.14",
    css: "grayscale(1) contrast(1.14)",
  },
];

export function isGradeLookId(v: unknown): v is GradeLookId {
  return GRADE_LOOKS.some((g) => g.id === v);
}

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(lo, Math.min(hi, n)) * 100) / 100;
}

export function sanitizeAdjust(raw: unknown): GradeAdjust {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    exposure: clamp(o.exposure, -1, 1, 0),
    contrast: clamp(o.contrast, -1, 1, 0),
    saturation: clamp(o.saturation, -1, 1, 0),
    temperature: clamp(o.temperature, -1, 1, 0),
    vignette: clamp(o.vignette, 0, 1, 0),
    sharpen: clamp(o.sharpen, 0, 1, 0),
    denoise: clamp(o.denoise, 0, 1, 0),
  };
}

export function sanitizeOutput(raw: unknown): OutputSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const h = Number(o.height);
  return { height: h === 2560 || h === 3840 ? h : 1920 };
}

export function outputSize(output?: OutputSettings): { width: number; height: number } {
  const size = OUTPUT_SIZES.find((s) => s.height === output?.height) ?? OUTPUT_SIZES[0]!;
  return { width: size.width, height: size.height };
}

const f = (n: number) => n.toFixed(3);

/** ffmpeg filters applied before cuts / zoom (noise is easier to remove pre-scale). */
export function ffmpegPreFilters(adjust?: GradeAdjust): string[] {
  const a = adjust ?? DEFAULT_ADJUST;
  if (a.denoise <= 0.01) return [];
  return [`hqdn3d=${f(a.denoise * 6)}:${f(a.denoise * 4.5)}:${f(a.denoise * 9)}:${f(a.denoise * 9)}`];
}

/** ffmpeg filters for the look + adjust sliders, in order. */
export function ffmpegGradeFilters(look: GradeLookId, adjust?: GradeAdjust): string[] {
  const a = adjust ?? DEFAULT_ADJUST;
  const out: string[] = [];
  const preset = GRADE_LOOKS.find((g) => g.id === look)?.ffmpeg;
  if (preset) out.push(preset);

  const eq: string[] = [];
  if (Math.abs(a.exposure) > 0.01) {
    eq.push(`brightness=${f(a.exposure * 0.08)}`, `gamma=${f(1 + a.exposure * 0.2)}`);
  }
  if (Math.abs(a.contrast) > 0.01) eq.push(`contrast=${f(1 + a.contrast * 0.35)}`);
  if (Math.abs(a.saturation) > 0.01) eq.push(`saturation=${f(1 + a.saturation * 0.6)}`);
  if (eq.length) out.push(`eq=${eq.join(":")}`);

  if (Math.abs(a.temperature) > 0.01) {
    const t = a.temperature;
    out.push(
      `colorbalance=rs=${f(t * 0.12)}:rm=${f(t * 0.1)}:rh=${f(t * 0.08)}:bs=${f(-t * 0.12)}:bm=${f(-t * 0.1)}:bh=${f(-t * 0.08)}`,
    );
  }
  if (a.vignette > 0.01) out.push(`vignette=angle=${f(a.vignette * 0.9)}`);
  if (a.sharpen > 0.01) out.push(`unsharp=5:5:${f(a.sharpen * 1.4)}:5:5:0`);
  return out;
}

/**
 * CSS preview of the grade - keep slider math aligned with `ffmpegGradeFilters`
 * so live playback tracks export instead of overshooting (old exposure used ×0.22
 * vs ffmpeg ×0.08; warmth used a soft-light wash that never matched colorbalance).
 */
export function cssGrade(
  look: GradeLookId,
  adjust?: GradeAdjust,
): { filter: string; tint: string | null; vignette: string | null } {
  const a = adjust ?? DEFAULT_ADJUST;
  const parts: string[] = [];
  const preset = GRADE_LOOKS.find((g) => g.id === look)?.css;
  if (preset && preset !== "none") parts.push(preset);

  // Match ffmpeg: brightness=e*0.08 + gamma≈1+e*0.2 → mild brightness + contrast.
  if (Math.abs(a.exposure) > 0.01) {
    parts.push(`brightness(${f(1 + a.exposure * 0.1)})`);
    parts.push(`contrast(${f(1 + a.exposure * 0.06)})`);
  }
  if (Math.abs(a.contrast) > 0.01) parts.push(`contrast(${f(1 + a.contrast * 0.35)})`);
  if (Math.abs(a.saturation) > 0.01) parts.push(`saturate(${f(1 + a.saturation * 0.6)})`);

  // Warmth in the filter graph (same layer as export), not a soft-light overlay.
  if (Math.abs(a.temperature) > 0.01) {
    const t = a.temperature;
    if (t > 0) {
      parts.push(`sepia(${f(t * 0.18)})`);
      parts.push(`saturate(${f(1 + t * 0.08)})`);
      parts.push(`hue-rotate(${f(-t * 6)}deg)`);
    } else {
      parts.push(`hue-rotate(${f(-t * 10)}deg)`);
      parts.push(`saturate(${f(1 - t * 0.04)})`);
    }
  }

  const vignette =
    a.vignette > 0.01
      ? `radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,${f(a.vignette * 0.55)}) 100%)`
      : null;
  // tint retired - kept in the return shape so callers stay compatible.
  return { filter: parts.length ? parts.join(" ") : "none", tint: null, vignette };
}

export function isAdjusted(adjust?: GradeAdjust): boolean {
  if (!adjust) return false;
  return (Object.keys(DEFAULT_ADJUST) as (keyof GradeAdjust)[]).some(
    (k) => Math.abs(adjust[k]) > 0.01,
  );
}
