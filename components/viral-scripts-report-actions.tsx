"use client";

import { FileText, Printer } from "lucide-react";

import { useTheme } from "@/components/theme-provider";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ViralScriptsReportActions({
  businessName,
}: {
  businessName: string;
}) {
  const { theme } = useTheme();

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
    window.requestAnimationFrame(() => {
      window.print();
    });
    window.setTimeout(cleanup, 1500);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={openPdf}
        className={cn(
          buttonVariants({ size: "sm" }),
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
