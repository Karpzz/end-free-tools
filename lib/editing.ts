import { GRADE_LOOKS, type GradeLookId } from "@/lib/edit-grade";
import type { PopupKind } from "@/lib/edit-graphics";
import type { EditIdeasPlan } from "@/lib/edit-ideas";
import type { EditDoc } from "@/lib/edit-overlay";
import { stripEmDashesDeep } from "@/lib/viral-scripts";
import type { AnalyzedVideo } from "@/lib/video-analyze";

export const EDITING_RESULT_KEY = "end.editing.result";
export const EDITING_ANALYSIS_KEY = "end.editing.analysis";
export const EDITING_IMPORT_KEY = "end.editing.import";

export type EditingPlatform = "instagram-reel" | "tiktok" | "youtube-short";

export type CaptionStylePreset =
  | "bold-operator"
  | "clean-minimal"
  | "high-energy-pop";

export type GradePreset = GradeLookId;

export const GRADE_PRESETS: {
  id: GradePreset;
  label: string;
  hint: string;
  image: string;
}[] = [
  {
    id: "neutral",
    label: "Off",
    hint: "No grade",
    image: "/editing/grades/neutral.jpg",
  },
  {
    id: "warm",
    label: "Warm",
    hint: "Gold",
    image: "/editing/grades/warm.jpg",
  },
  {
    id: "contrast",
    label: "Contrast",
    hint: "Punch",
    image: "/editing/grades/contrast.jpg",
  },
];

export type PacingPreset = "tight-jump-cut" | "documentary" | "smooth";

export type EditingModules = {
  burnInCaptions: boolean;
  postCaption: boolean;
  broll: boolean;
  zoomsFx: boolean;
  motionGraphics: boolean;
  colourGrading: boolean;
  musicMood: boolean;
  audioCleanup: boolean;
};

export const DEFAULT_EDITING_MODULES: EditingModules = {
  burnInCaptions: true,
  postCaption: true,
  broll: true,
  zoomsFx: false,
  motionGraphics: true,
  colourGrading: false,
  musicMood: true,
  audioCleanup: true,
};

export const MODULE_META: {
  key: keyof EditingModules;
  label: string;
  hint: string;
}[] = [
  {
    key: "burnInCaptions",
    label: "Burn-In Captions",
    hint: "Word-By-Word Overlays, Font Style, Keyword Emphasis",
  },
  {
    key: "postCaption",
    label: "Post Caption",
    hint: "Platform Caption, Hashtags, CTA",
  },
  {
    key: "broll",
    label: "B-Roll",
    hint: "Cutaway Cues Timed To Spoken Lines",
  },
  {
    key: "motionGraphics",
    label: "Motion Graphics",
    hint: "Lower Thirds, Number Callouts, Stickers",
  },
  {
    key: "colourGrading",
    label: "Colour Grading",
    hint: "Grade Direction Per Beat",
  },
  {
    key: "musicMood",
    label: "Music / SFX",
    hint: "Bed Mood, Drops, Sound Design Cues",
  },
  {
    key: "audioCleanup",
    label: "Audio Cleanup",
    hint: "Pause Trim, Levels, Denoise Notes",
  },
];

export type EditThemeId =
  | "big-type"
  | "cartoony"
  | "serious-podcast"
  | "clean-minimal"
  | "high-energy"
  | "neon-kinetic"
  | "stat-board"
  | "manifesto"
  | "news-flash"
  | "soft-editorial"
  | "prompt-cards"
  | "tier-list"
  | "explainer"
  | "carousel"
  | "split-screen";

/** Voices for Editing “from script” TTS (OpenAI). */
export const TTS_VOICES = [
  { id: "alloy", label: "Alloy", hint: "Neutral" },
  { id: "ash", label: "Ash", hint: "Clear" },
  { id: "coral", label: "Coral", hint: "Warm" },
  { id: "echo", label: "Echo", hint: "Steady" },
  { id: "nova", label: "Nova", hint: "Bright" },
  { id: "onyx", label: "Onyx", hint: "Deep" },
  { id: "sage", label: "Sage", hint: "Calm" },
  { id: "shimmer", label: "Shimmer", hint: "Light" },
] as const;

export type TtsVoiceId = (typeof TTS_VOICES)[number]["id"];

export const MAX_SCRIPT_CHARS = 2500;

export function isTtsVoiceId(v: unknown): v is TtsVoiceId {
  return TTS_VOICES.some((voice) => voice.id === v);
}

