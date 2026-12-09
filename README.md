# MySivi — Ad Intelligence Pipeline

> Personal project: an automated Meta Ad Library analyst.
> **Apify** scrapes the ads → **n8n** orchestrates → **Gemini** extracts hooks/CTAs and scores every ad → a clean HTML report names the winner.

No manual copy-paste. One click, ~20 ads analyzed end-to-end in under two minutes, inside free tiers.

---

## What it does

1. Pulls active ads for a brand / keyword from the Meta Ad Library (country + keyword configurable).
2. Normalizes the messy ad payload (snapshots, HTML markup, creative URLs) into a clean schema.
3. Extracts **hook**, **body**, **CTA**, **offer** and **format** from every ad with Gemini, in strict JSON.
4. Scores each ad against a weighted rubric (hook 30 · offer 20 · CTA 20 · clarity 15 · emotion/format 15).
5. Ranks everything, picks the single best ad, and writes a printable HTML report with evidence quotes.

```
Ad Library URL
      │
      ▼
┌─────────────┐    ┌─────────────┐    ┌──────────────────┐
│ Apify actor │───▶│  n8n: clean │───▶│ Gemini: extract  │
│ (scrape)    │    │  + normalize│    │ hook/body/CTA    │
└─────────────┘    └─────────────┘    └────────┬─────────┘
                                              │
                                    ┌─────────▼─────────┐
                                    │ Gemini: score +   │
                                    │ rank + winner     │
                                    └─────────┬─────────┘
                                              │
                                    ┌─────────▼─────────┐
                                    │ HTML report       │
                                    │ (print → PDF)     │
                                    └───────────────────┘
```

## Stack & cost

