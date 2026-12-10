import { CompetitorResearchResultsView } from "@/components/competitor-research-results-view";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Research Report",
  description: "Competitor research report from END Free Tools.",
};

export default function CompetitorResearchResultsPage() {
  return (
    <PageShell className="print:bg-transparent" innerClassName="print:block">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 pb-24 md:px-6 md:py-14 print:max-w-none print:px-0 print:py-0 print:pb-0">
        <CompetitorResearchResultsView />
      </div>
    </PageShell>
  );
}
