/**
 * Phase 469: Saved bras on the card: the Save control and the Saved list
 * (src/savedBras.js holds the rules and the words; popup.html the markup).
 *
 * The same in every form of the card: Chrome, Edge, Brave, Firefox, Safari on iPhone and
 * iPad, and the app's Shop tab. popup.js calls savedBrasCardDrawn() once a card is painted
 * and savedBrasCardCleared() when it comes down; nothing here changes what a card says. The
 * list opens in place by a class on the body, not the sections' `hidden`, so the Shop tab's
 * size bar (ios/shop/size-bar.js), which reads the card's `hidden`, reads the same card.
 *
 * Photos: the store's own address, set only once a row is on screen, with no referrer, and
 * nothing else fetched. A photo that fails leaves a plain placeholder (Dan's answer 5).
 *
 * A private window saves nothing: Save is hidden, the list stays readable with its line, and
 * removing still works, as a removal stores nothing new (Dan's answer 2).
 */

const SAVED_PAGE_READ_WAIT_MS = 1500;
const SAVED_CLEAR_CONFIRM_MS = 5000;
const SAVED_BRA_ICON_PATH = 'M3 4c1 9 3 17 9 18 5 .8 7-3 8-7 1 4 3 7.800 8 7 6-1 8-9 9-18M3 4h4M33 4h4';

const savedView = {
  entries: null,
  measuredAt: null,
  store: null,
  context: null,
  busy: false,
  pendingEntry: null,
  clearTimer: null,
  photos: null,
  // The list didn't answer when it was opened (Dan, merge prompt, answer 3).
  couldNotOpen: false,
};

function savedEl(id) { return document.getElementById(id); }

function savedShowCount() {
  const link = savedEl('savedListLink');
  if (!link) return;
  const count = savedView.entries ? savedView.entries.length : 0;
  link.textContent = savedLinkText(count);
  link.setAttribute('aria-label', savedLinkLabel(count));
}

function savedSetEntries(answer) {
  if (answer && Array.isArray(answer.entries)) savedView.entries = answer.entries;
  if (answer && 'measuredAt' in answer) savedView.measuredAt = answer.measuredAt;
  savedShowCount();
  savedSyncControl();
}

/** The Save control as the card stands now: hidden where the card offers none, else saved or not. */
function savedSyncControl() {
  const button = savedEl('saveBraButton');
  if (!button || !savedView.context) return;
  const context = savedView.context();
  const card = savedReadCard(document);
  const offered = savedOffersSave({ private: context.private, card, tabs: context.tabs }) && !!savedCleanAddress(context.address);
  button.hidden = !offered;
  savedEl('resultView').classList.toggle('saveOffered', offered);
  if (!offered) { savedHideMessages(); return; }
  const saved = savedHas(savedView.entries, savedId(context.address));
  button.classList.toggle('isSaved', saved);
  savedEl('saveBraText').textContent = saved ? SAVED_LINES.saved : SAVED_LINES.save;
  button.setAttribute('aria-label', saved ? SAVED_LINES.savedLabel : savedLine('saveLabel'));
}

function savedHideMessages() {
  const error = savedEl('saveBraError');
  const limit = savedEl('saveBraLimit');
  if (error) error.hidden = true;
  if (limit) limit.hidden = true;
  savedView.pendingEntry = null;
}

function savedBrasCardDrawn() { savedSyncControl(); }

function savedBrasCardCleared() {
  const button = savedEl('saveBraButton');
  if (button) button.hidden = true;
  const view = savedEl('resultView');
  if (view) view.classList.remove('saveOffered');
  savedHideMessages();
}

/** "Delete my saved data" took the list with everything else (browserCompat.js and the app delete it). */
function savedBrasDeleted() {
  savedSetEntries({ entries: [], measuredAt: null });
}

/** The page's photo and color, read once at the tap. A page that won't answer leaves them out; the bra still saves. */
function savedReadPageOnce() {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), SAVED_PAGE_READ_WAIT_MS);
    const finish = (value) => { clearTimeout(timer); resolve(value); };
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !chrome.scripting || typeof chrome.scripting.executeScript !== 'function') { finish(null); return; }
        Promise.resolve(chrome.scripting.executeScript({ target: { tabId: tab.id }, func: measuredSavedPageRead })).then(
          (results) => finish(results && results[0] && results[0].result ? results[0].result : null),
          () => finish(null),
        );
      });
    } catch (err) {
      finish(null);
    }
  });
}

