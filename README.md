# MySivi — Ad Intelligence Pipeline

> Automated Meta Ad Library analyst: **Apify** scrapes active ads → **n8n** normalizes DCO payloads → **Gemini** analyzes both the video creatives and ad copy → a printable HTML/PDF report ranks every ad and names the winner.

No manual copy-paste. One click, ~20 ads (including video hooks, spoken pitches, and CTAs) analyzed end-to-end inside free tiers.

---

## What it does

1. Pulls active ads for the target Meta Ad Library URL (`MySivi`, India, `keyword_exact_phrase`, sorted by `total_impressions` desc).
2. Normalizes Apify's DCO (`snapshot.cards[]` + camelCase + snake_case) payloads, filters unresolved `{{product.name}}` tags, and resolves real CTA buttons and `.mp4` creative URLs.
3. Analyzes every downloadable video creative via **Gemini multimodal** (`gemini-2.5-flash` with fallbacks) to capture spoken hooks, video pitch/body, spoken/on-screen CTAs, visual style, and language.
4. Synthesizes **hook**, **body**, **CTA**, **offer**, **format**, and **creative_angle** for each ad in strict JSON.
5. Scores each ad against a weighted rubric (hook 30 · offer 20 · CTA 20 · clarity 15 · emotion/format 15), differentiates repeated-caption DCO ads by their actual videos, picks the single best ad with evidence, and writes a printable HTML report + PDF.

```
Ad Library URL (MySivi · IN · active · exact phrase · top impressions)
      │
      ▼
┌─────────────┐    ┌─────────────────┐    ┌────────────────────────┐
│ Apify actor │───▶│ n8n: normalize  │───▶│ Gemini: analyze videos │
│ (scrape)    │    │ DCO cards + CTA │    │ (audio + visual hooks) │
└─────────────┘    └─────────────────┘    └───────────┬────────────┘
                                                      │
                                          ┌───────────▼────────────┐
                                          │ Gemini: extract        │
                                          │ hook / body / CTA      │
                                          └───────────┬────────────┘
                                                      │
                                          ┌───────────▼────────────┐
                                          │ Gemini: score + rank   │
                                          │ + pick best ad         │
                                          └───────────┬────────────┘
                                                      │
                                          ┌───────────▼────────────┐
                                          │ HTML report → PDF      │
                                          │ (output/ad_report.pdf) │
                                          └────────────────────────┘
```

## Stack & cost

