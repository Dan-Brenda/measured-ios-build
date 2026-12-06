/**
 * Measured — the browser compatibility layer (Phase 397, the extension ready
 * for Safari on iPhone and iPad).
 *
 * Chrome and Safari run the same extension, one codebase (Dan's decision,
 * 2026-10-08). Every API the extension calls works in Safari as written
 * (PHASE397_SAFARI_IOS_READINESS_FINDINGS.md, the compatibility audit), so this
 * layer holds only what Safari presents differently, and names it here, in one
 * place:
 *
 *   - On iPhone, Safari shows the popup as a sheet the full width of the phone,
 *     not as a popover sized to the page (Apple, WWDC21 "Meet Safari Web
 *     Extensions on iOS"). popup.css lays the card out to fill the sheet where
 *     the page is marked `data-sheet="phone"`.
 *   - In Safari the page's own background must cover the whole sheet or
 *     popover, or Safari's material shows round it (the same session). popup.css
 *     colours the page where it is marked `data-browser="safari"`.
 *   - On iPad (Phase 401), Safari shows the popup as a popover sized to the
 *     card while its window is a regular width, and as a sheet the width of the
 *     window when the window is compact: Split View, Slide Over, a narrow
 *     window (WebKit, WebExtensionActionCocoa.mm: a form sheet in a compact
 *     horizontal size class, otherwise a popover). The page is marked
 *     `data-device="ipad"`, and popup.css fills a sheet only when the page is
 *     laid out wider than the 300 px card, which a popover sized to the card
 *     never is.
 *
 *   - Firefox for Android (Phase 402) opens the popup full screen, a page the
 *     width of the phone, like Safari's iPhone sheet, so its popup is marked
 *     `data-sheet="phone"` too and gets the same phone rules in popup.css
 *     (PHASE399_FIREFOX_DESKTOP_AND_ANDROID_FINDINGS.md found the 300 px card
 *     in the top-left of the screen). It is not marked `data-browser`: that
 *     mark is Safari's. Firefox on a computer shows a popup sized to the card,
 *     as Chrome does, and is marked with nothing.
 *
 * Phase 404 (the pre-release fixes) adds three things the popup asks here, in
 * one place, for every browser:
 *
 *   - Whether the listing is in a private window (Chrome's Incognito, Firefox's
 *     and Safari's private browsing). Nothing about a private window's browsing
 *     is saved (Mozilla's add-on policy 6.3, "Data from private browsing
 *     sessions must not be stored", applied to every browser; Dan's decision,
 *     2026-10-09). The popup asks measuredIsPrivateWindow() and tells the page
 *     reader with each request.
 *   - The browser's name, for the "Report a problem" email.
 *   - How a report email opens: a new tab, but on Firefox for Android, whose
 *     tabs API loads a mailto: address as a web page, this extension's own page
 *     hands it to her mail app (measuredOpenEmail(), measuredEmailHandoff()).
 *
 * Phase 411 (dark mode and larger text) adds two:
 *
 *   - Larger text in Safari on iPhone and iPad: the popup's text follows
 *     Dynamic Type, the text size she picks in iOS's Settings
 *     (applyMeasuredTextScale()). Chrome and Firefox scale it themselves (browser
 *     zoom, and the browser's own font size, which popup.css's rem sizes follow).
 *   - The app's Shop tab, which runs these files at its own address, is marked
 *     `data-app="shop"`: its card sits in the app's own sheet, which has no
 *     title, so the card keeps its "Measured Size" heading there.
 *
 * In Chrome this marks nothing: the extension's address is chrome-extension://,
 * so no attribute is set and no Safari rule in popup.css applies. Chrome's popup
 * is laid out exactly as before this file existed.
 *
 * Loaded by popup.html in its <head>, before the page is drawn, so the marks are
 * there for the first paint. Plain script, no module; exports for the tests.
 */

/**
 * Which browser runs the extension, from the extension's own address:
 * 'safari' for safari-web-extension://, 'firefox' for moz-extension:// (Phase
 * 402), otherwise 'chrome' (Chrome, and the Chromium browsers that run the
 * Chrome package as it is).
 */
