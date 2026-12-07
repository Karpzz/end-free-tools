"use client";

import { useMemo, useState } from "react";

import { competitorAvatarCandidates } from "@/lib/avatar-urls";
import { cn } from "@/lib/utils";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function CompetitorMark({
  name,
  website,
  imageUrl,
  instagramHandle,
  className,
}: {
  name: string;
  website?: string | null;
  imageUrl?: string | null;
  instagramHandle?: string | null;
  className?: string;
}) {
  const candidates = useMemo(
    () =>
      competitorAvatarCandidates({
        name,
        imageUrl,
        instagramHandle,
        website,
      }),
    [name, imageUrl, instagramHandle, website],
  );

  const [idx, setIdx] = useState(0);
  const src = candidates[idx] ?? null;

  return (
    <span
      className={cn(
        "relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted/40 text-[12px] font-medium tracking-wide text-muted-foreground",
        className,
      )}
      aria-hidden
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={48}
          height={48}
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setIdx((i) => i + 1)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
