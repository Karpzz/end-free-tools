"use client";

import {
  Binoculars,
  Clapperboard,
  GalleryVerticalEnd,
  LayoutTemplate,
  type LucideIcon,
  Megaphone,
  ScrollText,
  Sparkles,
  TextQuote,
} from "lucide-react";

import { cn } from "@/lib/utils";

const TOOL_ICONS: Record<string, LucideIcon> = {
  "competitor-research": Binoculars,
  "lander-mockups": LayoutTemplate,
  "viral-scripts": ScrollText,
  editing: Clapperboard,
  "clip-generator": GalleryVerticalEnd,
  "ads-research": Megaphone,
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