function measuredBrowser(runtime) {
  try {
    const base = runtime && typeof runtime.getURL === 'function' ? String(runtime.getURL('')) : '';
    if (/^safari-web-extension:/i.test(base)) return 'safari';
    if (/^moz-extension:/i.test(base)) return 'firefox';
    return 'chrome';
  } catch (err) {
    return 'chrome';
  }
}

/**
 * Whether Safari shows the popup as a phone's full-width sheet: Safari on an
 * iPhone (or iPod touch), whose user agent names the device. An iPad's Safari
 * presents itself as a Mac; its popup is measuredPopupIsIPad()'s.
 */
function measuredPopupIsPhoneSheet(browser, userAgent) {
  const ua = String(userAgent || '');
  if (browser === 'firefox') return measuredPopupIsFirefoxAndroid(browser, ua);
  return browser === 'safari' && /\b(iPhone|iPod)\b/.test(ua);
}

/**
 * Phase 402: whether Firefox runs on Android, where it opens the popup full
 * screen. Firefox for Android names Android in its user agent ("Mozilla/5.0
 * (Android 16; Mobile; rv:157.0) Gecko/157.0 Firefox/157.0", and "Tablet"
 * in place of "Mobile" on a tablet, where the popup is full screen too).
 */
function measuredPopupIsFirefoxAndroid(browser, userAgent) {
  return browser === 'firefox' && /\bAndroid\b/.test(String(userAgent || ''));
}

/**
 * Whether Safari runs on an iPad (Phase 401). An iPad's Safari usually presents
 * itself as a Mac, and a Mac has no touch screen, so a Mac user agent with more
 * than one touch point is an iPad; in a narrow window it may name the iPad
 * itself. Never an iPhone, whose sheet has its own mark.
 */
function measuredPopupIsIPad(browser, userAgent, maxTouchPoints) {
  if (browser !== 'safari') return false;
  const ua = String(userAgent || '');
  if (/\b(iPhone|iPod)\b/.test(ua)) return false;
  return /\biPad\b/.test(ua) || (/\bMacintosh\b/.test(ua) && Number(maxTouchPoints) > 1);
}

/**
 * Marks the popup's root element for popup.css; marks nothing in Chrome, nor
 * in Firefox on a computer.
 */
function markMeasuredBrowser(doc, runtime, userAgent, maxTouchPoints) {
  const browser = measuredBrowser(runtime);
  if (browser === 'chrome' || !doc || !doc.documentElement) return browser;
  if (browser === 'firefox') {
    if (measuredPopupIsPhoneSheet(browser, userAgent)) doc.documentElement.setAttribute('data-sheet', 'phone');
    return browser;
  }
  doc.documentElement.setAttribute('data-browser', browser);
  if (measuredIsShopTab(runtime)) doc.documentElement.setAttribute('data-app', 'shop');
  if (measuredPopupIsPhoneSheet(browser, userAgent)) doc.documentElement.setAttribute('data-sheet', 'phone');
  else if (measuredPopupIsIPad(browser, userAgent, maxTouchPoints)) doc.documentElement.setAttribute('data-device', 'ipad');
  return browser;
}

/**
 * Phase 420: the tabs API, where the card may call it. None where the browser
 * gives the card none (Firefox for Android's pill sheet, Phase 416), and none
 * for a card in a frame on a store's page in Safari: Safari crashes that page's
 * web content process when an extension page in a frame on it calls the tabs
 * API (Dan's iPhone, 2026-10-11, the size pill's sheet on Target; found in
 * Safari in the iOS simulator, PHASE420_SAFARI_PILL_FIX_FINDINGS.md). The pill
 * no longer frames the card in Safari; this keeps any other way the card could
 * end up in a frame there from bringing the crash back. The app's Shop tab
 * shows the card in a view of its own, never in a frame on a page.
 *
 * @param {object} runtime - chrome.runtime
 * @param {object} tabs - chrome.tabs, or undefined
 * @param {Window} win - the card's own window
 * @returns {object|null} tabs, or null where it must not be called
 */
function measuredCardTabs(runtime, tabs, win) {
  if (!tabs || typeof tabs.query !== 'function') return null;
  if (measuredBrowser(runtime) !== 'safari' || measuredIsShopTab(runtime)) return tabs;
  let inFrame = true;
  try { inFrame = !win || win.top !== win; } catch (err) { inFrame = true; }
  return inFrame ? null : tabs;
}