export type EditElementId =
  | "motion"
  | "charts"
  | "callouts"
  | "behind"
  | "popups"
  | "zooms";

export type EditElements = Record<EditElementId, boolean>;

export type ThemeTemplate = {
  id: EditThemeId;
  label: string;
  hint: string;
  styleBias: EditStyleId;
  image: string;
  /** Claude + heuristic recipe direction for this look family. */
  directorNotes: string;
  colors: string[];
  shapes: Array<"box" | "pill" | "bare">;
  popupKinds: PopupKind[];
  calloutDensity: number;
  popupDensity: number;
  zoomScale: number;
  preferBehind: boolean;
  forceHook: boolean;
};

export const EDIT_THEMES: ThemeTemplate[] = [
  {
    id: "big-type",
    label: "Big Type",
    hint: "Huge karaoke captions, bold punches",
    styleBias: "captions",
    image: "/editing/themes/big-type.jpg",
    directorNotes:
      "CAPTIONS-first karaoke. Giant active-word pops. Sparse box callouts only on money/numbers. No camera zooms.",
    colors: ["#FFE600", "#FFFFFF", "#0B0B0B"],
    shapes: ["box", "bare"],
    popupKinds: ["underline", "marker", "rotate", "stat", "checklist"],
    calloutDensity: 0.7,
    popupDensity: 0.55,
    zoomScale: 1.08,
    preferBehind: false,
    forceHook: false,
  },
  {
    id: "neon-kinetic",
    label: "Neon Kinetic",
    hint: "Cyan/magenta callouts, hook card, dense graphics",
    styleBias: "motion",
    image: "/editing/themes/neon-kinetic.jpg",
    directorNotes:
      "MOTION pack. Hook title first 2s. Prefer ORBIT rings + UNDERLINE kinetic type + STACK layers - not plain text badges. Alternating cyan/magenta. Never leave talking-only >2s.",
    colors: ["#39E1FF", "#FF4D6D", "#A3FF12", "#FFFFFF"],
    shapes: ["box", "pill"],
    popupKinds: ["rotate", "focus", "flip", "wall", "glass", "underline", "stack", "steps", "compare", "orbit"],
    calloutDensity: 1.15,
    popupDensity: 1.25,
    zoomScale: 1.18,
    preferBehind: true,
    forceHook: true,
  },
  {
    id: "stat-board",
    label: "Stat Board",
    hint: "Numbers, %, charts as the hero visual",
    styleBias: "motion",
    image: "/editing/themes/stat-board.jpg",
    directorNotes:
      "Numbers/$/% MUST become animated BARS, METER rings, or CARD charts - not text stickers. STAT only as backup. Callouts are short metrics. Behind-head once for the biggest claim. Give charts 1.4-1.8s dwell so fills animate.",
    colors: ["#A3FF12", "#39E1FF", "#FFE600", "#FFFFFF"],
    shapes: ["box", "pill"],
    popupKinds: ["stat", "bars", "meter", "line", "compare", "panel", "tier", "marker", "rotate"],
    calloutDensity: 1.0,
    popupDensity: 1.4,
    zoomScale: 1.14,
    preferBehind: true,
    forceHook: true,
  },
  {
    id: "cartoony",
    label: "Sticker Pack",
    hint: "Bursts, chips, playful pop-ins",
    styleBias: "motion",
    image: "/editing/themes/cartoony.jpg",
    directorNotes:
      "Playful sticker energy. Prefer BURST + STACK + ORBIT motion stickers over flat chips. Rounded pill callouts. Bright colours. Keep captions readable under the stickers.",
    colors: ["#FF4D6D", "#39E1FF", "#FFE600", "#A3FF12"],
    shapes: ["pill", "box"],
    popupKinds: ["rotate", "flip", "wall", "glass", "art", "chips", "burst", "stack", "arrow"],
    calloutDensity: 0.95,
    popupDensity: 1.45,
    zoomScale: 1.14,
    preferBehind: false,
    forceHook: false,
  },
  {
    id: "manifesto",
    label: "Manifesto",
    hint: "Bare punch lines + hard opinions",
    styleBias: "captions",
    image: "/editing/themes/manifesto.jpg",
    directorNotes:
      "Opinion-led. Bare (no box) callouts for hard claims. Minimal popups. Big captions. Emphasize contrast words. One behind-head line max.",
    colors: ["#FFFFFF", "#FFE600", "#FF4D6D"],
    shapes: ["bare", "box"],
    popupKinds: ["focus", "marker", "underline", "stack", "compare"],
    calloutDensity: 0.85,
    popupDensity: 0.4,
    zoomScale: 1.1,
    preferBehind: true,
    forceHook: false,
  },
  {
    id: "news-flash",
    label: "News Flash",
    hint: "Pill lower-thirds + arrow CTAs",
    styleBias: "motion",
    image: "/editing/themes/news-flash.jpg",
    directorNotes:
      "Broadcast energy. Pill lower-thirds. UNDERLINE + ARROW + METER for headlines/CTAs/stats. Hook as flash headline. ",
    colors: ["#FF4D6D", "#FFFFFF", "#39E1FF", "#FFE600"],
    shapes: ["pill", "box"],
    popupKinds: ["stat", "marker", "rotate", "underline", "meter", "checklist", "arrow", "cta", "panel"],
    calloutDensity: 1.05,
    popupDensity: 1.1,
    zoomScale: 1.15,
    preferBehind: false,
    forceHook: true,
  },
  {
    id: "serious-podcast",
    label: "Serious Podcast",
    hint: "Clean lower thirds, restrained motion",
    styleBias: "captions",
    image: "/editing/themes/serious-podcast.jpg",
    directorNotes:
      "Restrained. Small pill/lower-third callouts only. Few popups. Prefer sentence case if uppercase is off. No bursts.",
    colors: ["#FFFFFF", "#39E1FF", "#E5E7EB"],
    shapes: ["pill", "box"],
    popupKinds: ["glass", "marker", "checklist", "stat", "steps"],
    calloutDensity: 0.55,
    popupDensity: 0.35,
    zoomScale: 1.06,
    preferBehind: false,
    forceHook: false,
  },
  {
    id: "soft-editorial",
    label: "Soft Editorial",
    hint: "Quiet type, elegant spacing",
    styleBias: "captions",
    image: "/editing/themes/soft-editorial.jpg",
    directorNotes:
      "Editorial calm. Sparse callouts, almost no popups, Sentence case friendly. White/soft accents only.",
    colors: ["#FFFFFF", "#E5E7EB", "#39E1FF"],
    shapes: ["bare", "pill"],
    popupKinds: ["glass", "stack", "checklist", "art"],
    calloutDensity: 0.4,
    popupDensity: 0.25,
    zoomScale: 1.05,
    preferBehind: false,
    forceHook: false,
  },
  {
    id: "clean-minimal",
    label: "Clean Minimal",
    hint: "Sparse type",
    styleBias: "captions",
    image: "/editing/themes/clean-minimal.jpg",
    directorNotes:
      "Minimal. Max 2-3 callouts total. Tiny popup count. Lots of breathing room.",
    colors: ["#FFFFFF", "#FFE600"],
    shapes: ["bare", "box"],
    popupKinds: ["underline", "marker", "checklist"],
    calloutDensity: 0.35,
    popupDensity: 0.2,
    zoomScale: 1.05,
    preferBehind: false,
    forceHook: false,
  },
  {
    id: "high-energy",
    label: "High Energy",
    hint: "Dense callouts, behind-head, charts",
    styleBias: "motion",
    image: "/editing/themes/high-energy.jpg",
    directorNotes:
      "Max density MOTION. Hook + behind-head + BARS/METER/CARD charts + STACK/ORBIT/BURST stickers. Pack a graphic every 1.5-2s. Prefer animated shapes over text badges. Lime/yellow. Never leave talking-only.",
    colors: ["#A3FF12", "#FFE600", "#39E1FF", "#FF4D6D"],
    shapes: ["box", "pill", "bare"],
    popupKinds: ["rotate", "focus", "flip", "wall", "bars", "stat", "stack", "art", "steps", "meter", "compare", "panel", "cta"],
    calloutDensity: 1.3,
    popupDensity: 1.45,
    zoomScale: 1.2,
    preferBehind: true,
    forceHook: true,
  },
  {
    id: "prompt-cards",
    label: "Prompt Cards",
    hint: "You write / you get cards timed to speech",
    styleBias: "motion",
    image: "/editing/themes/prompt-cards.jpg",
    directorNotes:
      "PROMPT-CARDS format (Faryal-style). Pair beats: PROMPT chat card (typewriter) tucked high / behind, then CHECKLIST or CHIPS or STEPS or BARS result card in front. Prefer brand accent #5840DC or theme colors. Dwell 1.5-2s so type + row reveal animate. Hook pill optional. Avoid plain badge stickers.",
    colors: ["#5840DC", "#39E1FF", "#FFE600", "#FFFFFF"],
    shapes: ["pill", "box"],
    popupKinds: ["prompt", "marker", "rotate", "checklist", "chips", "steps", "bars", "cta", "endcard"],
    calloutDensity: 0.7,
    popupDensity: 1.4,
    zoomScale: 1.12,
    preferBehind: true,
    forceHook: true,
  },
  {
    id: "tier-list",
    label: "Tier List",
    hint: "S–F board that fills as you rank",
    styleBias: "motion",
    image: "/editing/themes/stat-board.jpg",
    directorNotes:
      "TIER-LIST format (Faryal). When the speaker ranks things, use ONE long-lived TIER board (kind tier): title = what is being ranked, text = short tag, items = names in speak order, values = tier index 0=S 1=A 2=B 3=C 4=D 5=F. Place high (y≈0.22, x=0.5). Hold across the ranking. End with a CTA card. Prefer brand accent. Avoid inventing tiers the speaker did not say.",
    colors: ["#E5484D", "#F76B15", "#FFC53D", "#46A758", "#3E63DD", "#8E4EC6"],
    shapes: ["box", "pill"],
    popupKinds: ["tier", "cta", "stack", "compare", "marker", "rotate"],
    calloutDensity: 0.55,
    popupDensity: 0.9,
    zoomScale: 1.08,
    preferBehind: true,
    forceHook: true,
  },
  {
    id: "explainer",
    label: "Explainer",
    hint: "Full-width tip panel with animated chart",
    styleBias: "motion",
    image: "/editing/themes/news-flash.jpg",
    directorNotes:
      "EXPLAINER format (Faryal). Open with a hook line, then a PANEL (kind panel) that drops over the top half: title = the tip, text = short badge (e.g. 6x faster), items + values for the chart, unit when spoken. Keep face cam clear in the lower half (panel y≈0.28, x=0.5). Prefer panel over floating bars when teaching a trend or process. Close with CTA when a follow ask is spoken.",
    colors: ["#5840DC", "#39E1FF", "#A3FF12", "#FFFFFF"],
    shapes: ["box", "pill"],
    popupKinds: ["panel", "steps", "checklist", "line", "bars", "cta", "focus", "glass"],
    calloutDensity: 0.7,
    popupDensity: 1.15,
    zoomScale: 1.1,
    preferBehind: false,
    forceHook: true,
  },
  {
    id: "carousel",
    label: "Carousel",
    hint: "Type this → carousel cover pops in",
    styleBias: "motion",
    image: "/editing/themes/prompt-cards.jpg",
    directorNotes:
      "CAROUSEL format (Faryal carousel-reel). Pair beats: PROMPT chat card top-right (text = short /command under ~20 chars, items = 1-2 photo labels as attachments, title = Type this) then COVER top-left (items = 2-4 big cover lines, text = Swipe → or FOR THIS CAROUSEL, unit = bold|polaroids, color = brand). Yellow kinetic underline optional for the FOR THIS CAROUSEL line. Prefer behind-head. End with CTA or endcard. Never invent photo content - use spoken labels only.",
    colors: ["#FFDE3C", "#5840DC", "#FFFFFF", "#0C0C10"],
    shapes: ["pill", "box"],
    popupKinds: ["prompt", "cover", "underline", "marker", "cta", "endcard"],
    calloutDensity: 0.45,
    popupDensity: 1.25,
    zoomScale: 1.08,
    preferBehind: true,
    forceHook: true,
  },
  {
    id: "split-screen",
    label: "Split Screen",
    hint: "Chat panel + before/after over face cam",
    styleBias: "motion",
    image: "/editing/themes/neon-kinetic.jpg",
    directorNotes:
      "SPLIT-SCREEN format (Faryal). Use SPLIT (kind split) for each write/get beat: text = /command (under ~24 chars), title = intro line, items = [before label, after label, optional model name], unit = dark|light, x=0.5 y=0.32 so the panel sits in the top half and the face stays clear below. After side reveals mid-fill. Close with ENDCARD (title = headline, items = [pill, @handle], text = sub). Hard cut energy - one split at a time, long dwell 3.5-5s.",
    colors: ["#D97757", "#5840DC", "#FFFFFF", "#141218"],
    shapes: ["pill", "box"],
    popupKinds: ["split", "endcard", "cta", "prompt", "glass", "marker"],
    calloutDensity: 0.35,
    popupDensity: 0.95,
    zoomScale: 1.05,
    preferBehind: false,
    forceHook: true,
  },
];

