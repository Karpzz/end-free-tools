import { CompetitorResearchResultsView } from "@/components/competitor-research-results-view";

export const metadata = {
  title: "Research report — END Free Tools",
  description: "Competitor research report from END Free Tools.",
};

export default function CompetitorResearchResultsPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-background print:bg-transparent">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 pb-24 md:px-6 md:py-14 print:max-w-none print:px-0 print:py-0 print:pb-0">
        <CompetitorResearchResultsView />
      </div>
    </div>
  );
}
