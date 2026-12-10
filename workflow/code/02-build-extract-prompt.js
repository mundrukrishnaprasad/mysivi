// Build ONE batched extraction prompt combining ad copy + video creative insights.

const ads = $input.all().map((item) => item.json);

const payload = ads.map((ad) => ({
  id: ad.ad_id,
  page: ad.page_name,
  title: ad.title,
  body: ad.body,
  button_cta: ad.cta,
  media: ad.video_url ? 'video' : ad.card_count > 1 ? 'carousel' : 'image',
  video_analyzed: Boolean(ad.video_analyzed),
  video_spoken_hook: ad.video_hook || '',
  video_body: ad.video_body || '',
  video_cta: ad.video_cta || '',
  visual_summary: ad.visual_summary || '',
  video_language: ad.video_language || '',
}));

const prompt = [
  'You are a senior performance marketing analyst.',
  'For EACH ad below, synthesize the ad copy AND video creative details (when video_analyzed=true) to extract:',
  '- hook: the scroll-stopping hook. When video_spoken_hook is present and distinct from a generic title, combine or lead with the video spoken/on-screen hook (max 160 chars)',
  '- body: the core message / story / value proposition from the video + ad copy (max 320 chars)',
  '- cta: clear call to action combining button_cta and any specific video_cta/copy CTA (max 120 chars)',
  '- offer: concrete discount, trial, price, or guarantee mentioned (e.g. "Rs 1 trial"), or null',
  '- format: "video", "image" or "carousel" (use "video" whenever media="video")',
  '- creative_angle: concise 4-8 word label of the creative concept/language (e.g. "Parents phone-call skit (Hindi)")',
  '',
  'Return ONLY a JSON array. Each element: {"id": string, "hook": string, "body": string, "cta": string, "offer": string|null, "format": string, "creative_angle": string}.',
  'Do not invent facts. Never output placeholder tags like {{product.name}} if real copy or video content exists.',
  '',
  'ADS:',
  JSON.stringify(payload, null, 2),
].join('\n');

return [{ json: { prompt } }];
