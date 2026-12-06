/**
 * Phase 452 (Dan, 2026-10-20), developer mode only: the card's half of "Save
 * page for testing" and of its self-checks (item 7c).
 *
 * popup.js calls into this file only when developer mode is on
 * (measuredDevMode stored as exactly true, the switch its developer tools
 * already use; in Safari and the Shop tab the app's own switch sets it). With
 * it off nothing here runs: no script goes on the page, nothing is read,
 * nothing is saved, and the card is exactly the shopper's card.
 *
 *   - captureThisPage(): puts the capture's scripts on the page
 *     (src/pageScripts.js CAPTURE_SCRIPT_FILES), asks content.js for the
 *     capture (src/pageCapture.js: the page as the card read it, scrubbed on the
 *     device), and keeps it: in Safari's own extension and the Shop tab it goes
 *     to the app (src/browserCompat.js measuredSendCaptureToApp(); About,
 *     "Saved for testing", with the share sheet), in Chrome and Firefox it is
 *     saved as a file (the button) or kept in the extension's storage, listed
 *     under the developer tools with a button to save each (a self-check's).
 *   - runSelfChecks(): after each card is drawn, reads what the card shows and
 *     the page's size buttons (read on their own, src/pageCapture.js
 *     scanSizeButtons()), and asks src/selfChecks.js which checks fire; a check
 *     that fires saves a capture, at most a handful per store, and the card
 *     shows "Saved for testing" in its developer tools. A card still waiting
 *     for the listing's sizes is checked again until it stops waiting.
 *
 * Nothing here changes what the card shows: it reads the card after it is
 * drawn. Nothing is sent anywhere: a capture is a file on the device.
 */
// eslint-disable-next-line no-var
var DEV_CAPTURES_KEY = 'measuredTestCaptures';
// eslint-disable-next-line no-var
var DEV_SELF_CHECK_MEMORY_KEY = 'measuredSelfCheckMemory';
// eslint-disable-next-line no-var
var DEV_CAPTURES_KEPT = 12;
// eslint-disable-next-line no-var
var devCaptureState = { on: false, log: [], waitingSince: null, waitTimer: null, lastCardKey: null };

/** Which road this card is on, as a capture records it. */
function devCaptureRoad(runtime) {
  if (typeof measuredIsShopTab === 'function' && measuredIsShopTab(runtime)) return 'shop-tab';
  const browser = typeof measuredBrowser === 'function' ? measuredBrowser(runtime) : 'chrome';
  return browser;
}

function devActiveTab() {
  return new Promise((resolve) => {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => resolve((tabs && tabs[0]) || null));
    } catch (err) {
      resolve(null);
    }
  });
}

/** The capture's scripts on the page, then one message to content.js. */
function devAskPage(tab, message) {
  return new Promise((resolve) => {
    let asked = false;
    // A browser answers executeScript by callback or by promise (the Shop tab's bridge by promise only): once either way.
    const ask = () => {
      if (asked) return;
      asked = true;
      try {
        chrome.tabs.sendMessage(tab.id, message, (answer) => {
          void chrome.runtime.lastError;
          resolve(answer || null);
        });
      } catch (err) {
        resolve(null);
      }
    };
    try {
      const files = typeof CAPTURE_SCRIPT_FILES !== 'undefined' ? CAPTURE_SCRIPT_FILES : ['src/pageCaptureLib.js', 'src/pageCapture.js'];
      const done = chrome.scripting.executeScript({ target: { tabId: tab.id }, files }, () => { void chrome.runtime.lastError; ask(); });
      if (done && typeof done.then === 'function') done.then(ask, ask);
    } catch (err) {
      ask();
    }
  });
}

/** The page's size buttons, read on their own, or null. */
async function devScanPage(tab) {
  const answer = await devAskPage(tab, { type: 'MEASURED_SCAN_SIZE_BUTTONS' });
  return answer && answer.ok ? answer.scan : null;
}

function devStorageGet(key) {
  return new Promise((resolve) => {
    try { chrome.storage.local.get(key, (r) => resolve((r && r[key]) || null)); } catch (err) { resolve(null); }
  });
}

function devStorageSet(items) {
  return new Promise((resolve) => {
    try { chrome.storage.local.set(items, () => resolve(true)); } catch (err) { resolve(false); }
  });
}

/** Saves one capture as a file, from the popup (Chrome, Firefox). */
function devSaveFile(capture) {
  const binary = capture.encoding === 'gzip-base64' ? atob(capture.data) : capture.data;
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i) & 0xff;
  const blob = new Blob([capture.encoding === 'gzip-base64' ? bytes : capture.data], { type: capture.encoding === 'gzip-base64' ? 'application/gzip' : 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = capture.name;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 60000);
}

