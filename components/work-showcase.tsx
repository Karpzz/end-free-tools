import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

const pieces = [
  {
    title: "Competitor Research",
    tag: "Free tool · Live",
    description:
      "Map rivals, content angles, and gaps - then export a printable strategy PDF.",
    href: "/tools/competitor-research",
    image: "/work/competitor-research.jpg",
  },
  {
    title: "Viral Script & Ideation",
    tag: "Free tool · Live",
    description:
      "Hooks, format menu, filmable scripts, and a weekly plan from the operator playbook.",
    href: "/tools/viral-scripts",
    image: "/work/viral-scripts.jpg",
  },
  {
    title: "Editing Workflow",
    tag: "Free tool · Live",
    description:
      "Upload a take, auto-add motion visuals, then trim captions, inserts, and cuts live.",
    href: "/tools/editing",
    image: "/work/editing-workflow.jpg",
  },
] as const;

export function WorkShowcase() {
  return (
    <section className="px-4 py-14 md:px-8 md:py-20">
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="flex flex-col gap-2 text-center md:text-left">
          <p className="font-light text-xs tracking-[0.2em] text-muted-foreground uppercase">
            Product launches
          </p>
          <h2 className="font-light text-3xl tracking-tight md:text-4xl">
            Recent launches
          </h2>
          <p className="max-w-xl font-light text-sm text-muted-foreground md:text-base">
            Fresh END Free Tools shipping now - research, scripts, and editing in
            one free stack.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {pieces.map((p) => (
            <Link
              key={p.title}
              href={p.href}
              className={cn(
                "group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/20",
              )}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                <Image
                  src={p.image}
                  alt={`${p.title} preview`}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-col p-5">
                <span className="font-light text-[11px] tracking-wider text-muted-foreground uppercase">
                  {p.tag}
                </span>
                <span className="mt-2 font-light text-lg tracking-tight">
                  {p.title}
                </span>
                <p className="mt-2 font-light text-sm text-muted-foreground">
                  {p.description}
                </p>
                <span className="mt-4 font-light text-xs text-foreground/70 group-hover:text-foreground">
                  Open tool →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
