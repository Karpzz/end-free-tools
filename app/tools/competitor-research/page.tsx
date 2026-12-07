import { CompetitorResearchTool } from "@/components/competitor-research-tool";

export const metadata = {
  title: "Competitor research — END Free Tools",
  description:
    "Free competitor research tool from END Software — map rivals, content angles, and gaps in your niche.",
};

export default function CompetitorResearchPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-background">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 pb-20 md:px-6 md:py-14">
        <CompetitorResearchTool />
      </div>
    </div>
  );
}
