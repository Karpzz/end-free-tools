import { BriefMockupsView } from "@/components/brief-mockups-view";
import { PageShell } from "@/components/page-shell";

export default function BriefMockupsPage() {
  return (
    <PageShell className="min-h-[calc(100dvh-3.5rem)]">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-6 md:py-12">
        <BriefMockupsView />
      </div>
    </PageShell>
  );
}
