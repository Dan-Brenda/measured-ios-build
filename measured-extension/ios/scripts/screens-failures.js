#!/usr/bin/env node
/**
 * Phase 470 (run 106 lost this; Dan's answers, 2026-11-04): each failing test of "The screens for Dan"
 * step, from that step's own result bundle: its device, file, line and message, in the log, in the
 * run's summary and in a file kept with the pictures (for-dan/screens-failures.txt). The pictures are
 * not a gate, so this never fails the step itself.
 *
 *   node screens-failures.js <xcresulttool test-results JSON> <text file to write>
 */
const fs = require('fs');

function failuresOf(tree) {
  const failures = [];
  (function walk(node, test, device, result) {
    if (node.nodeType === 'Test Case') test = node.nodeIdentifier || node.name;
    if (node.nodeType === 'Device') device = node.name;
    if ((node.nodeType === 'Test Case' || node.nodeType === 'Device') && node.result) result = node.result;
    if (node.nodeType === 'Failure Message' && result === 'Failed' && !/^Test skipped/.test(node.name || '')) failures.push({ test, device, text: node.name });
    for (const child of node.children || []) walk(child, test, device, result);
  })({ children: tree.testNodes || [] });
  return failures;
}

// Phase 506: the smallest-iPhone gate reports through this too, under its own name (a third argument).
function reportOf(failures, title = 'The screens for Dan') {
  if (!failures.length) return `${title}: no failing test.\n`;
  const lines = failures.map((f) => `${f.device || '?'}: ${f.test}: ${String(f.text || '').replace(/\s+/g, ' ').trim()}`);
  return `${title}: ${failures.length} failure(s)\n${lines.join('\n')}\n`;
}

if (require.main === module) {
  const [from, to, title = 'The screens for Dan'] = process.argv.slice(2);
  let text;
  try {
    text = reportOf(failuresOf(JSON.parse(fs.readFileSync(from, 'utf8'))), title);
  } catch (err) {
    text = `${title}: the result bundle could not be read: ${err.message}\n`;
  }
  fs.writeFileSync(to, text);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### ${text}`);
}

module.exports = { failuresOf, reportOf };
