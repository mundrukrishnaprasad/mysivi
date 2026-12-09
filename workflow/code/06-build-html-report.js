// Render a printable HTML report and emit it as a binary file.
// Static markup is ASCII-only; punctuation uses HTML entities. This keeps the
// report stable even if n8n re-encodes the Code node source during import.

const report = $input.first().json;
const originals = $('Parse Extract').all().map((item) => item.json);
const byId = new Map(originals.map((ad) => [String(ad.ad_id), ad]));

const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const scoreClass = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 'gray';
  if (n >= 8) return 'good';
  if (n >= 6.5) return 'blue';
  if (n >= 5) return 'amber';
  return 'red';
};

const bar = (score) => {
  const pct = Math.max(0, Math.min(100, Number(score) * 10 || 0));
  return '<div class="track"><span style="width:' + pct + '%"></span></div>';
};

const ranking = Array.isArray(report.ranking) ? report.ranking : [];

const rows = ranking.length
  ? ranking.map((row, index) => {
      const ad = byId.get(String(row.id)) || {};
      const scores = row.scores || {};
      return '<tr>'
        + '<td class="rank">' + (index + 1) + '</td>'
        + '<td class="copy"><strong>' + esc(ad.page_name || row.page) + '</strong>'
        + '<div class="hook">' + esc(row.hook) + '</div></td>'
        + '<td class="cta">' + esc(row.cta || ad.cta) + '</td>'
        + '<td class="format">' + esc(ad.format || '') + '</td>'
        + '<td class="num">' + esc(scores.hook) + '</td>'
        + '<td class="num">' + esc(scores.offer) + '</td>'
        + '<td class="num">' + esc(scores.cta) + '</td>'
        + '<td class="num">' + esc(scores.clarity) + '</td>'
        + '<td class="num">' + esc(scores.emotion_format) + '</td>'
        + '<td class="total"><span class="lozenge ' + scoreClass(row.total) + '">'
        + esc(row.total) + '</span>' + bar(row.total) + '</td>'
        + '<td class="why">' + esc(row.why) + '</td>'
        + '</tr>';
    }).join('')
  : '<tr><td class="empty" colspan="11">No ads scored in this run.</td></tr>';

const totals = ranking
  .map((row) => Number(row.total))
  .filter((n) => Number.isFinite(n));
const average = totals.length
  ? (totals.reduce((sum, n) => sum + n, 0) / totals.length).toFixed(1)
  : '-';

const best = report.best_ad || {};
const bestAd = byId.get(String(best.id)) || {};
const evidence = (Array.isArray(best.evidence) ? best.evidence : [])
  .map((line) => '<li>' + esc(line) + '</li>')
  .join('');

const brand = esc((originals[0] || {}).page_name || report.winner || 'MySivi');
const sourceCount = originals.length || ranking.length;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const generated = (() => {
  const raw = String(report.generated_at || '');
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return raw ? esc(raw) : 'unknown';
  return m[3] + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] + ', ' + m[4] + ':' + m[5] + ' UTC';
})();

const rubric = [
  ['Hook', 30],
  ['Offer', 20],
  ['CTA', 20],
  ['Clarity', 15],
  ['Emotion / format', 15],
].map(([label, weight]) => '<div class="rubric-row">'
  + '<div class="rubric-top"><span>' + label + '</span><b>' + weight + '%</b></div>'
  + '<div class="track"><span style="width:' + Math.round((weight / 30) * 100) + '%"></span></div>'
  + '</div>').join('');

