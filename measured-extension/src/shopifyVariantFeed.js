/**
 * Measured — a Shopify store's own variant list: sold out vs. never made
 *
 * Phase 239, scope item 3l. The page reader (content.js, sizeDataExtractor.js)
 * drops a sold-out size from the grid entirely, so a size the style is never
 * made in and a size that is sold out right now both simply aren't there, and
 * nothing could say which. A Shopify store publishes its own answer for every
 * product at /products/<handle>.js: every variant that exists, each with
 * `available` true or false. A size with no variant at all is never made; a
 * size whose every variant is `available: false` is sold out.
 *
 * WHY A NETWORK REQUEST, AND WHY ONLY THIS ONE. This is the first time the
 * content script asks a server for anything rather than reading the rendered
 * page, so its limits are the design:
 *
 *   - Read-only GET, same origin: the store the shopper is already on, for the
 *     product already on screen. No third party, nothing about the shopper
 *     sent (credentials omitted), nothing written.
 *   - Only on a page that is itself a Shopify storefront (the store's own
 *     `script#shopify-features` marker) and whose URL is a /products/<handle>
 *     page. Every other retailer is never asked.
 *   - Only when the popup asks for a result, once per extraction, never cached.
 *   - Any failure (timeout, a 404 or 429, a page CSP refusing it, JSON that
 *     isn't this product, sizes this project cannot read) gives null, and
 *     null is exactly today's behaviour.
 *
 * Checked before building (2026-09-15): the rendered pages carry availability
 * too, as JSON-LD offers, but not for this product alone. Fleur du Mal's Le
 * Stretch Lace Demi Bra page carries 260 offers for a product with 40
 * variants, so "no offer for 32C" there would not mean "never made". The feed
 * is exact to the handle on every store read.
 *
 * PHASE 338: A SECOND SOURCE FOR THE SAME FACT, AND WHY IT IS NOT THE ONE
 * REFUSED ABOVE. readListingGroupStock() below reads the pairs out of the
 * page's own schema.org ProductGroup instead of the feed. That is not the
 * loose "every offer on the page" read the 2026-09-15 check rejected, and the
 * difference is the whole reason this is safe: content.js's
 * readListingVariants() hands over the variants of the page's ONE
 * ProductGroup, and answers null where there is none or more than one, so a
 * size that is absent really is absent from this listing's own product data.
 * Re-checked against that same Fleur du Mal page on 2026-09-22 before
 * building (see the function's own note).
 *
 * It exists because a store can have the defect this file was built for and
 * still serve no feed. SKIMS is headless: `/products/<handle>.js`, the same
 * path with `.json`, and `/products.json` all answer 404 (Phase 292 checked
 * it, and so did this phase), while every one of its listings carries a
 * ProductGroup naming every size it is made in with that size's own
 * availability. Phase 292 read the 404s and concluded SKIMS publishes no
 * readable list; what it publishes is a list in a different place.
 *
 * Everything downstream is shared and unchanged: both readers return the same
 * `{madePairs, soldOutPairs, variantsPerSize}`, and applyVariantFeedStockPairs()
 * does not know or care which one filled it.
 *
 * Pure and Node-testable apart from nothing: the request itself lives in
 * content.js. Same guarded module pattern as sizeAvailability.js.
 */

var _svfFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
var _svfCupLetters = _svfFitEngine ? _svfFitEngine.CUP_LETTERS : CUP_LETTERS;
var _svfValidBands = _svfFitEngine ? _svfFitEngine.VALID_BANDS : VALID_BANDS;
// Phase 360: the bands below the ladder a body is sized in (fitEngine.js). A
// variant list pairs its band option with a cup option, so a 24 or 26 here is
// a bra band with a cup attached, never a bare number.
var _svfSubLadderBands = _svfFitEngine ? _svfFitEngine.SUB_LADDER_BANDS : SUB_LADDER_BANDS;
var _svfBandRead = (band) => _svfValidBands.includes(band) || _svfSubLadderBands.includes(band);
var _svfCupDisplay = (typeof module !== 'undefined' && module.exports) ? require('./cupDisplay') : null;
// Phase 362: every size label below is read by src/sizeLabelReader.js, which
// the manifest and the popup load before this file.
var _svfLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _svfReadSizeLabel = _svfLabelReader ? _svfLabelReader.readSizeLabel : readSizeLabel;
var _svfOnlySpelling = _svfLabelReader ? _svfLabelReader.sizeLabelOnlySpelling : sizeLabelOnlySpelling;
var _svfReadSelectorLabel = _svfCupDisplay ? _svfCupDisplay.readSelectorLabel : readSelectorLabel;
// Phase 373, Part 2: European band labels, renamed to US sizes before the list
// is read (src/europeanBandLabels.js, which the manifest loads before this file;
// absent from the popup, which reads no list).
var _svfEuropean = (typeof module !== 'undefined' && module.exports) ? require('./europeanBandLabels') : null;
var _svfEuropeanBandRelabels = _svfEuropean ? _svfEuropean.europeanBandRelabels
  : (typeof europeanBandRelabels === 'function' ? europeanBandRelabels : null);
// Phase 358: looked up at call time in the browser, like the reader above's
// cupDisplay.js global, which the manifest loads first.
var _svfIsUnreadLabel = (label, brandEntry) => {
  const test = _svfCupDisplay ? _svfCupDisplay.isUnreadSelectorLabel
    : (typeof isUnreadSelectorLabel === 'function' ? isUnreadSelectorLabel : null);
  return !!(test && test(label, brandEntry));
};

/** How long the request may take before the result goes ahead without it. */
var SHOPIFY_FEED_TIMEOUT_MS = 3000;

/**
 * A variant list this long may be a truncated one. Not observed on any store
 * read; a precaution, because a truncated list would turn "not listed" into a
 * false "never made".
 */
var SHOPIFY_FEED_MAX_TRUSTED_VARIANTS = 249;

var _svfSizeOptionName = /size|band|cup|dimension|taille|größe/i;

/**
 * Phase 283: a half cup, which this project has no representation for at all --
 * CUP_LETTERS has no half steps, so no size it calculates is ever one and no
 * shopper's size can be one. ThirdLove sells them as real, separately stocked
 * sizes (A½ to E½; its 24/7 Classic Uplift Plunge lists nine of them among 60
 * variants), and every one of them used to make the whole list refuse as
 * 'unreadable-sizes', which is why no ThirdLove listing had ever had one read.
 *
 * Skipped, not rounded and not refused. sizeDataExtractor.js's
 * parseCupOnlyToken() already treats a half cup on the page this way, for the
 * same reason and in the same words: rounding one would claim the retailer
 * offers a size it does not. The refusal this exempts exists so that an
 * unreadable size can never become a false "never made", and a half cup cannot,
 * because nothing this project computes can land on it.
 */
function _svfIsHalfCup(value) {
  const text = typeof value === 'string' ? value : '';
  if (/½|1\/2/.test(text)) return true;
  // Phase 362: and a half printed another way ("C.5"), or a range reaching a
  // half ("32C-C½" is caught above; "32C-C.5" here), read by
  // src/sizeLabelReader.js.
  const read = _svfReadSizeLabel(text);
  return !!(read.cupHalf || read.cupAlsoHalf || (read.cupRangeHalf && read.cupRangeHalf.some(Boolean)));
}

/**
 * The product handle from a Shopify product URL path, or null.
 * "/products/lacy-muse-bra-peacock", "/collections/bras/products/x" and a
 * market prefix ("/en-us/products/x") all name one.
 *
 * @param {string} pathname
 * @returns {string|null}
 */