export const EDIT_ELEMENTS: {
  id: EditElementId;
  label: string;
  hint: string;
}[] = [
  { id: "motion", label: "Motion Graphics", hint: "Checklists, steps, typed cards, art" },
  { id: "charts", label: "Charts / Stats", hint: "Stats, bars, rings, trend lines" },
  { id: "callouts", label: "Callout Boxes", hint: "Keyword pop-ins" },
  { id: "behind", label: "Behind Head", hint: "Type under the subject" },
  { id: "popups", label: "Popups", hint: "Stickers + kinetic shapes" },
];

export const DEFAULT_EDIT_ELEMENTS: EditElements = {
  motion: true,
  charts: true,
  callouts: true,
  behind: true,
  popups: true,
  zooms: true,
};

export function isEditThemeId(v: unknown): v is EditThemeId {
  return EDIT_THEMES.some((t) => t.id === v);
}

export function normalizeEditElements(raw: unknown): EditElements {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const next = { ...DEFAULT_EDIT_ELEMENTS };
  for (const el of EDIT_ELEMENTS) {
    if (typeof o[el.id] === "boolean") next[el.id] = o[el.id] as boolean;
  }
  return next;
}

export type EditingInput = {
  businessName: string;
  niche: string;
  platform: EditingPlatform;
  modules: EditingModules;
  editStyle?: EditStyleId;
  theme?: EditThemeId;
  /**
   * Curated @mr.iliquid hook + caption pack, or `"auto"` so Claude picks
   * template + caption Y + hook font from the library on first render.
   */
  styleTemplate?: string;
  /** Optional caption text colour override (hex). Used by Simplified Workflow. */
  captionColor?: string;
  /** When true, spoken word uses captionHighlightColor. */
  captionHighlight?: boolean;
  /** Optional spoken-word highlight colour (hex). */
  captionHighlightColor?: string;
  elements?: EditElements;
  /** 0–100 visual density for auto graphics. */
  visualIntensity?: number;
  /** When true (default), first render auto-adds callouts, popups, behind-head type. */
  autoVisuals?: boolean;
  captionStyle?: CaptionStylePreset;
  gradePreset?: GradePreset;
  pacing?: PacingPreset;
  /** Optional spoken script / viral post context */
  scriptContext?: string;
  sourcePostId?: string;
  offer?: string;
  brandVoice?: string;
  cta?: string;
};

