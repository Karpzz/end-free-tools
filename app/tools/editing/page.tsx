import { Suspense } from "react";

import { EditingTool } from "@/components/editing-tool";

export const metadata = {
  title: "Editing Workflow - END Free Tools",
  description:
    "Upload Short-Form Footage, Get A Captioned 9:16 Render, Then Edit It Live And Export The MP4.",
};

export default function EditingPage() {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-background">
      <div className="mx-auto flex h-[calc(100dvh-4.5rem)] w-full max-w-6xl min-h-0 flex-1 flex-col px-4 py-4 md:px-6 md:py-5">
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
    </div>
  );
}