function shopifyProductHandle(pathname) {
  const match = /\/products\/([^/?#]+)\/?$/.exec(typeof pathname === 'string' ? pathname : '');
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch (err) {
    return null;
  }
}

/**
 * Whether this page is a Shopify storefront, from signals content.js reads off
 * the page. `script#shopify-features` is the storefront's own JSON block,
 * present on all four stores read and absent on Old Navy (2026-09-15).
 *
 * @param {{shopifyFeaturesScript:boolean}|null} signals
 * @returns {boolean}
 */
function isShopifyStorefront(signals) {
  return !!(signals && signals.shopifyFeaturesScript === true);
}

/**
 * The same-origin path of a product's variant list.
 *
 * @param {string} handle
 * @returns {string}
 */
function shopifyFeedPath(handle) {
  return `/products/${encodeURIComponent(handle)}.js`;
}

function _svfReadCup(value, brandEntry) {
  const read = _svfReadSelectorLabel(value, brandEntry);
  return _svfCupLetters.includes(read) ? read : null;
}

// Phase 364: a cup group the brand declares (Brooks's AB, CD, DDE, FFF), as this
// project's cups, or null. Looked up at call time in the browser, like the
// reader above.
var _svfReadCupGroup = (label, brandEntry) => {
  const read = _svfCupDisplay ? _svfCupDisplay.readSelectorCupGroup
    : (typeof readSelectorCupGroup === 'function' ? readSelectorCupGroup : null);
  return read ? read(label, brandEntry) : null;
};

function _svfReadBandCup(value, brandEntry) {
  const renamed = _svfReadSelectorLabel(value, brandEntry);
  // Phase 362: one band and one cup, read by src/sizeLabelReader.js; a space
  // between them was always allowed here ("30 A", SKIMS).
  const read = _svfReadSizeLabel(typeof renamed === 'string' ? renamed : '');
  if (read.system !== 'band_cup' || !_svfOnlySpelling(read) || read.cupFirst || read.cupJoin || read.cupHalf || read.cupRange
    || read.labelSystem || read.alsoSize) return null;
  return (_svfBandRead(read.band) && _svfCupLetters.includes(read.cup)) ? `${read.band}${read.cup}` : null;
}

/**
 * Phase 363, Part 3: a half cup, read at last, as "32DD½": the band, the whole
 * cup below the half in this project's letters (through the brand's own cup
 * letters, so ThirdLove's E½ is our DD½), and "½". Null for anything that is not
 * one band and one half cup, or whose cup does not read.
 *
 * @param {string} bandValue - the band, or the whole combined label
 * @param {string|null} cupValue - the cup, or null for a combined label
 * @param {object|null} brandEntry
 * @returns {string|null}
 */
function _svfReadHalfPair(bandValue, cupValue, brandEntry) {
  const read = _svfReadSizeLabel(String(cupValue == null ? bandValue : cupValue));
  if (!read.cupHalf || read.cupAlso || read.cupRange || read.labelSystem || read.alsoSize) return null;
  let band = read.band;
  if (cupValue != null) {
    if (read.system !== 'cup' || !_svfIsBandValue(String(bandValue))) return null;
    band = Number(String(bandValue).trim());
  } else if (read.system !== 'band_cup' || !_svfBandRead(band)) return null;
  const cup = _svfReadCup(read.cup, brandEntry);
  return cup ? `${band}${cup}½` : null;
}

// Phase 362: a band option's value, two digits and nothing else, read by
// src/sizeLabelReader.js.
function _svfIsBandValue(value) {
  const read = _svfReadSizeLabel(value);
  return read.system === 'number' && !read.noise.length && !read.also && /^\d{2}$/.test(read.text) && _svfBandRead(read.number);
}

/**
 * What one option of the product is: 'band', 'cup', 'bandCup' (a combined
 * "34B"), 'other' (a colour), or 'unreadable' (named or shaped like a size,
 * but not every value reads as one of this project's sizes).
 */
function _svfClassifyOption(option, brandEntry) {
  const all = (option && Array.isArray(option.values)) ? option.values.map((v) => String(v).trim().toUpperCase()) : [];
  // Phase 283: half cups are neither read nor held against the option. An
  // option of nothing but half cups keeps its empty reading below.
  const values = all.filter((v) => !_svfIsHalfCup(v));
  if (!values.length) return { kind: 'unreadable', values };
  if (values.every(_svfIsBandValue)) return { kind: 'band', values };
  if (values.every((v) => _svfReadBandCup(v, brandEntry))) return { kind: 'bandCup', values };
  if (values.every((v) => _svfReadCup(v, brandEntry))) return { kind: 'cup', values };
  // Two digits and letters ("30E", "75B") or a bare EU band ("110"). Not a
  // colour code with a name: Leonisa's colours read "802 Nude" (2026-09-15).
  const sizeShaped = values.some((v) => /^\d{2}\s?[A-Z]{0,4}$/.test(v) || /^\d{2,3}$/.test(v));
  const sizeNamed = _svfSizeOptionName.test(String((option && option.name) || ''));
  return { kind: (sizeShaped || sizeNamed) ? 'unreadable' : 'other', values };
}

/**
 * Reads a Shopify /products/<handle>.js response into the two facts this
 * phase needs, in this project's letters.
 *
 * Refuses (ok:false with a reason) rather than guessing whenever a single size
 * on the product cannot be read: one unread size could be the shopper's, and
 * then "never made" would be false.
 *
 * @param {object} json - the parsed response
 * @param {string} handle - the handle the page URL names
 * @param {object|null} brandEntry - brands.json entry, for the brand's own cup letters
 * @returns {{ok:true, handle:string, variantCount:number, variantsPerSize:number, madePairs:string[], soldOutPairs:string[]}
 *   | {ok:false, reason:string}}
 */
function readShopifyVariantFeed(json, handle, brandEntry) {
  if (!json || typeof json !== 'object') return { ok: false, reason: 'not-json-object' };
  if (!handle || json.handle !== handle) return { ok: false, reason: 'handle-mismatch' };
  // Phase 373, Part 2: a list printing European band labels (House of Silk's
  // "70B", Naturana's Size "75" beside its Cup row) is read as the US sizes
  // they are, through the same published source the page's options are
  // (src/europeanBandLabels.js); a value no source converts is left as printed,
  // and the list is refused as unreadable, as before.
  if (_svfEuropeanBandRelabels && Array.isArray(json.options) && Array.isArray(json.variants)) {
    const eu = _svfEuropeanBandRelabels(json.options.flatMap((o) => (o && Array.isArray(o.values) ? o.values : [])).map(String), brandEntry);
    if (eu && Object.keys(eu.renamed).length) {
      // Phase 427: a label the brand declares its own mislabel (Livy's "34B"
      // among its French sizes) is never its look-alike US size: a list holding
      // one is refused as unreadable, and the page's own options are read.
      if ((eu.strays || []).length) return { ok: false, reason: 'unreadable-sizes' };
      const map = (v) => (Object.prototype.hasOwnProperty.call(eu.renamed, String(v)) ? eu.renamed[String(v)] : v);
      json = {
        ...json,
        options: json.options.map((o) => (o && Array.isArray(o.values) ? { ...o, values: o.values.map(map) } : o)),
        variants: json.variants.map((v) => (v && Array.isArray(v.options) ? { ...v, options: v.options.map(map) } : v)),
      };
    }
  }
  const variants = Array.isArray(json.variants) ? json.variants : [];
  if (!variants.length) return { ok: false, reason: 'no-variants' };
  if (variants.length > SHOPIFY_FEED_MAX_TRUSTED_VARIANTS) return { ok: false, reason: 'variant-list-may-be-truncated' };
  const options = Array.isArray(json.options) ? json.options : [];
  if (!options.length) return { ok: false, reason: 'no-options' };

  const kinds = options.map((option) => _svfClassifyOption(option, brandEntry).kind);
  if (kinds.includes('unreadable')) return { ok: false, reason: 'unreadable-sizes' };
  const bandAt = kinds.indexOf('band');
  const cupAt = kinds.indexOf('cup');
  const bandCupAt = kinds.indexOf('bandCup');
  const count = (kind) => kinds.filter((k) => k === kind).length;
  const split = count('band') === 1 && count('cup') === 1 && count('bandCup') === 0;
  const combined = count('bandCup') === 1 && count('band') === 0 && count('cup') === 0;
  if (!split && !combined) return { ok: false, reason: 'no-band-cup-options' };

  const byPair = new Map();
  const byHalfPair = new Map();
  for (const variant of variants) {
    const values = (variant && Array.isArray(variant.options)) ? variant.options : null;
    if (!values || values.length !== options.length) return { ok: false, reason: 'variant-options-mismatch' };
    if (typeof variant.available !== 'boolean') return { ok: false, reason: 'no-availability' };
    const upper = values.map((v) => String(v).trim().toUpperCase());
    if (upper.some(_svfIsHalfCup)) {
      // Phase 283: a half cup is never rounded into a whole one. Phase 363:
      // it is read as itself instead, beside the whole cups, where it reads.
      const half = combined ? _svfReadHalfPair(upper[bandCupAt], null, brandEntry) : _svfReadHalfPair(upper[bandAt], upper[cupAt], brandEntry);
      if (half) {
        if (!byHalfPair.has(half)) byHalfPair.set(half, []);
        byHalfPair.get(half).push(variant.available);
      }
      continue;
    }
    const pair = combined
      ? _svfReadBandCup(upper[bandCupAt], brandEntry)
      : (() => {
        const cup = _svfReadCup(upper[cupAt], brandEntry);
        return cup ? `${Number(upper[bandAt])}${cup}` : null;
      })();
    if (!pair) return { ok: false, reason: 'unreadable-sizes' };
    if (!byPair.has(pair)) byPair.set(pair, []);
    byPair.get(pair).push(variant.available);
  }

  if (!byPair.size) return { ok: false, reason: 'no-whole-cup-sizes' };
  const madePairs = [...byPair.keys()].sort();
  // Sold out in every colour it is made in. A size in stock in some other
  // colour is not listed here, because the page may be showing that colour.
  const soldOutPairs = madePairs.filter((pair) => byPair.get(pair).every((available) => available === false));
  // Phase 258: the most variants any one size has. 1 means one colour, so a
  // size's availability here is its availability in the colour on screen.
  const variantsPerSize = Math.max(...madePairs.map((pair) => byPair.get(pair).length));
  return { ok: true, handle, variantCount: variants.length, variantsPerSize, madePairs, soldOutPairs, ..._svfHalfPairFacts(byHalfPair) };
}

/**
 * Phase 366, Part 2: the listing's in-stock band/cup sizes in each of its other
 * colours, from the same /products/<handle>.js answer, for the popup to say
 * "34G isn't available in Black. It's in stock in Nude and Navy."
 *
 * Only where the page itself says which colour is on screen, and the answer
 * agrees:
 *   - `variantId` is the variant the page's address names (?variant=), and it
 *     is one of this product's variants;
 *   - the product has exactly one colour option (named colour, color or shade)
 *     and every other option is band/cup;
 *   - `pageColour`, the colour the page's own control shows chosen, is that
 *     variant's colour. A theme that leaves an old ?variant= in the address
 *     when another colour is picked is refused rather than trusted.
 * Each other colour is read by readShopifyVariantFeed() over its own variants,
 * so its sizes are read exactly as the colour on screen's are, in this
 * project's letters, and in stock means made and not sold out in that colour.
 *
 * Phase 446 (Dan's yes to group D of Phase 445): where the address names no
 * variant, the colour on screen may come from the page's one chosen colour
 * swatch alone, when the record names that colour (Bare Necessities: its Cafe
 * swatch radio checked, no ?variant=, its record giving Cafe's stock per
 * size). Anything that disagrees still refuses: no swatch or two chosen
 * (`pageColour` null, readChosenColourOnPage()), a swatch the record doesn't
 * name, or a ?variant= naming another colour than the swatch.
 *
 * `shownStock` is the colour on screen's own sizes, read as every other
 * colour's are (made, and sold out in that colour), for the split rows' stock
 * pairs (content.js); null where that colour's variants don't read.
 *
 * @param {object} json - the parsed /products/<handle>.js answer
 * @param {string} handle
 * @param {object|null} brandEntry
 * @param {string|null} variantId - from the address
 * @param {string|null} pageColour - the colour the page shows chosen
 * @returns {{ok:true, shown:string, by:('address'|'swatch'), colours:Array<{colour:string, pairs:string[]}>,
 *   shownStock:({madePairs:string[], soldOutPairs:string[], variantsPerSize:number}|null)}|{ok:false, reason:string}}
 */
function readShopifyColourStock(json, handle, brandEntry, variantId, pageColour) {
  if (!json || typeof json !== 'object' || json.handle !== handle) return { ok: false, reason: 'handle-mismatch' };
  const variants = Array.isArray(json.variants) ? json.variants : [];
  const options = Array.isArray(json.options) ? json.options : [];
  const colourAt = options.map((o, i) => (/^(colou?r|shade)$/i.test(String((o && o.name) || '').trim()) ? i : -1)).filter((i) => i !== -1);
  const chosen = typeof pageColour === 'string' ? pageColour.trim() : '';
  let shown = '';
  let by = 'address';
  if (variantId) {
    const variant = variants.find((v) => v && String(v.id) === String(variantId));
    if (!variant || !Array.isArray(variant.options)) return { ok: false, reason: 'variant-not-in-the-product' };
    if (colourAt.length !== 1) return { ok: false, reason: 'no-single-colour-option' };
    shown = String(variant.options[colourAt[0]] || '').trim();
    if (!shown || !chosen || chosen.toLowerCase() !== shown.toLowerCase()) {
      return { ok: false, reason: "the page's chosen colour does not confirm the address's variant" };
    }
  } else {
    if (!chosen) return { ok: false, reason: 'no-variant-in-the-address-and-no-one-chosen-colour' };
    if (colourAt.length !== 1) return { ok: false, reason: 'no-single-colour-option' };
    const named = variants.find((v) => v && Array.isArray(v.options) && String(v.options[colourAt[0]] || '').trim().toLowerCase() === chosen.toLowerCase());
    if (!named) return { ok: false, reason: "the page's chosen colour is not one the product's record names" };
    shown = String(named.options[colourAt[0]]).trim();
    by = 'swatch';
  }
  const at = colourAt[0];
  const ofColour = (colour) => variants.filter((v) => String((v && v.options && v.options[at]) || '').trim().toLowerCase() === colour.toLowerCase());
  const colours = [];
  const values = [...new Set(variants.map((v) => String((v && v.options && v.options[at]) || '').trim()).filter(Boolean))];
  for (const colour of values) {
    if (colour.toLowerCase() === shown.toLowerCase()) continue;
    const read = readShopifyVariantFeed({ ...json, variants: ofColour(colour) }, handle, brandEntry);
    if (!read.ok) return { ok: false, reason: `another colour could not be read: ${read.reason}` };
    colours.push({ colour, pairs: read.madePairs.filter((pair) => !read.soldOutPairs.includes(pair)) });
  }
  const own = readShopifyVariantFeed({ ...json, variants: ofColour(shown) }, handle, brandEntry);
  const shownStock = own.ok ? { madePairs: own.madePairs, soldOutPairs: own.soldOutPairs, variantsPerSize: own.variantsPerSize } : null;
  return { ok: true, shown, by, colours, shownStock };
}

/**
 * Phase 363, Part 3: the half cups a list makes and which are sold out, in the
 * shape madePairs and soldOutPairs take, and only where it lists any, so every
 * other list reads exactly as before. `halfVariantsPerSize` is their own count,
 * 1 when each is one colour, the same test whole cups pass for stock.
 */
function _svfHalfPairFacts(byHalfPair) {
  if (!byHalfPair.size) return {};
  const madeHalfPairs = [...byHalfPair.keys()].sort();
  return {
    madeHalfPairs,
    soldOutHalfPairs: madeHalfPairs.filter((pair) => byHalfPair.get(pair).every((available) => available === false)),
    halfVariantsPerSize: Math.max(...madeHalfPairs.map((pair) => byHalfPair.get(pair).length)),
  };
}

/**
 * Phase 338: the same two facts, read from the listing's own schema.org
 * ProductGroup rather than from a feed the store may not serve.
 *
 * `variants` is content.js's readListingVariants().variants, already narrowed
 * to the page's ONE ProductGroup, with an `available` boolean taken from each
 * variant's `offers.availability`. A size with no variant is never made; a
 * size whose every variant is unavailable is sold out. That is the same rule
 * readShopifyVariantFeed() applies above, on the same shape, so the two are
 * interchangeable to applyVariantFeedStockPairs().
 *
 * WHY THE 2026-09-15 REFUSAL OF PAGE JSON-LD DOES NOT APPLY, checked rather
 * than argued. The refusal was of the page's offers at large: Fleur du Mal's
 * Le Stretch Lace Demi Bra carries far more offers than the product has
 * variants, so absence there means nothing. Re-read live 2026-09-22, that page
 * carries no single ProductGroup of its own, so readListingVariants() returns
 * null for it and this reader is never reached. The listings it IS reached on
 * are the ones whose product data names one product's variants and nothing
 * else.
 *
 * Refuses, like the feed reader, whenever a single size cannot be read: one
 * unread size could be the shopper's, and then "never made" would be false.
 *
 * @param {Array<{size:string, available:boolean}>|null} variants
 * @param {object|null} brandEntry - for the brand's own cup letters
 * @returns {{ok:true, variantCount:number, variantsPerSize:number, madePairs:string[], soldOutPairs:string[]}
 *   | {ok:false, reason:string}}
 */
function readListingGroupStock(variants, brandEntry) {
  if (!Array.isArray(variants) || !variants.length) return { ok: false, reason: 'no-variants' };
  if (variants.length > SHOPIFY_FEED_MAX_TRUSTED_VARIANTS) return { ok: false, reason: 'variant-list-may-be-truncated' };

  const byPair = new Map();
  const byHalfPair = new Map();
  for (const variant of variants) {
    if (!variant || typeof variant !== 'object') return { ok: false, reason: 'variant-options-mismatch' };
    // "32 F" and "32F" are the same size: the ProductGroup spaces them, the
    // selector does not, and no parser below reads the spaced form.
    const label = String(variant.size == null ? '' : variant.size).trim().toUpperCase().replace(/\s+/g, '');
    if (!label) return { ok: false, reason: 'unreadable-sizes' };
    if (_svfIsHalfCup(label)) {
      // Phase 283: never rounded. Phase 363: read as itself, where it reads.
      const half = typeof variant.available === 'boolean' ? _svfReadHalfPair(label, null, brandEntry) : null;
      if (half) {
        if (!byHalfPair.has(half)) byHalfPair.set(half, []);
        byHalfPair.get(half).push(variant.available);
      }
      continue;
    }
    if (typeof variant.available !== 'boolean') return { ok: false, reason: 'no-availability' };
    const pair = _svfReadBandCup(label, brandEntry);
    if (!pair) return { ok: false, reason: 'unreadable-sizes' };
    if (!byPair.has(pair)) byPair.set(pair, []);
    byPair.get(pair).push(variant.available);
  }

  if (!byPair.size) return { ok: false, reason: 'no-whole-cup-sizes' };
  const madePairs = [...byPair.keys()].sort();
  const soldOutPairs = madePairs.filter((pair) => byPair.get(pair).every((available) => available === false));
  const variantsPerSize = Math.max(...madePairs.map((pair) => byPair.get(pair).length));
  return { ok: true, variantCount: variants.length, variantsPerSize, madePairs, soldOutPairs, ..._svfHalfPairFacts(byHalfPair) };
}

/**
 * Phase 358: the in-stock pairs, from the store's own answer to choosing each
 * band, on a host that declares it (siteAdapters.js `bandVariationStockPairs`,
 * Brooks only).
 *
 * Brooks runs on Salesforce Commerce Cloud: no feed, no ProductGroup, and a
 * split band and cup row whose marks cannot state combinations. Read live
 * 2026-09-23 on the sale Underwire Sports Bra (350078, Black): the rows mark
 * bands 34 and 40 and cup D in stock, and the store's own variation endpoint
 * has exactly one size in stock, 34D. Nothing at band 40 is orderable, so the
 * rows read as independent would claim 40D. On the Convertible 2.0 (350089)
 * every band and cup is marked in stock and 32F is not.
 *
 * Each band button carries the request the page itself sends when that band
 * is chosen (`data-url`, Product-Variation, colour included). Its answer lists
 * the cup attribute's values, each `selectable` or not given that band, and
 * `selectable` is the store's own "orderable in the colour on screen": on both
 * listings it matched the endpoint read one size at a time, size for size (1
 * of 45 on the Underwire, 29 of 30 on the Convertible). content.js sends the
 * requests; this reads the answers.
 *
 * Only in-stock pairs, and deliberately not the variantFeed's two facts. A cup
 * that is not selectable may be sold out or never made, and nothing here says
 * which, so this never feeds "not made" or "sold out" copy. A letter this
 * project cannot read (Brooks's E, F and FF) is skipped rather than refusing
 * the whole list: the pairs only ever narrow the band and cup candidates the
 * page's own rows gave, and an unread cup is never one of those.
 *
 * Refuses (ok:false) whenever an answer is not plainly about its band: no JSON,
 * the band not the one selected, or a cup value with no `selectable` flag.
 *
 * @param {Array<{band:string, json:object}>} answers - one per band button
 * @param {{bandAttribute:string, cupAttribute:string}} attributes - the variation attribute ids
 * @param {object|null} brandEntry - for the brand's own cup letters
 * @returns {{ok:true, bandsRead:number, inStockPairs:string[]} | {ok:false, reason:string}}
 */
function readBandVariationStock(answers, attributes, brandEntry) {
  if (!Array.isArray(answers) || !answers.length) return { ok: false, reason: 'no-answers' };
  const bandId = attributes && attributes.bandAttribute;
  const cupId = attributes && attributes.cupAttribute;
  if (!bandId || !cupId) return { ok: false, reason: 'no-attribute-ids' };
  const pairs = new Set();
  for (const answer of answers) {
    const read = _svfBandCupAttributes(answer && answer.json, bandId, cupId);
    if (!read.ok) return read;
    // PHASE 360: an answer is to choosing one band (the cups it lists are that
    // band's), or to choosing one cup (the bands it lists are that cup's).
    const byCup = answer.cup != null && answer.band == null;
    const chosen = String(byCup ? answer.cup : (answer.band == null ? '' : answer.band)).trim();
    const chosenAttribute = byCup ? read.cup : read.band;
    const listedAttribute = byCup ? read.band : read.cup;
    const selected = chosenAttribute.values.filter((value) => value && value.selected === true).map((value) => String(value.value).trim());
    if (selected.length !== 1 || selected[0] !== chosen) return { ok: false, reason: byCup ? 'cup-not-selected' : 'band-not-selected' };
    for (const value of listedAttribute.values) {
      if (!value || typeof value.selectable !== 'boolean') return { ok: false, reason: 'no-availability' };
      const listed = String(value.value == null ? '' : value.value).trim().toUpperCase();
      if (!value.selectable || !listed) continue;
      const band = byCup ? listed : chosen;
      const cup = (byCup ? chosen : listed).toUpperCase();
      if (_svfIsHalfCup(cup)) continue;
      // Phase 364: a cup group is in stock as both of its cups.
      const group = _svfReadCupGroup(cup, brandEntry);
      if (group) {
        group.forEach((member) => { const pair = _svfReadBandCup(`${band}${member}`, null); if (pair) pairs.add(pair); });
        continue;
      }
      // A letter the brand declares this project cannot read (Brooks's G,
      // Phase 356) reads as a plain G here, so it is left out by name.
      if (_svfIsUnreadLabel(cup, brandEntry)) continue;
      const pair = _svfReadBandCup(`${band}${cup}`, brandEntry);
      if (pair) pairs.add(pair);
    }
  }
  return { ok: true, bandsRead: answers.length, inStockPairs: [...pairs].sort() };
}

function _svfBandCupAttributes(json, bandId, cupId) {
  const product = json && json.product;
  const variationAttributes = product && Array.isArray(product.variationAttributes) ? product.variationAttributes : null;
  if (!variationAttributes) return { ok: false, reason: 'not-a-variation-answer' };
  const band = variationAttributes.find((attribute) => attribute && attribute.id === bandId);
  const cup = variationAttributes.find((attribute) => attribute && attribute.id === cupId);
  if (!band || !cup || !Array.isArray(band.values) || !Array.isArray(cup.values)) return { ok: false, reason: 'no-band-cup-attributes' };
  return { ok: true, band, cup };
}

/**
 * Phase 360: does the page mark in stock a cup letter this project cannot read
 * (Phase 353's grid.cupRow, e.g. Brooks's E, F, FF, G)? Then an empty answer
 * from the store means nothing READABLE is in stock, not nothing in stock, and
 * content.js does not send it as `emptyIsAnswer`.
 *
 * @param {object|null} grid
 * @returns {boolean}
 */
function gridMarksUnreadCupInStock(grid) {
  return !!(grid && Array.isArray(grid.cupRow) && grid.cupRow.some((entry) => entry && entry.printed && !entry.ours && entry.inStock));
}

/**
 * Phase 360: this project's letter for a cup option as the page prints it, or
 * null where it does not read (a half cup, a letter the brand declares
 * unreadable, like Brooks's E, F, FF and G, or no cup at all). content.js asks
 * per cup only for cups that read: a pair in any other letter is skipped by
 * readBandVariationStock() either way.
 *
 * @param {string} value - the option as printed
 * @param {object|null} brandEntry
 * @returns {string|null}
 */
function readableSelectorCup(value, brandEntry) {
  const cup = String(value == null ? '' : value).trim().toUpperCase();
  if (!cup || _svfIsHalfCup(cup)) return null;
  // Phase 364: a cup group reads as its first cup here, which is all a caller
  // asking "is this option readable" needs.
  const group = _svfReadCupGroup(cup, brandEntry);
  if (group) return group[0];
  if (_svfIsUnreadLabel(cup, brandEntry)) return null;
  return _svfReadCup(cup, brandEntry);
}

/**
 * Phase 360: the in-stock band and cup pairs a page's own product data names,
 * for the colour on screen, on a host that declares it (siteAdapters.js
 * `listingStockPairsJson`, CUUP's wired bras only).
 *
 * CUUP's wired Plunge - Mesh marks no sold-out size, so its rows read every
 * band with every cup in stock (Phase 358). Its product JSON
 * (`input[name="optimizedBase"]`, `mapping.allAttributesKeyData`) keys every
 * orderable size as "colour|band|cup", each with a `priceKey` whose second
 * field is its stock status. Read live 2026-09-26 in Taupe: 62 of the 88 band
 * and cup combinations, exactly the 62 CUUP's own per-band answer called
 * selectable, and none of 34B, 36B, 40A, 40H, 42A, 42B, 42G, 42H or 50F. The
 * JSON keeps the colour the page loaded with, so content.js passes the colour
 * the page SHOWS, from its selected swatch.
 *
 * In stock means status IN_STOCK and not back-ordered. A colour the data names
 * with no size in stock answers an empty list; a colour it does not name at all
 * refuses.
 *
 * @param {object} records - the keyed object
 * @param {string} colour - the selected swatch's value
 * @param {string[]} knownColours - the colours the product data names
 * @param {object|null} brandEntry - for the brand's own cup letters
 * @returns {{ok:true, inStockPairs:string[], variantCount:number}|{ok:false, reason:string}}
 */
/**
 * Phase 364, Part 2: a listing sold in sizes that each cover a band and a cup
 * group, whose own product data maps every band and cup to the size it sells,
 * with that size's stock, on a host that declares it (siteAdapters.js
 * `listedSizesJson`, CUUP's wireless bras). Read live 2026-09-26 on The
 * Wireless Plunge - Mesh (1088077): `sizeSelectorAllAttributesKeyData` keys
 * "colour|band|cup" to {size: "SA-C", braBandSize: "32", braCupSize: "C",
 * availabilityStatus: "IN_STOCK"}, and its "This size fits 32C / 34A / 34B"
 * says the same. It is the listing's own cup-group table, CUUP's letters, and
 * cell for cell the grid brands.json records (cuup._wireless_alpha_chart...).
 *
 * The colour on screen only. A size is in stock where its records say so. The
 * cups are kept as printed; popup.js reads them through CUUP's own letters.
 * Refuses (ok:false) a key or record of another shape.
 *
 * @param {object} records - keyed "colour|band|cup"
 * @param {string} colour - the colour on screen
 * @param {string[]} knownColours - the colours the product data names
 * @param {{size:string, band:string, cup:string, stock:string, inStock:string}} fields
 * @returns {{ok:true, listedSizes:object, offeredLabels:string[], availableLabels:string[]}|{ok:false, reason:string}}
 */
function readKeyedListedSizes(records, colour, knownColours, fields) {
  if (!records || typeof records !== 'object') return { ok: false, reason: 'no-records' };
  if (typeof colour !== 'string' || !colour) return { ok: false, reason: 'no-colour-on-screen' };
  if (!Array.isArray(knownColours) || !knownColours.includes(colour)) return { ok: false, reason: 'colour-not-in-the-product-data' };
  const f = fields || {};
  const listedSizes = {};
  const inStock = new Set();
  for (const [key, record] of Object.entries(records)) {
    const parts = key.split('|');
    if (parts.length !== 3) return { ok: false, reason: 'unexpected-key' };
    if (parts[0] !== colour) continue;
    const size = record && typeof record[f.size] === 'string' ? record[f.size].trim().toUpperCase() : '';
    const band = Number(record && record[f.band]);
    const cup = String((record && record[f.cup]) || '').trim().toUpperCase();
    if (!size || !Number.isFinite(band) || !cup || String(band) !== parts[1].trim() || cup !== parts[2].trim().toUpperCase()) return { ok: false, reason: 'unexpected-record' };
    if (typeof record[f.stock] !== 'string') return { ok: false, reason: 'no-availability' };
    (listedSizes[size] = listedSizes[size] || []).push({ band, cup });
    if (record[f.stock] === f.inStock) inStock.add(size);
  }
  const offeredLabels = Object.keys(listedSizes);
  if (!offeredLabels.length) return { ok: false, reason: 'no-sizes-for-the-colour' };
  return { ok: true, listedSizes, offeredLabels, availableLabels: offeredLabels.filter((size) => inStock.has(size)) };
}

function readKeyedVariantStock(records, colour, knownColours, brandEntry) {
  if (!records || typeof records !== 'object') return { ok: false, reason: 'no-records' };
  if (typeof colour !== 'string' || !colour) return { ok: false, reason: 'no-colour-on-screen' };
  if (!Array.isArray(knownColours) || !knownColours.includes(colour)) return { ok: false, reason: 'colour-not-in-the-product-data' };
  const pairs = new Set();
  let variantCount = 0;
  for (const [key, record] of Object.entries(records)) {
    const parts = key.split('|');
    if (parts.length !== 3) return { ok: false, reason: 'unexpected-key' };
    if (parts[0] !== colour) continue;
    variantCount += 1;
    if (!record || typeof record.priceKey !== 'string') return { ok: false, reason: 'no-availability' };
    if (record.priceKey.split('|')[1] !== 'IN_STOCK' || record.isBackOrdered === true) continue;
    const cup = parts[2].trim().toUpperCase();
    if (_svfIsHalfCup(cup) || _svfIsUnreadLabel(cup, brandEntry)) continue;
    const pair = _svfReadBandCup(`${parts[1].trim()}${cup}`, brandEntry);
    if (pair) pairs.add(pair);
  }
  return { ok: true, inStockPairs: [...pairs].sort(), variantCount };
}

/**
 * Phase 446 (Phase 445's group F): the stock per band and cup that the Wacoal
 * Europe stores (Fantasie, Freya, Elomi) print in their product page for the
 * product on screen, one colour per page:
 *   ACC.productAvailableSizes = {"backSizes":[...],"cupSizes":[...],
 *     "sizesGroupedByBackSize":{"34":{"DD":{"stockLevelStatus":"inStock","stockLevel":2,
 *     "productCode":"FL4510BLK34DD"}, ...}, ...}}
 * (some pages write `const sizesAvailability = {...}`, the same shape). Read
 * live 2026-10-19: Fantasie's Smoothing Moulded T-Shirt Bra (fl4510blk) prints
 * six copies, four in the US letters its rows show (C to K) and two in UK
 * letters (E, F, FF, GG), all for FL4510BLK; Freya's Idol (aa1050blk) one. A
 * size the object leaves out is not made in that colour.
 *
 * A copy is read only where every product code it holds is the page's own
 * (`pageCode`, from the address's /p/<code>/) and every cup letter it prints
 * reads in the lettering the page's rows are read in (`brandEntry`, the entry
 * the size toggle chose): a UK copy beside US rows is never read as US letters.
 * The copies read must agree size for size, or nothing is read. In stock:
 * "inStock" or "lowStock" with a stock level above 0.
 *
 * @param {string[]} texts - the page's inline script texts
 * @param {string} pageCode - the product code the page's address names
 * @param {object|null} brandEntry
 * @returns {{ok:true, madePairs:string[], inStockPairs:string[], copies:number}|{ok:false, reason:string}}
 */
function readAvailableSizesScripts(texts, pageCode, brandEntry) {
  const code = String(pageCode || '').trim().toUpperCase();
  if (!code) return { ok: false, reason: 'no-product-code-in-the-address' };
  const objects = [];
  (texts || []).forEach((text) => {
    const source = String(text || '');
    const marker = /(?:ACC\.productAvailableSizes|const\s+sizesAvailability)\s*=\s*\{/g;
    let m;
    while ((m = marker.exec(source))) {
      const start = m.index + m[0].length - 1;
      let depth = 0;
      let inString = false;
      let end = -1;
      for (let i = start; i < source.length; i += 1) {
        const ch = source[i];
        if (inString) { if (ch === '\\') i += 1; else if (ch === '"') inString = false; continue; }
        if (ch === '"') inString = true;
        else if (ch === '{') depth += 1;
        else if (ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
      }
      if (end === -1) continue;
      try { objects.push(JSON.parse(source.slice(start, end + 1))); } catch (err) { /* not JSON: not read */ }
    }
  });
  if (!objects.length) return { ok: false, reason: 'no-available-sizes-on-the-page' };
  const reads = [];
  for (const data of objects) {
    const grouped = data && data.sizesGroupedByBackSize;
    if (!grouped || typeof grouped !== 'object' || !Array.isArray(data.cupSizes)) continue;
    const cells = [];
    Object.keys(grouped).forEach((band) => Object.keys(grouped[band] || {}).forEach((cup) => cells.push({ band, cup, v: grouped[band][cup] || {} })));
    if (!cells.length || cells.some((c) => !String(c.v.productCode || '').toUpperCase().startsWith(code))) continue;
    // A cup the lettering declares unread (Elomi's KK, L, LL) is left out, as its
    // row leaves it out, and so is a single letter past the ladder's last, O
    // (Elomi's US run goes on to P, Q and R: no lettering reads them as a smaller
    // cup); any other letter that doesn't read refuses the copy.
    const unread = (cup) => _svfIsUnreadLabel(String(cup).trim().toUpperCase(), brandEntry) || /^[P-Z]$/.test(String(cup).trim().toUpperCase());
    if (data.cupSizes.some((cup) => !unread(cup) && !_svfReadCup(String(cup).trim().toUpperCase(), brandEntry))) continue;
    const made = new Set();
    const inStock = new Set();
    let unreadable = false;
    cells.forEach((c) => {
      if (unread(c.cup)) return;
      const pair = _svfReadBandCup(`${String(c.band).trim()}${String(c.cup).trim().toUpperCase()}`, brandEntry);
      if (!pair) { unreadable = true; return; }
      made.add(pair);
      if (/^(inStock|lowStock)$/.test(String(c.v.stockLevelStatus || '')) && !(Number(c.v.stockLevel) <= 0)) inStock.add(pair);
    });
    if (unreadable) continue;
    reads.push({ madePairs: [...made].sort(), inStockPairs: [...inStock].sort() });
  }
  if (!reads.length) return { ok: false, reason: 'no-copy-for-this-product-in-the-letters-shown' };
  const key = (r) => `${r.madePairs.join(',')}|${r.inStockPairs.join(',')}`;
  if (reads.some((r) => key(r) !== key(reads[0]))) return { ok: false, reason: 'copies-disagree' };
  return { ok: true, madePairs: reads[0].madePairs, inStockPairs: reads[0].inStockPairs, copies: reads.length };
}

/**
 * Phase 446 (Phase 445's group E, Soma): the product record Soma's page carries
 * in its own data (Next.js, `self.__next_f`), read live 2026-10-19 on the
 * Wireless Unlined Full Coverage Bra (570148820): `optionDefs`, each option with
 * its `id`, `type` ("Color", "Band Size", "Cup Size", "Size") and `label`, and
 * `skus`, each naming its options by those ids with its `inventory`
 * ({inStock:true|false}, or none at all). For the colour on screen (Red My
 * Mind, its radio checked) the page's own rows disable exactly the band and the
 * cups with no SKU in stock (32; A, B, H), the SKUs with no inventory among
 * them, so a SKU is in stock only where its inventory says inStock.
 *
 * @param {object} product - the record (optionDefs, skus)
 * @param {string} colour - the colour on screen, as its radio's value names it
 * @param {object|null} brandEntry
 * @returns {{ok:true, madePairs:string[], inStockPairs:string[], variantCount:number}|{ok:false, reason:string}}
 */
function readOptionDefsSkuStock(product, colour, brandEntry) {
  if (!product || !Array.isArray(product.optionDefs) || !Array.isArray(product.skus)) return { ok: false, reason: 'no-records' };
  if (typeof colour !== 'string' || !colour.trim()) return { ok: false, reason: 'no-colour-on-screen' };
  const defs = new Map(product.optionDefs.filter((o) => o && o.id != null).map((o) => [String(o.id), o]));
  const want = colour.trim().toUpperCase();
  if (![...defs.values()].some((o) => o.type === 'Color' && String(o.label || '').trim().toUpperCase() === want)) return { ok: false, reason: 'colour-not-in-the-product-data' };
  const made = new Set();
  const inStock = new Set();
  let variantCount = 0;
  for (const sku of product.skus) {
    const opts = (sku && Array.isArray(sku.options) ? sku.options : []).map((id) => defs.get(String(id))).filter(Boolean);
    const of = (type) => { const o = opts.find((x) => x.type === type); return o ? String(o.label || '').trim().toUpperCase() : null; };
    if (of('Color') !== want) continue;
    variantCount += 1;
    const band = of('Band Size');
    const cup = of('Cup Size');
    if (!band || !cup) return { ok: false, reason: 'a-size-is-not-band-and-cup' };
    if (_svfIsHalfCup(cup) || _svfIsUnreadLabel(cup, brandEntry)) continue;
    const pair = _svfReadBandCup(`${band}${cup}`, brandEntry);
    if (!pair) return { ok: false, reason: 'unreadable-sizes' };
    made.add(pair);
    if (sku.inventory && sku.inventory.inStock === true) inStock.add(pair);
  }
  if (!variantCount) return { ok: false, reason: 'no-size-in-the-colour-on-screen' };
  return { ok: true, madePairs: [...made].sort(), inStockPairs: [...inStock].sort(), variantCount };
}

/**
 * Phase 446: the product record holding `optionDefs` and `skus`, from the text
 * of one of the page's scripts: a Next.js flight chunk
 * (`self.__next_f.push([1,"..."])`, its string read first) or the record as
 * JSON (a frozen page keeps it so). Null where none reads.
 *
 * @param {string} text
 * @returns {object|null}
 */
function productRecordFromScript(text) {
  let source = String(text || '');
  if (source.indexOf('optionDefs') === -1) return null;
  const pushed = source.match(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/s);
  if (pushed) { try { source = JSON.parse(pushed[1]); } catch (err) { return null; } }
  const at = source.indexOf('"optionDefs"');
  const key = source.lastIndexOf('"product":{', at);
  if (at === -1 || key === -1) return null;
  const start = key + '"product":'.length;
  let depth = 0;
  let quoted = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) { if (ch === '\\') i += 1; else if (ch === '"') quoted = false; continue; }
    if (ch === '"') quoted = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          const record = JSON.parse(source.slice(start, i + 1));
          return record && Array.isArray(record.optionDefs) && Array.isArray(record.skus) ? record : null;
        } catch (err) { return null; }
      }
    }
  }
  return null;
}

