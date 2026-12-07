import { cn } from "@/lib/utils";

/** Entrance when navigating from the homepage into onboarding (`/brief`). */
export default function BriefTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        "animate-in fade-in slide-in-from-bottom-8 fill-mode-both duration-500 ease-out",
        "motion-reduce:animate-none motion-reduce:opacity-100 motion-reduce:[transform:none]",
      )}
    >
      {children}
    </div>
  );
}
