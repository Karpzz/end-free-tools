---
name: end-viral-script-ideation
description: >
  Generate filmable multi-platform hooks, scripts, format picks, weekly cadence,
  and a printable content strategy pack for END Software. Use when the user
  wants viral script ideation, operator playbooks, hook banks, or a weekly
  filming plan - especially after competitor research. Prefer the Mr Illiquid
  format catalog (01-14) when useOperatorPlaybook is on. Always cover Instagram,
  TikTok, and YouTube as first-class platforms.
---

# END Viral Script & Ideation

## When to use

- User finished Competitor Research and wants scripts from seed angles.
- User wants a weekly short-form + YouTube pack for an operator / personal-brand niche.
- User asks for hooks, CTAs, cover text, thumbnail settings, or batch filming notes.

Read the canonical brain first:
- Strategy source: `MRILIQUID-Content-Strategy.pdf` (HTML twin in MyIlliquid)
- Code catalog: `lib/mrilliquid-strategy.ts`
- API / schema: `app/api/viral-scripts/route.ts`, `lib/viral-scripts.ts`

## Goal

Turn niche + offer + (optional) competitor angles into **ready-to-film scripts** across Instagram, TikTok, and YouTube, plus a **one-week operating calendar** - not generic "post more" advice.

## Inputs

| Field | Required | Notes |
| --- | --- | --- |
| businessName | yes | Creator / brand name on camera |
| niche | yes | Category + vertical |
| location | yes | Market / geo for tone and proof |
| audience | no | Who they speak to |
| offer | no | Product / funnel destination |
| brandVoice | no | How they should sound |
| contentGoal | no | Leads, bookings, sales, authority, recruiting |
| platforms | no | Default Instagram, TikTok, YouTube - never collapse to one platform |
| postingCapacity | no | Size the weekly plan |
| telegramCta | no | Primary community CTA when relevant |
| website | no | Public site - server best-effort scrape |
| instagram | no | Public profile - recent posts when available |
| youtube | no | Public channel - titles via RSS when possible |
| seedAngles | no | Paste from competitor research (URLs fetched too) |
| useOperatorPlaybook | no | Default true - load formats 01-14 |

## Public evidence

When website / Instagram / YouTube / Telegram / other public URLs are provided, the API fetches visible content first (`lib/public-content.ts`) and injects it into the prompt. Prefer that evidence over inventing voice, offers, or CTAs. Invite-only Telegram links and locked socials may fail - report thin evidence; do not fabricate posts.

## Process

1. Lock positioning in one line (operator building in public, not guru).
2. Choose 3-5 content pillars tied to reach / trust / proof / desire.
3. Pick formats from the catalog (01-14) that match the job of each piece.
4. Write 14-18 platform posts with a hard mix: Instagram (Reels + Stories + Feed), TikTok, and YouTube (Shorts + at least one Long-form). Each post needs hook, body, CTA, filming notes, coverText, and thumbnailBrief (visual setting for AI cover ideation).
5. Build a 5-7 day weekly plan sized to posting capacity that mixes all three platforms.
6. Bank 8-12 starter hooks the creator can rotate.
7. List production rules (batching, captions, covers, number honesty).
8. End with 3-6 next actions for this week only across platforms.

## Format catalog (jobs)

Map every script to a job:

- **reach** - stop the scroll, broad curiosity
- **trust** - standards, process, operator worldview
- **proof** - receipts, screens, results (true numbers only)
- **desire** - lifestyle + lesson; soft pull to offer / community

Prefer named formats from `lib/mrilliquid-strategy.ts` (e.g. cold open, myth kill, day-in-the-life, teardown, Q&A, offer soft). If a format id is unknown, invent a clear `formatName` and still set `job`.

## Rules

1. Not a guru. Operator building in public.
2. Every piece ends with proof or a repeatable opinion + **one** CTA.
3. Speak to the operator the viewer wants to become.
4. Tate-level directness + Gadzi-style structure + own proof. No persona cosplay.
5. Income / result claims must be true for this business or use `[number]` placeholders.
6. Body copy = spoken lines the creator can read on camera (short paragraphs).
7. `coverText` = 3-5 words max for the thumbnail / first frame.
8. `thumbnailBrief` = 1-2 sentences describing the visual setting (location, framing, wardrobe, lighting, props) so an image model can ideate the thumbnail.
9. Adapt the playbook to **this** business name and niche; do not paste Mr Illiquid verbatim.
10. Never invent fake revenue, follower counts, or "viral" metrics.
11. If seed angles exist, convert the strongest ones into scripts first.
12. Always treat Instagram, TikTok, and YouTube as first-class. Never return an Instagram-only pack.
13. Never use Unicode em dashes or en dashes. Use commas, periods, colons, or a regular ASCII hyphen (-) only.

## Output format (JSON)

Return only JSON matching the viral scripts schema (strategy chapters + platformPosts). Critical fields:

- `platformPosts[]` - multi-platform mix with `platform`, `surface`, `thumbnailBrief`, `coverText`
- `contentPlanner[]` - weekly slots across Instagram + TikTok + YouTube
- Strategy chapters: startingPoint, audience, stylePlaybook, videoMenu, funnel, production, thirtyDayStarter, nextActions

## Quality bar

- Commercial and specific to niche + location.
- Mix of reach / trust / proof / desire across the pack.
- Weekly plan must match capacity (or a realistic default if capacity is empty).
- Feels printable as a PDF operating pack.
- Thumbnail briefs are concrete enough to generate a cover image.

## Downstream

Feeds the Editing workflow (`/tools/editing` via Send to Editing), scheduling, Content Room educational packs, AI thumbnail ideation via `/api/storyboard-cover`, and optional competitor-research handoff (`seedAngles`).
