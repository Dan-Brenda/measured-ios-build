#!/usr/bin/env node
/**
 * Phase 398: stages what the iOS app bundles, from this repository, before
 * Xcode builds it. Nothing staged is committed: the extension and the
 * calculator always come from the tree being built (main, for TestFlight).
 *
 *   node ios/scripts/stage.js [--out <folder>]     (default ios/build/staged)
 *
 *   <out>/extension/    the Chrome package, unzipped: built by
 *                       release/package.js's own build(), so the Safari
 *                       extension ships exactly the files, and the trimmed
 *                       brands.json, that the Chrome package ships. Phase
 *                       419: its manifest.json alone is Safari's own copy,
 *                       which adds the nativeMessaging permission (and
 *                       nothing else), so the popup can reach the extension's
 *                       native handler, where her measurements are shared
 *                       with the app (safariManifest()); the Chrome and
 *                       Firefox manifests never ask for it
 *   <out>/calculator/  the calculator's engine: the site's
 *                       bra-size-calculator.js and -data.js as built in
 *                       release/site/, which Home and My sizes run (Phase
 *                       421: the calculator's own page is no longer staged)
 *   <out>/shop/app/     Phase 400: the Shop tab's own files, ios/shop/
 *                       shop-bridge.js and flags.json, in every build;
 *                       Phase 412: stores.json (the Shop home's stores) and
 *                       size-bar.js (the size bar's reader of the card)
 *   <out>/shop/test/    Phase 400, Debug builds only: the retailer
 *                       benchmark's card reader (readCardInPage, from
 *                       benchmark/lib/harness.js) and the saved store pages
 *                       the UI tests load (benchmark snapshots, their
 *                       stylesheets put in the page)
 *   <out>/guide/        Phase 406: the setup guide's pictures, ios/guide/*.webp,
 *                       in every build (audits/help-pictures.py makes them)
 *   <out>/mysizes/      Phase 410: the My sizes tab's my-sizes.js, the fit
 *                       API's answers (release/api/answers.js) then
 *                       ios/mysizes/answers.js, in every build; the app runs
 *                       it after the calculator's two built files, so the
 *                       engine is the calculator's, never a second copy
 *   <out>/staged.json   what was staged: the version, the commit, the
 *                       package's size and sha256, every file
 *
 * The Xcode project's "Copy the staged …" build phases (ios/scripts/
 * copy-staged.sh) copy these into the app and the extension, and stop the
 * build if they are missing. Run release/site.js first when the site's
 * calculator files are stale; release/calculator.test.js checks they are not.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const IOS = path.join(ROOT, 'ios');
const SITE = path.join(ROOT, 'release', 'site');
const { build } = require(path.join(ROOT, 'release', 'package.js'));
const { readZip } = require(path.join(ROOT, 'release', 'zip.js'));

const CALCULATOR_SCRIPTS = ['bra-size-calculator-data.js', 'bra-size-calculator.js'];
const APP_FILES = ['index.html', 'app.js'];
// Phase 400: the Shop tab.
const SHOP = path.join(IOS, 'shop');
const SHOP_APP_FILES = ['shop-bridge.js', 'flags.json', 'stores.json', 'size-bar.js'];
// The saved store pages the Shop tab's UI tests load (benchmark snapshots).
// Phase 418: and Macy's Elomi Morgan, whose sizes are buttons, for "Show me on the page".
const SHOP_FIXTURES = ['amazon-B00DS4V7HU', 'macys-12672574'];
// Phase 520 (Fix C of the 1.1.0 audit; F6.1 / F11.1, F6.4): two of the swim and underwear gate's frozen iPhone pages
// (benchmark/swim-underwear/pages/), so a UI test opens a swim listing in the Shop tab: Victoria's Secret's bikini bottom
// (the audit's own case: no hips saved, the bar asks) and Calypsa's set with a picker for each piece ("Top L · Bottom M").
// The iPad's Shop tab asks for the desktop page, as Safari does there (ShopModel.safariName), so it loads each page's
// computer capture (the pre-run review, Part 2).
const SHOP_SWIM_FIXTURES = ['vs-swim-bikini-bottom-iphone', 'calypsa-swim-set-two-pickers-iphone', 'vs-swim-bikini-bottom-computer', 'calypsa-swim-set-two-pickers-computer'];
// Phase 420: saved pages made here rather than from a snapshot (ios/shop/test-pages/):
// a store's videos, the clip put in the page (a saved page's loads are blocked).
const SHOP_TEST_PAGES = [{ id: 'store-videos', url: 'https://www.skims.com/products/measured-test-store-videos', clip: 'store-video.mp4', slot: '__STORE_VIDEO_BASE64__' }];
// Phase 406: the setup guide's pictures, real screenshots cropped and outlined.
const GUIDE = path.join(IOS, 'guide');
// Phase 410: the My sizes tab, the fit API's answers then the tab's own. Phase 460: first, the
// card's two lines about her own size (the size she wears now, when she measured), in its words.
const MY_SIZES_SOURCES = ['src/measuredNotes.js', 'release/api/answers.js', 'ios/mysizes/answers.js'];
const MY_SIZES_FILE = 'my-sizes.js';
// Phase 485: the in-store scanner's script, scan.js: the bra size translator's published brand
// list and its table of labels (Phase 475, as release/site.js builds them), then ios/scan/answers.js.
// It runs in My sizes' context, after my-sizes.js, when the scanner first opens.
const SCAN_SOURCES = ['release/site/bra-size-translator.js', 'release/site/bra-size-translator-data.js', 'ios/scan/answers.js'];
const SCAN_FILE = 'scan.js';
// Phase 513 (SU-10 and SU-11): the app's swim and underwear sizes, garments.js: the charts on file and the brands they
// reach, then the swim and underwear card's own code and the app's. It runs in My sizes' context, after my-sizes.js and
// before scan.js, and only with the swimUnderwear flag on (ios/App/MySizesEngine.swift); with it off nothing loads it.
const GARMENTS_SOURCES = ['src/garmentCard.js', 'src/addHipsPiece.js', 'src/wrongSizeReport.js', 'ios/mysizes/garments.js'];
const GARMENTS_FILE = 'garments.js';
// The swim and underwear charts' data file, read here once (garmentsFiles()); popup.js is the only other file naming it.
const APPAREL_CHARTS = 'apparel-charts.json';

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

// Phase 419: the one permission Safari's copy of the manifest adds. Apple: "To
// enable sending messages from JavaScript to the native app extension, add
// nativeMessaging to the list of permissions in the manifest.json file."
const SAFARI_ADDED_PERMISSIONS = ['nativeMessaging'];

/**
 * Phase 419: Safari's copy of the Chrome package's manifest.json: the same
 * JSON, laid out the same way (two-space indent, the file's own line endings),
 * with SAFARI_ADDED_PERMISSIONS at the end of "permissions". Refuses a manifest
 * that already asks for one, or that this would change in any other way.
 */
