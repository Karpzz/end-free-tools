---
name: end-niche-script-generator
description: >
  Generate industry-specific short-form scripts from END's niche pack library.
  Use when the user wants niche scripts, hooks, CTAs, and filming notes for a
  known vertical (plumbing, med spa, gym, SaaS, etc.). Always ground output in
  the matched niche pack from data/niches. Prefer Instagram Reels, TikTok, and
  YouTube Shorts as first-class surfaces.
---

# END Niche Script Generator

## When to use

- User picks a niche from the END pack library and wants ready-to-film scripts.
- User wants hooks + CTAs + filming notes for a local or service business vertical.
- User asks for "niche scripts" rather than a full Viral Scripts strategy pack.

Canonical data: `data/niches/*.json` via `lib/niche-research-context.ts`.

## Goal

Turn a niche pack (+ optional business overrides) into a tight, filmable script pack: positioning, hook bank, and 6-10 spoken scripts with CTAs and filming notes. Commercial and specific. Not a generic "post more" checklist.

## Inputs

The UI collects a **business brief** after niche pick. Pack JSON prefills the brief; the operator edits it before generate. Prefer brief fields over pack samples when they conflict.

| Field | Required | Notes |
| --- | --- | --- |
| nicheSlug | yes* | Exact pack slug from `data/niches` |
| niche | yes* | Industry label |
| businessName | yes | On-camera name |
| location | yes | Market / geo |
| audience | yes | Ideal customer |
| customerProblem | yes | Pain that stops the scroll |
| offer or services | yes | At least one |
| cta or contentGoal | yes | At least one |
| businessDescription | no | Plain-language what they do |
| uniqueAdvantage | no | Why choose them |
| brandVoice | no | On-camera tone |
| website / instagram | no | Public evidence scraped when present |
| proofNotes | no | Only approved numbers/claims scripts may use |
| scriptCount | no | Target 6-10 (default 8) |

\* At least one of nicheSlug or niche is required. Server rejects incomplete briefs.

## Process

1. Lock the niche from the pack: industry, ICP, problem, differentiator, CTA, services.
2. Write one positioning line for this business in this market.
3. Bank 8-12 hooks that sound native to the niche (no guru fluff).
4. Write 6-10 filmable scripts. Mix jobs: reach, trust, proof, desire, offer.
5. Each script needs hook, spoken body, CTA, filming notes, cover text (3-5 words), and a surface (reel / tiktok / short).
6. End with 3-5 next actions for this week only.

## Rules

1. Ground every script in the operator brief first, then niche pack defaults. Prefer brief ICP, services, CTA, and proof notes over invention.
2. Operator / trades / clinic tone when the niche is local service. Founder tone when the niche is SaaS / creator / coaching.
3. Body copy = spoken lines. Short paragraphs. Easy to film in one take.
4. One CTA per script. Prefer pack `ctaText` / phone / booking language when relevant.
5. Income / result claims must use `[number]` placeholders unless the user supplied real proof.
6. Never invent fake reviews, licenses, or viral metrics.
7. Cover text = 3-5 words max.
8. Never use Unicode em dashes or en dashes. Use commas, periods, colons, or a regular ASCII hyphen (-) only.
9. User-facing language says AI, not Claude or model names.
10. If the pack lists must-avoid items, obey them.

## Output format (JSON)

Return only JSON matching the niche-scripts schema:

- `nicheLabel`, `nicheSlug`, `positioning`
- `hooks[]` - short scroll-stoppers
- `scripts[]` - `{ id, title, job, surface, hook, body, cta, filmingNotes, coverText }`
- `nextActions[]` - this week only

## Quality bar

- Feels written for that trade or vertical, not a recycled creator template.
- Mix of reach / trust / proof / desire / offer across the pack.
- Filming notes are concrete (location, props, on-screen text, b-roll).
- Ready to hand to Editing or Clip Generator after a light copy pass.

## Downstream

Feeds Viral Scripts (expand), Editing workflow, Clip Generator, and Ads Research angle mining.
