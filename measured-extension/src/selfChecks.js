/**
 * Phase 452, item 7c (Dan, 2026-10-20): the card checks itself, in developer
 * mode only, for states that mean it read the page wrong, so a capture of the
 * failing page saves itself while he browses normally.
 *
 * Pure: popup.js gathers what the card showed (its decision and the words on
 * it), the page's size buttons as src/pageCapture.js scanSizeButtons() reads
 * them on its own (never the reader's reading), and what this card showed the
 * last time on the same listing and colour; this file says which checks fire.
 * Nothing here changes what the card shows, and popup.js runs it only in
 * developer mode (measuredDevMode stored as true).
 *
 * The checks (SELF_CHECKS below, Dan's five):
 *   own-size-with-size-buttons      the page shows band, cup or letter size
 *                                    buttons, but the reader read none of them and
 *                                    the card fell back to "Your size, from your
 *                                    measurements" (Nordstrom's Norah Front Closure
 *                                    on build 95);
 *   headline-changed-on-size-tap    the headline changed when another band or cup
 *                                    was picked on the same colour;
 *   check-stock-on-marked-size      the page marks the card's size sold out
 *                                    (crossed, disabled, "Out of Stock"), but the
 *                                    card says "Check stock";
 *   still-waiting-after-sizes-shown the card still says "Waiting for this
 *                                    listing's sizes to load." well after the
 *                                    page's size buttons appeared;
 *   reader-refused-or-threw         the reader threw, or refused a page showing
 *                                    size buttons.
 */
// eslint-disable-next-line no-var
var SELF_CHECKS = [
  { id: 'own-size-with-size-buttons', label: 'Fell back to "Your size, from your measurements" on a page showing size buttons' },
  { id: 'headline-changed-on-size-tap', label: 'The headline changed when another size was picked on the same color' },
  { id: 'check-stock-on-marked-size', label: 'Said "Check stock" for a size the page marks sold out' },
  { id: 'still-waiting-after-sizes-shown', label: 'Still "Waiting for this listing\'s sizes" after the page showed them' },
  { id: 'reader-refused-or-threw', label: 'The reader threw, or refused a page showing size buttons' },
];

// How long after the page's size buttons appear the card may still be waiting.
// eslint-disable-next-line no-var
var SELF_CHECK_WAIT_MS = 8000;
// At most this many automatic captures per store (host), kept on the device.
// eslint-disable-next-line no-var
var SELF_CHECK_PER_STORE = 3;

// The reader's refusals that mean it didn't read a page it should have, where the page shows size buttons.
// eslint-disable-next-line no-var
var SELF_CHECK_REFUSALS = ['no-product-signal', 'not-a-recognized-product-page', 'extraction-error'];

/** A size as one string to compare ("34 DD" and "34dd" alike). */
function selfCheckSizeKey(label) {
  return String(label == null ? '' : label).replace(/\s+/g, '').toUpperCase();
}

/** The size buttons the page marks sold out, matching the card's size: one band-cup or letter button, her whole band, or her band selected and its cup. */
function selfCheckMarkedSoldOut(scan, size) {
  if (!scan || !Array.isArray(scan.controls) || !size) return false;
  const key = selfCheckSizeKey(size);
  if (scan.controls.some((c) => (c.kind === 'band-cup' || c.kind === 'letter') && c.soldOut && selfCheckSizeKey(c.label) === key)) return true;
  const m = key.match(/^(\d{2})([A-K]{1,4})$/);
  if (!m) return false;
  // Her whole band marked out (Lane Bryant's "unselectable disabled" band, Macy's crossed band), where no cup is
  // selected: with one selected, a band's mark is for that cup (Target's "34 - Out of Stock" at cup B).
  const cupSelected = scan.controls.some((c) => c.kind === 'cup' && c.selected);
  if (!cupSelected && scan.controls.some((c) => c.kind === 'band' && c.soldOut && selfCheckSizeKey(c.label) === m[1])) return true;
  const bandSelected = scan.controls.some((c) => c.kind === 'band' && c.selected && selfCheckSizeKey(c.label) === m[1]);
  return bandSelected && scan.controls.some((c) => c.kind === 'cup' && c.soldOut && selfCheckSizeKey(c.label) === m[2]);
}

/** The labels selected on the page, in a stable order. */
function selfCheckSelected(scan) {
  if (!scan || !Array.isArray(scan.controls)) return [];
  return scan.controls.filter((c) => c.selected && c.kind !== 'letter-colour').map((c) => `${c.kind}:${selfCheckSizeKey(c.label)}`).sort();
}

