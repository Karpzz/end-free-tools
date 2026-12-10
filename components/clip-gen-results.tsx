"use client";

import {
  Check,
  Clapperboard,
  Download,
  Film,
  Loader2,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type VideoRow = {
  scriptId: string;
  title: string;
  status: "pending" | "rendering" | "ready" | "error";
  url?: string | null;
  error?: string;
  durationSec?: number;
  job?: string;
};

type JobPayload = {
  jobId: string;
  status: string;
  durationSec?: number;
  style?: string;
  music?: string;
  customMusicName?: string;
  goal?: string;
  strategyNote?: string;
  videos: VideoRow[];
  error?: string;
};

export function ClipGenResults() {
  const search = useSearchParams();
  const jobId = search.get("jobId");
  const [job, setJob] = useState<JobPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const renderKickRef = useRef(false);

  const load = useCallback(async () => {
    if (!jobId) return;
    const res = await fetch(
      `/api/clip-gen/jobs?jobId=${encodeURIComponent(jobId)}`,
    );
    const json = (await res.json()) as JobPayload & { error?: string };
    if (!res.ok) {
      setError(json.error || "Job not found.");
      return;
    }
    setJob(json);
    setError(null);
  }, [jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  // If create returned before ffmpeg started, kick render once.
  useEffect(() => {
    renderKickRef.current = false;
  }, [jobId]);

  useEffect(() => {
    if (!jobId || !job || job.status !== "queued" || renderKickRef.current) {
      return;
    }
    renderKickRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        await fetch("/api/clip-gen/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId }),
        });
      } catch {
        /* poll will surface */
      }
      if (!cancelled) void load();
    })();
    return () => {
      cancelled = true;
    };
  }, [jobId, job, load]);

  useEffect(() => {
    if (!job) return;
    const pending = job.videos.some(
      (v) => v.status === "pending" || v.status === "rendering",
    );
    if (!pending && job.status !== "queued" && job.status !== "rendering") {
      return;
    }
    const id = window.setInterval(() => void load(), 2500);
    return () => window.clearInterval(id);
  }, [job, load]);

  const rerender = async () => {
    if (!jobId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clip-gen/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const json = (await res.json()) as JobPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Re-render failed.");
      setJob(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Re-render failed.");
    } finally {
      setBusy(false);
    }
  };

  if (!jobId) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        Missing job.{" "}
        <Link href="/tools/clip-generator" className="underline underline-offset-4">
          Start over
        </Link>
      </div>
    );
  }

  if (!job && !error) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading…
      </div>
    );
  }

  const videos = job?.videos ?? [];
  const current = videos[active] ?? videos[0];
  const readyCount = videos.filter((v) => v.status === "ready").length;
  const downloadAllHref =
    jobId && readyCount > 0
      ? `/api/clip-gen/download?jobId=${encodeURIComponent(jobId)}`
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10">
      {downloadAllHref ? (
        <div className="sticky top-14 z-30 -mx-1 px-1 md:top-16">
          <a
            href={downloadAllHref}
            className={cn(
              buttonVariants(),
              "flex min-h-11 w-full items-center justify-center gap-2 rounded-full shadow-sm",
            )}
          >
            <Download className="size-4" />
            Download all ({readyCount})
          </a>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4 md:px-6">
          <div className="space-y-1">
            <Link
              href="/tools/clip-generator"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              ← New batch
            </Link>
            <h1 className="flex items-center gap-2 text-xl font-light tracking-tight md:text-2xl">
              <Film className="size-5 opacity-70" aria-hidden />
              Clip results
            </h1>
            <p className="text-xs text-muted-foreground">
              {readyCount}/{videos.length} ready
              {job?.style ? ` · ${job.style}` : ""}
              {job?.music === "custom" && job.customMusicName
                ? ` · ${job.customMusicName}`
                : job?.music
                  ? ` · ${job.music}`
                  : ""}
              {job?.goal ? ` · ${job.goal}` : ""}
            </p>
            {job?.strategyNote ? (
              <p className="mt-1 max-w-xl text-[11px] text-muted-foreground">
                {job.strategyNote}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {downloadAllHref ? (
              <a
                href={downloadAllHref}
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "gap-1.5",
                )}
              >
                <Download className="size-3.5" />
                Download all ({readyCount})
              </a>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void rerender()}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5",
              )}
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Re-render
            </button>
          </div>
        </div>

        {error || job?.error ? (
          <p className="border-b border-border px-5 py-2.5 text-sm text-destructive md:px-6">
            {error || job?.error}
          </p>
        ) : null}

        <div className="grid items-start gap-6 p-5 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] md:p-6">
          <div className="sticky top-16 z-10 mx-auto w-full max-w-[280px] lg:max-w-none">
            <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-black ring-1 ring-border">
              {current?.status === "ready" && current.url ? (
                <video
                  key={current.url}
                  src={current.url}
                  controls
                  playsInline
                  className="absolute inset-0 size-full object-contain"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-white/70">
                  {current?.status === "rendering" ||
                  current?.status === "pending" ? (
                    <>
                      <Loader2 className="size-6 animate-spin" />
                      Rendering…
                    </>
                  ) : current?.status === "error" ? (
                    <span className="px-4 text-center text-rose-300">
                      {current.error || "Failed"}
                    </span>
                  ) : (
                    <Clapperboard className="size-8 opacity-40" />
                  )}
                </div>
              )}
            </div>
            {current?.status === "ready" && current.url ? (
              <a
                href={current.url}
                download
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "mt-3 flex w-full items-center justify-center gap-1.5",
                )}
              >
                <Download className="size-3.5" />
                Download
              </a>
            ) : null}
          </div>

          <ul className="space-y-2">
            {videos.map((v, i) => (
              <li key={v.scriptId}>
                <button
                  type="button"
                  onClick={() => setActive(i)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition",
                    active === i
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:border-primary/40",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-mono",
                      active === i
                        ? "border-background/30"
                        : "border-border",
                    )}
                  >
                    {v.status === "ready" ? (
                      <Check className="size-3.5" />
                    ) : v.status === "rendering" || v.status === "pending" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      "!"
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {v.title}
                    </span>
                    <span
                      className={cn(
                        "text-[11px]",
                        active === i
                          ? "text-primary-foreground/70"
                          : "text-muted-foreground",
                      )}
                    >
                      {v.status}
                      {v.durationSec ? ` · ${v.durationSec}s` : ""}
                      {v.job ? ` · ${v.job}` : ""}
                      {v.error ? ` · ${v.error}` : ""}
                    </span>
                  </span>
                  {v.status === "ready" && v.url ? (
                    <a
                      href={v.url}
                      download
                      onClick={(e) => e.stopPropagation()}
                      className={cn(
                        "shrink-0 rounded-lg border p-2",
                        active === i
                          ? "border-background/30 text-background/80 hover:text-primary-foreground"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                      aria-label="Download"
                    >
                      <Download className="size-3.5" />
                    </a>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {readyCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 space-y-2 border-t border-border bg-background/95 px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          {downloadAllHref ? (
            <a
              href={downloadAllHref}
              className={cn(
                buttonVariants(),
                "flex min-h-11 w-full items-center justify-center gap-2 rounded-full",
              )}
            >
              <Download className="size-4" />
              Download all ({readyCount})
            </a>
          ) : null}
          {current?.status === "ready" && current.url ? (
            <a
              href={current.url}
              download
              className={cn(
                buttonVariants({ variant: "outline" }),
                "flex min-h-10 w-full items-center justify-center gap-2 rounded-full",
              )}
            >
              Download this video
            </a>
          ) : (
            <p className="py-1 text-center text-xs text-muted-foreground">
              {readyCount} ready · pick one above
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
