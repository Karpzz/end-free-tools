import { BriefMockupsView } from "@/components/brief-mockups-view";

export default function BriefMockupsPage() {
  return (
    <div className="relative flex min-h-[calc(100dvh-3.5rem)] flex-1 flex-col bg-background">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-6 md:py-12">
        <BriefMockupsView />
      </div>
    </div>
  );
}
