/**
 * Timeline snapping, split, and ripple helpers for the CapCut-style NLE.
 */

import {
  keptRanges,
  normalizeRanges,
  round2,
  type EditCallout,
  type EditDoc,
  type EditInsert,
  type EditPopup,
  type EditRange,
  type EditZoom,
} from "@/lib/edit-overlay";

export type TimelineKind = "callout" | "popup" | "insert" | "cut" | "zoom" | "main";

export type TimelineSelection =
  | { kind: "main"; index?: number }
  | { kind: "callout"; index: number }
  | { kind: "popup"; index: number }
  | { kind: "insert"; id: string }
  | { kind: "cut"; index: number }
  | { kind: "zoom"; index: number }
  | { kind: "caption" };

const SNAP = 0.08;

/** Word edges + clip edges for magnet snap. */
export function snapTargets(doc: EditDoc, exclude?: { kind: TimelineKind; id?: string; index?: number }): number[] {
  const pts = new Set<number>([0, doc.durationSec]);
  for (const w of doc.words) {
    pts.add(w.start);
    pts.add(w.end);
  }
  doc.callouts.forEach((c, i) => {
    if (exclude?.kind === "callout" && exclude.index === i) return;
    pts.add(c.start);
    pts.add(c.end);
  });
  doc.popups.forEach((p, i) => {
    if (exclude?.kind === "popup" && exclude.index === i) return;
    pts.add(p.start);
    pts.add(p.end);
  });
  doc.inserts.forEach((ins) => {
    if (exclude?.kind === "insert" && exclude.id === ins.id) return;
    pts.add(ins.start);
    pts.add(ins.end);
  });
  doc.cuts.forEach((c, i) => {
    if (exclude?.kind === "cut" && exclude.index === i) return;
    pts.add(c.start);
    pts.add(c.end);
  });
  (doc.zooms ?? []).forEach((z, i) => {
    if (exclude?.kind === "zoom" && exclude.index === i) return;
    pts.add(z.start);
    pts.add(z.end);
  });
  return [...pts].sort((a, b) => a - b);
}

export function snapTime(
  t: number,
  targets: number[],
  enabled: boolean,
  threshold = SNAP,
): number {
  if (!enabled) return round2(Math.max(0, t));
  let best = t;
  let dist = threshold;
  for (const p of targets) {
    const d = Math.abs(p - t);
    if (d < dist) {
      dist = d;
      best = p;
    }
  }
  return round2(Math.max(0, best));
}

/** Nearest word-gap (silence ≥ 0.12s or phrase break) for ripple trims. */
export function wordGapTargets(doc: EditDoc): number[] {
  const gaps: number[] = [0, doc.durationSec];
  for (let i = 0; i < doc.words.length - 1; i++) {
    const a = doc.words[i]!;
    const b = doc.words[i + 1]!;
    if (b.start - a.end >= 0.12) {
      gaps.push(round2(a.end));
      gaps.push(round2(b.start));
    }
  }
  return [...new Set(gaps)].sort((a, b) => a - b);
}

function shiftRange<T extends { start: number; end: number }>(
  items: T[],
  after: number,
  delta: number,
): T[] {
  if (!delta) return items;
  return items.map((it) => {
    if (it.end <= after + 0.001) return it;
    if (it.start >= after - 0.001) {
      return { ...it, start: round2(it.start + delta), end: round2(it.end + delta) };
    }
    // Overlaps the cut point — keep start, shift end if needed
    return { ...it, end: round2(Math.max(it.start + 0.05, it.end + delta)) };
  });
}

/** Ripple everything after `at` by `delta` seconds (negative = close a gap). */
export function rippleDoc(doc: EditDoc, at: number, delta: number): EditDoc {
  if (!delta) return doc;
  return {
    ...doc,
    callouts: shiftRange(doc.callouts, at, delta),
    popups: shiftRange(doc.popups, at, delta),
    inserts: shiftRange(doc.inserts, at, delta),
    zooms: shiftRange(doc.zooms ?? [], at, delta),
    cuts: normalizeRanges(
      shiftRange(doc.cuts, at, delta).map((c) => ({
        start: Math.max(0, c.start),
        end: Math.min(doc.durationSec, Math.max(c.start + 0.05, c.end)),
      })),
      doc.durationSec,
    ),
  };
}

