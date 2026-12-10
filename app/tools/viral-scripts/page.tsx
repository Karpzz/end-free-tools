import { PageShell } from "@/components/page-shell";
import { ViralScriptsTool } from "@/components/viral-scripts-tool";

export const metadata = {
  title: "Viral Script & Ideation",
  description:
    "Free viral script and ideation tool from END Software. Hooks, formats, scripts, and weekly content plans.",
};

export default function ViralScriptsPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 pb-20 md:px-6 md:py-14">
        <ViralScriptsTool />
      </div>
    </PageShell>
  );
}