/**
 * Phase 411: the app's Shop tab runs the extension's files at its own address
 * (ios/shop/shop-bridge.js), as measuredBrowserName() reads it.
 */
function measuredIsShopTab(runtime) {
  try {
    const base = runtime && typeof runtime.getURL === 'function' ? String(runtime.getURL('')) : '';
    return /^safari-web-extension:\/\/measuredsize-app\//i.test(base);
  } catch (err) {
    return false;
  }
}

/**
 * Phase 411: larger text in Safari on iPhone and iPad. Web pages there follow
 * Dynamic Type only through the system's text styles, so the popup reads one:
 * `-apple-system-body` is 17 px at iOS's default text size and follows the
 * size she picks in Settings (14 px at the smallest; 23 px at the largest of
 * the standard sizes; 28 to 53 px at the larger accessibility sizes). The
 * popup's root font size, which every size in popup.css is a fraction of, is
 * set in proportion: 16 px at the default, so the card is the card she knows,
 * and at most twice that (32 px), where the sheet's width still holds a word
 * of the card's body text with room around it. Never under 12 px.
 *
 * @param {number} systemBodyPx - -apple-system-body's size, in px
 * @returns {number|null} the root font size in px, or null for no reading
 */
const MEASURED_TEXT_ROOT_PX = 16;
const MEASURED_IOS_DEFAULT_BODY_PX = 17;
const MEASURED_TEXT_MAX_SCALE = 2;

function measuredRootFontPx(systemBodyPx) {
  const px = Number(systemBodyPx);
  if (!(px > 0)) return null;
  const scaled = (MEASURED_TEXT_ROOT_PX * px) / MEASURED_IOS_DEFAULT_BODY_PX;
  return Math.round(Math.min(MEASURED_TEXT_ROOT_PX * MEASURED_TEXT_MAX_SCALE, Math.max(12, scaled)) * 100) / 100;
}

/**
 * Phase 411: applies measuredRootFontPx() to a popup marked as Safari's on an
 * iPhone or an iPad (markMeasuredBrowser()), from a probe styled with the
 * system's body text. A browser that does not know `-apple-system-body`
 * ignores the style, and nothing is set. Returns the root size set, or null.
 */
function applyMeasuredTextScale(doc, win) {
  try {
    const root = doc && doc.documentElement;
    if (!root) return null;
    const iOS = (root.getAttribute('data-browser') === 'safari' && root.getAttribute('data-sheet') === 'phone') || root.getAttribute('data-device') === 'ipad';
    if (!iOS) return null;
    const probe = doc.createElement('span');
    probe.style.font = '-apple-system-body';
    if (!probe.style.font) return null;
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    root.appendChild(probe);
    const px = parseFloat((win || window).getComputedStyle(probe).fontSize);
    probe.remove();
    const rootPx = measuredRootFontPx(px);
    if (rootPx == null) return null;
    root.style.fontSize = `${rootPx}px`;
    root.setAttribute('data-text-px', String(rootPx));
    return rootPx;
  } catch (err) {
    return null;
  }
}

/**
 * Phase 404: whether the listing is in a private window. The tab says so in
 * every browser (`tab.incognito`: Chrome, Firefox on computers and Android,
 * Safari 14 and later); an extension page running in a private window says so
 * too (`extension.inIncognitoContext`), in case a browser leaves the tab's
 * answer out. Either is enough. With neither (no tab, as in the app's Shop tab,
 * which keeps nothing from a visit anyway), it is not private.
 */
function measuredIsPrivateWindow(tab, extension) {
  if (tab && tab.incognito === true) return true;
  try {
    return !!(extension && extension.inIncognitoContext === true);
  } catch (err) {
    return false;
  }
}

/**
 * Phase 404: the browser's name, as the "Report a problem" email gives it, so
 * a report says where the problem happened. Read from the same signals the
 * layout marks use; Chromium browsers that run the Chrome package name
 * themselves in the user agent (Edge, Opera). The app's Shop tab runs the
 * extension's files at its own address (ios/shop/shop-bridge.js).
 */
