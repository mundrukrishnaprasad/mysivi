// Live end-to-end run: real Apify scrape + real Gemini calls, using the SAME
// Code-node source as the n8n workflow. Produces output/ad_report.html.
// Run AFTER keys are set in .env: node scripts/live-run.mjs
//
// This is a local harness to validate prompts/models before wiring the workflow
// in n8n. It is not a replacement for the n8n workflow itself.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflowFile = path.join(root, 'workflow', 'mysivi-ad-intel.n8n.json');
const reportFile = path.join(root, 'output', 'ad_report.html');

// --- env -------------------------------------------------------------------
const envFile = path.join(root, '.env');
if (!fs.existsSync(envFile)) {
  console.error('✗ .env not found. Copy .env.example and add keys.');
  process.exit(1);
}
const env = {};
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (match) env[match[1]] = match[2].trim();
}
if (!env.APIFY_TOKEN || !env.GEMINI_API_KEY) {
  console.error('✗ APIFY_TOKEN or GEMINI_API_KEY missing in .env');
  process.exit(1);
}

// --- workflow + code-node runner -------------------------------------------
const workflow = JSON.parse(fs.readFileSync(workflowFile, 'utf8'));
const nodes = new Map(workflow.nodes.map((node) => [node.name, node]));
const outputs = new Map();
const put = (name, items) => outputs.set(name, items);

const configAssignments = nodes.get('Config').parameters.assignments.assignments;
const config = Object.fromEntries(configAssignments.map((entry) => [entry.name, entry.value]));
put('Config', [{ json: config }]);

function runCode(nodeName, inputItems) {
  const node = nodes.get(nodeName);
  if (!node) throw new Error('Unknown node: ' + nodeName);
  const input = { first: () => inputItems[0], all: () => inputItems, item: inputItems[0] };
  const $ = (name) => {
    const items = outputs.get(name);
    if (!items) throw new Error('Node "' + name + '" has not run yet');
    return { first: () => items[0], all: () => items, item: items[0] };
  };
  return new Function('$input', '$', 'Buffer', node.parameters.jsCode)(input, $, Buffer);
}

const step = (label, value) => console.log('  ' + label.padEnd(24) + value);

// --- Apify ------------------------------------------------------------------
const APIFY_BASE = 'https://api.apify.com/v2';
const APIFY_ACTOR = 'apify~facebook-ads-scraper';
const APIFY_TOKEN = encodeURIComponent(env.APIFY_TOKEN);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function apifyJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
  if (!response.ok) {
    const text = await response.text();
    throw new Error('Apify HTTP ' + response.status + ': ' + text.slice(0, 600));
  }
  return response.json();
}

async function scrapeApify() {
  console.log('\nMySivi pipeline - LIVE run\n');
  console.log('  Scraping:', config.adLibraryUrl);

  // Guard: free plan blocks all services once the monthly usage hits the limit.
  const limits = await apifyJson(APIFY_BASE + '/users/me/limits?token=' + APIFY_TOKEN);
  const usage = limits.data.current.monthlyUsageUsd;
  const max = limits.data.limits.maxMonthlyUsageUsd;
  if (usage >= max) {
    throw new Error(
      'Apify monthly usage limit reached ($' + usage.toFixed(2) + ' of $' + max + '). ' +
        'The free plan stays blocked until ' + limits.data.monthlyUsageCycle.endAt.slice(0, 10) + '. ' +
        'Use a fresh Apify account or upgrade, then rerun.',
    );
  }
  console.log('  Apify usage: $' + usage.toFixed(2) + ' / $' + max);

  // Start asynchronously so we can poll status and read logs on failure.
  const started = await apifyJson(
    APIFY_BASE + '/acts/' + APIFY_ACTOR + '/runs?token=' + APIFY_TOKEN + '&maxTotalChargeUsd=0.5&timeout=300',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startUrls: [{ url: config.adLibraryUrl }],
        resultsLimit: config.limit,
      }),
    },
  );

  let run = started.data;
  console.log('  run id:', run.id, '| initial status:', run.status);

  const deadline = Date.now() + 10 * 60 * 1000;
  while (!['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status) && Date.now() < deadline) {
    await sleep(5000);
    const polled = await apifyJson(APIFY_BASE + '/actor-runs/' + run.id + '?token=' + APIFY_TOKEN);
    run = polled.data;
  }

  if (run.status !== 'SUCCEEDED') {
    let log = '';
    try {
      const logResponse = await fetch(APIFY_BASE + '/actor-runs/' + run.id + '/log?token=' + APIFY_TOKEN);
      log = (await logResponse.text()).slice(-3000);
    } catch (error) {
      log = '(log fetch failed: ' + error.message + ')';
    }
    throw new Error('Apify run ' + run.status + '\n--- log tail ---\n' + log);
  }

  console.log('  run finished in', Math.round((Date.now() - (Date.parse(run.startedAt) || Date.now())) / 1000) + 's');
  console.log('  stats:', JSON.stringify(run.stats || {}));

  const dataset = await apifyJson(
    APIFY_BASE + '/datasets/' + run.defaultDatasetId + '/items?token=' + APIFY_TOKEN + '&clean=true&limit=200',
  );
  return Array.isArray(dataset) ? dataset : [];
}

// --- Gemini -----------------------------------------------------------------
const GEMINI_MODEL = env.GEMINI_MODEL || 'gemini-pro-latest';

async function callGemini(prompt, label) {
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(GEMINI_MODEL) +
    ':generateContent?key=' +
    encodeURIComponent(env.GEMINI_API_KEY);

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(label + ' failed (HTTP ' + response.status + '): ' + text.slice(0, 500));
  }

  const data = await response.json();
  const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
  return parts.map((part) => part.text || '').join('');
}

// --- pipeline ---------------------------------------------------------------
const actorItems = await scrapeApify();
put('Apify Scrape', [{ json: actorItems }]);
step('actor items', actorItems.length);

const cleaned = runCode('Split & Clean', outputs.get('Apify Scrape'));
put('Split & Clean', cleaned);
step('normalized ads', cleaned.length);

const extractPrompt = runCode('Build Extract Prompt', cleaned);
put('Build Extract Prompt', extractPrompt);

const extractText = await callGemini(extractPrompt[0].json.prompt, 'Gemini extract');
const extractResponse = [{ json: { candidates: [{ content: { parts: [{ text: extractText }] } }] } }];
put('Gemini Extract', extractResponse);

const parsed = runCode('Parse Extract', extractResponse);
put('Parse Extract', parsed);
step('extracted ads', parsed.length);

const scorePrompt = runCode('Build Score Prompt', parsed);
put('Build Score Prompt', scorePrompt);

const scoreText = await callGemini(scorePrompt[0].json.prompt, 'Gemini score');
const scoreResponse = [{ json: { candidates: [{ content: { parts: [{ text: scoreText }] } }] } }];
put('Gemini Score', scoreResponse);

const report = runCode('Parse Score', scoreResponse);
put('Parse Score', report);
step('ranked ads', report[0].json.ranking.length);
step('winner', report[0].json.best_ad.page + ' (' + report[0].json.best_ad.total + '/10)');

const rendered = runCode('Build HTML Report', report);
const binary = rendered[0].binary && rendered[0].binary.data;
if (!binary || !binary.data) throw new Error('Report node did not return binary data');

fs.mkdirSync(path.dirname(reportFile), { recursive: true });
fs.writeFileSync(reportFile, Buffer.from(binary.data, 'base64'));
step('report written', path.relative(root, reportFile));

console.log('\n✓ Live run passed. Open output/ad_report.html to review the real analysis.\n');
