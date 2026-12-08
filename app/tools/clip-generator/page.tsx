import { Suspense } from "react";

import { ClipGenTool } from "@/components/clip-gen-tool";

export const metadata = {
  title: "Clip Content Machine",
  description:
    "Goal-driven clip machine: import Viral Scripts, let Claude build a visual queue with per-clip length, then batch-render sticky mid-text 9:16 clips.",
};

export default function ClipGeneratorPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-background">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 65% 55% at 8% 0%, rgba(255,255,255,0.4), transparent 70%), radial-gradient(ellipse 50% 45% at 92% 8%, rgba(255,255,255,0.22), transparent 65%)",
        }}
      />
      <div className="relative mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-4 sm:py-8 md:px-6">
        <Suspense
          fallback={
            <div className="overflow-hidden rounded-2xl border border-border">
              <div className="h-24 animate-pulse border-b border-border bg-muted/40" />
              <div className="h-80 animate-pulse bg-muted/20" />
            </div>
          }
        >
          <ClipGenTool />
        </Suspense>
      </div>
    </div>
  );
}
