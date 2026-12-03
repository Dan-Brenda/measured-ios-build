/**
 * Phase 359: the retailer benchmark's browser side. Builds, Chrome, the
 * snapshot store and replay, the content script's answer, and the popup card.
 *
 * Needs puppeteer-core, installed OUTSIDE this repository (the project has no
 * package.json of its own):
 *   npm install puppeteer-core     (in any scratch folder)
 *   NODE_PATH=<that folder>/node_modules
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const EXTENSION_DIR = path.resolve(__dirname, '..', '..');
const BENCHMARK_DIR = path.resolve(__dirname, '..');
const SNAPSHOT_DIR = path.join(BENCHMARK_DIR, 'snapshots');
const ASSET_DIR = path.join(SNAPSHOT_DIR, 'assets');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const VIEWPORT = { width: 1350, height: 750 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A promise that gives up: a streamed body or a busy page must never hang a run.
const withTimeout = (promise, ms, fallback) => Promise.race([promise, sleep(ms).then(() => fallback)]);

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------

const git = (args, env) => execFileSync('git', ['-C', EXTENSION_DIR, ...args], {
  encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: env ? { ...process.env, ...env } : process.env, maxBuffer: 64 * 1024 * 1024,
}).trim();

// What a build needs to run: everything but the benchmark itself, the audits,
// the tests and the docs.
const RUNTIME_FILE = (rel) => !/^(benchmark|audits)\//.test(rel) && !/\.test\.(js|html)$/.test(rel) && !/\.md$/.test(rel);

/**
 * A commit's extension folder, exported through a throwaway index into a temp
 * folder (no checkout and no real index is touched), or the working tree
 * copied, for a phase measuring its uncommitted work.
 *
 * @param {string} ref - a commit-ish, or "working" for the working tree
 * @returns {{dir:string, commit:string|null, label:string, subject:string, dirty:boolean}}
 */
function exportBuild(ref) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'measured-bench-build-'));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* left in temp */ } });
  // Phase 384: the release package itself. "zip:<file>" runs a built package
  // (release/package.js) exactly as it would be uploaded; "package" builds one
  // from the working tree first. Only what the ZIP holds is installed.
  if (ref === 'package' || /^zip:/.test(ref)) {
    const { extractZip } = require('../../release/zip');
    let zipFile = ref === 'package' ? null : path.resolve(ref.slice(4));
    if (!zipFile) zipFile = require('../../release/package').build({ out: path.join(dir, '..', `${path.basename(dir)}.zip`), quiet: true }).target;
    const names = extractZip(zipFile, dir);
    const head = git(['rev-parse', 'HEAD']);
    const dirty = ref === 'package' ? !!git(['status', '--porcelain', '--', '.']) : null;
    return { dir, commit: ref === 'package' ? head : null, label: `package ${path.basename(zipFile)} (${names.length} files)${ref === 'package' ? ` built on ${head.slice(0, 7)}${dirty ? ' with uncommitted changes' : ''}` : ''}`, subject: ref === 'package' ? git(['log', '-1', '--format=%s', head]) : path.basename(zipFile), dirty: !!dirty, zip: zipFile };
  }
  if (ref === 'working') {
    const files = git(['ls-files', '--cached', '--others', '--exclude-standard', '--', '.']).split('\n').filter(Boolean).filter(RUNTIME_FILE);
    for (const rel of files) {
      const from = path.join(EXTENSION_DIR, rel);
      if (!fs.existsSync(from)) continue;
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.copyFileSync(from, path.join(dir, rel));
    }
    const head = git(['rev-parse', 'HEAD']);
    const dirty = !!git(['status', '--porcelain', '--', '.']);
    return { dir, commit: head, label: `working tree on ${head.slice(0, 7)}${dirty ? ' (with uncommitted changes)' : ''}`, subject: git(['log', '-1', '--format=%s', head]), dirty };
  }
  const commit = git(['rev-parse', '--verify', `${ref}^{commit}`]);
  const prefix = git(['rev-parse', '--show-prefix']).replace(/\/$/, '');
  const top = git(['rev-parse', '--show-toplevel']);
  const index = path.join(dir, '.bench-index');
  const env = { GIT_INDEX_FILE: index };
  execFileSync('git', ['-C', top, 'read-tree', `${commit}:${prefix}`], { env: { ...process.env, ...env } });
  const files = execFileSync('git', ['-C', top, 'ls-files', '--cached'], { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 })
    .split('\n').filter(Boolean).filter(RUNTIME_FILE);
  execFileSync('git', ['-C', top, 'checkout-index', '--force', `--prefix=${dir.replace(/\\/g, '/')}/`, '--stdin'], { input: files.join('\n'), env: { ...process.env, ...env } });
  fs.rmSync(index, { force: true });
  return { dir, commit, label: commit.slice(0, 7), subject: git(['log', '-1', '--format=%s', commit]), dirty: false };
}

// ---------------------------------------------------------------------------
// Chrome
// ---------------------------------------------------------------------------

