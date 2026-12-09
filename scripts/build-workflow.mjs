// Builds workflow/mysivi-ad-intel.n8n.json from the JS files in workflow/code/.
// Run: node scripts/build-workflow.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const codeDir = path.join(root, 'workflow', 'code');
const outFile = path.join(root, 'workflow', 'mysivi-ad-intel.n8n.json');

const readCode = (file) => fs.readFileSync(path.join(codeDir, file), 'utf8');
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

const codeNode = (name, file, position, n) => ({
  parameters: { jsCode: readCode(file) },
  id: uid(n),
  name,
  type: 'n8n-nodes-base.code',
  typeVersion: 2,
  position,
});

const httpNode = (name, parameters, position, n, extra = {}) => ({
  parameters,
  id: uid(n),
  name,
  type: 'n8n-nodes-base.httpRequest',
  typeVersion: 4.2,
  position,
  ...extra,
});

const sticky = (name, content, position, width, height, color, n) => ({
  parameters: { content, height, width, color },
  id: uid(n),
  name,
  type: 'n8n-nodes-base.stickyNote',
  typeVersion: 1,
  position,
});

const geminiBody = "={{ JSON.stringify({ contents: [{ parts: [{ text: $json.prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } }) }}";
const geminiUrl = "=https://generativelanguage.googleapis.com/v1beta/models/{{ $env.GEMINI_MODEL || 'gemini-3.8-flash' }}:generateContent?key={{ $env.GEMINI_API_KEY }}";
const apifyUrl = "=https://api.apify.com/v2/acts/{{ $env.APIFY_ACTOR || 'apify~facebook-ads-scraper' }}/run-sync-get-dataset-items?token={{ $env.APIFY_TOKEN }}";

