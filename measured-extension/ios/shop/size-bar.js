/**
 * Phase 412: the Shop tab's size bar, read from the card.
 *
 * The bar along the bottom of a listing in the Shop tab is the extension's own
 * card, summed up: the app runs popup.html for the page she is on (as tapping
 * the extension does in Safari), out of sight, and this reads what that card
 * shows. It reads the card only, never the store page, and nothing the card
 * does not show, so the bar's size, rating and stock line are the card's by
 * construction. ios/App/ShopCardView.swift (ShopCard.readBar()) runs it in the
 * card's page; audits/shop-size-bar-check.js runs it on the extension's real
 * card for every retailer benchmark listing and on live listings in WebKit as
 * an iPhone, and checks each field against the benchmark's own reader.
 *
 * measuredSizeBar() answers one of:
 *   { state: 'waiting' }        the card is still drawing or checking
 *   { state: 'measurements' }   the card asks for her measurements
 *   { state: 'note', note }     no product match: the card's note
 *   { state: 'ask', garment, missing }  a swim or underwear card asking for a measurement she hasn't saved
 *                               (the 1.1.0 audit, F6.1 / N11: the app's bar says Home's approved ask and opens the card)
 *   { state: 'answer', caption, size, fit, struck, yours, herNote, badge, tone, suggested, reason,
 *     stock, stockIcon, line }  a listing the card answered
 *
 * Phase 476: suggested, whether the size shown is the card's closest-size suggestion (data-suggestion,
 * never her size), read as before and now passed on, so Apple's rating prompt never follows it
 * (ios/App/RatingPrompt.swift). The bar shows nothing new; ios/ratingPrompt.test.js checks every other
 * field is unchanged on the bar's demo bodies.
 * Plain script, no module; one function, exported for node.
 */
