import { AdsResearchTool } from "@/components/ads-research-tool";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Ads Research",
  description:
    "Free Meta Ad Library research from END Software. Find competitor ads, rank likely winners, and extract hooks.",
};

export default function AdsResearchPage() {
  return (
    <PageShell>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 md:px-6">
        <AdsResearchTool />
      </div>
    </PageShell>
  );
}