/** Split timed items at playhead: trim the hit clip and clone the right half. */
export function splitDocAt(doc: EditDoc, t: number, sel: TimelineSelection | null): EditDoc {
  const time = round2(Math.max(0.05, Math.min(doc.durationSec - 0.05, t)));

  if (sel?.kind === "callout") {
    const c = doc.callouts[sel.index];
    if (!c || time <= c.start + 0.05 || time >= c.end - 0.05) return doc;
    const left: EditCallout = { ...c, end: time };
    const right: EditCallout = { ...c, start: time };
    const callouts = [...doc.callouts];
    callouts.splice(sel.index, 1, left, right);
    return { ...doc, callouts };
  }

  if (sel?.kind === "popup") {
    const p = doc.popups[sel.index];
    if (!p || time <= p.start + 0.05 || time >= p.end - 0.05) return doc;
    const left: EditPopup = { ...p, end: time };
    const right: EditPopup = { ...p, start: time };
    const popups = [...doc.popups];
    popups.splice(sel.index, 1, left, right);
    return { ...doc, popups };
  }

  if (sel?.kind === "insert") {
    const i = doc.inserts.findIndex((x) => x.id === sel.id);
    const ins = doc.inserts[i];
    if (!ins || time <= ins.start + 0.05 || time >= ins.end - 0.05) return doc;
    const left: EditInsert = { ...ins, end: time };
    const right: EditInsert = {
      ...ins,
      id: `${ins.id}-b`,
      start: time,
    };
    const inserts = [...doc.inserts];
    inserts.splice(i, 1, left, right);
    return { ...doc, inserts: inserts.sort((a, b) => a.start - b.start) };
  }

  if (sel?.kind === "zoom") {
    const z = doc.zooms[sel.index];
    if (!z || time <= z.start + 0.05 || time >= z.end - 0.05) return doc;
    const left: EditZoom = { ...z, end: time };
    const right: EditZoom = { ...z, start: time };
    const zooms = [...doc.zooms];
    zooms.splice(sel.index, 1, left, right);
    return { ...doc, zooms };
  }

  return clipAtPlayhead(doc, time);
}

/** Razor the talking-head (and its audio) at `t` — a 2-frame gap you can drag open. */
export function clipAtPlayhead(doc: EditDoc, t: number): EditDoc {
  const time = round2(Math.max(0, Math.min(doc.durationSec, t)));
  if (doc.cuts.some((c) => time >= c.start && time < c.end)) return doc;
  const gap = round2(Math.min(doc.durationSec, time + 2 / 30));
  if (gap - time < 0.03) return doc;
  return {
    ...doc,
    cuts: normalizeRanges([...doc.cuts, { start: time, end: gap }], doc.durationSec),
  };
}

/**
 * Drag a kept-clip edge. That edge is the neighbouring cut (audio + picture together).
 * `range` is the kept segment as it was when the drag started.
 */
export function trimKeptEdge(
  doc: EditDoc,
  range: { start: number; end: number },
  edge: "start" | "end",
  time: number,
): EditDoc {
  const dur = doc.durationSec;
  const t = round2(Math.max(0, Math.min(dur, time)));
  const cuts = doc.cuts.map((c) => ({ ...c }));
  if (edge === "start") {
    const i = cuts.findIndex((c) => Math.abs(c.end - range.start) < 0.06);
    const end = Math.min(range.end - 0.05, t);
    if (i >= 0) {
      const c = cuts[i]!;
      cuts[i] = { start: c.start, end: Math.max(c.start + 0.03, end) };
    } else if (t > 0.03) {
      cuts.push({ start: 0, end: Math.max(0.04, end) });
    }
  } else {
    const i = cuts.findIndex((c) => Math.abs(c.start - range.end) < 0.06);
    const start = Math.max(range.start + 0.05, t);
    if (i >= 0) {
      const c = cuts[i]!;
      cuts[i] = { start: Math.min(c.end - 0.03, start), end: c.end };
    } else if (t < dur - 0.03) {
      cuts.push({ start: Math.min(dur - 0.04, start), end: dur });
    }
  }
  return { ...doc, cuts: normalizeRanges(cuts, dur) };
}

const NUDGE_MIN: Record<string, number> = { cut: 0.04, zoom: 0.08 };

