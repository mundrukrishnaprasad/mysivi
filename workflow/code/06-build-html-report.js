// Render a printable HTML report and emit it as a binary file.

const report = $input.first().json;
const originals = $('Parse Extract').all().map((item) => item.json);
const byId = new Map(originals.map((ad) => [String(ad.ad_id), ad]));

const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const bar = (score) => {
  const pct = Math.max(0, Math.min(100, Number(score) * 10 || 0));
  return '<div class="bar"><span style="width:' + pct + '%"></span></div>';
};

const ranking = Array.isArray(report.ranking) ? report.ranking : [];

const rows = ranking.map((row, index) => {
  const ad = byId.get(String(row.id)) || {};
  const scores = row.scores || {};
  return '<tr>'
    + '<td class="rank">' + (index + 1) + '</td>'
    + '<td class="copy"><strong>' + esc(ad.page_name || row.page) + '</strong>'
    + '<div class="hook">' + esc(row.hook) + '</div></td>'
    + '<td>' + esc(row.cta || ad.cta) + '</td>'
    + '<td class="muted">' + esc(ad.format || '') + '</td>'
    + '<td class="num">' + esc(scores.hook) + '</td>'
    + '<td class="num">' + esc(scores.offer) + '</td>'
    + '<td class="num">' + esc(scores.cta) + '</td>'
    + '<td class="num">' + esc(scores.clarity) + '</td>'
    + '<td class="num">' + esc(scores.emotion_format) + '</td>'
    + '<td class="total"><span class="score">' + esc(row.total) + '</span>' + bar(row.total) + '</td>'
    + '<td class="why">' + esc(row.why) + '</td>'
    + '</tr>';
}).join('');

const best = report.best_ad || {};
const bestAd = byId.get(String(best.id)) || {};
const evidence = (Array.isArray(best.evidence) ? best.evidence : [])
  .map((line) => '<li>' + esc(line) + '</li>')
  .join('');

const brand = esc((originals[0] || {}).page_name || '');
const generated = esc(report.generated_at || '');

const html = [
  '<!doctype html>',
  '<html lang="en"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Ad Intelligence Report</title>',
  '<style>',
  '  :root { --ink:#111827; --muted:#6b7280; --line:#e5e7eb; --accent:#4f46e5; --soft:#f9fafb; }',
  '  * { box-sizing:border-box; }',
  '  body { margin:0; padding:48px 32px; font-family:"Segoe UI",system-ui,-apple-system,sans-serif; color:var(--ink); background:#fff; }',
  '  .wrap { max-width:1180px; margin:0 auto; }',
  '  header { border-bottom:3px solid var(--ink); padding-bottom:20px; margin-bottom:32px; }',
  '  h1 { margin:0 0 6px; font-size:30px; letter-spacing:-0.5px; }',
  '  .sub { color:var(--muted); font-size:14px; }',
  '  h2 { font-size:18px; margin:36px 0 12px; }',
  '  .card { border:1px solid var(--line); border-radius:12px; padding:22px; background:var(--soft); }',
  '  .grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }',
  '  .badge { display:inline-block; background:var(--accent); color:#fff; font-size:11px; font-weight:700; letter-spacing:.6px; padding:4px 10px; border-radius:999px; }',
  '  .winner { margin-top:12px; }',
  '  .winner h3 { margin:0 0 4px; font-size:17px; }',
  '  .winner .hookline { font-size:15px; margin:10px 0; font-style:italic; }',
  '  .winner ul { margin:8px 0 0 18px; padding:0; }',
  '  .winner li { margin:4px 0; font-size:14px; }',
  '  table { width:100%; border-collapse:collapse; font-size:13px; }',
  '  th { text-align:left; font-size:10px; text-transform:uppercase; letter-spacing:.5px; color:var(--muted); border-bottom:2px solid var(--line); padding:8px; white-space:nowrap; }',
  '  td { border-bottom:1px solid var(--line); padding:10px 8px; vertical-align:top; }',
  '  tr:nth-child(even) td { background:#fcfcfd; }',
  '  .rank { font-weight:700; color:var(--muted); width:28px; }',
  '  .copy { min-width:220px; }',
  '  .hook { color:var(--muted); margin-top:3px; font-size:12px; }',
  '  .num { text-align:center; width:48px; }',
  '  .total { width:104px; }',
  '  .score { font-weight:700; }',
  '  .bar { height:5px; background:#eef2ff; border-radius:999px; margin-top:5px; overflow:hidden; }',
  '  .bar span { display:block; height:100%; background:var(--accent); }',
  '  .why { color:#374151; min-width:200px; }',
  '  .muted { color:var(--muted); }',
  '  .foot { margin-top:40px; padding-top:16px; border-top:1px solid var(--line); color:var(--muted); font-size:12px; }',
  '  @media print { body { padding:20px; } .card { background:#fff; } tr { break-inside:avoid; } }',
  '</style></head><body><div class="wrap">',
  '<header><h1>Ad Intelligence Report</h1>',
  '<div class="sub">Meta Ad Library deep-dive · ' + brand + ' · generated ' + generated + '</div></header>',
  '<div class="grid">',
  '<div class="card"><span class="badge">BEST AD</span>',
  '<div class="winner">',
  '<h3>' + esc(bestAd.page_name || best.page || '') + ' — ' + esc(best.total) + '/10</h3>',
  '<div class="hookline">"' + esc(bestAd.hook || '') + '"</div>',
  '<ul>' + evidence + '</ul>',
  '</div></div>',
  '<div class="card"><h3 style="margin-top:0;font-size:15px">How scoring works</h3>',
  '<p class="sub" style="margin:0">Weighted rubric — hook 30% · offer 20% · CTA 20% · clarity 15% · emotion/format 15%. The model scores copy quality only; brand size and spend are ignored.</p></div>',
  '</div>',
  '<h2>Full ranking (' + ranking.length + ' ads)</h2>',
  '<table><thead><tr>',
  '<th>#</th><th>Ad</th><th>CTA</th><th>Format</th>',
  '<th>Hook</th><th>Offer</th><th>CTA</th><th>Clarity</th><th>Emo</th>',
  '<th>Total</th><th>Analyst note</th>',
  '</tr></thead><tbody>' + rows + '</tbody></table>',
  '<div class="foot">Pipeline: Apify Meta Ad Library scraper → n8n → Gemini extraction + scoring → HTML report. Runs inside free tiers.</div>',
  '</div></body></html>',
].join('\n');

const base64 = Buffer.from(html, 'utf8').toString('base64');

return [{
  json: {
    ads_analyzed: originals.length,
    winner: best.page || bestAd.page_name || '',
    winner_total: best.total || null,
  },
  binary: {
    data: {
      data: base64,
      mimeType: 'text/html',
      fileName: 'ad_report.html',
    },
  },
}];
