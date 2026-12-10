// Renders output/ad_report.html to output/ad_report.pdf using local headless Edge/Chrome.
// Zero extra dependencies, zero cost.
// Usage: node scripts/export-pdf.mjs [inputHtml] [outputPdf]

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const inputHtml = path.resolve(root, process.argv[2] || 'output/ad_report.html');
const outputPdf = path.resolve(root, process.argv[3] || 'output/ad_report.pdf');

if (!fs.existsSync(inputHtml)) {
  console.error('✗ HTML report not found:', inputHtml);
  process.exit(1);
}

const candidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

const browser = candidates.find((p) => fs.existsSync(p));
if (!browser) {
  console.error('✗ No Chrome/Edge executable found. Open the HTML report and use Ctrl+P -> Save as PDF.');
  process.exit(1);
}

fs.mkdirSync(path.dirname(outputPdf), { recursive: true });
const fileUrl = pathToFileURL(inputHtml).href;

execFileSync(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-pdf-header-footer',
    '--print-to-pdf=' + outputPdf,
    fileUrl,
  ],
  { stdio: 'pipe', timeout: 60000 },
);

if (!fs.existsSync(outputPdf) || fs.statSync(outputPdf).size === 0) {
  console.error('✗ PDF export failed: output file missing or empty.');
  process.exit(1);
}

console.log(
  '✓ PDF exported →',
  path.relative(root, outputPdf),
  '(' + fs.statSync(outputPdf).size + ' bytes via ' + path.basename(browser) + ')',
);
