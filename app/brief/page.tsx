import { ClarifyingBriefWizard } from "@/components/clarifying-brief-wizard";
import { PageShell } from "@/components/page-shell";

export default function BriefPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 pb-20 md:px-6 md:py-14">
        <ClarifyingBriefWizard />
      </div>
    </PageShell>
  );
}
