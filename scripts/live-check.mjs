// Verifies API keys and model access without running the full pipeline.
// Run AFTER keys are added to .env: node scripts/live-check.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');

if (!fs.existsSync(envFile)) {
  console.error('✗ .env not found. Copy .env.example to .env and add your keys.');
  process.exit(1);
}

const env = {};
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (match) env[match[1]] = match[2].trim();
}

let failures = 0;
const ok = (message) => console.log('✓ ' + message);
const fail = (message) => {
  failures += 1;
  console.error('✗ ' + message);
};

// --- Apify ----------------------------------------------------------------
const apifyToken = env.APIFY_TOKEN;
if (!apifyToken || apifyToken.includes('xxxx')) {
  fail('APIFY_TOKEN missing (edit .env)');
} else {
  try {
    const response = await fetch('https://api.apify.com/v2/users/me?token=' + encodeURIComponent(apifyToken));
    if (response.ok) {
      const body = await response.json();
      ok('Apify token valid - account: ' + (body.data && body.data.username ? body.data.username : 'unknown'));
    } else {
      fail('Apify token rejected (HTTP ' + response.status + ')');
    }
  } catch (error) {
    fail('Apify check failed: ' + error.message);
  }
}

// --- Gemini ---------------------------------------------------------------
const geminiKey = env.GEMINI_API_KEY;
const geminiModel = env.GEMINI_MODEL || 'gemini-3-flash-preview';
const geminiVideoModel = env.GEMINI_VIDEO_MODEL || 'gemini-2.5-flash';
if (!geminiKey || geminiKey.includes('xxxx')) {
  fail('GEMINI_API_KEY missing (edit .env)');
} else {
  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(geminiKey),
    );
    if (response.ok) {
      const body = await response.json();
      const models = (body.models || []).map((model) => model.name.replace('models/', ''));
      ok('Gemini key valid - ' + models.length + ' models visible');
      for (const target of [geminiModel, geminiVideoModel]) {
        if (models.includes(target)) {
          ok(target + ' available');
        } else {
          fail(target + ' not listed - pick one with scripts/list-models.mjs and update .env');
        }
      }
    } else {
      fail('Gemini key rejected (HTTP ' + response.status + ')');
    }
  } catch (error) {
    fail('Gemini check failed: ' + error.message);
  }
}

if (failures > 0) {
  console.error('\n' + failures + ' check(s) failed. Fix .env and rerun.');
  process.exit(1);
}

console.log('\n✓ All keys valid. Start n8n with scripts/setup.ps1 and execute the workflow.\n');
