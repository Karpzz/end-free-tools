"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Dropdown } from "@/components/ui/dropdown";
import { MOTION_ANIMS, type MotionTiming } from "@/lib/edit-motion";
import {
  CAPTION_COLOR_PRESETS,
  keptRanges,
  mapFromOutput,
  mapToOutput,
  outputDuration,
  round2,
  type EditRange,
} from "@/lib/edit-overlay";
import { cn } from "@/lib/utils";

export { Dropdown, type DropdownOption } from "@/components/ui/dropdown";

export function fmt(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

/** Format a source timestamp as cut/player time (matches the preview clock). */
export function fmtCut(cuts: EditRange[], durationSec: number, sourceT: number): string {
  return fmt(mapToOutput(keptRanges(cuts, durationSec), sourceT));
}

/* ------------------------------------------------------------------ */
/* Small UI                                                            */
/* ------------------------------------------------------------------ */

export function SmallBtn({
  onClick,
  active,
  children,
  title,
  disabled,
  tone,
}: {
  onClick: () => void;
  active?: boolean;
  children: ReactNode;
  title?: string;
  disabled?: boolean;
  tone?: "danger";
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40",
        active
          ? tone === "danger"
            ? "border-red-500 bg-red-500 text-white"
            : "border-foreground bg-foreground text-background"
          : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      aria-pressed={on}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted/40"
    >
      <span>{label}</span>
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
          on ? "border-foreground bg-foreground" : "border-border bg-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-3.5 rounded-full bg-background shadow-sm transition-transform",
            on && "translate-x-4",
          )}
        />
      </span>
    </button>
  );
}

export function TimeInput({
  value,
  onChange,
  max,
}: {
  value: number;
  onChange: (v: number) => void;
  max: number;
}) {
  return (
    <input
      type="number"
      step={0.05}
      min={0}
      max={max}
      value={value}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) onChange(round2(Math.max(0, Math.min(max, v))));
      }}
      className="w-[72px] rounded-md border border-border bg-background px-2 py-1 font-mono text-xs tabular-nums"
    />
  );
}

/**
 * Time field in CUT / player seconds. Stores source time via onChange.
 * Keeps graphics, callouts, and B-roll aligned with the preview clock.
 */
export function CutTimeInput({
  value,
  onChange,
  cuts,
  durationSec,
}: {
  /** Source-timeline seconds (EditDoc). */
  value: number;
  onChange: (sourceSec: number) => void;
  cuts: EditRange[];
  durationSec: number;
}) {
  const kept = keptRanges(cuts, durationSec);
  const outMax = Math.max(0.05, outputDuration(cuts, durationSec));
  const display = round2(mapToOutput(kept, value));
  return (
    <TimeInput
      value={display}
      max={outMax}
      onChange={(outSec) => onChange(mapFromOutput(kept, outSec))}
    />
  );
}

export function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const hex = value.toUpperCase();
  const [hexDraft, setHexDraft] = useState(hex.replace(/^#/, ""));
  useEffect(() => {
    setHexDraft(hex.replace(/^#/, ""));
  }, [hex]);
  const commitHex = (rawIn: string) => {
    const raw = rawIn.replace(/[^0-9A-Fa-f]/g, "").slice(0, 8);
    setHexDraft(raw.toUpperCase());
    if (raw.length === 3 || raw.length === 6 || raw.length === 8) {
      onChange(`#${raw.toUpperCase()}`);
    }
  };
  return (
    <div className="grid grid-cols-[72px_1fr_auto] items-center gap-2">
      <p className="truncate text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="flex min-w-0 items-center gap-1">
        {CAPTION_COLOR_PRESETS.map((c) => {
          const on = hex === c;
          return (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={c}
              aria-pressed={on}
              onClick={() => onChange(c)}
              className={cn(
                "size-5 shrink-0 rounded-full border transition-[transform,box-shadow]",
                on
                  ? "scale-110 border-foreground ring-1 ring-foreground/30"
                  : "border-black/10 hover:scale-105 dark:border-white/15",
              )}
              style={{ background: c }}
            />
          );
        })}
        <label
          className="relative ml-0.5 size-5 shrink-0 cursor-pointer overflow-hidden rounded-full border border-dashed border-border"
          title="Custom colour"
        >
          <input
            type="color"
            value={hex}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={`${label} custom colour`}
          />
          <span
            className="block size-full"
            style={{
              background: CAPTION_COLOR_PRESETS.includes(hex)
                ? `conic-gradient(#FF4D6D, #FFE600, #A3FF12, #39E1FF, #FF4D6D)`
                : hex,
            }}
          />
        </label>
      </div>
      <input
        type="text"
        value={hexDraft}
        maxLength={8}
        spellCheck={false}
        aria-label={`${label} hex`}
        onChange={(e) => commitHex(e.target.value)}
        onBlur={() => commitHex(hexDraft)}
        className="w-[58px] rounded-md border border-border bg-background px-1.5 py-0.5 text-right font-mono text-[10px] tabular-nums uppercase tracking-wide text-muted-foreground outline-none focus:border-foreground/40 focus:text-foreground"
      />
    </div>
  );
}

/** Stack of colour rows in one compact card. */
export function ColorStack({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl border border-border bg-muted/15 px-3 py-2.5">
      {children}
    </div>
  );
}

export function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("inline-block size-2 rounded-[2px]", className)} />
      {children}
    </span>
  );
}


