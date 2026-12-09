# Loom Script — 5 minutes

> Record in one take if possible. Show the real n8n canvas and a fresh run.
> Keep the terminal with `.env` out of frame.

## 0:00 — 0:25 · Hook

> "Meta Ad Library is free, but it tells you nothing about *why* an ad works.
> I built an n8n pipeline that scrapes active ads, extracts every hook and CTA
> with Gemini, scores them against a weighted rubric, and names the winner.
> One click, about twenty ads, under two minutes, inside free tiers."

## 0:25 — 1:10 · Architecture (n8n canvas)

Walk left to right, hover each node:

- Config — brand, country, limit, Ad Library URL
- Apify — official Facebook Ads Library Scraper, synchronous run
- Split & Clean — normalizes the messy payload
- Gemini extract — hook, body, CTA, offer, format as strict JSON
- Gemini score — weighted rubric, ranking, winner with evidence
- HTML report — printable, saved to `output/`

Mention: *two batched LLM calls, not one per ad — free-tier friendly.*

## 1:10 — 3:00 · Live run

1. Click **Execute workflow**.
2. Talk through the spinner: "Apify is scraping; it returns one item per ad."
3. Open **Split & Clean** output: point at normalized fields.
4. Open **Gemini Extract** output: show the JSON array, one object per ad.
5. Open **Gemini Score** output: scroll the ranking, then the `best_ad` block.

> "Notice the evidence bullets quote the actual copy — not generic advice."

## 3:00 — 4:00 · Report

Open `output/ad_report.html` in the browser.

- Winner card at the top: page, total score, evidence.
- Ranking table: per-dimension columns, total bar, analyst note.
- Print preview (Ctrl+P) to show it exports to PDF cleanly.

## 4:00 — 4:40 · Decisions & honesty

- Why a custom rubric instead of "rate this ad": weights force consistency.
- Why two calls instead of a loop: rate limits + deterministic parsing.
- Honest limitation: *v1 analyzes text and creative metadata; video frame
  analysis is the next milestone.*
- Cost: about twelve cents per run on Apify's free credit.

## 4:40 — 5:00 · Close

> "Repo is private, README has the full setup. Next: weekly monitoring and
> video creative analysis. If I extend it, the first add is change detection —
> which competitor launched or killed an ad this week."

## Do / Don't

- **Do** run it fresh on camera. No pre-baked output.
- **Do** keep it under five minutes (Loom free limit).
- **Don't** read the script word-for-word; keep it conversational.
- **Don't** show tokens, email, or `.env`.
