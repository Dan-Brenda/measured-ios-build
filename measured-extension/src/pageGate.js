/**
 * Measured — cheap page-scan gate
 *
 * Fix 5: as more retailer adapters get added, this extension's content
 * script will eventually run on broader host permissions (whole
 * domains, not just known product-page URL patterns) — at that point,
 * running the full DOM-scanning/chart-matching pipeline on every page
 * load (cart pages, homepages, unrelated category pages) would be real
 * wasted work. This is a cheap, deliberately dumb pre-check that runs
 * BEFORE any of that: a real bra product page should mention bras
 * somewhere in its own category/breadcrumb/title/URL text AND have a
 * real add-to-cart/add-to-bag control. Only when both hold does the
 * heavier pipeline (readPage(), accordion scraping, chart matching)
 * run at all.
 *
 * Deliberately NOT a classifier: no scoring, no confidence, no style
 * detection here — that's the rest of the pipeline's job, once this
 * gate has already decided it's worth running at all. A false negative
 * here (skipping a real product page) is worse than a false positive
 * (running the full pipeline on a page that turns out not to be one),
 * so this stays lenient by design — see looksLikeBraProductPage's own
 * doc comment for exactly how.
 *
 * Pure and Node-testable — no DOM access happens in this file.
 * content.js reads the DOM and hands this file plain values. Phase 510:
 * readGarmentPageInputs() reads only the document it is handed, never the
 * global one.
 */

// Phase 414 (Phase 407's question 1, Dan's answer at its merge): and the
// French word, "soutien-gorge". Aubade's store titles and paths its bras that
// way ("Love Vertigo Black Soutien-gorge Plunge foulard"), and two of them were
// refused as not a bra. Its knickers and briefs say "culotte", "string" or
// "slip", none of which this reads.
var BRA_TEXT_PATTERN = /\b(bras?|bralettes?|brassiere)\b|\bsoutiens?[- ]gorge\b/i;

// Phase 307: one band/cup size, the whole label, the way a variant option
// prints it ("30E", "34DD", "32 FF"). The same shape as
// src/styleClassifier.js's _scIsWholeBandCup(), plus the doubled UK cups and
// an optional space, because this reads raw option text.
//
// Phase 362: the label is read by src/sizeLabelReader.js; these are the cups
// this test accepts, as before.
var WHOLE_BAND_CUP_CUPS = /^(A{1,3}|D{1,3}|[B-CE-O]|FF|GG|HH|JJ|KK|LL)$/;
var _pgLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _pgReadSizeLabel = _pgLabelReader ? _pgLabelReader.readSizeLabel : readSizeLabel;
// Typography around a size that says nothing about it: Amazon's "(32) 32B".
var _pgOnlySpelling = _pgLabelReader ? _pgLabelReader.sizeLabelOnlySpelling : sizeLabelOnlySpelling;

// Phase 362: one whole band/cup label, 26 to 59, as "34DD", or null. Phase 478: or a
// European one ("75A").
function _pgWholeBandCup(label) {
  const read = _pgReadSizeLabel(label);
  if (read.system !== 'band_cup' || !_pgOnlySpelling(read)) return null;
  if (read.cupFirst || read.cupJoin || read.cupHalf || read.cupRange || read.labelSystem || read.alsoSize) return null;
  // Phase 478 (Dan's brief, item 1): or a European band, a centimetre number the label
  // reader gives an EU or FR band (60 to 125, in fives: "75A"). Naturana's German pages
  // say "BH", not "bra", and sell only these, so every one was refused as no bra.
  const european = read.band >= 60 && read.band <= 125 && read.band % 5 === 0
    && Array.isArray(read.bandSystems) && read.bandSystems.some((s) => s === 'eu' || s === 'fr');
  return ((read.band >= 26 && read.band <= 59) || european) && WHOLE_BAND_CUP_CUPS.test(read.cup) ? `${read.band}${read.cup}` : null;
}

/**
 * Phase 307: does the listing itself sell band/cup sizes?
 *
 * Two distinct whole band/cup labels, so one stray "34B" does not count.
 * content.js harvests these from the product's own variant titles and its
 * own add-to-cart form only, never the whole page: Fleur du Mal's Juliet
 * Lace Thong carries a bra's quick-add list, 32A to 38D, outside any form,
 * read live 2026-09-21.
 *
 * A US size printed beside the brand's own is read as the brand's own:
 * Curvy Kate's US store prints "30E (USA 30DDD/F)", the shape Phase 199's
 * parseDualSizeLabel() reads for the size selector.
 *
 * @param {string[]} labels
 * @returns {boolean}
 */
function sellsBandCupSizes(labels) {
  const found = new Set((labels || [])
    .map((label) => String(label || '').replace(/\s+/g, ' ').replace(/\s*\([^)]*\)$/, '').trim())
    .map(_pgWholeBandCup)
    .filter(Boolean));
  // And two distinct cups. Alo sells men's pants in waist and length,
  // "31L", "32L", "34L" beside "32R" (read 2026-09-21), which are band/cup
  // shaped but only ever one cup letter. Natori's single-band bustier, 34B
  // to 34D, still has three.
  const cups = new Set([...found].map((label) => label.replace(/^[0-9]+/, '')));
  return found.size >= 2 && cups.size >= 2;
}

/**
 * @param {{text:string, hasAddToCartControl:boolean, hasProductFormSubmit?:boolean,
 *   hasProductVariantForm?:boolean, ownSizeLabels?:string[], hasSizeSelectorSignal?:boolean}} signals
 *   `text` - combined title/URL/breadcrumb/category text, cheaply
 *   gathered (content.js's job, not this function's).
 *   `hasAddToCartControl` - a real, live-purchasable add-to-cart/bag
 *   control was found on the page.
 *   `hasProductFormSubmit` - Phase 307: on a product page's own path, a
 *   submit control inside a form that posts to the cart. Counts the same
 *   as `hasAddToCartControl`: Fleur du Mal's button reads "Select" until a
 *   size is chosen, so no add-to-cart wording is on the page at load.
 *   `hasProductVariantForm` - Phase 309: on a product page's own path, a
 *   form that posts to the cart and carries the variant it would add
 *   (`name="id"`), whatever its controls are. Counts the same as
 *   `hasAddToCartControl`: Bluebella's form has no submit control at all
 *   until a band and a cup are both picked. Its purchase control is a
 *   <div id="AddToCart"> reading "Select Your Size", replaced by a real
 *   "Add to Bag" button only then, read live 2026-09-21.
 *   `hasHydrogenCartForm` - Phase 315: on a product page's own path, a
 *   Shopify Hydrogen cart form adding this product. See hasBuySignal().
 *   `hasSizeSelectionControl` - Phase 342: a purchase control that says to
 *   pick a size, beside the product's own size selector. See
 *   hasSizeSelectionControl().
 *   `ownSizeLabels` - Phase 307: the size labels of this product alone,
 *   from its own variant titles and its product form's options. When they
 *   sell band/cup sizes they count the same as a bra word in `text`: Curvy
 *   Kate's Scantilly Mirage Wired Plunge Slip Dress is sold 30E to 40J and
 *   says "bra" nowhere the gate reads, nor do Natori's bustiers.
 *   `hasSizeSelectorSignal` - optional bonus signal (something
 *   resembling a size selector was also found) — informational only;
 *   its absence never fails the gate on its own, since not every real
 *   product page's size selector is cheaply detectable up front, and a
 *   missed real page is worse than a wasted pipeline run on a
 *   borderline one.
 * @returns {boolean}
 */
function looksLikeBraProductPage(signals) {
  return hasBraSignal(signals) && hasBuySignal(signals);
}

/**
 * The gate's first half: the page says "bra", or the product's own sizes
 * are band/cup sizes.
 * @returns {boolean}
 */
function hasBraSignal(signals) {
  const { text, ownSizeLabels, ownCategoryNames } = signals || {};
  return BRA_TEXT_PATTERN.test(text || '') || sellsBandCupSizes(ownSizeLabels) || categoryNamesABra(ownCategoryNames);
}

// Phase 426: a category name that is the word for a bra and nothing else.
var WHOLE_BRA_CATEGORY_PATTERN = /^(bras?|bralettes?|brassieres?|soutiens?[- ]gorges?)$/i;

/**
 * Phase 426: does the product's own category data name it a bra? content.js
 * hands in the tags and product type of this product's own record (a Shopify
 * product object for this page's handle, never another product's), and one of
 * them must be the word for a bra, whole: "soutien-gorge", "bra", "bralettes".
 *
 * Read live 2026-10-12 on Livy's store (www.li-vy.com): its lingerie triangles
 * are titled "TRIANGLE PALM FICTION", typed "TRIANGLE" and tagged "lingerie",
 * "soutien-gorge", "triangle"; its swim triangles ("TRIANGLE MALIBU COAST SAND")
 * are typed "TRIANGLE" too and tagged "swimwear", "haut", "deux pièces". The
 * title and path say "bra" on neither, so both were refused as not a bra. The
 * word "triangle" alone is not read: a triangle bikini top, scarf or earring is
 * not a bra. A tag merely containing the word ("bra-friendly") is not either.
 *
 * @param {string[]|undefined} names - the product's own tags and type
 * @returns {boolean}
 */
function categoryNamesABra(names) {
  return Array.isArray(names) && names.some((name) => WHOLE_BRA_CATEGORY_PATTERN.test(String(name == null ? '' : name).trim()));
}

