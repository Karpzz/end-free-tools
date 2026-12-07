import { ClarifyingBriefWizard } from "@/components/clarifying-brief-wizard";

export default function BriefPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-background">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 pb-20 md:px-6 md:py-14">
        <ClarifyingBriefWizard />
      </div>
    </div>
  );
}