function measuredBrowserName(runtime, userAgent, maxTouchPoints) {
  const ua = String(userAgent || '');
  let base = '';
  try { base = runtime && typeof runtime.getURL === 'function' ? String(runtime.getURL('')) : ''; } catch (err) { base = ''; }
  const browser = measuredBrowser(runtime);
  if (browser === 'safari') {
    if (/^safari-web-extension:\/\/measuredsize-app\//i.test(base)) return 'the Measured Size app (Shop tab)';
    if (measuredPopupIsPhoneSheet(browser, ua)) return 'Safari on iPhone';
    if (measuredPopupIsIPad(browser, ua, maxTouchPoints)) return 'Safari on iPad';
    return 'Safari on Mac';
  }
  if (browser === 'firefox') return measuredPopupIsFirefoxAndroid(browser, ua) ? 'Firefox for Android' : 'Firefox';
  if (/\bEdg\//.test(ua)) return 'Microsoft Edge';
  if (/\bOPR\//.test(ua)) return 'Opera';
  return 'Chrome';
}

/**
 * Phase 404: how the report links open her email program. Chrome, Safari and
 * Firefox on a computer open the mailto: address as a new tab, which hands it
 * to her mail program (Phase 384; Firefox 157 on a computer shows its "choose
 * an application" dialog). Firefox for Android does not. Its tabs API reads
 * "mailto:support@measuredsize.com?subject=..." as a web address whose user
 * name is "mailto:support": tabs.create() loaded
 * https://measuredsize.com/?subject=...&body=... in a new tab, sending the
 * email's text to the site's host instead of opening her mail app, and
 * tabs.update() on the listing's tab did the same after offering Gmail (both
 * seen on the emulator, Firefox for Android 157.0.1). The popup following the
 * link itself does nothing there. What works: the extension's own page, opened
 * in a tab at popup.html#send-email=<the mailto: address>, follows the link as
 * a page does; Firefox asks "Open this link in Gmail app?", nothing loads, and
 * the page closes itself 1.5 s later (measuredEmailHandoff() below; the same
 * emulator). Firefox then shows the tab before it, which is her listing when
 * the listing is her last tab. Two ways back to the listing failed there: the
 * page switching to it dismissed Firefox's Gmail question, and tabs.create()
 * given index and openerTabId opened no tab at all.
 * Returns how it opened: 'own page' or 'new tab'.
 */
const MEASURED_EMAIL_HANDOFF = '#send-email=';

function measuredOpenEmail(mailto, runtime, tabs, win, userAgent) {
  if (measuredPopupIsFirefoxAndroid(measuredBrowser(runtime), userAgent) && tabs && typeof tabs.create === 'function' && runtime && typeof runtime.getURL === 'function') {
    tabs.create({ url: `${runtime.getURL('popup.html')}${MEASURED_EMAIL_HANDOFF}${encodeURIComponent(mailto)}` });
    return 'own page';
  }
  if (tabs && typeof tabs.create === 'function') tabs.create({ url: mailto });
  else if (win && typeof win.open === 'function') win.open(mailto, '_blank');
  return 'new tab';
}

/**
 * Phase 404: the other half of the hand-off. On popup.html opened at
 * #send-email=<a mailto: address> (measuredOpenEmail() opens it), the page shows
 * nothing, follows the address and closes itself; popup.js does not start. True
 * when it did. Anything but a mailto: address is ignored. Phase 521 (the 1.1.0
 * audit's F8.4): a website can reach it only in the Firefox package, which lists
 * popup.html as web-accessible to www.target.com for the size pill's sheet; a
 * target.com page could open it there, and it would only follow a mailto:
 * address, which any page can do itself. The Chrome and Safari packages list it
 * for no site.
 */
function measuredEmailHandoff(win) {
  try {
    const hash = String((win && win.location && win.location.hash) || '');
    if (hash.indexOf(MEASURED_EMAIL_HANDOFF) !== 0) return false;
    const mailto = decodeURIComponent(hash.slice(MEASURED_EMAIL_HANDOFF.length));
    if (!/^mailto:/i.test(mailto)) return false;
    if (win.document && win.document.documentElement) win.document.documentElement.style.display = 'none';
    win.location.href = mailto;
    win.setTimeout(() => win.close(), 1500);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Phase 406: the step-by-step guide for the browser she is in, which "How to
 * use" opens (on the first-open form and at the foot of the card). Chrome on a
 * computer, Firefox on a computer, Firefox for Android, Safari on iPhone and
 * Safari on iPad each have a guide at measuredsize.com/help/; Safari on a Mac
 * and the Chromium browsers that run the Chrome package (Edge, Opera) get the
 * start page, which asks which one she needs. The app's Shop tab runs these
 * files at its own address with an iPhone's or an iPad's user agent, so it gets
 * that device's guide, whose second part is the Shop tab.
 */
const MEASURED_HELP_BASE = 'https://measuredsize.com/help/';

function measuredHelpPage(runtime, userAgent, maxTouchPoints) {
  const ua = String(userAgent || '');
  const browser = measuredBrowser(runtime);
  let page = '';
  if (browser === 'safari') {
    if (/\b(iPhone|iPod)\b/.test(ua)) page = 'iphone.html';
    else if (measuredPopupIsIPad(browser, ua, maxTouchPoints)) page = 'ipad.html';
  } else if (browser === 'firefox') {
    page = measuredPopupIsFirefoxAndroid(browser, ua) ? 'android.html' : 'firefox.html';
  } else if (!/\b(Edg|OPR)\//.test(ua)) {
    page = 'chrome.html';
  }
  return MEASURED_HELP_BASE + page;
}

/**
 * Phase 419: her measurements, entered once for Safari and the app (Dan's
 * decision at the Phase 410 merge). On iPhone and iPad the Safari extension
 * and the Measured Size app share one small record in an App Group, a folder
 * on the phone both belong to: her measurements, or that she deleted her
 * saved data, and when (PHASE419_MEASUREMENT_SHARING_FINDINGS.md). The most
 * recent save wins. Nothing leaves the phone.
 *
 * Safari keeps the extension's storage where the app can't read it, so the
 * popup reaches the record through the extension's native handler
 * (browser.runtime.sendNativeMessage, Safari only; ios/Extension/
 * SafariWebExtensionHandler.swift, ios/Shared/SharedMeasurements.swift), and
 * iOS gives the app no way to message the popup, so the popup asks when it
 * opens:
 *
 *   - measuredSyncWithApp(): before the popup reads her measurements, the
 *     record's are taken when they were saved after the popup's own last save
 *     (or delete), and the popup's are sent when they are the newer.
 *   - measuredSharedStamp() and measuredTellApp(): a save in the popup writes
 *     its time with her measurements, in one write, then sends both; "Delete my
 *     saved data" writes its time and sends that. A message lost because the
 *     popup closed first is sent the next time it opens, as the newer.
 *
 * Only in Safari's own extension: Chrome, Firefox and the app's Shop tab (whose
 * card keeps her measurements in the app itself, ios/App/ShopBridge.swift) send
 * nothing, store nothing new, and the popup reads her measurements exactly as
 * before, at once. The one thing stored beside them in Safari is the time of
 * the last save or delete (MEASURED_SHARED_STAMP_KEY).
 */
const MEASURED_SHARED_STAMP_KEY = 'measuredSharedAt';
const MEASURED_SHARED_MEASUREMENTS_KEY = 'measurements';
const MEASURED_SHARED_OVERRIDES_KEY = 'measuredSizeOverrides';
// Safari ignores this and messages the extension's own app (Apple, "Messaging
// between the app and JavaScript in a Safari web extension").
const MEASURED_APP_ID = 'com.measuredsize.ios';
// How long the popup waits for the app's record before it carries on with its own.
const MEASURED_APP_WAIT_MS = 2000;

/** Whether this popup shares her measurements with the app: Safari's own extension only. */
function measuredSharesWithApp(runtime) {
  return measuredBrowser(runtime) === 'safari' && !measuredIsShopTab(runtime)
    && !!runtime && typeof runtime.sendNativeMessage === 'function';
}

/** Her measurements in the extension's saved shape, or null for anything else. */
function measuredCleanMeasurements(value) {
  if (!value || typeof value !== 'object') return null;
  const number = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 200;
  if (!number(value.underbust) || !number(value.bust)) return null;
  if (value.unit !== 'in' && value.unit !== 'cm') return null;
  const clean = { underbust: value.underbust, bust: value.bust, unit: value.unit };
  if (value.unit === 'cm') {
    if (number(value.underbustCm)) clean.underbustCm = value.underbustCm;
    if (number(value.bustCm)) clean.bustCm = value.bustCm;
  }
  // Phase 508 (SU-2): and the optional measurements of the declared list (waist, hips), kept the same way, so the
  // route carries them between the app and Safari (src/measurementValidation.js cleanOptionalMeasurements()).
  return Object.assign(clean, measuredCleanOptional(value, value.unit));
}

/** Phase 508: the optional measurements' fields to keep, or none where the declared list isn't loaded. */
function measuredCleanOptional(value, unit) {
  if (typeof cleanOptionalMeasurements === 'function') return cleanOptionalMeasurements(value, unit);
  if (typeof module !== 'undefined' && module.exports) return require('./measurementValidation').cleanOptionalMeasurements(value, unit);
  return {};
}

/** The app's answer to "get", checked: { savedAt, measurements } or { savedAt, deleted: true }, or null. */
function measuredSharedRecord(answer) {
  const record = answer && answer.ok === true && answer.record;
  if (!record || typeof record !== 'object') return null;
  const savedAt = record.savedAt;
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || savedAt < 0) return null;
  if (record.deleted === true) return { savedAt, deleted: true };
  const measurements = measuredCleanMeasurements(record.measurements);
  return measurements ? { savedAt, measurements } : null;
}

/**
 * What to do on opening, from what the popup keeps (`mine`: its measurements
 * and its stamp) and the app's record: take the record, send the popup's own,
 * or nothing. The stamp is the time of the popup's last save or delete, or of
 * the record it last took; with none (never shared: a first open after this
 * update), any record is newer. Measurements saved before this update have no
 * time, so they are sent as of 0, and a record with a time wins over them.
 */
function measuredSharedPlan(mine, record) {
  const own = measuredCleanMeasurements(mine && mine[MEASURED_SHARED_MEASUREMENTS_KEY]);
  const raw = mine && mine[MEASURED_SHARED_STAMP_KEY];
  const stamp = typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : null;
  const mineAt = stamp === null ? -1 : stamp;
  if (record && record.savedAt > mineAt) return { take: record };
  if (record && record.savedAt === mineAt) return {};
  // No record, or an older one: the popup's own state is the newer.
  if (own) return { send: { op: 'save', measurements: own, savedAt: stamp === null ? 0 : stamp }, stampFirst: stamp === null };
  if (stamp !== null) return { send: { op: 'delete', savedAt: stamp } };
  return {};
}

/**
 * Asks the extension's native handler; resolves with its answer, or null when
 * it gives none in time (or there is no handler). Safari answers by callback,
 * or by promise when called without one; either is taken, once.
 */
function measuredAskApp(runtime, message, waitMs, timers) {
  // Called as plain functions: a browser refuses setTimeout called as another object's method ("Illegal
  // invocation"), which Node allows, so { setTimeout, clearTimeout } passed the suite and failed in WebKit (PR #363's
  // first iOS run, 38149305130: no message ever reached the app).
  const clock = timers || { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id) };
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clock.clearTimeout(timer);
      resolve(value && typeof value === 'object' ? value : null);
    };
    timer = clock.setTimeout(() => finish(null), waitMs == null ? MEASURED_APP_WAIT_MS : waitMs);
    try {
      const pending = runtime.sendNativeMessage(MEASURED_APP_ID, Object.assign({ type: 'measuredShared' }, message), (answer) => {
        let failed = false;
        try { failed = !!runtime.lastError; } catch (err) { failed = true; }
        finish(failed ? null : answer);
      });
      if (pending && typeof pending.then === 'function') pending.then(finish, () => finish(null));
    } catch (err) {
      finish(null);
    }
  });
}