function measuredSizeBar() {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const plain = (t) => clean(t).replace(/\s+/g, '').toUpperCase();
  // Shown: neither it nor any element around it is hidden (harness.js readCardInPage()'s rule).
  const shown = (el) => {
    if (!el) return false;
    for (let node = el; node && node !== document.body; node = node.parentElement) if (node.hidden) return false;
    return true;
  };
  const text = (id) => (shown(byId(id)) ? clean(byId(id).textContent) : '');

  if (shown(byId('formView'))) return { state: 'measurements' };
  if (!shown(byId('resultView')) || shown(byId('productLoading'))) return { state: 'waiting' };
  const match = byId('productMatch');
  if (!shown(match)) {
    const note = text('productNote');
    return note ? { state: 'note', note } : { state: 'waiting' };
  }

  // The 1.1.0 audit (F6.1 / F4.4 / F11.1, RULEBOOK words N11): a swim or underwear card asking in place for a
  // measurement she hasn't saved ("Add your hips to size this") shows no size, badge or Why, which read as a card still
  // drawing, so the bar waited forever. It is the ask: the piece and what it needs, for the app's bar to say and open.
  const askHolder = match.dataset && match.dataset.garment !== undefined && typeof match.querySelector === 'function'
    ? match.querySelector('.garmentAsk') : null;
  if (askHolder && shown(askHolder)) {
    return { state: 'ask', garment: match.dataset.garment || null, missing: clean(askHolder.dataset.missing).split(' ').filter(Boolean) };
  }

  const headline = byId('productSizeLabel');
  // The 1.1.0 audit (Phase 520, F6.4; RULEBOOK words N10, 513.5): a set's two sizes, drawn by popup.js in pieces of their
  // own under "Recommended sizes", are the bar's size as the scanner and Saved say a set: "Top [L] · Bottom [M]".
  const setPieces = typeof match.querySelectorAll === 'function'
    ? [...match.querySelectorAll('.garmentSetSizes .garmentSetPiece')].filter(shown).map((piece) => [...piece.children].map((p) => clean(p.textContent)))
      .filter((parts) => parts.length === 2 && parts[0] && parts[1])
    : [];
  const setSize = setPieces.length ? setPieces.map(([name, pieceSize]) => `${name} ${pieceSize}`).join(' · ') : '';
  const size = shown(headline) ? clean(headline.textContent) : setSize;
  const badge = shown(byId('styleFitSignalWrap')) ? text('styleFitBadgeText') : '';
  // harness.js cardSettled(): a product card has settled once it shows a size or its "Why".
  if (!size && !badge && !clean((byId('fitExplanation') || {}).textContent)) return { state: 'waiting' };

  // Her base size, beside the size shown where they differ: the store's label
  // for it (32F for her 32DDD), or another size the card recommends.
  // The 1.1.0 audit (F4.5): never her bra size beside a swim or underwear size (popup.js drawGarmentCard() marks the card
  // and hides her bra block without emptying it; RULEBOOK 512.23, 429.5).
  const garmentCard = !!(match && match.dataset && match.dataset.garment !== undefined);
  const base = garmentCard ? '' : clean((byId('sizeLabel') || {}).textContent);
  const shownAs = [size, headline && headline.dataset ? headline.dataset.size : ''].filter(Boolean).map(plain);
  // Phase 418: not beside the closest suggestion, which is never her size; the bar's line says whose it is.
  const suggested = !!(headline && headline.dataset && headline.dataset.suggestion);
  // Phase 429 (Dan's Montelle card): nor beside a size that isn't hers (data-substitute),
  // which read "38E (your 38DDD)" as if 38E were her size; where the store labels her size
  // differently, the card's note says what hers is called there instead (herNote).
  const substitute = !!(headline && headline.dataset && headline.dataset.substitute);
  const yours = size && base && base !== '--' && !suggested && !substitute && !shownAs.includes(plain(base)) ? base : '';
  const herNote = substitute && headline.dataset.herNote ? clean(headline.dataset.herNote) : '';
  // Phase 429 (Dan's Kindred Bravely card): the fit shown with her letter ("XL, Busty (E-H)"),
  // which the app shows on a line of its own under the letter so it never breaks; size keeps the whole.
  const fitOption = headline && headline.dataset && headline.dataset.fitOption ? clean(headline.dataset.fitOption) : '';
  const fit = fitOption && size.endsWith(`, ${fitOption}`) ? fitOption : '';

  const badgeClass = (byId('styleFitBadge') || {}).className || '';
  // Phase 418: and her sister size shown (green) and a real problem (the warning look).
  const tones = { confidenceGreat: 'great', confidenceGood: 'good', confidenceSister: 'sister', confidenceLikely: 'likely', confidenceUncertain: 'uncertain', confidenceNeutral: 'neutral', confidenceWarn: 'warn' };
  const tone = Object.keys(tones).filter((cls) => badgeClass.split(/\s+/).includes(cls)).map((cls) => tones[cls])[0] || 'uncertain';
  // Phase 433 (the final audit's N12): where the rating's reason already says the
  // size is in stock ("Your size, in stock here"), the bar doesn't say it twice.
  const reason = text('ratingReason');
  const stockText = text('availabilityBadgeText');
  const saidInReason = /\bin stock here\b/i.test(reason) && /\bin stock\b/i.test(stockText) && !/\bnot\b|\bno longer\b/i.test(stockText);
  const stockShown = shown(byId('availabilitySignalWrap')) && !saidInReason;

  return {
    state: 'answer',
    caption: size ? text('sizeSubLabel') : '',
    size,
    struck: !!(size && headline.classList.contains('sizeUnavailable')),
    yours,
    herNote,
    fit,
    badge,
    tone,
    suggested,
    reason: text('ratingReason'),
    stock: stockShown ? text('availabilityBadgeText') : '',
    stockIcon: stockShown ? clean((byId('availabilityIcon') || {}).textContent) : '',
    // The card's one short line (src/badgeCopy.js cardLine()), shown in the bar where
    // there is no rating to give a reason for ("Closest in stock: 34C, ...").
    line: text('stockStatusNote'),
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { measuredSizeBar };