function safariManifest(data) {
  const text = data.toString('utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const manifest = JSON.parse(text);
  const layout = (m) => `${JSON.stringify(m, null, 2)}\n`.replace(/\n/g, eol);
  if (layout(manifest) !== text) throw new Error('manifest.json is not laid out as JSON.stringify(m, null, 2), so its Safari copy would change more than its permissions');
  if (!Array.isArray(manifest.permissions)) throw new Error('manifest.json has no permissions list');
  const already = SAFARI_ADDED_PERMISSIONS.filter((p) => manifest.permissions.includes(p));
  if (already.length) throw new Error(`manifest.json already asks for ${already.join(', ')}: Chrome and Firefox must not`);
  manifest.permissions = [...manifest.permissions, ...SAFARI_ADDED_PERMISSIONS];
  return Buffer.from(layout(manifest), 'utf8');
}

function writeFile(dir, rel, data) {
  const target = path.join(dir, ...rel.split('/'));
  if (!path.resolve(target).startsWith(path.resolve(dir) + path.sep)) throw new Error(`${rel} escapes ${dir}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}

/**
 * The calculator's engine for the app: the site's two built files, as they
 * are (MySizesEngine.swift runs them for Home and My sizes). Phase 421 (the
 * cleanup Dan decided at the merge of Phase 415): the calculator's own page,
 * its styles and its wiring (ios/calculator/index.html and app.js) are no
 * longer staged; the app never opened them once the calculator was folded into
 * "Update measurements".
 */
function calculatorFiles() {
  const files = CALCULATOR_SCRIPTS.map((name) => [name, fs.readFileSync(path.join(SITE, name))]);
  for (const [name, data] of files) {
    if (/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket)\b/.test(data.toString('utf8'))) throw new Error(`${name} could send something`);
  }
  return files;
}

/**
 * Phase 400: the Shop tab's files. app/ goes in every build: the bridge that
 * stands in for the extension's messaging and storage, and the list of stores
 * that work best in Safari. test/ goes in Debug builds only
 * (ios/scripts/copy-staged.sh): the retailer benchmark's own card reader, so
 * the UI tests and the flag list's survey read the Shop tab's card exactly as
 * the benchmark reads the extension's, and the saved pages the UI tests load,
 * each a benchmark snapshot with its recorded stylesheets put in the page.
 */
function shopFiles() {
  const app = SHOP_APP_FILES.map((name) => [`app/${name}`, fs.readFileSync(path.join(SHOP, name))]);
  const flags = JSON.parse(app.find(([name]) => name === 'app/flags.json')[1].toString('utf8'));
  if (!Array.isArray(flags.stores)) throw new Error('ios/shop/flags.json has no stores list');
  const stores = JSON.parse(app.find(([name]) => name === 'app/stores.json')[1].toString('utf8'));
  if (!Array.isArray(stores.stores) || !stores.stores.length) throw new Error('ios/shop/stores.json has no stores');
  const harness = require(path.join(ROOT, 'benchmark', 'lib', 'harness.js'));
  const reader = [
    '// Staged by ios/scripts/stage.js from benchmark/lib/harness.js, for Debug builds only:',
    "// the retailer benchmark's own card reader, so the Shop tab's card is read as the extension's is.",
    `var measuredReadCard = ${harness.readCardInPage.toString()};`,
    `var measuredCardSettled = ${harness.cardSettled.toString()};`,
    `var measuredBlockedReason = ${harness.blockedReason.toString()};`,
    '',
  ].join('\n');
  const test = [['test/card-reader.js', Buffer.from(reader, 'utf8')]];
  for (const id of [...SHOP_FIXTURES, ...SHOP_SWIM_FIXTURES]) {
    const snapshot = harness.loadSnapshot(SHOP_SWIM_FIXTURES.includes(id) ? path.join(ROOT, 'benchmark', 'swim-underwear', 'pages', `${id}.json.gz`) : id);
    if (!snapshot) throw new Error(`the benchmark snapshot ${id} is missing`);
    const styles = Object.values(snapshot.resources || {})
      .filter((r) => r && r.kind === 'stylesheet' && r.asset)
      .map((r) => `<style>${harness.loadAsset(r.asset).toString('utf8').replace(/<\/style/gi, '<\\/style')}</style>`)
      .join('\n');
    const html = harness.loadAsset(snapshot.htmlAsset).toString('utf8');
    const page = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, () => `${styles}\n</head>`) : styles + html;
    const meta = { id, url: snapshot.finalUrl || snapshot.url, capturedAt: snapshot.capturedAt };
    test.push([`test/fixtures/${id}.html`, Buffer.from(page, 'utf8')]);
    test.push([`test/fixtures/${id}.json`, Buffer.from(`${JSON.stringify(meta, null, 1)}\n`, 'utf8')]);
  }
  for (const { id, url, clip, slot } of SHOP_TEST_PAGES) {
    const pages = path.join(SHOP, 'test-pages');
    const html = fs.readFileSync(path.join(pages, `${id}.html`), 'utf8');
    if (!html.includes(slot)) throw new Error(`ios/shop/test-pages/${id}.html has no ${slot}`);
    const page = html.replace(slot, () => fs.readFileSync(path.join(pages, clip)).toString('base64'));
    test.push([`test/fixtures/${id}.html`, Buffer.from(page, 'utf8')]);
    test.push([`test/fixtures/${id}.json`, Buffer.from(`${JSON.stringify({ id, url }, null, 1)}\n`, 'utf8')]);
  }
  // Phase 485: the scanner's stand-in tags (ios/scan/stand-in-tags.json), text only, for -scanStandIn in Debug builds.
  const tags = JSON.parse(fs.readFileSync(path.join(IOS, 'scan', 'stand-in-tags.json'), 'utf8'));
  if (!tags.tags || !Object.keys(tags.tags).length) throw new Error('ios/scan/stand-in-tags.json has no tags');
  test.push(['test/scan-tags.json', Buffer.from(`${JSON.stringify(tags, null, 1)}\n`, 'utf8')]);
  return [...app, ...test];
}

/**
 * Phase 406: the setup guide's pictures (ios/guide/), every one a WebP the
 * guide names (App/SetupGuideView.swift); none is allowed to be empty.
 */
function guideFiles() {
  const names = fs.readdirSync(GUIDE).filter((f) => /^(iphone|ipad)-[a-z0-9-]+\.webp$/.test(f)).sort();
  if (!names.length) throw new Error('ios/guide/ has no pictures');
  return names.map((name) => {
    const data = fs.readFileSync(path.join(GUIDE, name));
    if (data.length < 100 || data.toString('ascii', 8, 12) !== 'WEBP') throw new Error(`ios/guide/${name} is not a WebP picture`);
    return [name, data];
  });
}

/**
 * Phase 410: the scripts the My sizes tab runs, in the order it runs them
 * (ios/App/MySizesEngine.swift), each in one shared JavaScriptCore context as
 * a page runs scripts: the calculator's data and engine, as staged for the
 * Calculator tab, then my-sizes.js. Returns a Node sandbox loaded the same way.
 */
const MY_SIZES_LOAD_ORDER = ['calculator/bra-size-calculator-data.js', 'calculator/bra-size-calculator.js', `mysizes/${MY_SIZES_FILE}`];
function loadMySizes(read) {
  const vm = require('vm');
  const sandbox = vm.createContext({});
  for (const rel of MY_SIZES_LOAD_ORDER) new vm.Script(read(rel).toString('utf8'), { filename: rel }).runInContext(sandbox);
  return sandbox;
}

/**
 * Phase 410: the My sizes tab's script, my-sizes.js: release/api/answers.js
 * (the fit API's answers: each size with its rating, badge and "Why") and
 * ios/mysizes/answers.js, as they are. It is checked here as the app runs it,
 * after the calculator's built files: it must load, answer a demo body for
 * every brand, and hold nothing that could send anything.
 */
function mySizesFiles(calculator) {
  const header = `/* Measured Size's My sizes tab (Phase 410). Staged by ios/scripts/stage.js: ${MY_SIZES_SOURCES.join(', then ')}, as they are. It runs after the calculator's bra-size-calculator-data.js and bra-size-calculator.js. Not edited by hand. */\n`;
  const script = header + MY_SIZES_SOURCES.map((rel) => `/* ${rel} */\n${fs.readFileSync(path.join(ROOT, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n')}\n`).join('');
  if (/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|importScripts)\s*\(/.test(script)) throw new Error(`${MY_SIZES_FILE} could send something`);
  const files = new Map(calculator.map(([name, data]) => [`calculator/${name}`, data]));
  files.set(`mysizes/${MY_SIZES_FILE}`, Buffer.from(script, 'utf8'));
  const sandbox = loadMySizes((rel) => files.get(rel));
  const answer = JSON.parse(require('vm').runInContext('mySizesList(JSON.stringify({ underbust: 32, bust: 38, unit: "in" }))', sandbox));
  const brands = require('vm').runInContext('MEASURED_CALCULATOR_DATA.brandData.brands.length', sandbox);
  if (!answer.ok || answer.brands.length !== brands) throw new Error(`${MY_SIZES_FILE} did not answer a demo body for every brand`);
  return [[MY_SIZES_FILE, Buffer.from(script, 'utf8')]];
}

/**
 * Phase 485: the translator's brand list and labels, read from its two published files (release/site/,
 * which release/translator.test.js holds equal to what the fit API's code gives today): the list as the
 * page searches it, and of its table only what reads a label (the base sizes, each band and cup brand's
 * label for each, and its own European labels), not the answers, which the scanner never uses.
 */
function translatorTable() {
  const vm = require('vm');
  const sandbox = vm.createContext({});
  for (const rel of SCAN_SOURCES.slice(0, 2)) new vm.Script(fs.readFileSync(path.join(ROOT, ...rel.split('/')), 'utf8'), { filename: rel }).runInContext(sandbox);
  const brands = vm.runInContext('MEASURED_TRANSLATOR_BRANDS', sandbox);
  const table = vm.runInContext('MEASURED_TRANSLATOR_TABLE', sandbox);
  if (!brands || !Array.isArray(brands.list) || !brands.list.length) throw new Error('the translator\'s brand list is empty');
  if (!table || !Array.isArray(table.sizes) || !table.labels) throw new Error('the translator\'s table has no labels');
  return {
    brands: { list: brands.list.map((b) => ({ id: b.id, name: b.name, aliases: b.aliases || [], ...(b.own ? { own: b.own } : {}) })) },
    table: { sizes: table.sizes, labels: table.labels, own: table.own || {} },
  };
}

/**
 * Phase 485: the scanner's script, scan.js, checked as the app runs it (after the calculator's two
 * built files and my-sizes.js): it must load, read a demo tag for a demo body, and hold nothing that
 * could send anything.
 */
function scanFiles(calculator, mySizes) {
  const { brands, table } = translatorTable();
  const header = `/* Measured Size's in-store scanner (Phase 485). Staged by ios/scripts/stage.js: the bra size translator's published brand list and its table of labels (${SCAN_SOURCES.slice(0, 2).join(', ')}), then ${SCAN_SOURCES[2]}, as it is. It runs after the calculator's two built files and my-sizes.js. Not edited by hand. */\n`;
  const script = `${header}var MEASURED_SCAN_BRANDS = ${JSON.stringify(brands)};\nvar MEASURED_SCAN_TABLE = ${JSON.stringify(table)};\n/* ${SCAN_SOURCES[2]} */\n${fs.readFileSync(path.join(ROOT, ...SCAN_SOURCES[2].split('/')), 'utf8').replace(/\r\n/g, '\n')}\n`;
  if (/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|importScripts)\s*\(/.test(script) || /\b(?:localStorage|indexedDB)\b/.test(script)) throw new Error(`${SCAN_FILE} could send or store something`);
  const files = new Map(calculator.map(([name, data]) => [`calculator/${name}`, data]));
  mySizes.forEach(([name, data]) => files.set(`mysizes/${name}`, data));
  files.set(`mysizes/${SCAN_FILE}`, Buffer.from(script, 'utf8'));
  const sandbox = loadMySizes((rel) => files.get(rel));
  require('vm').runInContext(files.get(`mysizes/${SCAN_FILE}`).toString('utf8'), sandbox);
  const answer = JSON.parse(require('vm').runInContext('scanTag(JSON.stringify({ underbust: 32, bust: 38, unit: "in" }), JSON.stringify(["Wacoal", "32DDD", "underwire bra"]), "{}", "1")', sandbox));
  if (answer.kind !== 'answer' || answer.big !== '32DDD') throw new Error(`${SCAN_FILE} did not read a demo tag for a demo body`);
  return [[SCAN_FILE, Buffer.from(script, 'utf8')]];
}

/**
 * Phase 513: the swim and underwear charts and the brands they reach (each record with a chart, a bra record or an
 * apparel-only one, never one awaiting the bust reader: src/brandMatcher.js apparelBrandEntries()), as the popup's card
 * reads them.
 */
function apparelData() {
  const { apparelBrandEntries } = require(path.join(ROOT, 'src', 'brandMatcher.js'));
  const charts = JSON.parse(fs.readFileSync(path.join(ROOT, APPAREL_CHARTS), 'utf8')).charts || [];
  const withChart = new Set(charts.map((c) => c.brand_id));
  const brandData = JSON.parse(fs.readFileSync(path.join(ROOT, 'brands.json'), 'utf8'));
  const brands = apparelBrandEntries(brandData.brands || []).filter((b) => withChart.has(b.id))
    // Phase 543: and a brand's own possessive where its record gives one ("SKIMS'"), for My sizes' lines.
    .map((b) => ({ id: b.id, name: b.display_name, aliases: b.aliases || [], ...(b.possessive ? { possessive: b.possessive } : {}) }));
  return { charts, brands };
}

/**
 * Phase 521 (Fix E, the 1.1.0 audit's F10.8, the coordinator's decision under Dan's go-ahead of 2026-11-24): the charts as
 * they ship, in the app's garments.js and in both extension packages (release/package.js): each trimmed by the site's
 * trimChart() (release/garments/data.js) to what the code reads, the research record (notes, sources but their kind,
 * conflicts, the copies' folders, the merge records named) left in the repository. The file's own top-level note goes
 * too; its schema_version stays.
 */
function shippedApparelCharts() {
  const { trimChart } = require(path.join(ROOT, 'release', 'garments', 'data.js'));
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, APPAREL_CHARTS), 'utf8'));
  return { schema_version: file.schema_version, charts: (file.charts || []).map(trimChart) };
}

/**
 * Phase 513: garments.js, checked as the app runs it (after the calculator's two built files and my-sizes.js, before
 * scan.js): it must load, give the demo body her usual swim and underwear sizes, and hold nothing that could send or
 * store anything.
 */
function garmentsFiles(calculator, mySizes) {
  const header = `/* Measured Size's swim and underwear sizes in the app (Phase 513). Staged by ios/scripts/stage.js: the swim and underwear charts on file and the brands they reach, then ${GARMENTS_SOURCES.join(', then ')}, as they are. It runs after the calculator's two built files and my-sizes.js, only with the swimUnderwear flag on. Not edited by hand. */\n`;
  // Phase 521 (F10.8): the charts trimmed as they ship (shippedApparelCharts()).
  const shipped = apparelData();
  shipped.charts = shippedApparelCharts().charts;
  const script = `${header}var MEASURED_APPAREL = ${JSON.stringify(shipped)};\n`
    + GARMENTS_SOURCES.map((rel) => `/* ${rel} */\n${fs.readFileSync(path.join(ROOT, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n')}\n`).join('');
  if (/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|importScripts)\s*\(/.test(script) || /\b(?:localStorage|indexedDB)\b/.test(script)) throw new Error(`${GARMENTS_FILE} could send or store something`);
  const files = new Map(calculator.map(([name, data]) => [`calculator/${name}`, data]));
  mySizes.forEach(([name, data]) => files.set(`mysizes/${name}`, data));
  const sandbox = loadMySizes((rel) => files.get(rel));
  require('vm').runInContext(script, sandbox, { filename: GARMENTS_FILE });
  const answer = JSON.parse(require('vm').runInContext('mySizesGarments(JSON.stringify({ underbust: 32, bust: 38, waist: 29, hips: 40.5, unit: "in" }))', sandbox));
  if (!answer.ok || !answer.usual.underwear.size || !answer.usual.swim_top.size) throw new Error(`${GARMENTS_FILE} did not give a demo body her usual swim and underwear sizes`);
  return [[GARMENTS_FILE, Buffer.from(script, 'utf8')]];
}

function stage(out = path.join(IOS, 'build', 'staged'), { quiet = false } = {}) {
  const log = quiet ? () => {} : console.log;
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const zipFile = path.join(out, 'measured.zip');
  const { summary } = build({ out: zipFile, quiet: true });
  const zip = fs.readFileSync(zipFile);
  const entries = readZip(zip);
  const chromeManifest = entries.find((e) => e.name === 'manifest.json').data;
  const safari = safariManifest(chromeManifest);
  for (const { name, data } of entries) writeFile(path.join(out, 'extension'), name, name === 'manifest.json' ? safari : data);
  const manifest = JSON.parse(chromeManifest.toString('utf8'));
  const calculator = calculatorFiles();
  for (const [name, data] of calculator) writeFile(path.join(out, 'calculator'), name, data);
  const shop = shopFiles();
  for (const [name, data] of shop) writeFile(path.join(out, 'shop'), name, data);
  const guide = guideFiles();
  for (const [name, data] of guide) writeFile(path.join(out, 'guide'), name, data);
  const mySizes = [...mySizesFiles(calculator)];
  mySizes.push(...scanFiles(calculator, mySizes));
  mySizes.push(...garmentsFiles(calculator, mySizes.filter(([name]) => name === MY_SIZES_FILE)));
  for (const [name, data] of mySizes) writeFile(path.join(out, 'mysizes'), name, data);
  const record = {
    version: manifest.version,
    name: manifest.name,
    commit: summary.commit,
    dirty: summary.dirty,
    package: { bytes: zip.length, sha256: sha256(zip), files: entries.length },
    // Each file's own hash: the zip around them is deflated by this machine's
    // zlib, so its bytes can differ between machines when no file does.
    extension: entries.map((e) => ({ name: e.name, bytes: e.data.length, sha256: sha256(e.data) })),
    extensionSha256: sha256(Buffer.from(entries.map((e) => `${e.name} ${sha256(e.data)}\n`).join(''), 'utf8')),
    // Phase 419: the one staged file that is not the package's own: Safari's manifest.json.
    safariManifest: { adds: SAFARI_ADDED_PERMISSIONS, bytes: safari.length, sha256: sha256(safari) },
    calculator: calculator.map(([name, data]) => ({ name, bytes: data.length, sha256: sha256(data) })),
    shop: shop.map(([name, data]) => ({ name, bytes: data.length, sha256: sha256(data) })),
    guide: guide.map(([name, data]) => ({ name, bytes: data.length, sha256: sha256(data) })),
    mysizes: mySizes.map(([name, data]) => ({ name, bytes: data.length, sha256: sha256(data) })),
  };
  fs.writeFileSync(path.join(out, 'staged.json'), `${JSON.stringify(record, null, 2)}\n`);
  log(`${manifest.name} ${manifest.version}, from ${summary.commit ? summary.commit.slice(0, 7) : 'an unknown commit'}${summary.dirty ? ' with uncommitted changes' : ''}`);
  log(`extension: ${entries.length} files (their sha256 list ${record.extensionSha256.slice(0, 8)}...), the package ${zip.length.toLocaleString("en-US")} bytes, sha256 ${record.package.sha256.slice(0, 8)}...`);
  log(`extension: Safari's manifest.json adds ${SAFARI_ADDED_PERMISSIONS.join(', ')}; every other file is the package's`);
  log(`calculator: ${calculator.map(([name]) => name).join(', ')}`);
  log(`shop: ${shop.map(([name]) => name).join(', ')}`);
  log(`guide: ${guide.length} pictures, ${guide.reduce((n, [, d]) => n + d.length, 0).toLocaleString('en-US')} bytes`);
  log(`mysizes: ${mySizes.map(([name, data]) => `${name} (${data.length.toLocaleString('en-US')} bytes)`).join(', ')}`);
  log(`staged in ${path.relative(process.cwd(), out) || '.'}`);
  return { out, record };
}

// Phase 520 (Part 2's review before full run 3; Dan, 2026-11-25): the exports are set before the command line runs
// stage(), so release/package.js's lazy require of this file finds the charts' name and shippedApparelCharts() and the
// Safari extension takes the charts trimmed (F10.8), as ios.yml stages it.
module.exports = { stage, safariManifest, SAFARI_ADDED_PERMISSIONS, APPAREL_CHARTS, shippedApparelCharts, calculatorFiles, shopFiles, guideFiles, mySizesFiles, loadMySizes, SHOP_APP_FILES, SHOP_FIXTURES, SHOP_SWIM_FIXTURES, SHOP_TEST_PAGES, GUIDE, MY_SIZES_SOURCES, MY_SIZES_FILE, MY_SIZES_LOAD_ORDER,
  scanFiles, translatorTable, SCAN_SOURCES, SCAN_FILE, garmentsFiles, apparelData, GARMENTS_SOURCES, GARMENTS_FILE };

if (require.main === module) {
  const args = process.argv.slice(2);
  const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : undefined;
  try {
    stage(out);
  } catch (err) {
    console.error(`stage: ${err.message}`);
    process.exit(1);
  }
}
