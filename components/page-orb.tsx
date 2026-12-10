import { cn } from "@/lib/utils";

/** Soft top-of-page wash used across marketing and tool surfaces. */
export function PageOrb({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 z-0 h-[420px] opacity-50 print:hidden dark:opacity-70",
        className,
      )}
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,oklch(0.72_0.08_200)_16%,transparent),transparent_58%),radial-gradient(ellipse_at_80%_0%,color-mix(in_oklab,var(--primary)_8%,transparent),transparent_55%)]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background" />
    </div>
  );
}