export const DEFAULT_EDITING_INPUT: EditingInput = {
  businessName: "",
  niche: "",
  platform: "instagram-reel",
  modules: { ...DEFAULT_EDITING_MODULES },
  editStyle: "captions",
  theme: "big-type",
  styleTemplate: "auto",
  // Captions default = no graphics pack.
  elements: {
    motion: false,
    charts: false,
    callouts: false,
    behind: false,
    popups: false,
    zooms: false,
  },
  visualIntensity: 0,
  autoVisuals: false,
  captionStyle: "bold-operator",
  gradePreset: "neutral",
  pacing: "smooth",
  scriptContext: "",
  offer: "",
  brandVoice: "",
  cta: "",
};
export type VideoAnalysis = AnalyzedVideo & {
  analyzedAt: string;
  /** Server job holding the uploaded take for render / re-render. */
  jobId?: string;
};

export type EditStyleId = "motion" | "captions";

export const EDIT_STYLES: {
  id: EditStyleId;
  label: string;
  tagline: string;
  look: string;
  refCode: string;
  refHandle: string;
  image: string;
}[] = [
  {
    id: "captions",
    label: "Captions",
    tagline: "Captions + Cuts + Hook",
    look: "Clean burn-in captions, silence cuts, one opening hook. No graphics, zooms, or gimmicks.",
    refCode: "Dgg-zVthmze",
    refHandle: "viashaan",
    image: "/editing/looks/captions.jpg",
  },
  {
    id: "motion",
    label: "Motion",
    tagline: "Full Motion Pack",
    look: "Hook, captions, callouts, behind-head type, info graphics, and B-roll - the full edit.",
    refCode: "Dgf2NuBv4Yv",
    refHandle: "eightsenses.media",
    image: "/editing/looks/motion.jpg",
  },
];

