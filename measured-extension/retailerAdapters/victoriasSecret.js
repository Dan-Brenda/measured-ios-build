/**
 * Measured — Victoria's Secret retailer adapter
 *
 * Every retailer exposes its band/cup size selector with genuinely
 * different markup, so this is a per-retailer adapter rather than one
 * generic scraper. This file is the first of them — content.js
 * dispatches to whichever adapter matches the current hostname.
 *
 * The actual aria-label parsing is split out as pure functions
 * (parseBandLabel/parseCupLabel) so it's Node-testable even though the
 * DOM read around it (readAvailableSizeGrid) isn't — same limitation
 * every DOM-touching file in this project already has.
 */

/**
 * @param {string} ariaLabel - e.g. "Band 32", or (real, live-confirmed
 *   second form for a disabled option) "Band 32 is unavailable, try
 *   selecting available colors and sizes" — parseInt's own leading-
 *   number extraction already stops cleanly at the first non-digit
 *   character, so this form parses correctly without any extra
 *   stripping (unlike parseCupLabel, which needed one).
 * @returns {number}
 */
function parseBandLabel(ariaLabel) {
  return parseInt((ariaLabel || '').replace(/^Band\s*/i, ''), 10);
}

/**
 * @param {string} ariaLabel - e.g. "Cup DD (E)" — the parenthetical is
 *   this retailer's UK/US cross-reference, not part of the letter this
 *   project uses elsewhere. Real, live-confirmed second form (a site
 *   change since this adapter was first built): a disabled option's
 *   aria-label appends " is unavailable, try selecting available
 *   colors and sizes" — e.g. "Cup DD (E) is unavailable, try selecting
 *   available colors and sizes". Stripped before the rest of the
 *   parsing, so a currently-disabled cup still parses to a clean
 *   letter — previously this fell through unstripped ("DD (E) is
 *   unavailable..."), a real bug this phase's live testing caught
 *   (harmless in practice only because sizeAvailability.js's own
 *   defensive CUP_LETTERS filtering happened to drop the garbage
 *   result, not because this function was correct).
 * @returns {string}
 */
function parseCupLabel(ariaLabel) {
  const withoutUnavailableSuffix = (ariaLabel || '').replace(/\s+is unavailable.*$/i, '');
  return withoutUnavailableSuffix.replace(/^Cup\s*/i, '').split(' (')[0].trim();
}

/**
 * Phase 413: one size as the page's own size list names it, in this
 * project's letters, or null. `size1` is the band ("32"), `size2` the cup as
 * the page prints it ("DDD (F)"), the parenthetical its UK cross-reference,
 * as on the Cup radios (parseCupLabel()).
 *
 * @param {{size1?:string, size2?:string}} entry
 * @returns {string|null} e.g. "32DDD"
 */
function sizeListPair(entry) {
  const band = String((entry && entry.size1) || '').trim();
  const cup = parseCupLabel(`Cup ${String((entry && entry.size2) || '')}`);
  if (!/^\d{2}$/.test(band) || !/^[A-Z]{1,4}$/.test(cup)) return null;
  return `${band}${cup}`;
}

// Phase 413: a size the list names is in stock only with one of these
// statuses and `isAvailable` true. Read live 2026-10-10: "available",
// "limitedQuantity" (a few left) and "backordered" (orderable, sent later;
// 31 of 1,935 sizes on a PINK bra, 5000000084), each with `isAvailable: true`.
// A backordered size isn't in stock now, so its stock is not claimed.
var SIZE_LIST_IN_STOCK = ['available', 'limitedQuantity'];

/**
 * The product a clientProps block describes, or null (a "basic" page's block
 * holds none).
 *
 * @param {object} data - the parsed block
 * @returns {object|null}
 */
function productOf(data) {
  const apiData = (data && data.apiData) || {};
  const product = apiData.productPageInstance && apiData.productPageInstance.product;
  return product && typeof product === 'object' && product.productData ? product : null;
}

var _sizeListParsed = { node: null, length: -1, data: null, error: null };
function parsedClientProps(node) {
  const text = node.textContent || '';
  if (_sizeListParsed.node !== node || _sizeListParsed.length !== text.length) {
    let data = null;
    let error = null;
    try {
      data = JSON.parse(text);
    } catch (err) {
      error = err;
    }
    _sizeListParsed = { node, length: text.length, data, error };
  }
  return _sizeListParsed;
}

