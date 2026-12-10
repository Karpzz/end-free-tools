import { PageShell } from "@/components/page-shell";
import { ViralScriptsResultsView } from "@/components/viral-scripts-results-view";

export const metadata = {
  title: "Content Strategy",
  description: "Content strategy, scripts, and weekly planner from END Free Tools.",
};

export default function ViralScriptsResultsPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 pb-20 md:px-6 md:py-10 lg:px-8">
        <ViralScriptsResultsView />
      </div>
    </PageShell>
  );
}
