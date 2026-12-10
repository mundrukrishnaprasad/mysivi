// Render a colorful, print-exact HTML report (hook, body, CTA, video insights, ranking, winner)
// with plain inline SVG icons and zero emojis, emitting it as a binary file.
// Static markup is ASCII-only; punctuation uses HTML entities for n8n import safety.

const report = $input.first().json;
const originals = $('Parse Extract').all().map((item) => item.json);
const byId = new Map(originals.map((ad) => [String(ad.ad_id), ad]));

const stripEmojis = (value) =>
  String(value == null ? '' : value)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

const esc = (value) =>
  stripEmojis(value)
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

const bar = (score, cls) => {
  const pct = Math.max(0, Math.min(100, Number(score) * 10 || 0));
  return '<div class="track"><span class="' + cls + '" style="width:' + pct + '%"></span></div>';
};

// Plain monochrome inline SVG icons (no emojis)
const svg = (paths, size = 15, cls = 'ico') =>
  '<svg class="' + cls + '" width="' + size + '" height="' + size
  + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"'
  + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + paths + '</svg>';

const ICONS = {
  brand: svg('<path d="M3 3v18h18"/><path d="M7 14l4-4 4 3 5-6"/>', 17, 'ico'),
  layers: svg('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>', 17, 'ico'),
  award: svg('<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>', 17, 'ico'),
  chart: svg('<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>', 17, 'ico'),
  sliders: svg('<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>', 15, 'ico'),
  video: svg('<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>', 13, 'ico'),
  check: svg('<polyline points="20 6 9 17 4 12"/>', 13, 'ico'),
  link: svg('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>', 11, 'ico'),
  table: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>', 16, 'ico'),
};

const ranking = Array.isArray(report.ranking) ? report.ranking : [];
const videoAnalyzedCount = originals.filter((ad) => ad.video_analyzed).length;

const rows = ranking.length
  ? ranking.map((row, index) => {
      const ad = byId.get(String(row.id)) || {};
      const scores = row.scores || {};
      const cls = scoreClass(row.total);
      const rankCls = index === 0 ? 'rank r1' : index === 1 ? 'rank r2' : index === 2 ? 'rank r3' : 'rank';
      const formatLabel = '<span class="fmt-pill">' + ICONS.video + '<span>' + esc(ad.format || 'video') + '</span></span>'
        + (ad.video_language ? '<div class="subpill">' + esc(ad.video_language) + '</div>' : '');
      const idLink = ad.ad_library_url
        ? '<a class="adid" href="' + esc(ad.ad_library_url) + '" target="_blank" rel="noopener">ID ' + esc(ad.ad_id) + ' ' + ICONS.link + '</a>'
        : '<span class="adid">ID ' + esc(row.id) + '</span>';
      const angle = ad.creative_angle
        ? '<div class="angle">' + esc(ad.creative_angle) + '</div>'
        : '';
      const offerTag = ad.offer
        ? '<div class="offer-tag">' + esc(ad.offer) + '</div>'
        : '';
      const visualNote = ad.visual_summary && ad.visual_summary !== ad.creative_angle
        ? '<div class="visual-note">' + esc(ad.visual_summary) + '</div>'
        : '';
      return '<tr>'
        + '<td class="' + rankCls + '"><span>' + (index + 1) + '</span></td>'
        + '<td class="copy"><strong>' + esc(ad.page_name || row.page) + '</strong>'
        + '<div class="meta-line">' + idLink + (ad.start_date ? ' &middot; ' + esc(ad.start_date) : '') + '</div>'
        + angle
        + '<div class="hook">' + esc(row.hook || ad.hook) + '</div></td>'
        + '<td class="body-col"><div class="body-text">' + esc(ad.body || '') + '</div>' + visualNote + '</td>'
        + '<td class="cta">' + esc(row.cta || ad.cta) + offerTag + '</td>'
        + '<td class="format">' + formatLabel + '</td>'
        + '<td class="num">' + esc(scores.hook) + '</td>'
        + '<td class="num">' + esc(scores.offer) + '</td>'
        + '<td class="num">' + esc(scores.cta) + '</td>'
        + '<td class="num">' + esc(scores.clarity) + '</td>'
        + '<td class="num">' + esc(scores.emotion_format) + '</td>'
        + '<td class="total"><span class="lozenge ' + cls + '">'
        + esc(row.total) + '</span>' + bar(row.total, cls) + '</td>'
        + '<td class="why">' + esc(row.why) + '</td>'
        + '</tr>';
    }).join('')
  : '<tr><td class="empty" colspan="12">No ads scored in this run.</td></tr>';

