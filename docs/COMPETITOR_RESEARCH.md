# Competitor Research - Agent Brain & Product Blueprint

> Canonical spec for END Free Tools → Competitor Research.  
> Path: `/Users/karpz/Downloads/AstryxWebsites/END-FreeTools`  
> Live UI: `/tools/competitor-research` → `/tools/competitor-research/results`  
> Agents: read this before changing the research pipeline, schema, scrapers, or report.

---

## 1. Objective

Generate **original content strategy from proven market intelligence**, not generic AI ideas.

The system should:

1. **Discover** relevant competitors locally and internationally.
2. **Identify** the highest-performing content within the niche.
3. **Identify** videos that significantly outperform an account’s average.
4. **Analyse** hooks, topics, formats, and storytelling structures.
5. **Analyse** editing styles, video duration, pacing, and CTAs.
6. **Identify** recurring patterns across successful content.
7. **Identify** potential reasons behind each video’s performance.
8. **Store** successful content references in a searchable database.

Downstream: feed viral script / niche script / lander tools with *evidence-backed* briefs.

---

## 2. Current state vs target state

| Layer | Today (v0.1) | Target (v1+) |
| --- | --- | --- |
| Intake | 3-step onboarding (business, offer/ICP, content ops) + niche pack match | Same + CRM / Content Room profile |
| Discovery | LLM prior knowledge + `data/niches` pack context | Live discovery via search + platform APIs/scrapers |
| Performance | Not measured | Views, velocity, engagement vs account baseline |
| Creative analysis | Patterns, pillars, weekly plan, angles, filming notes | Hooks/formats/story beats grounded in ContentReference DB |
| Storage | `sessionStorage` report only | Searchable content intel DB (Postgres/Firestore) |
| Model | Claude Opus 5.5 + skill MD (`docs/skills/end-competitor-research-analyst`) | Multi-model: retrieval → Claude (analysis) → gen |
| Output | Editorial report UI + browser print PDF | Report + PDF + analytics + export to other tools |

v0.1 is a **credible strategy PDF generator** scaled by intake + niche packs. It is **not** yet market-intel ground truth.

---

## 3. Is Claude the best model for this?

**Short answer:** Claude is often **best for the analysis / reasoning layer**, but **not** as the only model in the stack.

| Job | Prefer | Why |
| --- | --- | --- |
| Long-context synthesis of many transcripts, comments, captions | **Claude Sonnet / Opus** | Strong instruction following, pattern extraction, less “generic marketer” sludge |
| Cheap structured extraction (tag hook type, duration bucket) | GPT-4o-mini / Haiku-class | Cost at volume |
| Vision (thumbnail, frame pacing, on-screen text) | Claude / GPT-4o vision | Frame → labels |
| Embedding search over stored clips | `text-embedding-3` / Voyage | Retrieval, not chat |
| Live tool-use orchestration (skill) | Claude + tools | Fits “Claude skill” workflow |

**Recommendation:** treat Claude as the **analyst** (skill brain). Keep scraping/APIs deterministic. Keep generation (scripts/landers) as a separate step that *consumes* Claude’s structured intel - do not ask one chat call to invent competitors without data.

---

## 4. System architecture (target)

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Form / CRM │────▶│  Discovery jobs  │────▶│  Content store  │
└─────────────┘     │  (search+APIs)   │     │  (searchable)   │
                    └────────┬─────────┘     └────────┬────────┘
                             │                        │
                             ▼                        ▼
                    ┌──────────────────┐     ┌─────────────────┐
                    │ Performance      │────▶│ Analyst (Claude │
                    │ normalizer       │     │  skill + schema)│
                    └──────────────────┘     └────────┬────────┘
                                                      │
                                                      ▼
                                             ┌─────────────────┐
                                             │ Report / PDF /  │
                                             │ Scripts / Landers│
                                             └─────────────────┘
