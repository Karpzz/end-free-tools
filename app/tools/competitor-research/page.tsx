import { CompetitorResearchTool } from "@/components/competitor-research-tool";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Competitor Research",
  description:
    "Free competitor research tool from END Software. Map rivals, content angles, and gaps in your niche.",
};

export default function CompetitorResearchPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 pb-20 md:px-6 md:py-14">
        <CompetitorResearchTool />
      </div>
    </PageShell>
  );
}