/**
 * Which checks fire.
 *
 * @param {object} input
 * @param {object} input.card - { reasonCode, headline, stockLine, waiting, refusedReason, threw, timedOut, sizesRead }
 * @param {object} input.scan - src/pageCapture.js scanSizeButtons(), or null when it couldn't run
 * @param {object} [input.previous] - this card the last time on the same listing, colour and body: { headline, selected }
 * @param {number} [input.waitedMs] - how long the page has shown size buttons while the card still waits
 * @returns {Array<{check: string, detail: string}>}
 */
function evaluateSelfChecks(input) {
  const { card, scan, previous, waitedMs } = input || {};
  const fired = [];
  if (!card) return fired;
  const shows = !!(scan && scan.showsSizes);
  const counts = scan ? `${scan.bandCup || 0} band-and-cup, ${scan.bands || 0} band, ${scan.cups || 0} cup, ${scan.letters || 0} letter buttons` : '';
  // Fell back: the reader read none of the listing's sizes (the Norah on build 95). A card on two rows read without
  // their combinations (Phase 436: no stock claimed from two rows) gives the same reason by design, and is left alone.
  if (shows && card.reasonCode === 'own-size' && !card.waiting && card.sizesRead === false) {
    fired.push({ check: 'own-size-with-size-buttons', detail: `"Your size, from your measurements" (${card.headline || 'no size'}) with ${counts} on the page` });
  }
  if (previous && previous.headline && card.headline && previous.headline !== card.headline) {
    const before = (previous.selected || []).join(',');
    const now = selfCheckSelected(scan).join(',');
    if (before !== now && now) {
      fired.push({ check: 'headline-changed-on-size-tap', detail: `${previous.headline} with ${before || 'nothing'} selected, then ${card.headline} with ${now} selected` });
    }
  }
  // Phase 512: "Check stock when you pick your size" retired (Dan, 2026-11-20): where stock is unknown the card says nothing about stock
  // (devReadCard() reads '' for the hidden line), so no stock line is the retired line's case.
  if (card.headline && (!card.stockLine || /check stock/i.test(card.stockLine)) && selfCheckMarkedSoldOut(scan, card.headline)) {
    fired.push({ check: 'check-stock-on-marked-size', detail: `${card.stockLine ? `"${card.stockLine}"` : 'No stock line'} for ${card.headline}, which the page marks sold out` });
  }
  if (card.waiting && shows && (waitedMs || 0) >= SELF_CHECK_WAIT_MS) {
    fired.push({ check: 'still-waiting-after-sizes-shown', detail: `still waiting ${Math.round((waitedMs || 0) / 1000)} s after the page showed ${counts}` });
  }
  if (card.threw || card.refusedReason === 'extraction-error') {
    fired.push({ check: 'reader-refused-or-threw', detail: `the reader threw${card.refusedReason ? ` (${card.refusedReason})` : ''}` });
  } else if (shows && (SELF_CHECK_REFUSALS.indexOf(card.refusedReason) !== -1 || card.timedOut)) {
    fired.push({ check: 'reader-refused-or-threw', detail: `${card.timedOut ? 'the card timed out' : `the reader refused (${card.refusedReason})`} on a page showing ${counts}` });
  }
  return fired;
}

/**
 * Whether a check's capture is kept: at most SELF_CHECK_PER_STORE automatic
 * captures per store, and one per check per listing.
 *
 * @param {Array<{host, check, address}>} kept - the automatic captures already kept
 */
function selfCheckMayKeep(kept, host, check, address) {
  const mine = (kept || []).filter((k) => k && k.host === host);
  if (mine.length >= SELF_CHECK_PER_STORE) return false;
  return !mine.some((k) => k.check === check && k.address === address);
}

/** A short, one-way key for one body, so a card's memory never holds her measurements. */
function selfCheckBodyKey(measurements) {
  const text = measurements ? `${measurements.underbust}|${measurements.bust}|${measurements.unit}` : '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SELF_CHECKS, SELF_CHECK_WAIT_MS, SELF_CHECK_PER_STORE, SELF_CHECK_REFUSALS,
    evaluateSelfChecks, selfCheckMayKeep, selfCheckBodyKey, selfCheckMarkedSoldOut, selfCheckSelected, selfCheckSizeKey,
  };
}