async function launch(puppeteer, { headless = true } = {}) {
  return puppeteer.launch({
    executablePath: CHROME,
    headless,
    pipe: true,
    enableExtensions: true,
    userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'measured-bench-profile-')),
    defaultViewport: null,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [`--window-size=${VIEWPORT.width + 16},${VIEWPORT.height + 150}`, '--no-first-run', '--no-default-browser-check',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      '--disable-blink-features=AutomationControlled'],
  });
}

async function newWindowPage(browser, url) {
  const session = await browser.target().createCDPSession();
  const { targetId } = await session.send('Target.createTarget', { url, newWindow: true });
  const target = await browser.waitForTarget((t) => t._targetId === targetId);
  await session.detach().catch(() => {});
  return target.page();
}

/**
 * Installs a build and opens its control page, a popup.html in a window of its
 * own (a control page in the listing's window would become the active tab, and
 * every popup would render against it).
 */
async function installBuild(browser, build) {
  const id = await browser.installExtension(build.dir);
  const control = await newWindowPage(browser, `chrome-extension://${id}/popup.html`);
  await control.waitForFunction(() => typeof chrome !== 'undefined' && !!chrome.tabs);
  return { ...build, id, control, browser, activeTabOnly: isActiveTabOnly(build.dir) };
}

/**
 * Phase 384: a build whose content script is not declared on every page reads
 * a page only once the shopper clicks its icon (activeTab). Until then its
 * pages cannot even be found by address, and nothing answers on them.
 */
function isActiveTabOnly(dir) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    return !(manifest.content_scripts || []).some((cs) => cs.js.includes('content.js') && (cs.matches || []).includes('<all_urls>'));
  } catch (err) {
    return false;
  }
}

/**
 * Phase 384: the shopper's click on Measured's icon, for a tab whose address
 * starts with urlPrefix. CDP's Extensions.triggerAction runs the toolbar
 * action exactly as a click does: it grants activeTab, which
 * chrome.action.openPopup() does not (checked: an openPopup'd popup is refused
 * the page). The real popup opens, puts the page scripts on the page and asks;
 * once the scripts are there it is closed, so every caller goes on as it did
 * when they were declared on every page. Returns false if no tab matched.
 */
async function clickAction(ext, urlPrefix, { timeoutMs = 20000 } = {}) {
  const session = await ext.browser.target().createCDPSession();
  try {
    const { targetInfos } = await session.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tab = targetInfos.find((t) => t.type === 'tab' && (t.url || '').startsWith(urlPrefix));
    if (!tab) return false;
    const mine = (t) => t.url() === `chrome-extension://${ext.id}/popup.html` && t !== ext.control.target();
    const before = new Set(ext.browser.targets().filter(mine));
    await session.send('Extensions.triggerAction', { id: ext.id, targetId: tab.targetId });
    const popupTarget = await ext.browser.waitForTarget((t) => mine(t) && !before.has(t), { timeout: 10000 }).catch(() => null);
    const started = Date.now();
    let tabId = null;
    while (Date.now() - started < timeoutMs) {
      const found = await ext.control.evaluate((u) => new Promise((resolve) => chrome.tabs.query({}, (tabs) => {
        const t = tabs.find((x) => (x.url || '').startsWith(u));
        resolve(t ? t.id : null);
      })), urlPrefix);
      tabId = found;
      if (tabId != null) {
        const loaded = await ext.control.evaluate((id) => chrome.scripting.executeScript({ target: { tabId: id }, func: () => globalThis.__measuredPageScripts || null })
          .then((r) => r && r[0] && r[0].result, () => null), tabId);
        if (loaded === 'loaded') break;
      }
      await sleep(100);
    }
    if (popupTarget) {
      const popup = await popupTarget.asPage().catch(() => null);
      if (popup && !popup.isClosed()) await popup.close().catch(() => {});
    }
    return true;
  } finally {
    await session.detach().catch(() => {});
  }
}

/** Clears the build's storage (its sizing cache, diagnostics, overrides) and sets a body. */
/**
 * Phase 508 (SU-2): a gate run with a feature flag on, for the brief's "flag on, no waist or hips" bra gates:
 * MEASURED_GATE_FLAGS=swimUnderwear sets the flag's developer key (src/featureFlags.js MEASURED_FLAG_DEV_KEYS) in the
 * extension's storage at every reset, as a developer turns it on. A build without the flag (main) ignores the key;
 * a package (switches off) ignores it too, so flag-on runs use a folder build ("working" or a commit).
 */