export function isEditStyleId(v: unknown): v is EditStyleId {
  return v === "motion" || v === "captions";
}

export function editStyleLabel(id: EditStyleId): string {
  return EDIT_STYLES.find((s) => s.id === id)?.label ?? id;
}

export type RenderedVideo = {
  styleId: EditStyleId;
  videoUrl: string;
  renderedAt: string;
};

export type StyleVariant = {
  id: string;
  name: string;
  whenToUse: string;
  look: string;
  pacing: string;
};

export type TimelineBeat = {
  tStart: string;
  tEnd: string;
  spoken: string;
  action: string;
  broll?: string;
  zoomFx?: string;
  graphics?: string;
  gradeNote?: string;
};

export type BurnInCaption = {
  t: string;
  text: string;
  emphasis?: string;
};

export type PostCaptionPack = {
  caption: string;
  hashtags: string[];
  cta: string;
};

export type MusicMoodPack = {
  bed: string;
  bpmFeel: string;
  sfx: string[];
  ducking: string;
};

export type AudioCleanupPack = {
  trims: string[];
  levels: string;
  notes: string[];
};

export type EditingResult = {
  summary: string;
  platform: string;
  durationSec: number;
  styleVariants: StyleVariant[];
  recommendedVariantId: string;
  timeline: TimelineBeat[];
  burnInCaptions: BurnInCaption[];
  captionStyleNotes: string;
  postCaption: PostCaptionPack | null;
  musicMood: MusicMoodPack | null;
  audioCleanup: AudioCleanupPack | null;
  capCutSteps: string[];
  disabledModulesNote: string;
  modules: EditingModules;
  input: EditingInput;
  analysis: VideoAnalysis;
};