async function savedBraTapped() {
  if (savedView.busy || !savedView.context) return;
  const context = savedView.context();
  const id = savedId(context.address);
  if (!id) return;
  savedView.busy = true;
  savedHideMessages();
  try {
    if (savedHas(savedView.entries, id)) {
      const answer = await savedView.store.remove(id);
      if (answer.ok) savedSetEntries(answer);
      return;
    }
    const card = savedReadCard(document);
    if (!card) return;
    const page = await savedReadPageOnce();
    const entry = savedBuildEntry({ address: context.address, card, brand: context.brand, style: context.style, page, colourShown: context.colourShown });
    if (!entry) { savedEl('saveBraError').hidden = false; return; }
    const answer = await savedView.store.add(entry);
    if (answer.ok) savedSetEntries(answer);
    else if (answer.limit) { savedView.pendingEntry = entry; savedEl('saveBraLimit').hidden = false; } else savedEl('saveBraError').hidden = false;
  } finally {
    savedView.busy = false;
  }
}

async function savedLimitYes() {
  const entry = savedView.pendingEntry;
  if (!entry || savedView.busy) return;
  savedView.busy = true;
  savedHideMessages();
  try {
    const answer = await savedView.store.add(entry, { removeOldest: true });
    if (answer.ok) savedSetEntries(answer);
    else savedEl('saveBraError').hidden = false;
  } finally {
    savedView.busy = false;
  }
}

function savedText(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

const SAVED_TONE_CLASSES = { great: 'confidenceGreat', good: 'confidenceGood', sister: 'confidenceSister', likely: 'confidenceLikely', uncertain: 'confidenceUncertain', neutral: 'confidenceNeutral', warn: 'confidenceWarn' };

/** The plain placeholder: the app's small bra, drawn in the card's own color. */
function savedBraIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 40 28');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const line = document.createElementNS(ns, 'path');
  line.setAttribute('d', SAVED_BRA_ICON_PATH);
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', '2');
  line.setAttribute('stroke-linecap', 'round');
  line.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(line);
  return svg;
}

function savedPhotoCell(entry) {
  const cell = document.createElement('span');
  cell.className = 'savedPhoto';
  cell.appendChild(savedBraIcon());
  if (entry.photo) {
    cell.dataset.photo = entry.photo;
    if (savedView.photos) savedView.photos.observe(cell);
  }
  return cell;
}

/** A row on screen: its photo asked for, from the store's own address, with no referrer. If it fails, the placeholder stays. */
function savedLoadPhoto(cell) {
  const address = cell.dataset.photo;
  if (!address || cell.dataset.asked) return;
  cell.dataset.asked = '1';
  const img = document.createElement('img');
  Object.keys(SAVED_PHOTO_ATTRIBUTES).forEach((name) => img.setAttribute(name, SAVED_PHOTO_ATTRIBUTES[name]));
  img.hidden = true;
  img.addEventListener('load', () => { img.hidden = false; cell.classList.add('savedPhotoLoaded'); });
  img.addEventListener('error', () => { img.remove(); });
  img.src = address;
  cell.appendChild(img);
}

