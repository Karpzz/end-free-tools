"use client";

import { fmt } from "@/components/editing-ui";
import type { EditDoc } from "@/lib/edit-overlay";
import { itemsAtPlayhead, type TimelineSelection } from "@/lib/editing-snap";
import { cn } from "@/lib/utils";

/** Sidebar: only layers active at the playhead. Click → select for controls. */
export function PlayheadInspector({
  doc,
  t,
  selection,
  onSelect,
  onSeek,
}: {
  doc: EditDoc;
  t: number;
  selection: TimelineSelection | null;
  onSelect: (s: TimelineSelection) => void;
  onSeek: (t: number) => void;
}) {
  const at = itemsAtPlayhead(doc, t);
  const rows: {
    key: string;
    label: string;
    hint: string;
    sel: TimelineSelection;
    active: boolean;
  }[] = [];

  rows.push({
    key: "main",
    label: "Talking head",
    hint: "Main take",
    sel: { kind: "main" },
    active: selection?.kind === "main",
  });
  rows.push({
    key: "caption",
    label: "Captions",
    hint: at.wordIndex >= 0 ? doc.words[at.wordIndex]?.word ?? "…" : "-",
    sel: { kind: "caption" },
    active: selection?.kind === "caption",
  });
  for (const { c, index } of at.callouts) {
    rows.push({
      key: `c-${index}`,
      label: "Text",
      hint: c.text.replace(/\n+/g, " · ").slice(0, 28),
      sel: { kind: "callout", index },
      active: selection?.kind === "callout" && selection.index === index,
    });
  }
  for (const { p, index } of at.popups) {
    rows.push({
      key: `p-${index}`,
      label: "Graphic",
      hint: (p.title || p.text || p.kind).slice(0, 28),
      sel: { kind: "popup", index },
      active: selection?.kind === "popup" && selection.index === index,
    });
  }
  for (const ins of at.inserts) {
    rows.push({
      key: `i-${ins.id}`,
      label: "B-roll",
      hint: ins.label.slice(0, 28),
      sel: { kind: "insert", id: ins.id },
      active: selection?.kind === "insert" && selection.id === ins.id,
    });
  }
  for (const { z, index } of at.zooms) {
    rows.push({
      key: `z-${index}`,
      label: "Zoom",
      hint: `×${z.scale.toFixed(2)}`,
      sel: { kind: "zoom", index },
      active: selection?.kind === "zoom" && selection.index === index,
    });
  }
  for (const { index } of at.cuts) {
    rows.push({
      key: `cut-${index}`,
      label: "Cut",
      hint: "Removed footage",
      sel: { kind: "cut", index },
      active: selection?.kind === "cut" && selection.index === index,
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium">At Playhead</p>
        <button
          type="button"
          className="text-[11px] text-muted-foreground hover:text-foreground"
          onClick={() => onSeek(t)}
        >
          {fmt(t)}
        </button>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
        {rows.map((r) => (
          <li key={r.key}>
            <button
              type="button"
              onClick={() => onSelect(r.sel)}
              className={cn(
                "flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors",
                r.active ? "bg-primary text-primary-foreground" : "hover:bg-muted/50",
              )}
            >
              <span className="font-medium">{r.label}</span>
              <span
                className={cn(
                  "truncate text-xs",
                  r.active ? "text-primary-foreground/70" : "text-muted-foreground",
                )}
              >
                {r.hint}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!at.callouts.length && !at.popups.length && !at.inserts.length ? (
        <p className="text-[11px] text-muted-foreground">
          Nothing layered here. Add text, graphics, or B-roll, or scrub to a busier moment.
        </p>
      ) : null}
    </div>
  );
}

export function SelectionControls({
  doc,
  selection,
  apply,
}: {
  doc: EditDoc;
  selection: TimelineSelection | null;
  apply: (fn: (d: EditDoc) => EditDoc, key?: string) => void;
}) {
  if (!selection || selection.kind === "main" || selection.kind === "caption") {
    return (
      <p className="text-[11px] text-muted-foreground">
        Select a clip on the timeline for trim, volume, and style controls. Captions use the Text
        tab. Press <kbd className="rounded border px-1">K</kbd> to add a zoom at the playhead.
      </p>
    );
  }

  if (selection.kind === "callout") {
    const c = doc.callouts[selection.index];
    if (!c) return null;
    return (
      <div className="space-y-3">
        <p className="text-xs font-medium">Text callout</p>
        <input
          value={c.text}
          onChange={(e) =>
            apply((d) => ({
              ...d,
              callouts: d.callouts.map((x, i) =>
                i === selection.index ? { ...x, text: e.target.value.slice(0, 40) } : x,
              ),
            }), "co-text")
          }
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>Duration</span>
          <span className="text-muted-foreground">
            {c.start.toFixed(2)}s → {c.end.toFixed(2)}s
          </span>
        </label>
      </div>
    );
  }

  if (selection.kind === "popup") {
    const p = doc.popups[selection.index];
    if (!p) return null;
    return (
      <div className="space-y-3">
        <p className="text-xs font-medium">Graphic · {p.kind}</p>
        <input
          value={p.text}
          onChange={(e) =>
            apply((d) => ({
              ...d,
              popups: d.popups.map((x, i) =>
                i === selection.index ? { ...x, text: e.target.value.slice(0, 48) } : x,
              ),
            }), "pop-text")
          }
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">Scale</span>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.02}
            value={p.scale ?? 1}
            onChange={(e) =>
              apply((d) => ({
                ...d,
                popups: d.popups.map((x, i) =>
                  i === selection.index ? { ...x, scale: Number(e.target.value) } : x,
                ),
              }), `pop-scale-${selection.index}`)
            }
            className="w-full accent-foreground"
          />
        </label>
      </div>
    );
  }

  if (selection.kind === "insert") {
    const ins = doc.inserts.find((x) => x.id === selection.id);
    if (!ins) return null;
    return (
      <div className="space-y-3">
        <p className="text-xs font-medium">B-roll · {ins.label}</p>
        <div className="flex gap-2">
          {(["cutaway", "pip"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() =>
                apply((d) => ({
                  ...d,
                  inserts: d.inserts.map((x) => (x.id === selection.id ? { ...x, mode } : x)),
                }))
              }
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium",
                ins.mode === mode
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border",
              )}
            >
              {mode === "cutaway" ? "Full screen" : "Corner"}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (selection.kind === "zoom") {
    const z = doc.zooms[selection.index];
    if (!z) return null;
    return (
      <div className="space-y-3">
        <p className="text-xs font-medium">Zoom punch</p>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            Scale · {z.scale.toFixed(2)}×
          </span>
          <input
            type="range"
            min={1.05}
            max={1.45}
            step={0.01}
            value={z.scale}
            onChange={(e) =>
              apply((d) => ({
                ...d,
                zooms: d.zooms.map((x, i) =>
                  i === selection.index ? { ...x, scale: Number(e.target.value) } : x,
                ),
              }), `zoom-scale-${selection.index}`)
            }
            className="w-full accent-foreground"
          />
        </label>
      </div>
    );
  }

  if (selection.kind === "cut") {
    return (
      <p className="text-sm text-muted-foreground">
        This range is removed from the export. Delete selection to restore it.
      </p>
    );
  }

  return null;
}
