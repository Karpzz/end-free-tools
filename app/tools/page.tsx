import Image from "next/image";
import Link from "next/link";

import { ToolIcon } from "@/components/tool-icon";
import { buttonVariants } from "@/components/ui/button";
import { getLiveTools, getSoonTools, getVisibleTools } from "@/lib/tools";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Free tools — END",
  description:
    "END Free Tools - competitor research, viral scripts, and more free tools from END Software.",
};

export default function ToolsPage() {
  const live = getLiveTools();
  const soon = getSoonTools();
  const visible = getVisibleTools();

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-50 dark:opacity-70"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(120,120,130,0.18),transparent_58%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.08),transparent_55%)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background" />
      </div>

      <div className="relative mx-auto w-full max-w-5xl flex-1 px-4 py-14 md:px-6 md:py-20">
        <div className="flex flex-col gap-8 border-b border-border pb-12 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs tracking-[0.22em] text-muted-foreground uppercase">
              END Free Tools
            </p>
            <h1 className="text-4xl tracking-tight md:text-5xl">
              Tools that replace
              <br className="hidden sm:block" /> agency busywork
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Use them free. Stack them into a content system. Upgrade to END
              Software when you want research, scripts, landers, and publishing
              in one workspace.
            </p>
          </div>
          <div className="flex shrink-0 gap-8 text-sm">
            <div>
              <p className="text-3xl tracking-tight text-foreground">
                {live.length}
              </p>
              <p className="mt-1 text-xs tracking-[0.16em] text-muted-foreground uppercase">
                Live now
              </p>
            </div>
            <div>
              <p className="text-3xl tracking-tight text-foreground">
                {soon.length}
              </p>
              <p className="mt-1 text-xs tracking-[0.16em] text-muted-foreground uppercase">
                Coming next
              </p>
            </div>
            <div>
              <p className="text-3xl tracking-tight text-foreground">
                {visible.length}
              </p>
              <p className="mt-1 text-xs tracking-[0.16em] text-muted-foreground uppercase">
                In the hub
              </p>
            </div>
          </div>
        </div>

        <section className="mt-12 space-y-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
              Live tools
            </h2>
            <p className="text-xs text-muted-foreground">
              Ready to run · no account required
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {live.map((tool, i) => (
              <li key={tool.slug}>
                <Link
                  href={tool.href}
                  className={cn(
                    "group flex h-full flex-col gap-5 border border-border bg-card/40 px-5 py-6 transition-colors",
                    "hover:border-foreground/25 hover:bg-card",
                    "dark:bg-white/[0.02] dark:hover:bg-white/[0.04]",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background/80 transition-colors group-hover:border-foreground/20 dark:bg-background/40">
                      <ToolIcon
                        slug={tool.slug}
                        className="size-5"
                        muted={false}
                      />
                    </span>
                    <span className="rounded-full border border-emerald-500/25 px-2 py-0.5 text-[10px] tracking-[0.14em] font-medium text-emerald-600 uppercase dark:text-emerald-400">
                      Live
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <span className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                      {String(i + 1).padStart(2, "0")} · {tool.tag}
                    </span>
                    <h3 className="text-xl tracking-tight md:text-2xl">
                      {tool.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {tool.description}
                    </p>
                    {tool.highlights?.length ? (
                      <ul className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                        {tool.highlights.map((h) => (
                          <li
                            key={h}
                            className="text-[12px] text-muted-foreground before:mr-2 before:text-foreground/40 before:content-['/'] first:before:content-none"
                          >
                            {h}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      buttonVariants({ size: "default" }),
                      "mt-auto w-fit rounded-full font-normal transition-transform group-hover:translate-x-0.5",
                    )}
                  >
                    Open tool →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 space-y-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
              On the roadmap
            </h2>
            <p className="text-xs text-muted-foreground">Shipping next</p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {soon.map((tool) => (
              <li
                key={tool.slug}
                className="flex h-full flex-col gap-4 border border-dashed border-border/80 bg-transparent px-5 py-6 opacity-80"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-muted/20">
                    <ToolIcon slug={tool.slug} className="size-4" />
                  </span>
                  <span className="rounded-full border border-border px-2 py-0.5 text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    Soon
                  </span>
                </div>
                <div className="min-w-0 space-y-1.5">
                  <h3 className="text-xl tracking-tight">{tool.title}</h3>
                  <p className="text-sm text-muted-foreground">
                    {tool.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="relative mt-16 min-h-[280px] overflow-hidden border border-border">
          <Image
            src="/login-hero.jpg"
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="object-cover object-[70%_center] grayscale"
            priority={false}
          />
          <div aria-hidden className="absolute inset-0 bg-black/55" />
          <div className="relative flex flex-col gap-6 px-6 py-12 text-white md:flex-row md:items-end md:justify-between md:px-10 md:py-14">
            <div className="max-w-xl space-y-3">
              <p className="text-[11px] tracking-[0.2em] uppercase text-white/65">
                END Software
              </p>
              <h2 className="text-2xl tracking-tight md:text-3xl">
                Want the full stack in one place?
              </h2>
              <p className="text-sm leading-relaxed text-white/75 md:text-base">
                Free tools stay free. END Software connects competitor research,
                scripts, landers, editing, and publishing into one operating
                system for content.
              </p>
            </div>
            <Link
              href="/#brief"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-white px-5 text-sm text-black transition-opacity hover:opacity-90"
            >
              Join the waitlist →
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
