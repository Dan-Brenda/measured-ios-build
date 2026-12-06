#!/usr/bin/env node
/**
 * Phase 506 (Dan's brief, 2026-11-15): the focused run, a short Mac run of only the UI tests a full run failed.
 *
 * Phase 502's run 3 passed every test but one check, which had counted Amazon's own search box; seeing the screens
 * and the smallest-iPhone gate would have taken a fourth full run of about 83 minutes. A focused run re-runs only the
 * named tests on the iPhone and the iPad, then the screens step and the gate: about 30 minutes (validation run 43750167630: 28.8).
 *
 * Its limits (RULEBOOK, "What Phase 506 added"): a pull request's branch only, never main; never signed, never
 * uploaded, never a release check; and only when
 *   1. the pull request had a full run whose app built and whose tests finished: its branch's latest full run of
 *      ios.yml, from the pull request or Run workflow (Phase 520, ANSWERS_520_RUN3: Phase 513's runs and Phase 520's
 *      run 3 were started with Run workflow, and a check of pull_request runs alone judged against an older run); never
 *      a run on main, a testflight=true run, a focused run, or a pictures-only run (record_guide, mockups);
 *   2. every test that run failed is among the tests asked for (every other test passed);
 *   3. since that run, nothing the app is built from changed: what the focused run builds (the branch's head)
 *      differs from what the full run built (the pull request merged into main as it was then) only in UI test
 *      files, their fixtures, node tests, files the app is not built from (records, docs, the benchmark's results),
 *      or the workflow's own steps and scripts (never stage.js or copy-staged.sh, which make the app).
 * Anything else needs a full run.
 *
 *   node ios/scripts/focused-run.js check --pr <number> --tests "<identifiers>"
 *       the rule above, for a pull request; prints the command to start the run when it is allowed, exits 1 when not.
 *       Sessions run it before asking for a focused run. Needs gh, and git with the pull request's commits.
 *   node ios/scripts/focused-run.js args "<identifiers>"
 *       (the workflow) the identifiers checked against the UI tests' sources, as xcodebuild's -only-testing
 *       arguments; exits 1 with the reason when one is wrong.
 *
 * Identifiers: MeasuredSizeUITests/<Class> or MeasuredSizeUITests/<Class>/<testMethod>, separated by spaces or
 * commas; "-only-testing:" in front and "()" after are accepted and dropped.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { workflowPaths, selected } = require('./changed-paths.js');
// Phase 537: the public copy the Mac runs happen in, and its commits' messages. Loaded lazily: the copy itself holds
// this file but not mirror.js.
const COPY = 'Dan-Brenda/measured-ios-build';
const readMessage = (message) => require('./mirror.js').readMessage(message);

const ROOT = path.resolve(__dirname, '..', '..');
const UI_TESTS = path.join(ROOT, 'ios', 'UITests');
const BUNDLE = 'MeasuredSizeUITests';
// Run in their own steps on every focused run, from the same build.
const OWN_STEPS = ['AppPolish464UITests/testScreensForDan', 'AppPolish464UITests/testHomeGuidesFitTheSmallestIPhone'];
const MAX_TESTS = 40;

/** The identifiers asked for, each { cls, method }, or throws with the reason. */
function parseTests(text, { sources = null } = {}) {
  const items = String(text || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)
    .map((s) => s.replace(/^-only-testing:/, '').replace(/\(\)$/, ''));
  if (!items.length) throw new Error('no test was named');
  if (items.length > MAX_TESTS) throw new Error(`${items.length} tests named; a focused run takes at most ${MAX_TESTS} (more is a full run)`);
  const src = sources || readSources();
  const out = [];
  for (const item of items) {
    const m = new RegExp(`^${BUNDLE}/([A-Za-z_][A-Za-z0-9_]*)(?:/(test[A-Za-z0-9_]*))?$`).exec(item);
    if (!m) throw new Error(`"${item}" is not ${BUNDLE}/<Class> or ${BUNDLE}/<Class>/<testMethod>`);
    const [, cls, method] = m;
    const file = Object.keys(src).find((f) => new RegExp(`\\bclass\\s+${cls}\\s*:\\s*XCTestCase\\b`).test(src[f]));
    if (!file) throw new Error(`no UI test class ${cls} in ios/UITests`);
    // The method inside that class: from its declaration to the next class's, if any.
    const start = src[file].search(new RegExp(`\\bclass\\s+${cls}\\s*:`));
    const nextClass = src[file].slice(start + 1).search(/\n(?:final\s+|private\s+|fileprivate\s+)*class\s+\w+/);
    const body = src[file].slice(start, nextClass < 0 ? undefined : start + 1 + nextClass);
    if (method && !new RegExp(`\\bfunc\\s+${method}\\s*\\(\\s*\\)`).test(body)) throw new Error(`${cls} (${file}) has no ${method}()`);
    // (A whole class is fine: the test step skips the screens, and the gate's test skips on a wider screen.)
    if (method && OWN_STEPS.includes(`${cls}/${method}`)) throw new Error(`${cls}/${method} runs in its own step on every focused run; leave it out`);
    if (!out.some((t) => t.cls === cls && t.method === method)) out.push({ cls, method: method || null });
  }
  return out;
}

