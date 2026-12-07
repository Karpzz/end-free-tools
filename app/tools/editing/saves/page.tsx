import { Suspense } from "react";

import { EditingSaves } from "@/components/editing-saves";

export const metadata = {
  title: "My Saves - Editing - END Free Tools",
  description: "Open any saved editing project on this machine.",
};

export default function EditingSavesPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-background">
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
    </div>
  );
}