function savedRow(entry, index) {
  const row = document.createElement('li');
  row.className = 'savedRow';
  row.dataset.savedId = entry.id;
  // Phase 485: a tag scanned in the app's store scanner has no listing: its row is text, never a link.
  const scanned = savedIsScanned(entry);
  const open = document.createElement(scanned ? 'div' : 'button');
  if (scanned) {
    open.className = 'savedOpen savedScanned';
    open.style.cursor = 'default';
  } else {
    open.type = 'button';
    open.className = 'savedOpen';
    open.setAttribute('aria-label', savedOpenLabel(entry));
  }
  const detailsId = `savedDetails${index}`;
  open.setAttribute('aria-describedby', detailsId);
  open.appendChild(savedPhotoCell(entry));
  const details = document.createElement('span');
  details.className = 'savedDetails';
  details.id = detailsId;
  details.appendChild(savedText('span', 'savedTitle', savedTitle(entry)));
  details.appendChild(savedText('span', 'savedStore', [entry.store, entry.colour].filter(Boolean).join(' · ')));
  const sizeRow = document.createElement('span');
  sizeRow.className = 'savedSizeRow';
  const size = document.createElement('span');
  size.className = 'savedSize';
  if (entry.caption) size.appendChild(document.createTextNode(`${entry.caption}: `));
  const label = document.createElement('span');
  label.className = entry.struck ? 'savedSizeLabel sizeUnavailable' : 'savedSizeLabel';
  label.textContent = entry.size;
  size.appendChild(label);
  if (entry.yours) size.appendChild(document.createTextNode(` (your ${entry.yours})`));
  sizeRow.appendChild(size);
  if (entry.badge) sizeRow.appendChild(savedText('span', `savedBadge signalBadge styleFitBadge ${SAVED_TONE_CLASSES[entry.tone] || 'confidenceUncertain'}`, entry.badge));
  details.appendChild(sizeRow);
  if (entry.herNote) details.appendChild(savedText('span', 'savedReason', entry.herNote));
  if (entry.reason) details.appendChild(savedText('span', 'savedReason', entry.reason));
  details.appendChild(savedText('span', 'savedDate', savedDateLine(entry)));
  const older = savedOlderLine(entry, savedView.measuredAt);
  if (older) details.appendChild(savedText('span', 'savedOlder', older));
  open.appendChild(details);
  if (!scanned) {
    open.addEventListener('click', () => {
      const tabs = typeof cardTabs === 'function' ? cardTabs(chrome.runtime, chrome.tabs, window) : chrome.tabs;
      savedOpen(entry, tabs, window);
    });
  }
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'savedRemove linkButton';
  remove.textContent = SAVED_LINES.remove;
  remove.setAttribute('aria-label', savedRemoveLabel(entry));
  remove.addEventListener('click', async () => {
    const answer = await savedView.store.remove(entry.id);
    if (answer.ok) { savedSetEntries(answer); savedDrawList(); }
  });
  row.appendChild(open);
  row.appendChild(remove);
  row.appendChild(savedHowItFit(entry));
  return row;
}

/**
 * Phase 470 (Dan's answers, 2026-11-04): "Bought it? Tell us how it fit." under an entry: the existing
 * report flow, filled in with that bra (src/wrongSizeReport.js buildHowItFitReport()). It reads and
 * stores nothing new, so it is the same in a private window.
 */
function savedHowItFit(entry) {
  const box = document.createElement('details');
  box.className = 'reportWrongSize savedHowItFit';
  const summary = document.createElement('summary');
  summary.setAttribute('aria-label', savedBoughtItLabel(entry));
  summary.appendChild(document.createTextNode(`${SAVED_LINES.boughtIt} `));
  summary.appendChild(savedText('span', 'chevron', '\u203A'));
  box.appendChild(summary);
  box.appendChild(savedText('p', 'reportWrongSizeLead', savedLine('boughtItLead')));
  const label = document.createElement('label');
  label.className = 'reportIncludeMeasurements';
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  label.appendChild(tick);
  label.appendChild(document.createTextNode(' Add my measurements'));
  box.appendChild(label);
  const link = document.createElement('a');
  link.className = 'reportWrongSizeLink';
  link.href = '#';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Write the email \u203A';
  link.addEventListener('click', (event) => {
    event.preventDefault();
    chrome.storage.local.get(STORAGE_KEY, (stored) => {
      let version = '';
      try { version = chrome.runtime.getManifest().version; } catch (err) { version = ''; }
      let browser = '';
      try { browser = measuredBrowserName(chrome.runtime, navigator.userAgent, navigator.maxTouchPoints); } catch (err) { browser = ''; }
      const report = buildHowItFitReport({ entry, title: savedTitle(entry), savedOn: savedDayWords(entry), browser, includeMeasurements: tick.checked, measurements: stored && stored[STORAGE_KEY], version });
      openReportEmail(report.mailto);
    });
  });
  box.appendChild(link);
  return box;
}

