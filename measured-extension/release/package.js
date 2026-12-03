#!/usr/bin/env node
/**
 * Phase 384: builds the Chrome Web Store package.
 *
 *   node release/package.js            -> dist/measured-<version>.zip
 *   node release/package.js --untrimmed  (the same files with the full brands.json,
 *                                         for measuring what the trim saves)
 *   node release/package.js --out <file>
 *   node release/package.js --target firefox  -> dist/measured-size-firefox-<version>.zip
 *                                         (Phase 399: the same files, with the manifest
 *                                         release/firefox.js generates; the Chrome
 *                                         package is unchanged by it)
 *
 * The package holds only what the extension runs, found from the extension
 * itself rather than listed by hand: the manifest; every script its content
 * scripts name; the popup page with every script and stylesheet it loads; the
 * icons; the files it makes web-accessible; and the data files the shipped
 * code reads by name (brands.json, garment-types.json, src/styleModifiers.json).
 * Since Phase 501, also the store directory, ios/shop/stores.json (UX-2: the popup reads it from UX-5).
 * Nothing else: no benchmark/, audits/, tests, docs, findings, snapshots, saved
 * pages, .personal-terms or scripts. A data file the code names but the package
 * lacks, or a listed file that is missing, stops the build.
 *
 * brands.json ships trimmed to the fields the extension can read
 * (release/trim-brands.js); the repository keeps the full file.
 *
 * Built from the working tree, so a phase can package and test its own work;
 * the report says which commit, and whether the tree had uncommitted changes.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const { writeZip, readZip } = require('./zip');
const { trimBrands, serialiseTrimmed } = require('./trim-brands');
const { stripComments } = require('./code-names');
const { serialiseFirefoxManifest } = require('./firefox');
// Phase 521 (Fix E, F10.8): the swim and underwear charts' own data file, by the name the app's staging gives it, and its
// shipped (trimmed) form; no file of the package names it but popup.js. Required when a package is built: the staging
// requires this file at load.
const apparelStage = () => require('../ios/scripts/stage');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const read = (rel) => fs.readFileSync(path.join(ROOT, ...rel.split('/')));
const exists = (rel) => fs.existsSync(path.join(ROOT, ...rel.split('/')));

/** Every file the extension runs, and why each is in. */
function packageFiles(manifest) {
  const why = new Map();
  const add = (rel, reason) => { const clean = rel.replace(/^\.?\//, ''); if (!why.has(clean)) why.set(clean, reason); };
  add('manifest.json', 'the manifest');
  // Phase 420: the background script that opens the card for the size pill (src/cardOpener.js).
  if (manifest.background && manifest.background.service_worker) add(manifest.background.service_worker, 'the background script (manifest)');
  for (const block of manifest.content_scripts || []) {
    for (const js of block.js || []) add(js, 'a content script (manifest)');
    for (const css of block.css || []) add(css, 'a content stylesheet (manifest)');
  }
  const iconSets = [manifest.icons || {}, (manifest.action && manifest.action.default_icon) || {}];
  for (const set of iconSets) for (const file of Object.values(set)) add(file, 'an icon (manifest)');
  for (const block of manifest.web_accessible_resources || []) for (const res of block.resources || []) add(res, 'web-accessible (manifest)');
  const popup = manifest.action && manifest.action.default_popup;
  if (popup) {
    add(popup, 'the popup page (manifest)');
    const html = read(popup).toString('utf8');
    for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) add(m[1], 'a popup script (popup.html)');
    for (const m of html.matchAll(/<link\b[^>]*\bhref="([^"]+)"/g)) add(m[1], 'a popup stylesheet (popup.html)');
  }
  // Phase 452: a developer-mode capture's scripts, which the card puts on a page by name
  // (src/pageScripts.js CAPTURE_SCRIPT_FILES), not through the manifest.
  const listed = read('src/pageScripts.js').toString('utf8').match(/const CAPTURE_SCRIPT_FILES = \[([^\]]*)\]/);
  if (listed) for (const m of listed[1].matchAll(/'([^']+)'/g)) add(m[1], 'a developer-mode capture script (src/pageScripts.js)');
  // Phase 501 (UX-2): the store directory, ios/shop/stores.json (made by ios/scripts/shop-stores.js), at the same
  // path, so the popup's "Where it works" list (UX-5) reads the app's own stores. A data file: no permission.
  add(STORE_DIRECTORY_FILE, 'the store directory (Phase 501): the stores, their lines and tiles, read by the popup from UX-5');
  // Data the shipped code reads by name: a string literal naming a .json file
  // in the extension folder. Read from the code with its comments out.
  const code = [...why.keys()].filter((f) => f.endsWith('.js')).map((f) => stripComments(read(f).toString('utf8'))).join('\n');
  for (const m of code.matchAll(/['"`]((?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.json)['"`]/g)) {
    if (exists(m[1])) add(m[1], 'data the shipped code reads');
  }
  return why;
}

function gitState() {
  try {
    const head = execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const dirty = !!execFileSync('git', ['-C', ROOT, 'status', '--porcelain', '--', '.'], { encoding: 'utf8' }).trim();
    return { head, dirty };
  } catch (err) {
    return { head: null, dirty: null };
  }
}

const TARGETS = ['chrome', 'firefox'];
const STORE_DIRECTORY_FILE = 'ios/shop/stores.json';

// Phase 508 (SU-2): the feature flags (src/featureFlags.js), one source of truth.
const FEATURE_FLAGS_FILE = 'src/featureFlags.js';
const FLAGS_LINE = /^const MEASURED_FEATURE_FLAGS = Object\.freeze\((\{[^\n]*\})\);\r?$/m;
const DEV_SWITCHES_ON = 'const MEASURED_FLAG_DEV_SWITCHES = true;';
// The release the flags wait for (SWIM_UNDERWEAR_PLAN.md, "How it ships": swimUnderwear stays off until 1.1.0).
const FLAGS_RELEASE = '1.1.0';

/** Whether version a ("1.0.8") comes before b ("1.1.0"). */
function versionBefore(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x < y;
  }
  return false;
}

/** The flags as the file sets them (its one JSON line), or a throw where the line isn't there once. */
function featureFlagsIn(text) {
  const all = String(text).match(new RegExp(FLAGS_LINE.source, 'gm')) || [];
  if (all.length !== 1) throw new Error(`${FEATURE_FLAGS_FILE}: the flags' line must be there exactly once (found ${all.length})`);
  return JSON.parse(String(text).match(FLAGS_LINE)[1]);
}

/**
 * Phase 508: the flags file as every package ships it: the developer switches off, so no store's build can be turned
 * on by a storage key; and no build at all, of any target, with a flag on before 1.1.0.
 */
function measuredFlagsForPackage(text, version) {
  const flags = featureFlagsIn(text);
  const on = Object.keys(flags).filter((name) => flags[name] === true);
  if (on.length && versionBefore(version, FLAGS_RELEASE)) {
    throw new Error(`${FEATURE_FLAGS_FILE}: ${on.join(', ')} on in ${version}, a release before ${FLAGS_RELEASE}`);
  }
  const at = text.indexOf(DEV_SWITCHES_ON);
  if (at < 0 || text.indexOf(DEV_SWITCHES_ON, at + 1) >= 0) throw new Error(`${FEATURE_FLAGS_FILE}: "${DEV_SWITCHES_ON}" must be there exactly once`);
  return text.replace(DEV_SWITCHES_ON, 'const MEASURED_FLAG_DEV_SWITCHES = false;');
}

function build({ trimmed = true, out = null, quiet = false, target: browserTarget = 'chrome' } = {}) {
  if (!TARGETS.includes(browserTarget)) throw new Error(`unknown --target ${browserTarget}: one of ${TARGETS.join(', ')}`);
  const log = quiet ? () => {} : console.log;
  const manifest = JSON.parse(read('manifest.json').toString('utf8'));
  const files = packageFiles(manifest);
  const missing = [...files.keys()].filter((f) => !exists(f));
  if (missing.length) throw new Error(`the manifest or popup names files that do not exist: ${missing.join(', ')}`);

  // Every shipped script parses, and still parses with its comments out (the
  // stripper the trim relies on did not eat code).
  const scripts = [...files.keys()].filter((f) => f.endsWith('.js'));
  for (const f of scripts) {
    const src = read(f).toString('utf8');
    new vm.Script(src, { filename: f });
    new vm.Script(stripComments(src), { filename: `${f} (comments stripped)` });
  }

  const entries = [];
  let brandsReport = null;
  for (const rel of [...files.keys()].sort()) {
    let data = read(rel);
    // Firefox: the same files, with the manifest generated for Firefox (release/firefox.js).
    if (rel === 'manifest.json' && browserTarget === 'firefox') data = Buffer.from(serialiseFirefoxManifest(manifest), 'utf8');
    // Phase 508: the flags with the developer switches off, and none on before 1.1.0 (measuredFlagsForPackage()).
    if (rel === FEATURE_FLAGS_FILE) data = Buffer.from(measuredFlagsForPackage(data.toString('utf8'), manifest.version), 'utf8');
    // Phase 521 (Fix E, the 1.1.0 audit's F10.8): the charts trimmed to what the code reads (shippedApparelCharts()), as
    // the app's garments.js ships them; the repository keeps the whole research record.
    if (rel === apparelStage().APPAREL_CHARTS) data = Buffer.from(JSON.stringify(apparelStage().shippedApparelCharts()), 'utf8');
    if (rel === 'brands.json' && trimmed) {
      // Phase 505: the shipped copy holds no record awaiting the bust reader (src/brandMatcher.js). Phase 512 (SU-9,
      // RULEBOOK 512.8): it keeps the apparel-only records for the swim and underwear card (shippedBrandData()); the
      // extension's own loads of it (content.js, popup.js) still read the published entries only, so no bra list changes.
      const full = require(path.join(ROOT, 'src', 'brandMatcher.js')).shippedBrandData(JSON.parse(data.toString('utf8')));
      const runtimeCode = scripts.map((f) => read(f).toString('utf8')).join('\n');
      const letterConsensus = require(path.join(ROOT, 'src', 'letterConsensus.js'));
      const { data: trim, report } = trimBrands(full, runtimeCode, letterConsensus);
      const text = serialiseTrimmed(trim);
      JSON.parse(text); // it must still be JSON
      brandsReport = { ...report, fullBytes: data.length, trimmedBytes: Buffer.byteLength(text) };
      data = Buffer.from(text, 'utf8');
    }
    entries.push({ name: rel, data });
  }
  const zip = writeZip(entries);
  const fileName = browserTarget === 'firefox' ? `measured-size-firefox-${manifest.version}` : `measured-${manifest.version}`;
  const target = out || path.join(ROOT, 'dist', `${fileName}${trimmed ? '' : '-untrimmed'}.zip`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, zip);
  // Read it back: what is written is what is reported.
  const back = readZip(zip);
  const git = gitState();
  const contents = back.map((e) => ({ name: e.name, bytes: e.data.length, compressed: e.compressedSize, why: files.get(e.name) }));
  const summary = {
    version: manifest.version, target: browserTarget, zip: path.relative(ROOT, target).replace(/\\/g, '/'), zipBytes: zip.length,
    files: contents.length, unpackedBytes: contents.reduce((s, e) => s + e.bytes, 0), trimmed, commit: git.head, dirty: git.dirty,
  };
  const listing = [
    `Measured ${summary.version} package${browserTarget === 'firefox' ? ' for Firefox' : ''}: ${summary.zip}`,
    `built from ${git.head ? git.head.slice(0, 7) : 'an unknown commit'}${git.dirty ? ' with uncommitted changes' : ''}; brands.json ${trimmed ? 'trimmed' : 'full'}`,
    `${summary.files} files, ${summary.unpackedBytes.toLocaleString('en-US')} bytes unpacked, ${summary.zipBytes.toLocaleString('en-US')} bytes zipped`,
    '',
    ...contents.map((e) => `${String(e.bytes).padStart(9)}  ${e.name}  (${e.why})`),
  ];
  if (brandsReport) {
    listing.push('', `brands.json: ${brandsReport.fullBytes.toLocaleString('en-US')} bytes in the repository, ${brandsReport.trimmedBytes.toLocaleString('en-US')} shipped`,
      `  top-level keys shipped: ${brandsReport.topKept.join(', ')}`,
      `  top-level keys left in the repository: ${brandsReport.topDropped.join(', ')}`,
      `  brand fields shipped (${brandsReport.brandFieldsKept.size}): ${[...brandsReport.brandFieldsKept.keys()].sort().join(', ')}`,
      `  brand fields left in the repository: ${brandsReport.brandFieldsDropped.size} names`,
      `  kept only because brandRecordsLetterSizing() reads them: ${brandsReport.keptForLetterSizing.length ? brandsReport.keptForLetterSizing.join(', ') : 'none'}`,
      `  brandRecordsLetterSizing() checked on all ${brandsReport.letterSizingChecked} brands, full against trimmed: identical`);
  }
  fs.writeFileSync(target.replace(/\.zip$/, '.contents.txt'), `${listing.join('\n')}\n`);
  log(listing.slice(0, 3).join('\n'));
  if (brandsReport) log(listing.slice(-7).join('\n'));
  log(`contents: ${path.relative(ROOT, target.replace(/\.zip$/, '.contents.txt'))}`);
  return { summary, contents, brandsReport, target };
}

// Phase 521: exported before a build runs, as the staging (required during a build, for the charts) requires this file.
module.exports = { build, packageFiles, TARGETS, STORE_DIRECTORY_FILE, FEATURE_FLAGS_FILE, FLAGS_RELEASE, versionBefore, featureFlagsIn, measuredFlagsForPackage };

if (require.main === module) {
  try {
    build({ trimmed: !flag('--untrimmed'), out: option('--out') ? path.resolve(option('--out')) : null, target: option('--target') || 'chrome' });
  } catch (err) {
    console.error(`package: ${err.message}`);
    process.exit(1);
  }
}