function gateFlagStorage() {
  const named = String(process.env.MEASURED_GATE_FLAGS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return named.includes('swimUnderwear') ? { measuredSwimUnderwear: true } : {};
}
let gateFlagReported = false;
/** Phase 508: once a run, what the popup itself says about the flag, into the run's log (the proof it took). */
async function reportGateFlag(popup) {
  if (gateFlagReported || !Object.keys(gateFlagStorage()).length) return;
  gateFlagReported = true;
  const seen = await popup.evaluate(() => (typeof popupSwimUnderwear === 'undefined' ? 'absent (a build without the flag)' : String(popupSwimUnderwear))).catch((err) => `unread (${err.message})`);
  console.log(`[MEASURED_GATE_FLAGS] swimUnderwear in the popup: ${seen}`);
}

async function resetStorage(ext, measurements) {
  // Phase 452: a developer-mode run (--self-checks) keeps developer mode on across the reset.
  // Phase 508: and a flag-on run its flag (gateFlagStorage()).
  await ext.control.evaluate((m, dev, flags) => new Promise((resolve) => chrome.storage.local.clear(() => {
    const next = m ? { measurements: m } : {};
    if (dev) next.measuredDevMode = true;
    Object.assign(next, flags);
    chrome.storage.local.set(next, resolve);
  })), measurements || null, !!ext.selfChecks, gateFlagStorage());
}

async function setBody(ext, measurements) {
  await ext.control.evaluate((m) => new Promise((resolve) => chrome.storage.local.set({ measurements: m }, resolve)), measurements);
}

async function tabInfo(ext, urlPrefix) {
  const find = () => ext.control.evaluate((u) => new Promise((resolve) => chrome.tabs.query({}, (tabs) => {
    const tab = tabs.find((t) => (t.url || '').startsWith(u));
    resolve(tab ? { id: tab.id, windowId: tab.windowId, url: tab.url } : null);
  })), urlPrefix);
  const found = await find();
  if (!ext.activeTabOnly || !ext.browser) return found;
  // Phase 384: an activeTab build sees a tab's address only once she has
  // clicked its icon there, and has nothing on the page until then. A click's
  // grant can outlast a navigation within the same site, so the address being
  // visible does not mean the reader is on this page: ask the page itself.
  if (found) {
    const loaded = await ext.control.evaluate((id) => chrome.scripting.executeScript({ target: { tabId: id }, func: () => globalThis.__measuredPageScripts || null })
      .then((r) => r && r[0] && r[0].result, () => null), found.id);
    if (loaded === 'loaded') return found;
  }
  return (await clickAction(ext, urlPrefix)) ? find() : null;
}

/**
 * The content script's answer for a tab, asked the way the popup asks, until it
 * is no longer pending.
 */
async function askProduct(ext, tabId, { timeoutMs = 45000 } = {}) {
  const ask = () => ext.control.evaluate((id) => new Promise((resolve) => {
    chrome.tabs.sendMessage(id, { type: 'MEASURED_GET_PRODUCT_INFO' }, (r) => resolve(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : r));
  }), tabId);
  const started = Date.now();
  let got = await ask();
  while (got && (got.status === 'pending' || got.error) && Date.now() - started < timeoutMs) {
    await sleep(600);
    got = await ask();
  }
  return got;
}

// ---------------------------------------------------------------------------
// The popup card
// ---------------------------------------------------------------------------

/** Everything on the card that the scoring reads, as the shopper sees it. */
function readCardInPage() {
  const byId = (id) => document.getElementById(id);
  const text = (id) => { const el = byId(id); return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const shown = (el) => {
    for (let node = el; node && node !== document.body; node = node.parentElement) if (node.hidden) return false;
    return !!el;
  };
  const match = byId('productMatch');
  const headlineEl = byId('productSizeLabel');
  const availWrap = byId('availabilitySignalWrap');
  const badgeWrap = byId('styleFitSignalWrap');
  const rows = [];
  const dts = document.querySelectorAll('#calculationDetailList dt');
  dts.forEach((dt) => {
    const dd = dt.nextElementSibling;
    rows.push([dt.textContent.replace(/\s+/g, ' ').trim(), dd ? dd.textContent.replace(/\s+/g, ' ').trim() : '']);
  });
  const note = byId('productNote');
  // Phase 379: every block of text the card shows before any click, in order,
  // as [the block's id, its text]. innerText leaves out a closed disclosure's
  // body and a hidden popover; an element that is not rendered at all gives its
  // whole textContent, so each block is checked for being shown first. Read the
  // same way on any build, so a run on main records main's card.
  const visible = [];
  [match, byId('productLoading'), note].forEach((container) => {
    if (!container || !shown(container)) return;
    const blocks = container === match ? Array.from(container.children) : [container];
    blocks.forEach((el) => {
      if (!shown(el)) return;
      const shownText = (el.innerText || '').replace(/\s+/g, ' ').trim();
      // Phase 442: the sister line by its full form, which is the same at every width;
      // the form it fits on screen (popup.js fitSisterSizeLine()) depends on the card's
      // width and text size, and is recorded as `sisterLine` below. So one record reads
      // alike on Chrome, the iPhone sheet and the iPad popover (the Shop tab's UI test).
      const t = (el.id === 'sisterSizeLine' && shownText && Array.isArray(el._sisterVariants) && el._sisterVariants[0]) || shownText;
      if (t) visible.push([el.id || el.className || el.tagName.toLowerCase(), t]);
    });
  });
  const tipEl = byId('fitCheckTip');
  const crossEl = byId('crossRetailerDetails') || byId('crossRetailerNote');
  // Phase 448: "See nearby sizes" under More, its rows as she reads them once she
  // opens it (418.2's sister sizes are there since Phase 448). The rows are drawn on
  // the click (popup.js renderAlternateSizes()), so the link is pressed, read and
  // pressed again to close it, as she would; read the same way on any build, so a run
  // on main records main's rows. Nothing else on the card changes on that click.
  const nearbyLink = byId('seeNearbySizesLink');
  const nearbyList = byId('considerAnotherSize');
  let nearby = [];
  if (match && shown(match) && nearbyLink && !nearbyLink.hidden && nearbyList) {
    const wasClosed = nearbyList.hidden;
    if (wasClosed) nearbyLink.click();
    nearby = Array.from(document.querySelectorAll('#alternateSizeList li')).map((li) => Array.from(li.children)
      .map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(': ') || li.textContent.replace(/\s+/g, ' ').trim());
    if (wasClosed && !nearbyList.hidden) nearbyLink.click();
  }
  return {
    productShown: !!(match && shown(match)),
    productName: text('productName'),
    headline: headlineEl && shown(headlineEl) ? text('productSizeLabel') : null,
    headlineStruck: !!(headlineEl && headlineEl.classList.contains('sizeUnavailable')),
    // Phase 366, Part 7: where the headline prints the listing's own option,
    // the size as Measured spells it and the option it is.
    headlineSize: headlineEl && shown(headlineEl) ? (headlineEl.dataset.size || null) : null,
    headlineOption: headlineEl && shown(headlineEl) ? (headlineEl.dataset.listingOption || null) : null,
    headlineCaption: shown(byId('sizeSubLabel')) ? text('sizeSubLabel') : null,
    // Phase 418 (Dan's decision 6): a card leading with the closest suggestion
    // where her size isn't here, with her size, its refusal and the refusal's
    // words, which scoring.js asScoredCard() scores the card by.
    suggestion: headlineEl && shown(headlineEl) && headlineEl.dataset.suggestion ? {
      label: headlineEl.dataset.suggestion,
      for: headlineEl.dataset.suggestionFor || null,
      refusal: headlineEl.dataset.refusal || null,
      tooltip: headlineEl.dataset.refusalTooltip || null,
      line: headlineEl.dataset.refusalLine || null,
    } : null,
    // Phase 429: a size shown that isn't hers, its relation to hers, and the size bar's note
    // saying what her size is called on the listing where its labels differ. Recorded, not scored.
    substitute: headlineEl && shown(headlineEl) ? (headlineEl.dataset.substitute || null) : null,
    herNote: headlineEl && shown(headlineEl) ? (headlineEl.dataset.herNote || null) : null,
    // Phase 418 (decision 5): her sister size's line. Recorded, not scored.
    sisterLine: shown(byId('sisterSizeLine')) ? text('sisterSizeLine') || null : null,
    // Phase 416: "Show me on the page", where offered (its option found on the page). Recorded, not scored.
    showOnPage: shown(byId('showOnPageButton')),
    ownSize: text('sizeLabel'),
    badge: badgeWrap && shown(badgeWrap) ? text('styleFitBadgeText') : null,
    // Phase 411: the rating's words under the badge, where shown. Recorded, not scored.
    ratingReason: shown(byId('ratingReason')) ? text('ratingReason') || null : null,
    availability: availWrap && shown(availWrap) ? text('availabilityBadgeText') : null,
    availabilityTooltip: text('availabilityPopover'),
    stockNote: shown(byId('stockStatusNote')) ? text('stockStatusNote') : null,
    why: text('fitExplanation'),
    calculation: rows,
    note: note && shown(note) ? text('productNote') : null,
    loading: shown(byId('productLoading')) ? text('productLoading') : null,
    alternates: nearby,
    visible,
    tip: tipEl && !tipEl.hidden ? text('fitCheckTip') : null,
    crossRetailer: crossEl && shown(crossEl) ? crossEl.textContent.replace(/\s+/g, ' ').trim() : null,
  };
}

const cardSettled = (card) => !!card && !card.loading && (card.productShown ? !!(card.headline || card.why) : !!card.note);

/**
 * Opens the real popup (chrome.action.openPopup) against a listing's window and
 * returns the page, or null.
 */
async function openPopup(browser, ext, windowId) {
  const mine = (t) => t.url() === `chrome-extension://${ext.id}/popup.html` && t !== ext.control.target();
  const before = new Set(browser.targets().filter(mine));
  const res = await ext.control.evaluate((w) => chrome.windows.update(w, { focused: true })
    .then(() => chrome.action.openPopup({ windowId: w })).then(() => 'ok', (e) => e.message), windowId);
  if (res !== 'ok') throw new Error(`openPopup: ${res}`);
  const target = await browser.waitForTarget((t) => mine(t) && !before.has(t), { timeout: 10000 });
  return target.asPage();
}

/**
 * Reads the settled card: polls until it has an answer and has stopped
 * changing for three reads in a row, so a later push over the port (a better
 * chart read) is what gets scored, not the first paint.
 */
async function waitForCard(popup, { timeoutMs = 30000 } = {}) {
  const started = Date.now();
  let last = null;
  let same = 0;
  while (Date.now() - started < timeoutMs) {
    const card = await popup.evaluate(readCardInPage).catch(() => null);
    const key = JSON.stringify(card);
    if (cardSettled(card) && key === last) {
      same += 1;
      if (same >= 2) {
        // Phase 508: a flag-on gate run says once what the popup saw (reportGateFlag()).
        await reportGateFlag(popup);
        return card;
      }
    } else {
      same = 0;
    }
    last = key;
    await sleep(150);
  }
  const card = await popup.evaluate(readCardInPage).catch(() => null);
  return card ? { ...card, timedOut: true } : { timedOut: true };
}

/**
 * The card for each body on one listing: one popup, reloaded per body after
 * its measurements are stored, which is the popup opening fresh each time.
 */
/**
 * Phase 452: the self-checks that fired on the card open in `popup`
 * (src/devCapture.js, developer mode only), once they have run: at once for
 * most cards, after the waiting check's own wait for a card still waiting for
 * the listing's sizes.
 */
async function readSelfChecks(popup, card) {
  const waiting = /Waiting for this listing.s sizes/.test(JSON.stringify(card.visible || []));
  const until = Date.now() + (waiting ? 12000 : 4000);
  while (Date.now() < until) {
    const runs = await popup.evaluate(() => window.__measuredSelfCheckRuns || 0).catch(() => 0);
    const log = await popup.evaluate(() => (window.__measuredSelfCheckLog || []).map((e) => ({ check: e.check, detail: e.detail, saved: e.saved }))).catch(() => []);
    if (runs >= 1 && (!waiting || log.some((e) => e.check === 'still-waiting-after-sizes-shown') || runs >= 5)) return log;
    await sleep(200);
  }
  return popup.evaluate(() => (window.__measuredSelfCheckLog || []).map((e) => ({ check: e.check, detail: e.detail, saved: e.saved }))).catch(() => null);
}

/**
 * Phase 517 (the release's live checklist, the 1.1.0 audit's F10.7): a body's measurements as the form saves them, her
 * waist and hips with them where the body has them. Every gate's bodies have underbust and bust only, so for them this is
 * exactly what was set before.
 */
function bodyMeasurements(body) {
  const m = { underbust: body.underbust, bust: body.bust };
  if (Number.isFinite(body.waist)) m.waist = body.waist;
  if (Number.isFinite(body.hips)) m.hips = body.hips;
  return m;
}

async function readCards(browser, ext, windowId, bodies) {
  const cards = [];
  let popup = null;
  for (const body of bodies) {
    await setBody(ext, bodyMeasurements(body));
    let card = null;
    for (let attempt = 0; attempt < 3 && !card; attempt += 1) {
      try {
        if (!popup || popup.isClosed()) popup = await openPopup(browser, ext, windowId);
        else await popup.reload({ waitUntil: 'load' });
        card = await waitForCard(popup);
        // Phase 452: in a developer-mode run (ext.selfChecks), which self-checks fired on this card.
        if (card && ext.selfChecks) card.selfChecks = await readSelfChecks(popup, card);
      } catch (err) {
        popup = null;
        if (attempt === 2) card = { error: String(err.message || err) };
        await sleep(500);
      }
    }
    cards.push(card);
  }
  if (popup && !popup.isClosed()) await popup.close().catch(() => {});
  return cards;
}

// ---------------------------------------------------------------------------
// Snapshots
// ---------------------------------------------------------------------------

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 20);

// Live runs keep their bodies in a temp folder, never in the committed store.
let assetDir = ASSET_DIR;
const extraAssetDirs = [];
function useTempAssets() {
  extraAssetDirs.push(assetDir);
  assetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'measured-bench-assets-'));
  process.on('exit', () => { try { fs.rmSync(assetDir, { recursive: true, force: true }); } catch (err) { /* temp */ } });
}

