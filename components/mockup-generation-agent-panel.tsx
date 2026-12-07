"use client";

import { Check, FileCode2, Loader2, Pause, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** Monochrome logo bars with staggered equalizer-style motion. */
function AgentBarsLogo() {
  const heights = ["45%", "72%", "100%", "58%"];
  return (
    <div className="flex h-7 items-end gap-[3px]" aria-hidden>
      {heights.map((h, i) => (
        <span
          key={i}
          className="w-[5px] rounded-[1px] bg-foreground motion-reduce:animate-none animate-mockup-agent-logo-bar"
          style={{
            height: h,
            animationDelay: `${i * 0.22}s`,
          }}
        />
      ))}
    </div>
  );
}

function slugTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export function MockupGenerationAgentPanel({
  mode,
  steps,
  jobHeadline,
  statusBusyLabel,
  agentTitle = "Design Agent",
  previewFile,
  modelLabel = "GPT Image",
  providerLabel = "OpenAI",
  framesLabel,
  qualityLabel = "medium quality",
  navTabs,
  closeHref = "/",
  activeStepIndex,
  completedCount,
  progressPercent,
  progressLabel,
}: {
  mode: "loading" | "generating";
  steps: readonly { title: string }[];
  /** e.g. Ship hero directions */
  jobHeadline: string;
  /** e.g. Rendering */
  statusBusyLabel: string;
  agentTitle?: string;
  previewFile?: string;
  modelLabel?: string;
  providerLabel?: string;
  framesLabel?: string;
  qualityLabel?: string;
  navTabs?: readonly { id: string; label: string; active?: boolean }[];
  closeHref?: string;
  /** When set, disables auto-rotate and drives the active step. */
  activeStepIndex?: number;
  /** Steps with index < completedCount render as checked. */
  completedCount?: number;
  /**
   * Real pipeline percent from the server (0–100). Only pass when milestones
   * are known — omit or null to hide % rather than invent progress.
   */
  progressPercent?: number | null;
  /** Optional live status under the percent bar. */
  progressLabel?: string | null;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const total = Math.max(steps.length, 1);
  const controlled = activeStepIndex != null;

  useEffect(() => {
    if (mode !== "generating") return;
    const t = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [mode]);

  useEffect(() => {
    if (controlled || mode !== "generating" || steps.length === 0) return;
    const ROTATE_MS = 14_000;
    const id = window.setInterval(() => {
      setHighlightIndex((i) => (i + 1) % steps.length);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [controlled, mode, steps.length]);

  const safeHighlight = controlled
    ? Math.min(Math.max(activeStepIndex, 0), Math.max(steps.length - 1, 0))
    : steps.length > 0
      ? Math.min(highlightIndex, steps.length - 1)
      : 0;
  const doneCount = Math.min(
    Math.max(completedCount ?? 0, 0),
    total,
  );
  const allDone = doneCount >= total;
  const activeStep = steps[safeHighlight];
  const previewName =
    previewFile ??
    (activeStep ? `${slugTitle(activeStep.title)}.png` : "frame.png");

  const hasLegitPercent =
    typeof progressPercent === "number" &&
    Number.isFinite(progressPercent) &&
    progressPercent >= 0;
  const clampedPercent = hasLegitPercent
    ? Math.min(100, Math.max(0, Math.round(progressPercent)))
    : null;

  const statusLabel =
    mode === "loading"
      ? "Loading brief"
      : allDone || clampedPercent === 100
        ? "Complete"
        : clampedPercent != null
          ? `${clampedPercent}%`
          : `${statusBusyLabel} ${Math.min(doneCount + 1, total)} / ${total}`;

  const taskCounter =
    mode === "loading"
      ? "0/" + total
      : clampedPercent != null
        ? `${clampedPercent}%`
        : `${doneCount}/${total}`;

  const tabs: ReadonlyArray<{ id: string; label: string; active?: boolean }> =
    navTabs ??
    [
      { id: "brief", label: "Brief" },
      { id: "design", label: "Design system" },
      { id: "frames", label: "Frames", active: true },
    ];

  const unitLabel = framesLabel ?? `${total} frames`;

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, "0")}`;
  };

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[540px] overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-[0_24px_80px_-12px_rgba(0,0,0,0.12)]",
      )}
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <AgentBarsLogo />
          <span className="text-[15px] font-semibold tracking-tight">
            {agentTitle}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium text-foreground">
            {statusLabel}
          </span>
          <span
            className="size-2 shrink-0 rounded-full bg-foreground motion-reduce:opacity-80 animate-mockup-agent-pulse"
            aria-hidden
          />
        </div>
      </div>

      <div className="px-5 py-4">
        <p className="text-[13px] font-medium text-muted-foreground">
          {jobHeadline} {taskCounter}
        </p>
        {clampedPercent != null ? (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
              <span className="truncate">
                {progressLabel?.trim() ||
                  (clampedPercent >= 100 ? "Complete" : "In progress")}
              </span>
              <span className="font-mono tabular-nums text-foreground">
                {clampedPercent}%
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedPercent}
              aria-label={progressLabel?.trim() || "Generation progress"}
            >
              <div
                className="h-full rounded-full bg-foreground transition-[width] duration-500 ease-out motion-reduce:transition-none"
                style={{ width: `${clampedPercent}%` }}
              />
            </div>
          </div>
        ) : null}
        <ul className="mt-3 space-y-2.5">
          {steps.map((scene, i) => {
            const done = i < doneCount;
            const spinning =
              !done &&
              ((mode === "loading" && i === 0) ||
                (mode === "generating" && i === safeHighlight && !allDone));

            return (
              <li key={`${scene.title}-${i}`} className="flex items-center gap-3">
                <span className="flex size-5 shrink-0 items-center justify-center">
                  {done ? (
                    <Check
                      className="size-4 text-foreground"
                      strokeWidth={2.5}
                    />
                  ) : spinning ? (
                    <Loader2
                      className="size-4 animate-spin text-foreground motion-reduce:animate-none"
                      strokeWidth={2.5}
                    />
                  ) : (
                    <span className="size-3.5 rounded-full border-2 border-muted-foreground/25" />
                  )}
                </span>
                <span
                  className={cn(
                    "text-[13px] leading-snug",
                    done || spinning
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {scene.title}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="px-5 pb-4">
        <div className="rounded-xl border border-border/80 bg-muted/25 px-4 py-3">
          <div className="flex items-center gap-2">
            <FileCode2
              className="size-4 shrink-0 text-foreground"
              strokeWidth={2}
            />
            <span className="font-mono text-[13px] text-foreground">
              {mode === "loading" ? "brief.json" : previewName}
            </span>
          </div>
          <div className="mt-3 space-y-2 pl-6">
            {[0.92, 0.72, 0.84, 0.56].map((w, idx) => (
              <div
                key={idx}
                className="h-2 rounded-full bg-foreground/10 animate-mockup-agent-shimmer motion-reduce:animate-none"
                style={{
                  width: `${w * 100}%`,
                  animationDelay: `${idx * 0.15}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2">
        <div className="flex flex-wrap gap-0.5 text-[12px]">
          {tabs.map((tab) => (
            <span
              key={tab.id}
              className={cn(
                "rounded-md px-2.5 py-1",
                tab.active
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {tab.label}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground">
          <span className="max-w-[140px] truncate">{modelLabel}</span>
          <span className="opacity-50">▾</span>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
          <span>{providerLabel}</span>
          <span className="hidden sm:inline">·</span>
          <span>{unitLabel}</span>
          <span className="hidden sm:inline">·</span>
          <span className="text-muted-foreground">{qualityLabel}</span>
          <span className="hidden sm:inline">·</span>
          <span>{mode === "generating" ? fmtTime(elapsed) : "0:00"}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled
            title="Pause is not available during image generation"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[12px] text-muted-foreground opacity-50"
          >
            <Pause className="size-3.5" strokeWidth={2} />
            Pause
          </button>
          <Link
            href={closeHref}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-4" strokeWidth={2} />
          </Link>
        </div>
      </div>
    </div>
  );
}
