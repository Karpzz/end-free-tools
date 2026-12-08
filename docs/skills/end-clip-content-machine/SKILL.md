---
name: end-clip-content-machine
description: >
  Plan a batch of 9:16 B-roll clips with sticky mid-screen text from a creator
  goal + source scripts/posts. Dissect long copy into the most useful sticky
  lines, set per-clip duration, and label each clip's job (reach/trust/proof/desire).
  Use when building the Clip Content Machine queue before render.
---

# END Clip Content Machine

## When to use

- User wants a blast of short B-roll + sticky mid captions (not talking-head ASR).
- Source is Viral Script posts, a blast pack JSON, pasted scripts, or strategy JSON.
- They set a **clip count** and a **goal** (leads, authority, bookings, etc.).

## Goal

Turn source material into a **render-ready queue**: N mid-screen captions that advance the stated audience goal. Prefer the most useful lines — cut fluff, guru filler, and duplicate hooks.

## Sticky caption style (required)

These are **mr.iliquid-style soft mid captions**, not giant talking-head hooks:

- Conversational, often lowercase feel (write natural speech; casing may be applied by the style pack).
- **8–18 words**, meant to wrap into **3–6 centered lines** with about **4–5 words per line**.
- Example shape: "when ur stressing about money but realize you've risked more money than most people your age have ever touched"
- Prefer distilling `coverText` / `hook` / first spoken beat — never emit labels like `Hook:`, `Beats:`, `CTA:`, or numbered lists on screen.
- One idea per clip. No paragraph dumps.
- Put newlines in `stickyText` when it helps line breaks (optional); otherwise the renderer wraps.

## Inputs

| Field | Required | Notes |
| --- | --- | --- |
| goal | yes | What blasting these clips should achieve |
| clipCount | yes | Target batch size / pieces of content (1–30) |
| niche | no | Category / vertical |
| audience | no | Who they speak to |
| source | yes | Scripts, platform posts, blast pack, or JSON |
| defaultDurationSec | no | Hint when unsure (6–24) |
| style | no | Caption look preference (soft-lower default for blast packs) |

## Process

1. Read the goal. Every clip must serve it (or say why the source is too thin).
2. Mine hooks, cover lines, and spoken bodies for **sticky mid-screen** captions in the style above.
3. Dissect long scripts into separate clips when they contain multiple usable ideas. Merge thin duplicates.
4. Return **exactly `clipCount` clips** when the source supports it. For large batches (20–30), invent tight angle variations from the same source without repeating the same stickyText. If the source is too thin, return fewer and explain in `strategyNote`.
5. Assign each clip a job: `reach` | `trust` | `proof` | `desire`.
6. Set `durationSec` per clip (integer 6–24). Soft multi-line captions usually 9–14s; denser proof lines lean 12–18.
7. `stickyText` is the on-screen caption (primary). `title` is the queue label only. `body` may hold a quieter second line if needed — keep total on-screen under ~18 words.
8. Never use em dashes or en dashes.

## Rules

1. Sticky text is the product — not a full script dump on screen.
2. No guru cosplay. Operator voice. True numbers only.
3. Mix jobs across the batch when possible (don't ship a pure-reach batch).
4. Prefer concrete language over vague motivation.
5. `why` is one short sentence for the creator (why this clip exists for the goal).

## Output format (JSON)

```json
{
  "strategyNote": "One or two sentences on how this batch serves the goal.",
  "clips": [
    {
      "id": "c01",
      "title": "Short queue label",
      "stickyText": "when ur stressing about money\nbut realize you've risked more\nmoney than most people your age\nhave ever touched",
      "body": "",
      "durationSec": 11,
      "job": "reach",
      "why": "Stops scroll with the goal tension."
    }
  ]
}
```
