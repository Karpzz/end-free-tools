"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ViralScriptsResults } from "@/components/viral-scripts-results";
import { buttonVariants } from "@/components/ui/button";
import {
  normalizeViralScriptsResult,
  VIRAL_SCRIPTS_RESULT_KEY,
  type ViralScriptsResult,
} from "@/lib/viral-scripts";
import {
  CHAPTER_WAVES,
  loadProgressivePayload,
  mergeChapterIntoResult,
  saveProgressivePayload,
  type ChapterStatus,
  type StrategyChapterId,
  type ViralScriptsProgressivePayload,
} from "@/lib/viral-scripts-progressive";
import { cn } from "@/lib/utils";

async function generateChapterData(
  payload: ViralScriptsProgressivePayload,
  chapter: StrategyChapterId,
): Promise<unknown> {
  const res = await fetch("/api/viral-scripts/chapter", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      form: payload.form,
      spine: payload.spine,
      chapter,
      evidencePrompt: payload.evidencePrompt,
      prior: payload.result,
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    error?: string;
    data?: unknown;
    result?: ViralScriptsResult;
  } | null;
  if (!res.ok) {
    throw new Error(data?.error || `Could not generate ${chapter}.`);
  }
  return data?.data ?? data?.result ?? null;
}

export function ViralScriptsResultsView() {
  const router = useRouter();
  const [payload, setPayload] = useState<ViralScriptsProgressivePayload | null>(
    null,
  );
  const [ready, setReady] = useState(false);
  const runningRef = useRef(false);

  useEffect(() => {
    try {
      const progressive = loadProgressivePayload();
      if (progressive) {
        setPayload(progressive);
        setReady(true);
        return;
      }
      const raw = sessionStorage.getItem(VIRAL_SCRIPTS_RESULT_KEY);
      if (!raw) {
        router.replace("/tools/viral-scripts");
        return;
      }
      const parsed = JSON.parse(raw) as {
        form?: ViralScriptsProgressivePayload["form"];
        result?: unknown;
      };
      const result = normalizeViralScriptsResult(parsed?.result);
      if (!result || !parsed?.form) {
        router.replace("/tools/viral-scripts");
        return;
      }
      // Legacy full result - mark all chapters ready.
      const legacy: ViralScriptsProgressivePayload = {
        form: parsed.form,
        spine: {
          summary: result.summary,
          positioning: result.positioning,
          voice: result.startingPoint.voice,
          audienceSummary: result.audience.intro,
          offerCta: "",
          contentPillars: result.contentPillars || [],
          platformRules: "Mix Instagram, TikTok, and YouTube.",
          styleRules: result.stylePlaybook.synthesized || [],
          mustNotDo: result.production.guardrails || [],
          evidenceDigest: "",
          seedDigest: "",
        },
        result,
        chapters: {
          start: "ready",
          audience: "ready",
          style: "ready",
          menu: "ready",
          hooks: "ready",
          scripts: "ready",
          planner: "ready",
          funnel: "ready",
          production: "ready",
          "30day": "ready",
        },
        evidencePrompt: "",
        createdAt: Date.now(),
      };
      setPayload(legacy);
    } catch {
      router.replace("/tools/viral-scripts");
    } finally {
      setReady(true);
    }
  }, [router]);

  useEffect(() => {
    if (!payload || runningRef.current) return;
    const needsWork = CHAPTER_WAVES.flat().some(
      (id) =>
        payload.chapters[id] === "pending" ||
        payload.chapters[id] === "error",
    );
    if (!needsWork) return;

    runningRef.current = true;
    let cancelled = false;

    const run = async () => {
      let current = payload;

      const setChapter = (
        id: StrategyChapterId,
        status: ChapterStatus,
        result?: ViralScriptsResult,
        errorMsg?: string,
      ) => {
        if (cancelled) return;
        current = {
          ...current,
          result: result || current.result,
          chapters: { ...current.chapters, [id]: status },
          errors: {
            ...(current.errors || {}),
            ...(errorMsg ? { [id]: errorMsg } : {}),
          },
        };
        if (status === "ready" && current.errors?.[id]) {
          const nextErrors = { ...current.errors };
          delete nextErrors[id];
          current = { ...current, errors: nextErrors };
        }
        setPayload(current);
        saveProgressivePayload(current);
      };

      for (const wave of CHAPTER_WAVES) {
        const todo = wave.filter(
          (id) =>
            current.chapters[id] === "pending" ||
            current.chapters[id] === "error",
        );
        if (!todo.length) continue;

        for (const id of todo) setChapter(id, "generating");

        const settled = await Promise.all(
          todo.map(async (id) => {
            try {
              // Snapshot prior at wave start so parallel chapters share the spine
              // + completed earlier waves without clobbering each other.
              const data = await generateChapterData(current, id);
              return { id, ok: true as const, data };
            } catch (e) {
              return {
                id,
                ok: false as const,
                error: e instanceof Error ? e.message : "Failed",
              };
            }
          }),
        );

        // Merge chapter payloads into one result so parallel pages do not overwrite.
        for (const item of settled) {
          if (item.ok) {
            const merged = mergeChapterIntoResult(
              current.result,
              item.id,
              item.data,
            );
            const normalized = normalizeViralScriptsResult(merged) || merged;
            current = {
              ...current,
              result: normalized,
              chapters: { ...current.chapters, [item.id]: "ready" },
            };
            setPayload(current);
            saveProgressivePayload(current);
          } else {
            setChapter(item.id, "error", undefined, item.error);
          }
        }
      }

      runningRef.current = false;
    };

    void run();
    return () => {
      cancelled = true;
    };
    // Only kick off once when payload first has pending chapters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!ready || !payload) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow">
        Loading strategy...
      </div>
    );
  }

  const pendingCount = Object.values(payload.chapters).filter(
    (s) => s === "pending" || s === "generating",
  ).length;

  return (
    <div className="animate-in fade-in slide-in-from-bottom-8 duration-500">
      <ViralScriptsResults
        form={payload.form}
        result={payload.result}
        chapters={payload.chapters}
        chapterErrors={payload.errors}
      />
      <div className="report-chrome mx-auto mt-14 flex w-full max-w-[1400px] flex-col gap-4 border-t border-border pt-8 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {pendingCount > 0
            ? `${pendingCount} section${pendingCount === 1 ? "" : "s"} still generating from the locked spine.`
            : "Free strategy · regenerate anytime."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/tools/viral-scripts"
            className={cn(
              buttonVariants({ size: "sm" }),
              "rounded-full font-normal no-underline",
            )}
          >
            Run another →
          </Link>
          <Link
            href="/tools/competitor-research"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "rounded-full font-normal no-underline",
            )}
          >
            Competitor research
          </Link>
        </div>
      </div>
    </div>
  );
}
