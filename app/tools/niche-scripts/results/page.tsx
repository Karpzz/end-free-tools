import { NicheScriptsResults } from "@/components/niche-scripts-results";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Niche Scripts",
  description: "Generated niche hooks, scripts, CTAs, and filming notes.",
};

export default function NicheScriptsResultsPage() {
  return (
    <PageShell className="bg-muted/40 dark:bg-background">
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:px-6 md:py-10">
        <NicheScriptsResults />
      </div>
    </PageShell>
  );
}