const totals = ranking
  .map((row) => Number(row.total))
  .filter((n) => Number.isFinite(n));
const average = totals.length
  ? (totals.reduce((sum, n) => sum + n, 0) / totals.length).toFixed(1)
  : '-';

const best = report.best_ad || {};
const bestAd = byId.get(String(best.id)) || {};
const bestRankingRow = ranking.find((r) => String(r.id) === String(best.id)) || ranking[0] || {};
const bestHook = bestAd.hook || bestRankingRow.hook || '';
const bestBody = bestAd.body || '';
const bestCta = bestAd.cta || bestRankingRow.cta || '';
const bestVisual = bestAd.visual_summary || '';
const evidence = (Array.isArray(best.evidence) ? best.evidence : [])
  .map((line) => '<li><span class="ev-ico">' + ICONS.check + '</span><span>' + esc(line) + '</span></li>')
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
  ['Hook', 30, '#2563eb'],
  ['Offer', 20, '#059669'],
  ['CTA', 20, '#7c3aed'],
  ['Clarity', 15, '#0891b2'],
  ['Emotion / format', 15, '#d97706'],
].map(([label, weight, color]) => '<div class="rubric-row">'
  + '<div class="rubric-top"><span>' + label + '</span><b>' + weight + '%</b></div>'
  + '<div class="track"><span style="width:' + Math.round((weight / 30) * 100) + '%;background:' + color + '"></span></div>'
  + '</div>').join('');

const winnerFields = [
  bestBody ? '<div><b>Body:</b> ' + esc(bestBody) + '</div>' : '',
  bestCta ? '<div><b>CTA:</b> ' + esc(bestCta) + (bestAd.offer ? ' &middot; <b>Offer:</b> <span class="inline-offer">' + esc(bestAd.offer) + '</span>' : '') + '</div>' : '',
  bestVisual ? '<div><b>Video creative:</b> ' + esc(bestVisual) + '</div>' : '',
].filter(Boolean).join('');

const analysisHint = videoAnalyzedCount > 0
  ? videoAnalyzedCount + ' of ' + sourceCount + ' video ads analyzed by Gemini'
  : 'active creatives in this run';