/**
 * The gate's second half: something on the page would put this product in
 * the cart.
 *
 * Phase 315: `hasHydrogenCartForm` counts the same as the other three. A
 * Shopify Hydrogen (headless) storefront's product form posts to /cart, not
 * /cart/add, and carries a hidden `cartFormInput` naming a LinesAdd action.
 * Varley's button says "Out of stock" whenever the size the page opens on is
 * sold out, though another size is buyable, so no add-to-cart wording is on
 * the page. Read live 2026-09-21 on every Varley bra: 4 of 13 opened on a
 * sold-out XS, and each sold another size.
 * @returns {boolean}
 */
function hasBuySignal(signals) {
  const {
    hasAddToCartControl, hasProductFormSubmit, hasProductVariantForm, hasHydrogenCartForm,
    hasSizeSelectionControl: sizeSelection,
  } = signals || {};
  return !!(hasAddToCartControl || hasProductFormSubmit || hasProductVariantForm || hasHydrogenCartForm || sizeSelection);
}

/**
 * Phase 531 (the store sweep's Stage 2a, its cause 4; the coordinator's answers at ANSWERS_526_STAGE1.md): the swim and
 * underwear gate's buy half. The bra gate's (hasBuySignal()), or a store's own add-to-cart element
 * (`hasStoreBuyElement`, content.js quickPageScanSignals()): Adore Me's swim and underwear listings carry no add-to-cart
 * wording and no cart form, their buy control the store's <am-a2c> element, whose one button reads "Sold out" on a
 * listing sold out in every size (all four of Phase 526's, frozen as su526-adoreme-*). The bra gate never reads it, so
 * no bra answer moves.
 * Phase 538 (the store sweep's Stage 2b, fix 3): and Kohl's listing's buy section, <div data-add-to-cart-section="true">,
 * on a page whose every "Add to Cart" is a recommended product's.
 *
 * @param {object} signals - quickPageScanSignals()'s answer
 * @returns {boolean}
 */
function hasGarmentBuySignal(signals) {
  return hasBuySignal(signals) || !!(signals && signals.hasStoreBuyElement);
}

/**
 * Phase 490 (Dan's batch 9): does a submit or button <input>'s value read as an
 * add-to-cart control? content.js quickPageScanSignals() reads <button> text and
 * hyphenated class names; Sierra's buy control is neither, an
 * `<input type="submit" id="addToCartButton" value="Add to Cart: $19.99">`
 * (every one of Dan's 15 Sierra saves, computer and iPhone, 2026-11-12), so the
 * gate waited 5 seconds and called every Sierra page "not a bra product page at
 * all". The value must be the instruction, with at most a price after a colon
 * or a dash: "Add to Wish List", "Added to Bag" and "View Cart" never read.
 *
 * @param {string} value
 * @returns {boolean}
 */
var ADD_TO_CART_VALUE = /^\s*add to (bag|cart|basket)\s*(?:[:\-\u2013\u2014]\s*[$£€]?\s*\d[\d.,]*\s*)?$/i;
function readsAsAddToCartValue(value) {
  return typeof value === 'string' && ADD_TO_CART_VALUE.test(value);
}

/**
 * Phase 342: the whole visible text of a purchase control that has not been
 * armed yet, because no size is picked. "Add to bag" is what the same control
 * reads once one is; this is the same control, one step earlier.
 *
 * Anchored at both ends, like Phase 325's "Add to bag" read and the Phase 315
 * unavailable statement: the control's text must be the instruction and
 * nothing else. A size guide link reading "Select your size from the chart"
 * never matches, nor does a size button reading "32D".
 */
var WHOLE_SIZE_SELECTION_TEXT = /^(select|choose|pick)\s+(a\s+|the\s+|your\s+)?size$/i;

/**
 * Phase 342: the cheap half of the read, so content.js walks the DOM above a
 * control only for the one or two that could matter. The gate re-reads its
 * signals every 250 ms while it waits (Phase 315), and a page can carry a
 * hundred elements with "button" in a class.
 * @param {string} text - a control's whole visible text
 * @returns {boolean}
 */
function isSizeSelectionText(text) {
  return WHOLE_SIZE_SELECTION_TEXT.test(String(text || '').replace(/\s+/g, ' ').trim());
}

/**
 * Phase 342: the standard S/M/L family, the same set as
 * src/alphaSizeAvailability.js's ALPHA_SIZE_ORDER, plus the numeric-X sizes
 * ("1X", "2X") that brand's own module already reads beside it.
 *
 * Deliberately not a store's own numeric sizes. Agent Provocateur sells its
 * Nicolina Plunge Bra and its Kiley Bralette in its own "2" to "5", which is
 * the same shape as the "complete the look" knickers carousel's "1" to "6"
 * beside them, and nothing in the markup tells the two apart. Those two keep
 * Phase 315's wait, which answered them at 1.6 and 1.8 s, read live
 * 2026-09-22. Paired letters (S/M, L/XL) are not here either: no listing read
 * live for this phase puts one beside a control of this wording, and the
 * pattern is not widened on a guess.
 */
//
// Phase 362: read by src/sizeLabelReader.js: an abbreviated letter from this
// family, with no modifier and nothing around it.
var WHOLE_ALPHA_SIZE_PATTERN = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[0-9]X)$/;
function _pgWholeAlphaSize(label) {
  const read = _pgReadSizeLabel(label);
  return read.system === 'letter' && read.letterSpelling === 'abbreviation' && !read.letterModifier
    && !read.noise.length && !read.also && WHOLE_ALPHA_SIZE_PATTERN.test(read.letter) ? read.letter : null;
}

/**
 * Phase 342: a stock note a store prints after an option's size, so the size
 * itself can still be read. Agent Provocateur's own band/cup <select> prints
 * "32DD - Only one left" and "34E - Sold Out" beside its plain "32A", read
 * live 2026-09-22 on its Lorna and Molly bras. Only a suffix after a spaced
 * hyphen is dropped, and only from this phase's own read — the gate's bra
 * half (sellsBandCupSizes) is untouched.
 */
var OPTION_STOCK_NOTE = /\s+[-\u2013\u2014]\s+.*$/;

/**
 * Phase 342: how far above a purchase control content.js looks for a size
 * selector, and it stops at the first ancestor that holds one at all — the
 * nearest selector, not the page's. Read live 2026-09-22 on Agent
 * Provocateur: the bra's own band/cup <select> is 4 levels above its
 * "Select Size" control, and the knickers carousel's 1-to-6 <select> is 3
 * levels above each of the carousel's own controls. Eight leaves room without
 * reaching the page.
 */
var SIZE_SELECTION_SELECTOR_DEPTH = 8;

/**
 * Phase 342: does this look like the product's own size selector?
 *
 * Two distinct alpha sizes, or the band/cup test the gate's bra half already
 * uses. Agent Provocateur's "complete the look" knickers carousel offers
 * "1" to "6", which is neither, so its controls never satisfy this.
 *
 * @param {string[]} labels - an adjacent selector's option labels
 * @returns {boolean}
 */
function sellsOwnSizes(labels) {
  const clean = (labels || []).map((label) => String(label || '').replace(/\s+/g, ' ').trim().replace(OPTION_STOCK_NOTE, ''));
  if (sellsBandCupSizes(clean)) return true;
  const alpha = new Set(clean.map(_pgWholeAlphaSize).filter(Boolean));
  return alpha.size >= 2;
}

/**
 * Phase 342: the gate's fifth buy signal — the listing's own purchase control
 * before a size is picked.
 *
 * Phase 325 read Agent Provocateur's styled "Add to bag" control and 28 of 28
 * bras passed. Phase 327 then timed 90 live loads and found that control
 * belongs to the "complete the look" knickers carousel on every page checked:
 * it renders 3.6 to 14.5 s after load, so the gate refused 33 of 38 buyable
 * loads at its first ask. The bra's own control, same markup, reads
 * "Select Size" until a size is chosen and renders at 0.40 to 0.81 s on 22 of
 * 24 band/cup bras — before the content script first answers.
 *
 * Scoped by what sits beside the control, not by hostname (the owner's
 * decision on Phase 327's recommendation (a)): a store with the same
 * cross-sell shape is read the same way. The adjacency is what does the work
 * — the knickers carousel's own controls say "Add to bag", and where they say
 * anything else their selector offers knicker sizes, not band/cup or alpha.
 *
 * This is the gate's buy half only: it says something here would buy this
 * product, never that the product fits. The bra half is untouched, so a page
 * that says "bra" nowhere and sells no band/cup sizes is still refused.
 *
 * @param {Array<{text:string, sizeLabels:string[]}>} controls - each styled
 *   purchase control's whole visible text, with the option labels of the
 *   nearest size selector above it (content.js's job to gather).
 * @returns {boolean}
 */
function hasSizeSelectionControl(controls) {
  return (controls || []).some((control) => control
    && isSizeSelectionText(control.text)
    && sellsOwnSizes(control.sizeLabels));
}

// Phase 315: how long the gate watches for a purchase control that has not
// rendered yet, and how often it looks. Read live 2026-09-21: Savage X Fenty
// renders its buy button only once a pricing call returns, 1.7 to 5 seconds
// after navigation, and on 3 of 66 listings across the roster (SKIMS, Alo,
// Honeylove) the gate refused at its first ask and passed 0.6 to 1.2 seconds
// later.
//
// Phase 381 (P22): 5 seconds, Savage X Fenty's measured latest; at 3 a
// listing whose button came at 4 was told it was not a bra product. The wait
// counts against the answer's own deadline (content.js ANSWER_BUDGET_MS), so
// every later wait is cut by what this one used.
var GATE_BUY_SIGNAL_WAIT_MS = 5000;
var GATE_BUY_SIGNAL_POLL_MS = 250;

