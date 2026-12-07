"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CompetitorResearchResults } from "@/components/competitor-research-results";
import { buttonVariants } from "@/components/ui/button";
import {
  COMPETITOR_RESEARCH_RESULT_KEY,
  normalizeCompetitorResearchEvidence,
  normalizeCompetitorResearchResult,
  type CompetitorResearchPayload,
} from "@/lib/competitor-research";
import { cn } from "@/lib/utils";

export function CompetitorResearchResultsView() {
  const router = useRouter();
  const [payload, setPayload] = useState<CompetitorResearchPayload | null>(
    null,
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(COMPETITOR_RESEARCH_RESULT_KEY);
      if (!raw) {
        router.replace("/tools/competitor-research");
        return;
      }
      const parsed = JSON.parse(raw) as CompetitorResearchPayload;
      const result = normalizeCompetitorResearchResult(parsed?.result);
      if (!result || !parsed?.form) {
        router.replace("/tools/competitor-research");
        return;
      }
      setPayload({
        form: parsed.form,
        result,
        evidence: normalizeCompetitorResearchEvidence(parsed.evidence),
      });
    } catch {
      router.replace("/tools/competitor-research");
    } finally {
      setReady(true);
    }
  }, [router]);

  if (!ready || !payload) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow">
        Loading report…
      </div>
    );
  }

  return (
    <div
      className={cn(
        "animate-in fade-in slide-in-from-bottom-8 fill-mode-both duration-500 ease-out",
        "motion-reduce:animate-none",
      )}
    >
      <CompetitorResearchResults
        form={payload.form}
        result={payload.result}
        evidence={payload.evidence}
      />

      <div className="report-chrome mx-auto mt-14 flex w-full max-w-4xl flex-col gap-4 border-t border-border pt-8 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Free report · regenerate anytime with new inputs.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/tools/competitor-research"
            className={cn(
              buttonVariants({ size: "sm" }),
              "rounded-full font-normal no-underline",
            )}
          >
            Run another →
          </Link>
          <Link
            href="/tools"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "rounded-full font-normal no-underline",
            )}
          >
            All tools
          </Link>
        </div>
      </div>
    </div>
  );
}
