// Build the scoring prompt: weighted rubric + compact ad payload (copy + video creative).

const ads = $input.all().map((item) => item.json);

const payload = ads.map((ad) => ({
  id: ad.ad_id,
  page: ad.page_name,
  hook: ad.hook,
  body: ad.body,
  cta: ad.cta,
  offer: ad.offer,
  format: ad.format,
  creative_angle: ad.creative_angle || '',
  video_hook: ad.video_hook || '',
  visual_summary: ad.visual_summary || '',
  video_language: ad.video_language || '',
  running_since: ad.start_date,
}));

const prompt = [
  'You are a senior performance marketing strategist. Score every ad below from 0-10 on each dimension:',
  '- hook (weight 30): scroll-stopping strength of the opening line/visual (specificity, curiosity, pain point, pattern interrupt)',
  '- offer (weight 20): clarity, concreteness, and low-friction appeal of the offer',
  '- cta (weight 20): clarity and urgency of the call to action (button + spoken/copy CTA)',
  '- clarity (weight 15): instant comprehension of product + benefit on first view/read',
  '- emotion_format (weight 15): emotional hook, storytelling, and creative execution fit for the format/video',
  '',
  'Scoring rules:',
  '- total = (hook*0.30 + offer*0.20 + cta*0.20 + clarity*0.15 + emotion_format*0.15), rounded to 1 decimal.',
  '- When ads share similar caption text, use their distinct video_hook, creative_angle, and visual_summary to differentiate scores honestly (avoid identical tie scores unless creatives are truly identical).',
  '- Rank ads by total, highest first. Pick the single best ad and justify with 3 concrete evidence bullets quoting actual copy or video lines/visuals.',
  '- Judge creative & copy quality only - ignore brand size and ad spend.',
  '',
  'Return ONLY JSON:',
  '{"ranking":[{"id":"","page":"","hook":"","cta":"","scores":{"hook":0,"offer":0,"cta":0,"clarity":0,"emotion_format":0},"total":0,"why":""}],"best_ad":{"id":"","page":"","total":0,"evidence":["","",""]}}',
  '',
  'ADS:',
  JSON.stringify(payload, null, 2),
].join('\n');

return [{ json: { prompt } }];
