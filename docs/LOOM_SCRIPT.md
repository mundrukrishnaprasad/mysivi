# Loom Script — 5 minutes

> Record in one take if possible. Show the real n8n canvas, a real run/execution, and the final PDF/HTML report.
> Keep `.env` and API keys completely out of frame.

## Pre-flight checklist

- n8n running: `http://localhost:5678` returns 200 (`/healthz`).
- Workflow tab refreshed after importing `workflow/mysivi-ad-intel.n8n.json`; canvas shows the 16 nodes (13 pipeline nodes + 3 sticky notes).
- Report open: `output/ad_report.html` and exported `output/ad_report.pdf`.
- No `.env`, tokens, or error details with query strings visible on screen.

## Secret safety

- Never open `.env` or credentials while recording.
- Do not open raw HTTP request URL error popups (query strings contain tokens).

## 0:00 — 0:30 · Hook & Problem Insight

> "Meta Ad Library shows what ads are running, not *why* one creative beats another.
> When I scraped MySivi's active Indian ads, I noticed something important: all 20 ads were DCO video ads, and 11 of them shared the exact same Hindi text caption while running completely different video scripts!
> A text-only GPT wrapper would score all 11 identically. So I built an n8n workflow that scrapes the ads via Apify, feeds the actual `.mp4` videos into Google Gemini to hear the spoken hooks and CTAs, scores each creative on a weighted rubric, and exports a clean PDF report naming the winner."

## 0:30 — 1:30 · Architecture (n8n canvas)

Walk left to right on the n8n canvas:

- **Config** — exact MySivi Ad Library URL (`country=IN`, `active_status=active`, `keyword_exact_phrase`, sorted by `total_impressions` desc), limit 20.
- **Apify Scrape** — `apify~facebook-ads-scraper` capped at `maxTotalChargeUsd=0.5` (~$0.12/run).
- **Split & Clean** — normalizes Meta DCO `snapshot.cards[]` fields, filters `{{product.name}}` template placeholders, extracts real CTA buttons and SD video URLs.
- **Analyze Videos** — downloads SD `.mp4` creatives, deduplicates URLs, batches 2 videos per call to `gemini-3-flash-preview` (with automatic Flash fallbacks) to extract spoken hook, video pitch, spoken CTA, language, and visual summary.
- **Gemini Extract & Gemini Score** — combines copy + video insights into Hook, Body, CTA, Offer, Format, then scores against a 5-part weighted rubric (30/20/20/15/15).
- **Build HTML Report → Write Report File** — saves `output/ad_report.html`, then `npm run pdf` renders `output/ad_report.pdf`.

## 1:30 — 3:15 · Live Run / Execution Walkthrough

Click **Execute workflow** (or walk through **Executions → last successful run** if staying under Loom's 5-minute cap):

1. **Split & Clean** output: show normalized `ad_id`, `cta` (`"Install now"`), `video_url`, and clean DCO titles.
2. **Analyze Videos** output: show how Gemini extracted distinct `video_hook`, `video_body`, `video_cta`, `language`, and `visual_summary` from different videos even when captions matched.
3. **Parse Score** output: scroll the ranked list and `best_ad` object with 3 evidence bullets quoting actual spoken/copy lines.

## 3:15 — 4:25 · Final Report & PDF

Open `output/ad_report.pdf` (and `output/ad_report.html`):

- Top **Best Ad** card: Hook, Extracted Body, CTA, Offer, Video Creative summary, and 3 evidence bullets.
- **Full Ranking** table: Hook, Extracted Body, CTA & Offer, Format + Language, per-dimension scores, Total, and Analyst Note.

## 4:25 — 5:00 · Cost, Reliability & Next Steps

- **Cost**: ~$0.12 Apify credit per 20-ad run ($5/month free tier) + ₹0 n8n + free-tier Gemini Flash models with fallback chain + headless Edge/Chrome PDF export.
- **Honest trade-off**: caps inline video size at 10 MB per video (larger videos fall back gracefully to copy metadata; next upgrade is Gemini File API upload + weekly change detection for newly launched/paused ads).
