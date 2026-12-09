// Lists Gemini models available to the key in .env, newest pro/flash first.
// Run: node scripts/list-models.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');

const env = {};
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (match) env[match[1]] = match[2].trim();
}

if (!env.GEMINI_API_KEY) {
  console.error('✗ GEMINI_API_KEY missing in .env');
  process.exit(1);
}

const response = await fetch(
  'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(env.GEMINI_API_KEY),
);
if (!response.ok) {
  console.error('✗ Gemini models request failed (HTTP ' + response.status + ')');
  process.exit(1);
}

const body = await response.json();
const models = (body.models || [])
  .map((model) => ({
    name: model.name.replace('models/', ''),
    displayName: model.displayName || '',
    methods: model.supportedGenerationMethods || [],
  }))
  .filter((model) => model.name.startsWith('gemini'))
  .filter((model) => model.methods.includes('generateContent'))
  .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));

for (const model of models) {
  console.log(model.name.padEnd(42) + (model.displayName || ''));
}

console.log('\n' + models.length + ' generateContent-capable Gemini models visible.');