function readSources(dir = UI_TESTS) {
  const out = {};
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.swift')) out[f] = fs.readFileSync(path.join(dir, f), 'utf8');
  return out;
}

const identifier = (t) => `${BUNDLE}/${t.cls}${t.method ? `/${t.method}` : ''}`;
const onlyTestingArgs = (tests) => tests.map((t) => `-only-testing:${identifier(t)}`).join(' ');

/** Whether a failed test ("ShopUITests/testX()" or "ShopUITests/testX") is among those asked for. */
function covers(tests, failed) {
  const [cls, method] = String(failed).replace(/\(\)$/, '').split('/');
  return tests.some((t) => t.cls === cls && (!t.method || t.method === method));
}

// --- What a changed file is, for the rule. Paths are the repository's (measured-extension/...). ---
const X = 'measured-extension/';
const TEST_ONLY = [
  (f) => f.startsWith(`${X}ios/UITests/`), // the UI tests and the expected words they read
  (f) => /^measured-extension\/ios\/.*\.test\.js$/.test(f), // node tests, never built
  (f) => f.startsWith(`${X}ios/shop/test-pages/`), // saved pages made for the UI tests (Debug builds only)
  (f) => f === `${X}ios/scan/stand-in-tags.json`, // the scanner's stand-in tags (Debug builds only)
  (f) => f.startsWith(`${X}benchmark/snapshots/`) || f === `${X}benchmark/lib/harness.js`, // the saved pages, the card reader the UI tests read with
];
const BUILD_SCRIPTS = [`${X}ios/scripts/stage.js`, `${X}ios/scripts/copy-staged.sh`];
const WORKFLOW_TOOLING = (f) => f === '.github/workflows/ios.yml' || (f.startsWith(`${X}ios/scripts/`) && !BUILD_SCRIPTS.includes(f));

/** Files the app is built from that the workflow's paths list leaves out (stage.js reads them). */
function stagedSources() {
  const stage = require('./stage.js');
  return [...stage.MY_SIZES_SOURCES, ...stage.SCAN_SOURCES].map((rel) => `${X}${rel}`);
}

/** Each changed file sorted: { test, workflow, notBuilt, built }. */
function sortChanges(files, patterns = workflowPaths(), staged = stagedSources()) {
  const out = { test: [], workflow: [], notBuilt: [], built: [] };
  for (const f of files) {
    if (TEST_ONLY.some((rule) => rule(f))) out.test.push(f);
    else if (WORKFLOW_TOOLING(f)) out.workflow.push(f);
    else if (selected(f, patterns) || staged.includes(f) || BUILD_SCRIPTS.includes(f)) out.built.push(f);
    else out.notBuilt.push(f);
  }
  return out;
}