function saveAsset(buf) {
  fs.mkdirSync(assetDir, { recursive: true });
  const id = sha(buf);
  const file = path.join(assetDir, `${id}.gz`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, zlib.gzipSync(buf, { level: 9 }));
  return id;
}

function loadAsset(id) {
  for (const dir of [assetDir, ...extraAssetDirs]) {
    const file = path.join(dir, `${id}.gz`);
    if (fs.existsSync(file)) return zlib.gunzipSync(fs.readFileSync(file));
  }
  throw new Error(`asset ${id} is missing from the snapshot store`);
}

function snapshotPath(id) {
  return path.join(SNAPSHOT_DIR, `${id}.json.gz`);
}

function saveSnapshot(snapshot) {
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
  const { html, ...rest } = snapshot;
  const htmlAsset = saveAsset(Buffer.from(html, 'utf8'));
  fs.writeFileSync(snapshotPath(snapshot.id), zlib.gzipSync(Buffer.from(JSON.stringify({ ...rest, htmlAsset }, null, 1)), { level: 9 }));
}

function loadSnapshot(id) {
  // Phase 451: a page saved outside the committed store (a live save that names the
  // store Target chose for this machine, never committed) by its file's path; its
  // bodies are in the `assets` folder beside it.
  if (/\.json\.gz$/i.test(String(id)) && fs.existsSync(id)) {
    const beside = path.join(path.dirname(path.resolve(id)), 'assets');
    if (!extraAssetDirs.includes(beside)) extraAssetDirs.push(beside);
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(id)).toString('utf8'));
  }
  const file = snapshotPath(id);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
}

