/**
 * Measured — what the popup panel should be showing right now
 *
 * Phase 22 Fix 2. The popup used to render whatever came back from the
 * content script and nothing otherwise, which meant that whenever the
 * answer wasn't ready yet the panel was simply blank — indistinguishable
 * from "this extension is broken". Since Phase 21 made chart reading
 * genuinely slower (real waits, retries, backoff), that blank state
 * became the common first impression.
 *
 * The decision of WHICH state to show is small, has real edge cases,
 * and is exactly the sort of thing that should not be buried inside
 * DOM-manipulating popup code that can't be tested in Node. It lives
 * here as a pure function instead.
 *
 * The three honest states, and nothing else:
 *   'ready'   - a real result exists, render it
 *   'loading' - work is genuinely still in flight, say so
 *   'failed'  - it has taken too long, or genuinely failed; say that
 *               plainly and fall back to the base size
 */

const DEFAULT_TIMEOUT_MS = 20000;

const PANEL_MESSAGES = {
  // Phase 433 (the final audit's S7): every message here in the shopper's voice, no
  // note on how sizing works, and no "base size", a term nothing has explained yet.
  loading: 'Finding your size on this listing…',
  // Phase 330: "base size", as in every other message here. It is the same
  // size, the base result under the form, and it used to be "calculated size"
  // in this one message alone.
  // Still three different openings, so a report of what she saw says which stage broke.
  timedOut: "Couldn't read this listing in time. Here is your Measured Size.",
  notAProduct: "Couldn't find a bra here. Here is your Measured Size.",
  noContentScript: "Couldn't read this page. Here is your Measured Size.",
  // Phase 384: a browser page (chrome://, a new tab, a file) no extension can
  // read. Said rather than left blank under her base size.
  notAWebPage: 'Open a bra listing and click Measured Size there to see your size in its labels.',
  // Phase 416 (Dan, 2026-10-10): a search, results, category or home page,
  // known from its address alone (src/listingAddress.js). Never a size there.
  openABra: 'Open a bra to see your size.',
  // Phase 416: the card in the size pill's sheet where the browser gives it no
  // tabs API (Firefox for Android), so it cannot read the listing: the way to
  // the card that can, in the words of each browser's own guide (Phase 406).
  openFromFirefoxMenu: "To see your size here, tap Firefox's menu (the three dots), then Extensions, then Measured Size.",
  openFromIPhoneMenu: 'To see your size here, tap the Page Menu button in the address bar, then Measured Size.',
  openFromIPadMenu: 'To see your size here, tap the puzzle piece in the address bar, then Measured Size.',
  couldNotReadProduct: "Couldn't read this listing's sizes. Here is your Measured Size.",
  extractionError: "Something went wrong reading this listing. Here is your Measured Size.",
  // Owner's decision, applied to Phase 315 at merge: a bra sold out in every
  // size. The first sentence is availabilityInfo()'s existing "Product
  // unavailable" wording (src/badgeCopy.js), word for word, pinned by a test.
  listingUnavailable: 'This listing appears to be out of stock or no longer available, independent of size. Your size is shown above.',
};

/**
 * Every `ok:false` reason used to collapse into one message: "Couldn't
 * identify this as a bra product." That was actively misleading, and it
 * cost real debugging time. A crash inside extraction (content.js's
 * startExtraction catch, reason 'extraction-error') told people their
 * unmistakable bra product could not be identified as a bra product, on
 * a page where identification had in fact succeeded perfectly and
 * something entirely different had thrown. The three reasons mean
 * genuinely different things and now read as different things:
 *
 *   not-a-recognized-product-page - the cheap gate said this is not a
 *     bra product page. The only one of the three that is really about
 *     identification.
 *   no-product-signal - it IS a bra product page, but no product could
 *     be read from it, twice.
 *   extraction-error - it is a bra product, it was read fine, and then
 *     something threw.
 *
 * An unrecognized reason keeps the original message, so this can never
 * fail closed into a blank panel.
 */
const FAILURE_MESSAGE_BY_REASON = {
  'not-a-recognized-product-page': PANEL_MESSAGES.notAProduct,
  'no-product-signal': PANEL_MESSAGES.couldNotReadProduct,
  'extraction-error': PANEL_MESSAGES.extractionError,
  'listing-unavailable': PANEL_MESSAGES.listingUnavailable,
  // Phase 416: not one product's page (content.js, from listingAddress.js).
  'not-a-single-product': PANEL_MESSAGES.openABra,
};

/**
 * Phase 312: a set sold as separate pieces (content.js readProductSetPieces()).
 * Still a refusal, and still the base size underneath, but it says what the
 * page is and which piece to open, with a link to that piece's own page.
 * Navigation only: nothing here says the piece fits.
 *
 * Only an https link survives, so nothing else the message carries can become
 * a link in the popup.
 *
 * @param {{setBraPieces?:Array<{name:string, url:string}>}} response
 * @returns {{state:'failed', message:string, links:Array<{text:string, url:string}>}}
 */
