import { Suspense } from "react";

import { ClipGenTool } from "@/components/clip-gen-tool";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Clip Generator",
  description:
    "Goal-driven clip machine: import Viral Scripts, let Claude build a visual queue with per-clip length, then batch-render sticky mid-text 9:16 clips.",
};

export default function ClipGeneratorPage() {
  return (
    <PageShell className="clip-gen-workspace min-h-0">
      <div className="relative flex min-h-0 w-full flex-1 flex-col px-0 py-0 md:px-4 md:py-2">
        <Suspense
          fallback={
            <div className="h-[calc(100dvh-3.5rem)] overflow-hidden border-border md:h-[calc(100dvh-3.5rem-1rem)] md:rounded-xl md:border">
              <div className="h-14 animate-pulse border-b border-border bg-muted/40" />
              <div className="h-full animate-pulse bg-muted/20" />
            </div>
          }
        >
          <ClipGenTool />
        </Suspense>
      </div>
    </PageShell>
  );
}
