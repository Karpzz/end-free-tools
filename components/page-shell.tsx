import { PageOrb } from "@/components/page-orb";
import { cn } from "@/lib/utils";

/** Page frame with the shared top orb behind content. */
export function PageShell({
  children,
  className,
  innerClassName,
}: {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
}) {
  return (
    <div
      className={cn(
        // No overflow-hidden here - it breaks position:sticky (e.g. Ads Research Patterns).
        "relative flex flex-1 flex-col bg-background",
        className,
      )}
    >
      <PageOrb />
      <div
        className={cn("relative z-10 flex min-h-0 flex-1 flex-col", innerClassName)}
      >
        {children}
      </div>
    </div>
  );
}
