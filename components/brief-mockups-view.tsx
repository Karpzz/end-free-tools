"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { MockupGenerationAgentPanel } from "@/components/mockup-generation-agent-panel";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BriefFormState } from "@/lib/brief-types";
import { BRIEF_PAYLOAD_STORAGE_KEY } from "@/lib/brief-types";
import { HERO_STYLE_VARIANTS } from "@/lib/mockup-hero-variants";
import { getSectionScenesForBrief } from "@/lib/mockup-section-scenes";

type UiPhase =
  | "hydrate"
  | "generating-heroes"
  | "pick-hero"
  | "generating-sections"
  | "done"
  | "error";

type MockupItem = { title: string; src: string };

export function BriefMockupsView() {
  const router = useRouter();
  const [brief, setBrief] = useState<BriefFormState | null>(null);
  const [uiPhase, setUiPhase] = useState<UiPhase>("hydrate");
  const [heroMockups, setHeroMockups] = useState<MockupItem[]>([]);
  const [sectionMockups, setSectionMockups] = useState<MockupItem[]>([]);
  const [selectedHeroIndex, setSelectedHeroIndex] = useState<number | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const raw = sessionStorage.getItem(BRIEF_PAYLOAD_STORAGE_KEY);
        if (!raw) {
          router.replace("/brief");
          return;
        }
        const b = JSON.parse(raw) as BriefFormState;
        if (!b?.services || typeof b.initialIdea !== "string") {
          router.replace("/brief");
          return;
        }

        if (cancelled) return;
        setBrief(b);
        setUiPhase("generating-heroes");
        setError(null);

        const res = await fetch("/api/generate-mockups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brief: b, phase: "heroes" }),
        });
        const data = (await res.json()) as {
          error?: string;
          mockups?: MockupItem[];
        };
        if (!res.ok) {
          throw new Error(data.error || "Could not generate hero mockups.");
        }
        if (cancelled) return;
        setHeroMockups(data.mockups ?? []);
        setUiPhase("pick-hero");
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Something went wrong.");
        setUiPhase("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const confirmHero = useCallback(
    async (index: number) => {
      if (!brief) return;
      setSelectedHeroIndex(index);
      setUiPhase("generating-sections");
      setError(null);
      try {
        const res = await fetch("/api/generate-mockups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            brief,
            phase: "sections",
            selectedHeroStyleIndex: index,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          mockups?: MockupItem[];
        };
        if (!res.ok) {
          throw new Error(data.error || "Could not generate sections.");
        }
        setSectionMockups(data.mockups ?? []);
        setUiPhase("done");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
        setUiPhase("pick-hero");
      }
    },
    [brief],
  );

  const sectionSteps = brief ? getSectionScenesForBrief(brief) : [];

  if (uiPhase === "hydrate") {
    return (
      <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
        Loading your brief…
      </div>
    );
  }

  if (uiPhase === "error" && !heroMockups.length) {
    return (
      <div className="mx-auto max-w-lg space-y-6 py-10">
        <div
          className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-4 text-sm text-destructive"
          role="alert"
        >
          {error}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/brief"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "font-normal no-underline",
            )}
          >
            Back to brief
          </Link>
          <Link
            href="/"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "font-normal no-underline",
            )}
          >
            Home
          </Link>
        </div>
      </div>
    );
  }

  if (uiPhase === "generating-heroes") {
    return (
      <div className="flex min-h-[min(520px,calc(100dvh-8rem))] flex-col items-center justify-center gap-6 py-8">
        <MockupGenerationAgentPanel
          mode={brief ? "generating" : "loading"}
          steps={HERO_STYLE_VARIANTS}
          jobHeadline="Ship hero directions"
          statusBusyLabel="Rendering"
        />
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Five hero-only directions (Supreme: black, white, gold). Pick one to
          lock the style before we render your chosen sections.
        </p>
      </div>
    );
  }

  if (uiPhase === "generating-sections" && brief) {
    return (
      <div className="flex min-h-[min(520px,calc(100dvh-8rem))] flex-col items-center justify-center gap-6 py-8">
        <MockupGenerationAgentPanel
          mode="generating"
          steps={sectionSteps}
          jobHeadline="Ship section mockups"
          statusBusyLabel="Rendering"
        />
        <p className="max-w-sm text-center text-xs text-muted-foreground">
          {`Applying hero style "${selectedHeroIndex != null ? HERO_STYLE_VARIANTS[selectedHeroIndex]?.title ?? "" : ""}" to ${sectionSteps.length} frame${sectionSteps.length === 1 ? "" : "s"}: your checked pages (excluding Home) plus a footer. AI previews only.`}
        </p>
      </div>
    );
  }

  if (uiPhase === "pick-hero") {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Step 1 - Hero style
            </p>
            <h1 className="mt-1 font-light text-2xl tracking-tight md:text-3xl">
              Pick a hero direction
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Same Supreme system for every tile - five different layouts. Choose
              one; we will match it when generating your sections next.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/brief"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "font-normal no-underline",
              )}
            >
              Edit brief
            </Link>
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "font-normal no-underline",
              )}
            >
              Home
            </Link>
          </div>
        </div>

        {error && (
          <div
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </div>
        )}

        <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {heroMockups.map((m, i) => (
            <li key={m.title}>
              <button
                type="button"
                onClick={() => confirmHero(i)}
                className="group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm transition-colors hover:border-[#D4AF37]/40"
              >
                <div className="relative aspect-[1536/1024] w-full bg-muted/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.src}
                    alt={m.title}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="flex flex-col gap-1 border-t border-border px-4 py-3">
                  <span className="text-sm font-medium">{m.title}</span>
                  <span className="text-xs text-[#D4AF37] group-hover:underline">
                    Use this hero →
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (uiPhase === "done") {
    const hero =
      selectedHeroIndex != null ? heroMockups[selectedHeroIndex] : null;

    return (
      <div className="space-y-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Step 2 - Full set
            </p>
            <h1 className="mt-1 font-light text-2xl tracking-tight md:text-3xl">
              Your mockups
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Chosen hero plus one mockup per page you checked (except Home), and
              a footer frame at the end.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/brief"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "font-normal no-underline",
              )}
            >
              Edit brief
            </Link>
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "font-normal no-underline",
              )}
            >
              Home
            </Link>
          </div>
        </div>

        {hero?.src && (
          <section>
            <h2 className="mb-3 text-sm font-medium text-muted-foreground">
              Selected hero
            </h2>
            <div className="relative mx-auto max-w-5xl overflow-hidden rounded-xl border border-border aspect-[1536/1024]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={hero.src}
                alt={hero.title}
                className="h-full w-full object-cover object-top"
              />
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {hero.title}
            </p>
          </section>
        )}

        <section>
          <h2 className="mb-4 text-sm font-medium text-muted-foreground">
            Sections
          </h2>
          <ul className="grid gap-8 lg:grid-cols-2">
            {sectionMockups.map((m) => (
              <li key={m.title}>
                <p className="mb-2 text-sm font-medium text-foreground">
                  {m.title}
                </p>
                <div className="relative aspect-[1536/1024] overflow-hidden rounded-xl border border-border bg-muted/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.src}
                    alt={m.title}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-center text-xs text-muted-foreground">
          Refine the brief and submit again to regenerate.
        </p>
      </div>
    );
  }

  return (
    <p className="text-center text-sm text-muted-foreground">
      Something went wrong.{" "}
      <Link href="/brief" className="underline underline-offset-4">
        Back to brief
      </Link>
    </p>
  );
}
