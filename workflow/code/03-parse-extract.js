// Parse Gemini's extraction JSON (tolerant: handles code fences and stray prose),
// then re-join the extracted fields to the normalized ad records.

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    // fall through
  }
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) {
    throw new Error('Gemini did not return JSON: ' + text.slice(0, 300));
  }
  return JSON.parse(match[0]);
}

const body = $input.first().json;
const parts = (((body.candidates || [])[0] || {}).content || {}).parts || [];
const text = parts.map((part) => part.text || '').join('');
const parsed = parseJson(text);
const extracted = Array.isArray(parsed) ? parsed : (parsed.ads || []);

const originals = $('Split & Clean').all().map((item) => item.json);
const byId = new Map(extracted.map((entry) => [String(entry.id), entry]));

return originals.map((ad) => {
  const entry = byId.get(String(ad.ad_id)) || {};
  return {
    json: {
      ...ad,
      hook: entry.hook || '',
      body: entry.body || ad.body,
      cta: entry.cta || ad.cta,
      offer: entry.offer || null,
      format: entry.format || (ad.video_url ? 'video' : 'image'),
    },
  };
});