/** The rule, on what is known: { ok, reasons, notes }. */
function judge({ fullRun, tests, changed }) {
  const reasons = [];
  const notes = [];
  if (!fullRun) {
    reasons.push('this pull request has had no full run (a full run of ios.yml on its branch, from the pull request or Run workflow, whose Mac job ran)');
    return { ok: false, reasons, notes };
  }
  if (!fullRun.built) reasons.push(`the full run ${fullRun.id} did not build the app (or its tests never ran)`);
  if (!fullRun.finished) reasons.push(`the full run ${fullRun.id}'s tests did not finish (stopped by a time limit or cancelled), so not every other test is known to pass`);
  // A run that ended "** TEST FAILED **" but named no failing test (its result bundle unread): which failed is unknown.
  if (fullRun.finished && fullRun.outcome === 'FAILED' && !fullRun.failed.length) reasons.push(`the full run ${fullRun.id} failed but its log names no failing test, so which tests failed is not known`);
  const missing = [...new Set(fullRun.failed.filter((f) => !covers(tests, f)))];
  if (missing.length) reasons.push(`the full run ${fullRun.id} also failed ${missing.join(', ')}, which is not asked for: every test it failed must be in the focused run`);
  const sorted = sortChanges(changed);
  if (sorted.built.length) reasons.push(`since the full run, files the app is built from changed: ${sorted.built.join(', ')}`);
  if (sorted.workflow.length) notes.push(`the workflow or its scripts changed since the full run (the focused run uses the branch's): ${sorted.workflow.join(', ')}`);
  if (sorted.test.length) notes.push(`test files and fixtures changed: ${sorted.test.join(', ')}`);
  if (sorted.notBuilt.length) notes.push(`${sorted.notBuilt.length} file(s) the app is not built from changed (records, docs)`);
  return { ok: reasons.length === 0, reasons, notes, sorted };
}

// --- Reading GitHub (gh) and git. ---
const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const git = (args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

/** What a simulator job's log says: { built, finished, failed, head, base }. */
function readJobLog(log) {
  const lines = log.split(/\r?\n/).map((l) => l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ''));
  const built = lines.some((l) => l === 'The app built and its UI tests ran.');
  const last = lines.map((l) => /^\*\* TEST (SUCCEEDED|FAILED) \*\*/.exec(l)).filter(Boolean).pop();
  const finished = Boolean(last);
  const outcome = last ? last[1] : null;
  const failed = [];
  for (const l of lines) {
    const m = /^ {2}.+?: ([A-Za-z_]\w*\/test\w*)\(\): /.exec(l);
    if (m && !failed.includes(m[1])) failed.push(m[1]);
  }
  const merge = lines.map((l) => /^HEAD is now at [0-9a-f]+ Merge ([0-9a-f]{40}) into ([0-9a-f]{40})/.exec(l)).find(Boolean);
  // Phase 520: the tests step's -only-testing arguments, from its env (ONLY): a focused run's tests, or a pictures-only
  // run's probe; empty on a full run.
  const only = lines.map((l) => /^ {2}ONLY: ?(.*)$/.exec(l)).filter(Boolean).map((m) => m[1].trim()).find(Boolean) || '';
  return { built, finished, outcome, failed, only, head: merge ? merge[1] : null, base: merge ? merge[2] : null };
}

/**
 * Phase 537 (Dan, 2026-12-03): the public copy runs its UI tests with -retry-tests-on-failure -test-iterations 2, so a
 * test that fails on timing gets one more try (a real bug fails both). From xcodebuild's log: { retried, failedTwice },
 * each a list of "Class/testMethod" (with " on '<device>'" when the log names devices): retried, a test that failed and
 * then passed; failedTwice, one that never passed. Either line form: "Test Case '-[Module.Class testMethod]' passed" (one
 * destination) or "Test case 'Class.testMethod()' passed on '<device>'" (several).
 */
