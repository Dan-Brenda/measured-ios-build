/**
 * Measured — what a retailer's own stock line actually says
 *
 * Phase 52. Availability detection until now read exactly one thing: the text
 * of an add-to-cart button (content.js's detectProductUnavailable). That was
 * scoped in Phase 31 to four retailers who mark sold-out SIZES on the size
 * selector, and it works for them.
 *
 * It does not work for a retailer that states stock in prose next to the buy
 * box, and Amazon is one. Two real listings, captured live 2026-09-10:
 *
 *   dp/B00VW2N64W  "Currently unavailable. We don't know when or if this
 *                   item will be back in stock."  and NO buy button at all
 *   dp/B00N4R7T6O  "Only 3 left in stock - order soon."
 *
 * The first is the serious one. detectProductUnavailable returns early with
 * `false` when it finds no add-to-cart button, so a page with no buy button
 * was read as AVAILABLE. A shopper saw an ordinary "Possible Match"
 * recommendation for something the retailer says cannot be bought. That is
 * the same class as the Blush "doesn't carry your size" bug: not a missing
 * answer but a false one.
 *
 * Two states, kept separate because they mean different things to a shopper:
 * 'unavailable' means there is nothing to buy, and 'low-stock' means there is
 * something to buy and it is nearly gone. Collapsing the second into the
 * first would be its own false statement.
 *
 * Pure and Node-testable: content.js harvests the text, this decides what it
 * means.
 */

/**
 * The whole product is not purchasable. Deliberately narrow: each of these is
 * a retailer stating unavailability outright, not a hedge or a shipping note.
 */
var _ssUnavailablePatterns = [
  /\bcurrently unavailable\b/i,
  /\btemporarily out of stock\b/i,
  /\bout of stock\b/i,
  /\bsold out\b/i,
  /\bno longer available\b/i,
  /\bdiscontinued\b/i,
  /\bunavailable\b/i,
];

/**
 * Phase 381 (K10): a clause, up to the end of its sentence, whose subject is
 * some of the listing's options: "some sizes unavailable", "selected colors
 * are sold out", "other sizes out of stock".
 */
// And one named size or colour ("Size 34DD is out of stock"), and a way of
// getting it that isn't the listing ("In-store pickup unavailable").
var _ssSomeOptionsClause = /\b(?:(?:some|certain|select(?:ed)?|other|several|a few|few|many|most)\s+(?:of\s+the\s+)?(?:sizes?|colou?rs?|options?|styles?|variants?|variations?|combinations?)\b|(?:size|colou?r)\s+[A-Za-z0-9/+-]+\s+(?:is|are)\b|(?:in[- ]store\s+)?pick-?\s?up\b|in[- ]store\b|gift\s+wrap)[^.;!]*/gi;

/** Purchasable, and the retailer is saying how little is left. */
var _ssLowStockPattern = /\bonly\s+(\d+)\s+left\b/i;

/**
 * Explicitly in stock. Matters as a distinct answer rather than a default:
 * "In Stock" is the retailer affirming availability, which is different from
 * a page that says nothing at all.
 */
var _ssInStockPattern = /\bin stock\b/i;

/**
 * @param {string|null} text - the retailer's own stock line, already scoped to
 *   the buy box by the caller. See readStockStatusText in content.js for why
 *   scoping is not optional.
 * @returns {{state:'unavailable'|'low-stock'|'in-stock'|'unknown', text:string|null, unitsLeft:number|null}}
 */
function classifyStockText(text) {
  const trimmed = (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return { state: 'unknown', text: null, unitsLeft: null };

  // Order matters. "Only 2 left in stock" contains "in stock", and a page
  // reading "Currently unavailable" must never be softened by anything else
  // in the same block.
  //
  // Phase 381 (K10): a clause about some of the listing's options is not the
  // listing. "In Stock. Some sizes unavailable" had read as the whole product
  // unavailable, hiding the answer. Only a clause whose subject is some or
  // other sizes, colours or options is set aside; "Currently unavailable" and
  // "This item is out of stock" are read exactly as before.
  const aboutTheListing = trimmed.replace(_ssSomeOptionsClause, ' ');
  if (_ssUnavailablePatterns.some((pattern) => pattern.test(aboutTheListing))) {
    return { state: 'unavailable', text: trimmed, unitsLeft: null };
  }

  const low = _ssLowStockPattern.exec(trimmed);
  if (low) {
    return { state: 'low-stock', text: trimmed, unitsLeft: parseInt(low[1], 10) };
  }

  if (_ssInStockPattern.test(trimmed)) {
    return { state: 'in-stock', text: trimmed, unitsLeft: null };
  }

  // Something was there and none of it was a stock statement. Honest unknown,
  // never assumed available: a page can say plenty near its buy box without
  // saying anything about stock.
  return { state: 'unknown', text: trimmed, unitsLeft: null };
}

/**
 * The one line to show a shopper, or nothing.
 *
 * Deliberately does NOT repeat the retailer's own sentence verbatim. That
 * sentence is written to sell ("order soon"), and this project's job is to
 * report what is true, not to relay urgency copy.
 *
 * No em dashes or en dashes: user-facing text composed at runtime, which
 * src/copyAudit.test.js's file scan cannot see, so this module's own test
 * checks the real output instead.
 *
 * @param {{state:string, unitsLeft:number|null}} status
 * @returns {string|null}
 */
function stockStatusNote(status, opts) {
  if (!status) return null;
  if (status.state === 'unavailable') {
    // Phase 382 (B12): "this is your size if it comes back" only under a size
    // that is hers on this listing. Under a card showing no size (not a bra
    // size, a chart with no size for her) or a size the listing refuses (not
    // made, no letter for her), it promised what the card doesn't show.
    if (opts && opts.sizeShownIsHers === false) return "This retailer says it can't be bought right now.";
    // Phase 379: under CARD_LINE_WORD_LIMIT (src/badgeCopy.js), one sentence.
    return "This retailer says it can't be bought right now; this is your size if it comes back.";
  }
  if (status.state === 'low-stock') {
    // Phase 380, Stage 4 (Dan's decision on scope section 6, item 9, B9): the
    // count a store prints ("only 1 left") is for the listing, or the variant
    // selected on the page, never known to be her size, and under "This size is
    // in stock" it read as hers. So the listing's low stock is said as that, in
    // Dan's words; "Only N left in your size" is for a count known to be hers,
    // which no reader has yet.
    return 'The store says stock is low on this listing.';
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { classifyStockText, stockStatusNote };
}