const nodes = [
  {
    parameters: {},
    id: uid(1),
    name: 'Manual Trigger',
    type: 'n8n-nodes-base.manualTrigger',
    typeVersion: 1,
    position: [0, 300],
  },
  {
    parameters: {
      assignments: {
        assignments: [
          { id: 'cfg-brand', name: 'brand', value: 'MySivi', type: 'string' },
          { id: 'cfg-country', name: 'country', value: 'IN', type: 'string' },
          { id: 'cfg-limit', name: 'limit', value: 20, type: 'number' },
          {
            id: 'cfg-url',
            name: 'adLibraryUrl',
            value: 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=IN&q=MySivi&search_type=keyword_unordered&media_type=all',
            type: 'string',
          },
        ],
      },
      options: {},
    },
    id: uid(2),
    name: 'Config',
    type: 'n8n-nodes-base.set',
    typeVersion: 3.4,
    position: [240, 300],
  },
  httpNode(
    'Apify Scrape',
    {
      method: 'POST',
      url: apifyUrl,
      authentication: 'none',
      sendBody: true,
      specifyBody: 'json',
      jsonBody: '={{ JSON.stringify({ startUrls: [{ url: $json.adLibraryUrl }], resultsLimit: $json.limit }) }}',
      options: { timeout: 300000 },
    },
    [480, 300],
    3,
    { retryOnFail: true, maxTries: 2, waitBetweenTries: 5000 },
  ),
  codeNode('Split & Clean', '01-split-clean.js', [720, 300], 4),
  codeNode('Build Extract Prompt', '02-build-extract-prompt.js', [960, 300], 5),
  httpNode(
    'Gemini Extract',
    {
      method: 'POST',
      url: geminiUrl,
      authentication: 'none',
      sendBody: true,
      specifyBody: 'json',
      jsonBody: geminiBody,
      options: { timeout: 120000 },
    },
    [1200, 300],
    6,
    { retryOnFail: true, maxTries: 2, waitBetweenTries: 5000 },
  ),
  codeNode('Parse Extract', '03-parse-extract.js', [1440, 300], 7),
  codeNode('Build Score Prompt', '04-build-score-prompt.js', [1680, 300], 8),
  httpNode(
    'Gemini Score',
    {
      method: 'POST',
      url: geminiUrl,
      authentication: 'none',
      sendBody: true,
      specifyBody: 'json',
      jsonBody: geminiBody,
      options: { timeout: 120000 },
    },
    [1920, 300],
    9,
    { retryOnFail: true, maxTries: 2, waitBetweenTries: 5000 },
  ),
  codeNode('Parse Score', '05-parse-score.js', [2160, 300], 10),
  codeNode('Build HTML Report', '06-build-html-report.js', [2400, 300], 11),
  {
    parameters: {
      fileName: "={{ $env.MYSIVI_REPORT_PATH || 'output/ad_report.html' }}",
      dataPropertyName: 'data',
      options: {},
    },
    id: uid(12),
    name: 'Write Report File',
    type: 'n8n-nodes-base.writeBinaryFile',
    typeVersion: 1,
    position: [2640, 300],
  },
  sticky(
    'Note Setup',
    [
      'SETUP',
      '1. Copy .env.example to .env and fill APIFY_TOKEN + GEMINI_API_KEY',
      '2. Start n8n with: powershell -ExecutionPolicy Bypass -File scripts/setup.ps1',
      '3. Import this workflow, open Config, set brand / country / limit / adLibraryUrl',
      '4. Execute workflow → report lands in output/ad_report.html',
      '',
      'Tip: run the Apify actor once in its console first and compare the input JSON.',
    ].join('\n'),
    [0, -140],
    640,
    260,
    5,
    101,
  ),
  sticky(
    'Note Pipeline',
    [
      'PIPELINE',
      'Apify scrape → normalize → Gemini extract (hook/body/CTA)',
      '→ Gemini score (weighted rubric) → HTML report',
      '',
      'Two batched LLM calls per run, not one per ad.',
      'Cost: ~$0.12 per 20 ads on Apify free credit, Gemini free tier.',
    ].join('\n'),
    [720, -140],
    760,
    220,
    4,
    102,
  ),
  sticky(
    'Note Output',
    [
      'OUTPUT',
      'output/ad_report.html',
      '→ open in browser → Ctrl+P → Save as PDF',
      '',
      'If Write Binary File is unavailable on your setup,',
      'copy the report node output manually (see README).',
    ].join('\n'),
    [2160, -140],
    520,
    220,
    6,
    103,
  ),
];

const connections = {
  'Manual Trigger': { main: [[{ node: 'Config', type: 'main', index: 0 }]] },
  Config: { main: [[{ node: 'Apify Scrape', type: 'main', index: 0 }]] },
  'Apify Scrape': { main: [[{ node: 'Split & Clean', type: 'main', index: 0 }]] },
  'Split & Clean': { main: [[{ node: 'Build Extract Prompt', type: 'main', index: 0 }]] },
  'Build Extract Prompt': { main: [[{ node: 'Gemini Extract', type: 'main', index: 0 }]] },
  'Gemini Extract': { main: [[{ node: 'Parse Extract', type: 'main', index: 0 }]] },
  'Parse Extract': { main: [[{ node: 'Build Score Prompt', type: 'main', index: 0 }]] },
  'Build Score Prompt': { main: [[{ node: 'Gemini Score', type: 'main', index: 0 }]] },
  'Gemini Score': { main: [[{ node: 'Parse Score', type: 'main', index: 0 }]] },
  'Parse Score': { main: [[{ node: 'Build HTML Report', type: 'main', index: 0 }]] },
  'Build HTML Report': { main: [[{ node: 'Write Report File', type: 'main', index: 0 }]] },
};

const workflow = {
  name: 'MySivi Ad Intelligence',
  nodes,
  connections,
  settings: { executionOrder: 'v1' },
  pinData: {},
};

fs.writeFileSync(outFile, JSON.stringify(workflow, null, 2) + '\n', 'utf8');
console.log('Wrote ' + path.relative(root, outFile) + ' (' + nodes.length + ' nodes)');
