// Parse Gemini's extraction JSON (tolerant: handles code fences and stray prose),
// then re-join the extracted fields back onto the enriched ad records.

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

// Prefer Analyze Videos output so video_hook / visual_summary / video_language are preserved.
let originals;
try {
  originals = $('Analyze Videos').all().map((item) => item.json);
} catch (err) {
  originals = $('Split & Clean').all().map((item) => item.json);
}

const byId = new Map(extracted.map((entry) => [String(entry.id), entry]));

return originals.map((ad) => {
  const entry = byId.get(String(ad.ad_id)) || {};
  return {
    json: {
      ...ad,
      hook: entry.hook || ad.video_hook || ad.title || '',
      body: entry.body || ad.video_body || ad.body || '',
      cta: entry.cta || ad.video_cta || ad.cta || '',
      offer: entry.offer || null,
      format: entry.format || (ad.video_url ? 'video' : 'image'),
      creative_angle: entry.creative_angle || ad.visual_summary || '',
    },
  };
});
