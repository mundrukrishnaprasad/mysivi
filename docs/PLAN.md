# Build Plan — MySivi Ad Intelligence

## Goal

A repeatable pipeline that answers three questions about a brand's Meta ads:

1. What are they actually running right now?
2. Which ad is the strongest, and **why**?
3. What can we copy or beat?

## Scope

**In scope**
- Meta Ad Library scrape via Apify (active ads, country + keyword)
- Hook / body / CTA / offer / format extraction with Gemini
- Weighted scoring, ranking, winner selection with evidence
- Printable HTML report

**Out of scope (roadmap)**
- Video frame analysis (Gemini File API)
- Scheduled monitoring / change detection
- Automated PDF rendering (Gotenberg)
- Multi-brand comparison dashboards

---

## Milestones

### M1 — Foundations (Day 1)
- [ ] Apify account + token, Gemini key, n8n running locally
- [ ] One successful actor run in the Apify console (save the exact input JSON)
- [ ] Workflow imported, Config node filled with the real Ad Library URL

### M2 — End-to-end (Day 2)
- [ ] Full run: scrape → extract → score → report
- [ ] Prompt iteration v1 → v2 (record what changed and why)
- [ ] Report reviewed; winner reasoning checked by hand against the raw ads

### M3 — Polish & demo (Day 3)
- [ ] Loom recorded (see `LOOM_SCRIPT.md`)
- [ ] README + report print to PDF
- [ ] Repo clean: no secrets, no stray files

---

## Success criteria

- [ ] 15–20 ads processed in one run
- [ ] 100% valid JSON out of Gemini (parser falls back and retries)
- [ ] Winner ships with 3 evidence bullets that quote real ad copy
- [ ] Full run under 2 minutes
- [ ] Total cost under $0.20

---

## Scoring rubric

| Dimension | Weight | 9–10 looks like | 3–4 looks like |
|---|---|---|---|
| Hook | 30% | Names the exact pain in the first 8 words | Generic "transform your life" opener |
| Offer | 20% | Concrete promise: price, timeline, guarantee | Vague "learn faster" |
| CTA | 20% | Single verb, obvious next step | Multiple competing asks |
| Clarity | 15% | Understood in one read, no jargon | Requires reading twice |
| Emotion / format | 15% | Feeling matches the format and audience | Stock-photo energy |

Brand size and spend are explicitly ignored — this is a copy-quality score.

## What makes the output non-generic

- **Custom rubric with weights**, not "rate this ad 1-10".
- **Evidence quotes** — the winner section must cite actual lines from the ad.
- **Prompt iteration log** — v1 vs v2 shown side by side, with failure examples.
- **Real numbers** — cost per run, runtime, token usage, retry count.
- **Honest limitations** — text + thumbnail only in v1; video analysis is roadmap.
- **Own-category data** — run it on the brand itself (or direct competitors) so the
  analysis is actionable, not a random D2C sample.

---

## Risks & mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Apify actor input schema drift | Medium | Test in console first; copy exact input JSON |
| Ad Library URL blocked / empty | Low | Use country=IN + public search URL, verify in browser |
| Gemini returns invalid JSON | Medium | `responseMimeType: application/json` + regex fallback parser |
| Rate limits on free tier | Low | Batch prompts = 2 calls per run, not N |
| Report file write fails (Code-node binary) | Low | Manual fallback documented in README |
| Scope creep (video, scheduling) | High | Roadmap section; ship v1 first |

## Cost guardrails

- Apify: 20 ads ≈ **$0.12** (free $5/month ≈ 860 ads at $5.80/1k)
- Every run is started with `maxTotalChargeUsd=0.5` and `timeout=300`, so a bad
  actor input cannot silently scrape hundreds of ads and burn the credit
- The live harness checks monthly usage first and fails fast when the free plan
  is blocked
- Gemini: 2 requests/run, free tier covers dozens of development runs
- Keep `limit` ≤ 25 during development

---

## Demo checklist (before recording)

- [ ] `.env` not visible on screen
- [ ] Fresh run, not a cached result
- [ ] Report opens correctly in browser
- [ ] Loom under 5 minutes
- [ ] One honest limitation mentioned out loud
