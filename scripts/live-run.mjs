// Live end-to-end run: real Apify scrape + real Gemini video & copy calls,
// using the SAME Code-node source as the n8n workflow. Produces output/ad_report.html.
// Run AFTER keys are set in .env: node scripts/live-run.mjs
//   node scripts/live-run.mjs              fresh scrape
//   node scripts/live-run.mjs <runId>      resume an existing Apify run
//   node scripts/live-run.mjs --cache      reuse output/last_dataset.json (no Apify cost)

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

async function runCode(nodeName, inputItems) {
  const node = nodes.get(nodeName);
  if (!node) throw new Error('Unknown node: ' + nodeName);
  const input = { first: () => inputItems[0], all: () => inputItems, item: inputItems[0] };
  const $ = (name) => {
    const items = outputs.get(name);
    if (!items) throw new Error('Node "' + name + '" has not run yet');
    return { first: () => items[0], all: () => items, item: items[0] };
  };
  const fn = new Function(
    '$input',
    '$',
    '$env',
    'Buffer',
    'return (async () => {\n' + node.parameters.jsCode + '\n})();',
  );
  return fn(input, $, env, Buffer);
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

// --- pipeline ---------------------------------------------------------------
const actorItems = await scrapeApify();
put('Apify Scrape', [{ json: actorItems }]);
step('actor items', actorItems.length);

const cleaned = await runCode('Split & Clean', outputs.get('Apify Scrape'));
put('Split & Clean', cleaned);
step('normalized ads', cleaned.length);
step('ads with video_url', cleaned.filter((x) => x.json.video_url).length);
step('ads with button cta', cleaned.filter((x) => x.json.cta).length);

console.log('  Analyzing videos via Gemini multimodal...');
const videoEnriched = await runCode('Analyze Videos', cleaned);
put('Analyze Videos', videoEnriched);
step('videos analyzed', videoEnriched.filter((x) => x.json.video_analyzed).length + ' / ' + videoEnriched.length);

const extractPrompt = await runCode('Build Extract Prompt', videoEnriched);
put('Build Extract Prompt', extractPrompt);

const extractResponse = await runCode('Gemini Extract', extractPrompt);
put('Gemini Extract', extractResponse);
step('extract model', extractResponse[0].json._model || 'gemini');

const parsed = await runCode('Parse Extract', extractResponse);
put('Parse Extract', parsed);
step('extracted ads', parsed.length);

const scorePrompt = await runCode('Build Score Prompt', parsed);
put('Build Score Prompt', scorePrompt);

const scoreResponse = await runCode('Gemini Score', scorePrompt);
put('Gemini Score', scoreResponse);
step('score model', scoreResponse[0].json._model || 'gemini');

const report = await runCode('Parse Score', scoreResponse);
put('Parse Score', report);
step('ranked ads', report[0].json.ranking.length);
step('winner', (report[0].json.best_ad.page || '') + ' (' + report[0].json.best_ad.total + '/10)');

const rendered = await runCode('Build HTML Report', report);
const binary = rendered[0].binary && rendered[0].binary.data;
if (!binary || !binary.data) throw new Error('Report node did not return binary data');

fs.mkdirSync(path.dirname(reportFile), { recursive: true });
fs.writeFileSync(reportFile, Buffer.from(binary.data, 'base64'));
step('report written', path.relative(root, reportFile));

console.log('\n✓ Live run passed. Open output/ad_report.html (or run `npm run pdf`) to review.\n');