function productSetPanel(response) {
  const links = (Array.isArray(response.setBraPieces) ? response.setBraPieces : [])
    .filter((piece) => piece && typeof piece.name === 'string' && piece.name
      && typeof piece.url === 'string' && /^https:\/\//.test(piece.url))
    .map((piece) => ({ text: piece.name, url: piece.url }));
  // Phase 379: at most one short sentence without a click (src/badgeCopy.js
  // CARD_LINE_WORD_LIMIT). That the base size below is shown instead goes
  // without saying: it is the size on screen, under "Your base size".
  if (!links.length) {
    return { state: 'failed', message: 'This is a set of separate pieces. None of its pieces is a bra.', links };
  }
  return {
    state: 'failed',
    message: `This is a set of separate pieces, sized one by one. To check your size, open ${links.length === 1 ? 'this piece' : 'one of these pieces'}:`,
    links,
  };
}

/**
 * @param {{
 *   response?: {ok?:boolean, status?:string, reason?:string}|null,
 *   elapsedMs?: number,
 *   timeoutMs?: number,
 *   lastError?: boolean
 * }} input
 * @returns {{state:'ready'|'loading'|'failed', message:string|null}}
 */
function resolvePanelState(input) {
  const { response, elapsedMs = 0, timeoutMs = DEFAULT_TIMEOUT_MS, lastError = false } = input || {};

  // No content script attached to this tab at all (it loaded before the
  // extension did, or it's a page we can't touch). Not a loading state —
  // nothing is coming.
  if (lastError) return { state: 'failed', message: PANEL_MESSAGES.noContentScript };

  if (!response) {
    // No reply yet. This is only "still loading" while we're inside the
    // time budget; past it, say so rather than spin forever.
    return elapsedMs >= timeoutMs
      ? { state: 'failed', message: PANEL_MESSAGES.timedOut }
      : { state: 'loading', message: PANEL_MESSAGES.loading };
  }

  // A definitive failure is final, not something to keep waiting on.
  // Which failure it was decides what to say (see
  // FAILURE_MESSAGE_BY_REASON above for why that distinction matters).
  if (response.ok === false) {
    if (response.reason === 'product-set') return productSetPanel(response);
    return {
      state: 'failed',
      message: FAILURE_MESSAGE_BY_REASON[response.reason] || PANEL_MESSAGES.notAProduct,
    };
  }

  if (response.status === 'pending') {
    return elapsedMs >= timeoutMs
      ? { state: 'failed', message: PANEL_MESSAGES.timedOut }
      : { state: 'loading', message: PANEL_MESSAGES.loading };
  }

  if (response.status === 'failed') {
    return { state: 'failed', message: PANEL_MESSAGES.timedOut };
  }

  return { state: 'ready', message: null };
}

// ===========================================================================
// Phase 259: no reply from the tab is not final while the tab is loading.
//
// Reproduced live in Chrome 153 with the extension installed, on Amazon:
// after a click from one product page to another, the tab has NO content
// script for 0.6 to 3.1 seconds. The old page's script is gone once the new
// page commits (about 0.15 to 0.45 s after the click), and Chrome injects the
// new one only at document_idle. A popup opened in that gap got
// "Could not establish connection. Receiving end does not exist.", showed
// "Couldn't read this page", and kept showing it after the script arrived.
// Opened 0.35 s after the click, the OLD page answered "pending" and then
// unloaded, which left the popup spinning to its 20 s timeout instead.
//
// So an unanswered read is asked again while Chrome still reports the tab as
// loading, then once more when it has finished loading (document_idle
// injection can land just after the load event), and then it is final. A tab
// already finished loading gets that one extra try and no more: a tab left
// without a script by an extension reload fails the same way it always did,
// TAB_READ_FINAL_RETRY_MS later.
//
// Phase 402: and while the page is claimed by another injection
// (src/pageScripts.js, ensurePageScripts()'s 'injecting'), it is asked again
// at the loading pace too: either that injection lands, or its claim grows
// old enough to be taken again (PAGE_SCRIPTS_CLAIM_STALE_MS, well inside the
// window) and this popup puts the scripts on the page itself.
// ===========================================================================
const TAB_READ_RETRY_WINDOW_MS = 10000;
const TAB_READ_RETRY_WHILE_LOADING_MS = 250;
const TAB_READ_FINAL_RETRY_MS = 400;

/**
 * @param {{
 *   elapsedMs?: number,       // since the popup first asked
 *   tabStatus?: string|null,  // chrome.tabs.Tab.status now; null if unknown
 *   retriedAfterLoad?: boolean, // the one post-load retry has been spent
 *   pageClaimed?: boolean     // Phase 402: another injection's claim holds the page
 * }} input
 * @returns {number|null} ms to wait before asking again, or null: give up
 */
function nextTabReadRetryMs(input) {
  const { elapsedMs = 0, tabStatus = null, retriedAfterLoad = false, pageClaimed = false } = input || {};
  if (elapsedMs >= TAB_READ_RETRY_WINDOW_MS) return null;
  if (tabStatus === 'loading' || pageClaimed) return TAB_READ_RETRY_WHILE_LOADING_MS;
  return retriedAfterLoad ? null : TAB_READ_FINAL_RETRY_MS;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    resolvePanelState, productSetPanel, PANEL_MESSAGES, FAILURE_MESSAGE_BY_REASON, DEFAULT_TIMEOUT_MS,
    nextTabReadRetryMs, TAB_READ_RETRY_WINDOW_MS, TAB_READ_RETRY_WHILE_LOADING_MS, TAB_READ_FINAL_RETRY_MS,
  };
}
