/**
 * Shared enter / exit motion for hooks, motion graphics, and B-roll.
 * Preview (CSS / SVG) and export (SVG clocks + ffmpeg fades) use the same ids.
 */

export type MotionAnimId =
  | "none"
  | "fade"
  | "pop"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "zoom"
  | "blur-up";

export type MotionTiming = {
  enter: MotionAnimId;
  exit: MotionAnimId;
  /** Seconds for the enter ramp. */
  enterSec: number;
  /** Seconds for the exit ramp. */
  exitSec: number;
};

export const MOTION_ANIMS: {
  id: MotionAnimId;
  label: string;
  hint: string;
}[] = [
  { id: "none", label: "None", hint: "Hard cut" },
  { id: "fade", label: "Fade", hint: "Opacity only" },
  { id: "pop", label: "Pop", hint: "Scale + fade (default gfx)" },
  { id: "slide-up", label: "Slide Up", hint: "Rise into place" },
  { id: "slide-down", label: "Slide Down", hint: "Drop into place" },
  { id: "slide-left", label: "Slide Left", hint: "From the right" },
  { id: "slide-right", label: "Slide Right", hint: "From the left" },
  { id: "zoom", label: "Zoom", hint: "Punch in / out" },
  { id: "blur-up", label: "Blur Up", hint: "Soft rise (21st / Aura)" },
];

export const DEFAULT_GFX_MOTION: MotionTiming = {
  enter: "pop",
  exit: "fade",
  enterSec: 0.36,
  exitSec: 0.2,
};

export const DEFAULT_HOOK_MOTION: MotionTiming = {
  enter: "pop",
  exit: "fade",
  enterSec: 0.32,
  exitSec: 0.22,
};

export const DEFAULT_INSERT_MOTION: MotionTiming = {
  enter: "fade",
  exit: "fade",
  enterSec: 0.28,
  exitSec: 0.28,
};

/** Big-word callouts pop in / fade out by default. */
export const DEFAULT_CALLOUT_MOTION: MotionTiming = {
  enter: "pop",
  exit: "fade",
  enterSec: 0.32,
  exitSec: 0.2,
};

/** Alias when turning Animate back on after an explicit off. */
export const CALLOUT_MOTION_ON: MotionTiming = { ...DEFAULT_CALLOUT_MOTION };

/** Explicit off — both none. Missing motion means default (on). */
export const CALLOUT_MOTION_OFF: MotionTiming = {
  enter: "none",
  exit: "none",
  enterSec: 0.32,
  exitSec: 0.2,
};

export function calloutMotionEnabled(motion?: MotionTiming | null): boolean {
  // No field → animate with defaults. Only an explicit none/none turns it off.
  if (!motion) return true;
  return motion.enter !== "none" || motion.exit !== "none";
}

export function isMotionAnimId(v: unknown): v is MotionAnimId {
  return MOTION_ANIMS.some((a) => a.id === v);
}

export function sanitizeMotion(raw: unknown, fallback: MotionTiming): MotionTiming {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const enterSec = Math.max(0.05, Math.min(1.5, Number(o.enterSec) || fallback.enterSec));
  const exitSec = Math.max(0.05, Math.min(1.5, Number(o.exitSec) || fallback.exitSec));
  return {
    enter: isMotionAnimId(o.enter) ? o.enter : fallback.enter,
    exit: isMotionAnimId(o.exit) ? o.exit : fallback.exit,
    enterSec: Math.round(enterSec * 100) / 100,
    exitSec: Math.round(exitSec * 100) / 100,
  };
}