/**
 * Phase 413: the colour swatches, each a radio carrying its generic id and
 * colour code (read live 2026-10-10).
 *
 * @param {Document} root
 * @returns {Element[]}
 */
function colourSwatches(root) {
  return Array.from(root.querySelectorAll('[data-testid="BoxSelector-choice"] [role="radio"]'));
}

/**
 * Phase 413: the colour marked chosen, as "<generic id>-<colour code>", or ''
 * where none or several are. content.js keeps it in the page's fingerprint
 * (pageStockFingerprint()), so a colour clicked, which leaves the address as it
 * was, is read again at her next tap.
 *
 * @param {Document} [doc]
 * @returns {string}
 */
function chosenColourKey(doc) {
  const checked = colourSwatches(doc || document).filter((node) => node.getAttribute('aria-checked') === 'true');
  return checked.length === 1 ? `${checked[0].getAttribute('data-generic-id') || ''}-${checked[0].getAttribute('data-value') || ''}` : '';
}

/**
 * Phase 413 (Dan's decision, 2026-10-09): the sizes of the colour on screen,
 * with their stock, from the page's own size list.
 *
 * Phase 407 found it: the page's `<script id="clientProps"
 * type="application/json">` holds
 * `apiData.productPageInstance.product.productData[<generic id>].choices[<colour
 * code>].availableSizes`, every size that colour sells now with its status.
 * Read live 2026-10-10 (`PHASE413_VICTORIAS_SECRET_STOCK_FINDINGS.md`):
 *
 * - The sizes the list leaves out are the ones the page marks unavailable. On
 *   Dan's Logo Shine Strap Push-Up (5000000022, Iconic Pink Stripes), band 30
 *   chosen marks cups A, DDD and G, and the list has 30B to 30DD; band 40
 *   marks A, B and G, and the list has 40C to 40DDD.
 * - The colour is the swatch marked `aria-checked="true"`, named by its
 *   `data-generic-id` and `data-value`. Neither alone names one colour (Black
 *   is 54A2 under four generic ids), and the address does not follow a colour
 *   clicked on the page: it still names the colour it opened on.
 * - The block is the page's as it was served. A page the store serves in its
 *   "basic" form carries no product data in it, so nothing is read there; and
 *   a block whose product is not the page's own is never read.
 *
 * It is plain text in the page, so reading it needs no new permission and no
 * request. Nothing on the page is pressed. Anything it can't be sure of is a
 * refusal, and the reader then claims no stock, as before.
 *
 * Phase 457 (the readers phase, item 1; Dan's answer 3 at the merge of Phase
 * 456): where the page was served "basic" (its block holds no product data),
 * the block of the page the store serves at the same address, re-read once by
 * content.js readServedPageDataForPage() (same origin, no cookies), is read in
 * its place: `servedText`. Everything else is as on the page itself: the colour
 * is the swatch the page on screen marks chosen, and a block whose product
 * isn't the page's own is never read.
 *
 * @param {Document} doc
 * @param {string} pathname - location.pathname
 * @param {string|null} [servedText] - Phase 457: the re-read page's clientProps block
 * @returns {{read:true, colour:string, genericId:string, choice:string, pairs:string[], inStockPairs:string[], soldOutPairs:string[]}|{read:false, reason:string}}
 */
