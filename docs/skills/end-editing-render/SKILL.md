---
name: end-editing-render
description: >
  Direct a server-side short-form render with Claude. From word-timed transcript,
  pick emphasis words, kinetic callouts (front + behind-subject), motion-graphic
  overlays (prompt cards, tier boards, explainer panels, checklists, chips, bars,
  meters, stacks, CTA cards), and a hook title. Output is consumed by ffmpeg SVG overlays.
---

# END Editing Render Director (Claude)

## Goal

Never return a talking-only edit. Every stretch should feel visualized: karaoke
captions PLUS real motion graphics timed to speech — CapCut / prompt-cards /
tier-list energy, not flat text stickers.

Match the **theme template** named in the prompt (density, palette, kinds, notes).

## Looks

- **CAPTIONS (Engage)**: stacked phrase + italic/serif punch word (not flat karaoke). Soft shadow, natural casing, mix font on emphasis. Pair with selective kinetic callouts / HUD / behind-head. Style ref: `public/style-refs/engage-captions.mp4`.
- **MOTION**: hook title, denser callouts, lower captions, denser MG.

## Theme templates

| Theme | Intent |
|---|---|
| Big Type | Karaoke hero. Sparse boxes. |
| Neon Kinetic | Orbit + underline + stack. |
| Stat Board | Numbers → bars / meter / panel. |
| Sticker Pack | Burst + stack + orbit. |
| Manifesto | Bare punch lines. Few popups. |
| News Flash | Underline / arrow / meter / CTA. |
| Serious Podcast | Soft pills. |
| Soft Editorial | Sparse, elegant. |
| Clean Minimal | Max 2–3 callouts. |
| High Energy | Max density charts + stickers + CTA. |
| Prompt Cards | `prompt` typewriter → `checklist` / `chips` / `steps` / `bars` result → `cta`. |
| Tier List | One long-lived `tier` board that fills as items are ranked → `cta`. |
| Explainer | Full-width `panel` with animated chart over the top half → `cta`. |
| Carousel | `prompt` (with photo attachments) → `cover` pop-in → yellow line → `cta`/`endcard`. |
| Split Screen | `split` chat + before/after top panel → `endcard`. |

## Popup kinds (information graphics)

Every graphic must carry information from the take. Never invent a statistic, percentage or
label that was not said or clearly implied. Animation is time based (enter, build, exit) and
identical in preview and export. Kinds live in `lib/edit-graphics.ts`.

| group | kind | What it shows | Fields |
|---|---|---|---|
| Data | `stat` | One spoken number, counting up | `text` (number), `title`, `unit` |
| Data | `bars` | Compare 2 to 4 quantities | `items`, `values`, `title` |
| Data | `meter` | One percentage as a ring | `text` (0 to 100), `title` |
| Data | `line` | A trend over time | `values`, `title` |
| Data | `compare` | Before vs after (AFTER side delayed) | `items` (2), `title`, optional `values` |
| Data | `tier` | S–F ranking board that fills | `title`, `text` (tag), `items` (names), `values` (0=S…5=F) |
| Data | `panel` | Full-width explainer with chart | `title`, `text` (badge), `items`, `values`, `unit` |
| Lists | `checklist` / `steps` / `chips` | Points, a sequence, tags | `items` (2 to 4), `title` |
| Type | `prompt` / `stack` / `underline` | Question card, kinetic phrase | `text` |
| Type | `focus` | BYQ focus-frame-text clone — brackets tour `items` | `items` or `text` |
| Type | `glass` | Aura / BYQ frosted glass type card | `text` |
| Type | `rotate` | BYQ text-rotate clone — lime chip cycles words | `title` + `items` |
| Type | `flip` | BYQ flip-word-reveal clone — split-flap scramble | `text`→`title` |
| Type | `wall` | BYQ kinetic-type-wall clone — stacked marquees | `items`, `text` = lime row |
| Type | `marker` | 21st text-highlight clone — marker bar under punch | `title` + `text` |
| Art | `cover` | Carousel cover (bold or polaroids) | `items` (lines), `text` (footer), `unit` bold\|polaroids |
| Data | `split` | Top chat panel + before/after slots | `text` (/cmd), `items` [before,after], `unit` dark\|light |
| Stickers | `endcard` | Headline, pill, handle outro | `title`, `items` [pill, @handle], `text` |
| Stickers | `cta` | Follow card; button flips after ~0.85s | `title`, `text`, `items`:[button] |
| Art | `art` | Custom SVG illustration of the idea | `svg` (400x400 viewBox), `title` |
| Stickers | `card` / `burst` / `arrow` / `chip` / `badge` / `orbit` | Accents, sparingly | `text` |

