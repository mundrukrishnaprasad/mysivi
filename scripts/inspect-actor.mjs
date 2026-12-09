// Inspects the Apify actor's input schema / example input, read-only.
// Run: node scripts/inspect-actor.mjs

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
const actor = 'apify~facebook-ads-scraper';
const base = 'https://api.apify.com/v2/acts/' + actor;

const infoResponse = await fetch(base + '?token=' + token);
console.log('actor info HTTP', infoResponse.status);
if (infoResponse.ok) {
  const info = (await infoResponse.json()).data || {};
  console.log('title:', info.title);
  console.log('exampleRunInput:', JSON.stringify(info.exampleRunInput || null, null, 2));
  console.log('defaultRunOptions:', JSON.stringify(info.defaultRunOptions || null, null, 2));
}

const schemaResponse = await fetch(base + '/input-schema?token=' + token);
console.log('\ninput-schema HTTP', schemaResponse.status);
if (schemaResponse.ok) {
  const schemaText = await schemaResponse.text();
  console.log(schemaText.slice(0, 6000));
}

// Fallback: the build object carries the real input schema.
const buildsResponse = await fetch(base + '/builds?token=' + token + '&limit=1&desc=true');
console.log('\nbuilds HTTP', buildsResponse.status);
if (buildsResponse.ok) {
  const builds = (await buildsResponse.json()).data.items || [];
  const build = builds[0];
  if (build) {
    console.log('build id:', build.id, '| version:', build.version);
    const buildResponse = await fetch(base + '/builds/' + build.id + '?token=' + token);
    if (buildResponse.ok) {
      const buildInfo = (await buildResponse.json()).data || {};
      const schema = buildInfo.inputSchema;
      if (schema) {
        const schemaObject = typeof schema === 'string' ? JSON.parse(schema) : schema;
        console.log('input fields:');
        for (const [key, value] of Object.entries(schemaObject.properties || {})) {
          console.log('  ' + key.padEnd(28) + (value.title || '') + ' | ' + (value.type || ''));
        }
      } else {
        console.log('build has no inputSchema');
      }
    }
  }
}