function readSizeList(doc, pathname, servedText) {
  const root = doc || document;
  const node = root.querySelector('script#clientProps');
  if (!node) return { read: false, reason: 'the page has no clientProps block' };
  let parsed = parsedClientProps(node);
  if (parsed.error || !parsed.data || typeof parsed.data !== 'object') return { read: false, reason: "the page's clientProps block does not parse" };
  let product = productOf(parsed.data);
  let fromServed = false;
  const path = String(pathname || '');
  const ownProduct = (p) => !!p && typeof p.url === 'string' && p.url && (path === p.url || path.startsWith(`${p.url}/`));
  // Phase 466 (Dan's brief, item 6): or the page's block is another product's,
  // the listing reached in-site from another one (the block stays the page
  // first loaded's); the same address re-read, where it is this page's product.
  if ((!product || !ownProduct(product)) && typeof servedText === 'string' && servedText) {
    // Phase 457: the page served "basic"; the same address re-read.
    let served = null;
    try { served = JSON.parse(servedText); } catch (err) { served = null; }
    if (served && typeof served === 'object' && productOf(served) && (!product || ownProduct(productOf(served)))) {
      parsed = { data: served };
      product = productOf(served);
      fromServed = true;
    }
  }
  if (!product) {
    return { read: false, reason: `the page's clientProps block holds no product data (render "${parsed.data.renderType || 'unknown'}")` };
  }
  if (!ownProduct(product)) return { read: false, reason: "the page's clientProps block is not this page's product" };

  const swatches = colourSwatches(root);
  const checked = swatches.filter((node) => node.getAttribute('aria-checked') === 'true');
  let genericId = null;
  let choice = null;
  if (checked.length === 1) {
    genericId = checked[0].getAttribute('data-generic-id');
    choice = checked[0].getAttribute('data-value');
  } else if (!swatches.length) {
    // No colour swatches at all: only a product sold in one colour is read.
    const all = [];
    Object.keys(product.productData).forEach((g) => Object.keys((product.productData[g] || {}).choices || {}).forEach((c) => all.push([g, c])));
    if (all.length === 1) [[genericId, choice]] = all;
  }
  if (!genericId || !choice) return { read: false, reason: checked.length > 1 ? 'more than one colour is marked chosen' : 'the colour on screen could not be told' };
  const colour = product.productData[genericId] && product.productData[genericId].choices && product.productData[genericId].choices[choice];
  if (!colour || !colour.availableSizes || typeof colour.availableSizes !== 'object') return { read: false, reason: "the colour on screen is not in the page's size list" };

  const entries = Array.isArray(colour.availableSizes) ? colour.availableSizes : Object.values(colour.availableSizes);
  if (!entries.length) return { read: false, reason: 'the colour on screen lists no sizes' };
  const pairs = [];
  const inStockPairs = [];
  const soldOutPairs = [];
  // Phase 414 (Dan's answer 2 at the merge of Phase 413): "backordered" sizes,
  // orderable and sent later, never claimed in stock, named so the card can say so.
  const backorderedPairs = [];
  for (const entry of entries) {
    const pair = sizeListPair(entry);
    // A letter size, or anything else that isn't a band and cup: the list
    // isn't read at all, and the page's own rows stand.
    if (!pair) return { read: false, reason: 'the size list is not band and cup sizes' };
    if ((entry.genericId != null && String(entry.genericId) !== genericId) || (entry.choice != null && String(entry.choice) !== choice)) {
      return { read: false, reason: "the size list names another colour's sizes" };
    }
    if (!pairs.includes(pair)) pairs.push(pair);
    if (entry.isAvailable === true && SIZE_LIST_IN_STOCK.includes(entry.status)) {
      if (!inStockPairs.includes(pair)) inStockPairs.push(pair);
    } else if (entry.isAvailable === false && !soldOutPairs.includes(pair)) {
      soldOutPairs.push(pair);
    } else if (entry.isAvailable === true && entry.status === 'backordered' && !backorderedPairs.includes(pair)) {
      backorderedPairs.push(pair);
    }
  }
  // Phase 414 (Dan's answer 3 at the merge of Phase 413): the same style's
  // other colours and the sizes each has in stock, from the same list. The
  // style is the generic id: each groups the colours of one style ("Shine
  // Strap", "Lace", "Logo Cotton"), and other style groups under the same
  // listing don't count. A colour whose list holds anything but band and cup
  // sizes, or names another colour's sizes, is left out.
  const sameStyleColours = [];
  const group = product.productData[genericId] || {};
  Object.keys(group.choices || {}).forEach((code) => {
    if (code === choice) return;
    const other = group.choices[code];
    const list = other && other.availableSizes ? (Array.isArray(other.availableSizes) ? other.availableSizes : Object.values(other.availableSizes)) : [];
    const inStock = [];
    for (const entry of list) {
      const pair = sizeListPair(entry);
      if (!pair || (entry.genericId != null && String(entry.genericId) !== genericId) || (entry.choice != null && String(entry.choice) !== code)) return;
      if (entry.isAvailable === true && SIZE_LIST_IN_STOCK.includes(entry.status) && !inStock.includes(pair)) inStock.push(pair);
    }
    if (typeof other.label === 'string' && other.label.trim() && inStock.length) sameStyleColours.push({ colour: other.label.trim(), pairs: inStock });
  });
  return {
    read: true,
    ...(fromServed ? { fromServedPage: true } : {}),
    colour: typeof colour.label === 'string' ? colour.label : '',
    genericId,
    choice,
    pairs,
    inStockPairs: inStockPairs.filter((pair) => !soldOutPairs.includes(pair)),
    soldOutPairs,
    backorderedPairs: backorderedPairs.filter((pair) => !soldOutPairs.includes(pair) && !inStockPairs.includes(pair)),
    style: typeof group.label === 'string' ? group.label : '',
    sameStyleColours,
  };
}