function retriedFromLog(log) {
  const seen = new Map();
  const note = (key, outcome) => { if (!seen.has(key)) seen.set(key, []); seen.get(key).push(outcome); };
  // xcodebuild's own log, or a job log with GitHub's timestamp before each line.
  log = String(log).split(/\r?\n/).map((l) => l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, '')).join('\n');
  for (const m of String(log).matchAll(/^Test Case '-\[(?:[A-Za-z_]\w*\.)?([A-Za-z_]\w*) (test\w*)\]' (passed|failed)/gm)) note(`${m[1]}/${m[2]}`, m[3]);
  for (const m of String(log).matchAll(/^Test case '(?:[A-Za-z_]\w*\.)?([A-Za-z_]\w*)\.(test\w*)\(\)' (passed|failed) on '([^']+?)(?: - [^']*)?'/gm)) note(`${m[1]}/${m[2]} on '${m[4]}'`, m[3]);
  const retried = [];
  const failedTwice = [];
  for (const [key, outcomes] of seen) {
    if (!outcomes.includes('failed')) continue;
    if (outcomes[outcomes.length - 1] === 'passed') retried.push(key); else failedTwice.push(key);
  }
  return { retried, failedTwice };
}

/**
 * Phase 537 (Dan, 2026-12-03): one run's simulator jobs read as one (the public copy runs the iPhone and the iPad in a job
 * each): built and finished only when every job's were, failed when any failed, the failed tests of all, and named
 * tests (only) when any job ran only named tests.
 */
function mergeJobLogs(logs) {
  if (logs.length === 1) return logs[0];
  const failed = [];
  logs.forEach((l) => l.failed.forEach((t) => { if (!failed.includes(t)) failed.push(t); }));
  const outcomes = logs.map((l) => l.outcome);
  return {
    built: logs.every((l) => l.built),
    finished: logs.every((l) => l.finished),
    outcome: outcomes.includes(null) ? null : outcomes.includes('FAILED') ? 'FAILED' : 'SUCCEEDED',
    failed,
    only: (logs.find((l) => l.only) || {}).only || '',
    head: logs[0].head,
    base: logs[0].base,
  };
}

/**
 * Phase 520 (ANSWERS_520_RUN3): a run's inputs, from the Linux job's log (the focused-run step's env): { event,
 * onlyTests, testflight } as strings; testflight is '' on a pull_request run.
 */
function readChangesLog(log) {
  const lines = String(log).split(/\r?\n/).map((l) => l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ''));
  const value = (name) => {
    const m = lines.map((l) => new RegExp(`^ {2}${name}: ?(.*)$`).exec(l)).find(Boolean);
    return m ? m[1].trim() : null;
  };
  return { event: value('EVENT'), onlyTests: value('ONLY_TESTS') || '', testflight: value('TESTFLIGHT') || '' };
}

/**
 * Phase 520 (ANSWERS_520_RUN3): the branch's latest full run, from its runs of ios.yml listed newest first, each read by
 * read(run) as { changes: readChangesLog(...) or null, job: readJobLog(...) } (null where its Mac job never ran).
 * A full run is a finished pull_request or workflow_dispatch run on that branch, never main; a Run workflow run counts
 * only when its inputs were read and it was neither a focused nor a testflight=true run; no run counts whose tests step
 * ran only named tests (a focused run, or a pictures-only run's probe).
 */
function pickFullRun(runs, branch, read, { copy = false } = {}) {
  if (!branch || branch === 'main') return null;
  for (const run of runs) {
    if (run.status !== 'completed' || run.head_branch !== branch || !['pull_request', 'workflow_dispatch'].includes(run.event)) continue;
    const got = read(run);
    if (!got || !got.job) continue;
    const { changes, job } = got;
    // Phase 537: in the public copy every run is Run workflow and none can upload (it has no TestFlight input).
    if (run.event === 'workflow_dispatch' && (!changes || changes.onlyTests || (!copy && changes.testflight !== 'false'))) continue;
    if (job.only) continue;
    return { id: run.id, url: run.html_url, sha: run.head_sha, event: run.event, ...job };
  }
  return null;
}

/**
 * Whether every test a focused run named ran on each device, from xcodebuild's own log ("Test case
 * 'Class.method()' passed|failed|skipped on 'iPhone …'"): an identifier that matches nothing would otherwise let
 * xcodebuild run no test and still succeed. Returns the identifiers and devices that never ran, [] when all did.
 */
