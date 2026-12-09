// Build ONE batched extraction prompt for all ads (free-tier friendly).

const ads = $input.all().map((item) => item.json);

const payload = ads.map((ad) => ({
  id: ad.ad_id,
  page: ad.page_name,
  title: ad.title,
  body: ad.body,
  cta: ad.cta,
  media: ad.video_url ? 'video' : 'image',
}));

const prompt = [
  'You are a senior performance marketing analyst.',
  'For EACH ad below extract:',
  '- hook: the scroll-stopping first line (infer from title/body if needed, max 140 chars)',
  '- body: the core message, max 300 chars',
  '- cta: the call to action (button text or closing line)',
  '- offer: discount/guarantee/benefit mentioned, or null',
  '- format: "video", "image" or "carousel"',
  '',
  'Return ONLY a JSON array. Each element: {"id": string, "hook": string, "body": string, "cta": string, "offer": string|null, "format": string}.',
  'Do not invent facts. If a field is missing, use "".',
  '',
  'ADS:',
  JSON.stringify(payload, null, 2),
].join('\n');

return [{ json: { prompt } }];