/** A capture kept in the extension's storage (Chrome, Firefox): a self-check's, listed under the developer tools. */
async function devKeepCapture(capture, meta) {
  const kept = (await devStorageGet(DEV_CAPTURES_KEY)) || [];
  kept.push({ name: capture.name, encoding: capture.encoding, data: capture.data, bytes: capture.bytes, host: capture.summary.host, title: capture.summary.title, check: (meta.trigger && meta.trigger.check) || null, address: meta.address || '', savedAt: Date.now() });
  while (kept.length > DEV_CAPTURES_KEPT) kept.shift();
  await devStorageSet({ [DEV_CAPTURES_KEY]: kept });
  return true;
}

function devNote(text) {
  const note = document.getElementById('devCaptureNote');
  if (!note) return;
  note.textContent = text;
  note.hidden = !text;
}

/**
 * Captures the page the card read and keeps it. `trigger` is { kind: 'button' }
 * or a self-check's { kind: 'self-check', check, detail }.
 */
async function captureThisPage(trigger) {
  if (!devCaptureState.on) return { ok: false, reason: 'developer mode is off' };
  if (typeof popupInPrivateWindow !== 'undefined' && popupInPrivateWindow && trigger.kind !== 'button') return { ok: false, reason: 'nothing is kept from a private window' };
  const tab = await devActiveTab();
  if (!tab || !tab.id) return { ok: false, reason: 'no page to save' };
  let version = '';
  try { version = chrome.runtime.getManifest().version; } catch (err) { version = ''; }
  const road = devCaptureRoad(chrome.runtime);
  const capture = await devAskPage(tab, { type: 'MEASURED_CAPTURE_PAGE', options: { road, trigger, extensionVersion: version } });
  if (!capture || capture.ok !== true) return capture || { ok: false, reason: 'the page gave no capture' };
  let address = '';
  try { const u = new URL(tab.url); address = `${u.origin}${u.pathname}`; } catch (err) { address = ''; }
  const meta = { trigger, address, share: trigger.kind === 'button' };
  if (typeof measuredCaptureGoesToApp === 'function' && measuredCaptureGoesToApp(chrome.runtime)) {
    const answer = await measuredSendCaptureToApp(chrome.runtime, capture, meta);
    return answer && answer.ok ? { ok: true, name: capture.name, keptBy: 'the app', bytes: capture.bytes } : { ok: false, reason: (answer && answer.reason) || "the app didn't keep it" };
  }
  if (trigger.kind === 'button') {
    devSaveFile(capture);
    return { ok: true, name: capture.name, keptBy: 'a file', bytes: capture.bytes };
  }
  await devKeepCapture(capture, meta);
  await devRenderCaptures();
  return { ok: true, name: capture.name, keptBy: 'the developer tools', bytes: capture.bytes };
}

/** The self-checks' captures kept in Chrome's or Firefox's storage, each with the check that fired and a button to save it. */
async function devRenderCaptures() {
  const list = document.getElementById('devCaptureList');
  if (!list) return;
  const kept = (await devStorageGet(DEV_CAPTURES_KEY)) || [];
  list.textContent = '';
  list.hidden = !kept.length;
  const labels = new Map((typeof SELF_CHECKS !== 'undefined' ? SELF_CHECKS : []).map((c) => [c.id, c.label]));
  kept.slice().reverse().forEach((item) => {
    const row = document.createElement('li');
    const words = document.createElement('span');
    words.textContent = `${item.host}: ${labels.get(item.check) || item.check || 'saved by hand'}`;
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'copyDiagnosticButton';
    save.textContent = 'Save file';
    save.addEventListener('click', () => devSaveFile(item));
    row.append(words, save);
    list.appendChild(row);
  });
  if (kept.length) {
    const row = document.createElement('li');
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'copyDiagnosticButton';
    clear.textContent = 'Delete these';
    clear.addEventListener('click', async () => { await devStorageSet({ [DEV_CAPTURES_KEY]: [] }); devRenderCaptures(); });
    row.appendChild(clear);
    list.appendChild(row);
  }
}

/** What the card shows now, read from the card as drawn. */
function devReadCard(response) {
  const byId = (id) => document.getElementById(id);
  const shown = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) if (n.hidden) return false; return !!el; };
  const text = (id) => { const el = byId(id); return el && shown(el) ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const headlineEl = byId('productSizeLabel');
  const headline = headlineEl && shown(headlineEl) ? (headlineEl.dataset.size || text('productSizeLabel')) : '';
  const everything = [text('productMatch'), text('productNote')].join(' ');
  return {
    headline,
    reasonCode: /Your size, from your measurements/.test(text('ratingReason') || text('styleFitSignalWrap')) ? 'own-size' : null,
    stockLine: text('availabilityBadgeText') || text('stockStatusNote'),
    waiting: /Waiting for this listing.s sizes/.test(everything),
    refusedReason: response && response.ok === false ? (response.reason || null) : null,
    // Whether the reader read any of the listing's sizes (its rows, its letters, its bands).
    sizesRead: !!(response && ((response.grid && Array.isArray(response.grid.availableBands) && response.grid.availableBands.length)
      || (response.alphaGrid && Array.isArray(response.alphaGrid.availableLabels) && response.alphaGrid.availableLabels.length)
      || (response.bandOnly && Array.isArray(response.bandOnly.availableBands) && response.bandOnly.availableBands.length))),
    threw: !!(response && response.reason === 'extraction-error'),
    timedOut: response == null,
  };
}