function clampSpan(
  start: number,
  end: number,
  dur: number,
  min: number,
): { start: number; end: number } {
  let s = Math.max(0, Math.min(dur - min, start));
  let e = Math.max(s + min, Math.min(dur, end));
  if (e - s < min) e = Math.min(dur, s + min);
  return { start: round2(s), end: round2(e) };
}

/** Move or trim the selected timeline clip by `delta` seconds. */
export function nudgeSelection(
  doc: EditDoc,
  sel: TimelineSelection | null,
  delta: number,
  edge: "move" | "start" | "end" = "move",
): EditDoc {
  if (!sel || !delta || sel.kind === "caption") return doc;
  const dur = doc.durationSec;
  const min = NUDGE_MIN[sel.kind] ?? 0.12;

  if (sel.kind === "main" && sel.index != null) {
    const kept = keptRanges(doc.cuts, dur)[sel.index];
    if (!kept) return doc;
    if (edge === "move") {
      return moveOverlaysWithLine(doc, kept.start, kept.end, round2(kept.start + delta));
    }
    const time = edge === "start" ? kept.start + delta : kept.end + delta;
    return trimKeptEdge(doc, kept, edge, time);
  }

  const patch = <T extends { start: number; end: number }>(item: T): T => {
    let start = item.start;
    let end = item.end;
    if (edge === "move") {
      start += delta;
      end += delta;
    } else if (edge === "start") start += delta;
    else end += delta;
    return { ...item, ...clampSpan(start, end, dur, min) };
  };

  if (sel.kind === "callout") {
    return { ...doc, callouts: doc.callouts.map((c, i) => (i === sel.index ? patch(c) : c)) };
  }
  if (sel.kind === "popup") {
    return { ...doc, popups: doc.popups.map((p, i) => (i === sel.index ? patch(p) : p)) };
  }
  if (sel.kind === "insert") {
    return { ...doc, inserts: doc.inserts.map((ins) => (ins.id === sel.id ? patch(ins) : ins)) };
  }
  if (sel.kind === "cut") {
    return {
      ...doc,
      cuts: normalizeRanges(
        doc.cuts.map((c, i) => (i === sel.index ? patch(c) : c)),
        dur,
      ),
    };
  }
  if (sel.kind === "zoom") {
    return { ...doc, zooms: (doc.zooms ?? []).map((z, i) => (i === sel.index ? patch(z) : z)) };
  }
  return doc;
}

/** Trim the selected clip's in or out to the playhead. */
export function trimSelectionToPlayhead(
  doc: EditDoc,
  sel: TimelineSelection | null,
  edge: "start" | "end",
  t: number,
): EditDoc {
  if (!sel || sel.kind === "caption" || sel.kind === "main") return doc;
  const time = round2(t);
  const span = (() => {
    if (sel.kind === "callout") return doc.callouts[sel.index];
    if (sel.kind === "popup") return doc.popups[sel.index];
    if (sel.kind === "insert") return doc.inserts.find((x) => x.id === sel.id);
    if (sel.kind === "cut") return doc.cuts[sel.index];
    if (sel.kind === "zoom") return doc.zooms?.[sel.index];
    return undefined;
  })();
  if (!span) return doc;
  const delta = edge === "start" ? time - span.start : time - span.end;
  if (Math.abs(delta) < 0.01) return doc;
  return nudgeSelection(doc, sel, delta, edge);
}

export function deleteSelection(doc: EditDoc, sel: TimelineSelection | null, ripple: boolean): EditDoc {
  if (!sel || sel.kind === "caption") return doc;
  if (sel.kind === "main") {
    if (sel.index == null) return doc;
    const kept = keptRanges(doc.cuts, doc.durationSec)[sel.index];
    if (!kept) return doc;
    return {
      ...doc,
      cuts: normalizeRanges([...doc.cuts, { start: kept.start, end: kept.end }], doc.durationSec),
    };
  }

  if (sel.kind === "callout") {
    const c = doc.callouts[sel.index];
    if (!c) return doc;
    const callouts = doc.callouts.filter((_, i) => i !== sel.index);
    const next = { ...doc, callouts };
    return ripple ? rippleDoc(next, c.end, c.start - c.end) : next;
  }
  if (sel.kind === "popup") {
    const p = doc.popups[sel.index];
    if (!p) return doc;
    const popups = doc.popups.filter((_, i) => i !== sel.index);
    const next = { ...doc, popups };
    return ripple ? rippleDoc(next, p.end, p.start - p.end) : next;
  }
  if (sel.kind === "insert") {
    const ins = doc.inserts.find((x) => x.id === sel.id);
    if (!ins) return doc;
    const inserts = doc.inserts.filter((x) => x.id !== sel.id);
    const next = { ...doc, inserts };
    return ripple ? rippleDoc(next, ins.end, ins.start - ins.end) : next;
  }
  if (sel.kind === "cut") {
    const c = doc.cuts[sel.index];
    if (!c) return doc;
    // Restoring a cut = bring footage back (no ripple of overlays)
    return { ...doc, cuts: doc.cuts.filter((_, i) => i !== sel.index) };
  }
  if (sel.kind === "zoom") {
    return { ...doc, zooms: (doc.zooms ?? []).filter((_, i) => i !== sel.index) };
  }
  return doc;
}

