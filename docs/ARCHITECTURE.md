# Architecture

## Flow

```
Manual Trigger
  → Config (brand, country, limit, Ad Library URL)
  → Apify Scrape (HTTP Request → run-sync-get-dataset-items)
  → Split & Clean (Code: normalize actor payload)
  → Build Extract Prompt (Code: one batched prompt)
  → Gemini Extract (Code node → generateContent, model fallback)
  → Parse Extract (Code: JSON parse + join back to ads)
  → Build Score Prompt (Code: rubric + extracted fields)
  → Gemini Score (Code node → generateContent, model fallback)
  → Parse Score (Code: JSON parse + timestamp)
  → Build HTML Report (Code: render + base64 binary)
  → Write Report File (Write Binary File → output/ad_report.html)
```

## Why two batched Gemini calls instead of one per ad

- Free-tier friendly: 2 requests per run instead of N (20+).
- Deterministic: one response schema, one parse, one retry path.
- Faster end-to-end (well under 2 minutes).
- Trade-off: very long ad copy is truncated (body capped at 800 chars in the
  normalizer, 300 chars in the extraction prompt). Acceptable for ad copy.

## Data contract

### Actor output → `Split & Clean`

The normalizer is defensive because Apify actor field names drift:

| Normalized field | Source candidates |
|---|---|
| `ad_id` | `ad_archive_id` / `adArchiveID` / `id` |
| `page_name` | `page_name` / `pageName` / `snapshot.page_name` |
| `title` | `snapshot.title` / `snapshot.link_title` |
| `body` | `snapshot.body.text` / `snapshot.body.markup` (HTML stripped) |
| `cta` | `snapshot.cta_text` / `cta_type` / `cta` |
| `link` | `snapshot.link_url` / `linkUrl` |
| `image_url` | `snapshot.images[0].original_image_url` / `resized_image_url` |
| `video_url` | `snapshot.videos[0].video_sd_url` / `video_hd_url` |

If a field is missing, it degrades to `""` — the pipeline never crashes on a
single malformed ad.

### Extraction output (Gemini #1)

```json
[
  {
    "id": "1234567890",
    "hook": "Still translating in your head before you speak?",
    "body": "Practice real conversations with an AI tutor...",
    "cta": "Start free today",
    "offer": "7-day free trial",
    "format": "video"
  }
]
```

### Scoring output (Gemini #2)

```json
{
  "ranking": [
    {
      "id": "1234567890",
      "page": "MySivi",
      "hook": "...",
      "cta": "...",
      "scores": { "hook": 9, "offer": 8, "cta": 8, "clarity": 9, "emotion_format": 7 },
      "total": 8.4,
      "why": "Names the exact hesitation (translating in your head) and offers a zero-risk trial."
    }
  ],
  "best_ad": {
    "id": "1234567890",
    "page": "MySivi",
    "total": 8.4,
    "evidence": [
      "Hook quotes the inner monologue of the target user",
      "Offer removes risk with a 7-day trial",
      "One CTA, one verb, repeated in the creative"
    ]
  }
}
```

## Node responsibilities

| Node | Type | Job |
|---|---|---|
| Manual Trigger | trigger | start a run by hand |
| Config | Set | brand, country, limit, Ad Library URL |
| Apify Scrape | HTTP Request | synchronous actor run, dataset items back |
| Split & Clean | Code | array → items, normalize, truncate |
| Build Extract Prompt | Code | batch all ads into one prompt |
| Gemini Extract | Code | `generateContent` + JSON mode, model fallback chain |
| Parse Extract | Code | tolerant JSON parse, re-join by id |
| Build Score Prompt | Code | rubric + compact ad payload |
| Gemini Score | Code | ranking + winner, same fallback chain |
| Parse Score | Code | tolerant parse + timestamp |
| Build HTML Report | Code | render report, emit base64 binary |
| Write Report File | Write Binary File | save `output/ad_report.html` |

## Failure modes

1. **Apify schema drift** — actor versions change input field names. The current
   actor uses `resultsLimit`; older docs/examples say `count`/`maxAds`.
   Mitigation: run once in the console or inspect the build schema with
   `scripts/inspect-actor.mjs`, and always cap runs with `maxTotalChargeUsd`.
2. **Invalid LLM JSON** — despite JSON mode, models occasionally wrap output.
   Mitigation: try/catch + regex extraction of the first JSON block.
3. **Ad Library blocks the request** — usually a bad URL or unsupported country.
   Mitigation: paste the exact URL that works in a browser.
4. **Binary write unsupported** — some local setups reject Code-node binaries.
   Mitigation: the HTML is also serializable as text from the report node.

## Cost model

| Item | Per run (20 ads) | Notes |
|---|---|---|
| Apify | ~$0.12 | $5.80 / 1,000 ads on free plan |
| Gemini | $0 | free tier; 2 requests |
| n8n | $0 | self-hosted |
| **Total** | **~$0.12** | free $5 covers ~40 runs/month |

Runs are capped with `maxTotalChargeUsd=0.5` and `timeout=300`. The harness also
pre-checks monthly usage and refuses to start when the free plan is blocked.