/**
 * Before the popup reads her measurements: in Safari's own extension, takes
 * the app's record when it is the newer (her measurements, or everything
 * deleted, as "Delete my saved data" deletes it), or sends the popup's own when
 * they are; then calls done(). Anywhere else, calls done() at once, before
 * returning, and touches nothing. Returns whether it asked the app.
 */
function measuredSyncWithApp(local, session, runtime, done, options) {
  const finish = typeof done === 'function' ? done : () => {};
  if (!local || !measuredSharesWithApp(runtime)) {
    finish();
    return false;
  }
  const opts = options || {};
  let finished = false;
  const once = () => {
    if (finished) return;
    finished = true;
    finish();
  };
  const dropOverrides = (then) => {
    try {
      if (session && typeof session.remove === 'function') session.remove(MEASURED_SHARED_OVERRIDES_KEY, () => then());
      else then();
    } catch (err) {
      then();
    }
  };
  try {
    local.get([MEASURED_SHARED_MEASUREMENTS_KEY, MEASURED_SHARED_STAMP_KEY], (mine) => {
      measuredAskApp(runtime, { op: 'get' }, opts.waitMs, opts.timers).then((answer) => {
        // Phase 452: the app's developer mode (About, the version tapped seven times) turns on
        // the card's developer tools in Safari too, and off; the app answers it with the record.
        const developer = answer && typeof answer.developer === 'boolean' ? answer.developer : null;
        const settle = () => {
          if (developer !== null) {
            try { if (developer) local.set({ measuredDevMode: true }); else local.remove('measuredDevMode'); } catch (err) { /* the tools stay as they were */ }
            if (typeof opts.onDeveloper === 'function') opts.onDeveloper(developer);
          }
          once();
        };
        const plan = measuredSharedPlan(mine || {}, measuredSharedRecord(answer));
        if (plan.take && plan.take.deleted) {
          // Deleted in the app: everything the extension saved goes, as its own button deletes it.
          local.clear(() => local.set({ [MEASURED_SHARED_STAMP_KEY]: plan.take.savedAt }, () => {
            if (session && typeof session.clear === 'function') session.clear(settle); else settle();
          }));
        } else if (plan.take) {
          const before = JSON.stringify(measuredCleanMeasurements(mine && mine[MEASURED_SHARED_MEASUREMENTS_KEY]));
          const changed = before !== JSON.stringify(plan.take.measurements);
          local.set({ [MEASURED_SHARED_MEASUREMENTS_KEY]: plan.take.measurements, [MEASURED_SHARED_STAMP_KEY]: plan.take.savedAt }, () => {
            // New measurements ask for a fresh calculation, as the popup's own form does.
            if (changed) dropOverrides(settle); else settle();
          });
        } else if (plan.send) {
          const send = () => measuredAskApp(runtime, plan.send, opts.waitMs, opts.timers);
          if (plan.stampFirst) local.set({ [MEASURED_SHARED_STAMP_KEY]: plan.send.savedAt }, () => { send(); settle(); });
          else { send(); settle(); }
        } else {
          settle();
        }
      }, () => once());
    });
  } catch (err) {
    once();
  }
  return true;
}

