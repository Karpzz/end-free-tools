"use client";

import type { IconType } from "react-icons";
import { FaLinkedin } from "react-icons/fa6";
import { HiOutlineGlobeAlt } from "react-icons/hi2";
import {
  SiFacebook,
  SiInstagram,
  SiTelegram,
  SiThreads,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";

import { cn } from "@/lib/utils";

type PlatformMatch = {
  test: RegExp;
  label: string;
  Icon: IconType;
};

const PLATFORMS: PlatformMatch[] = [
  { test: /instagram|ig\b|reels?/i, label: "Instagram", Icon: SiInstagram },
  { test: /you\s?tube|yt\b/i, label: "YouTube", Icon: SiYoutube },
  { test: /tik\s?tok/i, label: "TikTok", Icon: SiTiktok },
  { test: /\bx\b|twitter/i, label: "X", Icon: SiX },
  { test: /linked\s?in/i, label: "LinkedIn", Icon: FaLinkedin },
  { test: /telegram|t\.me/i, label: "Telegram", Icon: SiTelegram },
  { test: /threads/i, label: "Threads", Icon: SiThreads },
  { test: /facebook|fb\b/i, label: "Facebook", Icon: SiFacebook },
];

function resolvePlatform(raw: string): {
  label: string;
  Icon: IconType;
} {
  const trimmed = raw.trim();
  for (const p of PLATFORMS) {
    if (p.test.test(trimmed)) return { label: p.label, Icon: p.Icon };
  }
  return { label: trimmed || "Web", Icon: HiOutlineGlobeAlt };
}

export function PlatformChip({
  platform,
  className,
}: {
  platform: string;
  className?: string;
}) {
  const { label, Icon } = resolvePlatform(platform);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span>{label}</span>
    </span>
  );
}

export function PlatformChipRow({
  platforms,
  className,
}: {
  platforms: string[];
  className?: string;
}) {
  if (!platforms.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {platforms.map((p) => (
        <PlatformChip key={p} platform={p} />
      ))}
    </div>
  );
}