function savedResetClear() {
  clearTimeout(savedView.clearTimer);
  savedView.clearTimer = null;
  const clear = savedEl('savedClearButton');
  if (clear) { clear.textContent = SAVED_LINES.clear; clear.classList.remove('savedClearArmed'); }
}

function savedDrawList() {
  const list = savedEl('savedList');
  list.textContent = '';
  if (savedView.photos) savedView.photos.disconnect();
  // A list that didn't answer shows no rows, not even the ones it last gave: they may be out of date.
  const entries = savedView.couldNotOpen ? [] : (savedView.entries || []);
  // Only rows on screen ask for their photos: the list holds up to 100, and the browser's own
  // lazy loading reaches well past the screen. With no observer, the placeholders stay.
  savedView.photos = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((seen) => {
      seen.forEach((item) => {
        if (!item.isIntersecting) return;
        savedView.photos.unobserve(item.target);
        savedLoadPhoto(item.target);
      });
    }) : null;
  entries.forEach((entry, index) => list.appendChild(savedRow(entry, index)));
  list.hidden = !entries.length;
  const context = savedView.context ? savedView.context() : { private: false };
  savedEl('savedCouldNotOpen').hidden = !savedView.couldNotOpen;
  savedEl('savedPrivateLine').hidden = !context.private || savedView.couldNotOpen;
  // Nothing to say "nothing saved" about until the list has answered.
  savedEl('savedEmpty').hidden = entries.length > 0 || savedView.entries === null || savedView.couldNotOpen;
  savedEl('savedUnderList').hidden = !entries.length;
  savedResetClear();
  savedEl('savedClearButton').hidden = !entries.length;
}

async function savedOpenList() {
  document.body.classList.add('showingSaved');
  savedEl('savedView').hidden = false;
  savedEl('savedWhereLine').textContent = savedWhereLine(chrome.runtime, navigator.userAgent, navigator.maxTouchPoints);
  const answer = await savedView.store.list();
  savedView.couldNotOpen = !answer.ok;
  if (answer.ok) savedSetEntries(answer);
  savedDrawList();
  savedEl('savedBackButton').focus();
}

function savedCloseList() {
  document.body.classList.remove('showingSaved');
  savedEl('savedView').hidden = true;
  if (savedView.photos) savedView.photos.disconnect();
  savedResetClear();
  savedEl('savedListLink').focus();
}

/**
 * Wires the control and the list, once.
 *
 * @param {function(): {address:string, brand:string, style:string, colourShown:string, private:boolean, tabs:boolean}} context - the card as popup.js knows it
 * @param {function(): Promise<number|null>} measuredAt - when she last saved her measurements, as popup.js reads it
 */
function savedBrasStart(context, measuredAt) {
  const link = savedEl('savedListLink');
  if (!link) return;
  savedView.context = context;
  savedView.store = savedStoreFor(chrome.runtime, chrome.storage.local, { measuredAt });
  // A card in a frame on a store's page has no tabs to read or open with (popup.js cardTabs()): it stays as it was.
  link.hidden = !context().tabs;
  if (link.hidden) return;
  savedShowCount();
  savedEl('saveBraButton').addEventListener('click', savedBraTapped);
  savedEl('saveBraLimitYes').addEventListener('click', savedLimitYes);
  savedEl('saveBraLimitNo').addEventListener('click', savedHideMessages);
  link.addEventListener('click', savedOpenList);
  savedEl('savedBackButton').addEventListener('click', savedCloseList);
  savedEl('savedClearButton').addEventListener('click', async () => {
    if (!savedView.clearTimer) {
      const clear = savedEl('savedClearButton');
      clear.textContent = savedClearArmed((savedView.entries || []).length);
      clear.classList.add('savedClearArmed');
      savedView.clearTimer = setTimeout(savedResetClear, SAVED_CLEAR_CONFIRM_MS);
      return;
    }
    savedResetClear();
    const answer = await savedView.store.clear();
    if (answer.ok) { savedSetEntries(answer); savedDrawList(); }
  });
  savedView.store.list().then((answer) => { if (answer.ok) savedSetEntries(answer); });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { savedBrasStart, savedBrasCardDrawn, savedBrasCardCleared, savedBrasDeleted };
}
