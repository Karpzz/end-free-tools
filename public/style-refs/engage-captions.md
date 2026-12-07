# Engage captions — style north star

Source: Instagram reel by Shaan Johari (`viashaan`) — raw take vs kinetic edit.
Files: `engage-captions.mp4`, `engage-captions.jpg`

## What “engaged” means here

Not boring word-by-word karaoke. Captions are **edited for attention**:

1. **Hierarchy** — small clean sans lead line + one oversized italic/serif punch word (`buttons`, `10x`, `edits`).
2. **Motion** — punch pops in; optional HUD / face track / ribbon / behind-head type on climax beats.
3. **Placement** — clear of Reels chrome (right rail + bottom); often mid or upper-left stack.
4. **Grade** — punchy contrast so white type reads without heavy outline.
5. **Sparse but sharp** — fewer on-screen words, more intentional emphasis + graphics.

## Product mapping

- Caption template: **Engage** (`lib/edit-overlay.ts`)
- Default captions look: soft shadow, `sf` + `didot` mix, natural casing
- Claude recipe: CAPTIONS engage doctrine in `lib/editing-render.ts`
- Preview = export via `svgForState` stacked punch layout
- Jump cuts: `silenceCuts` (~0.32s breath gaps) + `repeatStumbleCuts` (false-starts / stuck repeats like “will reply”)
- B-roll: local `@mr.iliquid` pack under `public/style-refs/mriliquid/` (143 reels/posts), preferred in stock search + **Browse @mr.iliquid Pack** (style-ref kinetic pack still at `public/style-refs/viashaan/`)

## Graphics sync (user-perfected reference — job `038bdf…`)

Land graphics on the **spoken punch / action**, not the lead-in. Early by ~0.3–1s feels off.

| Graphic | Sync to speech |
| --- | --- |
| `$100,000` / “In the next month” | On “hundred thousand dollars… next month” |
| Collect contacts checklist | On “collect every single contact” |
| Film-this prompt | On “film a video saying I opened…” |
| Claude prompt | Exactly on “Now you go to Claude…” (not before) |
| Luxury niches | On “you choose a niche…” (after the list, not during) |
| 50 audits panel | On “film 50 audits / one client every two days” |
| Send-everywhere chips | On the channel list (email / phone / WhatsApp…) |
| 20 replies panel | **After** the clean “will reply” take — never over a stumble |

## Cut doctrine (watched takes)

- Cut breath gaps, not mid-phrase micro-pauses the speaker uses for punch.
- When a line is repeated within ~3–6s (false start / stuck word), **drop the first take**, keep the clean restart.
- Example: elongated “will” + “I promise you 20 people will reply” twice → cut `~143.0–146.03` so output hits the clean “And I promise… will reply out of the 50.”
