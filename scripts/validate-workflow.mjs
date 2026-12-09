// Validates the generated workflow: JSON shape, unique names, connection targets,
// and JS syntax of every Code node.
// Run: node scripts/validate-workflow.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'workflow', 'mysivi-ad-intel.n8n.json');

const workflow = JSON.parse(fs.readFileSync(file, 'utf8'));
const problems = [];

const names = new Set();
for (const node of workflow.nodes) {
  if (names.has(node.name)) problems.push('Duplicate node name: ' + node.name);
  names.add(node.name);

  if (node.type === 'n8n-nodes-base.code') {
    const code = node.parameters && node.parameters.jsCode;
    if (!code) {
      problems.push('Empty jsCode: ' + node.name);
      continue;
    }
    try {
      // n8n runs Code nodes in an async context, so top-level await is valid.
      // Parse only - never execute.
      new Function('$input', '$', 'return (async () => {\n' + code + '\n})();');
    } catch (err) {
      problems.push('Syntax error in ' + node.name + ': ' + err.message);
    }
  }
}

for (const [source, outputs] of Object.entries(workflow.connections || {})) {
  if (!names.has(source)) problems.push('Connection from unknown node: ' + source);
  for (const branches of outputs.main || []) {
    for (const target of branches || []) {
      if (!names.has(target.node)) {
        problems.push('Connection to unknown node: ' + target.node + ' (from ' + source + ')');
      }
    }
  }
}

if (problems.length) {
  for (const problem of problems) console.error('✗ ' + problem);
  process.exit(1);
}

const codeNodes = workflow.nodes.filter((n) => n.type === 'n8n-nodes-base.code').length;
console.log('✓ Workflow valid: ' + workflow.nodes.length + ' nodes (' + codeNodes + ' code nodes), all connections resolve');