| Layer | Tool | Cost |
|---|---|---|
| Scraping | [Apify — Facebook Ads Library Scraper](https://apify.com/apify/facebook-ads-scraper) | Free plan: $5 credit/month (~$0.12 per 20-ad run) |
| Orchestration | n8n (self-hosted via `npx n8n`) | ₹0 |
| Video analysis | Google Gemini (`gemini-3-flash-preview`, fallback `gemini-2.5-flash`, `gemini-3.1-flash-lite-preview`) | Free tier |
| Extraction + scoring | Google Gemini (`gemini-3-flash-preview`, fallback `gemini-2.5-flash`, `gemini-3.1-flash-lite-preview`) | Free tier |
| Report & PDF | Self-contained HTML → headless Chrome/Edge PDF (`npm run pdf`) or `Ctrl+P` | ₹0 |
| Demo | Loom free | ₹0 |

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

Verify keys and model access without spending Apify credits:

```powershell
npm run keys:check
node scripts/test-models.mjs
```

### 3. Start n8n & run workflow

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup.ps1
```

`setup.ps1` loads `.env` into the session and starts n8n at http://localhost:5678.
Always start n8n through this script — otherwise `$env.APIFY_TOKEN` and `$env.GEMINI_API_KEY` will be empty inside the workflow.

1. n8n → **Workflows → Import from File** → `workflow/mysivi-ad-intel.n8n.json`
2. Open **Config** node to review or adjust `brand`, `country`, `limit`, `adLibraryUrl`
3. Click **Execute workflow**
4. Report lands at `output/ad_report.html` → export to PDF:

```powershell
npm run pdf
# → output/ad_report.pdf
```

Prefer running the workflow file directly from the n8n CLI (env loaded automatically):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/n8n-run.ps1 -Reimport
npm run pdf
```

---

## Dry run without keys

Exercise the **real Code-node source** from the generated workflow against a synthetic fixture, with Gemini simulated locally (`MYSIVI_SKIP_VIDEO=1`):

```powershell
npm run mock
# → output/sample_report.html
```

## Live run (local harness, real APIs)

Run the exact same Code-node JS against real Apify + real Gemini (including video downloads & multimodal analysis):

```powershell
npm run live
# → output/ad_report.html
npm run pdf
# → output/ad_report.pdf
```

The scraped dataset is cached to `output/last_dataset.json`. To re-analyze videos and regenerate the report without paying Apify again:

```powershell
node scripts/live-run.mjs --cache
npm run pdf
```

To continue an interrupted Apify run, pass its id: `node scripts/live-run.mjs <runId>`.
Every Apify run is guarded with `maxTotalChargeUsd=0.5` and `timeout=300`, and refuses to start when monthly credit is exhausted.

## Repo layout

```
mysivi/
├─ workflow/
│  ├─ mysivi-ad-intel.n8n.json   # importable 16-node workflow (generated)
│  └─ code/                      # JS source of truth for all Code nodes
├─ prompts/                      # reference copies of extract & score prompts
├─ tests/
│  └─ fixtures/ads.sample.json   # synthetic actor output for offline dry run
├─ scripts/
│  ├─ build-workflow.mjs         # rebuilds workflow JSON from code/
│  ├─ validate-workflow.mjs      # JSON + JS syntax + connection checks
│  ├─ mock-run.mjs               # offline end-to-end dry run
│  ├─ live-run.mjs               # local harness against real Apify + Gemini
│  ├─ export-pdf.mjs             # headless Edge/Chrome HTML → PDF renderer
│  ├─ live-check.mjs             # validates Apify + Gemini keys from .env
│  ├─ test-models.mjs            # probes free-tier Gemini model availability
│  ├─ n8n-run.ps1                # imports and executes workflow via n8n CLI
│  └─ setup.ps1                  # loads .env and starts n8n
├─ docs/
│  ├─ PLAN.md                    # milestones, rubric, cost guardrails
│  ├─ ARCHITECTURE.md            # data contract, node map, failure modes
│  └─ LOOM_SCRIPT.md             # 5-minute demo recording guide
├─ output/                       # generated HTML/PDF reports & dataset cache
├─ .env.example
└─ README.md
```

## Scoring rubric

| Dimension | Weight | What earns a high score |
|---|---|---|
| Hook | 30% | Scroll-stopping opening line/visual, curiosity gap, specific pain point |
| Offer | 20% | Clear, concrete, low-friction promise (e.g., ₹1 trial) |
| CTA | 20% | Direct verb, obvious next step across button & video |
| Clarity | 15% | Product and value proposition understood in one watch/read |
| Emotion / format | 15% | Storytelling, cultural/language fit, visual execution |

Scores evaluate creative and copy quality only — brand size and spend are ignored.

## Editing the workflow

The Code nodes live in `workflow/code/*.js`. After editing:

```powershell
npm run workflow:build     # regenerate workflow/mysivi-ad-intel.n8n.json
npm run workflow:validate  # syntax & connection checks
```

Then re-import the JSON into n8n (or run `scripts/n8n-run.ps1 -Reimport`).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `$env.APIFY_TOKEN` empty / 401 | Start n8n via `scripts/setup.ps1` or `scripts/n8n-run.ps1`; check `.env` |
| Apify returns `[]` | Ad Library URL blocked or wrong country; verify URL in browser first |
| Apify sync call times out | Sync runs cap at 300s; use `node scripts/live-run.mjs` (async polling) if slower |
| `429` or model unavailable | Run `node scripts/test-models.mjs` and set working Flash models in `.env` |
| Video download skipped | Videos > 10 MB inline limit or unreachable URLs degrade gracefully to copy-only |
| `npm run pdf` missing browser | Open `output/ad_report.html` in any browser → **Ctrl+P → Save as PDF** |

## Roadmap

- [ ] Scheduled weekly runs + change detection (new ads, stopped ads)
- [ ] Google Sheets sink for historical tracking
- [ ] Gemini File API upload fallback for videos larger than 10 MB
- [ ] Brand-vs-brand comparison mode