/**
 * What a save in the popup writes beside her measurements: in Safari's own
 * extension, the time of the save ({ measuredSharedAt }); anywhere else,
 * nothing ({}), so Chrome and Firefox store exactly what they stored before.
 */
function measuredSharedStamp(runtime, now) {
  if (!measuredSharesWithApp(runtime)) return {};
  return { [MEASURED_SHARED_STAMP_KEY]: typeof now === 'number' ? now : Date.now() };
}

/**
 * After the popup saved (op 'save', with what it wrote: her measurements and
 * the stamp) or deleted (op 'delete'), tells the app, in Safari's own extension
 * only. A delete writes its time first, since "Delete my saved data" cleared
 * the stamp with everything else. Returns whether it told the app.
 */
function measuredTellApp(local, runtime, op, written, options) {
  if (!measuredSharesWithApp(runtime)) return false;
  const opts = options || {};
  if (op === 'save') {
    const measurements = measuredCleanMeasurements(written && written[MEASURED_SHARED_MEASUREMENTS_KEY]);
    const savedAt = written && written[MEASURED_SHARED_STAMP_KEY];
    if (!measurements || typeof savedAt !== 'number') return false;
    measuredAskApp(runtime, { op: 'save', measurements, savedAt }, opts.waitMs, opts.timers);
    return true;
  }
  if (op === 'delete' && local) {
    const savedAt = typeof opts.now === 'number' ? opts.now : Date.now();
    try {
      local.set({ [MEASURED_SHARED_STAMP_KEY]: savedAt }, () => measuredAskApp(runtime, { op: 'delete', savedAt }, opts.waitMs, opts.timers));
    } catch (err) {
      return false;
    }
    return true;
  }
  return false;
}

