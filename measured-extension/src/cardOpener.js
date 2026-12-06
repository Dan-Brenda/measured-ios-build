/**
 * Measured — the background script that opens the card for the size pill
 * (Phase 420, the size pill crashed Target's page in Safari on iPhone).
 *
 * Phase 416's pill opened the card in a sheet on the store's page: popup.html
 * in a frame. Safari on iPhone crashes the page's web content process when an
 * extension page in a frame on that page calls the tabs API, and the card's
 * first call is chrome.tabs.query: tap, the page reloads; tap again, "A problem
 * repeatedly occurred". Found in Safari itself, in the iOS simulator
 * (PHASE420_SAFARI_PILL_FIX_FINDINGS.md, section 1): every frame that called
 * tabs.query crashed the page, every frame that did not, did not.
 *
 * So in Safari the pill no longer puts the card on the page. It asks this
 * script, and this script asks Safari to open the extension's own card
 * (action.openPopup), the same card she gets from Safari's menu, which reads
 * the listing as it always has. Where the browser has no openPopup, or says
 * no, the pill says where to find Measured Size in the menu instead.
 *
 * It does nothing else: it listens for one message, from the extension's own
 * content script (runtime messages reach no web page), and keeps nothing. No
 * permission is needed for it (Chrome's install warning is unchanged). Firefox
 * gets no background (release/firefox.js leaves it out): its pill keeps
 * Phase 416's sheet, where Firefox for Android gives the card no tabs API.
 *
 * Plain script, the manifest's background service worker; exports for node.
 */

const OPEN_CARD_MESSAGE = 'MEASURED_OPEN_CARD';

/**
 * Answers the pill's message: { opened: true } once the browser opened the
 * card, otherwise { opened: false, why }. Returns true while the answer is
 * still to come (runtime.onMessage's rule for an answer sent later).
 *
 * @param {object} message
 * @param {object} sender - runtime.MessageSender: only a tab's content script is answered
 * @param {(answer:object) => void} reply
 * @param {object} action - chrome.action (injectable for tests)
 */
function openCardForPill(message, sender, reply, action) {
  if (!message || message.type !== OPEN_CARD_MESSAGE) return false;
  if (!sender || !sender.tab) {
    reply({ opened: false, why: 'not-from-a-tab' });
    return false;
  }
  if (!action || typeof action.openPopup !== 'function') {
    reply({ opened: false, why: 'no-open-popup' });
    return false;
  }
  const windowId = typeof sender.tab.windowId === 'number' ? sender.tab.windowId : undefined;
  let answered = false;
  const answer = (value) => { if (!answered) { answered = true; reply(value); } };
  try {
    Promise.resolve(action.openPopup(windowId !== undefined ? { windowId } : undefined))
      .then(() => answer({ opened: true }), (err) => answer({ opened: false, why: String((err && err.message) || err || 'refused') }));
  } catch (err) {
    answer({ opened: false, why: String((err && err.message) || err || 'threw') });
  }
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { OPEN_CARD_MESSAGE, openCardForPill };
} else if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, reply) => openCardForPill(message, sender, reply, chrome.action));
}
