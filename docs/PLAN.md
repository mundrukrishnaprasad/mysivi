# Build Plan — MySivi Ad Intelligence

## Goal

A repeatable, zero-cost pipeline that answers three questions about MySivi's active Meta ads:

1. What are they actually running right now (copy + video creatives)?
2. What is the **hook**, **body**, and **CTA** of each ad?
3. Which ad is the **best ad** in the list, and **why**?

## Scope

**In scope**
- Meta Ad Library scrape via Apify using the exact target URL (`MySivi`, `country=IN`, `active_status=active`, `keyword_exact_phrase`, sorted by `total_impressions` desc)
- DCO (`snapshot.cards[]`) & camelCase payload normalization
- Multimodal video creative analysis via Google Gemini (`gemini-3-flash-preview` + fallbacks)
- Unified extraction (hook, body, CTA, offer, format, creative angle) and weighted scoring
- Printable HTML report + headless Edge/Chrome PDF export (`output/ad_report.pdf`)

**Future roadmap**
- Scheduled weekly monitoring + change detection (new/paused ads)
- Google Sheets historical tracking sink
- Gemini File API upload fallback for videos > 10 MB

---

## Milestones

### M1 — Foundations
- [x] Apify token + Gemini API key configured and verified (`npm run keys:check`)
- [x] n8n workflow built and validated (`npm run workflow:build`, `npm run workflow:validate`)
- [x] Exact target Ad Library URL configured in `Config` node

### M2 — End-to-end accuracy
- [x] DCO `cards[]` & `{{...}}` template fixes in `Split & Clean`
- [x] Gemini multimodal video analysis integrated into workflow + `live-run.mjs`
- [x] Extracted `body`, `hook`, `CTA`, and video insights rendered in HTML & PDF report
- [x] Real run verified end-to-end + winner checked against scraped video creatives

### M3 — Deliverables & demo
- [x] Export final `output/ad_report.pdf`
- [x] Import and run in n8n (verified via `scripts/n8n-run.ps1`)
- [ ] Record Loom video walkthrough (see `LOOM_SCRIPT.md`)

---

## Scoring rubric

| Dimension | Weight | 9–10 looks like | 3–4 looks like |
|---|---|---|---|
| Hook | 30% | Relatable spoken/visual pattern interrupt in first 3 seconds | Generic opener or unresolved tag |
| Offer | 20% | Concrete promise: ₹1 trial, timeline, clear outcome | Vague "learn faster" |
| CTA | 20% | Single clear action aligned across button & spoken close | Missing or passive CTA |
| Clarity | 15% | Understood in one watch/read | Cluttered or confusing pitch |
| Emotion / format | 15% | Native storytelling/skit/visual metaphor fitting the audience | Flat stock creative |

Brand size and spend are ignored — scoring evaluates creative & copy quality only.
