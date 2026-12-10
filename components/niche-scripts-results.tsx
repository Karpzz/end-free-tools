"use client";

import {
  ArrowLeft,
  Clapperboard,
  Copy,
  Download,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  downloadNicheScriptsPack,
  NICHE_SCRIPTS_RESULT_KEY,
  type NicheScriptItem,
  type NicheScriptsResult,
} from "@/lib/niche-scripts";
import { cn } from "@/lib/utils";

function surfaceLabel(s: NicheScriptItem["surface"]) {
  if (s === "tiktok") return "TikTok";
  if (s === "short") return "YT Short";
  return "Reel";
}

function ScriptCard({ script }: { script: NicheScriptItem }) {
  const [copied, setCopied] = useState(false);

  async function copyScript() {
    const text = [
      script.title,
      "",
      `Hook: ${script.hook}`,
      "",
      script.body,
      "",
      `CTA: ${script.cta}`,
      `Cover: ${script.coverText}`,
      `Film: ${script.filmingNotes}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  }

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-medium tracking-tight">
              {script.title}
            </h3>
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              {script.job}
            </span>
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              {surfaceLabel(script.surface)}
            </span>
          </div>
          <p className="mt-2 text-sm font-medium text-foreground">
            {script.hook}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copyScript()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
        >
          <Copy className="size-3" aria-hidden />
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
        {script.body}
      </p>
      <div className="mt-4 grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-3">
        <div>
          <p className="tracking-[0.14em] text-muted-foreground uppercase">
            CTA
          </p>
          <p className="mt-1 text-foreground">{script.cta}</p>
        </div>
        <div>
          <p className="tracking-[0.14em] text-muted-foreground uppercase">
            Cover
          </p>
          <p className="mt-1 text-foreground">{script.coverText}</p>
        </div>
        <div>
          <p className="tracking-[0.14em] text-muted-foreground uppercase">
            Film
          </p>
          <p className="mt-1 text-foreground">{script.filmingNotes}</p>
        </div>
      </div>
    </article>
  );
}

export function NicheScriptsResults() {
  const [result, setResult] = useState<NicheScriptsResult | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(NICHE_SCRIPTS_RESULT_KEY);
      if (!raw) {
        setMissing(true);
        return;
      }
      setResult(JSON.parse(raw) as NicheScriptsResult);
    } catch {
      setMissing(true);
    }
  }, []);

  if (missing) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-20 text-center">
        <p className="text-sm text-muted-foreground">
          No niche scripts in this session yet.
        </p>
        <Link
          href="/tools/niche-scripts"
          className={cn(buttonVariants({ className: "rounded-full" }))}
        >
          Generate scripts
        </Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="py-20 text-center text-sm text-muted-foreground">
        Loading pack…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools/niche-scripts"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          New pack
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="font-normal"
            onClick={() => downloadNicheScriptsPack(result)}
          >
            <Download className="size-3.5" aria-hidden />
            Download
          </Button>
          <Link
            href="/tools/editing"
            className={cn(
              buttonVariants({
                variant: "outline",
                size: "sm",
                className: "font-normal",
              }),
            )}
          >
            <Clapperboard className="size-3.5" aria-hidden />
            Open Editing
          </Link>
          <Link
            href="/tools/niche-scripts"
            className={cn(
              buttonVariants({
                variant: "outline",
                size: "sm",
                className: "font-normal",
              }),
            )}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Run again
          </Link>
        </div>
      </div>

      <header className="space-y-3">
        <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          {result.nicheLabel}
          <span className="mx-2 text-muted-foreground/40">·</span>
          <span className="font-mono normal-case tracking-normal">
            {result.nicheSlug}
          </span>
        </p>
        <h1 className="text-3xl font-light tracking-tight md:text-4xl">
          Niche Scripts
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
          {result.positioning}
        </p>
      </header>

      {result.hooks.length ? (
        <section className="space-y-3">
          <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
            Hook bank
          </h2>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="w-14 px-3 py-2.5 text-[10px] font-medium tracking-[0.12em] uppercase">
                    #
                  </th>
                  <th className="px-3 py-2.5 text-[10px] font-medium tracking-[0.12em] uppercase">
                    Hook
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.hooks.map((hook, i) => (
                  <tr
                    key={`${i}-${hook.slice(0, 24)}`}
                    className="border-t border-border align-top"
                  >
                    <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">
                      {String(i + 1).padStart(2, "0")}
                    </td>
                    <td className="px-3 py-3 text-[13px] leading-relaxed">
                      {hook}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
          Scripts · {result.scripts.length}
        </h2>
        <div className="space-y-3">
          {result.scripts.map((script) => (
            <ScriptCard key={script.id} script={script} />
          ))}
        </div>
      </section>

      {result.nextActions.length ? (
        <section className="space-y-3 border-t border-border pt-8">
          <h2 className="text-sm tracking-[0.18em] text-muted-foreground uppercase">
            This week
          </h2>
          <ul className="space-y-2">
            {result.nextActions.map((action, i) => (
              <li
                key={`${i}-${action.slice(0, 24)}`}
                className="flex gap-3 text-sm leading-relaxed"
              >
                <span className="font-mono text-[11px] text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
