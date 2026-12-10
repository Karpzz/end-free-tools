import { PageShell } from "@/components/page-shell";
import { WorkShowcase } from "@/components/work-showcase";

export const metadata = {
  title: "Work",
  description:
    "Recent END Free Tools launches - competitor research, viral scripts, editing, and more.",
};

export default function WorkPage() {
  return (
    <PageShell>
      <WorkShowcase />
    </PageShell>
  );
}
