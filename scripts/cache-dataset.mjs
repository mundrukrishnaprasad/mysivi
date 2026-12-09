// Saves an Apify run's dataset to output/last_dataset.json without running Gemini.
// Useful to re-generate the report later with: node scripts/live-run.mjs --cache
// Usage: node scripts/cache-dataset.mjs <runId>

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (match) env[match[1]] = match[2].trim();
}
if (!env.APIFY_TOKEN) {
  console.error('✗ APIFY_TOKEN missing in .env');
  process.exit(1);
}

const runId = process.argv[2];
if (!runId) {
  console.error('Usage: node scripts/cache-dataset.mjs <runId>');
  process.exit(1);
}

const token = encodeURIComponent(env.APIFY_TOKEN);
const base = 'https://api.apify.com/v2';

const run = (await (await fetch(base + '/actor-runs/' + runId + '?token=' + token)).json()).data;
if (run.status !== 'SUCCEEDED') {
  console.error('✗ Run ' + runId + ' is ' + run.status + ' (need SUCCEEDED)');
  process.exit(1);
}

const response = await fetch(base + '/datasets/' + run.defaultDatasetId + '/items?token=' + token + '&clean=true&limit=200');
if (!response.ok) {
  console.error('✗ Dataset fetch HTTP ' + response.status + ': ' + (await response.text()).slice(0, 300));
  process.exit(1);
}

const items = await response.json();
const target = path.join(root, 'output', 'last_dataset.json');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(items, null, 2));
console.log('✓ Cached', items.length, 'items →', path.relative(root, target));
