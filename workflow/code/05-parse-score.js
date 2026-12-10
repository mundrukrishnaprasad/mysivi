// Parse the scoring JSON (tolerant), normalize totals/order, and stamp the report.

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

const ranking = Array.isArray(report.ranking) ? report.ranking : [];
for (const row of ranking) {
  const s = row.scores || {};
  const computed =
    Number(s.hook || 0) * 0.3 +
    Number(s.offer || 0) * 0.2 +
    Number(s.cta || 0) * 0.2 +
    Number(s.clarity || 0) * 0.15 +
    Number(s.emotion_format || 0) * 0.15;
  if (Number.isFinite(computed) && (row.total == null || !Number.isFinite(Number(row.total)))) {
    row.total = Math.round(computed * 10) / 10;
  }
}
ranking.sort((a, b) => Number(b.total || 0) - Number(a.total || 0));

report.ranking = ranking;
if (!report.best_ad || !report.best_ad.id) {
  const top = ranking[0] || {};
  report.best_ad = {
    id: top.id || '',
    page: top.page || '',
    total: top.total || 0,
    evidence: (report.best_ad && report.best_ad.evidence) || [],
  };
}
report.generated_at = new Date().toISOString();
report.source_count = $('Split & Clean').all().length;

return [{ json: report }];
