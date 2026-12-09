// Build the scoring prompt: weighted rubric + compact ad payload.

const ads = $input.all().map((item) => item.json);

const payload = ads.map((ad) => ({
  id: ad.ad_id,
  page: ad.page_name,
  hook: ad.hook,
  body: ad.body,
  cta: ad.cta,
  offer: ad.offer,
  format: ad.format,
  running_since: ad.start_date,
}));

const prompt = [
  'You are a senior performance marketing strategist. Score every ad below from 0-10 on each dimension:',
  '- hook (weight 30): does the first line stop the scroll? specificity, curiosity, pain point',
  '- offer (weight 20): clarity and pull of the offer',
  '- cta (weight 20): strength and clarity of the call to action',
  '- clarity (weight 15): is the message instantly understandable',
  '- emotion_format (weight 15): emotional trigger + fit of format to message',
  '',
  'total = weighted sum (0-10, one decimal).',
  'Rank ads by total, highest first. Pick the single best ad and justify with 3 concrete evidence bullets (quote the copy).',
  'Judge copy quality only - ignore brand size and ad spend.',
  '',
  'Return ONLY JSON:',
  '{"ranking":[{"id":"","page":"","hook":"","cta":"","scores":{"hook":0,"offer":0,"cta":0,"clarity":0,"emotion_format":0},"total":0,"why":""}],"best_ad":{"id":"","page":"","total":0,"evidence":["","",""]}}',
  '',
  'ADS:',
  JSON.stringify(payload, null, 2),
].join('\n');

return [{ json: { prompt } }];
