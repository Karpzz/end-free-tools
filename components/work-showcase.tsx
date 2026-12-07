import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

const pieces = [
  {
    title: "Atlas Finance",
    tag: "Product site",
    description: "Brand system, marketing pages, and component library.",
    href: "#",
    image: "/login-hero.jpg",
  },
  {
    title: "Northwind Labs",
    tag: "Web app",
    description: "Dashboard UI, onboarding flows, and light animation.",
    href: "#",
    image: "/login-hero.jpg",
  },
  {
    title: "Maison Daily",
    tag: "E‑commerce",
    description: "Editorial layouts, checkout refinement, performance pass.",
    href: "#",
    image: "/login-hero.jpg",
  },
] as const;

export function WorkShowcase() {
  return (
    <section
      id="work"
      className="scroll-mt-24 border-t border-border/80 bg-background px-4 py-16 md:px-8"
    >
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="flex flex-col gap-2 text-center md:text-left">
          <p className="font-light text-xs tracking-[0.2em] text-muted-foreground uppercase">
            Selected work
          </p>
          <h2 className="font-light text-3xl tracking-tight md:text-4xl">
            Recent launches
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {pieces.map((p) => (
            <Link
              key={p.title}
              href={p.href}
              className={cn(
                "group flex flex-col overflow-hidden rounded-[2px] border border-border bg-card transition-colors hover:border-foreground/20",
              )}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                <Image
                  src={p.image}
                  alt={`${p.title} project preview`}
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
                  View case →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