/**
 * Reads the actual band/cup options exposed on a product page's size
 * selector. Confirmed live: this site's selector uses ARIA
 * radiogroup/radio semantics (not the hashed styled-components classes
 * ruled out elsewhere in this project) — a "Band" radiogroup
 * containing radios labeled "Band 32", "Band 34", ..., and a "Cup"
 * radiogroup with radios labeled "Cup B", "Cup DD (E)", etc.
 *
 * Phase 413: and the page's own size list for the colour on screen
 * (readSizeList()), which gives the sizes and their stock wherever it is read.
 * A colour with few sizes left is drawn with one "Band and Cup" radiogroup in
 * place of the two rows (read live 2026-10-10: `data-testid="BoxSelector-
 * comboSize"`, one radio per size, "32DDD (F)"); the list reads those too, and
 * where the list isn't read the radios give the sizes, with no stock claimed.
 *
 * @param {Document} doc - injectable for testability; defaults to the real document
 * @param {string} [pathname] - injectable for testability; defaults to location.pathname
 * @param {string|null} [servedText] - Phase 457: the clientProps block of the page re-read at this address
 */
function readAvailableSizeGrid(doc, pathname, servedText) {
  const root = doc || document;
  const path = pathname !== undefined ? pathname : ((typeof location !== 'undefined' && location.pathname) || '');
  const bandGroup = root.querySelector('div[role="radiogroup"][aria-label="Band"]');
  const cupGroup = root.querySelector('div[role="radiogroup"][aria-label="Cup"]');
  const comboGroup = root.querySelector('div[role="radiogroup"][aria-label="Band and Cup"]');

  const radiosOf = (group) => (group ? Array.from(group.querySelectorAll('div[role="radio"]')) : []);
  const rowBands = radiosOf(bandGroup)
    .map((node) => parseBandLabel(node.getAttribute('aria-label')))
    .filter(Number.isInteger);
  const rowCups = radiosOf(cupGroup)
    .map((node) => parseCupLabel(node.getAttribute('aria-label')))
    .filter(Boolean);
  const rowsRead = !!(bandGroup && cupGroup && rowBands.length && rowCups.length);

  const list = readSizeList(root, path, servedText);
  const sizeList = list.read
    ? { read: true, ...(list.fromServedPage ? { fromServedPage: true } : {}), colour: list.colour, style: list.style, genericId: list.genericId, choice: list.choice, sizes: list.pairs.length, inStock: list.inStockPairs.length, soldOut: list.soldOutPairs.length, backordered: list.backorderedPairs.length, sameStyleColours: list.sameStyleColours.length }
    : { read: false, reason: list.reason };
  const split = (pair) => /^(\d+)([A-Z]+)$/.exec(pair);
  const unique = (values) => values.filter((v, i) => values.indexOf(v) === i);

  if (list.read) {
    // The list decides which sizes this colour sells and which are in stock.
    // The rows' bands and cups are kept beside the list's (a size the colour
    // doesn't sell now is in no pair, so it is never offered).
    // Phase 414: a size the list marks sold out (isAvailable false) is known
    // sold out, so it is not among the pairs to offer (it had stood there with
    // its stock unclaimed); every listed size stays among those printed
    // (offeredPairs), so the card can say hers is sold out. A backordered size
    // stays a pair with no stock shown, and is named (backorderedPairs).
    return {
      availableBands: unique([...rowBands, ...list.pairs.map((p) => Number(split(p)[1]))]),
      availableCups: unique([...rowCups, ...list.pairs.map((p) => split(p)[2])]),
      availablePairs: list.pairs.filter((p) => !list.soldOutPairs.includes(p)),
      offeredPairs: list.pairs,
      soldOutPairs: list.soldOutPairs,
      stockShownPairs: list.inStockPairs,
      ...(list.backorderedPairs.length ? { backorderedPairs: list.backorderedPairs } : {}),
      ...(list.sameStyleColours.length ? { sameStyleColours: list.sameStyleColours } : {}),
      sizeList,
    };
  }

  if (rowsRead) {
    // Phase 380, Stage 4 (Dan's decision, scope section 6, item 6, option C): a
    // band or cup the page marks "is unavailable" kept its sizes with no stock
    // claimed for them, and the pairs of unmarked bands and cups were claimed.
    //
    // Phase 389: one bra, one card. Read live 2026-10-06 on the Bombshell
    // Add-2-Cups Viper Lace Push-Up (5000000070, Black): with nothing chosen
    // only band 40 was marked; with cup DDD chosen bands 30 to 34 were; with
    // band 38 chosen cups AA to B were. The marks name pairs with the chosen
    // size, so the pairs claimed changed with every click, and with nothing
    // chosen 30DDD was claimed in stock that the page, with DDD chosen, calls
    // unavailable. So off the rows no pair's stock is claimed: the sizes come
    // from the rows, and the card says nothing of stock. (Phase 413: the page
    // does carry the list, in the page as served; this is the page whose list
    // couldn't be read.)
    return { availableBands: rowBands, availableCups: rowCups, stockShownPairs: [], sizeList };
  }

  // Phase 413: the "Band and Cup" radios, read as the sizes they name.
  const comboPairs = unique(radiosOf(comboGroup)
    .map((node) => {
      const m = /^(\d{2})\s*([A-Z]{1,4})\b/.exec(String(node.getAttribute('aria-label') || '').replace(/\s+is unavailable.*$/i, '').trim());
      return m ? `${m[1]}${m[2]}` : null;
    })
    .filter(Boolean));
  if (comboPairs.length) {
    return {
      availableBands: unique(comboPairs.map((p) => Number(split(p)[1]))),
      availableCups: unique(comboPairs.map((p) => split(p)[2])),
      availablePairs: comboPairs,
      stockShownPairs: [],
      sizeList,
    };
  }
  return null; // no size selector on this page — degrade to no constraint
}

