import { AdsResearchResults } from "@/components/ads-research-results";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Ads Research Results",
  description: "Ranked Meta Ad Library creatives and pattern teardown.",
};

export default function AdsResearchResultsPage() {
  return (
    <PageShell className="bg-muted/40 dark:bg-background">
      <div className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 md:px-6 md:py-10">
        <AdsResearchResults />
      </div>
    </PageShell>
  );
}