export type EditingPayload = {
  result: EditingResult;
  selectedVariantId: string;
  createdAt: string;
  jobId?: string;
  activeStyleId?: EditStyleId;
  renders?: Partial<Record<EditStyleId, RenderedVideo>>;
};

export type EditingScriptImport = {
  label: string;
  businessName?: string;
  niche?: string;
  platform?: EditingPlatform;
  scriptContext: string;
  sourcePostId?: string;
  offer?: string;
  brandVoice?: string;
  cta?: string;
};

function asString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string").map((s) => s.trim()).filter(Boolean)
    : [];
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

export function normalizeModules(raw: unknown): EditingModules {
  const o =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    burnInCaptions: asBool(o.burnInCaptions, true),
    postCaption: asBool(o.postCaption, true),
    broll: asBool(o.broll, true),
    zoomsFx: asBool(o.zoomsFx, false),
    motionGraphics: asBool(o.motionGraphics, true),
    colourGrading: asBool(o.colourGrading, false),
    musicMood: asBool(o.musicMood, true),
    audioCleanup: asBool(o.audioCleanup, true),
  };
}

export function isEditingInput(body: unknown): body is EditingInput {
  if (!body || typeof body !== "object") return false;
  const o = body as Record<string, unknown>;
  return (
    typeof o.businessName === "string" &&
    typeof o.niche === "string" &&
    typeof o.platform === "string" &&
    ["instagram-reel", "tiktok", "youtube-short"].includes(o.platform)
  );
}

export function isVideoAnalysis(body: unknown): body is VideoAnalysis {
  if (!body || typeof body !== "object") return false;
  const o = body as Record<string, unknown>;
  return (
    typeof o.durationSec === "number" &&
    typeof o.fileName === "string" &&
    typeof o.analyzedAt === "string"
  );
}

export function platformLabel(platform: EditingPlatform | string): string {
  switch (platform) {
    case "instagram-reel":
      return "Instagram Reel";
    case "tiktok":
      return "TikTok";
    case "youtube-short":
      return "YouTube Short";
    default:
      return platform;
  }
}

export function captionStyleLabel(preset?: CaptionStylePreset): string {
  switch (preset) {
    case "clean-minimal":
      return "Clean Minimal";
    case "high-energy-pop":
      return "High-Energy Pop";
    case "bold-operator":
    default:
      return "Bold Operator";
  }
}

export function gradeLabel(preset?: GradePreset): string {
  return GRADE_LOOKS.find((g) => g.id === preset)?.label ?? "Neutral";
}

export function pacingLabel(preset?: PacingPreset): string {
  switch (preset) {
    case "documentary":
      return "Documentary";
    case "smooth":
      return "Smooth";
    case "tight-jump-cut":
    default:
      return "Tight Jump-Cut";
  }
}

export function disabledModulesSummary(modules: EditingModules): string {
  const off = MODULE_META.filter((m) => !modules[m.key]).map((m) => m.label);
  if (!off.length) return "";
  return `Disabled modules (omit from CapCut steps): ${off.join(", ")}.`;
}

