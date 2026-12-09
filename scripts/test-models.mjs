// Probes candidate Gemini models with a tiny prompt and reports which ones
// work on this key's free tier. Run: node scripts/test-models.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (match) env[match[1]] = match[2].trim();
}

const key = encodeURIComponent(env.GEMINI_API_KEY);
const candidates = [
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-2.5-pro',
  'gemini-3.1-pro-preview',
  'gemini-pro-latest',
  'gemini-2.5-flash',
];

for (const model of candidates) {
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) +
    ':generateContent?key=' +
    key;
  const body = {
    contents: [{ parts: [{ text: 'Reply with the single word: OK' }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 8 },
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    if (response.ok) {
      const data = await response.json();
      const text = (((data.candidates || [])[0] || {}).content || {}).parts?.[0]?.text || '';
      console.log('✓ ' + model.padEnd(28) + 'OK  -> "' + text.trim().slice(0, 20) + '"');
    } else {
      const text = await response.text();
      let reason = text.slice(0, 160);
      try {
        const parsed = JSON.parse(text);
        reason = parsed.error?.message || reason;
      } catch (error) {
        // keep raw
      }
      console.log('✗ ' + model.padEnd(28) + response.status + ' ' + reason.replace(/\s+/g, ' ').slice(0, 150));
    }
  } catch (error) {
    console.log('✗ ' + model.padEnd(28) + 'ERROR ' + error.message.slice(0, 120));
  }
}
