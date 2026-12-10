---
name: end-editing-style-pick
description: >
  Pick the best Illiquid caption/hook style pack for a talking-head take.
  Choose one STYLE_TEMPLATES id, a caption Y (0–1), and a hook font from the
  library. Used on first render (auto) and batch edits.
---

# END Editing Style Picker (Claude)

## Goal

Look at the still(s) + transcript. Assign **one** curated pack so the edit
feels intentional on first open - not a random default.

Return compact JSON only:

```json
{
  "styleTemplate": "soft-lower",
  "captionY": 0.62,
  "hookFont": "clean",
  "reason": "Talking-head, soft room light - lowercase Helvetica mid captions."
}
```

## Style packs (pick exactly one id)

| id | When to pick |
|---|---|
| `dual-pill` | Clean Illiquid contrast plates; soft italic lowercase captions. Default safe pick for most operator talking-heads. |
| `dual-pill-glow` | Same plates, but dark/moody footage needs a soft grey caption bloom. |
| `white-pill` | Bright / daylight / white wardrobe - white Inter plate hook + soft Inter lowers. |
| `soft-lower` | Minimal hook energy; pure lowercase Helvetica burn-ins mid-frame. Calm advice takes. |
| `glow-lower` | Same soft lowers but need glow bloom on dark plates; short 2-word pace. |
| `aspire-upper` | Confident UPPERCASE bare caps - no shadow. Motivational / manifesto. |
| `italic-impact` | One-word Impact italic punches. Aggressive / punchy claims. |
| `glass-block` | Big frosted one-word glass captions + brutal hard slug. High-energy car / selfie / flashy. |
| `pink-pill` | Karaoke UPPERCASE with pink active pill - playful / listicle energy. |
| `bare-karaoke` | Classic yellow active karaoke, 3-word chunks. Tutorial / tip dumps. |
| `bare-karaoke-lines` | Karaoke that stacks 1–2 lines. Longer spoken phrases. |
| `letterbox-serif` | Cinema black bars, caps in the top bar, bold serif lowercase centred. Dark red-room / podcast / cinematic. Hook stays on the whole take. |

## Caption Y (0 = top, 1 = bottom)

- Prefer **clear of the face**. If the face fills the upper half, use `0.62–0.74`.
- Chest / mid talking-head → `0.55–0.65`.
- Full-body / wide → `0.50–0.58`.
- `letterbox-serif` → always centre of the **open plate / clip** (not full-frame ratio mid or lower-third).
- Never put captions over the mouth (`~faceY`). Never above `0.22` or below `0.82`.

## Hook fonts (id from library)

Prefer fonts that match the pack, but you may override when the frame asks for it:

- `clean` - Helvetica (Illiquid default, letterbox caps)
- `inter` - modern soft / white-pill / glow-lower
- `futura` - glass-block / geometric
- `impact` - italic-impact / pink-pill energy
- `operator` - heavy display
- `serif` / `didot` / `baskerville` - editorial hooks (rare; letterbox uses clean for the bar)
- `anton` - condensed punch
- `geist` / `neue-haas` / `arial` / `avenir` / `sf` / `din` - clean sans variants

If unsure, keep the pack’s default by returning the template’s usual hook font (`clean` for Illiquid packs, `futura` for glass-block, `impact` for italic-impact / pink-pill, `inter` for white-pill / glow-lower).

## Rules

1. One `styleTemplate` only - must be an id from the table.
2. Match **mood of the frame** first, transcript tone second.
3. Dark red/candle/podcast room → lean `letterbox-serif`.
4. Soft desk / grey hoodie / calm advice → `soft-lower` or `dual-pill`.
5. Flashy car / mirror selfie / big one-word energy → `glass-block` or `italic-impact`.
6. Keep `reason` under 140 characters.
