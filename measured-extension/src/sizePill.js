/**
 * Measured — the size pill on phones (Phase 416, Dan's decision, 2026-10-09).
 *
 * On iPhone, getting the card takes aA, then Measured Size; on Firefox for
 * Android, the menu, then Extensions, then Measured Size. First-timers forget
 * where it is. So on a bra listing, with her measurements saved, a small pill
 * in a bottom corner reads "Measured Size: find my size"; tapping it opens the
 * card on the page, in a sheet this file draws, which she can close.
 *
 * The rules it keeps:
 *
 *   - Phones and tablets only: Safari on iPhone and iPad, Firefox for Android.
 *     Chrome and Firefox on a computer have the toolbar button, one click
 *     away, and never show it. Nor does the app's Shop tab, which has its own
 *     size bar (Phase 412).
 *   - It never reads the page by itself (PRIVACY_POLICY.md: "Measured Size
 *     reads a page only when you open it on that page"). Whether this is a bra
 *     listing is decided from the address alone (sizePillBraListing(),
 *     below), and the pill names no size: the card it opens
 *     reads the listing, exactly as tapping Measured Size does, once she taps.
 *     To stay off the store's own controls it asks the browser only what kind
 *     of element lies under its own corners (a button, a link, a field), never
 *     any text.
 *   - No new permission. It is declared only where Measured Size is already
 *     declared, Target (manifest.json): Safari asks her about target.com at
 *     setup, and Firefox already lists it at install. Measured Size cannot draw
 *     anything on any other store's page until she opens it there.
 *   - Small and out of the way: never over the store's buttons, links or
 *     fields (its Add to cart, its size chips), raised above a bar fixed to
 *     the bottom of the screen, moved to the other corner when its own corner
 *     is taken, and hidden while both are. Light and dark, her larger text on
 *     iPhone and iPad, portrait and landscape.
 *   - She can turn it off in the card, under More ("Size pill on bra
 *     listings"), remembered as `measuredSizePillOff`.
 *
 * Phase 420 (Dan's iPhone, 2026-10-11): in Safari the card is never put on the
 * page. Phase 416's sheet held the card (popup.html) in a frame on Target's
 * page, and Safari crashes a page's web content process when an extension page
 * in a frame on it calls the tabs API, which the card does first: her tap
 * reloaded Target's page, and the next gave "A problem repeatedly occurred"
 * (found in Safari in the iOS simulator, PHASE420_SAFARI_PILL_FIX_FINDINGS.md).
 * So in Safari a tap asks the extension's background script
 * (src/cardOpener.js) to open the card Safari's own menu opens
 * (action.openPopup), and where Safari won't, a sheet this file draws, with no
 * frame, says where Measured Size is in Safari's menu. Firefox for Android
 * keeps the sheet with the card in a frame: there the card has no tabs API to
 * call and says how to open it from Firefox's menu (Phase 416, question 3).
 *
 * Phase 422: a declared content script on its own. Until this phase
 * src/listingAddress.js was declared before it, for braListingFromAddress(),
 * and the card put src/listingAddress.js on the page again with the rest of
 * its reader. The second copy threw, and Firefox ran nothing after it: no
 * Target listing could be read (PHASE422_FIREFOX_TARGET_FIX_FINDINGS.md). So
 * the pill carries the one check it needs, and like every file Measured Size
 * puts on a page, its top level declares only `var`s and functions, so a
 * second copy never throws, and it starts once a page.
 *
 * Plain script. Exports its pure parts for node.
 */