/**
 * Starts recording what a live load fetches that a replay will need: every
 * stylesheet, and every request the extension's content script made (Target's
 * chart fragment). Returns a stop() that resolves to the recorded map.
 */
function recordResponses(page) {
  const recorded = {};
  const pending = [];
  const onResponse = (resp) => {
    const req = resp.request();
    const url = resp.url();
    if (!/^https?:/.test(url)) return;
    const type = req.resourceType();
    let fromExtension = false;
    try { fromExtension = JSON.stringify(req.initiator() || {}).includes('chrome-extension://'); } catch (err) { fromExtension = false; }
    if (type !== 'stylesheet' && !fromExtension) return;
    pending.push(withTimeout(resp.buffer(), 10000, null).then((buf) => {
      if (!buf) return;
      recorded[url] = { status: resp.status(), contentType: resp.headers()['content-type'] || (type === 'stylesheet' ? 'text/css' : 'application/octet-stream'), asset: saveAsset(buf), kind: type === 'stylesheet' ? 'stylesheet' : 'extension-fetch' };
    }).catch(() => {}));
  };
  page.on('response', onResponse);
  return async () => {
    page.off('response', onResponse);
    await withTimeout(Promise.all(pending), 15000, null);
    return recorded;
  };
}

/**
 * Records the retailer's OWN data the page fetched (JSON from its product,
 * variant and inventory APIs). Never served in a replay: it is where the
 * benchmark's ground truth for sizes and stock is read from, independently of
 * the extension's reader. Bodies that mention no size-like token are skipped.
 */