/**
 * Phase 258: the store's own in-stock sizes as the grid's availablePairs, on a
 * host that declares it (siteAdapters.js `variantFeedStockPairs`, Montelle
 * only).
 *
 * A split band and cup selector (sizeDataExtractor.js
 * selectSplitBandCupSelectorGrid()) says which bands and which cups exist,
 * never which combinations, so findAvailableSize() takes every band with every
 * cup. Montelle's rows mark nothing sold out on load, so a sold-out 36F and a
 * never-made 38F both read "in stock". The feed names every combination, so
 * here it supplies the pairs the rows cannot: made, and not sold out.
 *
 * Only when all of these hold, and otherwise the grid is returned as it was:
 *   - the host declares it (the owner's decision was Montelle's alone);
 *   - the grid is the generic split selector with no pairs of its own (an
 *     adapter's grid or a combined size row already states what it states);
 *   - the feed has one variant per size, so "available" is the colour on
 *     screen and not some other colour's stock;
 *   - at least one size is in stock (none at all is the page's own
 *     unavailable signal, not a size question).
 * The pairs are a plain array: the grid goes to the popup through Chrome
 * messaging (Phase 238).
 *
 * PHASE 283: AND WHAT HAPPENS WHEN THE LIST CANNOT SUPPLY THEM. A host may also
 * declare `stockPairsRequired`, which says its two rows must not be read as band
 * and cup independence at all. On such a host, every path that does not end in a
 * real pairs list marks the grid `pairsRequired` instead of returning it
 * untouched, and sizeAvailability.js's sizeGridPairsReadable() then reports the
 * combinations as unreadable, which the popup already renders as "Availability
 * not tracked". Nothing is claimed rather than every band being claimed with
 * every cup -- which is how, live on 2026-09-20, a ThirdLove listing whose band
 * 34 starts at D told a shopper "34B, This size is in stock".
 *
 * It is a separate key from `variantFeedStockPairs` on purpose. Montelle
 * declares only the latter, the project owner's Phase 258 decision was
 * Montelle's alone, and nothing about Montelle's behaviour changes here.
 * (Phase 289: the owner has since decided Montelle should declare both, and it
 * does. The keys stay separate for the reason below.)
 *
 * PHASE 292: `stockPairsRequired` NOW STANDS ON ITS OWN, AND SAYS SOMETHING
 * SLIGHTLY DIFFERENT WHEN IT DOES. Until this phase the first line of this
 * function returned before the key was ever read on a host that did not also
 * declare `variantFeedStockPairs`, so declaring it alone did exactly nothing.
 * SKIMS is the case that needed it: its split rows have the same defect, and
 * measured live on 2026-09-20 they claimed 35 combinations in stock on the
 * Ultimate Teardrop Push-Up Bra in Clay where the store's own selector has 19,
 * but there is no list to take real pairs from -- no `script#shopify-features`
 * on the page, and `/products/<handle>.js`, the same path with `.json`, and
 * `/products.json` all answer 404 with the store's own HTML. So the refusal is
 * not "the list did not arrive"; there is no list, and there never was one to
 * ask for.
 *
 * Which is why the mark says which of the two it is. `pairsRequired` is the
 * refusal itself and is unchanged; `pairsListDeclared` rides beside it and is
 * true only where the host really does publish a list this project reads, so
 * popup.js can tell the shopper the true thing rather than the generic one.
 * The popup does not load siteAdapters.js, so this is the only place the
 * distinction can be made.
 *
 * @param {object|null} grid - content.js's band/cup grid
 * @param {{madePairs:string[], soldOutPairs:string[], variantsPerSize:number}|null} feed - readShopifyVariantFeed()'s read
 * @param {object|null} hostConfig - this host's siteAdapters.js entry
 * @returns {{grid:object|null, applied:boolean, reason:string}}
 */
