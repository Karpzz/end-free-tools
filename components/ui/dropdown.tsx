"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

export type DropdownOption<T extends string = string> = {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
  style?: CSSProperties;
};

/** Custom listbox — replaces native `<select>` so styling matches the app. */
export function Dropdown<T extends string>({
  value,
  onChange,
  options,
  placeholder = "Choose…",
  ariaLabel,
  className,
  triggerClassName,
  size = "md",
  align = "start",
}: {
  value: T;
  onChange: (v: T) => void;
  options: DropdownOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  size?: "sm" | "md";
  align?: "start" | "center" | "end";
}) {
  const selected = options.find((o) => o.value === value);
  return (
    <Select.Root
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next as T);
      }}
    >
      <Select.Trigger
        aria-label={ariaLabel}
        className={cn(
          "group inline-flex w-full items-center justify-between gap-2 border border-border bg-background text-left outline-none transition-colors",
          "hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
          "data-popup-open:border-foreground/50 data-popup-open:ring-2 data-popup-open:ring-ring/30",
          "disabled:cursor-not-allowed disabled:opacity-40",
          size === "sm"
            ? "rounded-full px-3 py-1.5 text-xs font-medium"
            : "rounded-xl px-3 py-2.5 text-sm",
          triggerClassName,
          className,
        )}
        style={selected?.style}
      >
        <Select.Value className="min-w-0 flex-1 truncate">
          {selected ? (
            <span className="block truncate">
              {selected.label}
              {selected.hint ? (
                <span className="ml-1.5 font-normal text-muted-foreground">{selected.hint}</span>
              ) : null}
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </Select.Value>
        <Select.Icon className="shrink-0 text-muted-foreground transition-transform group-data-popup-open:rotate-180">
          <ChevronDown className={size === "sm" ? "size-3.5" : "size-4"} />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Positioner
          className="z-50 outline-none"
          side="bottom"
          sideOffset={6}
          align={align}
          alignItemWithTrigger={false}
          collisionAvoidance={{ side: "shift", align: "shift" }}
        >
          <Select.Popup
            className={cn(
              "max-h-[min(320px,var(--available-height))] min-w-[var(--anchor-width)] origin-[var(--transform-origin)] overflow-y-auto",
              "rounded-xl border border-border bg-background p-1 shadow-lg shadow-black/10",
              "outline-none data-ending-style:opacity-0 data-ending-style:scale-95 data-starting-style:opacity-0 data-starting-style:scale-95",
              "transition-[opacity,transform] duration-120",
            )}
          >
            <Select.List className="outline-none">
              {options.map((opt) => (
                <Select.Item
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-sm outline-none select-none",
                    "data-highlighted:bg-muted data-selected:font-medium",
                    "data-disabled:pointer-events-none data-disabled:opacity-40",
                  )}
                  style={opt.style}
                >
                  <Select.ItemText className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.hint ? (
                      <span className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">
                        {opt.hint}
                      </span>
                    ) : null}
                  </Select.ItemText>
                  <Select.ItemIndicator className="mt-0.5 shrink-0 text-foreground">
                    <Check className="size-3.5" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