function missingFromLog(log, onlyArgs, devices = ['iPhone', 'iPad']) {
  const ran = [];
  for (const m of String(log).matchAll(/^Test [Cc]ase '-?\[?(?:[A-Za-z_]\w*\.)?([A-Za-z_]\w*)[. ](test\w*)(?:\(\))?\]?' (?:passed|failed|skipped) on '([^']+)'/gm)) ran.push({ cls: m[1], method: m[2], device: m[3] });
  // Phase 537 (Dan, 2026-12-03): the public copy runs one device a job, and with one destination xcodebuild writes
  // "Test Case '-[Module.Class testMethod]' passed (1.2 seconds)." with no device: that is the one device asked about.
  if (devices.length === 1) {
    for (const m of String(log).matchAll(/^Test Case '-\[(?:[A-Za-z_]\w*\.)?([A-Za-z_]\w*) (test\w*)\]' (?:passed|failed|skipped)/gm)) ran.push({ cls: m[1], method: m[2], device: devices[0] });
  }
  const missing = [];
  for (const arg of String(onlyArgs).split(/\s+/).filter(Boolean)) {
    const [, cls, method] = /^-only-testing:[A-Za-z_]\w*\/([A-Za-z_]\w*)(?:\/(\w+))?$/.exec(arg) || [];
    if (!cls) { missing.push(`${arg} (not an identifier)`); continue; }
    for (const device of devices) {
      if (!ran.some((r) => r.cls === cls && (!method || r.method === method) && r.device.startsWith(device))) missing.push(`${cls}${method ? `/${method}` : ''} on the ${device}`);
    }
  }
  return missing;
}

/**
 * Phase 537 (Dan, 2026-11-30): the runs are the public copy's (ios/scripts/mirror.js), looked up by the source branch's
 * name, which the copy's branch carries; what a run tested is the source commit its copy commit's message names.
 */
function lastFullRun(branch) {
  const runs = JSON.parse(gh(['api', `repos/${COPY}/actions/workflows/ios.yml/runs?branch=${encodeURIComponent(branch)}&per_page=50`])).workflow_runs || [];
  const found = pickFullRun(runs, branch, (run) => {
    const jobs = JSON.parse(gh(['api', `repos/${COPY}/actions/runs/${run.id}/jobs`])).jobs || [];
    // Phase 537 (Dan, 2026-12-03): one simulator job a device in the copy, read together (mergeJobLogs).
    const sims = jobs.filter((j) => /^Simulator build and UI tests/.test(j.name));
    if (!sims.length || sims.some((sim) => ['skipped', 'cancelled'].includes(sim.conclusion) || !sim.conclusion)) return null;
    const linux = jobs.find((j) => /^Does this push change what the app builds/.test(j.name));
    let changes = null;
    try { changes = linux ? readChangesLog(gh(['api', `repos/${COPY}/actions/jobs/${linux.id}/logs`])) : null; } catch (err) { changes = null; }
    return { changes, job: mergeJobLogs(sims.map((sim) => readJobLog(gh(['api', `repos/${COPY}/actions/jobs/${sim.id}/logs`])))) };
  }, { copy: true });
  if (!found) return null;
  const run = runs.find((r) => r.id === found.id);
  return { ...found, source: readMessage(run && run.head_commit && run.head_commit.message).source };
}

