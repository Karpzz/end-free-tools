/**
 * Motion-graphic template catalog cloned from BYQ Supply, 21st.dev, Aura.build,
 * and Dribbble short-form patterns. Each entry maps to an SVG `PopupKind` so
 * preview and ffmpeg export stay identical (we port motion clocks, not React/GSAP).
 */

import type { EditPopup } from "@/lib/edit-overlay";
import type { PopupKind } from "@/lib/edit-graphics";

export type GraphicSource = "byq" | "21st" | "aura" | "dribbble" | "end";

export type GraphicTemplate = {
  id: string;
  label: string;
  hint: string;
  source: GraphicSource;
  sourceLabel: string;
  url: string;
  kind: PopupKind;
  /** Prefill when the user picks this template. */
  seed: Partial<EditPopup>;
  /** Prefer longer on-screen dwell. */
  dwellSec?: number;
};

export const GRAPHIC_SOURCES: { id: GraphicSource; label: string }[] = [
  { id: "byq", label: "Kinetic" },
  { id: "21st", label: "Highlight" },
  { id: "aura", label: "Glass" },
  { id: "dribbble", label: "Social" },
  { id: "end", label: "Studio" },
];

/** Cloned / ported templates shown first in the Graphics → Add picker. */
export const GRAPHIC_TEMPLATES: GraphicTemplate[] = [
  {
    id: "byq-text-rotate",
    label: "Text Rotate",
    hint: "Lime chip cycles the last word",
    source: "byq",
    sourceLabel: "BYQ · text-rotate-01",
    url: "https://app.byq.supply/gems/text-rotate-01",
    kind: "rotate",
    dwellSec: 4.2,
    seed: {
      title: "Make it",
      text: "bold",
      items: ["bold", "electric", "alive", "effortless"],
      color: "#C5EF57",
      x: 0.5,
      y: 0.28,
    },
  },
  {
    id: "byq-focus-frame",
    label: "Focus Frame",
    hint: "Brackets tour words; rest blurs",
    source: "byq",
    sourceLabel: "BYQ · focus-frame-text-01",
    url: "https://app.byq.supply/gems/focus-frame-text-01",
    kind: "focus",
    dwellSec: 5.2,
    seed: {
      text: "Focus on every detail",
      items: ["Focus", "on", "every", "detail"],
      color: "#C5EF57",
      x: 0.5,
      y: 0.26,
    },
  },
  {
    id: "byq-flip-word",
    label: "Flip Word",
    hint: "Split-flap scramble into the word",
    source: "byq",
    sourceLabel: "BYQ · flip-word-reveal-01",
    url: "https://app.byq.supply/gems/flip-word-reveal-01",
    kind: "flip",
    dwellSec: 3.6,
    seed: {
      text: "SUPPLY",
      title: "DEMAND",
      color: "#FFCD33",
      x: 0.5,
      y: 0.28,
    },
  },
  {
    id: "byq-kinetic-wall",
    label: "Type Wall",
    hint: "Stacked marquees, one lime row",
    source: "byq",
    sourceLabel: "BYQ · kinetic-type-wall-01",
    url: "https://app.byq.supply/gems/kinetic-type-wall-01",
    kind: "wall",
    dwellSec: 4.5,
    seed: {
      text: "COPY PASTE SHIP",
      items: [
        "MOTION IS THE MESSAGE",
        "BUILT TO MOVE",
        "NEVER SITS STILL",
        "COPY PASTE SHIP",
        "CRAFT EVERY FRAME",
      ],
      color: "#C5EF57",
      x: 0.5,
      y: 0.22,
      scale: 0.95,
    },
  },
  {
    id: "byq-glass",
    label: "Glass Card",
    hint: "Frosted type card over the face",
    source: "byq",
    sourceLabel: "BYQ / Aura glass",
    url: "https://app.byq.supply/sections/algarve-hero-2",
    kind: "glass",
    dwellSec: 3.2,
    seed: {
      text: "Key line",
      color: "#C5EF57",
      x: 0.5,
      y: 0.3,
    },
  },
  {
    id: "21st-marker",
    label: "Marker Highlight",
    hint: "Yellow marker slides under the punch",
    source: "21st",
    sourceLabel: "21st · animbits/text-highlight",
    url: "https://21st.dev/animbits/text-highlight",
    kind: "marker",
    dwellSec: 2.8,
    seed: {
      text: "stand out",
      title: "Make your headline",
      color: "#FDE047",
      x: 0.5,
      y: 0.28,
    },
  },
  {
    id: "21st-wordmark",
    label: "Wordmark Stack",
    hint: "Big stacked kinetic lines",
    source: "21st",
    sourceLabel: "21st kinetic / wordmark",
    url: "https://21st.dev",
    kind: "stack",
    dwellSec: 3.4,
    seed: {
      items: ["CREATE", "SHIP", "REPEAT"],
      text: "CREATE",
      color: "#C5EF57",
      x: 0.5,
      y: 0.26,
    },
  },
  {
    id: "aura-glass-stat",
    label: "Glass Stat",
    hint: "Frosted card + counting number",
    source: "aura",
    sourceLabel: "Aura / BYQ glass + meter",
    url: "https://aura.build",
    kind: "glass",
    dwellSec: 3.0,
    seed: {
      text: "99.9% uptime",
      color: "#39E1FF",
      x: 0.28,
      y: 0.24,
    },
  },
  {
    id: "dribbble-ticker",
    label: "News Ticker",
    hint: "Thin strip + accent rule",
    source: "dribbble",
    sourceLabel: "Dribbble social ticker",
    url: "https://dribbble.com",
    kind: "chip",
    dwellSec: 2.4,
    seed: {
      text: "BREAKING · new drop",
      color: "#A3FF12",
      x: 0.5,
      y: 0.14,
    },
  },
  {
    id: "byq-badge-punch",
    label: "Badge Punch",
    hint: "Solid accent box label",
    source: "byq",
    sourceLabel: "BYQ badge / text-rotate chip",
    url: "https://app.byq.supply/gems/text-rotate-01",
    kind: "badge",
    dwellSec: 2.2,
    seed: {
      text: "NEW",
      color: "#C5EF57",
      x: 0.27,
      y: 0.22,
    },
  },
  {
    id: "byq-scroll-reveal",
    label: "Scroll Reveal",
    hint: "Calm stacked lines that settle in",
    source: "byq",
    sourceLabel: "BYQ · scroll-text-reveal-01",
    url: "https://app.byq.supply/gems/scroll-text-reveal-01",
    kind: "stack",
    dwellSec: 3.6,
    seed: {
      items: ["Calm.", "Fast.", "Yours."],
      text: "Calm.",
      color: "#FFFFFF",
      x: 0.5,
      y: 0.28,
    },
  },
  {
    id: "byq-timeline-steps",
    label: "Signal Timeline",
    hint: "Numbered steps on a lime spine",
    source: "byq",
    sourceLabel: "BYQ · scroll-timeline-01",
    url: "https://app.byq.supply/gems/scroll-timeline-01",
    kind: "steps",
    dwellSec: 4.2,
    seed: {
      title: "The arc",
      items: ["Signal", "Pivot", "Scale"],
      color: "#C5EF57",
      x: 0.5,
      y: 0.26,
    },
  },
  {
    id: "21st-kinetic-underline",
    label: "Kinetic Underline",
    hint: "Big word, growing underline",
    source: "21st",
    sourceLabel: "21st kinetic underline",
    url: "https://21st.dev/animbits/text-highlight",
    kind: "underline",
    dwellSec: 2.0,
    seed: {
      text: "INEVITABLE",
      color: "#FFE600",
      x: 0.5,
      y: 0.28,
    },
  },
  {
    id: "21st-tactile-block",
    label: "Tactile Block",
    hint: "Hard block highlight behind the punch",
    source: "21st",
    sourceLabel: "21st · tactile highlight",
    url: "https://21st.dev/codeweb-dev/tactile-highlight",
    kind: "badge",
    dwellSec: 2.4,
    seed: {
      text: "BETTER",
      color: "#FFFFFF",
      x: 0.5,
      y: 0.3,
    },
  },
  {
    id: "21st-glitch-flip",
    label: "Glitch Flip",
    hint: "Scramble into the target word",
    source: "21st",
    sourceLabel: "21st · glitch / flip",
    url: "https://21st.dev/daiwiikharihar/glitch-text-animation",
    kind: "flip",
    dwellSec: 3.4,
    seed: {
      text: "STATIC",
      title: "SIGNAL",
      color: "#39E1FF",
      x: 0.5,
      y: 0.28,
    },
  },
  {
    id: "aura-glass-line",
    label: "Aura Soft Line",
    hint: "Frosted line over the face cam",
    source: "aura",
    sourceLabel: "Aura glass type",
    url: "https://aura.build",
    kind: "glass",
    dwellSec: 3.0,
    seed: {
      text: "Built to feel inevitable",
      color: "#E5E7EB",
      x: 0.5,
      y: 0.3,
    },
  },
  {
    id: "dribbble-burst",
    label: "Social Burst",
    hint: "Star sticker punch",
    source: "dribbble",
    sourceLabel: "Dribbble social sticker",
    url: "https://dribbble.com",
    kind: "burst",
    dwellSec: 2.0,
    seed: {
      text: "GO",
      color: "#A3FF12",
      x: 0.72,
      y: 0.22,
    },
  },
];
