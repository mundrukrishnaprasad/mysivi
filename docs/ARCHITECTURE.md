# Architecture

## Flow

```
Manual Trigger
  → Config (brand, country, limit, exact MySivi Ad Library URL)
  → Apify Scrape (HTTP Request → run-sync-get-dataset-items + maxTotalChargeUsd=0.5)
  → Split & Clean (Code: normalize DCO cards[], camelCase/snake_case, filter {{...}} tags)
  → Analyze Videos (Code: download SD MP4s, deduplicate, batch 2/call via Gemini multimodal)
  → Build Extract Prompt (Code: merge ad copy + video spoken hook/body/CTA/visuals)
  → Gemini Extract (Code → generateContent JSON mode, automatic model fallback)
  → Parse Extract (Code: tolerant JSON parse + re-join onto Analyze Videos items)
  → Build Score Prompt (Code: weighted rubric + copy & video creative insights)
  → Gemini Score (Code → generateContent JSON mode, automatic model fallback)
  → Parse Score (Code: tolerant parse, compute/sort totals, stamp UTC timestamp)
  → Build HTML Report (Code: render winner + full ranking with hook/body/CTA + base64)
  → Write Report File (Write Binary File → output/ad_report.html)
```

## Key design choices

### 1. Multimodal video + copy analysis (not text-only)
MySivi's active Meta ads in India are Dynamic Creative Optimization (DCO) video ads (`snapshot.displayFormat === "DCO"`) where multiple distinct videos often share identical caption copy (`"MySivi Se Shuru Karo – Sirf ₹1 Mein"`). Without analyzing the videos, text-only scoring creates artificial multi-way ties and misses the real spoken hooks and CTAs.

- `Analyze Videos` downloads the SD `.mp4` (`snapshot.cards[0].videoSdUrl`), deduplicates identical URLs, and sends batches of up to **2 videos** (capped at 5 MB/batch, 10 MB/video) to `gemini-3-flash-preview` (with automatic fallback to `gemini-2.5-flash`, `gemini-3.1-flash-lite-preview`, `gemini-flash-lite-latest`).
- If a batch fails or a video is unreachable/mocked (`example.com` or `MYSIVI_SKIP_VIDEO=1`), it splits to single-video retries or gracefully degrades to copy-only without failing the workflow.

### 2. Free-tier rate-limit friendliness
- Video analysis batches 2 videos per request (~10 calls for 20 ads).
- Copy extraction and weighted scoring each run in **1 batched call** (2 calls total).
- Total ~12 Gemini requests per 20-ad run stay comfortably within free-tier RPM/RPD limits.

## Data contract

### Actor output → `Split & Clean`

| Normalized field | Source candidates |
|---|---|
| `ad_id` | `ad_archive_id` / `adArchiveID` / `adArchiveId` / `adId` / `id` |
| `ad_library_url` | `https://www.facebook.com/ads/library/?id=<ad_id>` |
| `page_name` | `page_name` / `pageName` / `snapshot.page_name` / `snapshot.pageName` |
| `start_date` | `startDateFormatted` / `start_date` / `startDate` → `YYYY-MM-DD` |
| `title` | `snapshot.title` / `link_title` → fallback `cards[0].title` (rejecting `{{...}}` tags) |
| `body` | `snapshot.body.text` / `markup` / `link_description` → fallback `cards[0].body` (HTML stripped) |
| `cta` | `snapshot.cta_text` / `ctaText` → fallback `cards[0].ctaText` / `ctaType` |
| `link` | `snapshot.link_url` / `linkUrl` → fallback `cards[0].linkUrl` |
| `image_url` | `snapshot.images[0]` → fallback `cards[0]` (`originalImageUrl`, `resizedImageUrl`, `videoPreviewImageUrl`) |
| `video_url` | `snapshot.videos[0]` → fallback `cards[0]` (`videoSdUrl` preferred, then `videoHdUrl`) |

### `Analyze Videos` enrichment

Each ad receives:
`video_analyzed`, `video_hook`, `video_body`, `video_cta`, `visual_summary`, `video_language`, `video_model`.

### Extraction & Scoring outputs

- **Extraction (`Gemini Extract`)**: `[{"id", "hook", "body", "cta", "offer", "format", "creative_angle"}]`
- **Scoring (`Gemini Score`)**: `{"ranking": [{"id", "page", "hook", "cta", "scores": {"hook", "offer", "cta", "clarity", "emotion_format"}, "total", "why"}], "best_ad": {"id", "page", "total", "evidence": [3 strings]}}`

## Node responsibilities

| Node | Type | Job |
|---|---|---|
| Manual Trigger | trigger | start a run by hand |
| Config | Set | brand, country, limit, exact Ad Library URL |
| Apify Scrape | HTTP Request | sync actor run (`maxTotalChargeUsd=0.5`, `timeout=300`) |
| Split & Clean | Code | array → items, DCO card + camelCase normalization |
| Analyze Videos | Code | download SD videos, Gemini multimodal extraction |
| Build Extract Prompt | Code | batch all ads (copy + video insights) into one prompt |
| Gemini Extract | Code | `generateContent` + JSON mode, model fallback chain |
| Parse Extract | Code | tolerant JSON parse, re-join onto `Analyze Videos` |
| Build Score Prompt | Code | weighted rubric + copy & video payload |
| Gemini Score | Code | ranking + best ad pick, same fallback chain |
| Parse Score | Code | tolerant parse, sort totals descending, UTC timestamp |
| Build HTML Report | Code | ASCII-safe HTML report with Hook, Body, CTA, video notes + base64 |
| Write Report File | Write Binary File | save `output/ad_report.html` |

## Cost model

| Item | Per run (20 ads) | Notes |
|---|---|---|
| Apify | ~$0.12 | $5.00/mo free credit; capped via `maxTotalChargeUsd=0.5` |
| Gemini | $0 | Free tier (~12 Flash requests for 20 video ads) |
| n8n + PDF | $0 | Self-hosted `npx n8n` + local Edge/Chrome `--print-to-pdf` |