| Layer | Tool | Cost |
|---|---|---|
| Scraping | [Apify — Facebook Ads Library Scraper](https://apify.com/apify/facebook-ads-scraper) | Free plan: $5 credit/month (~860 ads) |
| Orchestration | n8n (self-hosted via `npx n8n`) | ₹0 |
| Extraction + scoring | Google Gemini (`gemini-3.8-flash`, with automatic fallbacks; configurable via `GEMINI_MODEL`) | Free tier |
| Report | HTML → browser print-to-PDF | ₹0 |
| Demo | Loom free | ₹0 |

A 20-ad run costs roughly **$0.12** of Apify credit and two batched Gemini requests.
Pro models have zero free-tier quota, so the pipeline defaults to the latest usable
Flash model and automatically falls back if it is rate-limited.

---

## Quickstart (Windows)

### 1. Prerequisites

- Node.js 20+ (`node -v`)
- Free [Apify account](https://console.apify.com/) → **Settings → API & Integrations** → copy token
- [Google AI Studio](https://aistudio.google.com/) → **Get API key**

### 2. Configure

```powershell
cd mysivi
Copy-Item .env.example .env
notepad .env      # paste APIFY_TOKEN and GEMINI_API_KEY
```

### 3. Start n8n

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup.ps1
```

`setup.ps1` loads `.env` into the session and starts n8n at http://localhost:5678.
Always start n8n through this script — otherwise `$env.APIFY_TOKEN` and `$env:GEMINI_API_KEY` will be empty inside the workflow.

### 4. Import & run

1. n8n → **Workflows → Import from File** → `workflow/mysivi-ad-intel.n8n.json`
2. Open **Config** node → set `brand`, `country`, `limit`, `adLibraryUrl`
3. Click **Execute workflow**
4. Report lands at `output/ad_report.html` → open it → **Ctrl+P → Save as PDF**

Prefer no UI? Run the same workflow file from the CLI (env loaded automatically):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/n8n-run.ps1
```

### 5. First-run sanity check (recommended)

Before trusting the pipeline, run the actor once in the Apify console with your Ad Library URL.
The actor's limit field is `resultsLimit`; caps belong on the run itself (`maxTotalChargeUsd`),
not just on the input. The live harness enforces both.

---

## Dry run without keys

The pipeline can be exercised offline before any API keys exist. It runs the
**real Code-node source** from the generated workflow against a fixture, with
Gemini replaced by a deterministic simulator:

```powershell
node scripts/mock-run.mjs
# → output/sample_report.html
```

This validates normalization, prompt construction, JSON parsing, scoring shape,
HTML rendering and the binary write path. It does **not** prove model quality —
swap in real keys and run the workflow in n8n for that.

When keys are added, verify them without spending Apify credits:

```powershell
node scripts/live-check.mjs
```

## Live run (local harness, real APIs)

Once keys are valid, exercise the exact same Code-node source against the real
Apify actor and real Gemini:

```powershell
node scripts/live-run.mjs
# → output/ad_report.html
```

The scraped dataset is cached to `output/last_dataset.json`. To regenerate the
report without paying Apify again (or when the dataset is locked), run
`node scripts/live-run.mjs --cache`. To continue an interrupted run, pass its id:
`node scripts/live-run.mjs <runId>`.

This costs ~$0.12 of Apify credit for 20 ads and two Gemini calls. Every run is
started with `maxTotalChargeUsd=0.5` and a 300s timeout, and the harness refuses
to start when the account's monthly credit is already exhausted.

## Repo layout

```
mysivi/
├─ workflow/
│  ├─ mysivi-ad-intel.n8n.json   # importable workflow (generated)
│  └─ code/                      # JS used by the Code nodes (source of truth)
├─ prompts/                      # reference copies of the LLM prompts
├─ tests/
│  └─ fixtures/ads.sample.json   # synthetic actor output for the dry run
├─ scripts/
│  ├─ build-workflow.mjs         # rebuilds the workflow JSON from code/
│  ├─ validate-workflow.mjs      # JSON + JS syntax checks
│  ├─ mock-run.mjs               # offline end-to-end dry run
│  ├─ live-run.mjs               # local harness against real Apify + Gemini
│  ├─ live-check.mjs             # validates Apify + Gemini keys from .env
│  ├─ lib/mock-gemini.mjs        # deterministic Gemini stand-in
│  └─ setup.ps1                  # loads .env and starts n8n
├─ docs/
│  ├─ PLAN.md                    # milestones, rubric, risks
│  ├─ ARCHITECTURE.md            # data contract, node map, failure modes
│  └─ LOOM_SCRIPT.md             # 5-minute demo script
├─ output/                       # generated reports (git-ignored)
├─ .env.example
└─ README.md
```

## Scoring rubric

| Dimension | Weight | What earns a high score |
|---|---|---|
| Hook | 30% | Specific pain point, curiosity gap, quotable first line |
| Offer | 20% | Clear, concrete, low-friction promise |
| CTA | 20% | Direct verb, obvious next step |
| Clarity | 15% | Message understood in one read |
| Emotion / format | 15% | Feeling matches the format (video vs static) |

Scores are copy-quality scores. Brand size and spend are explicitly ignored.

## Editing the workflow

The Code nodes live in `workflow/code/*.js`. After editing:

```powershell
node scripts/build-workflow.mjs     # regenerate the .json
node scripts/validate-workflow.mjs  # syntax check
```

Then re-import the JSON into n8n.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `$env.APIFY_TOKEN` empty / 401 | Start n8n via `scripts/setup.ps1`; check `.env` is named exactly `.env` |
| Apify returns `[]` | Ad Library URL blocked or wrong country; open the URL in a browser first, then paste that exact URL into Config |
| Apify sync call times out | Sync runs are capped at 300s. If the actor is slower, run `node scripts/live-run.mjs` (async polling) or start the actor in its console and use the dataset manually |
| Actor rejects body | The actor input field is `resultsLimit` (not `count`). Check the actor's build input schema with `node scripts/inspect-actor.mjs` |
| Apify run stalls (no progress in logs) | Meta-side stall. Retry once; if it persists, switch actors with `APIFY_ACTOR=<user~actor>` in `.env` and check the new actor's log |
| Apify account blocked | Free plan stops all services once monthly usage hits $5; data stays locked until the cycle resets. Create a fresh account or upgrade |
| `Gemini did not return JSON` | Inspect the raw response in the node output; confirm `responseMimeType: application/json` and retry |
| Write Binary File fails | Fallback: the HTML is also present in the report node output as a string — copy it into `output/ad_report.html` manually |
| Rate limited | Keep `limit` ≤ 25; the pipeline uses 2 Gemini calls per run, not one per ad |

## Roadmap

- [ ] Video creative analysis via Gemini File API (frame sampling for top 3 ads)
- [ ] Scheduled weekly runs + change detection (new ads, stopped ads)
- [ ] Google Sheets sink for historical tracking
- [ ] Automated PDF via Gotenberg in Docker
- [ ] Brand-vs-brand comparison mode

## Status

Personal side project, actively maintained. Not affiliated with Meta or MySivi.
