import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  Rocket01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import Link from "next/link";

import { OnboardingHeroChat } from "@/components/onboarding-hero-chat";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function HeroSection() {
  return (
    <section className="relative mx-auto w-full max-w-5xl px-4 md:px-0">
      {/* Top Shades */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 isolate hidden overflow-hidden contain-strict lg:block"
      >
        <div className="absolute inset-0 -top-14 isolate -z-10 bg-[radial-gradient(35%_80%_at_49%_0%,--theme(--color-foreground/.08),transparent)] contain-strict" />
      </div>

      {/* X Bold Faded Borders */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mx-auto hidden min-h-screen w-full max-w-5xl lg:block"
      >
        <div className="mask-y-from-80% mask-y-to-100% absolute inset-y-0 left-0 z-10 h-full w-px bg-primary/15" />
        <div className="mask-y-from-80% mask-y-to-100% absolute inset-y-0 right-0 z-10 h-full w-px bg-primary/15" />
      </div>

      {/* main content */}
      <div className="relative flex flex-col items-center justify-center gap-5 pt-32 pb-30">
        {/* X Content Faded Borders */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-[1] size-full overflow-hidden"
        >
          <div className="absolute inset-y-0 left-4 w-px bg-linear-to-b from-transparent via-border to-border md:left-8" />
          <div className="absolute inset-y-0 right-4 w-px bg-linear-to-b from-transparent via-border to-border md:right-8" />
          <div className="absolute inset-y-0 left-8 w-px bg-linear-to-b from-transparent via-border/50 to-border/50 md:left-12" />
          <div className="absolute inset-y-0 right-8 w-px bg-linear-to-b from-transparent via-border/50 to-border/50 md:right-12" />
        </div>

        <Link
          className={cn(
            "group mx-auto flex w-fit items-center gap-3 rounded-full border bg-card px-3 py-1 shadow",
            "fade-in slide-in-from-bottom-10 animate-in fill-mode-backwards transition-all delay-500 duration-500 ease-out",
          )}
          href="/work"
        >
          <HugeiconsIcon
            icon={Rocket01Icon}
            strokeWidth={2.5}
            className="size-3 text-muted-foreground"
          />
          <span className="text-xs">ship your idea!</span>
          <span className="block h-5 border-l" />

          <HugeiconsIcon
            icon={ArrowRight02Icon}
            strokeWidth={2.5}
            className="size-3 duration-150 ease-out group-hover:translate-x-1"
          />
        </Link>

        <h1
          className={cn(
            "fade-in slide-in-from-bottom-10 animate-in text-balance fill-mode-backwards text-center text-4xl tracking-tight delay-100 duration-500 ease-out md:text-5xl lg:text-6xl",
            "text-shadow-[0_0px_50px_theme(--color-foreground/.2)]",
          )}
        >
          Building Teams Help <br /> You Scale and Lead
        </h1>

        <p className="fade-in slide-in-from-bottom-10 mx-auto max-w-md animate-in fill-mode-backwards text-center text-base text-foreground/80 tracking-wider delay-200 duration-500 ease-out sm:text-lg md:text-xl">
          Conecting you with world-class talent <br /> to scale, innovate and
          lead
        </p>

        <div id="brief" className="scroll-mt-24 w-full max-w-2xl">
          <OnboardingHeroChat />
        </div>

        <div className="fade-in slide-in-from-bottom-10 flex animate-in flex-row flex-wrap items-center justify-center gap-3 fill-mode-backwards pt-2 delay-300 duration-500 ease-out">
          <Link
            href="/tools"
            className={cn(
              buttonVariants({ size: "lg", variant: "secondary" }),
              "rounded-full",
            )}
          >
            <HugeiconsIcon
              icon={SparklesIcon}
              strokeWidth={2.5}
              data-icon="inline-start"
            />{" "}
            Check our tools
          </Link>
          <Button className="rounded-full" size="lg">
            Get started{" "}
            <HugeiconsIcon
              icon={ArrowRight02Icon}
              strokeWidth={2.5}
              data-icon="inline-end"
            />
          </Button>
        </div>
      </div>
    </section>
  );
}