const html = [
  '<!doctype html>',
  '<html lang="en"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Ad Intelligence Report</title>',
  '<style>',
  '  :root {',
  '    --bg:#f7f8f9; --surface:#ffffff; --ink:#172b4d; --muted:#5e6c84;',
  '    --subtle:#7a869a; --line:#dfe1e6; --line-soft:#ebecf0; --accent:#0c66e4;',
  '    --accent-soft:#e9f2ff; --radius:12px;',
  '    --shadow:0 1px 1px rgba(9,30,66,.08), 0 0 1px rgba(9,30,66,.12);',
  '  }',
  '  * { box-sizing:border-box; }',
  '  html, body { margin:0; }',
  '  body { background:var(--bg); color:var(--ink); font-size:14px; line-height:1.5;',
  '    font-family:-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;',
  '    -webkit-font-smoothing:antialiased; }',
  '  .wrap { max-width:1240px; margin:0 auto; padding:36px 24px 48px; }',
  '  .topbar { display:flex; align-items:center; justify-content:space-between;',
  '    gap:16px; margin-bottom:36px; }',
  '  .brand { display:flex; align-items:center; gap:10px; }',
  '  .logo { width:30px; height:30px; border-radius:8px; color:#fff; font-weight:700;',
  '    font-size:13px; display:flex; align-items:center; justify-content:center;',
  '    background:linear-gradient(135deg,#0c66e4,#0747a6); }',
  '  .brand b { font-size:15px; }',
  '  .brand .dot { width:3px; height:3px; border-radius:50%; background:var(--subtle);',
  '    display:inline-block; margin:0 8px; vertical-align:middle; }',
  '  .brand span { color:var(--subtle); font-size:13px; }',
  '  .generated { color:var(--subtle); font-size:12px; text-align:right; }',
  '  .hero { margin-bottom:24px; }',
  '  .eyebrow { color:var(--accent); font-size:11px; font-weight:700;',
  '    letter-spacing:.08em; text-transform:uppercase; }',
  '  h1 { margin:6px 0 8px; font-size:32px; letter-spacing:-.02em; }',
  '  .lede { margin:0; color:var(--muted); font-size:14px; }',
  '  .lede .name { color:var(--ink); font-weight:600; }',
  '  .kpis { display:grid; grid-template-columns:repeat(3,minmax(0,1fr));',
  '    gap:16px; margin-bottom:24px; }',
  '  .tile { background:var(--surface); border:1px solid var(--line);',
  '    border-radius:var(--radius); padding:18px 20px; box-shadow:var(--shadow); }',
  '  .tile .label { color:var(--muted); font-size:11px; font-weight:600;',
  '    letter-spacing:.06em; text-transform:uppercase; }',
  '  .tile .value { margin-top:4px; font-size:30px; font-weight:700;',
  '    letter-spacing:-.02em; }',
  '  .tile .unit { color:var(--muted); font-size:14px; font-weight:600; margin-left:4px; }',
  '  .tile .hint { margin-top:2px; color:var(--subtle); font-size:12px; }',
  '  .grid { display:grid; grid-template-columns:1.6fr 1fr; gap:16px; margin-bottom:36px; }',
  '  .card { background:var(--surface); border:1px solid var(--line);',
  '    border-radius:var(--radius); padding:22px; box-shadow:var(--shadow); }',
  '  .card-head { display:flex; align-items:center; justify-content:space-between;',
  '    gap:12px; margin-bottom:14px; }',
  '  .badge { background:var(--accent); color:#fff; font-size:10px; font-weight:700;',
  '    letter-spacing:.08em; padding:4px 8px; border-radius:3px; text-transform:uppercase; }',
  '  .lozenge { display:inline-flex; align-items:center; border-radius:3px;',
  '    padding:3px 8px; font-size:12px; font-weight:700; font-variant-numeric:tabular-nums; }',
  '  .lozenge.good { background:#dcfff1; color:#216e4e; }',
  '  .lozenge.blue { background:var(--accent-soft); color:var(--accent); }',
  '  .lozenge.amber { background:#fff7d6; color:#7f5f01; }',
  '  .lozenge.red { background:#ffeceb; color:#ae2a19; }',
  '  .lozenge.gray { background:#f4f5f7; color:var(--muted); }',
  '  .winner h2 { margin:0 0 12px; font-size:20px; letter-spacing:-.01em; }',
  '  blockquote { margin:0 0 16px; padding:10px 14px; border-left:3px solid var(--accent);',
  '    background:#f7faff; border-radius:0 8px 8px 0; color:#253858; font-size:15px; }',
  '  .evidence { list-style:none; margin:0; padding:0; }',
  '  .evidence li { position:relative; padding-left:18px; margin:7px 0;',
  '    color:#42526e; font-size:13.5px; }',
  '  .evidence li::before { content:""; position:absolute; left:2px; top:8px;',
  '    width:6px; height:6px; border-radius:50%; background:var(--accent); }',
  '  .card h3 { margin:0 0 16px; font-size:14px; letter-spacing:-.01em; }',
  '  .rubric-row { margin-bottom:12px; }',
  '  .rubric-row:last-child { margin-bottom:0; }',
  '  .rubric-top { display:flex; justify-content:space-between; gap:12px;',
  '    margin-bottom:5px; color:#42526e; font-size:12.5px; }',
  '  .rubric-top b { color:var(--ink); font-variant-numeric:tabular-nums; }',
  '  .track { height:6px; background:var(--line-soft); border-radius:999px; overflow:hidden; }',
  '  .track span { display:block; height:100%; background:var(--accent); border-radius:999px; }',
  '  .note { margin:16px 0 0; padding-top:12px; border-top:1px solid #f0f1f3;',
  '    color:var(--subtle); font-size:12px; line-height:1.5; }',
  '  .section-head { display:flex; align-items:baseline; gap:10px; margin:0 0 12px; }',
  '  .section-head h2 { margin:0; font-size:18px; letter-spacing:-.01em; }',
  '  .count { background:var(--line-soft); color:var(--muted); font-size:11px;',
  '    font-weight:600; padding:2px 8px; border-radius:999px; }',
  '  .table-card { background:var(--surface); border:1px solid var(--line);',
  '    border-radius:var(--radius); box-shadow:var(--shadow); overflow-x:auto; }',
  '  table { width:100%; border-collapse:collapse; font-size:12.5px; }',
  '  thead th { background:#fafbfc; color:#6b778c; font-size:10.5px; font-weight:700;',
  '    letter-spacing:.06em; text-transform:uppercase; text-align:left;',
  '    padding:10px 10px; border-bottom:1px solid var(--line); white-space:nowrap; }',
  '  tbody td { padding:12px 10px; border-bottom:1px solid var(--line-soft);',
  '    vertical-align:top; color:#42526e; }',
  '  tbody tr:last-child td { border-bottom:0; }',
  '  tbody tr:hover td { background:#f7f8f9; }',
  '  .rank { width:34px; color:var(--subtle); font-weight:600;',
  '    font-variant-numeric:tabular-nums; }',
  '  .copy { min-width:190px; }',
  '  .copy strong { display:block; color:var(--ink); font-size:12.5px; }',
  '  .hook { margin-top:3px; color:var(--subtle); font-size:11.5px; line-height:1.45; }',
  '  .cta { max-width:190px; }',
  '  .format { color:var(--subtle); }',
  '  .num { width:44px; text-align:center; font-variant-numeric:tabular-nums; }',
  '  .total { width:92px; }',
  '  .total .track { margin-top:6px; }',
  '  .why { min-width:210px; max-width:300px; color:var(--muted); font-size:12px;',
  '    line-height:1.5; }',
  '  .empty { padding:28px; text-align:center; color:var(--subtle); }',
  '  .foot { display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px 16px;',
  '    margin-top:28px; padding-top:16px; border-top:1px solid var(--line);',
  '    color:var(--subtle); font-size:11.5px; }',
  '  @media (max-width:900px) {',
  '    .kpis { grid-template-columns:1fr 1fr; }',
  '    .grid { grid-template-columns:1fr; }',
  '  }',
  '  @media print {',
  '    body { background:#fff; }',
  '    .wrap { max-width:none; padding:0; }',
  '    .card, .tile, .table-card { box-shadow:none; }',
  '    .table-card { overflow:visible; }',
  '    tbody tr { break-inside:avoid; }',
  '  }',
  '</style></head><body><div class="wrap">',
  '<div class="topbar">',
  '<div class="brand"><div class="logo">M</div>',
  '<div><b>MySivi</b><span class="dot"></span><span>Ad Intelligence</span></div></div>',
  '<div class="generated">Generated ' + generated + '</div>',
  '</div>',
  '<header class="hero">',
  '<div class="eyebrow">Meta Ad Library &middot; deep dive</div>',
  '<h1>Ad Intelligence Report</h1>',
  '<p class="lede"><span class="name">' + brand + '</span> &middot; '
    + sourceCount + ' ads analyzed</p>',
  '</header>',
  '<section class="kpis">',
  '<div class="tile"><div class="label">Ads analyzed</div>',
  '<div class="value">' + sourceCount + '</div>',
  '<div class="hint">active creatives in this run</div></div>',
  '<div class="tile"><div class="label">Winning score</div>',
  '<div class="value">' + esc(best.total) + '<span class="unit">/ 10</span></div>',
  '<div class="hint">top ranked ad</div></div>',
  '<div class="tile"><div class="label">Average score</div>',
  '<div class="value">' + average + '<span class="unit">/ 10</span></div>',
  '<div class="hint">across all scored ads</div></div>',
  '</section>',
  '<section class="grid">',
  '<div class="card winner">',
  '<div class="card-head"><span class="badge">Best ad</span>',
  '<span class="lozenge ' + scoreClass(best.total) + '">' + esc(best.total) + ' / 10</span></div>',
  '<h2>' + esc(bestAd.page_name || best.page || '') + '</h2>',
  '<blockquote>' + esc(bestAd.hook || '') + '</blockquote>',
  '<ul class="evidence">' + evidence + '</ul>',
  '</div>',
  '<div class="card">',
  '<h3>Scoring rubric</h3>',
  rubric,
  '<p class="note">Scores reflect copy quality only. Brand size and ad spend are ignored.</p>',
  '</div>',
  '</section>',
  '<div class="section-head"><h2>Full ranking</h2>',
  '<span class="count">' + ranking.length + ' ads</span></div>',
  '<div class="table-card"><table><thead><tr>',
  '<th>#</th><th>Ad</th><th>CTA</th><th>Format</th>',
  '<th>Hook</th><th>Offer</th><th>CTA</th><th>Clarity</th><th>Emo</th>',
  '<th>Total</th><th>Analyst note</th>',
  '</tr></thead><tbody>' + rows + '</tbody></table></div>',
  '<footer class="foot">',
  '<span>Pipeline: Apify Meta Ad Library &rarr; n8n &rarr; Gemini &rarr; HTML report.</span>',
  '<span>Self-contained file &middot; no external assets</span>',
  '</footer>',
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