const measuredHandingOffEmail = typeof window !== 'undefined' ? measuredEmailHandoff(window) : false;

if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.runtime) {
  markMeasuredBrowser(document, chrome.runtime,
    typeof navigator !== 'undefined' ? navigator.userAgent : '',
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);
  applyMeasuredTextScale(document, typeof window !== 'undefined' ? window : null);
}

/**
 * Phase 452 (developer mode only): where a page saved for testing goes. In
 * Safari's own extension and in the app's Shop tab it goes to the app, which
 * keeps it in the folder the app and its extension share and lists it under
 * About, "Saved for testing", for Dan to send with the share sheet; Chrome and
 * Firefox keep it themselves (src/devCapture.js). Never sent anywhere else.
 */
function measuredCaptureGoesToApp(runtime) {
  return (measuredBrowser(runtime) === 'safari' || measuredIsShopTab(runtime))
    && !!runtime && typeof runtime.sendNativeMessage === 'function';
}

// A capture's data goes to the app in parts this long (a multiple of 4, so each part of base64 decodes on its own).
const MEASURED_CAPTURE_PART = 393216;

/**
 * Hands one capture (src/pageCapture.js capturePage()'s result) to the app, in
 * parts: { type: 'measuredCapture', op: 'begin' | 'part' | 'end' }
 * (ios/Shared/DeveloperCaptures.swift CaptureMessages). Resolves with the
 * app's last answer ({ ok, saved, reason }), or { ok: false } when it gave none.
 *
 * @param {object} meta - { trigger, address, share } (share: the app shows its share sheet once saved, the Shop tab only)
 */
