# Motion patterns (ported)

## Prompt Cards beats

From Faryal's prompt-cards-reel plan format:

1. **Prompt in** — ~0.2s before "this" in "write this" (or the beat that introduces the ask).
2. **Type** — ~0.55–0.7s typewriter on a `prompt` card (high y, often behind-head if cutout exists).
3. **Result in** — ~0.05s before "get this" / the reveal word → `checklist` | `chips` | `steps` | `bars`.
4. **Out** — both leave ~0.4s before the next pair.
5. Result titles ≤ ~22 chars; items ≤ ~28 chars; 2–4 items.
6. Default accent `#5840DC` unless theme palette overrides.
7. **Follow card** — `cta` near the end; button flips to "Following" after ~0.85s on screen.

## Tier List beats

From Faryal's tier-list-reel:

1. Board in early (`tier` kind, y≈0.22, x=0.5).
2. `items` in speak order; `values` map to S=0 … F=5.
3. Chips stagger into rows as `fill` progresses; live card shows `?` then flips to the letter via `age`.
4. Close with `cta` after the last ranked item.

## Explainer panel

From Faryal's explainer-reel (SVG analogue — no half-frame crop):

1. Optional hook title first 1–2s.
2. `panel` drops over the upper third (title + TIP chip + bars or line chart + late badge).
3. Keep lower half clear for the face.
4. Chart draw time ≈ fill clock (~0.9s+); badge after ~70% fill.

## Safe zone (9:16 @ 1080×1920)

Adapted from tenfoldmarc layout:

- Keep critical type inside roughly top 220 → bottom ~1470.
- Never cover mouth/eyes with cards.
- Behind-head type: only the bottom ~25–30% of letters may tuck under the subject.
- Prompt cards: y ≈ 0.18–0.28. Result cards: y ≈ 0.32–0.55. Alternate x 0.2 / 0.8.
- Tier / panel: centred, high.

## Premium motion checklist (charlie947)

- One object morphs or fills — not a crossfade of two stickers.
- Hold long enough that a paused mid-frame still reads the point.
- Stagger rows/chips/letters; avoid everything arriving on the same frame.
- Leave a "ghost" of the start state when possible (progress bars / empty track).
- For Reels under VO: use the active ~1.4s of a longer loop, then hold (our dwell window).

## Captions — Engage (not boring karaoke)

Style north star: `public/style-refs/engage-captions.mp4` (Shaan / viashaan kinetic edit).

- **Drop** fillers (`um`, `uh`, `like`, …) from on-screen type — audio stays.
- **Stack**: lead phrase (clean sans) above + one oversized italic mix-font punch word (Didot/serif) on the climax noun/verb.
- **Emphasis cadence**: punch every ~2–4s; chunk windows should end on the punch word.
- **Motion**: soft scale pop on punch; pair with callouts / `focus` HUD / `marker` / `flip` — not yellow karaoke alone.
- **Safe zone**: keep stacks off Reels right-rail + bottom chrome; left/center preferred when avoiding UI.
- **Behind-head**: climax lines may sit `depth: "behind"` when a person is in frame.
- **Look defaults**: Engage template — soft shadow, lowercase, `sf` + `didot` mix.

## Cuts + SFX

- Silence gaps > ~0.38s become jump cuts on first render (engage snappy rhythm).
- Merge adjacent cuts; never leave keep windows under ~0.22s (avoids stutter).
- B-roll cutaways ~1.6–2.7s with ≥1.5s of speaker between — prefer `@mr.iliquid` local pack.
- Graphic starts get a short hit (pop / whoosh / tick / boom / ding / riser), capped ~10 per take.

## Zooms

Removed. Always empty. Do not schedule camera punches.

## BYQ / 21st / Aura clones (SVG ports)

React/GSAP gems cannot run inside ffmpeg — we clone **layout + motion clocks** into
`lib/edit-graphics.ts` / `lib/edit-hooks.ts`. Catalog: `lib/edit-graphic-templates.ts`.

| Template | Source | Kind | Timing cloned |
|---|---|---|---|
| Text Rotate | BYQ `text-rotate-01` | `rotate` | cycle 2.2s, char rise ~0.62s |
| Focus Frame | BYQ `focus-frame-text-01` | `focus` | DWELL 1.35s + TRAVEL 0.45s tour |
| Flip Word | BYQ `flip-word-reveal-01` | `flip` | FLIP 260ms, stagger 70ms, 3 tumbles |
| Type Wall | BYQ `kinetic-type-wall-01` | `wall` | alt-direction marquees, lime row |
| Glass Card | BYQ Algarve / Aura | `glass` | frosted card + accent fill |
| Marker | 21st `animbits/text-highlight` | `marker` | scaleX bar 0.6s ease |
| Hooks | same libraries | `hookTemplate` | bar / wordmark / focus / stack / badge / glass / ticker / poster |

Prefer clone kinds for kinetic type beats; keep data charts for spoken numbers/lists.

## Caption styles

- Captions look ≈ Hormozi karaoke (active word color).
- Motion look ≈ lower captions + denser MG above.
- Fix Whisper mishearings from niche keywords before locking text.


## Carousel beats

From Faryal carousel-reel (and `MyIlliquid/skills/carousel-reel`):

1. `prompt` in at "type this" — short `/command`, `items` = 1–2 attachment labels, top-right.
2. `cover` in at "for this carousel" — bold or polaroids template, top-left, ease-back pop.
3. Optional yellow `underline` for "FOR THIS CAROUSEL".
4. `cta` / `endcard` on "follow for more".

## Split-screen beats

From Faryal split-screen-reel:

1. One `split` panel per write/get pair (top half only, y≈0.32).
2. Command types at ~15 cps; AFTER card reveals mid-fill.
3. Hard cut between pairs (no overlap).
4. `endcard` then handle settle (~1.4s age for logo).