```

### 4.1 Discovery

- **Local:** Google Maps / Places, local directories, “near me” social search, knownCompetitors from user.
- **International:** category leaders, paid social creatives libraries (where licensed), YouTube search by niche keywords.
- **Output entity:** `CompetitorAccount { platform, handle, url, geo, followerCount?, nicheTags[] }`

### 4.2 Ingestion (scraping / APIs) - yes, you need this

Without ingestion, the tool cannot meet the objective. Prefer **official APIs first**, scrapers as fallback with ToS/legal review.

| Source | Approach | Notes |
| --- | --- | --- |
| YouTube | Data API v3 | Search, videos.list, statistics - cleanest path |
| TikTok | Official Research / Marketing APIs if eligible; else Apify/Bright Data actors | Unofficial scrapers break often; rate-limit + proxy |
| Instagram | Meta Graph (Business accounts); else third-party actors | Personal scraping is fragile and ToS-heavy |
| X / LinkedIn | Official APIs where possible | Lower priority for short-form video intel |
| Websites | Firecrawl / Playwright | Landing pages, about, offers |

**Hard rules for agents:**

- Never claim scraped metrics unless stored with `source`, `fetchedAt`, `rawRef`.
- Respect robots/ToS; store provenance.
- Queue jobs (Inngest / BullMQ / Cloud Tasks); do not scrape inside a user HTTP request beyond ~30s.

### 4.3 Performance model

Per video/post:

- `views`, `likes`, `comments`, `shares`, `saves?`, `postedAt`, `durationSec`
- `accountAvgViews` (rolling 20–50 posts)
- `outperformScore = views / accountAvgViews` (flag ≥ 2.0× as “significant”)
- `velocity` = views / hours since post (for “rising”)

### 4.4 Creative analysis schema (analyst skill input/output)

```ts
type ContentReference = {
  id: string;
  competitorId: string;
  platform: "instagram" | "tiktok" | "youtube" | "x" | "linkedin";
  url: string;
  caption?: string;
  transcript?: string;
  metrics: { views: number; engagementRate?: number; outperformScore: number };
  creative: {
    hook: string;           // first 1–3s / first line
    topic: string;
    format: string;         // talking-head, b-roll, skit, listicle…
    storyStructure: string; // problem→agitate→solve, demo, POV…
    editingStyle: string[]; // jump cuts, captions, zooms…
    durationSec: number;
    pacing: "slow" | "medium" | "fast";
    cta: string;
    whyItWorked: string[];  // hypotheses grounded in metrics + creative
  };
  patterns?: string[];      // links to PatternCluster ids
};
```

### 4.5 Searchable database

Minimum tables/collections:

- `competitors`
- `content_refs` (indexed: niche, platform, outperformScore, topic, hook tokens)
- `pattern_clusters` (recurring patterns with supporting ref ids)
- `research_runs` (user form → job status → report snapshot)

Free-tool v1 can start with Postgres + pgvector or Firestore + embeddings.

---

## 5. Claude Skill contract

Use this as the skill prompt / `SKILL.md` body when orchestrating analysis.

### Skill name

`end-competitor-research-analyst`

### When to use

User (or pipeline) has a niche brief **and** a batch of `ContentReference` records (or asks to plan discovery). Produce structured intel for END Free Tools / END Software Content Room.

### Instructions for Claude

1. **Never invent metrics.** If data is missing, say so and list what to fetch next.
2. Prefer patterns supported by **≥3** outperformers or clear baseline deltas.
3. Separate **observation** (what appears in creative) from **hypothesis** (why it performed).
4. Output must be actionable for a content operator: hooks they can film this week.
5. Local vs international: label each competitor `geoScope: local | national | international`.
6. Reject generic advice (“post consistently”, “use trending audio”) unless tied to evidence in the batch.

### Required output sections

1. Executive brief - 2 short director-voice paragraphs (diagnosis → 30-day move); ban AI filler  
2. Competitor map (local + international)  
3. Top outperformers table  
4. Hook / topic / format / story pattern clusters  
5. Editing / duration / pacing / CTA patterns  
6. Why-it-worked hypotheses per top video  
7. Market gaps  
8. Recommended original angles (with funnel stage) - explicitly derived from patterns, not vibes  
9. Open questions / next scrape jobs  

### Tooling the skill may call (when wired)

- `search_competitors(niche, location)`
- `fetch_account_posts(platform, handle, limit)`
- `get_video_metrics(id)`
- `get_transcript(id)`
- `upsert_content_ref(record)`
- `query_content_db(filters)`
- `render_report(runId)`

---

## 6. Product UX (report)

Report must feel like an **operating artifact**, not a chat dump:

- Clear chapters with icons + sticky nav  
- KPI strip + charts (platform mix, funnel mix, outperform distribution when data exists)  
- **Open as PDF** (print stylesheet / PDF export)  
- Easy flow: Form → Agent ticks → Results page  
- CTAs into other free tools (scripts, landers) with prefilled context  

---

## 7. Implementation roadmap

### Phase A - Soft intel (now → near)

- Improve report UX (icons, charts from derived stats, PDF)  
- Competitor marks via favicon / initials (not video thumbs yet)  
- Expand JSON schema for richer angles  
- Persist runs optionally (userless localStorage / later auth)

### Images roadmap

| Asset | When | Source |
| --- | --- | --- |
| Favicon / brand mark | Now | Google favicon fallback + initials |
| Profile avatars | Phase B | Platform APIs |
| Video / Reel thumbnails | Phase B | YouTube thumbnails, TikTok/IG cover frames via ingest |
| Storyboard frames | Phase C | Sampled frames for edit/pace analysis |

### Phase B - Grounded discovery

- YouTube Data API competitor + video ingest  
- Store refs in DB  
- Claude analyst skill over real batches  
- Outperform scoring

### Phase C - Multi-platform + Content Room

- TikTok/IG via approved vendors  
- Pattern DB + search UI  
- One-click “generate script from pattern”  
- END Software OS handoff

---

## 8. Legal / ops notes

- Platform ToS + privacy; prefer APIs and licensed datasets.  
- Cache aggressively; don’t re-scrape on every form submit.  
- Attribute sources in the report when showing specific videos.  
- Rate limits, proxies, and job isolation for scrapers.

---

## 9. File map (repo)

| Path | Role |
| --- | --- |
| `app/tools/competitor-research/` | Form page |
| `app/tools/competitor-research/results/` | Report page |
| `app/api/competitor-research/route.ts` | v0 LLM brief API |
| `components/competitor-research-*.tsx` | UI |
| `lib/competitor-research.ts` | Types + session key |
| `docs/COMPETITOR_RESEARCH.md` | **This brain** |

Update this file when schema, scrapers, or skill contract change.