/**
 * Phase 315: should the gate wait before refusing? Only when the page does
 * say "bra" (or sells band/cup sizes) and only the purchase control is
 * missing, so a page that would be refused for its text is refused at once.
 * @returns {boolean}
 */
function shouldWaitForBuySignal(signals) {
  return hasBraSignal(signals) && !hasBuySignal(signals);
}

/**
 * The 1.1.0 audit (F4.8): Phase 315's wait for a late buy control, for a swim or underwear listing (the swimUnderwear
 * flag on; content.js asks only then). A listing its own inputs name swim or underwear (or refuse as one), asked before
 * its buy control renders, is watched for it as a bra is, rather than told there is nothing here for good.
 *
 * @param {object} signals - quickPageScanSignals()'s answer
 * @param {object} inputs - readGarmentPageInputs()'s answer
 * @returns {boolean}
 */
function shouldWaitForGarmentBuySignal(signals, inputs) {
  if (hasGarmentBuySignal(signals) || hasBraSignal(signals)) return false;
  const read = readListingGarment(inputs || {});
  return !!(read && (read.garment || read.refused));
}

/**
 * The whole visible text of a purchase control that says the listing cannot
 * be bought in any size. Anchored at both ends, so the control's text must be
 * the statement and nothing else: a size button reading "XS", or a button
 * reading "Add to bag", never matches.
 */