export function normalizeEditingResult(
  raw: unknown,
  input: EditingInput,
  analysis: VideoAnalysis,
): EditingResult {
  const o =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const modules = normalizeModules(o.modules ?? input.modules);

  const styleVariantsRaw = Array.isArray(o.styleVariants)
    ? (o.styleVariants as Record<string, unknown>[])
    : [];
  const styleVariants: StyleVariant[] = styleVariantsRaw
    .slice(0, 3)
    .map((v, i) => ({
      id: asString(v.id) || `style-${i + 1}`,
      name: asString(v.name) || `Style ${i + 1}`,
      whenToUse: asString(v.whenToUse),
      look: asString(v.look),
      pacing: asString(v.pacing),
    }));

  while (styleVariants.length < 3) {
    const i = styleVariants.length;
    styleVariants.push({
      id: `style-${i + 1}`,
      name: ["Punchy Operator", "Clean Authority", "High Energy"][i]!,
      whenToUse: "Use when the take needs a clear edit identity.",
      look: "Short-form CapCut look matched to the brand.",
      pacing: pacingLabel(input.pacing),
    });
  }

  const timelineRaw = Array.isArray(o.timeline)
    ? (o.timeline as Record<string, unknown>[])
    : [];
  const timeline: TimelineBeat[] = timelineRaw.map((b) => ({
    tStart: asString(b.tStart),
    tEnd: asString(b.tEnd),
    spoken: asString(b.spoken),
    action: asString(b.action),
    broll: modules.broll ? asString(b.broll) || undefined : undefined,
    zoomFx: modules.zoomsFx ? asString(b.zoomFx) || undefined : undefined,
    graphics: modules.motionGraphics
      ? asString(b.graphics) || undefined
      : undefined,
    gradeNote: modules.colourGrading
      ? asString(b.gradeNote) || undefined
      : undefined,
  }));

  const captionsRaw = Array.isArray(o.burnInCaptions)
    ? (o.burnInCaptions as Record<string, unknown>[])
    : [];
  const burnInCaptions: BurnInCaption[] = modules.burnInCaptions
    ? captionsRaw.map((c) => ({
        t: asString(c.t),
        text: asString(c.text),
        emphasis: asString(c.emphasis) || undefined,
      }))
    : [];

  let postCaption: PostCaptionPack | null = null;
  if (modules.postCaption && o.postCaption && typeof o.postCaption === "object") {
    const p = o.postCaption as Record<string, unknown>;
    postCaption = {
      caption: asString(p.caption),
      hashtags: asStringArray(p.hashtags),
      cta: asString(p.cta),
    };
  }

  let musicMood: MusicMoodPack | null = null;
  if (modules.musicMood && o.musicMood && typeof o.musicMood === "object") {
    const m = o.musicMood as Record<string, unknown>;
    musicMood = {
      bed: asString(m.bed),
      bpmFeel: asString(m.bpmFeel),
      sfx: asStringArray(m.sfx),
      ducking: asString(m.ducking),
    };
  }

  let audioCleanup: AudioCleanupPack | null = null;
  if (
    modules.audioCleanup &&
    o.audioCleanup &&
    typeof o.audioCleanup === "object"
  ) {
    const a = o.audioCleanup as Record<string, unknown>;
    audioCleanup = {
      trims: asStringArray(a.trims),
      levels: asString(a.levels),
      notes: asStringArray(a.notes),
    };
  }

  const recommendedVariantId =
    asString(o.recommendedVariantId) || styleVariants[0]!.id;

  const result: EditingResult = {
    summary: asString(o.summary) || "CapCut-ready edit brief from uploaded footage.",
    platform: platformLabel(input.platform),
    durationSec:
      typeof o.durationSec === "number" ? o.durationSec : analysis.durationSec,
    styleVariants,
    recommendedVariantId,
    timeline,
    burnInCaptions,
    captionStyleNotes: modules.burnInCaptions
      ? asString(o.captionStyleNotes) ||
        `${captionStyleLabel(input.captionStyle)}: bold keywords, safe margins, human pass for names and numbers.`
      : "",
    postCaption,
    musicMood,
    audioCleanup,
    capCutSteps: asStringArray(o.capCutSteps),
    disabledModulesNote:
      asString(o.disabledModulesNote) || disabledModulesSummary(modules),
    modules,
    input: {
      ...input,
      modules,
      businessName: input.businessName.trim(),
      niche: input.niche.trim(),
    },
    analysis,
  };

  return stripEmDashesDeep(result);
}