export function RangeRow({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
  onReset,
  centerValue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  onReset?: () => void;
  /** Exact mid snap (e.g. 0.5). Double-click the slider or the · button. */
  centerValue?: number;
}) {
  const snap = () => {
    if (centerValue != null) onChange(centerValue);
    else onReset?.();
  };
  const atCenter =
    centerValue != null && Math.abs(value - centerValue) < (step || 0.01) / 2 + 0.001;
  return (
    <label className="grid grid-cols-[92px_1fr_auto] items-center gap-2 text-xs">
      <span className="font-medium">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={snap}
        title={centerValue != null ? "Double-click to center" : onReset ? "Double-click to reset" : undefined}
        className="h-1.5 w-full accent-foreground"
      />
      <span className="flex w-[58px] items-center justify-end gap-1">
        {centerValue != null ? (
          <button
            type="button"
            title="Center"
            aria-label={`Center ${label}`}
            aria-pressed={atCenter}
            onClick={(e) => {
              e.preventDefault();
              onChange(centerValue);
            }}
            className={cn(
              "size-5 shrink-0 rounded-full border text-[9px] font-bold leading-none",
              atCenter
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:border-foreground/50 hover:text-foreground",
            )}
          >
            ·
          </button>
        ) : null}
        <span className="min-w-[36px] text-right font-mono tabular-nums text-muted-foreground">
          {format ? format(value) : Math.round(value * 100)}
        </span>
      </span>
    </label>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <p className="text-sm font-medium">{children}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      <input
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
      />
    </label>
  );
}

/** Enter / exit animation pickers shared by hooks, graphics, and B-roll. */
export function MotionFields({
  value,
  onChange,
  keyPrefix = "motion",
  compact,
}: {
  value: MotionTiming;
  onChange: (next: MotionTiming, key?: string) => void;
  keyPrefix?: string;
  /** Chip row for enter + shared speed — lighter UX for hooks. */
  compact?: boolean;
}) {
  const opts = MOTION_ANIMS.map((a) => ({
    value: a.id,
    label: a.label,
    hint: a.hint,
  }));
  if (compact) {
    return (
      <div className="space-y-2">
        <p className="text-[11px] font-medium text-muted-foreground">How it comes in</p>
        <div className="flex flex-wrap gap-1">
          {MOTION_ANIMS.map((a) => (
            <SmallBtn
              key={a.id}
              active={value.enter === a.id}
              title={a.hint}
              onClick={() =>
                onChange(
                  {
                    ...value,
                    enter: a.id,
                    exit: a.id === "none" ? "none" : value.exit === "none" ? "fade" : value.exit,
                  },
                  `${keyPrefix}-enter`,
                )
              }
            >
              {a.label}
            </SmallBtn>
          ))}
        </div>
        <RangeRow
          label="Speed"
          value={value.enterSec}
          min={0.1}
          max={0.9}
          step={0.05}
          format={(v) => `${v.toFixed(2)}s`}
          onChange={(enterSec) =>
            onChange(
              { ...value, enterSec, exitSec: Math.min(value.exitSec, enterSec + 0.05) },
              `${keyPrefix}-speed`,
            )
          }
        />
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-2.5">
      <p className="text-[11px] font-medium text-muted-foreground">Animation</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span className="text-[10px] text-muted-foreground">Enter</span>
          <Dropdown
            ariaLabel="Enter animation"
            value={value.enter}
            onChange={(enter) =>
              onChange({ ...value, enter: enter as MotionTiming["enter"] }, `${keyPrefix}-enter`)
            }
            options={opts}
            triggerClassName="rounded-lg px-2 py-1.5 text-xs"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[10px] text-muted-foreground">Exit</span>
          <Dropdown
            ariaLabel="Exit animation"
            value={value.exit}
            onChange={(exit) =>
              onChange({ ...value, exit: exit as MotionTiming["exit"] }, `${keyPrefix}-exit`)
            }
            options={opts}
            triggerClassName="rounded-lg px-2 py-1.5 text-xs"
          />
        </label>
      </div>
      <RangeRow
        label="Enter time"
        value={value.enterSec}
        min={0.05}
        max={1.2}
        step={0.05}
        format={(v) => `${v.toFixed(2)}s`}
        onChange={(enterSec) => onChange({ ...value, enterSec }, `${keyPrefix}-enterSec`)}
      />
      <RangeRow
        label="Exit time"
        value={value.exitSec}
        min={0.05}
        max={1.2}
        step={0.05}
        format={(v) => `${v.toFixed(2)}s`}
        onChange={(exitSec) => onChange({ ...value, exitSec }, `${keyPrefix}-exitSec`)}
      />
    </div>
  );
}
