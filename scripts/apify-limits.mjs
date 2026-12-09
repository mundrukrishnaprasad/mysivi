// Shows Apify account usage/limits for the token in .env.
// Run: node scripts/apify-limits.mjs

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

const response = await fetch('https://api.apify.com/v2/users/me/limits?token=' + token);
console.log('limits HTTP', response.status);
const body = await response.json();
console.log(JSON.stringify(body.data || body, null, 2));

const usage = await fetch('https://api.apify.com/v2/users/me/usage?token=' + token + '&date=2026-12');
console.log('\nusage HTTP', usage.status);
if (usage.ok) {
  const usageBody = await usage.json();
  console.log(JSON.stringify(usageBody.data || usageBody, null, 2).slice(0, 4000));
}
