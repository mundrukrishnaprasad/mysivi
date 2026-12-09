// Parse the scoring JSON (tolerant) and stamp the report.

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    // fall through
  }
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error('Gemini did not return JSON: ' + text.slice(0, 300));
  }
  return JSON.parse(match[0]);
}

const body = $input.first().json;
const parts = (((body.candidates || [])[0] || {}).content || {}).parts || [];
const text = parts.map((part) => part.text || '').join('');
const report = parseJson(text);

report.ranking = Array.isArray(report.ranking) ? report.ranking : [];
report.generated_at = new Date().toISOString();
report.source_count = $('Split & Clean').all().length;

return [{ json: report }];