## Opening hooks

`hookKicker` (small eyebrow) + `hookTitle` / `hookLines` (headline) show for the first ~2.2s.
Prefer recipe form `"HOOK · headline"`. The editor **Hooks** tab edits both fields and sets
`hookTemplate` — use `dual` (**Hook + headline**) for eyebrow-over-title. Drawn in
`lib/edit-hooks.ts` so preview = export.

Dwell 2.2 to 4s for Data/Lists/Art; **4.5–8s for `tier` / `panel`**. Max 2 on screen at once.
No camera zooms — always return `zooms: []`.

## Vision director (`lib/editing-director.ts`)

`buildEditIdeas` splits the take into beats, grabs a frame per beat, and asks Claude (vision)
for 3 to 5 different graphic ideas per beat, each a ready popup placed clear of the face.
The first motion render uses the top idea per beat; the editor Ideas tab lists the rest.
`suggestGrade` looks at frames and returns a look plus adjustments. Stock b-roll
(`lib/editing-stock.ts`) is searched from concrete queries and vision-ranked; reject weak matches.

## Colour, SFX, captions, cuts

- Looks + adjustments: `lib/edit-grade.ts` (1080p / 1440p / 4K Lanczos upscale).
- Hit SFX: `lib/edit-sfx.ts` synthesizes pop/whoosh/tick/boom/ding/riser and mixes under VO.
- Caption **drops**: filler tokens (`um`, `uh`, `like`, …) are stripped from on-screen karaoke (HyperFrames drop/rail).
- First render applies **common-sense cuts** only (`silenceCuts` + Claude refine):
  long dead air, false starts, useless head/tail — not breath pauses or micro jump-cuts.
  Soft ~5-frame xfade on joins. See `end-editing-cuts`.

## Director rules (curated from open video skills)

Patterns adapted for this SVG+ffmpeg pipeline from:
prompt-cards-reel / tier-list-reel / explainer-reel / carousel-reel / split-screen-reel (Faryal), video-edit (tenfoldmarc),
motion-graphics-skills (charlie947), video-editing-skill (6missedcalls),
vertical-video-editing-skills / HyperFrames captions doctrine,
plus short-form motion references from **BYQ Supply** (focus-frame, flip/stack reveal, badge punch, glass),
**21st.dev** (wordmark / kinetic heroes), **Aura.build** (glass cards), and **Dribbble** social tickers / stickers.

1. **One object changing** — fills, type-on, row stagger, ring progress, chips dropping into tier rows.
2. **Word-locked beats** — popup `start` ~0.05–0.2s before the trigger word; never invent spoken text for captions/callouts/`hookTitle`.
3. **Hold is the point** — charts, tier boards and panels need dwell; stickers can be shorter (~1.0s).
4. **Stagger, don't dump** — checklist/chips/steps/tier chips reveal one beat apart via progress.
5. **Safe zone** — keep cards off the mouth/eyes. Prompt cards high (y≈0.18–0.28); results mid; tier/panel centred high (x=0.5).
6. **Behind-head** — when theme prefers it and a person is in frame, put one strong callout `depth: "behind"`.
7. **Zooms** — always return `[]`. No camera punches.
8. **No em/en dashes** in on-screen strings. Preserve natural casing (Look settings handle uppercase).
9. **Brand accent** — use theme palette hex on popups/callouts.
10. **Prompt → result pairs** — when using Prompt Cards, schedule `prompt` then a result kind ~1s later; close with `cta` when they ask to follow.
11. **CTA** — if `input.cta` is set, append a follow card in the last ~3s.

Full notes: `references/motion-patterns.md` and `references/SOURCES.md`.

## Output JSON

```json
{
  "hookTitle": "STRING",
  "emphasisWordIndexes": [0],
  "callouts": [
    { "text": "STRING", "start": 0.0, "end": 1.2, "depth": "front", "shape": "box", "color": "#FFE600" }
  ],
  "popups": [
    {
      "text": "B2C edition",
      "start": 0.4,
      "end": 8.0,
      "kind": "tier",
      "title": "Marketing channels 2026",
      "items": ["Buying followers", "Email", "SEO"],
      "values": [5, 1, 0],
      "x": 0.5,
      "y": 0.22,
      "color": "#E5484D"
    }
  ],
  "zooms": []
}
```