function check({ pr, testsText }) {
  const tests = parseTests(testsText);
  const info = JSON.parse(gh(['pr', 'view', String(pr), '--json', 'headRefName,headRefOid,baseRefName,state']));
  if (info.headRefName === 'main') throw new Error('a focused run never runs on main');
  try { git(['fetch', '--quiet', 'origin', info.headRefName, info.baseRefName]); } catch (err) { /* offline: use what is here */ }
  const fullRun = lastFullRun(info.headRefName);
  let changed = [];
  if (fullRun) {
    // Phase 537: what the copy's run built is the source commit its copy commit names.
    if (!fullRun.source) throw new Error(`the copy's run ${fullRun.id} names no source commit`);
    changed = git(['diff', '--name-only', fullRun.source, info.headRefOid]).split('\n').filter(Boolean);
  }
  const verdict = judge({ fullRun, tests, changed });
  console.log(`Pull request #${pr} (${info.headRefName}, head ${info.headRefOid}).`);
  if (fullRun) console.log(`Its last full run in the public copy: ${fullRun.id} (${fullRun.url}), source ${fullRun.source}:the app ${fullRun.built ? 'built' : 'did not build'}, its tests ${fullRun.finished ? 'finished' : 'did not finish'}, ${fullRun.failed.length ? `failed: ${fullRun.failed.join(', ')}` : 'none failed'}.`);
  for (const n of verdict.notes) console.log(`  note: ${n}`);
  if (!verdict.ok) {
    for (const r of verdict.reasons) console.log(`  NOT ALLOWED: ${r}`);
    const onlyTests = verdict.reasons.every((r) => /which is not asked for/.test(r));
    console.log(onlyTests ? 'Not allowed as asked: name every test the full run failed.' : `A focused run is not allowed here: this needs a full run in the public copy (node ios/scripts/mirror.js push ${info.headRefName}, then node ios/scripts/mirror.js run ${info.headRefName}; MAC_RUN_CHECK.md).`);
    return 1;
  }
  console.log('A focused run is allowed. Push the branch\'s head to the public copy and start it there (free; Parts 1 and 2 of the Mac-run check logged first):');
  console.log(`  node ios/scripts/mirror.js push ${info.headRefName}`);
  console.log(`  node ios/scripts/mirror.js run ${info.headRefName} --only "${tests.map(identifier).join(' ')}"`);
  return 0;
}

if (require.main === module) {
  const [command, ...rest] = process.argv.slice(2);
  const opt = (name) => { const at = rest.indexOf(`--${name}`); return at >= 0 ? rest[at + 1] : null; };
  try {
    if (command === 'args') {
      console.log(onlyTestingArgs(parseTests(rest.join(' '))));
      process.exit(0);
    } else if (command === 'ran') {
      // ran <xcodebuild.log> [--device iPhone|iPad] "<the -only-testing arguments>": exit 1 naming each named test that
      // never ran on a device (Phase 537: --device, the public copy's one device a job).
      const [logFile, ...args] = rest;
      const at = args.indexOf('--device');
      const devices = at >= 0 ? [args[at + 1]] : ['iPhone', 'iPad'];
      const only = at >= 0 ? args.filter((_, i) => i !== at && i !== at + 1) : args;
      const missing = missingFromLog(fs.readFileSync(logFile, 'utf8'), only.join(' '), devices);
      if (missing.length) {
        console.log(`A named test never ran: ${missing.join('; ')}`);
        process.exit(1);
      }
      console.log(`Every named test ran on ${devices.length === 1 ? `the ${devices[0]}` : 'the iPhone and the iPad'}.`);
      process.exit(0);
    } else if (command === 'retried') {
      // retried <xcodebuild.log> [<device>]: Markdown for the run's summary naming every test that needed its retry (Phase 537).
      const [logFile, device] = rest;
      const { retried, failedTwice } = retriedFromLog(fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '');
      const where = device ? ` (${device})` : '';
      const lines = [`### Tests that needed their retry${where}`, ''];
      if (retried.length) retried.forEach((t) => lines.push(`- ${t}: failed, then passed on its retry`)); else lines.push('- None: every test passed on its first try.');
      failedTwice.forEach((t) => lines.push(`- ${t}: failed both times`));
      console.log(lines.join('\n'));
      process.exit(0);
    } else if (command === 'check') {
      if (!opt('pr') || !opt('tests')) throw new Error('usage: focused-run.js check --pr <number> --tests "<identifiers>"');
      process.exit(check({ pr: opt('pr'), testsText: opt('tests') }));
    } else {
      throw new Error('usage: focused-run.js check --pr <number> --tests "<identifiers>" | args "<identifiers>"');
    }
  } catch (err) {
    console.error(`focused-run.js: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { parseTests, onlyTestingArgs, identifier, covers, sortChanges, judge, readJobLog, mergeJobLogs, retriedFromLog, readChangesLog, pickFullRun, missingFromLog, stagedSources, OWN_STEPS, BUNDLE, MAX_TESTS };