const RETAILER_HOSTS = /(^|\.)(walmart\.com|target\.com|macys\.com|nordstrom\.com|kohls\.com|jcpenney\.com|amazon\.com)$/;

function recordRetailerData(page) {
  const recorded = {};
  const pending = [];
  const onResponse = (resp) => {
    const req = resp.request();
    const type = req.resourceType();
    if (type !== 'xhr' && type !== 'fetch') return;
    const ct = resp.headers()['content-type'] || '';
    if (!/json|javascript/.test(ct)) return;
    let fromExtension = false;
    try { fromExtension = JSON.stringify(req.initiator() || {}).includes('chrome-extension://'); } catch (err) { fromExtension = false; }
    if (fromExtension) return;
    // Only the retailer's own hosts: product, variant and inventory APIs, not
    // ads, analytics or review widgets.
    let host = '';
    try { host = new URL(resp.url()).hostname; } catch (err) { return; }
    if (!RETAILER_HOSTS.test(host)) return;
    pending.push(withTimeout(resp.buffer(), 10000, null).then((buf) => {
      if (!buf || buf.length > 12 * 1024 * 1024) return;
      const text = buf.toString('utf8');
      if (!/size|Size|SIZE|fulfil|inventory|availab|stock/i.test(text)) return;
      recorded[resp.url()] = { status: resp.status(), contentType: ct, asset: saveAsset(buf) };
    }).catch(() => {}));
  };
  page.on('response', onResponse);
  return async () => {
    page.off('response', onResponse);
    await withTimeout(Promise.all(pending), 15000, null);
    return recorded;
  };
}

/** A page that is a bot check or an error, not a product page. */
function blockedReason(title, text) {
  if (/robot or human|are you a robot|verify you are (a )?human|press (and|&) hold/i.test(`${title} ${text}`)) return 'bot check';
  if (/click the button below to continue shopping/i.test(text)) return 'bot check (continue shopping)';
  if (/access denied|request blocked|site (is )?closed|temporarily unavailable/i.test(`${title} ${text}`)) return 'blocked';
  if (/sorry! something went wrong|page (you requested )?(was )?not found|404/i.test(title)) return 'error page';
  return null;
}

/**
 * Opens the listing's own size guide, if it has one, and records what it
 * shows: the dialog's text, its tables, the chart images it holds and a
 * screenshot. For the ground truth only; runs after the freeze, so the
 * snapshot is the page as it was before anything was clicked.
 */
