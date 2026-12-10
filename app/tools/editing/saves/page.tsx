import { Suspense } from "react";

import { EditingSaves } from "@/components/editing-saves";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "My Saves",
  description: "Open any saved editing project on this machine.",
};

export default function EditingSavesPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 pb-20 md:px-6 md:py-10">
        <Suspense
          fallback={
            <div className="py-16 text-center text-sm text-muted-foreground">
              Loading saves…
            </div>
          }
        >
          <EditingSaves />
        </Suspense>
      </div>
    </PageShell>
  );
}
