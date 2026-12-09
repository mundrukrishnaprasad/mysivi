// Inspects a specific Apify run: status, usage, dataset size, first item shape.
// Usage: node scripts/inspect-run.mjs <runId>

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (match) env[match[1]] = match[2].trim();
}
const token = encodeURIComponent(env.APIFY_TOKEN);
const runId = process.argv[2];
if (!runId) {
  console.error('Usage: node scripts/inspect-run.mjs <runId>');
  process.exit(1);
}

const runResponse = await fetch('https://api.apify.com/v2/actor-runs/' + runId + '?token=' + token);
const run = (await runResponse.json()).data;
console.log('status:', run.status);
console.log('startedAt:', run.startedAt, '| finishedAt:', run.finishedAt);
console.log('usageTotalUsd:', run.usageTotalUsd);
console.log('stats:', JSON.stringify(run.stats));
console.log('defaultDatasetId:', run.defaultDatasetId);

if (run.defaultDatasetId) {
  const datasetResponse = await fetch(
    'https://api.apify.com/v2/datasets/' + run.defaultDatasetId + '/items?token=' + token + '&clean=true&limit=3',
  );
  if (datasetResponse.ok) {
    const items = await datasetResponse.json();
    console.log('\ndataset sample count:', items.length);
    if (items[0]) {
      console.log('first item keys:', Object.keys(items[0]).join(', '));
      console.log('first item preview:', JSON.stringify(items[0]).slice(0, 1200));
    }
  } else {
    console.log('dataset fetch HTTP', datasetResponse.status, '-', (await datasetResponse.text()).slice(0, 500));
  }
}
