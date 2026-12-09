import { cn } from "@/lib/utils";

export const brandLogos = [
  {
    src: "/vendor-logos/nvidia-wordmark.svg",
    alt: "Nvidia",
  },
  {
    src: "/vendor-logos/supabase-wordmark.svg",
    alt: "Supabase",
  },
  {
    src: "/vendor-logos/openai-wordmark.svg",
    alt: "OpenAI",
  },
  {
    src: "/vendor-logos/turso-wordmark.svg",
    alt: "Turso",
  },
  {
    src: "/vendor-logos/vercel-wordmark.svg",
    alt: "Vercel",
  },
  {
    src: "/vendor-logos/github-wordmark.svg",
    alt: "GitHub",
  },
  {
    src: "/vendor-logos/claude-wordmark.svg",
    alt: "Claude",
  },
  {
    src: "/vendor-logos/clerk-wordmark.svg",
    alt: "Clerk",
  },
] as const;

/** Continuous grid lines (crosshair cells), matching editorial layout dividers. */
export function LogoCloud() {
  return (
    <>
      {brandLogos.map((logo, i) => (
        <div
          key={logo.alt}
          className={cn(
            "flex items-center justify-center bg-background px-4 py-10 md:py-12",
            "border-b border-r border-border",
            (i + 1) % 2 === 0 && "border-r-0",
            (i + 1) % 4 === 0 && "md:border-r-0",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt={logo.alt}
            className="pointer-events-none h-4 max-w-[120px] select-none opacity-70 grayscale md:h-5 dark:brightness-0 dark:invert"
            height={24}
            loading="lazy"
            src={logo.src}
            width={120}
          />
        </div>
      ))}
    </>
  );
}
