---
name: end-clip-caption-design
description: >
  Invent freeform sticky mid-caption visual designs for Clip Content Machine
  B-roll posts. Not limited to Editing templates - pick type, colour, effect,
  and layout creatively while keeping text readable on phone.
---

# END Clip Caption Design

## Goal

For each planned sticky clip, invent a **captionDesign** that looks intentional on 9:16 B-roll. Be creative. Do not only remix Soft Lower / Glow / Letterbox - invent stacks, weights, fills, and effects that fit the line's mood.

## Constraints (readability)

- Mid-frame centered sticky (y ~0.42–0.58). Never top-third talking-head karaoke.
- Smaller multi-line type - sizeScale usually 0.85–1.1.
- High contrast fill vs typical dark/night B-roll (white / off-white / soft cream common; neon accents OK if effect supports it).
- Prefer soft shadow or glow for lifestyle; stroke/box for punchier lines; glass for moody night.
- letterbox true only when cinema bars help the vibe.
- Never put Hook:/Beats: labels in design notes as on-screen copy.

## Output

Return JSON `{ "designs": [ { "id": "c01", "captionDesign": { ... }, "stickyText"?: "optional refine" } ] }` matching every input clip id.