var SIZE_PILL_OFF_KEY = 'measuredSizePillOff';
var SIZE_PILL_TEXT = 'Measured Size: find my size';
var SIZE_PILL_HOST_ID = 'measured-size-pill';
var SIZE_PILL_SHEET_ID = 'measured-size-sheet';
// Under any store control a tap would reach.
var SIZE_PILL_CONTROLS = 'button, a[href], input, select, textarea, label, summary, [role="button"], [role="radio"], [role="option"], [role="link"], [role="tab"], [role="checkbox"], [onclick]';
var SIZE_PILL_EDGE = 12;
// A "control" this large is a photo or a banner, not a button she could mistap.
var SIZE_PILL_LARGE_AREA = 0.25;
// Phase 420: the message src/cardOpener.js answers, and how long the pill waits
// for the card to open before saying where it is in Safari's menu instead.
var SIZE_PILL_OPEN_CARD = 'MEASURED_OPEN_CARD';
var SIZE_PILL_OPEN_WAIT_MS = 3000;
// The card's own words for its menu (src/popupPanelState.js PANEL_MESSAGES
// openFromIPhoneMenu and openFromIPadMenu; sizePill.test.js keeps them equal).
var SIZE_PILL_MENU_IPHONE = 'To see your size here, tap the Page Menu button in the address bar, then Measured Size.';
var SIZE_PILL_MENU_IPAD = 'To see your size here, tap the puzzle piece in the address bar, then Measured Size.';

/**
 * Whether this browser shows the pill: Safari on iPhone or iPad, or Firefox
 * for Android, never the app's Shop tab. The same reading of the extension's
 * own address and the user agent as src/browserCompat.js (measuredBrowser(),
 * measuredPopupIsPhoneSheet(), measuredPopupIsIPad(),
 * measuredPopupIsFirefoxAndroid(), measuredIsShopTab()), written out here
 * because browserCompat.js marks and scales the document it loads in, which
 * on a store's page would change the page (sizePill.test.js checks the two
 * agree).
 */
