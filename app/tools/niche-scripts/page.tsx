import { NicheScriptsTool } from "@/components/niche-scripts-tool";
import { PageShell } from "@/components/page-shell";

export const metadata = {
  title: "Niche Scripts",
  description:
    "Pick an END niche pack, curate the business brief, then generate industry-specific hooks, scripts, CTAs, and filming notes.",
};

export default function NicheScriptsPage() {
  return (
    <PageShell>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 md:px-6">
        <NicheScriptsTool />
      </div>
    </PageShell>
  );
}
