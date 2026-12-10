import Image from "next/image";
import Link from "next/link";

import { PageShell } from "@/components/page-shell";

const CONCEPTS = [
  { file: "01-home.jpg", title: "Home", route: "/" },
  { file: "02-tools-hub.jpg", title: "Tools hub", route: "/tools" },
  { file: "03-competitor-research.jpg", title: "Competitor research", route: "/tools/competitor-research" },
  { file: "04-competitor-results.jpg", title: "Competitor results", route: "/tools/competitor-research/results" },
  { file: "05-viral-scripts.jpg", title: "Viral scripts", route: "/tools/viral-scripts" },
  { file: "06-viral-scripts-results.jpg", title: "Viral scripts results", route: "/tools/viral-scripts/results" },
  { file: "07-editing.jpg", title: "Editing workflow", route: "/tools/editing" },
  { file: "08-editing-results.jpg", title: "Editing results", route: "/tools/editing/results" },
  { file: "09-editing-saves.jpg", title: "Editing saves", route: "/tools/editing/saves" },
  { file: "10-clip-generator.jpg", title: "Clip generator", route: "/tools/clip-generator" },
  { file: "11-clip-results.jpg", title: "Clip results", route: "/tools/clip-generator/results" },
  { file: "12-brief.jpg", title: "Lander brief", route: "/brief" },
  { file: "13-brief-mockups.jpg", title: "Lander mockups", route: "/brief/mockups" },
] as const;

export const metadata = {
  title: "UI concepts",
  description: "Local concept mockups for END Free Tools pages.",
};

export default function ConceptsPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-6xl px-4 py-12 md:px-6 md:py-16">
        <div className="mb-10 max-w-2xl space-y-3">
          <p className="text-xs tracking-[0.22em] text-muted-foreground uppercase">
            END Free Tools
          </p>
          <h1 className="text-3xl tracking-tight md:text-4xl">UI concepts</h1>
          <p className="text-muted-foreground">
            Hosted locally under{" "}
            <code className="text-foreground">/public/concepts</code> so every
            mockup ships with the deploy.
          </p>
        </div>
        <div className="grid gap-8 md:grid-cols-2">
          {CONCEPTS.map((item) => (
            <figure key={item.file} className="space-y-3">
              <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-muted/30">
                <Image
                  src={`/concepts/${item.file}`}
                  alt={item.title}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  unoptimized
                />
              </div>
              <figcaption className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.route}</p>
                </div>
                <Link
                  href={item.route}
                  className="text-xs text-primary underline-offset-4 hover:underline"
                >
                  Open page
                </Link>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