const c01 = (n: number) => Math.max(0, Math.min(1, n));
const easeOut = (x: number) => 1 - (1 - c01(x)) ** 3;
const easeIn = (x: number) => c01(x) ** 2;
const easeInOut = (x: number) => {
  const t = c01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
const easeBack = (x: number) => {
  const t = c01(x) - 1;
  return 1 + 2.5 * t ** 3 + 1.5 * t ** 2;
};

export type MotionPose = {
  opacity: number;
  tx: number;
  ty: number;
  scale: number;
  /** Approximate blur px for CSS preview; SVG uses opacity stand-in. */
  blur: number;
};

/** Combine enter (0→1) and exit (0→1) into a single pose. */
export function motionPose(
  enterProg: number,
  exitProg: number,
  enter: MotionAnimId,
  exit: MotionAnimId,
): MotionPose {
  const ein = sampleAnim(enter, easeOut(enterProg), "in");
  const eout = sampleAnim(exit, easeIn(exitProg), "out");
  return {
    opacity: ein.opacity * eout.opacity,
    tx: ein.tx + eout.tx,
    ty: ein.ty + eout.ty,
    scale: ein.scale * eout.scale,
    blur: Math.max(ein.blur, eout.blur),
  };
}

function sampleAnim(id: MotionAnimId, t: number, dir: "in" | "out"): MotionPose {
  // t = 0 start of ramp, 1 finished. For "in", t goes 0→1; for "out", t goes 0→1 as we leave.
  const u = dir === "in" ? t : 1 - t; // 0 = invisible/off, 1 = settled
  const off = dir === "out" ? t : 1 - t; // 0 = settled, 1 = fully off

  switch (id) {
    case "none":
      return { opacity: dir === "in" ? (t > 0.01 ? 1 : 0) : t < 0.99 ? 1 : 0, tx: 0, ty: 0, scale: 1, blur: 0 };
    case "fade":
      return { opacity: u, tx: 0, ty: 0, scale: 1, blur: 0 };
    case "pop":
      return {
        opacity: c01(u * 2.2),
        tx: 0,
        ty: dir === "in" ? 34 * (1 - easeOut(t)) : 18 * easeIn(t),
        scale: dir === "in" ? 0.72 + 0.28 * easeBack(t) : 1 - 0.08 * easeIn(t),
        blur: 0,
      };
    case "slide-up":
      return { opacity: u, tx: 0, ty: (dir === "in" ? 1 - u : off) * 80, scale: 1, blur: 0 };
    case "slide-down":
      return { opacity: u, tx: 0, ty: (dir === "in" ? -(1 - u) : -off) * 80, scale: 1, blur: 0 };
    case "slide-left":
      return { opacity: u, tx: (dir === "in" ? 1 - u : off) * 100, ty: 0, scale: 1, blur: 0 };
    case "slide-right":
      return { opacity: u, tx: (dir === "in" ? -(1 - u) : -off) * 100, ty: 0, scale: 1, blur: 0 };
    case "zoom":
      return {
        opacity: u,
        tx: 0,
        ty: 0,
        scale: dir === "in" ? 0.55 + 0.45 * easeOut(t) : 1 + 0.25 * easeIn(t),
        blur: 0,
      };
    case "blur-up":
      return {
        opacity: u,
        tx: 0,
        ty: (dir === "in" ? 1 - u : off) * 28,
        scale: 1,
        blur: (1 - u) * 10,
      };
    default:
      return { opacity: u, tx: 0, ty: 0, scale: 1, blur: 0 };
  }
}

/** SVG wrapper attributes from a pose (around local origin). */
export function svgMotionAttrs(pose: MotionPose): string {
  if (pose.opacity <= 0.01) return `opacity="0"`;
  const parts = [
    `opacity="${pose.opacity.toFixed(2)}"`,
    `transform="translate(${pose.tx.toFixed(1)} ${pose.ty.toFixed(1)}) scale(${pose.scale.toFixed(3)})"`,
  ];
  return parts.join(" ");
}

/** CSS style for B-roll / HTML preview of an insert at local time. */
export function insertMotionStyle(
  localT: number,
  duration: number,
  motion: MotionTiming,
): { opacity: number; transform: string; filter?: string } {
  const enterProg =
    motion.enter === "none" ? 1 : c01(localT / Math.max(0.05, motion.enterSec));
  const exitProg =
    motion.exit === "none"
      ? 0
      : c01((localT - (duration - motion.exitSec)) / Math.max(0.05, motion.exitSec));
  const pose = motionPose(enterProg, exitProg, motion.enter, motion.exit);
  return {
    opacity: pose.opacity,
    transform: `translate(${pose.tx}px, ${pose.ty}px) scale(${pose.scale})`,
    filter: pose.blur > 0.5 ? `blur(${pose.blur.toFixed(1)}px)` : undefined,
  };
}

/**
 * One-shot Ken Burns for still B-roll: ease-in-out push 1 → ~1.18
 * across the whole slot. Never loops — progress is clamped at the end.
 */
export function insertKenBurnsScale(
  localT: number,
  duration: number,
  seed = 0,
): number {
  const dur = Math.max(0.05, duration);
  const p = easeInOut(c01(localT / dur));
  const amp = 0.16 + (seed % 3) * 0.02; // 0.16–0.20
  const zoomIn = seed % 2 === 0;
  return zoomIn ? 1 + amp * p : 1 + amp * (1 - p);
}

/**
 * ffmpeg filter chain fragment for an insert input (before overlay).
 * Times are on the source/output timeline (`st` absolute).
 */
export function insertFfmpegAnimFilters(
  insStart: number,
  insEnd: number,
  motion: MotionTiming,
): string[] {
  const filters: string[] = [];
  const dur = Math.max(0.05, insEnd - insStart);
  const enterSec = Math.min(motion.enterSec, dur * 0.45);
  const exitSec = Math.min(motion.exitSec, dur * 0.45);
  if (motion.enter !== "none" && enterSec > 0.04) {
    filters.push(`fade=t=in:st=${insStart.toFixed(3)}:d=${enterSec.toFixed(3)}:alpha=1`);
  }
  if (motion.exit !== "none" && exitSec > 0.04) {
    const outStart = Math.max(insStart, insEnd - exitSec);
    filters.push(`fade=t=out:st=${outStart.toFixed(3)}:d=${exitSec.toFixed(3)}:alpha=1`);
  }
  // Soft zoom for zoom enter (preview has scale; export approximates with fade+slight scale)
  if (motion.enter === "zoom" || motion.exit === "zoom") {
    // keep alpha fades only — scale expressions fight overlay enable windows
  }
  return filters;
}
