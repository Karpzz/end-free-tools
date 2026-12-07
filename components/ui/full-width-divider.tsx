import { cn } from "@/lib/utils";

export function FullWidthDivider({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-1/2 z-[1] h-px w-screen max-w-none -translate-x-1/2 bg-border",
        className,
      )}
    />
  );
}