const html = [
  '<!doctype html>',
  '<html lang="en"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>MySivi Ad Intelligence Report</title>',
  '<style>',
  '  :root {',
  '    --bg:#f1f5f9; --surface:#ffffff; --ink:#0f172a; --muted:#475569;',
  '    --subtle:#64748b; --line:#cbd5e1; --line-soft:#e2e8f0;',
  '    --blue:#2563eb; --blue-soft:#eff6ff; --indigo:#4338ca;',
  '    --green:#059669; --green-soft:#ecfdf5; --amber:#d97706; --amber-soft:#fffbeb;',
  '    --purple:#7c3aed; --purple-soft:#f5f3ff; --red:#dc2626; --red-soft:#fef2f2;',
  '    --radius:12px; --shadow:0 1px 3px rgba(15,23,42,.08), 0 1px 2px rgba(15,23,42,.04);',
  '  }',
  '  * { box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact; }',
  '  html, body { margin:0; }',
  '  body { background:var(--bg); color:var(--ink); font-size:13.5px; line-height:1.5;',
  '    font-family:-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;',
  '    -webkit-font-smoothing:antialiased; }',
  '  .ico { display:inline-block; vertical-align:middle; flex-shrink:0; }',
  '  .wrap { max-width:1360px; margin:0 auto; padding:28px 24px 48px; }',
  '  .hero-banner { background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 58%,#2563eb 100%);',
  '    color:#ffffff; border-radius:14px; padding:22px 26px; margin-bottom:20px;',
  '    box-shadow:0 8px 24px rgba(30,58,138,.18); }',
  '  .topbar { display:flex; align-items:center; justify-content:space-between;',
  '    gap:16px; margin-bottom:14px; }',
  '  .brand { display:flex; align-items:center; gap:10px; }',
  '  .logo { width:34px; height:34px; border-radius:9px; color:#fff;',
  '    display:flex; align-items:center; justify-content:center;',
  '    background:rgba(255,255,255,.16); border:1px solid rgba(255,255,255,.28); }',
  '  .brand b { font-size:15px; color:#fff; }',
  '  .brand .dot { width:3px; height:3px; border-radius:50%; background:rgba(255,255,255,.55);',
  '    display:inline-block; margin:0 8px; vertical-align:middle; }',
  '  .brand span { color:#cbd5e1; font-size:13px; }',
  '  .generated { color:#e2e8f0; background:rgba(255,255,255,.12); padding:4px 10px;',
  '    border-radius:999px; font-size:11.5px; border:1px solid rgba(255,255,255,.18); }',
  '  .eyebrow { color:#93c5fd; font-size:11px; font-weight:700;',
  '    letter-spacing:.09em; text-transform:uppercase; }',
  '  h1 { margin:4px 0 6px; font-size:28px; letter-spacing:-.02em; color:#fff; }',
  '  .lede { margin:0; color:#e2e8f0; font-size:13.5px; }',
  '  .lede .name { color:#ffffff; font-weight:700; }',
  '  .kpis { display:grid; grid-template-columns:repeat(3,minmax(0,1fr));',
  '    gap:16px; margin-bottom:20px; }',
  '  .tile { background:var(--surface); border:1px solid var(--line-soft);',
  '    border-radius:var(--radius); padding:16px 18px; box-shadow:var(--shadow);',
  '    display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }',
  '  .tile-icon { width:36px; height:36px; border-radius:10px; display:flex;',
  '    align-items:center; justify-content:center; flex-shrink:0; }',
  '  .t-blue .tile-icon { background:var(--blue-soft); color:var(--blue); }',
  '  .t-green .tile-icon { background:var(--green-soft); color:var(--green); }',
  '  .t-purple .tile-icon { background:var(--purple-soft); color:var(--purple); }',
  '  .tile .label { color:var(--muted); font-size:11px; font-weight:700;',
  '    letter-spacing:.06em; text-transform:uppercase; }',
  '  .tile .value { margin-top:4px; font-size:28px; font-weight:800;',
  '    letter-spacing:-.02em; color:var(--ink); }',
  '  .tile .unit { color:var(--subtle); font-size:14px; font-weight:600; margin-left:4px; }',
  '  .tile .hint { margin-top:2px; color:var(--subtle); font-size:12px; }',
  '  .grid { display:grid; grid-template-columns:1.65fr 1fr; gap:16px; margin-bottom:24px; }',
  '  .card { background:var(--surface); border:1px solid var(--line-soft);',
  '    border-radius:var(--radius); padding:20px 22px; box-shadow:var(--shadow); }',
  '  .card-head { display:flex; align-items:center; justify-content:space-between;',
  '    gap:12px; margin-bottom:10px; }',
  '  .badge { display:inline-flex; align-items:center; gap:6px; background:var(--green);',
  '    color:#fff; font-size:10.5px; font-weight:700; letter-spacing:.08em;',
  '    padding:5px 10px; border-radius:6px; text-transform:uppercase; }',
  '  .lozenge { display:inline-flex; align-items:center; border-radius:6px;',
  '    padding:3px 9px; font-size:12px; font-weight:700; font-variant-numeric:tabular-nums; }',
  '  .lozenge.good { background:#d1fae5; color:#065f46; border:1px solid #a7f3d0; }',
  '  .lozenge.blue { background:#dbeafe; color:#1e40af; border:1px solid #bfdbfe; }',
  '  .lozenge.amber { background:#fef3c7; color:#92400e; border:1px solid #fde68a; }',
  '  .lozenge.red { background:#fee2e2; color:#991b1b; border:1px solid #fecaca; }',
  '  .lozenge.gray { background:#f1f5f9; color:var(--muted); }',
  '  .winner h2 { margin:0 0 6px; font-size:19px; letter-spacing:-.01em; color:var(--ink); }',
  '  .winner-sub { display:flex; align-items:center; flex-wrap:wrap; gap:6px;',
  '    color:var(--subtle); font-size:12px; margin-bottom:12px; }',
  '  .winner-sub a { display:inline-flex; align-items:center; gap:4px; color:var(--blue);',
  '    text-decoration:none; font-weight:600; }',
  '  .pill { display:inline-flex; align-items:center; gap:4px; padding:2px 8px;',
  '    border-radius:999px; font-size:11px; font-weight:600; background:var(--blue-soft); color:#1d4ed8; }',
  '  .pill.lang { background:var(--purple-soft); color:var(--purple); }',
  '  blockquote { margin:0 0 12px; padding:10px 14px; border-left:4px solid var(--green);',
  '    background:#ffffff; border-radius:0 8px 8px 0; color:var(--ink);',
  '    font-size:14.5px; font-weight:700; box-shadow:0 1px 2px rgba(15,23,42,.04); }',
  '  .winner-fields { display:flex; flex-direction:column; gap:6px; margin:0 0 14px;',
  '    padding:10px 12px; background:#f8fafc; border:1px solid var(--line-soft); border-radius:8px;',
  '    font-size:12.5px; color:#334155; }',
  '  .inline-offer { background:var(--amber-soft); color:#92400e; padding:1px 6px;',
  '    border-radius:4px; font-weight:600; border:1px solid #fde68a; }',
  '  .evidence { list-style:none; margin:0; padding:0; }',
  '  .evidence li { display:flex; align-items:flex-start; gap:8px; margin:7px 0;',
  '    color:#334155; font-size:12.5px; }',
  '  .ev-ico { display:inline-flex; align-items:center; justify-content:center;',
  '    width:18px; height:18px; border-radius:50%; background:#d1fae5; color:#047857;',
  '    flex-shrink:0; margin-top:2px; }',
  '  .card-title { display:flex; align-items:center; gap:8px; margin:0 0 14px; }',
  '  .card-title h3 { margin:0; font-size:14px; letter-spacing:-.01em; color:var(--ink); }',
  '  .card-title .ico { color:var(--blue); }',
  '  .rubric-row { margin-bottom:11px; }',
  '  .rubric-row:last-child { margin-bottom:0; }',
  '  .rubric-top { display:flex; justify-content:space-between; gap:12px;',
  '    margin-bottom:4px; color:#334155; font-size:12.5px; }',
  '  .rubric-top b { color:var(--ink); font-variant-numeric:tabular-nums; }',
  '  .track { height:7px; background:var(--line-soft); border-radius:999px; overflow:hidden; }',
  '  .track span { display:block; height:100%; border-radius:999px; background:var(--blue); }',
  '  .track span.good { background:var(--green); }',
  '  .track span.blue { background:var(--blue); }',
  '  .track span.amber { background:var(--amber); }',
  '  .track span.red { background:var(--red); }',
  '  .note { margin:14px 0 0; padding-top:12px; border-top:1px solid var(--line-soft);',
  '    color:var(--subtle); font-size:12px; line-height:1.5; }',
  '  .section-head { display:flex; align-items:center; gap:8px; margin:0 0 12px; }',
  '  .section-head .ico { color:var(--blue); }',
  '  .section-head h2 { margin:0; font-size:18px; letter-spacing:-.01em; color:var(--ink); }',
  '  .count { background:var(--blue-soft); color:var(--blue); font-size:11px;',
  '    font-weight:700; padding:2px 9px; border-radius:999px; border:1px solid #bfdbfe; }',
  '  .table-card { background:var(--surface); border:1px solid var(--line-soft);',
  '    border-radius:var(--radius); box-shadow:var(--shadow); overflow-x:auto; }',
  '  table { width:100%; border-collapse:collapse; font-size:12px; }',
  '  thead th { background:#1e293b; color:#f8fafc; font-size:10px; font-weight:700;',
  '    letter-spacing:.06em; text-transform:uppercase; text-align:left;',
  '    padding:10px 8px; border-bottom:1px solid #0f172a; white-space:nowrap; }',
  '  tbody td { padding:10px 8px; border-bottom:1px solid var(--line-soft);',
  '    vertical-align:top; color:#334155; }',
  '  tbody tr:nth-child(even) td { background:#f8fafc; }',
  '  tbody tr:last-child td { border-bottom:0; }',
  '  tbody tr:hover td { background:#eff6ff; }',
  '  .rank { width:32px; font-weight:700; font-variant-numeric:tabular-nums; text-align:center; }',
  '  .rank span { display:inline-flex; align-items:center; justify-content:center;',
  '    width:22px; height:22px; border-radius:6px; font-size:11px; color:var(--muted); }',
  '  .rank.r1 span { background:#fef3c7; color:#92400e; border:1px solid #fde68a; }',
  '  .rank.r2 span { background:#e2e8f0; color:#334155; }',
  '  .rank.r3 span { background:#ffedd5; color:#9a3412; }',
  '  .copy { min-width:175px; max-width:230px; }',
  '  .copy strong { display:block; color:var(--ink); font-size:12px; }',
  '  .meta-line { font-size:10.5px; color:var(--subtle); margin-top:2px; }',
  '  .adid { display:inline-flex; align-items:center; gap:3px; color:var(--blue);',
  '    text-decoration:none; font-family:monospace; font-size:10.5px; }',
  '  .angle { display:inline-block; margin-top:4px; padding:2px 7px; border-radius:4px;',
  '    background:var(--blue-soft); color:#1d4ed8; font-size:10.5px; font-weight:600;',
  '    border:1px solid #dbeafe; }',
  '  .hook { margin-top:4px; color:var(--ink); font-size:11.5px; line-height:1.4; font-weight:600; }',
  '  .body-col { min-width:210px; max-width:290px; }',
  '  .body-text { color:#334155; font-size:11.5px; line-height:1.45; }',
  '  .visual-note { margin-top:5px; color:var(--subtle); font-size:11px; line-height:1.35;',
  '    border-left:2px solid #93c5fd; padding-left:7px; }',
  '  .cta { min-width:110px; max-width:155px; font-size:11.5px; color:var(--ink); }',
  '  .offer-tag { display:inline-block; margin-top:4px; padding:2px 7px; border-radius:4px;',
  '    background:var(--green-soft); color:#047857; font-size:10.5px; font-weight:700;',
  '    border:1px solid #a7f3d0; }',
  '  .format { color:var(--subtle); white-space:nowrap; }',
  '  .fmt-pill { display:inline-flex; align-items:center; gap:4px; padding:2px 7px;',
  '    border-radius:4px; background:#f1f5f9; color:#334155; font-size:10.5px; font-weight:600; }',
  '  .subpill { display:inline-block; margin-top:4px; padding:1px 7px; border-radius:4px;',
  '    background:var(--purple-soft); color:var(--purple); font-size:10.5px; font-weight:600; }',
  '  .num { width:34px; text-align:center; font-variant-numeric:tabular-nums; font-weight:600; }',
  '  .total { width:72px; }',
  '  .total .track { margin-top:5px; }',
  '  .why { min-width:175px; max-width:240px; color:var(--muted); font-size:11.5px;',
  '    line-height:1.45; }',
  '  .empty { padding:28px; text-align:center; color:var(--subtle); }',
  '  .foot { display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px 16px;',
  '    margin-top:24px; padding-top:14px; border-top:1px solid var(--line-soft);',
  '    color:var(--subtle); font-size:11.5px; }',
  '  @media screen and (max-width:900px) {',
  '    .kpis { grid-template-columns:1fr 1fr; }',
  '    .grid { grid-template-columns:1fr; }',
  '  }',
  '  @page { size: A4 landscape; margin: 10mm; }',
  '  @media print {',
  '    body { background:#fff; font-size:11px; }',
  '    .wrap { max-width:none; padding:0; }',
  '    .hero-banner { padding:16px 20px; margin-bottom:12px; box-shadow:none; }',
  '    .topbar { margin-bottom:8px; }',
  '    h1 { font-size:22px; margin:2px 0 4px; }',
  '    .kpis { grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; margin-bottom:12px; }',
  '    .tile { padding:10px 14px; }',
  '    .tile .value { font-size:22px; }',
  '    .grid { grid-template-columns:1.65fr 1fr; gap:12px; margin-bottom:14px; break-inside:avoid; }',
  '    .card { padding:14px 16px; }',
  '    .card, .tile, .table-card { box-shadow:none; }',
  '    .section-head { break-before:page; }',
  '    .table-card { overflow:visible; }',
  '    table { font-size:10px; }',
  '    thead th { padding:6px 5px; font-size:9px; }',
  '    tbody td { padding:6px 5px; }',
  '    tbody tr { break-inside:avoid; }',
  '  }',
  '</style></head><body><div class="wrap">',
  '<section class="hero-banner">',
  '<div class="topbar">',
  '<div class="brand"><div class="logo">' + ICONS.brand + '</div>',
  '<div><b>MySivi</b><span class="dot"></span><span>Ad Intelligence</span></div></div>',
  '<div class="generated">Generated ' + generated + '</div>',
  '</div>',
  '<div class="eyebrow">Meta Ad Library &middot; Multimodal Creative Analysis</div>',
  '<h1>Ad Intelligence Report</h1>',
  '<p class="lede"><span class="name">' + brand + '</span> &middot; '
    + sourceCount + ' active ads analyzed</p>',
  '</section>',
  '<section class="kpis">',
  '<div class="tile t-blue"><div><div class="label">Ads analyzed</div>',
  '<div class="value">' + sourceCount + '</div>',
  '<div class="hint">' + analysisHint + '</div></div>',
  '<div class="tile-icon">' + ICONS.layers + '</div></div>',
  '<div class="tile t-green"><div><div class="label">Winning score</div>',
  '<div class="value">' + esc(best.total) + '<span class="unit">/ 10</span></div>',
  '<div class="hint">top ranked ad</div></div>',
  '<div class="tile-icon">' + ICONS.award + '</div></div>',
  '<div class="tile t-purple"><div><div class="label">Average score</div>',
  '<div class="value">' + average + '<span class="unit">/ 10</span></div>',
  '<div class="hint">across all scored ads</div></div>',
  '<div class="tile-icon">' + ICONS.chart + '</div></div>',
  '</section>',
  '<section class="grid">',
  '<div class="card winner">',
  '<div class="card-head"><span class="badge">' + ICONS.award + '<span>Best ad</span></span>',
  '<span class="lozenge good">' + esc(best.total) + ' / 10</span></div>',
  '<h2>' + esc(bestAd.page_name || best.page || '') + '</h2>',
  (bestAd.ad_id
    ? '<div class="winner-sub">'
      + '<a href="' + esc(bestAd.ad_library_url || '#') + '" target="_blank" rel="noopener">Ad ID ' + esc(bestAd.ad_id) + ' ' + ICONS.link + '</a>'
      + (bestAd.video_language ? '<span class="pill lang">' + esc(bestAd.video_language) + '</span>' : '')
      + (bestAd.format ? '<span class="pill">' + ICONS.video + '<span>' + esc(bestAd.format) + '</span></span>' : '')
      + '</div>'
    : ''),
  '<blockquote>' + esc(bestHook) + '</blockquote>',
  (winnerFields ? '<div class="winner-fields">' + winnerFields + '</div>' : ''),
  '<ul class="evidence">' + evidence + '</ul>',
  '</div>',
  '<div class="card rubric-card">',
  '<div class="card-title">' + ICONS.sliders + '<h3>Scoring rubric</h3></div>',
  rubric,
  '<p class="note">Scores reflect copy and video creative quality only. Brand size and ad spend are ignored.</p>',
  '</div>',
  '</section>',
  '<div class="section-head">' + ICONS.table + '<h2>Full ranking</h2>',
  '<span class="count">' + ranking.length + ' ads</span></div>',
  '<div class="table-card"><table><thead><tr>',
  '<th>#</th><th>Ad &amp; Hook</th><th>Extracted Body</th><th>CTA &amp; Offer</th><th>Format</th>',
  '<th>Hook</th><th>Offer</th><th>CTA</th><th>Clarity</th><th>Emo</th>',
  '<th>Total</th><th>Analyst note</th>',
  '</tr></thead><tbody>' + rows + '</tbody></table></div>',
  '<footer class="foot">',
  '<span>Pipeline: Apify Meta Ad Library &rarr; n8n &rarr; Gemini Video + Copy Analysis &rarr; HTML/PDF report.</span>',
  '<span>Self-contained file &middot; no external assets</span>',
  '</footer>',
  '</div></body></html>',
].join('\n');

const base64 = Buffer.from(html, 'utf8').toString('base64');

return [{
  json: {
    ads_analyzed: originals.length,
    videos_analyzed: videoAnalyzedCount,
    winner: best.page || bestAd.page_name || '',
    winner_id: best.id || bestAd.ad_id || '',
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
