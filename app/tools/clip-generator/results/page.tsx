import { Suspense } from "react";

import { ClipGenResults } from "@/components/clip-gen-results";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Clip Results",
  description: "Preview and download generated clip-form videos.",
};

export default function ClipGeneratorResultsPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-5xl flex-1 px-3 py-6 sm:px-4 sm:py-8 md:px-6">
        <Suspense
          fallback={
            <div className="py-20 text-center text-sm text-muted-foreground">
              Loading results…
            </div>
          }
        >
          <ClipGenResults />
        </Suspense>
      </div>
    </PageShell>
  );
}