function sizePillBrowserShowsIt(runtime, userAgent, maxTouchPoints) {
  let base = '';
  try {
    base = runtime && typeof runtime.getURL === 'function' ? String(runtime.getURL('')) : '';
  } catch (err) {
    return false;
  }
  const ua = String(userAgent || '');
  if (/^safari-web-extension:\/\/measuredsize-app\//i.test(base)) return false;
  if (/^moz-extension:/i.test(base)) return /\bAndroid\b/.test(ua);
  if (/^safari-web-extension:/i.test(base)) {
    if (/\b(iPhone|iPod)\b/.test(ua)) return true;
    return /\biPad\b/.test(ua) || (/\bMacintosh\b/.test(ua) && Number(maxTouchPoints) > 1);
  }
  return false;
}

/**
 * Phase 420: how a tap opens the card. 'popup' in Safari (the extension's own
 * card, opened by src/cardOpener.js; never a frame on the page, which crashes
 * Safari's page), 'sheet' in Firefox for Android (the card in a frame in a
 * sheet on the page, Phase 416's), null where the pill never shows.
 */
function sizePillOpensCardBy(runtime, userAgent, maxTouchPoints) {
  if (!sizePillBrowserShowsIt(runtime, userAgent, maxTouchPoints)) return null;
  let base = '';
  try { base = String(runtime.getURL('')); } catch (err) { return null; }
  return /^safari-web-extension:/i.test(base) ? 'popup' : 'sheet';
}

/** Phase 420: where Measured Size is in Safari's menu, on an iPhone or an iPad. */
function sizePillMenuWords(userAgent, maxTouchPoints) {
  const ua = String(userAgent || '');
  const ipad = !/\b(iPhone|iPod)\b/.test(ua) && (/\biPad\b/.test(ua) || (/\bMacintosh\b/.test(ua) && Number(maxTouchPoints) > 1));
  return ipad ? SIZE_PILL_MENU_IPAD : SIZE_PILL_MENU_IPHONE;
}

/**
 * Whether the pill shows now: a bra listing by its address, her measurements
 * saved, and the pill not turned off.
 */
function sizePillShouldShow(address, stored) {
  const saved = stored && stored.measurements;
  const hasMeasurements = !!(saved && Number(saved.underbust) > 0 && Number(saved.bust) > 0);
  return hasMeasurements && !(stored && stored[SIZE_PILL_OFF_KEY] === true) && sizePillBraListing(address);
}

// Phase 422: the product address of each store the pill is declared on
// (manifest.json), each src/listingAddress.js's LISTING_ADDRESS_STORES entry
// for that store, and the words a bra listing's own address uses for it, whole
// (sizePill.test.js keeps both the same as listingAddress.js's).
// "/p/<slug>/-/A-<tcin>"
var SIZE_PILL_STORES = [
  { host: 'target.com', product: /^\/p\/(?:[^/]+\/)?-\/A-\d+/i },
];
var SIZE_PILL_BRA_WORD = /(?:^|[^a-z])(?:bras?|bralettes?|brassieres?)(?:[^a-z]|$)/i;

/**
 * Phase 416: a bra listing, from the address alone. A product's address at a
 * store the pill is declared on, whose own path names a bra
 * ("/p/maidenform-...-bra-se6990-.../-/A-51440048"). No page content.
 *
 * @param {string} address
 * @returns {boolean}
 */
function sizePillBraListing(address) {
  let url;
  try {
    url = new URL(String(address || ''));
  } catch (err) {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  const store = SIZE_PILL_STORES.find((s) => host === s.host || host.endsWith(`.${s.host}`));
  if (!store || !store.product.test(url.pathname || '/')) return false;
  let path = url.pathname;
  try { path = decodeURIComponent(path); } catch (err) { /* keep it as written */ }
  return SIZE_PILL_BRA_WORD.test(path);
}

/**
 * Where the pill goes, given what lies under each corner: the bottom offset
 * above any bar fixed to the bottom of the screen, and the corner whose spot
 * is free of the store's controls (right first, as a thumb reaches), or none.
 *
 * @param {{barTop:number|null, viewportHeight:number, rightFree:boolean, leftFree:boolean}} seen
 */
function sizePillPlacement(seen) {
  const bottom = seen.barTop != null ? Math.max(SIZE_PILL_EDGE, seen.viewportHeight - seen.barTop + SIZE_PILL_EDGE) : SIZE_PILL_EDGE;
  const corner = seen.rightFree ? 'right' : (seen.leftFree ? 'left' : null);
  return { bottom, corner };
}

function _spStartInPage() {
  // Phase 422: once a page, however many copies of this file it is given.
  if (globalThis.__measuredSizePillStarted) return;
  globalThis.__measuredSizePillStarted = true;
  const runtime = chrome.runtime;
  if (!sizePillBrowserShowsIt(runtime, navigator.userAgent, navigator.maxTouchPoints)) return;
  let topFrame = true;
  try { topFrame = window.top === window; } catch (err) { topFrame = false; }
  if (!topFrame) return;

  const doc = document;
  const win = window;
  const opensBy = sizePillOpensCardBy(runtime, navigator.userAgent, navigator.maxTouchPoints);
  let stored = {};
  let pill = null;
  let sheet = null;
  let lastAddress = location.href;
  let placeTimer = null;

  // --- The pill ---
  function makePill() {
    const host = doc.createElement('div');
    host.id = SIZE_PILL_HOST_ID;
    // The host takes no taps: only the button does, and only while it shows.
    host.style.cssText = 'position:fixed;z-index:2147483646;right:12px;bottom:12px;margin:0;padding:0;border:0;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const fontPx = _spFontPx();
    const style = doc.createElement('style');
    style.textContent = [
      `button{all:initial;pointer-events:auto;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;max-width:calc(100vw - 24px);`,
      `padding:${Math.round(fontPx * 0.6)}px ${Math.round(fontPx)}px;border-radius:999px;cursor:pointer;`,
      `font:600 ${fontPx}px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;`,
      'background:#FFFDFB;color:#A8556D;border:1.5px solid #C0687A;box-shadow:0 2px 10px rgba(60,30,40,.22);',
      '-webkit-tap-highlight-color:transparent;transition:opacity .15s;}',
      'button:focus-visible{outline:3px solid #C0687A;outline-offset:2px;}',
      '.dot{width:.55em;height:.55em;border-radius:50%;background:#C0687A;flex:none;}',
      'span.t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '@media (prefers-color-scheme: dark){button{background:#2A2326;color:#F2B9C5;border-color:#E29AAB;box-shadow:0 2px 10px rgba(0,0,0,.5);}.dot{background:#E29AAB;}}',
      '@media (prefers-reduced-motion: reduce){button{transition:none;}}',
    ].join('');
    const button = doc.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', SIZE_PILL_TEXT);
    button.setAttribute('aria-haspopup', 'dialog');
    const dot = doc.createElement('span');
    dot.className = 'dot';
    dot.setAttribute('aria-hidden', 'true');
    const words = doc.createElement('span');
    words.className = 't';
    words.textContent = SIZE_PILL_TEXT;
    button.append(dot, words);
    shadow.append(style, button);
    button.addEventListener('click', () => {
      if (opensBy === 'popup') openCard(button);
      else openSheet(button, true);
    });
    return { host, button };
  }

  function showPill() {
    if (pill) return;
    pill = makePill();
    (doc.body || doc.documentElement).appendChild(pill.host);
    place();
    win.addEventListener('scroll', schedulePlace, { passive: true });
    win.addEventListener('resize', schedulePlace, { passive: true });
    placeTimer = win.setInterval(place, 1500);
  }

  function hidePill() {
    if (!pill) return;
    win.removeEventListener('scroll', schedulePlace);
    win.removeEventListener('resize', schedulePlace);
    win.clearInterval(placeTimer);
    if (pill.host.parentNode) pill.host.parentNode.removeChild(pill.host);
    pill = null;
  }

  let placeQueued = false;
  function schedulePlace() {
    if (placeQueued) return;
    placeQueued = true;
    win.setTimeout(() => { placeQueued = false; place(); }, 120);
  }

  // What lies under a point, the pill and the sheet left out.
  function under(x, y) {
    const stack = typeof doc.elementsFromPoint === 'function' ? doc.elementsFromPoint(x, y) : [];
    return stack.filter((el) => el !== (pill && pill.host) && el !== (sheet && sheet.host) && el !== doc.documentElement && el !== doc.body);
  }

  // The top of a bar fixed to the screen's bottom edge (a store's sticky Add to cart), or null.
  function bottomBarTop(width, height) {
    let top = null;
    [SIZE_PILL_EDGE + 4, width / 2, width - SIZE_PILL_EDGE - 4].forEach((x) => {
      under(x, height - 3).forEach((el) => {
        for (let node = el; node && node !== doc.body && node !== doc.documentElement; node = node.parentElement) {
          const position = win.getComputedStyle(node).position;
          if (position === 'fixed' || position === 'sticky') {
            const rect = node.getBoundingClientRect();
            if (rect.bottom >= height - 4 && rect.top > height * 0.5 && (top == null || rect.top < top)) top = rect.top;
            break;
          }
        }
      });
    });
    return top;
  }

  // Whether the pill, at this corner and height, would sit over a store control.
  function spotFree(corner, bottom, size, width, height) {
    const right = corner === 'right';
    const x0 = right ? width - SIZE_PILL_EDGE - size.width : SIZE_PILL_EDGE;
    const y0 = height - bottom - size.height;
    const points = [[x0 + 4, y0 + 4], [x0 + size.width - 4, y0 + 4], [x0 + 4, y0 + size.height - 4], [x0 + size.width - 4, y0 + size.height - 4], [x0 + size.width / 2, y0 + size.height / 2]];
    return points.every(([x, y]) => {
      const top = under(x, y)[0];
      const control = top && top.closest ? top.closest(SIZE_PILL_CONTROLS) : null;
      if (!control) return true;
      // A product photo or banner that fills a quarter of the screen is not a
      // control she would mistap (Target's photo carousel is one big button);
      // Add to cart and the size chips are smaller, and stay clear.
      const r = control.getBoundingClientRect();
      return r.width * r.height > SIZE_PILL_LARGE_AREA * width * height;
    });
  }

  function place() {
    if (!pill) return;
    const width = win.innerWidth;
    const height = win.innerHeight;
    const rect = pill.button.getBoundingClientRect();
    const size = { width: Math.max(rect.width, 40), height: Math.max(rect.height, 30) };
    const barTop = bottomBarTop(width, height);
    const first = sizePillPlacement({ barTop, viewportHeight: height, rightFree: true, leftFree: true });
    const spot = sizePillPlacement({
      barTop, viewportHeight: height,
      rightFree: spotFree('right', first.bottom, size, width, height),
      leftFree: spotFree('left', first.bottom, size, width, height),
    });
    const style = pill.host.style;
    style.bottom = `calc(${spot.bottom}px + env(safe-area-inset-bottom, 0px))`;
    style.right = spot.corner === 'left' ? 'auto' : `${SIZE_PILL_EDGE}px`;
    style.left = spot.corner === 'left' ? `${SIZE_PILL_EDGE}px` : 'auto';
    // Both corners over the store's controls: out of the way until she scrolls on.
    pill.button.style.opacity = spot.corner ? '1' : '0';
    pill.button.style.pointerEvents = spot.corner ? 'auto' : 'none';
    pill.button.tabIndex = spot.corner ? 0 : -1;
  }

  // --- Safari (Phase 420): the extension's own card, opened by the background ---
  let asking = false;
  function openCard(opener) {
    if (asking || sheet) return;
    asking = true;
    let settled = false;
    const settle = (opened) => {
      if (settled) return;
      settled = true;
      asking = false;
      win.clearTimeout(timer);
      // Safari would not open it: where Measured Size is in its menu, in a sheet with no frame.
      if (!opened) openSheet(opener, false);
    };
    const timer = win.setTimeout(() => settle(false), SIZE_PILL_OPEN_WAIT_MS);
    try {
      chrome.runtime.sendMessage({ type: SIZE_PILL_OPEN_CARD }, (answer) => {
        void chrome.runtime.lastError; // read, so the browser does not log it as unchecked
        const opened = !!(answer && answer.opened === true);
        // The card came after the menu's words went up: they step aside for it.
        if (settled && opened) closeSheet(null);
        settle(opened);
      });
    } catch (err) {
      settle(false);
    }
  }

  // --- The sheet: the card on the page (Firefox for Android), or Safari's menu words ---
  function openSheet(opener, withCard) {
    if (sheet) return;
    const host = doc.createElement('div');
    host.id = SIZE_PILL_SHEET_ID;
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:0;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const wide = win.innerWidth >= 700;
    const style = doc.createElement('style');
    style.textContent = [
      '.title{flex:1;padding-left:16px;font:600 15px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#5C4A50;}',
      '.back{position:fixed;inset:0;background:rgba(20,10,14,.38);}',
      '.panel{position:fixed;display:flex;flex-direction:column;background:#FFFDFB;overflow:hidden;box-shadow:0 -4px 24px rgba(0,0,0,.25);',
      wide ? `right:16px;bottom:16px;width:400px;height:${withCard ? 'min(82vh,720px)' : 'auto'};border-radius:16px;}`
        : `left:0;right:0;bottom:0;height:${withCard ? 'min(88vh,760px)' : 'auto'};border-radius:16px 16px 0 0;padding-bottom:env(safe-area-inset-bottom,0px);}`,
      '.bar{display:flex;justify-content:flex-end;align-items:center;flex:none;height:44px;padding:0 4px;}',
      '.close{all:initial;box-sizing:border-box;width:44px;height:44px;display:flex;align-items:center;justify-content:center;cursor:pointer;',
      'font:400 26px/1 -apple-system,BlinkMacSystemFont,sans-serif;color:#5C4A50;border-radius:50%;}',
      '.close:focus-visible{outline:3px solid #C0687A;outline-offset:-3px;}',
      'iframe{flex:1;width:100%;border:0;background:transparent;}',
      `.words{margin:4px 20px 24px;font:400 ${_spFontPx() + 3}px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#3D3236;}`,
      '@media (prefers-color-scheme: dark){.panel{background:#1E1A1C;}.close,.title,.words{color:#E8DCE0;}}',
    ].join('');
    const make = (tag, className, attrs) => {
      const el = doc.createElement(tag);
      if (className) el.className = className;
      Object.keys(attrs || {}).forEach((name) => el.setAttribute(name, attrs[name]));
      return el;
    };
    const back = make('div', 'back');
    const panel = make('div', 'panel', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Measured Size' });
    const bar = make('div', 'bar');
    const title = make('span', 'title', { 'aria-hidden': 'true' });
    title.textContent = 'Measured Size';
    const closeButton = make('button', 'close', { type: 'button', 'aria-label': 'Close Measured Size' });
    closeButton.textContent = '×';
    bar.append(title, closeButton);
    if (withCard) {
      // Firefox for Android only (sizePillOpensCardBy()): never in Safari, whose page this crashes.
      const frame = make('iframe', null, { title: 'Measured Size' });
      frame.src = chrome.runtime.getURL('popup.html');
      panel.append(bar, frame);
    } else {
      const words = make('p', 'words');
      words.textContent = sizePillMenuWords(navigator.userAgent, navigator.maxTouchPoints);
      panel.append(bar, words);
    }
    shadow.append(style, back, panel);
    const close = () => closeSheet(opener);
    back.addEventListener('click', close);
    closeButton.addEventListener('click', close);
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    win.addEventListener('keydown', onKey, true);
    (doc.body || doc.documentElement).appendChild(host);
    sheet = { host, onKey };
    // display, not visibility: the button's all:initial would undo an inherited visibility.
    if (pill) pill.host.style.display = 'none';
    closeButton.focus();
  }

  function closeSheet(opener) {
    if (!sheet) return;
    win.removeEventListener('keydown', sheet.onKey, true);
    if (sheet.host.parentNode) sheet.host.parentNode.removeChild(sheet.host);
    sheet = null;
    if (pill) {
      pill.host.style.display = '';
      if (opener && opener.isConnected) opener.focus();
    }
  }

  // "Show me on the page" in the card: the sheet steps aside so the page shows.
  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === 'MEASURED_SHOW_SIZE') closeSheet(pill && pill.button);
    return undefined;
  });

  function update() {
    if (sizePillShouldShow(location.href, stored)) showPill();
    else {
      hidePill();
      closeSheet(null);
    }
  }

  chrome.storage.local.get(['measurements', SIZE_PILL_OFF_KEY], (got) => {
    stored = got || {};
    update();
  });
  if (chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !(changes.measurements || changes[SIZE_PILL_OFF_KEY])) return;
      if (changes.measurements) stored.measurements = changes.measurements.newValue;
      if (changes[SIZE_PILL_OFF_KEY]) stored[SIZE_PILL_OFF_KEY] = changes[SIZE_PILL_OFF_KEY].newValue;
      update();
    });
  }
  // Target moves between pages without loading a new one: its address is checked again.
  win.setInterval(() => {
    if (location.href === lastAddress) return;
    lastAddress = location.href;
    closeSheet(null);
    update();
  }, 1000);
}

