"use client";

import { Download, FileText, Printer, Wand2 } from "lucide-react";
import Link from "next/link";

import { useTheme } from "@/components/theme-provider";
import { buttonVariants } from "@/components/ui/button";
import {
  COMPETITOR_RESEARCH_RESULT_KEY,
  type CompetitorResearchPayload,
} from "@/lib/competitor-research";
import { downloadCompetitorResearchJson } from "@/lib/research-brief-import";
import { cn } from "@/lib/utils";

export function CompetitorResearchReportActions({
  businessName,
}: {
  businessName: string;
}) {
  const { theme } = useTheme();

  const downloadJson = () => {
    try {
      const raw = sessionStorage.getItem(COMPETITOR_RESEARCH_RESULT_KEY);
      if (!raw) return;
      const payload = JSON.parse(raw) as CompetitorResearchPayload;
      if (!payload?.result || !payload?.form) return;
      downloadCompetitorResearchJson(payload, businessName);
    } catch {
      /* ignore */
    }
  };

  const openPdf = () => {
    const root = document.documentElement;
    const prevTitle = document.title;
    const prevPrintTheme = root.getAttribute("data-print-theme");

    root.classList.add("is-printing");
    root.setAttribute("data-print-theme", theme);
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");

    document.title = `${businessName} - Content strategy - END`;

    const cleanup = () => {
      document.title = prevTitle;
      root.classList.remove("is-printing");
      if (prevPrintTheme == null) root.removeAttribute("data-print-theme");
      else root.setAttribute("data-print-theme", prevPrintTheme);
      window.removeEventListener("afterprint", cleanup);
    };

    window.addEventListener("afterprint", cleanup);
    // Let layout drop chrome before the print snapshot
    window.requestAnimationFrame(() => {
      window.print();
      window.setTimeout(cleanup, 1500);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/tools/viral-scripts?importResearch=1"
        className={cn(
          buttonVariants({ size: "sm" }),
          "rounded-full font-normal no-underline",
        )}
      >
        <Wand2 className="size-3.5" aria-hidden />
        Use in Viral Scripts
      </Link>
      <button
        type="button"
        onClick={downloadJson}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "rounded-full font-normal",
        )}
      >
        <Download className="size-3.5" aria-hidden />
        Download JSON
      </button>
      <button
        type="button"
        onClick={openPdf}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "rounded-full font-normal",
        )}
      >
        <FileText className="size-3.5" aria-hidden />
        Open as PDF
      </button>
      <button
        type="button"
        onClick={openPdf}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "rounded-full font-normal",
        )}
      >
        <Printer className="size-3.5" aria-hidden />
        Print
      </button>
    </div>
  );
}