async function captureSizeGuide(page) {
  const clicked = await page.evaluate(() => {
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const cands = Array.from(document.querySelectorAll('button, a, [role="button"], span, div'))
      .filter((el) => el.childElementCount <= 2)
      .filter((el) => /^(view |see )?(the )?(size (guide|chart)s?|sizing( guide| chart| info)?|find your size|size & fit|fit guide|bra size (guide|chart))$/i.test((el.textContent || '').replace(/\s+/g, ' ').trim()))
      .filter(visible);
    const el = cands[0];
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const before = new Set(Array.from(document.querySelectorAll('[role="dialog"], dialog, [aria-modal="true"], iframe')));
    window.__benchBeforeDialogs = before;
    el.click();
    return (el.textContent || '').replace(/\s+/g, ' ').trim();
  }).catch(() => null);
  if (!clicked) return null;
  await sleep(3000);
  const guide = await page.evaluate(() => {
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 40 && r.height > 40; };
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"], dialog[open], [aria-modal="true"], .modal, [class*="Modal"], [class*="modal"], [class*="drawer"], [class*="Drawer"], [class*="flyout"]')).filter(visible);
    dialogs.sort((a, b) => (b.innerText || '').length - (a.innerText || '').length);
    const d = dialogs[0];
    const iframes = Array.from(document.querySelectorAll('iframe')).filter(visible).map((f) => f.src).filter(Boolean);
    if (!d) return { text: null, iframes };
    const tables = Array.from(d.querySelectorAll('table')).map((t) => Array.from(t.rows).map((r) => Array.from(r.cells).map((c) => c.innerText.replace(/\s+/g, ' ').trim())));
    const images = Array.from(d.querySelectorAll('img')).map((i) => i.currentSrc || i.src).filter(Boolean);
    return { text: (d.innerText || '').slice(0, 20000), tables, images, iframes };
  }).catch(() => null);
  let screenshot = null;
  try { screenshot = saveAsset(await page.screenshot({ type: 'jpeg', quality: 60 })); } catch (err) { screenshot = null; }
  const frames = await captureSizeGuideFrames(page);
  await page.keyboard.press('Escape').catch(() => {});
  return { trigger: clicked, ...guide, screenshot, frames };
}

/**
 * Phase 376: a size chart the page shows in a same-host iframe once its size
 * guide is opened (Old Navy's, Gap's size-chart asset), frozen as the frame
 * renders it. The listing's own page never contains the chart, so a snapshot
 * without it replays a listing whose chart the extension could not read.
 * captureListing() stores each as a resource at the frame's own URL, and
 * serveSnapshot() attaches it when the page's size guide control is clicked,
 * as the live page does.
 */
async function captureSizeGuideFrames(page) {
  const { freezePage } = require('./freeze');
  const host = (u) => { try { return new URL(u).hostname; } catch (err) { return ''; } };
  const out = [];
  const started = Date.now();
  for (;;) {
    const frames = page.frames().filter((f) => f !== page.mainFrame() && /^https?:/.test(f.url()) && host(f.url()) === host(page.url()));
    const ready = [];
    for (const f of frames) {
      const has = await withTimeout(f.evaluate(() => /bust|chest|underbust/i.test(document.body ? document.body.textContent : '')).catch(() => false), 5000, false);
      if (has) ready.push(f);
    }
    if (ready.length || !frames.length || Date.now() - started > 10000) {
      for (const f of ready) {
        const frozen = await withTimeout(f.evaluate(freezePage).catch(() => null), 20000, null);
        // The chart is markup; the frame's scripts (analytics snippets and
        // their site keys among them) are not kept.
        if (frozen && frozen.html) out.push({ url: f.url(), html: withoutScripts(frozen.html) });
      }
      return out;
    }
    await sleep(500);
  }
}

const withoutScripts = (html) => String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');