var LISTING_UNAVAILABLE_CONTROL_TEXT = /^(sold out|out of stock|currently unavailable|no longer available|notify me( when (it'?s )?(available|back( in stock)?))?)$/i;

/**
 * Owner's decision, applied to Phase 315 at merge (2026-09-21): a bra sold
 * out in every size is told the listing is unavailable, not that it is not a
 * bra product. Read live on Varley's Always Jay Bra: every size button is
 * disabled, and the only purchase control is a disabled submit reading
 * "Notify me when available", so the gate's buy half fails for the whole
 * wait.
 *
 * Only asked once the gate has refused, and only when its bra half passed:
 * the page says "bra" (or sells band/cup sizes) and nothing would buy it.
 * The gate itself is unchanged. The texts are each control's own visible
 * text, never its aria-label: Varley labels every sold-out size button
 * "Out of Stock Size: XS", which says nothing about the other sizes.
 *
 * @param {object} signals - quickPageScanSignals()'s answer
 * @param {string[]} controlTexts - the page's buttons' own visible texts
 * @returns {boolean}
 */
function readsAsListingUnavailable(signals, controlTexts) {
  if (!hasBraSignal(signals) || hasBuySignal(signals)) return false;
  return (controlTexts || []).some((text) => LISTING_UNAVAILABLE_CONTROL_TEXT.test(String(text || '').replace(/\s+/g, ' ').trim()));
}

/**
 * Phase 384 (Dan's decision at the review of PR #301): "a 'Notify me' on the
 * selected size marks only that size unavailable, never the whole listing."
 * Read live 2026-09-30 on Target's SE6990 in a fresh profile: the address
 * preselects 36DD, the nearest store had none, and the listing's one purchase
 * control read "Notify me when available" beside a size row whose other sizes
 * were buyable; the gate refused the whole listing as unavailable.
 *
 * So a bra page whose own purchase control asks to be notified, and that shows
 * its own size selector, goes on to be read like any listing: content.js then
 * marks the size selected on the page, and only that size, as sold out
 * (finishListingPayload()). Where no size on the page is available, or which
 * one is selected cannot be told, it answers as before: the listing is
 * unavailable (Varley's Always Jay Bra, every size disabled, Phase 315).
 * "Sold out" and the other statements in LISTING_UNAVAILABLE_CONTROL_TEXT
 * speak for the listing and are unchanged.
 */
var SELECTED_SIZE_NOTIFY_CONTROL_TEXT = /^notify me( when (it'?s )?(available|back( in stock)?))?$/i;

/**
 * @param {object} signals - quickPageScanSignals()'s answer
 * @param {string[]} controlTexts - the page's own purchase controls' visible texts
 * @returns {boolean}
 */
function readsAsSelectedSizeUnavailable(signals, controlTexts) {
  if (!hasBraSignal(signals) || hasBuySignal(signals)) return false;
  const { hasSizeSelectorSignal, ownSizeLabels } = signals || {};
  if (!hasSizeSelectorSignal && !sellsOwnSizes(ownSizeLabels)) return false;
  return (controlTexts || []).some((text) => SELECTED_SIZE_NOTIFY_CONTROL_TEXT.test(String(text || '').replace(/\s+/g, ' ').trim()));
}

/**
 * Phase 312: which pieces of a set a shopper should open to check a size.
 *
 * Bluebella sells 207 "Set" listings that are not products at all: a $0
 * placeholder with one variant ("Black"), no cart form, and a set builder
 * listing each piece with a link to its own page. No piece has a size
 * picker until the shopper clicks "Add to my set" on it, read live
 * 2026-09-21 on eleven sets. So the gate refuses a set, and rightly: there
 * is no size on the page to check. What it can do is say which piece to
 * open instead.
 *
 * A piece counts when the store's own size-guide map (Bluebella's inline
 * `window.sizeGuides`, handle to guide) gives it the "bra" guide, which is
 * how Bluebella marks every band/cup piece, bodysuits and basques included,
 * or when its name says bra, which catches the letter-sized bras filed
 * under another guide (Tanya Open Longline Bra, "size-code"). On the feed
 * read 2026-09-21 that names a piece on 206 of the 207 sets; the one left
 * is a mesh top and trousers.
 *
 * This is navigation, not a size claim: nothing here says the piece fits.
 *
 * @param {Array<{name:string, url:string, handle:string}>} pieces - the set's own pieces, in page order
 * @param {Object<string,string>|null} guides - handle to size-guide name, from the page
 * @returns {Array<{name:string, url:string}>}
 */
function chooseSetBraPieces(pieces, guides) {
  const seen = new Set();
  return (pieces || []).filter((piece) => {
    if (!piece || !piece.name || !piece.url || seen.has(piece.url)) return false;
    seen.add(piece.url);
    const guide = guides && piece.handle ? guides[piece.handle] : null;
    return guide === 'bra' || BRA_TEXT_PATTERN.test(piece.name);
  }).map((piece) => ({ name: piece.name, url: piece.url }));
}

// ---------------------------------------------------------------------------
// Phase 510 (SU-4, Dan's brief docs/archive/PHASE_NEXT_SU4_PAGE_GATE.md;
// SWIM_UNDERWEAR_PLAN.md, SU-4): what garment a listing is, behind the
// swimUnderwear flag (src/featureFlags.js).
//
// pageGateAnswer() is the gate's answer as an object. With the flag off it is
// { passed } and nothing else, `passed` being looksLikeBraProductPage()'s
// answer, so a caller that asks without the flag gets today's answer. With the
// flag on, `passed` is still exactly that answer (a listing the bra gate passes
// reads as a bra, as today, band/cup swim included: Dan's answer 8 at
// MERGE_484), and `garment` is new: what the listing is, or `refused` with the
// reason named. No caller asks with the flag on yet: content.js, Safari's
// extension and the app's Shop bridge all call looksLikeBraProductPage(), and
// SU-6 wires the garment in when it reads sizes and stock. Nothing here reads a
// size for fit or a stock state: this only classifies.
//
// The signals, in Dan's order (MERGE_484, answer 5): the store's own category
// or product type first (its breadcrumb, a JSON-LD Product's category, a
// Shopify store's product_type), its address next, the title last. The first
// that names the garment decides; a refusal (men's, boys', girls', juniors',
// maternity, shapewear, sleepwear, rash guards, board shorts, competition) is
// taken from the first that names one, as Phase 507 takes girls' for bras. The
// word "bikini" alone never decides: Hanes sells "6 Tagless Bikinis" with no
// "underwear" in its title, and Walmart files both under "Bikinis".
// ---------------------------------------------------------------------------

/** The garments the gate names with the flag on (RULEBOOK 497.11's kinds). */
var GARMENTS = Object.freeze(['bra', 'swim_top', 'swim_bottom', 'one_piece', 'swim_set', 'underwear']);

/**
 * The reasons a swim or underwear listing is out of scope. `kind_unknown`: a
 * swim listing whose garment none of the signals names, refused rather than
 * guessed (CLAUDE.md's rules: refuse rather than guess on ambiguous data).
 */
var GARMENT_REFUSALS = Object.freeze(['mens', 'boys', 'girls', 'children', 'juniors', 'maternity', 'mastectomy', 'shapewear', 'sleepwear',
  'rash_guard', 'board_shorts', 'cover_up', 'competition', 'kind_unknown']);

// Lower case; an apostrophe kept inside a word ("women's"), "&" kept, every
// other mark a space ("one-piece" reads "one piece", "g-string" "g string").
function _pgGarmentText(value) {
  return String(value == null ? '' : value).toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[^a-z0-9'&]+/g, ' ')
    .replace(/(^| )'+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// One alternative list as whole words of _pgGarmentText()'s text.
function _pgWords(alternatives) {
  return new RegExp(`(?:^| )(?:${alternatives})(?= |$)`);
}

// Who it is for. "Women's" never reads as "men's": a whole word only. "Boy" is
// not here, so a boy short or boy brief is underwear, not a boys' listing.
var _PG_MENS = _pgWords("men|mens|men's|mens'|man's");
var _PG_BOYS = _pgWords("boys|boys'|boy's");
// Phase 507's girls' words (src/styleClassifier.js readGirlsListing()): "girls"
// in the category or the title, "girl" or "girls" as a word of the address, and
// "Kids'" in the title. Never inside a longer word ("Skinnygirl").
var _PG_GIRLS = _pgWords("girls|girls'|girl's");
var _PG_KIDS = _pgWords("kids|kids'|kid's");
// Phase 521 (Fix E, the 1.1.0 audit's F4.11, the coordinator's decision under Dan's go-ahead of 2026-11-24): a level of
// the product's own category (its JSON-LD breadcrumb, its breadcrumb trail, a Product's `category`, a Shopify store's
// product type) or a word of its title naming Kids, Toddler, Baby, Infant, Little Kids or Big Kids is a children's
// listing: on swim and underwear, "Not sized here" with Dan's line ("This is children's swimwear. ..."). "Teen" and
// "Juniors'" refuse nothing new (507.5), and the address and a store's menu count for nothing (507.4). "Baby" naming a
// colour ("Baby Blue"), a doll or a bump is not a child. In a title "Baby" is a word of many colour names ("Sugar Baby",
// Felina's, on the retailer benchmark's walmart-957753602), so there it counts only as the title's first word or just
// before a children's word ("Baby Girls'", "Ruffle Baby Swimsuit"); as a level of the category, anywhere.
var _PG_CHILDREN = _pgWords("kids|kids'|kid's|toddler|toddlers|toddlers'|toddler's|infant|infants|infants'|infant's|little kids|big kids");
var _PG_BABY = _pgWords("baby|babies|babies'|baby's");
var _PG_BABY_NOT_CHILD = /(?:^| )baby (?:blue|pink|yellow|green|purple|lilac|lavender|peach|rose|coral|mint|sage|grey|gray|white|beige|brown|doll|dolls|bump|breath|powder)(?= |$)/g;
var _PG_BABY_IN_TITLE = /^(?:baby|babies|baby's)(?= |$)|(?:^| )(?:baby|babies|baby's) (?:girl|girls|girls'|girl's|boy|boys|boys'|boy's|swim|swimsuit|swimsuits|swimwear|bathing|bikini|one piece|rash|underwear|diaper|diapers)(?= |$)/;
function _pgNamesChildren(text, inTitle) {
  const t = String(text || '').replace(_PG_BABY_NOT_CHILD, ' ');
  return _PG_CHILDREN.test(t) || (inTitle ? _PG_BABY_IN_TITLE.test(t) : _PG_BABY.test(t));
}
var _PG_JUNIORS = _pgWords("juniors|juniors'|junior's|junior");
// Dan's answer 3 (docs/archive/ANSWERS_510.md): Walmart's "Young Adult" swim is juniors' until his save of No
// Boundaries' top shows women's sizing. Read in a store's category, and on swim only.
var _PG_YOUNG_ADULT = _pgWords('young adult|young adults');
// Phase 542 (the coordinator's answer 1, 2026-12-05): No Boundaries' "Young Adult" swim is women's: its own chart is
// Walmart's "Women" one (SU-9's condition). Walmart's product names start with the brand ("No Boundaries Halter ...",
// once "No Boundarie's ..."). Every other brand's "Young Adult" swim stays juniors'; a title saying juniors' still refuses.
var _PG_YOUNG_ADULT_WOMENS_LABEL = /^\s*no\s+boundarie'?s\b/i;
var _PG_MATERNITY = _pgWords('maternity|a pea in the pod|kindred bravely|postpartum|pregnancy');
var _PG_MASTECTOMY = _pgWords('mastectomy|post surgery|post surgical');
// Shapewear proper. Never read on a swim listing: "tummy control" swim stays in
// (Dan, MERGE_484 answer 6), and Miraclesuit, Magicsuit and Trimshaper's swim is
// swimwear sized by dress size.
var _PG_SHAPEWEAR = _pgWords('shapewear|shaper|shapers|shaping|body shaper|waist cincher|cincher|waist trainer|thigh slimmer|shapermint|rago|tummy control|firm control|extra firm|tummy tuck|control brief|control briefs');
var _PG_SLEEPWEAR = _pgWords('sleepwear|pajama|pajamas|pyjama|pyjamas|pj set|pjs|robe|robes|nightgown|nightgowns|nightie|nighties|nightshirt|sleep shirt|sleep set|sleep short|sleep shorts|loungewear');
var _PG_RASH_GUARD = _pgWords('rash guard|rash guards|rashguard|rashguards|rash vest|swim shirt|swim shirts|surf shirt');
var _PG_BOARD_SHORTS = _pgWords('board short|board shorts|boardshort|boardshorts|boardies');
// Cover-ups, and the clothing stores file inside swim (Nordstrom's "Dresses",
// TJ Maxx's slit pants). Weak: a garment named beside it wins ("One Piece with
// Cover Up", "Swim Dress", "Bikini Set with Sarong").
var _PG_COVER_UP_WORD = _pgWords('cover up|cover ups|coverup|coverups|sarong|sarongs|pareo|pareos|kaftan|kaftans|caftan|caftans|tunic|tunics');
var _PG_COVER_UP = _pgWords('cover up|cover ups|coverup|coverups|sarong|sarongs|pareo|pareos|kaftan|kaftans|caftan|caftans|tunic|tunics|beach dress|dress|dresses|skirt|skirts|pants|pant|shirt|shirts|romper|rompers|jumpsuit|jumpsuits|sweater|sweaters|tank top|tank tops|shorts|tote|totes|hat|hats');
// A store's category naming swim and cover-ups together ("Swimsuits & Cover
// Ups") names swim, not a cover-up; Kohl's "Swimsuit Cover-Ups" names
// cover-ups. In an address the words run together (TJ Maxx's
// "womens-swimsuits-cover-ups"), so there any swim word before them counts.
var _PG_SWIM_AND_COVER_UPS = '(?:^| )(?:swimsuits|swimsuit|swimwear|swim)(?: & | and )cover ?ups?(?= |$)';
var _PG_SWIM_AND_COVER_UPS_ADDRESS = '(?:^| )(?:swimsuits|swimsuit|swimwear|swim)(?: & | and | )cover ?ups?(?= |$)';
function _pgSwimAndCoverUps(text, address) {
  return new RegExp(address ? _PG_SWIM_AND_COVER_UPS_ADDRESS : _PG_SWIM_AND_COVER_UPS, 'g');
}

// Swim words. A kind below names swim on its own.
var _PG_SWIM = _pgWords("swim|swims|swimsuit|swimsuits|swimwear|swimming|bathing suit|bathing suits|beachwear|tankini|tankinis|monokini|monokinis|bikini top|bikini tops|bikini bottom|bikini bottoms|bikini set|bikini sets");
// Underwear words that say underwear on their own.
var _PG_UNDERWEAR = _pgWords("panty|panties|underwear|undies|knickers|period underwear|period panty|period panties");
// Words for an underwear piece that are also a swim bottom's ("Hipster Bikini
// Bottom", "Swim Briefs", "Thong Bikini Bottom"): underwear where nothing says
// swim. "Bikini", "cheeky" and "tanga" are not here: alone they never decide.
// The 1.1.0 audit (F2.1 / F4.2): "pack" is no longer one of them: a pack of anything (T-shirts, socks, bottles) is not
// underwear; a pack of panties names itself ("Cotton Underwear 6-Pack", "Seamless Thong 3 Pack").
var _PG_UNDERWEAR_PIECE = _pgWords("brief|briefs|thong|thongs|g string|g strings|boyshort|boyshorts|boy short|boy shorts|boy brief|boy briefs|boybrief|boybriefs|boyleg|boy leg|french cut|boxer brief|boxer briefs|hipster|hipsters|bikini brief|bikini briefs|hi cut brief|high cut brief");
// The 1.1.0 audit (F2.1 / F4.2): another product, named beside a piece word ("Thong Sandals", "Hipster Jeans", "Brief Case
// Leather Bag", "Mesh Thong Bodysuit"): the piece word is that product's, never underwear's.
var _PG_OTHER_PRODUCT = _pgWords("t shirt|t shirts|tshirt|tshirts|tee|tees|shirt|shirts|tank|tanks|tank top|tank tops|sock|socks|sandal|sandals|shoe|shoes|slipper|slippers|flip flop|flip flops|flipflop|flipflops|sneaker|sneakers|boot|boots|heel|heels|jean|jeans|denim|pant|pants|trouser|trousers|legging|leggings|jogger|joggers|bag|bags|briefcase|briefcases|case|cases|wallet|wallets|purse|purses|backpack|backpacks|bottle|bottles|tumbler|tumblers|mug|mugs|bodysuit|bodysuits|dress|dresses|skirt|skirts|sweater|sweaters|hoodie|hoodies|sweatshirt|sweatshirts|jacket|jackets|coat|coats|hat|hats|scarf|scarves|glove|gloves|blanket|blankets|towel|towels|pillow|pillows");
var _PG_BOTTOM_WORDS = _pgWords('bikini|bikinis|cheeky|cheekies|tanga|tangas|brazilian|hi cut|high cut');
var _PG_BRA = _pgWords('bra|bras|bralette|bralettes|brassiere|brassieres');

// The swim kinds, most specific first: a set before its pieces, a one-piece
// before a top ("One Piece with Cover Up"), a top or a bottom by its own name.
var _PG_SWIM_SET = _pgWords("bikini set|bikini sets|swimsuit set|swimsuit sets|swim set|swim sets|swimwear set|swimwear sets|tankini set|tankini sets|two piece|two pieces|2 piece|2 pieces|2pc|2 pc|2 pcs|three piece|3 piece|3 pieces|3pc|3 pc|top and bottom|top and bottoms|tops and bottoms|top & bottom|top & bottoms|tankini top and bottoms?|bikini top and bikini bottoms?|bikini top and bottoms?|top and bikini bottoms?|top and tanga bikini bottoms?|swim separates set");
var _PG_ONE_PIECE = _pgWords('one piece|one pieces|onepiece|onepieces|monokini|monokinis|swim dress|swim dresses|swimdress|swimdresses|swimsuit dress|swim romper|swim rompers|maillot');
var _PG_SWIM_TOP = _pgWords('bikini top|bikini tops|tankini|tankinis|tankini top|tankini tops|swim top|swim tops|swimsuit top|swimsuit tops|swimwear top|swimwear tops|midkini|midkinis|swim bra');
var _PG_SWIM_BOTTOM = _pgWords('bikini bottom|bikini bottoms|swim bottom|swim bottoms|swimsuit bottom|swimsuit bottoms|swimwear bottom|swimwear bottoms|swim brief|swim briefs|swim short|swim shorts|swim skirt|swim skirts|skirtini|skirtinis|swim skort|swim skorts|swim pant|swim pants|swim legging|swim leggings|swim bikini');
// Inside a swim category only: its own "Tops", "Bottoms", "Sets" (Amazon's
// "Bikinis > Tops").
var _PG_SWIM_PLAIN_TOP = _pgWords('top|tops');
var _PG_SWIM_PLAIN_BOTTOM = _pgWords('bottom|bottoms');
// A swim top sold with a skirt or shorts on one page (Becca's "Bikini Top and Shirred
// Skirt" at Macy's, read live 2026-11-18) is a set.
var _PG_SET_SECOND_PIECE = _pgWords('skirt|skirts|skort|skorts|shorts');
var _PG_SWIM_PLAIN_SET = _pgWords('set|sets');
// In a title only, "swimsuit" or "bathing suit" with no other kind is a
// one-piece (TYR's "Women's Swimsuit, Blue, Small", Old Navy's "V-Neck Halter
// Swimsuit").
// A swim top's style, read as a top inside swim only (a "triangle" scarf is not swim).
var _PG_SWIM_TOP_STYLE = _pgWords('triangle|bandeau|balconette|balconnet|plunge|push up|underwire|crop top|halter top');
var _PG_SWIMSUIT_ALONE = _pgWords('swimsuit|bathing suit');
var _PG_BIKINI_OR_TANKINI = _pgWords('bikini|bikinis|tankini|tankinis');

/**
 * Phase 510: what one piece of text says. `plainKinds` lets a swim category's
 * own "Tops" and "Bottoms" name the kind, `title` the bare "swimsuit".
 *
 * @param {string} raw
 * @param {{plainKinds?:boolean, title?:boolean, address?:boolean, swimContext?:boolean}} [opts]
 * @returns {{refusal:string|null, domain:string|null, kind:string|null, weak:string|null, bikiniOnly:boolean}}
 */
function _pgReadGarmentWords(raw, opts) {
  const o = opts || {};
  const full = _pgGarmentText(raw);
  let text = full.replace(_pgSwimAndCoverUps(full, o.address), ' swim ');
  // A store's category of two-piece swimwear (SKIMS' "Two Piece Bikinis") holds tops
  // and bottoms sold apart: it names swim, not a set. In a title it is the set's own name.
  if (o.plainKinds) text = text.replace(/(?:^| )(?:two|2) pieces? (?:swimsuits|bikinis|swimwear)(?= |$)/g, ' swim ');
  const swim = _PG_SWIM.test(text) || _PG_SWIM_SET.test(text) || _PG_ONE_PIECE.test(text) || _PG_SWIM_TOP.test(text) || _PG_SWIM_BOTTOM.test(text);
  const underwear = _PG_UNDERWEAR.test(text);
  const out = { refusal: null, domain: null, kind: null, weak: null, bikiniOnly: false, children: false };
  // Phase 521 (F4.11): Kids, Toddler, Baby, Infant, Little Kids, Big Kids, in a category level or the title (Phase 507 read
  // "Kids'" in the title as girls'). Kept apart from the refusals: a listing any signal names as girls', boys' or a kind
  // keeps that refusal (Macy's "Kids & Baby" over a title's "Girls'"); "children" refuses only where none does.
  out.children = !!((o.title || o.category) && _pgNamesChildren(text, !!o.title && !o.category));
  if (_PG_MENS.test(text)) out.refusal = 'mens';
  else if (_PG_BOYS.test(text)) out.refusal = 'boys';
  else if (_PG_GIRLS.test(text)) out.refusal = 'girls';
  else if (_PG_JUNIORS.test(text)) out.refusal = 'juniors';
  else if (_PG_MATERNITY.test(text)) out.refusal = 'maternity';
  else if (_PG_MASTECTOMY.test(text)) out.refusal = 'mastectomy';
  else if (_PG_RASH_GUARD.test(text)) out.refusal = 'rash_guard';
  else if (_PG_BOARD_SHORTS.test(text)) out.refusal = 'board_shorts';
  else if (_PG_SLEEPWEAR.test(text)) out.refusal = 'sleepwear';
  else if (_PG_SHAPEWEAR.test(text)) out.refusal = 'shapewear';
  if (swim && !underwear) out.domain = 'swim';
  else if (underwear && !swim) out.domain = 'underwear';
  else if (!swim && !underwear && _PG_BRA.test(text)) out.domain = 'bra';
  const swimHere = out.domain === 'swim' || (!out.domain && o.swimContext);
  // A top and a bottom named together are a set, or linked separates sold on
  // one page (TJ Maxx's "Fresh Daze Bikini Top And Fresh Daze Tanga Bikini
  // Bottoms Collection"), which the plan answers piece by piece.
  const coverUpWord = _PG_COVER_UP_WORD.test(full);
  // Phase 538 (the store sweep's Stage 2b, fix 7): the bottom is looked for in the words the top's own phrase leaves, so
  // Lane Bryant's "Swim Bikini Top" ("swim bikini" a bottom's phrase, "bikini top" a top's, one "bikini") is a top.
  const bottomText = text.replace(new RegExp(_PG_SWIM_TOP.source, 'g'), ' ');
  const topAndBottom = (_PG_SWIM_TOP.test(text) || (swimHere && !coverUpWord && _PG_SWIM_PLAIN_TOP.test(text))) && (_PG_SWIM_BOTTOM.test(bottomText) || _PG_SWIM_PLAIN_BOTTOM.test(bottomText) || _PG_SET_SECOND_PIECE.test(bottomText));
  if (_PG_SWIM_SET.test(text) || topAndBottom) out.kind = 'swim_set';
  else if (_PG_ONE_PIECE.test(text)) out.kind = 'one_piece';
  else if (_PG_SWIM_TOP.test(text)) out.kind = 'swim_top';
  else if (_PG_SWIM_BOTTOM.test(text)) out.kind = 'swim_bottom';
  else if (out.domain === 'underwear') out.kind = 'underwear';
  else if (out.domain === 'bra') out.kind = 'bra';
  // A plain "Top" or "Bottoms" names a swim piece only where nothing names a
  // cover-up: SKIMS' "Swim Cover-Ups Cotton Plunge Twist Top" is a cover-up.
  else if (swimHere && o.plainKinds && !coverUpWord && _PG_SWIM_PLAIN_SET.test(text)) out.kind = 'swim_set';
  else if (swimHere && o.plainKinds && !coverUpWord && _PG_SWIM_PLAIN_TOP.test(text)) out.kind = 'swim_top';
  else if (swimHere && o.plainKinds && !coverUpWord && _PG_SWIM_PLAIN_BOTTOM.test(text)) out.kind = 'swim_bottom';
  else if (swimHere && (_PG_UNDERWEAR_PIECE.test(text) || _PG_BOTTOM_WORDS.test(text)) && !_PG_BIKINI_OR_TANKINI.test(text.replace(_PG_BOTTOM_WORDS, ' '))) {
    // A bottom's own word inside swim ("Hipster", "Cheeky" under "Swim Bottoms"):
    // only where "bikini" is not the one word ("Floral Bikini" may be a set).
    out.kind = _PG_BOTTOM_WORDS.test(text) && !_PG_UNDERWEAR_PIECE.test(text) && /(?:^| )bikinis?(?= |$)/.test(text) ? null : 'swim_bottom';
  } else if (!swimHere && _PG_UNDERWEAR_PIECE.test(text) && !_PG_OTHER_PRODUCT.test(text)) out.kind = 'underwear';
  else if (o.title && !_PG_BIKINI_OR_TANKINI.test(text) && _PG_SWIMSUIT_ALONE.test(text)) out.kind = 'one_piece';
  // Inside swim, a top's own style word names a top where nothing names clothing:
  // Livy's "TRIANGLE MALIBU COAST SAND", under "SWIMWEAR" (a frozen page, Phase 426).
  else if (swimHere && !_PG_COVER_UP.test(text) && _PG_SWIM_TOP_STYLE.test(text)) out.kind = 'swim_top';
  if (out.kind === 'underwear' && !out.domain) out.domain = 'underwear';
  if (out.kind && out.kind !== 'underwear' && out.kind !== 'bra' && !out.domain) out.domain = 'swim';
  if (!out.kind && _PG_COVER_UP.test(text)) out.weak = 'cover_up';
  if (!out.kind && !out.domain && _PG_BOTTOM_WORDS.test(text)) out.bikiniOnly = true;
  return out;
}

// A category name listing several departments ("Lingerie, Hosiery &
// Shapewear", "Womens Bras, Panties & Lingerie", "Women's Fashion, Shoes &
// Accessories"): it may say swim or underwear, never a refusal or a kind.
function _pgCombinedCategory(raw) {
  const rawText = String(raw == null ? '' : raw).replace(/&amp;/g, '&');
  const text = _pgGarmentText(rawText).replace(_pgSwimAndCoverUps(rawText, false), ' swim ');
  return /,/.test(rawText) || /&| and /.test(text);
}

// Phase 507's address rule: "girls" or "girl" as one of the address's own words.
function _pgAddressText(href) {
  let pathText = '';
  try {
    const url = new URL(String(href || ''), 'https://example.invalid/');
    pathText = decodeURIComponent(url.pathname);
  } catch (err) {
    pathText = String(href || '');
  }
  return pathText;
}

// Dolfin's "22 COMP" to "40 COMP" (chest sizes): two or more.
var _PG_COMP_SIZE = /^\s*\d{2}\s*comp\s*$/i;

/**
 * Phase 514: the product's own tags (a Shopify store's tags on the product
 * record for this page's handle; the record src/pageGate.js categoryNamesABra()
 * already reads for the bra word since Phase 426), read last of the store's own
 * category. A store files its swim there and nowhere else the gate reads: O'Neill
 * types its "Saltwater Solids Seaside Triangle Top" "WOMENS" and tags it "Bikini
 * Tops" and "Swimwear"; Beach Bunny types its "ALEX TRIANGLE TOP" "Triangle Top"
 * and tags it "swimwear"; Sea Level types its "Cheval U Wire Bandeau" "Separates
 * Tops" and tags it "Bikini Top" (each read live 2026-11-21). A store's tags are
 * many and loose (sales, seasons, colours, sizes, collections, a site's menu:
 * Dippin' Daisy's tags a mini skirt "NAV-SWIM" and "NAV-CLOTHING-BOTTOMS"), so
 * they name a domain only where every tag that names one agrees (swim and
 * underwear: neither), and a kind only by a garment's own name ("Bikini Top",
 * "Boyshorts"; never a plain "Tops" or "Bottoms", nor a style word), in that one
 * domain, where every tag that names one agrees (a top and a bottom: no kind).
 * A refusal any tag names is kept (refuse rather than guess).
 *
 * @param {string[]} tags
 * @returns {{refusal:string|null, domain:string|null, kind:string|null, weak:string|null, bikiniOnly:boolean}}
 */
function _pgReadTagLevel(tags) {
  const out = { refusal: null, domain: null, kind: null, weak: null, bikiniOnly: false };
  const names = (Array.isArray(tags) ? tags : []).map((t) => String(t == null ? '' : t)).filter((t) => t.trim());
  if (!names.length) return out;
  const domains = new Set(names.map((name) => _pgReadGarmentWords(name).domain).filter((d) => d === 'swim' || d === 'underwear'));
  if (domains.size === 1) out.domain = [...domains][0];
  const kinds = new Set();
  for (const name of names) {
    const read = _pgReadGarmentWords(name);
    if (!out.refusal && read.refusal) out.refusal = read.refusal;
    if (_pgCombinedCategory(name)) continue;
    if (read.kind && read.kind !== 'bra') kinds.add(read.kind);
    if (!out.weak && read.weak) out.weak = read.weak;
    if (read.bikiniOnly) out.bikiniOnly = true;
  }
  const kind = kinds.size === 1 ? [...kinds][0] : null;
  if (kind && out.domain && (out.domain === 'underwear') === (kind === 'underwear')) out.kind = kind;
  if (out.kind) out.weak = null;
  return out;
}

/**
 * Phase 510: the store's own category, read in Dan's order: its product type
 * first (a Shopify store's product_type), then each breadcrumb from the
 * product's end ("Bikinis > Tops": "Tops" first, inside swim). Phase 514: then
 * the product's own tags (_pgReadTagLevel()), only where the type and the
 * crumbs leave the domain, the kind or the refusal unnamed.
 *
 * @returns {{refusal:string|null, domain:string|null, kind:string|null, weak:string|null, bikiniOnly:boolean, youngAdult:boolean}}
 */
function _pgReadCategoryLevel(productTypes, crumbLists, productTags) {
  const out = { refusal: null, domain: null, kind: null, weak: null, bikiniOnly: false, youngAdult: false, children: false };
  const names = [];
  (productTypes || []).forEach((name) => { if (name) names.push(String(name)); });
  (crumbLists || []).forEach((list) => {
    const crumbs = (Array.isArray(list) ? list : [list]).map((c) => String(c == null ? '' : c)).filter((c) => c.trim());
    for (let i = crumbs.length - 1; i >= 0; i -= 1) names.push(crumbs[i]);
  });
  out.youngAdult = names.some((name) => _PG_YOUNG_ADULT.test(_pgGarmentText(name)));
  const tagged = _pgReadTagLevel(productTags);
  // Swim named anywhere in the category (Phase 514: or by the product's own
  // tags) makes its plain "Tops" and "Bottoms" swim.
  const swimContext = names.some((name) => _pgReadGarmentWords(name).domain === 'swim') || tagged.domain === 'swim';
  for (const name of names) {
    const read = _pgReadGarmentWords(name, { plainKinds: true, swimContext, category: true });
    if (_pgCombinedCategory(name)) {
      if (!out.domain && (read.domain === 'swim' || read.domain === 'underwear')) out.domain = read.domain;
      // Who it is for applies to every department it lists (Macy's "Men's Fashion,
      // Shoes & Accessories").
      if (!out.refusal && ['mens', 'boys', 'girls', 'children', 'juniors', 'maternity'].includes(read.refusal)) out.refusal = read.refusal;
      continue;
    }
    if (!out.refusal && read.refusal) out.refusal = read.refusal;
    if (read.children) out.children = true;
    if (!out.kind && read.kind) out.kind = read.kind;
    if (!out.domain && read.domain) out.domain = read.domain;
    if (!out.kind && !out.weak && read.weak) out.weak = read.weak;
    if (read.bikiniOnly) out.bikiniOnly = true;
  }
  // Phase 514: the tags last, each only where the type and the crumbs left it unnamed, and a kind only in the
  // domain they name (a crumb's "Bras" is never turned into a swim top by a tag).
  // Phase 531 (the store sweep's cause 4): except a sleepwear tag on a listing whose own product type names underwear.
  // Simone Perele types its Pollen brief "Panties" and tags it with its collections, its sleep set's name among them
  // (frozen as su526-simoneperele-underwear-1): the type is the store's word for this product, a tag one of its menus'.
  // Shapewear, and every other refusal a tag names, stands (refuse rather than guess).
  const typedUnderwear = (productTypes || []).some((name) => { const r = _pgReadGarmentWords(name, { plainKinds: true }); return r.kind === 'underwear' && !r.refusal; });
  if (!out.refusal && tagged.refusal && !(tagged.refusal === 'sleepwear' && typedUnderwear)) out.refusal = tagged.refusal;
  if (!out.domain && tagged.domain) out.domain = tagged.domain;
  if (!out.kind && tagged.kind && (!out.domain || out.domain === tagged.domain
    || (!tagged.domain && (out.domain === 'underwear') === (tagged.kind === 'underwear')))) out.kind = tagged.kind;
  if (!out.kind && !out.weak && tagged.weak) out.weak = tagged.weak;
  if (tagged.bikiniOnly) out.bikiniOnly = true;
  // Phase 538 (the store sweep's Stage 2b, fix 3): a bottom word ("tanga", "cheeky", "brazilian", "bikini"), which alone
  // never decides, names underwear where the store's own category or tags file the product under its lingerie and none of
  // them names swim or a bra. Livy's two tangas: type "TANGA", breadcrumbs "LINGERIE > TANGA ...", tags "lingerie",
  // "tanga"; the gate named no garment.
  if (!out.domain && !out.kind && !out.refusal) {
    const own = [...names, ...(Array.isArray(productTags) ? productTags : []).map((t) => String(t == null ? '' : t))].map(_pgGarmentText);
    if (own.some((t) => /(?:^| )lingerie(?= |$)/.test(t)) && own.some((t) => _PG_BOTTOM_WORDS.test(t))
      && !own.some((t) => _PG_BRA.test(t) || _PG_SWIM.test(t))) {
      out.domain = 'underwear';
      out.kind = 'underwear';
      out.weak = null;
    }
  }
  return out;
}

/**
 * Phase 510: what the listing is, from the gate's signals and the garment's
 * own inputs (readGarmentPageInputs()).
 *
 * @param {object} signals - quickPageScanSignals()'s answer (the bra gate's)
 * @param {{href?:string, title?:string, pageTitle?:string, crumbs?:string[][], productTypes?:string[], sizeLabels?:string[]}} inputs
 * @param {{swimUnderwear?:boolean}} [options] - the flag, as src/featureFlags.js answers it
 * @returns {{passed:boolean, garment?:string|null, by?:string|null, refused?:{reason:string, by:string, garment:string|null}|null, swimAs?:string|null, braWordOnlyInCategory?:boolean}}
 */
function pageGateAnswer(signals, inputs, options) {
  const passed = looksLikeBraProductPage(signals);
  if (!options || options.swimUnderwear !== true) return { passed };
  const input = inputs || {};
  const read = readListingGarment(input);
  if (passed) {
    // A listing the bra gate passes reads as a bra, as today: band/cup swim stays
    // on the bra engine (Dan, MERGE_484 answer 8). `swimAs` says what the store
    // files it as, so its share can be counted.
    //
    // Except where only a store's shared category said "bra": Macy's files every
    // panty under "Bras, Underwear & Lingerie", so its DKNY bikini underwear and
    // Bali's numbered briefs pass the bra gate on that breadcrumb alone (read
    // live 2026-11-18). Where the listing's own name, its page title and its
    // address say no bra, nothing it sells is a band/cup size, its own category
    // names none, and its signals name swim or underwear, the garment is theirs.
    // `passed` stays today's answer, so a caller that doesn't read `garment`
    // still behaves as today.
    const ownWords = `${input.pageTitle || ''} ${input.title || ''} ${_pgAddressText(input.href)}`;
    const ownBra = BRA_TEXT_PATTERN.test(ownWords) || sellsBandCupSizes((signals || {}).ownSizeLabels)
      || sellsBandCupSizes(input.sizeLabels) || categoryNamesABra((signals || {}).ownCategoryNames)
      || categoryNamesABra(input.productTypes);
    if (!ownBra && (read.domain === 'swim' || read.domain === 'underwear')) {
      return { passed, garment: read.garment, by: read.by, refused: read.refused, swimAs: null, braWordOnlyInCategory: true };
    }
    // The 1.1.0 audit (known item 8): a swim top its own name calls a "Bra" (Sea Level's "Cheval U Wire Bandeau Bra"),
    // which its store's own category or tags file as a swim top, and which sells no band/cup size: a swim top, not a bra.
    // Band/cup swim stays a bra (Dan's answer 8), and so does a "bra" no category of its store files as swim.
    const bandCup = sellsBandCupSizes((signals || {}).ownSizeLabels) || sellsBandCupSizes(input.sizeLabels);
    if (!bandCup && read.by === 'category' && read.domain === 'swim' && read.garment && read.garment !== 'bra' && !read.refused
      && !categoryNamesABra((signals || {}).ownCategoryNames) && !categoryNamesABra(input.productTypes)) {
      return { passed, garment: read.garment, by: read.by, refused: null, swimAs: null, braWordOnlyInName: true };
    }
    // Phase 538 (the store sweep's Stage 2b, fix 6): the same where the listing's own title names the swim kind itself
    // (JCPenney's Mynah "Bralette Bikini Swimsuit Top", its address a swim top, its category swim, sold in letters): a swim
    // top sold in no band and cup size is a swim top. Band/cup swim stays a bra (Dan's answer 8). The title must name the
    // kind without its bra word: an "Underwire Swim Bra" no category files as swim stays a bra (item 8's control).
    const titleText = _pgGarmentText(String(input.title || '').replace(/\b(bras?|bralettes?|brassieres?)\b/gi, ' '));
    const kindWords = { swim_top: _PG_SWIM_TOP, one_piece: _PG_ONE_PIECE, swim_bottom: _PG_SWIM_BOTTOM }[read.garment];
    if (!bandCup && !read.refused && read.domain === 'swim' && kindWords && kindWords.test(titleText)
      && !categoryNamesABra((signals || {}).ownCategoryNames) && !categoryNamesABra(input.productTypes)) {
      return { passed, garment: read.garment, by: read.by, refused: null, swimAs: null, braWordOnlyInName: true };
    }
    return { passed, garment: 'bra', by: 'bra gate', refused: null, swimAs: read.domain === 'swim' && read.kind && read.kind !== 'bra' ? read.kind : null };
  }
  if (!hasGarmentBuySignal(signals)) return { passed, garment: null, by: null, refused: null, swimAs: null };
  return { passed, garment: read.garment, by: read.by, refused: read.refused, swimAs: null };
}

/**
 * Phase 510: the garment from its inputs alone, in Dan's order. Pure.
 *
 * @returns {{garment:string|null, by:string|null, refused:object|null, domain:string|null, kind:string|null}}
 */
function readListingGarment(inputs) {
  const input = inputs || {};
  const category = _pgReadCategoryLevel(input.productTypes, input.crumbs, input.productTags);
  const addressRaw = _pgAddressText(input.href);
  const address = _pgReadGarmentWords(addressRaw, { address: true, swimContext: category.domain === 'swim' });
  // Phase 507: an address word "girl" counts as "girls".
  if (!address.refusal && addressRaw.toLowerCase().split(/[\/\-_.\s%,+]+/).some((w) => w === 'girl')) address.refusal = 'girls';
  const title = _pgReadGarmentWords(input.title, { title: true, swimContext: category.domain === 'swim' || address.domain === 'swim' });
  const comp = (input.sizeLabels || []).filter((label) => _PG_COMP_SIZE.test(String(label || ''))).length >= 2;
  const levels = [['category', category], ['address', address], ['title', title]];
  const domainAt = levels.find(([, r]) => r.domain && r.domain !== 'bra');
  const braAt = levels.find(([, r]) => r.domain === 'bra' || r.kind === 'bra');
  let domain = domainAt ? domainAt[1].domain : null;
  // The kind: the first level naming one that fits the domain.
  let kind = null;
  let by = null;
  let weak = null;
  for (const [name, r] of levels) {
    if (r.kind && r.kind !== 'bra' && (!domain || (domain === 'underwear') === (r.kind === 'underwear'))) { kind = r.kind; by = name; break; }
    if (r.kind === 'bra' && !domain) break;
    if (!weak && r.weak) { weak = { reason: r.weak, by: name }; break; }
  }
  if (!domain && kind) domain = kind === 'underwear' ? 'underwear' : 'swim';
  if (domain === 'underwear' && !kind) { kind = 'underwear'; by = domainAt[0]; }
  // Dan's answer 3: a swim listing in Walmart's "Young Adult" category is juniors', by its category.
  // Phase 542: but No Boundaries' (its title starting with the name) is women's, sized on its own chart.
  if (category.youngAdult && domain === 'swim' && !category.refusal && !_PG_YOUNG_ADULT_WOMENS_LABEL.test(String(input.title || ''))) category.refusal = 'juniors';
  // A refusal from the first level that names one. Shapewear never on swim.
  let refusal = null;
  for (const [name, r] of levels) {
    if (r.refusal && !(r.refusal === 'shapewear' && domain === 'swim')) { refusal = { reason: r.refusal, by: name }; break; }
  }
  if (!refusal && comp) refusal = { reason: 'competition', by: 'sizes' };
  // Phase 521 (F4.11): a children's listing named without "girls", "boys" or a kind refused.
  if (!refusal) {
    const childrenAt = levels.find(([name, r]) => r.children && name !== 'address');
    if (childrenAt) refusal = { reason: 'children', by: childrenAt[0] };
  }
  // The 1.1.0 audit (F4.6): who it is for (men's, boys', girls', juniors', maternity, mastectomy) is a swim or underwear
  // refusal only on a swim or underwear listing: its line names swimwear or underwear. A men's T-shirt, a girls' dress, a
  // book called "The Girls" or a maternity dress names neither, so nothing is refused as swimwear: the page is none of them
  // (512.3's line). A kind refused names itself ("This is sleepwear", "This is shapewear"), so it stands on any page.
  if (refusal && domain !== 'swim' && domain !== 'underwear' && ['mens', 'boys', 'girls', 'children', 'juniors', 'maternity', 'mastectomy'].includes(refusal.reason)) refusal = null;
  const garment = domain === 'swim' || domain === 'underwear' ? kind : null;
  if (refusal) return { garment: null, by: refusal.by, refused: { ...refusal, garment }, domain, kind };
  if (!domain) {
    if (weak && (category.domain === 'swim')) return { garment: null, by: weak.by, refused: { reason: weak.reason, by: weak.by, garment: null }, domain, kind };
    return { garment: null, by: null, refused: null, domain: braAt ? 'bra' : null, kind: braAt ? 'bra' : null };
  }
  if (!garment) {
    if (weak) return { garment: null, by: weak.by, refused: { reason: weak.reason, by: weak.by, garment: null }, domain, kind };
    return { garment: null, by: domainAt ? domainAt[0] : null, refused: { reason: 'kind_unknown', by: domainAt ? domainAt[0] : 'title', garment: null }, domain, kind };
  }
  return { garment, by, refused: null, domain, kind };
}

/**
 * Phase 510: the garment's inputs, read from the document it is handed (never
 * the global one, so this file stays testable in Node with a stand-in, and the
 * survey can hand it a page it fetched). SU-6 calls it from content.js; until
 * then only the gate's own checks do (audits/garment-gate-replay.js and the
 * frozen set's capture).
 *
 *   - crumbs: each JSON-LD BreadcrumbList's names (alone or in an @graph), a
 *     JSON-LD Product's own `category` split on " > " and "/", the page's
 *     breadcrumb trail (`nav[aria-label*="readcrumb"]`, the gate's own
 *     selector), and Amazon's `#wayfinding-breadcrumbs_feature_div`;
 *   - productTypes: a Shopify store's product_type, from its analytics `meta`
 *     script (`var meta = {"product": ...}`), the product on screen only;
 *   - productTags: Phase 514, the product's own tags, from the Shopify product
 *     record for this page's handle (a theme's product JSON);
 *   - title: the JSON-LD Product's name, else `og:title`, else the first <h1>,
 *     else the document's title (a title's first " | " part only);
 *   - pageTitle: the document's title, its first " | " part, for the bra word;
 *   - sizeLabels: `extraSizeLabels` (the gate's ownSizeLabels), and any size
 *     control reading "22 COMP" (Dolfin's competition sizes, Kohl's).
 *
 * @param {Document} doc
 * @param {{href:string}} loc
 * @param {{sizeLabels?:string[]}} [extra]
 * @returns {{href:string, title:string, pageTitle:string, crumbs:string[][], productTypes:string[], productTags:string[], sizeLabels:string[]}}
 */
function readGarmentPageInputs(doc, loc, extra) {
  const crumbs = [];
  const listTrails = [];
  const productTypes = [];
  let ldName = '';
  const text = (node) => String((node && node.textContent) || '').replace(/\s+/g, ' ').trim();
  try {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      const type = [].concat(node['@type'] || []);
      if (type.includes('BreadcrumbList') && Array.isArray(node.itemListElement)) {
        const names = node.itemListElement
          .slice().sort((a, b) => ((a && a.position) || 0) - ((b && b.position) || 0))
          .map((item) => item && (item.name || (item.item && typeof item.item === 'object' && item.item.name)))
          .filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim());
        if (names.length) crumbs.push(names);
      }
      if (type.includes('Product') || type.includes('ProductGroup')) {
        if (typeof node.category === 'string' && node.category.trim()) crumbs.push(node.category.split(/\s*(?:>|\/|›)\s*/).filter(Boolean));
        if (!ldName && typeof node.name === 'string') ldName = node.name.trim();
      }
      if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit);
    };
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
      const body = script.textContent || '';
      if (body.length > 2000000) return;
      try { visit(JSON.parse(body)); } catch (err) { /* not JSON: skipped */ }
    });
  } catch (err) { /* no JSON-LD */ }
  try {
    doc.querySelectorAll('nav[aria-label*="readcrumb"]').forEach((nav) => {
      const items = Array.from(nav.querySelectorAll('li')).map(text).filter(Boolean);
      const names = items.length ? items : Array.from(nav.querySelectorAll('a, span')).map(text).filter(Boolean);
      if (names.length) crumbs.push(names);
    });
    // Phase 531 (the store sweep's cause 4): where the page carries no other trail (no JSON-LD breadcrumb, no breadcrumb
    // <nav>), a trail drawn as a list the store names a breadcrumb: Natori's <ul class="breadcrumb">, "All Underwear"
    // then the listing's own name, on its "Bliss Perfection High Cut Bikini" (frozen as su526-natori-underwear-2), whose
    // "bikini" alone names no garment. Read only where nothing else is, so no page with a trail reads otherwise, and
    // only a list that ends in the listing's own name (below, once the title is read): Cotton On's list on an underwear
    // listing ends in a category, its sleepwear department's, not the listing (su526-cottonon-underwear-1).
    if (!crumbs.length) {
      doc.querySelectorAll('ol[class*="breadcrumb" i], ul[class*="breadcrumb" i]').forEach((list) => {
        const names = Array.from(list.querySelectorAll('li')).map(text).filter(Boolean);
        if (names.length >= 2 && !listTrails.some((c) => c.join('|') === names.join('|'))) listTrails.push(names);
      });
    }
    const amazon = doc.querySelector('#wayfinding-breadcrumbs_feature_div');
    if (amazon) {
      const names = Array.from(amazon.querySelectorAll('li a')).map(text).filter(Boolean);
      if (names.length) crumbs.push(names);
    }
  } catch (err) { /* no breadcrumb trail */ }
  try {
    const metaScript = Array.from(doc.querySelectorAll('script:not([src])'))
      .find((script) => (script.textContent || '').indexOf('var meta = {"product"') !== -1);
    const found = metaScript && metaScript.textContent.match(/var meta = (\{.*?\});\s*(?:\n|for\b)/s);
    const meta = found ? JSON.parse(found[1]) : null;
    if (meta && meta.product && typeof meta.product.type === 'string' && meta.product.type.trim()) productTypes.push(meta.product.type.trim());
  } catch (err) { /* no Shopify meta */ }
  // Phase 514: the product's own tags, from the Shopify product record the page carries for its own handle (a
  // theme's product JSON), the record content.js readOwnProductCategoryNames() reads for the bra gate; a carousel's
  // or a set's records name other handles and are never read.
  const productTags = [];
  try {
    const path = String((loc && loc.href) || '').replace(/^[a-z]+:\/\/[^/]+/i, '');
    let handle = (path.match(/\/products\/([^/?#]+)/) || [])[1] || '';
    try { handle = decodeURIComponent(handle); } catch (err) { /* kept as printed */ }
    handle = handle.toLowerCase();
    if (handle) {
      const needle = `"handle":"${handle}"`;
      doc.querySelectorAll('script[type="application/json"]').forEach((node) => {
        const body = node.textContent || '';
        if (body.length > 2000000 || body.toLowerCase().indexOf(needle) === -1) return;
        let data = null;
        try { data = JSON.parse(body); } catch (err) { return; }
        const record = [data, data && data.product].find((r) => r && typeof r === 'object' && String(r.handle || '').toLowerCase() === handle);
        if (!record) return;
        // Its product type too, the meta script's own (a frozen page keeps the record whole, the meta script cut
        // to its variants: ViX's "Swim - Bikini Bottoms").
        if (typeof record.type === 'string' && record.type.trim() && !productTypes.includes(record.type.trim())) productTypes.push(record.type.trim());
        if (!Array.isArray(record.tags)) return;
        record.tags.forEach((tag) => { if (typeof tag === 'string' && tag.trim() && !productTags.includes(tag.trim())) productTags.push(tag.trim()); });
      });
    }
  } catch (err) { /* no product record */ }
  // A page title's first part only: TJ Maxx titles a bikini top "Bali Floral
  // Cancun Reversible Bikini Top | Two Piece Swimsuits | TJ Maxx" (read live
  // 2026-11-18), its category in the middle.
  const firstPart = (value) => String(value || '').split(' | ')[0].trim();
  let title = ldName;
  try {
    if (!title) {
      const og = doc.querySelector('meta[property="og:title"]');
      title = og ? firstPart(og.getAttribute('content')) : '';
    }
    // Phase 538 (the store sweep's Stage 2b, fix 1): then the product's name where the store's own entry in
    // siteAdapters.js declares it (productNameSelector, tried in order), before the first <h1>. Amazon's phone page
    // has no JSON-LD, no og:title and no breadcrumb trail, and its first <h1> is the accessibility heading
    // h1#pqv-ingress ("Product summary presents key product information"); the name is in #title. Phase 397 read it
    // there for the product's text; the garment read the heading, so all four of Phase 536's Amazon phone pages named
    // no garment. A host that declares none, or whose declared name is empty, keeps the first <h1>.
    if (!title && typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS) {
      let host = '';
      try { host = new URL(String((loc && loc.href) || '')).hostname; } catch (err) { host = ''; }
      const declared = host && SITE_ADAPTERS[host] && SITE_ADAPTERS[host].productNameSelector;
      if (declared) [].concat(declared).some((selector) => { title = text(doc.querySelector(selector)); return !!title; });
    }
    if (!title) title = text(doc.querySelector('h1'));
    if (!title) title = firstPart(doc.title);
  } catch (err) { /* no title */ }
  // Phase 531: a breadcrumb list counts where its last item is the listing's own name.
  const sameName = (a, b) => _pgGarmentText(a) !== '' && _pgGarmentText(a) === _pgGarmentText(b);
  listTrails.forEach((names) => { if (sameName(names[names.length - 1], title)) crumbs.push(names); });
  const sizeLabels = ((extra && extra.sizeLabels) || []).map(String);
  try {
    const comp = Array.from(doc.querySelectorAll('button, option, label, [role="radio"], [role="option"], li'))
      .map(text).filter((label) => label.length <= 12 && _PG_COMP_SIZE.test(label));
    sizeLabels.push(...new Set(comp));
  } catch (err) { /* no size controls */ }
  let pageTitle = '';
  try { pageTitle = firstPart(doc.title); } catch (err) { /* no document title */ }
  return { href: String((loc && loc.href) || ''), title, pageTitle, crumbs, productTypes, productTags, sizeLabels };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    looksLikeBraProductPage, sellsBandCupSizes, chooseSetBraPieces, hasBraSignal, categoryNamesABra, hasBuySignal, hasGarmentBuySignal, readsAsAddToCartValue, shouldWaitForBuySignal,
    shouldWaitForGarmentBuySignal,
    GATE_BUY_SIGNAL_WAIT_MS, GATE_BUY_SIGNAL_POLL_MS, readsAsListingUnavailable, readsAsSelectedSizeUnavailable,
    hasSizeSelectionControl, sellsOwnSizes, isSizeSelectionText,
    SIZE_SELECTION_SELECTOR_DEPTH,
    // Phase 510 (SU-4): the garment, behind the swimUnderwear flag.
    GARMENTS, GARMENT_REFUSALS, pageGateAnswer, readListingGarment, readGarmentPageInputs,
  };
}
