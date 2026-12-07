"use client";

import {
  Clapperboard,
  Download,
  FolderOpen,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import {
  saveEditingSession,
  withLivePreview,
  type EditingSession,
} from "@/lib/editing";
import { cn } from "@/lib/utils";

type JobRow = {
  jobId: string;
  updatedAt: string;
  kept: boolean;
  hasExport: boolean;
  hasPreview: boolean;
  label: string;
  durationSec: number | null;
};

function fmtDur(sec: number | null): string {
  if (sec == null || !Number.isFinite(sec)) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec - m * 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function fmtWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function EditingSaves() {
  const searchParams = useSearchParams();
  const [jobs, setJobs] = useState<JobRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchIds, setBatchIds] = useState<string[]>([]);

  useEffect(() => {
    if (searchParams.get("batch") !== "1") return;
    try {
      const raw = localStorage.getItem("end-editing-batch");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { jobIds?: string[] };
      if (Array.isArray(parsed.jobIds)) setBatchIds(parsed.jobIds.filter(Boolean));
    } catch {
      /* ignore */
    }
  }, [searchParams]);

  const batchSet = useMemo(() => new Set(batchIds), [batchIds]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/editing/jobs?limit=40");
      const json = (await res.json()) as { jobs?: JobRow[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load saves.");
      setJobs(json.jobs ?? []);
    } catch (e) {
      setJobs([]);
      setError(e instanceof Error ? e.message : "Could not load saves.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openJob = async (jobId: string) => {
    setBusyId(jobId);
    setError(null);
    try {
      const res = await fetch(`/api/editing/jobs?jobId=${encodeURIComponent(jobId)}`);
      const json = (await res.json()) as {
        session?: EditingSession;
        error?: string;
      };
      if (!res.ok || !json.session) {
        throw new Error(json.error || "Could not open that save.");
      }
      saveEditingSession(withLivePreview(json.session));
      window.location.href = `/tools/editing/results?jobId=${encodeURIComponent(jobId)}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open save.");
      setBusyId(null);
    }
  };

  const removeJob = async (jobId: string, label: string) => {
    if (
      !window.confirm(
        `Remove “${label}” from this machine? The source take and exports for that project will be deleted.`,
      )
    ) {
      return;
    }
    setBusyId(jobId);
    setError(null);
    try {
      const res = await fetch(`/api/editing/jobs?jobId=${encodeURIComponent(jobId)}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(json?.error || "Could not delete.");
      setJobs((prev) => (prev ?? []).filter((j) => j.jobId !== jobId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/tools/editing"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ← New edit
          </Link>
          <h1 className="mt-3 text-2xl tracking-tight md:text-3xl">My saves</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Every project you Save or Export stays here for about 30 days on this
            machine. Open any one to keep editing.
          </p>
        </div>
        <Link
          href="/tools/editing"
          className={cn(buttonVariants({ size: "sm" }), "rounded-full gap-1.5")}
        >
          <Upload className="size-3.5" />
          New take
        </Link>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {batchIds.length > 1 ? (
        <div className="rounded-2xl border border-foreground/20 bg-foreground/[0.03] px-4 py-3.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">Batch ready · {batchIds.length} takes</p>
            <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
              Claude styled
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Open any marked card to fine-tune. Newest batch is ringed below.
          </p>
        </div>
      ) : null}

      {jobs == null ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading saves…
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <FolderOpen className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No saves yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Upload a take, edit it, then hit Save or Export.
          </p>
          <Link
            href="/tools/editing"
            className={cn(buttonVariants({ size: "sm" }), "mt-4 rounded-full")}
          >
            Upload a take
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {jobs.map((j) => {
            const thumb = `/api/editing/frame?jobId=${encodeURIComponent(j.jobId)}&t=${encodeURIComponent(String(Math.min(2, (j.durationSec ?? 4) * 0.25)))}&w=240`;
            const busy = busyId === j.jobId;
            return (
              <li
                key={j.jobId}
                className={cn(
                  "flex gap-3 rounded-2xl border bg-card p-2.5 shadow-sm",
                  batchSet.has(j.jobId)
                    ? "border-foreground ring-1 ring-foreground"
                    : "border-border",
                )}
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void openJob(j.jobId)}
                  className="relative size-[72px] shrink-0 overflow-hidden rounded-xl bg-muted"
                  aria-label={`Open ${j.label}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumb}
                    alt=""
                    className="size-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <Clapperboard className="pointer-events-none absolute inset-0 m-auto size-5 text-muted-foreground/50" />
                </button>
                <div className="min-w-0 flex-1 py-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void openJob(j.jobId)}
                    className="flex w-full min-w-0 items-center gap-1.5 text-left text-sm font-semibold hover:underline disabled:no-underline"
                  >
                    <span className="truncate">{j.label}</span>
                    {batchSet.has(j.jobId) ? (
                      <span className="shrink-0 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[9px] font-medium tracking-wide uppercase">
                        Batch
                      </span>
                    ) : null}
                  </button>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {fmtWhen(j.updatedAt)} · {fmtDur(j.durationSec)}
                    {j.hasExport ? " · MP4 ready" : " · edit only"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void openJob(j.jobId)}
                      className="inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium text-background disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <FolderOpen className="size-3" />
                      )}
                      Open
                    </button>
                    {j.hasExport ? (
                      <a
                        href={`/api/editing/video/${j.jobId}?kind=edit&download=1`}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                      >
                        <Download className="size-3" />
                        Download
                      </a>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeJob(j.jobId, j.label)}
                      className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-destructive/40 hover:text-destructive disabled:opacity-50"
                    >
                      <Trash2 className="size-3" />
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
