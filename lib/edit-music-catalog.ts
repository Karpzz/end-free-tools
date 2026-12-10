/** Client-safe viral bed catalog (no Node fs). */

export type ViralBedId =
  | "pulse-drive"
  | "hype-rise"
  | "smooth-scroll"
  | "night-drive"
  | "city-pulse"
  | "soft-focus"
  | "rise-up"
  | "deep-cut"
  | "clean-wave"
  | "late-hook"
  | "bold-step"
  | "golden-hour"
  | "snap-back"
  | "quiet-room"
  | "street-heat"
  | "open-sky";

/** `"auto"` = AI picks from look / duration. */
export type BgMusicBedChoice = "auto" | ViralBedId;

export type ViralMood = "hype" | "soft" | "pulse" | "dark" | "clean";

export type ViralBed = {
  id: ViralBedId;
  label: string;
  hint: string;
  file: string;
  mood: ViralMood;
};

export const VIRAL_BEDS: ViralBed[] = [
  {
    id: "pulse-drive",
    label: "Pulse Drive",
    hint: "Classic short-form drive",
    file: "pulse-drive.mp3",
    mood: "pulse",
  },
  {
    id: "hype-rise",
    label: "Hype Rise",
    hint: "Punchy hooks · Impact / Glass",
    file: "hype-rise.mp3",
    mood: "hype",
  },
  {
    id: "smooth-scroll",
    label: "Smooth Scroll",
    hint: "Soft talk · Glow / White Pill",
    file: "smooth-scroll.mp3",
    mood: "soft",
  },
  {
    id: "night-drive",
    label: "Night Drive",
    hint: "Moody late-night bed",
    file: "night-drive.mp3",
    mood: "dark",
  },
  {
    id: "city-pulse",
    label: "City Pulse",
    hint: "Urban mid-tempo energy",
    file: "city-pulse.mp3",
    mood: "pulse",
  },
  {
    id: "soft-focus",
    label: "Soft Focus",
    hint: "Calm · lower captions",
    file: "soft-focus.mp3",
    mood: "soft",
  },
  {
    id: "rise-up",
    label: "Rise Up",
    hint: "Build into a punch",
    file: "rise-up.mp3",
    mood: "hype",
  },
  {
    id: "deep-cut",
    label: "Deep Cut",
    hint: "Heavier low-end bed",
    file: "deep-cut.mp3",
    mood: "dark",
  },
  {
    id: "clean-wave",
    label: "Clean Wave",
    hint: "Bright · minimal talk",
    file: "clean-wave.mp3",
    mood: "clean",
  },
  {
    id: "late-hook",
    label: "Late Hook",
    hint: "Suspense into payoff",
    file: "late-hook.mp3",
    mood: "dark",
  },
  {
    id: "bold-step",
    label: "Bold Step",
    hint: "Confident stride bed",
    file: "bold-step.mp3",
    mood: "hype",
  },
  {
    id: "golden-hour",
    label: "Golden Hour",
    hint: "Warm glow · film grade",
    file: "golden-hour.mp3",
    mood: "soft",
  },
  {
    id: "snap-back",
    label: "Snap Back",
    hint: "Quick cuts · short takes",
    file: "snap-back.mp3",
    mood: "hype",
  },
  {
    id: "quiet-room",
    label: "Quiet Room",
    hint: "Intimate talk · soft focus",
    file: "quiet-room.mp3",
    mood: "soft",
  },
  {
    id: "street-heat",
    label: "Street Heat",
    hint: "Gritty urban pulse",
    file: "street-heat.mp3",
    mood: "pulse",
  },
  {
    id: "open-sky",
    label: "Open Sky",
    hint: "Airy · longer cuts",
    file: "open-sky.mp3",
    mood: "clean",
  },
];

export const VIRAL_MOODS: { id: ViralMood | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "hype", label: "Hype" },
  { id: "pulse", label: "Pulse" },
  { id: "soft", label: "Soft" },
  { id: "dark", label: "Dark" },
  { id: "clean", label: "Clean" },
];

export function isViralBedId(v: unknown): v is ViralBedId {
  return VIRAL_BEDS.some((b) => b.id === v);
}

export function isBgMusicBedChoice(v: unknown): v is BgMusicBedChoice {
  return v === "auto" || isViralBedId(v);
}

export function getViralBed(id: ViralBedId): ViralBed {
  return VIRAL_BEDS.find((b) => b.id === id) ?? VIRAL_BEDS[0]!;
}

/**
 * AI pick - strongest viral bed for this cut’s look / duration.
 */
export function pickViralBed(doc: {
  look?: { effect?: string; casing?: string; italic?: boolean };
  hookTemplate?: string;
  durationSec?: number;
  grade?: string;
}): ViralBedId {
  const effect = doc.look?.effect ?? "";
  const casing = doc.look?.casing ?? "";
  const italic = Boolean(doc.look?.italic);
  const hook = doc.hookTemplate ?? "";
  const dur = typeof doc.durationSec === "number" ? doc.durationSec : 30;
  const grade = doc.grade ?? "";

  if (
    effect === "shadow" ||
    effect === "glow" ||
    (casing === "lower" && !italic) ||
    hook === "white-pill" ||
    hook === "caption"
  ) {
    if (grade === "warm" || grade === "film") return "golden-hour";
    return casing === "lower" ? "quiet-room" : "smooth-scroll";
  }
  if (
    effect === "stroke" ||
    effect === "glass" ||
    effect === "box" ||
    italic ||
    hook === "brutal" ||
    hook === "wordmark"
  ) {
    if (dur < 18) return "snap-back";
    return dur < 28 ? "hype-rise" : "rise-up";
  }
  if (grade === "contrast" || grade === "cool") return "night-drive";
  if (dur < 20) return "street-heat";
  if (dur < 28) return "city-pulse";
  if (dur > 50) return "open-sky";
  if (dur > 40) return "clean-wave";
  return "pulse-drive";
}

/** Resolve auto or manual choice to a concrete bed id. */
export function resolveBgMusicBed(doc: {
  bgMusicBed?: BgMusicBedChoice | null;
  look?: { effect?: string; casing?: string; italic?: boolean };
  hookTemplate?: string;
  durationSec?: number;
  grade?: string;
}): ViralBedId {
  const choice = doc.bgMusicBed;
  if (choice && choice !== "auto" && isViralBedId(choice)) return choice;
  return pickViralBed(doc);
}