/** The one-way key of this card's listing, colour and body, for the headline check. */
function devMemoryKey(scan, response, measurements) {
  const product = response && response.product;
  const colour = (scan && scan.colour) || (product && (product.colour || product.color || product.name)) || '';
  return `${(scan && scan.address) || ''}|${colour}|${typeof selfCheckBodyKey === 'function' ? selfCheckBodyKey(measurements) : ''}`;
}

/**
 * After a card is drawn (popup.js renderProductResponse(), or a refusal's
 * note): which self-checks fire, and a capture for each that may be kept.
 */
async function runSelfChecks(response, measurements) {
  if (!devCaptureState.on || typeof evaluateSelfChecks !== 'function') return [];
  // Nothing is kept from a private window, not even the checks' memory (Phase 404).
  if (typeof popupInPrivateWindow !== 'undefined' && popupInPrivateWindow) return [];
  const tab = await devActiveTab();
  if (!tab || !tab.id) return [];
  const card = devReadCard(response);
  const scan = await devScanPage(tab);
  const memory = (await devStorageGet(DEV_SELF_CHECK_MEMORY_KEY)) || {};
  const key = devMemoryKey(scan, response, measurements);
  const previous = memory[key] || null;
  if (card.waiting && scan && scan.showsSizes) {
    if (devCaptureState.waitingSince === null) devCaptureState.waitingSince = Date.now();
  } else if (!card.waiting) {
    devCaptureState.waitingSince = null;
  }
  const waitedMs = devCaptureState.waitingSince === null ? 0 : Date.now() - devCaptureState.waitingSince;
  const fired = evaluateSelfChecks({ card, scan, previous, waitedMs });
  if (card.headline) {
    memory[key] = { headline: card.headline, selected: typeof selfCheckSelected === 'function' ? selfCheckSelected(scan) : [], at: Date.now() };
    const keys = Object.keys(memory);
    keys.sort((a, b) => memory[a].at - memory[b].at).slice(0, Math.max(0, keys.length - 40)).forEach((k) => { delete memory[k]; });
    await devStorageSet({ [DEV_SELF_CHECK_MEMORY_KEY]: memory });
  }
  // Still waiting: looked at again until it stops, or the wait has fired its check.
  clearTimeout(devCaptureState.waitTimer);
  if (card.waiting && !fired.some((f) => f.check === 'still-waiting-after-sizes-shown')) {
    devCaptureState.waitTimer = setTimeout(() => { runSelfChecks(response, measurements); }, 2000);
  }
  window.__measuredSelfCheckRuns = (window.__measuredSelfCheckRuns || 0) + 1;
  const host = (scan && scan.address ? new URL(scan.address).hostname : '').replace(/^www\./, '');
  const keptAuto = (await devStorageGet('measuredSelfCheckKept')) || [];
  for (const one of fired) {
    const entry = { check: one.check, detail: one.detail, at: Date.now(), saved: false };
    devCaptureState.log.push(entry);
    if (!selfCheckMayKeep(keptAuto, host, one.check, scan && scan.address)) { entry.saved = 'kept enough for this store'; continue; }
    const result = await captureThisPage({ kind: 'self-check', check: one.check, detail: one.detail });
    entry.saved = result && result.ok ? true : ((result && result.reason) || 'not saved');
    if (result && result.ok) {
      keptAuto.push({ host, check: one.check, address: scan && scan.address });
      await devStorageSet({ measuredSelfCheckKept: keptAuto.slice(-60) });
      devNote('Saved for testing');
    }
  }
  return fired;
}

/** Wires the developer tools' capture button; called once developer mode is known to be on. */
function setUpDevCapture() {
  devCaptureState.on = true;
  // For audits and the benchmarks' self-check runs: which checks fired on this card.
  window.__measuredSelfCheckLog = devCaptureState.log;
  const button = document.getElementById('capturePageButton');
  if (button && !button.dataset.wired) {
    button.dataset.wired = '1';
    button.addEventListener('click', async () => {
      button.disabled = true;
      devNote('Saving this page…');
      const result = await captureThisPage({ kind: 'button' });
      button.disabled = false;
      if (result && result.ok) devNote(result.keptBy === 'the app' ? 'Saved for testing. In the Measured Size app: About, Saved for testing.' : 'Saved for testing.');
      // Phase 455: and what was left on the page, by kind (Dan's build 96 named none of it).
      else devNote(`Not saved: ${(result && result.reason) || 'no answer from the page'}.${result && Array.isArray(result.left) && result.left.length ? ` Left on the page: ${result.left.join(', ')}.` : ''}`);
    });
  }
  devRenderCaptures();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { devCaptureRoad, devReadCard, devMemoryKey, DEV_CAPTURES_KEY, DEV_SELF_CHECK_MEMORY_KEY, DEV_CAPTURES_KEPT };
}
