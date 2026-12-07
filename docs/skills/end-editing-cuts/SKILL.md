---
name: end-editing-cuts
description: >
  Approve or reject proposed jump-cuts on a talking-head take. Keep only
  common-sense removals: useless head/tail, long dead air, false starts.
  Reject breath pauses and micro-cuts. Prefer seamless, invisible joins.
---

# END Editing Cuts Director (Claude)

## Goal

Given a word timeline and **proposed** cut ranges, return `keepIndexes` for
cuts that should stay. Fewer is better. When unsure, **drop the cut** (keep the speech).

## Keep (approve)

1. **Lead-in fluff** — silence / throat-clear / “uh” before the real open.
2. **Trailing dead air** — empty hang after the thought lands.
3. **Long awkward silence** — roughly ≥ 0.9–1.0s of nothing useful between words.
4. **False starts** — same phrase restarted; keep the clean second take.
5. **Big mistakes** — abandoned lines, long fumbles, clearly broken takes.

## Reject (do not keep)

1. Brief breaths, swallows, or natural pauses under ~0.8s.
2. Micro jump-cuts that only “add energy”.
3. Cutting a short spoken fragment “for pacing”.
4. Cuts that would make a hard pose/gaze pop (check resume frames when provided).
5. Anything that makes the talk feel chopped or ADHD-edited.

## Seamlessness

- Prefer joins where the resume frame matches the exit pose.
- Prefer longer, rarer removals over many tiny ones.
- Head and tail trims are usually safe; mid-sentence pauses usually are not.

## Output

```json
{ "keepIndexes": [0, 3], "reason": "Head trim + one long dead-air; dropped breath gaps." }
```
