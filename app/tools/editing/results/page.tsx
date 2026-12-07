import { Suspense } from "react";

import { EditingEditor } from "@/components/editing-editor";

export const metadata = {
  title: "Editor - END Free Tools",
  description:
    "Edit captions, highlights, zooms, callouts, and cuts on your take with a live preview, then export the MP4.",
};

export default function EditingResultsPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-background">
      <div className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 pb-20 md:px-6 md:py-10 lg:px-8">
        <Suspense
          fallback={
            <div className="py-20 text-center text-sm text-muted-foreground">
              Loading editor…
            </div>
          }
        >
          <EditingEditor />
        </Suspense>
      </div>
    </div>
  );
}
