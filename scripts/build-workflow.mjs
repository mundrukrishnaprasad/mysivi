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

const apifyUrl =
  "=https://api.apify.com/v2/acts/{{ $env.APIFY_ACTOR || 'apify~facebook-ads-scraper' }}/run-sync-get-dataset-items?token={{ $env.APIFY_TOKEN }}&maxTotalChargeUsd=0.5&timeout=300";

const targetAdLibraryUrl =
  'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=IN&is_targeted_country=false&media_type=all&q=%22MySivi%22&search_type=keyword_exact_phrase&sort_data[direction]=desc&sort_data[mode]=total_impressions';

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
            value: targetAdLibraryUrl,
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
  codeNode('Analyze Videos', '08-analyze-videos.js', [960, 300], 13),
  codeNode('Build Extract Prompt', '02-build-extract-prompt.js', [1200, 300], 5),
  codeNode('Gemini Extract', '07-gemini-call.js', [1440, 300], 6),
  codeNode('Parse Extract', '03-parse-extract.js', [1680, 300], 7),
  codeNode('Build Score Prompt', '04-build-score-prompt.js', [1920, 300], 8),
  codeNode('Gemini Score', '07-gemini-call.js', [2160, 300], 9),
  codeNode('Parse Score', '05-parse-score.js', [2400, 300], 10),
  codeNode('Build HTML Report', '06-build-html-report.js', [2640, 300], 11),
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
    position: [2880, 300],
  },
  sticky(
    'Note Setup',
    [
      'SETUP',
      '1. Copy .env.example to .env and fill APIFY_TOKEN + GEMINI_API_KEY',
      '2. Start n8n with: powershell -ExecutionPolicy Bypass -File scripts/setup.ps1',
      '3. Import this workflow -> Config already points to the MySivi IN Ad Library URL',
      '4. Execute workflow -> report lands in output/ad_report.html',
      '',
      'Cost guard: maxTotalChargeUsd=0.5 & resultsLimit=20 (~$0.12/run).',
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
      'Apify scrape -> normalize (DCO cards + CTAs) -> Gemini Video Analysis',
      '-> Gemini extract (hook/body/CTA/offer) -> Gemini score (weighted rubric) -> Report',
      '',
      'Batched video calls (2 videos/request) + 2 copy calls stay inside Gemini free tier.',
    ].join('\n'),
    [720, -140],
    1040,
    220,
    4,
    102,
  ),
  sticky(
    'Note Output',
    [
      'OUTPUT',
      'output/ad_report.html',
      '-> run `npm run pdf` (or Ctrl+P -> Save as PDF) -> output/ad_report.pdf',
      '',
      'Includes Hook, Extracted Body, CTA, Offer, Video insights, and Best Ad.',
    ].join('\n'),
    [2400, -140],
    600,
    220,
    6,
    103,
  ),
];

const connections = {
  'Manual Trigger': { main: [[{ node: 'Config', type: 'main', index: 0 }]] },
  Config: { main: [[{ node: 'Apify Scrape', type: 'main', index: 0 }]] },
  'Apify Scrape': { main: [[{ node: 'Split & Clean', type: 'main', index: 0 }]] },
  'Split & Clean': { main: [[{ node: 'Analyze Videos', type: 'main', index: 0 }]] },
  'Analyze Videos': { main: [[{ node: 'Build Extract Prompt', type: 'main', index: 0 }]] },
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