/** Add a zoom punch at the playhead. */
export function addZoomAt(doc: EditDoc, t: number, scale = 1.18): EditDoc {
  const start = round2(Math.max(0, t - 0.15));
  const end = round2(Math.min(doc.durationSec, t + 0.55));
  const zooms = [...(doc.zooms ?? []), { start, end, scale }].sort((a, b) => a.start - b.start);
  return {
    ...doc,
    layers: { ...doc.layers, zooms: true },
    zooms,
  };
}

export function patchTimed<T extends { start: number; end: number }>(
  item: T,
  patch: Partial<Pick<T, "start" | "end">>,
  durationSec: number,
  minLen = 0.2,
): T {
  let start = patch.start ?? item.start;
  let end = patch.end ?? item.end;
  start = Math.max(0, Math.min(durationSec - minLen, start));
  end = Math.max(start + minLen, Math.min(durationSec, end));
  return { ...item, start: round2(start), end: round2(end) };
}

export function itemsAtPlayhead(doc: EditDoc, t: number) {
  const callouts = doc.callouts
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => c.start <= t && t < c.end);
  const popups = doc.popups
    .map((p, index) => ({ p, index }))
    .filter(({ p }) => p.start <= t && t < p.end);
  const inserts = doc.inserts.filter((ins) => ins.start <= t && t < ins.end);
  const cuts = doc.cuts
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => c.start <= t && t < c.end);
  const zooms = (doc.zooms ?? [])
    .map((z, index) => ({ z, index }))
    .filter(({ z }) => z.start <= t && t < z.end);
  const wordIndex = doc.words.findIndex((w) => w.start <= t && t < w.end);
  return { callouts, popups, inserts, cuts, zooms, wordIndex };
}

export type EditNote = { id: string; t: number; text: string; at: string };
export type EditVersion = { id: string; name: string; at: string; edit: EditDoc };

export function moveOverlaysWithLine(
  doc: EditDoc,
  fromStart: number,
  fromEnd: number,
  toStart: number,
): EditDoc {
  const delta = round2(toStart - fromStart);
  if (!delta) return doc;
  const overlaps = (s: number, e: number) => s < fromEnd && fromStart < e;
  return {
    ...doc,
    callouts: doc.callouts.map((c) =>
      overlaps(c.start, c.end)
        ? { ...c, start: round2(c.start + delta), end: round2(c.end + delta) }
        : c,
    ),
    popups: doc.popups.map((p) =>
      overlaps(p.start, p.end)
        ? { ...p, start: round2(p.start + delta), end: round2(p.end + delta) }
        : p,
    ),
    inserts: doc.inserts.map((ins) =>
      overlaps(ins.start, ins.end)
        ? { ...ins, start: round2(ins.start + delta), end: round2(ins.end + delta) }
        : ins,
    ),
  };
}

/** Phrase lines from word gaps — used as reorderable main-track segments. */
export function phraseLines(doc: EditDoc): EditRange[] {
  if (!doc.words.length) return [{ start: 0, end: doc.durationSec }];
  const lines: EditRange[] = [];
  let start = doc.words[0]!.start;
  let end = doc.words[0]!.end;
  for (let i = 1; i < doc.words.length; i++) {
    const w = doc.words[i]!;
    if (w.start - end >= 0.35) {
      lines.push({ start: round2(start), end: round2(end) });
      start = w.start;
    }
    end = w.end;
  }
  lines.push({ start: round2(start), end: round2(end) });
  return lines;
}
