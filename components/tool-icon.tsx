"use client";

import {
  Binoculars,
  Clapperboard,
  GalleryVerticalEnd,
  LayoutTemplate,
  type LucideIcon,
  Sparkles,
  TextQuote,
} from "lucide-react";

import { cn } from "@/lib/utils";

const TOOL_ICONS: Record<string, LucideIcon> = {
  "competitor-research": Binoculars,
  "lander-mockups": LayoutTemplate,
  "viral-scripts": Sparkles,
  editing: Clapperboard,
  "clip-generator": GalleryVerticalEnd,
  "niche-scripts": TextQuote,
};

export function ToolIcon({
  slug,
  className,
  muted = true,
}: {
  slug: string;
  className?: string;
  muted?: boolean;
}) {
  const Icon = TOOL_ICONS[slug] ?? Sparkles;
  return (
    <Icon
      className={cn(
        "size-3.5 shrink-0",
        muted ? "text-muted-foreground" : "text-foreground",
        className,
      )}
      strokeWidth={2}
      aria-hidden
    />
  );
}
