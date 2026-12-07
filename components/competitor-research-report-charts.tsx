"use client";

import { cn } from "@/lib/utils";

type Slice = { label: string; value: number; color: string };

function totalOf(slices: Slice[]) {
  return slices.reduce((s, x) => s + x.value, 0) || 1;
}

export function HorizontalBars({
  title,
  slices,
  className,
}: {
  title: string;
  slices: Slice[];
  className?: string;
}) {
  const max = Math.max(...slices.map((s) => s.value), 1);
  return (
    <div className={cn("space-y-4", className)}>
      <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
        {title}
      </p>
      <ul className="space-y-3">
        {slices.map((s) => (
          <li key={s.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-foreground">{s.label}</span>
              <span className="shrink-0 font-mono text-[12px] text-muted-foreground tabular-nums">
                {s.value}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-[width] duration-700"
                style={{
                  width: `${(s.value / max) * 100}%`,
                  backgroundColor: s.color,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Compact labeled bars for engagement / score comparisons. */
export function RankedMetricBars({
  title,
  rows,
  className,
  formatValue = (n) => n.toLocaleString(),
}: {
  title: string;
  rows: { label: string; value: number; tone?: "good" | "bad" | "neutral" }[];
  className?: string;
  formatValue?: (n: number) => string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className={cn("space-y-4", className)}>
      <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
        {title}
      </p>
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-foreground">{r.label}</span>
              <span className="shrink-0 font-mono text-[12px] text-muted-foreground tabular-nums">
                {formatValue(r.value)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-700",
                  r.tone === "good" && "bg-emerald-500/80",
                  r.tone === "bad" && "bg-rose-500/70",
                  (!r.tone || r.tone === "neutral") && "bg-foreground/70",
                )}
                style={{ width: `${(r.value / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DonutChart({
  title,
  slices,
  className,
  legend = "bottom",
}: {
  title: string;
  slices: Slice[];
  className?: string;
  /** `bottom` = chart on top, legend underneath (default) */
  legend?: "side" | "bottom";
}) {
  const total = totalOf(slices);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const stacked = legend === "bottom";

  return (
    <div className={cn("space-y-4", className)}>
      <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
        {title}
      </p>
      <div
        className={cn(
          stacked
            ? "flex flex-col items-center gap-5"
            : "flex items-center gap-6",
        )}
      >
        <svg
          viewBox="0 0 120 120"
          className={cn("shrink-0", stacked ? "size-36" : "size-28")}
          aria-hidden
        >
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            className="text-muted/40"
          />
          {slices.map((s) => {
            const len = (s.value / total) * c;
            const el = (
              <circle
                key={s.label}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="12"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 60 60)"
              />
            );
            offset += len;
            return el;
          })}
          <text
            x="60"
            y="58"
            textAnchor="middle"
            className="fill-foreground text-[18px] font-medium"
          >
            {total}
          </text>
          <text
            x="60"
            y="74"
            textAnchor="middle"
            className="fill-muted-foreground text-[9px]"
          >
            total
          </text>
        </svg>
        <ul
          className={cn(
            "min-w-0 space-y-2",
            stacked ? "w-full" : "flex-1",
          )}
        >
          {slices.map((s) => (
            <li key={s.label} className="flex items-center gap-2 text-sm">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {s.label}
              </span>
              <span className="font-mono text-[12px] tabular-nums text-foreground">
                {Math.round((s.value / total) * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