// Victoria's Secret structures VS-line vs PINK-line product URLs under
// distinct path prefixes — a real, live-observed URL-structure signal
// (confirmed 2026-09-07: /us/vs/... vs /us/pink/...), not a hostname
// special-case. Used only to know which of the size-chart modal's
// brand-line tabs (see siteAdapters.js's brandTabSelector) matches the
// product currently being viewed, so src/sizeDataExtractor.js's
// selectMatchingSubChart() never silently reads the wrong sub-chart
// (Fix 6). content.js runs on every page ("<all_urls>" in
// manifest.json), so /us/pink/ pages reach this adapter and pink_line
// is reachable.
var LINE_ALIASES = { victorias_secret_line: ['victoria'], pink_line: ['pink'] };

/**
 * @param {string} pathname - e.g. location.pathname
 * @returns {'victorias_secret_line'|'pink_line'|null}
 */
function detectProductLine(pathname) {
  if (/^\/us\/vs\//i.test(pathname || '')) return 'victorias_secret_line';
  if (/^\/us\/pink\//i.test(pathname || '')) return 'pink_line';
  return null;
}

var victoriasSecretAdapter = {
  brandId: 'victorias_secret',
  hostnames: ['www.victoriassecret.com'],
  readAvailableSizeGrid,
  readSizeList,
  sizeListPair,
  chosenColourKey,
  parseBandLabel,
  parseCupLabel,
  detectProductLine,
  lineAliases: LINE_ALIASES,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = victoriasSecretAdapter;
}