async function measuredSendCaptureToApp(runtime, capture, meta, options) {
  const opts = options || {};
  if (!measuredCaptureGoesToApp(runtime) || !capture || capture.ok !== true) return { ok: false, reason: 'no app to keep it' };
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const data = String(capture.data || '');
  const parts = Math.max(1, Math.ceil(data.length / MEASURED_CAPTURE_PART));
  const ask = (message) => measuredAskApp(runtime, Object.assign({ type: 'measuredCapture', id }, message), opts.waitMs == null ? 10000 : opts.waitMs, opts.timers);
  const info = meta || {};
  const begun = await ask({
    op: 'begin', name: capture.name, encoding: capture.encoding, bytes: capture.bytes, parts,
    host: (capture.summary && capture.summary.host) || '', title: (capture.summary && capture.summary.title) || '',
    road: (capture.summary && capture.summary.road) || '', trigger: info.trigger || { kind: 'button' },
    address: info.address || '', share: info.share === true,
  });
  if (!begun || begun.ok !== true) return begun || { ok: false };
  for (let i = 0; i < parts; i += 1) {
    const answer = await ask({ op: 'part', index: i, data: data.slice(i * MEASURED_CAPTURE_PART, (i + 1) * MEASURED_CAPTURE_PART) });
    if (!answer || answer.ok !== true) return answer || { ok: false };
  }
  return (await ask({ op: 'end', parts })) || { ok: false };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { measuredBrowser, measuredPopupIsPhoneSheet, measuredPopupIsFirefoxAndroid, measuredPopupIsIPad, markMeasuredBrowser, measuredIsPrivateWindow, measuredBrowserName, measuredOpenEmail, measuredEmailHandoff, MEASURED_EMAIL_HANDOFF, measuredHelpPage, MEASURED_HELP_BASE, measuredIsShopTab, measuredRootFontPx, applyMeasuredTextScale, MEASURED_TEXT_MAX_SCALE, measuredCardTabs,
    measuredSharesWithApp, measuredCleanMeasurements, measuredSharedRecord, measuredSharedPlan, measuredAskApp, measuredSyncWithApp, measuredSharedStamp, measuredTellApp,
    MEASURED_SHARED_STAMP_KEY, MEASURED_APP_ID, MEASURED_APP_WAIT_MS, measuredCaptureGoesToApp, measuredSendCaptureToApp, MEASURED_CAPTURE_PART };
}
