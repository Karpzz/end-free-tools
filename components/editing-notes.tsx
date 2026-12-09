"use client";

import { useState } from "react";

import { fmt } from "@/components/editing-ui";
import type { EditNote } from "@/lib/editing-snap";

export function NotesPanel({
  notes,
  now,
  onChange,
}: {
  notes: EditNote[];
  now: () => number;
  onChange: (notes: EditNote[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    const note: EditNote = {
      id: Math.random().toString(36).slice(2, 9),
      t: Math.round(now() * 100) / 100,
      text,
      at: new Date().toISOString(),
    };
    onChange([...notes, note].sort((a, b) => a.t - b.t));
    setDraft("");
  };

  const copyAll = async () => {
    const body = notes
      .map((n) => `[${fmt(n.t)}] ${n.text}`)
      .join("\n");
    const header = `Edit notes (${notes.length})\n\n`;
    await navigator.clipboard.writeText(header + (body || "(no notes yet)"));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium">Notes for Auto</p>
        <button
          type="button"
          onClick={() => void copyAll()}
          className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted/50"
        >
          Send notes
        </button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Pause, type a note — timestamp fills from the playhead. Send notes copies them for paste.
      </p>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={`Note at ${fmt(now())}…`}
          className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40"
        >
          Add
        </button>
      </div>
      <ul className="max-h-40 space-y-1.5 overflow-y-auto">
        {notes.map((n) => (
          <li
            key={n.id}
            className="flex items-start gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm"
          >
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{fmt(n.t)}</span>
            <span className="min-w-0 flex-1">{n.text}</span>
            <button
              type="button"
              className="text-[11px] text-muted-foreground hover:text-destructive"
              onClick={() => onChange(notes.filter((x) => x.id !== n.id))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
