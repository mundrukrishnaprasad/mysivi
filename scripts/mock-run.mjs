// Offline dry run: executes the REAL Code-node source from the generated workflow
// against a fixture, with Gemini replaced by a deterministic simulator.
// No API keys, no network, no cost.
// Run: node scripts/mock-run.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockExtract, mockScore } from './lib/mock-gemini.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflowFile = path.join(root, 'workflow', 'mysivi-ad-intel.n8n.json');
const fixtureFile = path.join(root, 'tests', 'fixtures', 'ads.sample.json');
const reportFile = path.join(root, 'output', 'sample_report.html');

const workflow = JSON.parse(fs.readFileSync(workflowFile, 'utf8'));
const nodes = new Map(workflow.nodes.map((node) => [node.name, node]));
const fixture = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));

const outputs = new Map();
const put = (name, items) => outputs.set(name, items);

// --- Config node -----------------------------------------------------------
const configAssignments = nodes.get('Config').parameters.assignments.assignments;
const config = Object.fromEntries(configAssignments.map((entry) => [entry.name, entry.value]));
put('Config', [{ json: config }]);

// --- Apify output (fixture) ------------------------------------------------
put('Apify Scrape', [{ json: fixture }]);

// --- Code-node runner ------------------------------------------------------
const mockEnv = { MYSIVI_SKIP_VIDEO: '1' };

async function runCode(nodeName, inputItems) {
  const node = nodes.get(nodeName);
  if (!node) throw new Error('Unknown node: ' + nodeName);

  const input = {
    first: () => inputItems[0],
    all: () => inputItems,
    item: inputItems[0],
  };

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
  return fn(input, $, mockEnv, Buffer);
}

const step = (label, count) => console.log('  ' + label.padEnd(24) + count);

console.log('\nMySivi pipeline - offline dry run (mock Gemini)\n');

// 1. normalize
const cleaned = await runCode('Split & Clean', outputs.get('Apify Scrape'));
put('Split & Clean', cleaned);
step('normalized ads', cleaned.length);

// 2. video analysis (skipped cleanly offline via MYSIVI_SKIP_VIDEO=1)
const videoEnriched = await runCode('Analyze Videos', cleaned);
put('Analyze Videos', videoEnriched);
step('video analyzed (mock)', videoEnriched.filter((x) => x.json.video_analyzed).length);

// 3. extraction prompt
const extractPrompt = await runCode('Build Extract Prompt', videoEnriched);
put('Build Extract Prompt', extractPrompt);
step('extract prompt chars', extractPrompt[0].json.prompt.length);

// 4. simulated Gemini extraction
const extraction = mockExtract(videoEnriched.map((item) => item.json));
const extractResponse = [{
  json: {
    candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] } }],
  },
}];
put('Gemini Extract', extractResponse);

// 5. parse extraction (real code)
const parsed = await runCode('Parse Extract', extractResponse);
put('Parse Extract', parsed);
const missingHooks = parsed.filter((item) => !item.json.hook).length;
step('extracted ads', parsed.length + ' (missing hook: ' + missingHooks + ')');

// 6. scoring prompt
const scorePrompt = await runCode('Build Score Prompt', parsed);
put('Build Score Prompt', scorePrompt);
step('score prompt chars', scorePrompt[0].json.prompt.length);

// 7. simulated Gemini scoring
const scoring = mockScore(parsed.map((item) => item.json));
const scoreResponse = [{
  json: {
    candidates: [{ content: { parts: [{ text: JSON.stringify(scoring) }] } }],
  },
}];
put('Gemini Score', scoreResponse);

// 8. parse scoring (real code)
const report = await runCode('Parse Score', scoreResponse);
put('Parse Score', report);
step('ranked ads', report[0].json.ranking.length);
step('winner', report[0].json.best_ad.page + ' (' + report[0].json.best_ad.total + '/10)');

// 9. render report (real code)
const rendered = await runCode('Build HTML Report', report);
put('Build HTML Report', rendered);

const binary = rendered[0].binary && rendered[0].binary.data;
if (!binary || !binary.data) {
  throw new Error('Report node did not return binary data');
}

fs.mkdirSync(path.dirname(reportFile), { recursive: true });
fs.writeFileSync(reportFile, Buffer.from(binary.data, 'base64'));
step('report written', path.relative(root, reportFile));
step('report size', fs.statSync(reportFile).size + ' bytes');

console.log('\n✓ Dry run passed. Open output/sample_report.html to inspect the deliverable.\n');