export function saveEditingPayload(payload: EditingPayload) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(EDITING_RESULT_KEY, JSON.stringify(payload));
}

export function loadEditingPayload(): EditingPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(EDITING_RESULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EditingPayload;
    if (!parsed?.result) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const EDITING_SESSION_KEY = "end.editing.session";

export type EditingNote = { id: string; t: number; text: string; at: string };
export type EditingVersion = {
  id: string;
  name: string;
  at: string;
  edit: EditDoc;
};

/** Live editor state: the uploaded job, the editable doc, and the last export. */
export type EditingSession = {
  jobId: string;
  input: EditingInput;
  previewUrl: string;
  edit: EditDoc;
  exported?: RenderedVideo;
  /** 5s “Render this part” check - separate from full `exported`. */
  exportedPart?: RenderedVideo;
  /** JSON of the doc that produced `exported`, to flag unexported changes. */
  exportedKey?: string;
  /** Vision director output: per-part graphic ideas for this take. */
  ideas?: EditIdeasPlan;
  createdAt: string;
  /** Timestamped notes to paste back to the agent. */
  notes?: EditingNote[];
  /** Named checkpoints (survives browser restart via localStorage). */
  versions?: EditingVersion[];
  /** Undo/redo stacks persisted across reload (capped). */
  historyPast?: EditDoc[];
  historyFuture?: EditDoc[];
  magnet?: boolean;
  timelineZoom?: number;
};

/**
 * Live player URL for the original upload.
 * Re-encoded preview.mp4 proxies wash HDR / HLG colour - never use those here.
 *
 * Default stamp is stable so edit-doc saves do not remount `<video>` / kill playback.
 * Pass a new stamp only when the source file itself is replaced.
 */
export function livePreviewUrl(
  jobId: string,
  stamp: string | number = "source",
): string {
  return `/api/editing/video/${encodeURIComponent(jobId)}?kind=source&v=${stamp}`;
}

function isSourcePreviewUrl(url: string | undefined, jobId: string): boolean {
  if (!url) return false;
  const prefix = `/api/editing/video/${encodeURIComponent(jobId)}?`;
  return url.startsWith(prefix) && url.includes("kind=source");
}

/** Point the session player at the original take (keeps edit/export URLs intact). */
export function withLivePreview(session: EditingSession): EditingSession {
  const url = livePreviewUrl(session.jobId);
  if (session.previewUrl === url) return session;
  // Normalize legacy `?v=<timestamp>` source URLs once, then stay put.
  if (isSourcePreviewUrl(session.previewUrl, session.jobId)) {
    return { ...session, previewUrl: url };
  }
  return { ...session, previewUrl: url };
}

function writeSessionStore(raw: string) {
  try {
    localStorage.setItem(EDITING_SESSION_KEY, raw);
  } catch {
    /* quota */
  }
  try {
    sessionStorage.setItem(EDITING_SESSION_KEY, raw);
  } catch {
    /* quota */
  }
}

export function saveEditingSession(session: EditingSession) {
  if (typeof window === "undefined") return;
  try {
    // Cap undo stacks so localStorage stays under typical quotas.
    const slim: EditingSession = {
      ...withLivePreview(session),
      historyPast: (session.historyPast ?? []).slice(-8),
      historyFuture: (session.historyFuture ?? []).slice(0, 8),
      versions: (session.versions ?? []).slice(-8),
    };
    writeSessionStore(JSON.stringify(slim));
  } catch {
    /* edits still live in memory */
  }
}

export function loadEditingSession(): EditingSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      localStorage.getItem(EDITING_SESSION_KEY) ||
      sessionStorage.getItem(EDITING_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EditingSession;
    if (!(parsed?.jobId && parsed.edit)) return null;
    const next = withLivePreview(parsed);
    // Migrate older sessionStorage-only / washed-preview sessions.
    writeSessionStore(JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export function clearEditingSession() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(EDITING_SESSION_KEY);
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem(EDITING_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function saveEditingImport(data: EditingScriptImport) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(EDITING_IMPORT_KEY, JSON.stringify(data));
}

export function loadEditingImport(): EditingScriptImport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(EDITING_IMPORT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as EditingScriptImport;
  } catch {
    return null;
  }
}

export function clearEditingImport() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(EDITING_IMPORT_KEY);
}
