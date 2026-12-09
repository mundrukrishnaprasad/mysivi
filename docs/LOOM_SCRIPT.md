# Loom Script — 5 minutes

> Record in one take if possible. Show the real n8n canvas and real results.
> Keep the terminal with `.env` out of frame.

## Pre-flight checklist

- n8n running: `http://localhost:5678` returns 200 (`/healthz`).
- Workflow tab refreshed after the last import; canvas shows the 15 nodes.
- Report tab open: `output/ad_report.html` (new clean design).
- GitHub repo tab open (private). No `.env`, tokens, or terminal visible.
- Browser zoom 110%, bookmarks bar hidden, Windows notifications off.
- Apify usage noted (about $0.47 of $5) so the cost line is accurate.

## Two recording modes

- **OBS Studio (recommended):** no time limit, free. Record the full live run,
  then speed up or cut the waiting in edit.
- **Loom free (5 min):** a full live run takes ~6-7 minutes, so do not wait on
  camera. Open **Executions -> last successful run** and walk through the node
  outputs, then the report. Mention the live run time honestly.

## Secret safety

- Never open `.env`, credentials, or the terminal while recording.
- Do not open failed executions or error details: request URLs can expose the
  API key in the query string.

## 0:00 — 0:25 · Hook

> "Meta Ad Library is free, but it tells you nothing about *why* an ad works.
> I built an n8n pipeline that scrapes active ads, extracts every hook and CTA
> with Gemini, scores them against a weighted rubric, and names the winner.
> One click, about twenty ads, a few minutes, inside free tiers."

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

**OBS (live):** click **Execute workflow**, then talk through the spinner:
"Apify is scraping; it returns one item per ad." Open node outputs as they turn green.

**Loom (5 min):** open **Executions -> last successful run** (timestamp + run ID
visible) and walk the same outputs without waiting:

1. **Split & Clean** output: point at normalized fields.
2. **Gemini Extract** output: show the JSON array, one object per ad.
3. **Gemini Score** output: scroll the ranking, then the `best_ad` block.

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