/**
 * Phase 364, Part 5: the band/cup combinations a listing makes, from the
 * variation tree its own page data carries, on a host that declares it
 * (siteAdapters.js `madePairsJson`, Target). Read in the benchmark's Target
 * snapshots before they were frozen (benchmark/lib/truth.js reads the same
 * tree): `variation_hierarchy` nests Color, then "Band Size", then "Cup Size",
 * each leaf a child item with its own tcin. Target's split band and cup rows
 * cannot say which combinations exist, so read as independent they claimed
 * 40DDD on an Auden bra made at band 40 only in C and D (Phase 359).
 *
 * The colour on screen: the leaf whose tcin is the page's own, else the one
 * colour the page title names; with neither, every colour's combinations,
 * which still rules out a size made in no colour at all. Cups are read through
 * the brand's own letters; a label that does not read is left out.
 *
 * @param {Array} hierarchy - variation_hierarchy
 * @param {{pageId?:string, title?:string}} page
 * @param {object|null} brandEntry
 * Phase 367, Part 4: and every leaf's pair by its item id (`pairByItem`, every
 * colour), so a chip that links to an item can be named as the pair it is.
 *
 * @returns {{ok:true, madePairs:string[], colour:(string|null), pairByItem:Object<string,string>}|{ok:false, reason:string}}
 */
