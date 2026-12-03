#!/usr/bin/env node
/**
 * Phase 406: whether a push changed a file the iOS app is built from.
 *
 *   git diff --name-only <before> <after> | node measured-extension/ios/scripts/changed-paths.js
 *
 * Reads the list of files the app is built from, ios/scripts/app-paths.txt
 * (Phase 537: until then ios.yml's pull_request `paths:`, a trigger Dan removed so a
 * push never starts a paid Mac run), so there is one list, and applies it as GitHub did: each pattern in order,
 * a later one overriding an earlier, `**` any folders, `*` anything but a
 * slash, and `!` taking a file back out. Prints the files that match. Exits 0
 * when at least one does (the Mac job runs), 1 when none does.
 *
 * GitHub applies that list to a pull request's whole diff, so once a pull
 * request touched a bundled file every later push started a Mac run, a
 * records-only push included (Phase 402's second run). ios.yml's "changes" job
 * asks this about the push's own files instead.
 */
const fs = require('fs');
const path = require('path');

const WORKFLOW = path.resolve(__dirname, '..', '..', '..', '.github', 'workflows', 'ios.yml');
const APP_PATHS = path.join(__dirname, 'app-paths.txt');

/** Phase 537: the list's patterns, in order, as written (a leading ! kept). */
function appPaths(text = fs.readFileSync(APP_PATHS, 'utf8')) {
  return String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/** The pull_request paths of a workflow file, in order, as written (a leading ! kept): the list's old home, read where a
 * workflow still has one (focused-run.js's older tests); with no argument, the list in app-paths.txt. */
function workflowPaths(yml) {
  if (yml === undefined) return appPaths();
  const lines = yml.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^ {2}pull_request:\s*$/.test(l));
  const out = [];
  if (start < 0) return out;
  let inPaths = false;
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) || /^ {2}\S/.test(line)) break; // the next event or top-level key
    if (/^ {4}paths:\s*$/.test(line)) { inPaths = true; continue; }
    if (!inPaths) continue;
    const m = line.match(/^ {6}- '([^']+)'\s*$/);
    if (m) out.push(m[1]);
    else if (/^ {4}\S/.test(line)) break;
  }
  return out;
}

/** A GitHub path pattern as a regular expression. */
function patternToRegExp(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*') {
      re += '.*';
      i += 1;
      if (pattern[i + 1] === '/') i += 1; // "**/" also matches no folder at all
    } else if (c === '*') {
      re += '[^/]*';
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

/** Whether `file` is selected by the patterns, the last matching one deciding. */
function selected(file, patterns) {
  let hit = false;
  for (const p of patterns) {
    const negated = p.startsWith('!');
    if (patternToRegExp(negated ? p.slice(1) : p).test(file)) hit = !negated;
  }
  return hit;
}

if (require.main === module) {
  const patterns = workflowPaths();
  if (!patterns.length) {
    console.error('changed-paths.js: no paths found in ios/scripts/app-paths.txt; building to be safe');
    process.exit(0);
  }
  const files = fs.readFileSync(0, 'utf8').split(/\r?\n/).map((f) => f.trim()).filter(Boolean);
  const hits = files.filter((f) => selected(f, patterns));
  if (hits.length) console.log(`The app is built from: ${hits.join(', ')}`);
  else console.log(`None of the ${files.length} changed files is one the app is built from.`);
  process.exit(hits.length ? 0 : 1);
}

module.exports = { workflowPaths, appPaths, patternToRegExp, selected, WORKFLOW, APP_PATHS };
