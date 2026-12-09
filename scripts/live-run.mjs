// Live end-to-end run: real Apify scrape + real Gemini calls, using the SAME
// Code-node source as the n8n workflow. Produces output/ad_report.html.
// Run AFTER keys are set in .env: node scripts/live-run.mjs
//   node scripts/live-run.mjs              fresh scrape
//   node scripts/live-run.mjs <runId>      resume an existing Apify run
//   node scripts/live-run.mjs --cache      reuse output/last_dataset.json (no Apify cost)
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
const APIFY_ACTOR = env.APIFY_ACTOR || 'apify~facebook-ads-scraper';
const APIFY_TOKEN = encodeURIComponent(env.APIFY_TOKEN);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function apifyJson(url, options = {}, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
      if (!response.ok) {
        const text = await response.text();
        throw new Error('Apify HTTP ' + response.status + ': ' + text.slice(0, 600));
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      const retryable =
        error.name === 'TimeoutError' ||
        error.name === 'AbortError' ||
        /fetch failed|ECONN|network|socket/i.test(error.message);
      if (!retryable || attempt === attempts) throw error;
      console.log('  ... retry ' + attempt + '/' + attempts + ' (' + error.message + ')');
      await sleep(3000);
    }
  }
  throw lastError;
}

// Optional: resume an existing run instead of starting a new one.
// Optional: skip Apify entirely and reuse the last scraped dataset.
const resumeRunId = process.argv[2] && process.argv[2] !== '--cache' ? process.argv[2] : null;
const useCache = process.argv[2] === '--cache';
const datasetCacheFile = path.join(root, 'output', 'last_dataset.json');

function readDatasetCache() {
  if (!fs.existsSync(datasetCacheFile)) return null;
  const items = JSON.parse(fs.readFileSync(datasetCacheFile, 'utf8'));
  return Array.isArray(items) ? items : null;
}

async function scrapeApify() {
  console.log('\nMySivi pipeline - LIVE run\n');
  console.log('  Scraping:', config.adLibraryUrl);

  if (useCache) {
    const cached = readDatasetCache();
    if (!cached || cached.length === 0) {
      throw new Error('No cached dataset at ' + datasetCacheFile + '. Run a live scrape first.');
    }
    console.log('  using cached dataset:', cached.length, 'items (no Apify cost)');
    return cached;
  }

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

  let run;
  if (resumeRunId) {
    console.log('  resuming run:', resumeRunId);
    run = (await apifyJson(APIFY_BASE + '/actor-runs/' + resumeRunId + '?token=' + APIFY_TOKEN)).data;
  } else {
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
    run = started.data;
  }

  console.log('  run id:', run.id, '| status:', run.status);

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
  ).catch((error) => {
    // Dataset can be locked after the account hits its monthly limit.
    const cached = readDatasetCache();
    if (cached && cached.length > 0) {
      console.log('  dataset fetch failed (' + error.message.slice(0, 120) + ')');
      console.log('  falling back to cached dataset:', cached.length, 'items');
      return cached;
    }
    throw error;
  });
  const items = Array.isArray(dataset) ? dataset : [];
  fs.mkdirSync(path.dirname(datasetCacheFile), { recursive: true });
  fs.writeFileSync(datasetCacheFile, JSON.stringify(items, null, 2));
  console.log('  cached dataset →', path.relative(root, datasetCacheFile));
  return items;
}

// --- Gemini -----------------------------------------------------------------
const GEMINI_MODELS = [
  env.GEMINI_MODEL || 'gemini-3.8-flash',
  ...(env.GEMINI_FALLBACK_MODELS || 'gemini-3-flash-preview,gemini-2.5-flash')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean),
].filter((model, index, list) => list.indexOf(model) === index);

async function callGemini(prompt, label) {
  let lastError;

  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const url =
          'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) +
          ':generateContent?key=' +
          encodeURIComponent(env.GEMINI_API_KEY);

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(120000),
        });

        if (response.ok) {
          const data = await response.json();
          const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
          console.log('    ' + label + ' → ' + model);
          return parts.map((part) => part.text || '').join('');
        }

        const text = await response.text();
        let message = text.slice(0, 300);
        try {
          message = JSON.parse(text).error?.message || message;
        } catch (error) {
          // keep raw text
        }
        lastError = new Error(label + ' failed on ' + model + ' (HTTP ' + response.status + '): ' + message);

        // 429 is a quota wall - retrying the same model is pointless.
        // 5xx / timeouts are transient and worth one more try.
        const retryable = response.status >= 500;
        if (!retryable) break;
        await sleep(attempt * 5000);
      } catch (error) {
        lastError = new Error(label + ' failed on ' + model + ': ' + error.message);
        await sleep(attempt * 5000);
      }
    }
    console.log('    ' + label + ' → ' + model + ' unavailable, trying next');
  }

  throw lastError;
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