// Phase 376: attaches every size-guide frame the snapshot recorded when a size
// guide or size chart control is clicked (by the extension or anyone), once.
const FRAME_SCRIPT_ID = 'measured-bench-frames';
function withSizeGuideFrames(html, urls) {
  if (!urls.length) return html;
  // A copy left in the page by finalize's minimising (emptied there) is replaced.
  html = html.replace(new RegExp(`<script id="${FRAME_SCRIPT_ID}"[^>]*>[\\s\\S]*?</script>`, 'g'), '');
  const script = `<script id="${FRAME_SCRIPT_ID}">(function(){var urls=${JSON.stringify(urls)};var done=false;`
    + 'document.addEventListener("click",function(e){if(done)return;var t=e.target&&e.target.closest?e.target.closest("button,a,[role=button]")||e.target:e.target;'
    + 'var text=((t&&t.textContent)||"").replace(/\\s+/g," ")+" "+((t&&t.getAttribute&&t.getAttribute("data-testid"))||"");'
    + 'if(!/size[\\s-]*(guide|chart)/i.test(text))return;done=true;'
    + 'urls.forEach(function(u){var f=document.createElement("iframe");f.src=u;f.setAttribute("data-measured-bench-frame","");'
    + 'f.style.cssText="position:fixed;left:0;top:0;width:900px;height:700px;border:0;background:#fff;z-index:2147483646";document.body.appendChild(f);});},true);})();</script>';
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${script}</body>`) : `${html}${script}`;
}

/**
 * Captures one listing live, with the build under test installed: the page
 * loaded and scrolled, the content script's own answer (the reference a replay
 * must reproduce), the frozen page, what a replay needs served, the
 * retailer's own data for the ground truth, and the size guide.
 */
async function captureListing(browser, ext, page, listing, { settleMs = 5000 } = {}) {
  const stopResources = recordResponses(page);
  const stopRetailerData = recordRetailerData(page);
  const { scrollThrough, freezePage } = require('./freeze');
  let status = null;
  try {
    const resp = await page.goto(listing.url, { waitUntil: 'load', timeout: 60000 });
    status = resp ? resp.status() : null;
  } catch (err) {
    status = `navigation: ${String(err.message || err).slice(0, 100)}`;
  }
  await sleep(settleMs);
  const title = await withTimeout(page.title().catch(() => ''), 10000, '');
  const bodyText = await withTimeout(page.evaluate(() => (document.body ? document.body.innerText.slice(0, 3000) : '')).catch(() => ''), 10000, '');
  const blocked = blockedReason(title, bodyText);
  if (blocked) {
    await stopResources();
    await stopRetailerData();
    return { blocked, status, title };
  }
  await withTimeout(page.evaluate(scrollThrough).catch(() => null), 45000, null);
  const tab = await tabInfo(ext, page.url().slice(0, 40));
  const live = tab ? await withTimeout(askProduct(ext, tab.id), 60000, { error: 'no answer in 60s' }) : { error: 'tab not found' };
  const frozen = await withTimeout(page.evaluate(freezePage), 60000, null);
  if (!frozen) throw new Error('freezing the page took over 60s');
  const resources = await stopResources();
  const sizeGuide = await withTimeout(captureSizeGuide(page).catch(() => null), 45000, null);
  // Phase 376: its chart frames are served at their own URLs on replay.
  if (sizeGuide && sizeGuide.frames) {
    sizeGuide.frames.forEach((f) => { resources[f.url] = { status: 200, contentType: 'text/html; charset=utf-8', asset: saveAsset(Buffer.from(f.html, 'utf8')), kind: 'size-guide-frame' }; });
    sizeGuide.frames = sizeGuide.frames.map((f) => f.url);
  }
  await sleep(1500);
  const retailerData = await stopRetailerData();
  return {
    status, title, finalUrl: page.url(), html: frozen.html, freezeStats: frozen.stats, viewport: frozen.stats.viewport,
    resources, retailerData, live, sizeGuide,
  };
}

/**
 * Serves a snapshot at its own URL: the document from the snapshot, every
 * recorded response from the store, and nothing else (images, fonts, the
 * page's own API calls and trackers are all refused, so nothing live leaks
 * in). Returns a function that reports the requests that were refused and
 * detaches the handler.
 */
async function serveSnapshot(page, snapshot) {
  const resources = snapshot.resources || {};
  const frameUrls = Object.entries(resources).filter(([, r]) => r && r.kind === 'size-guide-frame').map(([u]) => u);
  const html = frameUrls.length ? withSizeGuideFrames(loadAsset(snapshot.htmlAsset).toString('utf8'), frameUrls) : loadAsset(snapshot.htmlAsset);
  const refused = [];
  await page.setRequestInterception(true);
  const handler = (req) => {
    if (req.isInterceptResolutionHandled()) return;
    const url = req.url();
    if (!/^https?:/.test(url)) { req.continue(); return; }
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
      req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      return;
    }
    const hit = resources[url];
    if (hit) {
      req.respond({ status: hit.status || 200, contentType: hit.contentType, body: loadAsset(hit.asset), headers: { 'access-control-allow-origin': '*' } });
      return;
    }
    const type = req.resourceType();
    if (!['image', 'font', 'media'].includes(type)) refused.push(`${type} ${url.slice(0, 160)}`);
    req.abort();
  };
  page.on('request', handler);
  return async () => {
    page.off('request', handler);
    await page.setRequestInterception(false).catch(() => {});
    return refused;
  };
}

module.exports = {
  gateFlagStorage,
  reportGateFlag,
  withTimeout, EXTENSION_DIR, BENCHMARK_DIR, SNAPSHOT_DIR, VIEWPORT, sleep,
  exportBuild, launch, newWindowPage, installBuild, resetStorage, setBody, tabInfo, askProduct, clickAction, isActiveTabOnly,
  readCardInPage, cardSettled, openPopup, waitForCard, readCards, bodyMeasurements,
  useTempAssets, saveAsset, loadAsset, saveSnapshot, loadSnapshot, snapshotPath, recordResponses, recordRetailerData, serveSnapshot,
  blockedReason, captureSizeGuide, captureSizeGuideFrames, withSizeGuideFrames, withoutScripts, captureListing,
};
