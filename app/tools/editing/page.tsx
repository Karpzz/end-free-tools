import { Suspense } from "react";

import { EditingTool } from "@/components/editing-tool";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Editing Workflow",
  description:
    "Simplified or advanced: upload short-form footage, pick a caption style, render 9:16, then fine-tune live.",
};

export default function EditingPage() {
  return (
    <PageShell className="min-h-0">
      <div className="mx-auto flex h-[calc(100dvh-4.5rem)] w-full max-w-[1280px] min-h-0 flex-1 flex-col px-4 py-4 md:px-6 md:py-5">
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-4 w-24 animate-pulse rounded bg-muted" />
              <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
            </div>
          }
        >
          <EditingTool />
        </Suspense>
      </div>
    </PageShell>
  );
}