// Her larger text on iPhone and iPad (Phase 411's rule for the popup), at 13px for the usual size.
function _spFontPx() {
  try {
    const probe = document.createElement('span');
    probe.style.font = '-apple-system-body';
    // A browser without the system's text styles (Firefox for Android) keeps 13px.
    if (!probe.style.font) return 13;
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    (document.body || document.documentElement).appendChild(probe);
    const body = parseFloat(getComputedStyle(probe).fontSize);
    probe.remove();
    // browserCompat.js measuredRootFontPx()'s rule: 17px is iOS's usual size; at most twice it, never under 12px.
    if (!(body > 0)) return 13;
    return Math.round(Math.min(26, Math.max(12, (13 * body) / 17)) * 10) / 10;
  } catch (err) {
    return 13;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    sizePillBrowserShowsIt, sizePillShouldShow, sizePillBraListing, sizePillPlacement, sizePillOpensCardBy, sizePillMenuWords,
    SIZE_PILL_STORES, SIZE_PILL_BRA_WORD, SIZE_PILL_OFF_KEY, SIZE_PILL_TEXT, SIZE_PILL_OPEN_CARD, SIZE_PILL_MENU_IPHONE, SIZE_PILL_MENU_IPAD,
  };
} else if (typeof chrome !== 'undefined' && chrome.runtime && chrome.storage) {
  _spStartInPage();
}