function readVariationHierarchyPairs(hierarchy, page, brandEntry) {
  if (!Array.isArray(hierarchy) || !hierarchy.length) return { ok: false, reason: 'no-hierarchy' };
  const levelOf = (name) => {
    const n = String(name || '').trim().toLowerCase();
    if (n === 'color' || n === 'colour') return 'colour';
    if (n === 'band size') return 'band';
    if (n === 'cup size') return 'cup';
    return n;
  };
  const leaves = [];
  const walk = (nodes, trail) => (nodes || []).forEach((node) => {
    if (!node || typeof node !== 'object') return;
    const next = { ...trail, [levelOf(node.name)]: node.value };
    if (Array.isArray(node.variation_hierarchy) && node.variation_hierarchy.length) walk(node.variation_hierarchy, next);
    else leaves.push({ ...next, tcin: node.tcin == null ? null : String(node.tcin) });
  });
  walk(hierarchy, {});
  // Phase 436: a tree naming each size in one "size" level ("36dd"), Target Plus
  // sellers' (Bali's Breathe minimizer at Target, size then colour), read as its
  // band and cup where the size is one.
  if (!leaves.some((leaf) => leaf.band != null && leaf.cup != null)) {
    leaves.forEach((leaf) => {
      const m = leaf.size != null ? /^\s*(\d{2})\s*([a-z]{1,4})\s*$/i.exec(String(leaf.size)) : null;
      if (m) { leaf.band = m[1]; leaf.cup = m[2].toUpperCase(); }
    });
  }
  if (!leaves.some((leaf) => leaf.band != null && leaf.cup != null)) return { ok: false, reason: 'no-band-and-cup-levels' };
  const pageId = page && page.pageId ? String(page.pageId) : null;
  const own = pageId ? leaves.find((leaf) => leaf.tcin === pageId) : null;
  const title = String((page && page.title) || '').toLowerCase();
  const colours = [...new Set(leaves.map((leaf) => leaf.colour).filter(Boolean))];
  const named = colours.filter((c) => title.includes(String(c).toLowerCase())).sort((a, b) => String(b).length - String(a).length);
  const colour = (own && own.colour) || named[0] || null;
  const pairs = new Set();
  const pairOf = (leaf) => {
    const cup = String(leaf.cup).replace(/\s*women'?s\s*plus/i, '').trim();
    return _svfReadBandCup(`${String(leaf.band).trim()}${cup}`, brandEntry);
  };
  const pairByItem = {};
  leaves.filter((leaf) => leaf.band != null && leaf.cup != null).forEach((leaf) => {
    const pair = pairOf(leaf);
    if (!pair) return;
    if (leaf.tcin) pairByItem[leaf.tcin] = pair;
    if (!colour || leaf.colour === colour) pairs.add(pair);
  });
  return pairs.size ? { ok: true, madePairs: [...pairs].sort(), colour, pairByItem } : { ok: false, reason: 'no-pair-read' };
}

/**
 * Phase 381: the listing's sizes from the same variation tree, where the tree
 * names them in one "size" level ("34d", "36c") rather than band and cup, and
 * the page renders no size control of its own to read them from.
 * target-1011548023 (ThirdLove's Minimizer at Target) prints "size 40c" over
 * an empty row, so no size was read and every shopper was shown her own size
 * as if the listing sold it; its tree names 18 sizes, each in two colours with
 * an item id. The colour on screen is chosen as readVariationHierarchyPairs()
 * chooses it; each size is the one leaf of that colour, with its item id.
 * Nothing is read into the labels: they go through every reader a row of
 * buttons would.
 *
 * @param {Array} hierarchy - variation_hierarchy
 * @param {{pageId?:string, title?:string}} page
 * @returns {{ok:true, colour:(string|null), options:Array<{label:string, itemId:(string|null)}>}|{ok:false, reason:string}}
 */
function readVariationHierarchySizes(hierarchy, page) {
  if (!Array.isArray(hierarchy) || !hierarchy.length) return { ok: false, reason: 'no-hierarchy' };
  const levelOf = (name) => {
    const n = String(name || '').trim().toLowerCase();
    return (n === 'color' || n === 'colour') ? 'colour' : n;
  };
  const leaves = [];
  const walk = (nodes, trail) => (nodes || []).forEach((node) => {
    if (!node || typeof node !== 'object') return;
    const next = { ...trail, [levelOf(node.name)]: node.value };
    if (Array.isArray(node.variation_hierarchy) && node.variation_hierarchy.length) walk(node.variation_hierarchy, next);
    else leaves.push({ ...next, tcin: node.tcin == null ? null : String(node.tcin) });
  });
  walk(hierarchy, {});
  const levels = new Set(leaves.flatMap((leaf) => Object.keys(leaf).filter((k) => k !== 'tcin')));
  if (!levels.has('size') || [...levels].some((k) => k !== 'size' && k !== 'colour')) return { ok: false, reason: 'not-one-size-level' };
  const pageId = page && page.pageId ? String(page.pageId) : null;
  const own = pageId ? leaves.find((leaf) => leaf.tcin === pageId) : null;
  const title = String((page && page.title) || '').toLowerCase();
  const colours = [...new Set(leaves.map((leaf) => leaf.colour).filter(Boolean))];
  const named = colours.filter((c) => title.includes(String(c).toLowerCase())).sort((a, b) => String(b).length - String(a).length);
  const colour = (own && own.colour) || named[0] || (colours.length <= 1 ? (colours[0] || null) : null);
  if (colours.length > 1 && !colour) return { ok: false, reason: 'colour-on-screen-unknown' };
  const options = [];
  const seen = new Set();
  leaves.filter((leaf) => leaf.size != null && (!colour || leaf.colour === colour)).forEach((leaf) => {
    const label = String(leaf.size).trim();
    if (!label || seen.has(label)) return;
    seen.add(label);
    options.push({ label, itemId: leaf.tcin });
  });
  return options.length >= 2 ? { ok: true, colour, options } : { ok: false, reason: 'fewer-than-two-sizes' };
}

/**
 * Phase 367, Part 4: a split band and cup grid's pairs on a host whose chips
 * link to the item they choose (Target), from the page's own variation tree.
 * The brief: "a combination is only in stock if the listing shows that exact
 * combination exists and is available".
 *
 * Phase 364's restrictToMadePairs() kept the rows' bands times the rows' cups
 * that the tree makes, and the rows' marks decided stock. Two things were
 * wrong with that on Target. Its chips do not mark the pair they print: with D
 * selected, the band chip "40" links to the Beige 40DD (40D is not made in
 * Beige), so an unmarked "40" said nothing about 40D, and target-81238530 was
 * offered 40D "in stock" (Phase 366's one new false claim). And its cup row
 * lists only the cups made at the selected band, so a size made at another
 * band in a cup this one lacks was never on the grid: target-93007262's 46G,
 * a true sister size of 44H made in Black, was invisible.
 *
 * So here:
 *   - the pairs on offer are the ones the tree makes in the colour on screen,
 *     minus every pair a chip marks sold out (by its link, or by Phase 366's
 *     reading of the chip's own label, `soldOutPairs`);
 *   - `stockShownPairs` are the pairs an unmarked chip links to: the only ones
 *     whose stock the page shows. popup.js claims stock for no other
 *     (src/sizeAvailability.js withStockShown()).
 * A chip whose item the tree does not name is not read.
 *
 * @param {object|null} grid - a split grid (content.js), with `chipItems`
 * @param {{madePairs:string[], pairByItem?:Object<string,string>}|null} read - readVariationHierarchyPairs()'s answer
 * @returns {{grid:object|null, applied:boolean, reason:string}}
 */
function pairsFromVariationTree(grid, read) {
  if (!grid || grid.splitSelector !== true || grid.availablePairs != null) return { grid, applied: false, reason: 'the size grid is not a split band and cup selector without pairs' };
  if (!read || !Array.isArray(read.madePairs) || !read.madePairs.length) return { grid, applied: false, reason: 'no combinations were read' };
  const pairByItem = read.pairByItem || {};
  const made = new Set(read.madePairs);
  const soldOut = new Set(Array.isArray(grid.soldOutPairs) ? grid.soldOutPairs : []);
  const shown = new Set();
  (Array.isArray(grid.chipItems) ? grid.chipItems : []).forEach((chip) => {
    const pair = chip && pairByItem[chip.itemId];
    if (!pair) return;
    if (chip.disabled) soldOut.add(pair);
    // Phase 381 (K33): an unmarked chip shows stock only once the page's own
    // stock answer has arrived; before it, Target leaves an item that can't be
    // shipped unmarked, so its pair is offered but its stock not shown.
    else if (!chip.stockUnread) shown.add(pair);
  });
  // A pair one chip marks and another shows unmarked: the mark wins.
  soldOut.forEach((pair) => shown.delete(pair));
  const availablePairs = read.madePairs.filter((pair) => !soldOut.has(pair));
  const split = (pair) => /^(\d+)([A-Z]+)$/.exec(pair);
  const bands = [...new Set(availablePairs.map((p) => Number(split(p)[1])))].sort((a, b) => a - b);
  const cups = [...new Set(availablePairs.map((p) => split(p)[2]))];
  const out = {
    ...grid,
    availableBands: bands.length ? bands : grid.availableBands,
    availableCups: cups.length ? cups : grid.availableCups,
    availablePairs,
    stockShownPairs: [...shown].filter((pair) => made.has(pair)).sort(),
    // Phase 444: what the tree makes in the colour on screen, and that colour, so
    // the card can say her size is sold out in this colour (popup.js), not that
    // the listing doesn't have it. Spellings and facts only; nothing rates by it.
    madeInColour: read.madePairs.slice().sort(),
    ...(read.colour ? { colourShown: read.colour } : {}),
  };
  if (soldOut.size) out.soldOutPairs = [...soldOut].sort();
  return { grid: out, applied: true, reason: 'the combinations the listing makes, stock where a chip shows it' };
}

/**
 * Phase 364, Part 5: a split band and cup grid's pairs, where the listing's own
 * data names which combinations it makes: every band and cup the rows mark in
 * stock, and only the combinations made. A combination is only in stock if the
 * listing offers it. The rows' own marks still decide stock; this rules out
 * what the listing does not make. Unchanged anywhere else.
 *
 * @param {object|null} grid
 * @param {string[]|null} madePairs
 * @returns {{grid:object|null, applied:boolean, reason:string}}
 */
function restrictToMadePairs(grid, madePairs) {
  if (!grid || grid.splitSelector !== true || grid.availablePairs != null) return { grid, applied: false, reason: 'the size grid is not a split band and cup selector without pairs' };
  if (!Array.isArray(madePairs) || !madePairs.length) return { grid, applied: false, reason: 'no combinations were read' };
  const made = new Set(madePairs);
  const pairs = [];
  // Phase 366, Part 6: and never a pair the page's own chips mark sold out.
  const soldOut = new Set(Array.isArray(grid.soldOutPairs) ? grid.soldOutPairs : []);
  (grid.availableBands || []).forEach((band) => (grid.availableCups || []).forEach((cup) => { if (made.has(`${band}${cup}`) && !soldOut.has(`${band}${cup}`)) pairs.push(`${band}${cup}`); }));
  return { grid: { ...grid, availablePairs: pairs }, applied: true, reason: 'combinations the listing makes' };
}

function applyVariantFeedStockPairs(grid, feed, hostConfig) {
  const unchanged = (reason) => ({ grid, applied: false, reason });
  // Phase 446: a Shopify store's own variant list (`storeList`, content.js) is
  // a pairs list on any host, as Phase 436 has it: two rows never say which
  // combinations exist, so the list is the only source, declared or not.
  const takesPairsFromList = (!!hostConfig && hostConfig.variantFeedStockPairs === true) || (!!feed && feed.storeList === true);
  const pairsRequired = !!hostConfig && hostConfig.stockPairsRequired === true;
  if (!takesPairsFromList && !pairsRequired) return unchanged('this store is not declared to take its stock pairs from its own list');
  if (!grid || grid.splitSelector !== true || grid.availablePairs != null) return unchanged('the size grid is not a split band and cup selector without pairs');
  // Past this point the host has said its own two rows cannot state which
  // combinations exist, so on a host that also declares stockPairsRequired,
  // failing to read the list means claiming nothing rather than claiming all.
  const withoutPairs = (reason) => (pairsRequired
    ? { grid: { ...grid, pairsRequired: true, pairsListDeclared: takesPairsFromList }, applied: false, reason }
    : unchanged(reason));
  if (!takesPairsFromList) return withoutPairs('this store declares no list to take its stock pairs from');
  if (!feed || !Array.isArray(feed.madePairs) || !Array.isArray(feed.soldOutPairs)) return withoutPairs('no variant list was read');
  if (feed.variantsPerSize !== 1) return withoutPairs('a size has more than one variant (colours), so which is on screen cannot be told');
  const inStock = feed.madePairs.filter((pair) => !feed.soldOutPairs.includes(pair));
  // PHASE 360: an empty list from a store's own explicit answer (Brooks's
  // answer to choosing each band, CUUP's product data for the colour on
  // screen: `emptyIsAnswer`) IS the answer: nothing is in stock. Phase 358
  // refused it like any empty list, and the shopper was told the store's list
  // "couldn't be read just now". A Shopify feed's empty list is still refused.
  if (!inStock.length && feed.emptyIsAnswer === true) {
    return { grid: { ...grid, availablePairs: [], nothingInStock: true }, applied: true, reason: "the store's own answer has no size in stock" };
  }
  if (!inStock.length) return withoutPairs('the list has no size in stock');
  return { grid: { ...grid, availablePairs: inStock }, applied: true, reason: 'in-stock pairs from the store list' };
}

/**
 * Which of the two facts is true for the shopper's calculated size, or null
 * when the feed says neither (it is made and in stock in some colour) or there
 * is no usable feed.
 *
 * @param {{madePairs:string[], soldOutPairs:string[]}|null} variantFeed - content.js's payload field
 * @param {string|null} calculatedLabel - this project's label, e.g. "32C"
 * @returns {'notMade'|'soldOut'|null}
 */
function variantFeedFactFor(variantFeed, calculatedLabel) {
  if (!variantFeed || !Array.isArray(variantFeed.madePairs) || !Array.isArray(variantFeed.soldOutPairs)) return null;
  if (typeof calculatedLabel !== 'string' || !variantFeed.madePairs.length) return null;
  if (!variantFeed.madePairs.includes(calculatedLabel)) return 'notMade';
  if (variantFeed.soldOutPairs.includes(calculatedLabel)) return 'soldOut';
  return null;
}

/**
 * The calculation panel's sentence for that fact.
 *
 * @param {'notMade'|'soldOut'|null} fact
 * @param {string} shownLabel - the calculated size as the brand prints it
 * @returns {string|null}
 */
function variantFeedFactText(fact, shownLabel) {
  // Phase 382 (Dan's decision at the merge of Phase 380): "here", since the
  // fact is read from the page's own size rows (Target's) as often as from a
  // store's product list, and "according to the store's own product list" was
  // false there.
  if (fact === 'notMade') return `This style isn't made in ${shownLabel} here, so it won't come back in stock.`;
  if (fact === 'soldOut') return `This style is made in ${shownLabel}, but the store's own product list shows it sold out right now.`;
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SHOPIFY_FEED_TIMEOUT_MS,
    SHOPIFY_FEED_MAX_TRUSTED_VARIANTS,
    shopifyProductHandle,
    isShopifyStorefront,
    shopifyFeedPath,
    readShopifyVariantFeed,
    readShopifyColourStock,
    readAvailableSizesScripts,
    readOptionDefsSkuStock,
    productRecordFromScript,
    readKeyedListedSizes,
    readVariationHierarchyPairs,
    readVariationHierarchySizes,
    restrictToMadePairs,
    pairsFromVariationTree,
    readListingGroupStock,
    readBandVariationStock,
    readableSelectorCup,
    gridMarksUnreadCupInStock,
    readKeyedVariantStock,
    applyVariantFeedStockPairs,
    variantFeedFactFor,
    variantFeedFactText,
  };
}
