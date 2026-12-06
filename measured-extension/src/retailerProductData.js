/**
 * Phase 365: a listing's own size options and stock on Walmart, Macy's and
 * Nordstrom, read from the product data each page already carries.
 *
 * Phase 359's benchmark found that the extension read no size at all on these
 * three retailers, 675 clickable failures, because none of them prints its sizes
 * the way the generic harvest (content.js readSizeSelectorCandidates()) reads
 * them:
 *
 *   - Walmart wraps every size tile in a <div role="presentation"> of its own,
 *     so no two tiles share a parent, and truncates a long list behind "View all
 *     N" (7 of the benchmark's 28 listings). Its product data is the
 *     <script id="__NEXT_DATA__"> Next.js serves: `variantCriteria` names the
 *     size and colour choices, `variantsMap` every variant with its stock.
 *   - Macy's prints band and cup as two rows of radio tiles, which cannot say
 *     which pairs exist, and its JSON-LD offers give the band alone ("42" for
 *     42DDD). Its product data is Nuxt's <script id="__NUXT_DATA__"> payload:
 *     every UPC with its colour, its SIZE ("42DDD") and whether it is available.
 *   - Nordstrom's size control is a dropdown that renders nothing until it is
 *     opened. Its product data is the inline `window.__INITIAL_CONFIG__ = {...}`
 *     script: per colour ("coreChoice"), every item's printed size ("34 B") and
 *     its SKU's availability.
 *
 * Each was checked against every benchmark listing whose full capture survives
 * (50 of the 54 captured by the benchmark's own Chrome): the sizes and stock read
 * here for the colour on screen are the benchmark's own ground truth,
 * benchmark/lib/truth.js, size for size.
 *
 * THE CONTRACT. Each reader returns the same shape the generic harvest does, one
 * cluster of {label, disabled} per size option, so everything downstream reads
 * these options exactly as it reads a page's buttons: Phase 362's size-label
 * reader, the brand's cup letters (cupDisplay.js), Phase 363's reading of a
 * listing's own letters, the combined band/cup grid and the letter grid. Only
 * the sizes made in the colour on screen are listed, so a pair the listing does
 * not make is never an option, and `disabled` is true for a made size the data
 * does not say is available.
 *
 * NEVER A GUESS. Every reader refuses, and content.js then reads the page as it
 * did before this phase, when:
 *   - the data is missing or does not parse;
 *   - the data describes another page. All three are single-page apps whose
 *     product data is written once, on a full load, and not rewritten when the
 *     shopper moves to another product (the Phase 221 finding on Fabletics), so
 *     the id the data describes must be the id in the page's own address;
 *   - which colour is on screen cannot be told;
 *   - no size choice is found.
 *
 * Pure: content.js hands in the script text and the page facts it reads (the
 * address's product id, the selected colour), and nothing here touches the DOM,
 * so each reader runs in Node's tests exactly as on the page.
 */

/**
 * The JSON object or array starting at the first "{" or "[" at or after `from`,
 * found string-aware, so a brace inside a string never ends it. Null when
 * nothing parses.
 *
 * @param {string} text
 * @param {number} from
 * @returns {object|Array|null}
 */
function _rpdJsonAt(text, from) {
  if (typeof text !== 'string') return null;
  let i = Math.max(0, from || 0);
  while (i < text.length && text[i] !== '{' && text[i] !== '[') i += 1;
  if (i >= text.length) return null;
  const open = text[i];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  for (let j = i; j < text.length; j += 1) {
    const ch = text[j];
    if (inString) {
      if (ch === '\\') { j += 1; continue; }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        try { return JSON.parse(text.slice(i, j + 1)); } catch (err) { return null; }
      }
    }
  }
  return null;
}

/**
 * Nuxt's payload (devalue): one flat array, where an object's or array's
 * members are indexes into it and index 0 is the root. Wrappers Nuxt adds for
 * its own reactivity ("Reactive", "Ref" and the like) are unwrapped; a Set is an
 * array, a Map an object. The same rebuild benchmark/lib/truth.js uses.
 *
 * @param {Array} arr
 * @returns {*}
 */
function _rpdUnflattenNuxt(arr) {
  if (!Array.isArray(arr) || !arr.length) return null;
  const WRAPPERS = ['Reactive', 'ShallowReactive', 'Ref', 'ShallowRef', 'EmptyRef', 'EmptyShallowRef', 'NuxtError'];
  const cache = new Map();
  const get = (i) => {
    if (typeof i !== 'number') return i;
    if (i < 0 || i >= arr.length) return undefined;
    if (cache.has(i)) return cache.get(i);
    const v = arr[i];
    if (v === null || typeof v !== 'object') { cache.set(i, v); return v; }
    if (Array.isArray(v)) {
      if (typeof v[0] === 'string' && WRAPPERS.includes(v[0])) {
        const r = get(v[1]); cache.set(i, r); return r;
      }
      if (v[0] === 'Set') { const r = []; cache.set(i, r); v.slice(1).forEach((x) => r.push(get(x))); return r; }
      if (v[0] === 'Map') { const r = {}; cache.set(i, r); for (let k = 1; k < v.length; k += 2) r[get(v[k])] = get(v[k + 1]); return r; }
      if (v[0] === 'Date') { cache.set(i, v[1]); return v[1]; }
      const r = []; cache.set(i, r); v.forEach((x) => r.push(get(x))); return r;
    }
    const r = {}; cache.set(i, r);
    Object.keys(v).forEach((k) => { r[k] = get(v[k]); });
    return r;
  };
  return get(0);
}

/** Every object under `root` passing `test`, depth-bounded, each visited once. */
function _rpdFindAll(root, test, maxDepth) {
  const found = [];
  const seen = new Set();
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > maxDepth || seen.has(o)) return;
    seen.add(o);
    if (!Array.isArray(o) && test(o)) { found.push(o); return; }
    Object.keys(o).forEach((k) => walk(o[k], depth + 1));
  };
  walk(root, 0);
  return found;
}

var _rpdRefuse = (reason) => ({ ok: false, reason });

/**
 * One option per size, in the order first seen, a size in stock if any of its
 * variants is. `sizes` is [{label, inStock}], possibly repeating a label.
 */
function _rpdOptions(sizes) {
  const order = [];
  const inStock = new Map();
  // Phase 446: a size whose data states nothing definite of its stock.
  const unknown = new Set();
  sizes.forEach((size) => {
    const label = String(size.label || '').trim();
    if (!label) return;
    if (!inStock.has(label)) { order.push(label); inStock.set(label, false); }
    if (size.inStock === true) inStock.set(label, true);
    if (size.stockUnknown === true) unknown.add(label);
  });
  return order.map((label) => ({ label, disabled: !inStock.get(label), fromProductData: true, ...(!inStock.get(label) && unknown.has(label) ? { stockUnknown: true } : {}) }));
}

/**
 * Phase 366, Part 2: every other colour of the listing, each with its own size
 * options in the shape above, from the same data the colour on screen was read
 * from. Only colours with a name and at least one size are kept, in the data's
 * own order. Nothing is guessed: a colour is named as the data names it.
 *
 * @param {Array<{colour:string, sizes:Array<{label:string, inStock:boolean}>}>} colours
 * @returns {Array<{colour:string, options:Array}>}
 */
function _rpdOtherColours(colours) {
  return colours
    .map(({ colour, sizes }) => ({ colour: typeof colour === 'string' ? colour.trim() : '', options: _rpdOptions(sizes) }))
    .filter((c) => c.colour && c.options.length);
}

// ---------------------------------------------------------------------------
// Walmart
// ---------------------------------------------------------------------------

// A criterion naming a size: "Clothing Size", "Bra Size", "Bra Cup Size", and a
// band or cup on its own. Colour, count and pack choices name none of these.
var _rpdWalmartSizeName = /(^|[^a-z])(size|band|cup)([^a-z]|$)/i;
// Phase 371, Part 2.4: except a pack choice that calls itself a size. Exerin's
// "Pack Size" (id multipack_quantity, "Single") matched the pattern above and
// was read as a second size criterion, so every size came out "36BSingle". It
// is held like the colour: the value on screen, or its only value.
var _rpdWalmartPackName = /(^|[^a-z])(pack|multipack|quantity|count)([^a-z]|$)/i;

/**
 * Walmart's size options for the variant on screen.
 *
 * Read from `props.pageProps.initialData.data.product`, benchmark-checked on 28
 * listings in 2026-09-26's captures. Every other criterion (the colour) is held
 * at the value the page shows selected: the tile marked aria-checked, whose id
 * is the value's own id ("actual_color-nude"), or, where no tile says, the
 * variant the address names, then the product's own selectedVariantIds. A size
 * is listed when some variant with it and those values exists, and is in stock
 * when one of them is IN_STOCK. Any other status is not read as in stock.
 *
 * Two size criteria (a band and a cup chosen apart) are read as their pairs,
 * "34" and "B" as "34B", so only the pairs the variants exist in are listed.
 *
 * @param {string} nextDataText - the text of <script id="__NEXT_DATA__">
 * @param {{itemId:(string|null), selectedValueIds:string[]}} page - the address's
 *   item id (the last path segment on /ip/.../<id>), and the ids of every
 *   variant tile the page marks aria-checked
 * @returns {{ok:true, options:Array, brand:(string|null), colour:string, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readWalmartSizeOptions(nextDataText, page) {
  let data;
  try { data = JSON.parse(nextDataText); } catch (err) { return _rpdRefuse('the page data is not JSON'); }
  const product = data && data.props && data.props.pageProps && data.props.pageProps.initialData
    && data.props.pageProps.initialData.data && data.props.pageProps.initialData.data.product;
  if (!product || typeof product !== 'object') return _rpdRefuse('the page data holds no product');
  const variants = Object.keys(product.variantsMap || {}).map((k) => product.variantsMap[k])
    .filter((v) => v && Array.isArray(v.variants));
  const itemId = page && page.itemId ? String(page.itemId) : null;
  const ownItem = itemId && String(product.usItemId || '') === itemId;
  const namedVariant = itemId ? variants.find((v) => String(v.usItemId || '') === itemId) : null;
  if (!itemId || (!ownItem && !namedVariant)) {
    return _rpdRefuse("the page data describes another item than the one in the page's address");
  }

  const criteria = (product.variantCriteria || []).filter((c) => c && Array.isArray(c.variantList));
  const sizeCriteria = criteria.filter((c) => _rpdWalmartSizeName.test(`${c.name || ''} ${c.id || ''}`)
    && !/colou?r/i.test(`${c.name || ''} ${c.id || ''}`) && !_rpdWalmartPackName.test(`${c.name || ''} ${c.id || ''}`.replace(/_/g, ' ')));
  if (!sizeCriteria.length) return _rpdRefuse('the listing has no size choice');
  if (sizeCriteria.length > 2) return _rpdRefuse('more than two size choices, which no reading here pairs');
  const otherCriteria = criteria.filter((c) => !sizeCriteria.includes(c));

  // The value each other criterion is showing.
  const onScreen = new Set((page && Array.isArray(page.selectedValueIds)) ? page.selectedValueIds : []);
  const fromAddress = namedVariant ? namedVariant.variants : (ownItem ? (variants.find((v) => v.id === product.id) || {}).variants || [] : []);
  const fromData = Array.isArray(product.selectedVariantIds) ? product.selectedVariantIds : [];
  const held = [];
  for (const criterion of otherCriteria) {
    const ids = criterion.variantList.map((v) => v.id);
    // The first source naming any value decides, and it must name one: a page
    // marking two colours chosen is not read past.
    const pick = [onScreen, new Set(fromAddress), ownItem ? new Set(fromData) : new Set()]
      .map((set) => ids.filter((id) => set.has(id)))
      .find((hits) => hits.length > 0);
    if (pick && pick.length > 1) return _rpdRefuse(`the page marks more than one ${criterion.name || criterion.id} chosen`);
    if (!pick) {
      if (ids.length === 1) { held.push(ids[0]); continue; }
      return _rpdRefuse(`which ${criterion.name || criterion.id} is on screen is not known`);
    }
    held.push(pick[0]);
  }

  const sizesFor = (values) => {
    const inColour = variants.filter((v) => values.every((id) => v.variants.includes(id)));
    const sizes = [];
    if (sizeCriteria.length === 1) {
      sizeCriteria[0].variantList.forEach((value) => {
        const matches = inColour.filter((v) => v.variants.includes(value.id));
        if (!matches.length) return;
        sizes.push({ label: value.name, inStock: matches.some((v) => v.availabilityStatus === 'IN_STOCK') });
      });
    } else {
      const [first, second] = sizeCriteria;
      first.variantList.forEach((a) => second.variantList.forEach((b) => {
        const matches = inColour.filter((v) => v.variants.includes(a.id) && v.variants.includes(b.id));
        if (!matches.length) return;
        sizes.push({ label: `${a.name}${b.name}`, inStock: matches.some((v) => v.availabilityStatus === 'IN_STOCK') });
      }));
    }
    return { sizes, variantCount: inColour.length };
  };
  const shown = sizesFor(held);
  const options = _rpdOptions(shown.sizes);
  if (!options.length) return _rpdRefuse('no size is made in the colour on screen');
  // Phase 371: a pack choice with one value (Exerin's "Single") is no choice at
  // all, so the colour and the other colours read as if it were not there.
  const chosen = otherCriteria.filter((c) => !(_rpdWalmartPackName.test(`${c.name || ''} ${c.id || ''}`.replace(/_/g, ' ')) && c.variantList.length === 1));
  const colour = chosen.map((c) => (c.variantList.find((v) => held.includes(v.id)) || {}).name).filter(Boolean).join(', ');
  // Phase 366, Part 2: the listing's other colours, each read the same way.
  // Only where the one criterion besides size is the colour; a listing that
  // varies in anything else as well names no other colour.
  const colourCriterion = (chosen.length === 1 && /colou?r/i.test(`${chosen[0].name || ''} ${chosen[0].id || ''}`))
    ? chosen[0] : null;
  const otherColours = colourCriterion
    ? _rpdOtherColours(colourCriterion.variantList.filter((v) => v && !held.includes(v.id))
      .map((v) => ({ colour: v.name, sizes: sizesFor([v.id]).sizes })))
    : [];
  return {
    ok: true,
    options,
    brand: typeof product.brand === 'string' && product.brand.trim() ? product.brand.trim() : null,
    // Phase 378, Part 2.2: who sells the listing, which the brand field is
    // weighed against (src/brandMatcher.js brandFieldSetAside()).
    seller: ([product.sellerDisplayName, product.sellerName].find((v) => typeof v === 'string' && v.trim()) || '').trim() || null,
    colour,
    otherColours,
    source: 'walmart __NEXT_DATA__ variantCriteria and variantsMap',
    variantCount: shown.variantCount,
  };
}

// ---------------------------------------------------------------------------
// Macy's
// ---------------------------------------------------------------------------

var _rpdAttr = (upc, name) => {
  const hit = (Array.isArray(upc.attributes) ? upc.attributes : []).find((a) => a && a.name === name);
  return hit && typeof hit.value === 'string' ? hit.value.trim() : '';
};

/**
 * Macy's size options for the colour on screen.
 *
 * Read from the one product in the payload with `relationships.upcs` and
 * `traits.colors` whose id is the address's ID parameter, benchmark-checked on
 * 24 listings. A UPC is one colour and one size: its SIZE attribute ("42DDD",
 * "XL"), or, where there is none, its band and cup attributes joined, the
 * benchmark's own reading. It is in stock when its `availability.available` is
 * true.
 *
 * The colour is the checked colour swatch (a radio whose value is the colour's
 * id), or, where none is checked, the product's own selectedColor, which the
 * page loaded with; a product sold in one colour needs neither.
 *
 * @param {string} nuxtDataText - the text of <script id="__NUXT_DATA__">
 * @param {{productId:(string|null), checkedColourIds:string[]}} page
 * @returns {{ok:true, options:Array, brand:(string|null), colour:(string|null), source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readMacysSizeOptions(nuxtDataText, page) {
  let payload;
  try { payload = JSON.parse(nuxtDataText); } catch (err) { return _rpdRefuse('the page data is not JSON'); }
  const root = _rpdUnflattenNuxt(payload);
  if (!root) return _rpdRefuse('the page data is empty');
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  // Read 2026-09-26: the payload carries the product twice, in the page's data
  // and in a store Nuxt keeps prices in, the same UPCs in each. Copies that
  // disagree are refused.
  const upcsOf = (o) => (Array.isArray(o.relationships.upcs) ? o.relationships.upcs : Object.values(o.relationships.upcs))
    .filter((u) => u && typeof u === 'object');
  const products = _rpdFindAll(root, (o) => o.relationships && o.relationships.upcs && o.traits && o.traits.colors, 14)
    .filter((o) => String(o.id) === productId);
  if (!products.length) return _rpdRefuse("the page data holds no product with the id in the page's address");
  const signature = (o) => JSON.stringify(upcsOf(o).map((u) => [u.traits && u.traits.colors ? u.traits.colors.selectedColor : null,
    _rpdAttr(u, 'SIZE'), _rpdAttr(u, 'BRA_BAND_SIZE_T'), _rpdAttr(u, 'WOMEN_BRA_CUP_SIZE_T'), !!(u.availability && u.availability.available === true)]));
  if (new Set(products.map(signature)).size !== 1) return _rpdRefuse("the page data's copies of the product disagree about its sizes");
  const product = products[0];
  const upcs = upcsOf(product);
  const colourOf = (u) => (u.traits && u.traits.colors && u.traits.colors.selectedColor != null ? String(u.traits.colors.selectedColor) : null);
  const colours = new Set(upcs.map(colourOf).filter((c) => c !== null));

  const checked = [...new Set(((page && page.checkedColourIds) || []).map(String))].filter((id) => colours.has(id));
  let colour = null;
  if (checked.length === 1) colour = checked[0];
  else if (checked.length === 0 && product.traits.colors.selectedColor != null && colours.has(String(product.traits.colors.selectedColor))) colour = String(product.traits.colors.selectedColor);
  else if (checked.length === 0 && colours.size === 1) colour = [...colours][0];
  if (colour === null) return _rpdRefuse('which colour is on screen is not known');

  const sizesIn = (id) => upcs.filter((u) => colourOf(u) === id).map((u) => ({
    label: _rpdAttr(u, 'SIZE') || [_rpdAttr(u, 'BRA_BAND_SIZE_T'), _rpdAttr(u, 'WOMEN_BRA_CUP_SIZE_T')].filter(Boolean).join(''),
    inStock: !!(u.availability && u.availability.available === true),
  }));
  const sizes = sizesIn(colour);
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  const colourMap = product.traits.colors.colorMap || {};
  const brand = product.detail && product.detail.brand && typeof product.detail.brand.name === 'string' ? product.detail.brand.name.trim() : null;
  return {
    ok: true,
    options,
    brand: brand || null,
    colour: (colourMap[colour] && colourMap[colour].name) || null,
    // Phase 366, Part 2: every other colour's UPCs, named by the colour map.
    otherColours: _rpdOtherColours([...colours].filter((id) => id !== colour)
      .map((id) => ({ colour: (colourMap[id] && colourMap[id].name) || '', sizes: sizesIn(id) }))),
    source: "macy's __NUXT_DATA__ upcs",
    variantCount: sizes.length,
  };
}

// ---------------------------------------------------------------------------
// Nordstrom
// ---------------------------------------------------------------------------

/**
 * Nordstrom's size options for the colour on screen.
 *
 * Read from `productDisplay.productDisplaysById.entities[<id>]` of the inline
 * `window.__INITIAL_CONFIG__ = {...}` script, the id being the address's own
 * (/s/<name>/<id>), benchmark-checked on 30 listings. Each colour is a
 * coreChoice, and each of its items one size: `concatenatedDisplaySize` as the
 * dropdown prints it ("34 B", "X-Large"), or its two size dimensions joined. An
 * item is in stock when one of its SKU's propositions says isAvailable.
 *
 * The colour is the checked radio named "color", whose value is the coreChoice's
 * id; a product in one colour needs none. Nordstrom's `sizeFinders` text ("38G
 * US, 38F UK") is not read: it is its own generic conversion, printed the same
 * for a UK-lettered Freya as for Wacoal, not the listing's size.
 *
 * @param {string} scriptText - the text of the script that sets window.__INITIAL_CONFIG__
 * @param {{productId:(string|null), checkedColourValues:string[]}} page
 * @returns {{ok:true, options:Array, brand:(string|null), colour:(string|null), source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readNordstromSizeOptions(scriptText, page) {
  if (typeof scriptText !== 'string') return _rpdRefuse('no page data');
  const at = scriptText.indexOf('__INITIAL_CONFIG__');
  if (at === -1) return _rpdRefuse('no page data');
  const config = _rpdJsonAt(scriptText, scriptText.indexOf('=', at));
  if (!config) return _rpdRefuse('the page data is not JSON');
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  const entities = config.productDisplay && config.productDisplay.productDisplaysById && config.productDisplay.productDisplaysById.entities;
  const entity = entities && entities[productId];
  if (!entity || typeof entity !== 'object') return _rpdRefuse("the page data holds no product with the id in the page's address");
  const withItems = (Array.isArray(entity.coreProducts) ? entity.coreProducts : [])
    .filter((p) => p && Array.isArray(p.coreChoices) && p.coreChoices.some((c) => c && Array.isArray(c.items) && c.items.length));
  if (withItems.length !== 1) return _rpdRefuse(`the product lists ${withItems.length} sized products, where one was expected`);
  const choices = withItems[0].coreChoices.filter((c) => c && Array.isArray(c.items));

  const checked = [...new Set(((page && page.checkedColourValues) || []).map(String))]
    .filter((value) => choices.some((c) => String(c.coreChoiceId) === value));
  let choice = null;
  if (checked.length === 1) choice = choices.find((c) => String(c.coreChoiceId) === checked[0]);
  else if (checked.length === 0 && choices.length === 1) choice = choices[0];

  const dim = (d) => (d && typeof d.label === 'string' ? d.label.trim() : '');
  const sizesOf = (c) => c.items.filter((item) => item && typeof item === 'object').map((item) => ({
    label: (typeof item.concatenatedDisplaySize === 'string' && item.concatenatedDisplaySize.trim())
      || [dim(item.sizeDimension1), dim(item.sizeDimension2)].filter(Boolean).join(' '),
    inStock: ((item.sku && Array.isArray(item.sku.propositions)) ? item.sku.propositions : [])
      .some((p) => p && p.availability && p.availability.isAvailable === true),
  }));
  // Phase 538 (the store sweep's Stage 2b, fix 5): for the swim and underwear reader only (`sharedSizesWhenColourUnknown`),
  // no colour marked on screen and every colour listing the same sizes: those sizes, no stock claimed (each colour's stock
  // differs). Nordstrom's Miraclesuit one-piece and Hanky Panky thong read no sizes. The bra card's read is unchanged.
  if (!choice && checked.length === 0 && page && page.sharedSizesWhenColourUnknown === true && choices.length > 1) {
    const lists = choices.map((c) => sizesOf(c).map((x) => x.label).filter(Boolean));
    const keys = new Set(lists.map((l) => l.join('|')));
    if (keys.size === 1 && lists[0].length) {
      return withDrawnSpelling({
        ok: true,
        options: lists[0].map((label) => ({ label, disabled: false, fromProductData: true, stockUnknown: true })),
        brand: typeof entity.labelDisplayName === 'string' && entity.labelDisplayName.trim() ? entity.labelDisplayName.trim() : null,
        colour: null,
        stockUnread: true,
        source: 'nordstrom __INITIAL_CONFIG__ coreChoices, the sizes every colour shares (no colour marked on screen; stock not read)',
        variantCount: lists[0].length,
      }, page && page.drawnSpellings);
    }
  }
  if (!choice) return _rpdRefuse('which colour is on screen is not known');
  const sizes = sizesOf(choice);
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  // Phase 480 (Dan's answer 4): each size named as the button drawn for it says.
  return withDrawnSpelling({
    ok: true,
    options,
    brand: typeof entity.labelDisplayName === 'string' && entity.labelDisplayName.trim() ? entity.labelDisplayName.trim() : null,
    colour: typeof choice.displayColorDescription === 'string' ? choice.displayColorDescription : null,
    // Phase 366, Part 2: every other coreChoice, by its own colour description.
    otherColours: _rpdOtherColours(choices.filter((c) => c !== choice)
      .map((c) => ({ colour: typeof c.displayColorDescription === 'string' ? c.displayColorDescription : '', sizes: sizesOf(c) }))),
    source: 'nordstrom __INITIAL_CONFIG__ coreChoices',
    variantCount: sizes.length,
  }, page && page.drawnSpellings);
}

/**
 * Phase 480, Dan's answer 4 (2026-11-12): "the card says what the buttons she
 * taps say." Nordstrom Rack's phone page draws its letter sizes short ("M"),
 * each radio's value the page data's word ("Medium"); the card names each size
 * as its button does. A size is respelled only where every button drawn for it
 * (its radio's value the size's label) shows the same text, and that text is
 * nothing but the same letter size (src/sizeLabelReader.js readSizeLabel()); a
 * band and cup size, a button saying more than its size, or buttons that
 * disagree leave the data's word. Only the spelling changes, never the stock;
 * the other colours' sizes take the same spellings.
 *
 * @param {object} read - a reader's answer ({ok, options, otherColours, ...})
 * @param {Array<{value:string, text:string}>} drawn - the size radios drawn for the product
 * @returns {object} the same answer, its labels spelled as the buttons
 */
function withDrawnSpelling(read, drawn) {
  if (!read || read.ok !== true || !Array.isArray(drawn) || !drawn.length) return read;
  const readLabel = (typeof readSizeLabel === 'function') ? readSizeLabel : require('./sizeLabelReader').readSizeLabel;
  const tidy = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const texts = new Map();
  drawn.forEach((d) => {
    if (!d) return;
    const value = tidy(d.value);
    if (!value) return;
    if (!texts.has(value)) texts.set(value, new Set());
    texts.get(value).add(tidy(d.text));
  });
  const spelling = (label) => {
    const said = texts.get(tidy(label));
    if (!said || said.size !== 1) return label;
    const text = [...said][0];
    if (!text || text === label) return label;
    const own = readLabel(label);
    const shown = readLabel(text);
    if (own.system !== 'letter' || shown.system !== 'letter' || own.letter !== shown.letter || shown.noise.length) return label;
    return text;
  };
  const respell = (options) => options.map((o) => (o && typeof o.label === 'string' ? { ...o, label: spelling(o.label) } : o));
  return {
    ...read,
    options: respell(read.options || []),
    ...(Array.isArray(read.otherColours) ? { otherColours: read.otherColours.map((c) => ({ ...c, options: respell(c.options || []) })) } : {}),
  };
}

/**
 * Phase 456 (Phase 455's triage, T1): Nordstrom reached from its own search,
 * as the Shop tab reaches it. The page keeps the search page's data, which names
 * no product (`productDisplaysById.entities` empty), so readNordstromSizeOptions()
 * refuses; but the page draws the colour on screen's size radios (named
 * "size-<the address's id>", each value as the dropdown prints it, "32 F"), and
 * marks each one it can't sell in that colour with its design system's disabled
 * border, `--ndls-color-border-disabled`, on the label (read on Dan's Norah in
 * Ros Rg: exactly its 6 sizes left unmarked, as its own page data says on the
 * same listing opened directly). content.js reads the radios and that mark;
 * where the page defines no such border, every size's stock is unknown.
 *
 * @param {{productId:(string|null), radios:Array<{value:string, marked:(boolean|null)}>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:null, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readNordstromDrawnSizes(page) {
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  const radios = (page && Array.isArray(page.radios)) ? page.radios : [];
  if (!radios.length) return _rpdRefuse("the page draws no size for the address's product");
  const sizes = radios.filter((r) => r && typeof r.value === 'string' && r.value.trim())
    .map((r) => ({ label: r.value.replace(/\s+/g, ' ').trim(), inStock: r.marked === false, ...(r.marked !== true && r.marked !== false ? { stockUnknown: true } : {}) }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse("the page draws no size for the address's product");
  // Phase 480 (Dan's answer 4): each size named as its button's label says, where the label's text is read.
  return withDrawnSpelling({ ok: true, options, brand: null, colour: null, source: "nordstrom size buttons drawn for the address's product, their disabled border", variantCount: sizes.length },
    radios.filter((r) => r && typeof r.text === 'string').map((r) => ({ value: r.value, text: r.text })));
}

/**
 * Phase 466 (Dan's batch 7, his computer page of 2026-10-27, Chrome 156): Nordstrom
 * reached from its own search on a computer draws its sizes as a closed dropdown,
 * `#size-filter-<the address's id>-anchor`, whose only text is the size picked
 * ("32 DDD"); its options aren't in the page while it's closed, and its page data
 * names no product. Only that picked size is read, by the listing's id, never
 * another product's dropdown; it states nothing of stock (no stock words on the
 * page, and the Add to Bag button reads the same whatever is picked, as far as one
 * page shows), and Measured doesn't open the dropdown.
 *
 * @param {{productId:(string|null), anchors:Array<{id:string, text:string}>}} page
 * @returns {{ok:true, printed:string, label:string, source:string}|{ok:false, reason:string}}
 */
function readNordstromPickedSize(page) {
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  const mine = ((page && Array.isArray(page.anchors)) ? page.anchors : []).filter((a) => a && a.id === `size-filter-${productId}-anchor`);
  if (mine.length !== 1) return _rpdRefuse(mine.length ? 'the page draws two size dropdowns for the product' : "the page draws no size dropdown for the address's product");
  const printed = String(mine[0].text || '').replace(/\s+/g, ' ').trim();
  const m = printed.match(/^(\d{2})\s?([A-Z]{1,4})$/i);
  if (!m) return _rpdRefuse('the dropdown shows no band and cup size picked');
  return { ok: true, printed, label: `${m[1]}${m[2].toUpperCase()}`, source: "nordstrom size dropdown drawn for the address's product, closed" };
}

// ---------------------------------------------------------------------------
// Boux Avenue (Phase 368)
// ---------------------------------------------------------------------------

/**
 * Boux Avenue's size options on its own store, the only place the brand sells
 * (Salesforce Commerce Cloud, read live 2026-09-27 on 148 bra pages). The page
 * prints band and cup as two rows of buttons, which the harvest reads as two
 * clusters with no stock (Phase 368's capture: no size read at all). What the
 * page states, for the colour on screen, is on the buttons themselves:
 *
 *   - each band button's `data-cup-sizes-availability` lists the cups in stock
 *     at that band ("C,D,DD,E,F,FF,G" on Gracie's 30);
 *   - the "Size out of stock?" control's `data-notify-me-info` JSON lists the
 *     sold-out sizes (`nonSelectableSizes`, "30B"), and names the product it
 *     describes (`data-target-product`, the master id in the address).
 *
 * Their union is every size the colour is made in, printed as the store prints
 * it ("32DD", no space). Refused when the buttons are missing, when the notify
 * data names another product than the address (a quick view of a different
 * bra), or when neither lists a size. Boux prints UK cup letters; this reader
 * only reports them, and how they are read is the brand's and the listing's
 * business (src/cupDisplay.js, src/cupLetterSequence.js).
 *
 * @param {{productId:(string|null), bands:Array<{band:string, cups:string}>, notifyInfo:(string|null), targetProduct:(string|null)}} page
 * @returns {{ok:true, options:Array, brand:null, colour:(string|null), source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readBouxAvenueSizeOptions(page) {
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  const bands = (page && Array.isArray(page.bands)) ? page.bands : [];
  if (!bands.length) return _rpdRefuse('no band buttons carry their cups');
  if (page.targetProduct && String(page.targetProduct) !== productId) return _rpdRefuse("the size data names another product than the page's address");
  let info = null;
  if (typeof page.notifyInfo === 'string' && page.notifyInfo) {
    try { info = JSON.parse(page.notifyInfo); } catch (err) { return _rpdRefuse('the sold-out size data is not JSON'); }
  }
  const sizes = [];
  bands.forEach(({ band, cups }) => {
    const b = String(band || '').trim();
    if (!/^\d{2}$/.test(b)) return;
    String(cups || '').split(',').map((c) => c.trim()).filter(Boolean).forEach((cup) => sizes.push({ label: `${b}${cup}`, inStock: true }));
  });
  ((info && Array.isArray(info.nonSelectableSizes)) ? info.nonSelectableSizes : []).forEach((label) => {
    if (typeof label === 'string' && label.trim()) sizes.push({ label: label.trim(), inStock: false });
  });
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  return {
    ok: true,
    options,
    brand: null,
    colour: info && typeof info.selectedColor === 'string' ? info.selectedColor : null,
    source: 'bouxavenue band buttons + notify-me sold-out sizes',
    variantCount: sizes.length,
  };
}

// ---------------------------------------------------------------------------
// Aubade (Phase 368)
// ---------------------------------------------------------------------------

/**
 * Aubade's size options on its own store (Shopify, aubade.com/en-us, read live
 * 2026-09-27). Its size choice is a dropdown whose options (<button
 * role="option">) render nothing until it is opened, so the harvest, which
 * reads what is visible, read no size on any Aubade page. The page carries
 * several such dropdowns (the country picker, and one per recommended product
 * card); the product's own is the one whose container id names the main
 * product section (`popover-variant-dropdown-template--...__main-<id>-2`).
 * Each option's `value` is the size as printed ("32E", "S"), and a sold-out
 * option is classed `is-disabled` and carries a "Currently unavailable" label.
 *
 * content.js hands over that dropdown's options and nothing else. Refused
 * when there is not exactly one main dropdown, or it lists no size.
 *
 * @param {{mainDropdowns:number, options:Array<{value:string, disabled:boolean}>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:null, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readAubadeSizeOptions(page) {
  const count = page && Number.isInteger(page.mainDropdowns) ? page.mainDropdowns : 0;
  if (count !== 1) return _rpdRefuse(`the page carries ${count} main-product size dropdowns, where one was expected`);
  const sizes = ((page && Array.isArray(page.options)) ? page.options : [])
    .filter((o) => o && typeof o.value === 'string' && o.value.trim())
    .map((o) => ({ label: o.value.trim(), inStock: o.disabled !== true }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('the size dropdown lists no size');
  return { ok: true, options, brand: null, colour: null, source: 'aubade main-product size dropdown', variantCount: sizes.length };
}

// ---------------------------------------------------------------------------
// Torrid (Phase 429)
// ---------------------------------------------------------------------------

/**
 * Torrid's size options on its own store (Salesforce Commerce Cloud,
 * www.torrid.com). Dan's iPhone, 2026-10-12, in the app's Shop tab: the XO
 * Plunge Push-Up Smooth Bra gave his 38DDD at Possible Match, "Couldn't
 * confirm it on this listing", where the page shows 38DDD in stock. The
 * product's size list is a closed dropdown, `ul.swatches.size.hide` under
 * "Size:", which the page's own script opens only on a tap on that label
 * (app-pdp.min.js; its stylesheet's `.hide{display:none!important}`), so the
 * harvest, which reads what is shown, read no size, and her size was never
 * found on the listing. Every size the colour on screen is made in is in that
 * list, in Torrid's own letters ("38DDD", its F our G), and a sold-out one is
 * `li.emptyswatch.unselectable` (Phase 150, read live 2026-09-12; the
 * siteAdapters.js entry's soldOutOptionClasses).
 *
 * content.js hands over the product section's size list and nothing else.
 * Refused when there is not exactly one, or it lists no size.
 *
 * @param {{lists:number, options:Array<{label:string, disabled:boolean}>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:null, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readTorridSizeOptions(page) {
  const count = page && Number.isInteger(page.lists) ? page.lists : 0;
  if (count !== 1) return _rpdRefuse(`the product carries ${count} size lists, where one was expected`);
  const sizes = ((page && Array.isArray(page.options)) ? page.options : [])
    .filter((o) => o && typeof o.label === 'string' && o.label.trim())
    .map((o) => ({ label: o.label.trim(), inStock: o.disabled !== true }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('the size list names no size');
  return { ok: true, options, brand: null, colour: null, source: 'torrid product size list, read open or closed', variantCount: sizes.length };
}

// ---------------------------------------------------------------------------
// Aerie (Phase 446)
// ---------------------------------------------------------------------------

/**
 * Aerie's size options on its own store (www.ae.com, Phase 445's group E).
 * Read live 2026-10-19 on the Sunnie Full Coverage Lightly Lined Bra
 * (9792_8260_021): the product's size choice is a dropdown closed until tapped,
 * one `ul.dropdown-menu` in its add-to-bag block, each `li[data-value]` one SKU
 * of the colour on screen, its size in `span.sku-size` ("30A", "30 DD", "34 A"),
 * a sold-out one marked `visually-disabled` with a "Sold Out" note. The harvest
 * read none of it (Phase 436: "its closed dropdown"), so stock went unread.
 *
 * content.js hands over the add-to-bag block's size list and nothing else.
 * Refused when there is not exactly one, or it lists no size.
 *
 * @param {{lists:number, options:Array<{label:string, disabled:boolean}>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:null, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readAerieSizeOptions(page) {
  const count = page && Number.isInteger(page.lists) ? page.lists : 0;
  if (count !== 1) return _rpdRefuse(`the product carries ${count} size dropdowns, where one was expected`);
  const sizes = ((page && Array.isArray(page.options)) ? page.options : [])
    .map((o) => ({ label: String((o && o.label) || '').replace(/^(\d{2})\s+([A-Z]{1,4})$/i, '$1$2').replace(/\s+/g, ' ').trim(), inStock: !(o && o.disabled === true) }))
    .filter((o) => o.label);
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('the size dropdown lists no size');
  return { ok: true, options, brand: null, colour: null, source: 'aerie product size dropdown, read open or closed', variantCount: sizes.length };
}

// ---------------------------------------------------------------------------
// Marlies Dekkers (Phase 374)
// ---------------------------------------------------------------------------

/**
 * Marlies Dekkers' size options on its own store (Shopify, one host for every
 * market, read live 2026-09-28 on /en-us). Its product's size grid,
 * `fieldset.pdp-size-grid`, holds one <label> per size: a radio whose value is
 * the continental size ("70E") and whose `data-available` is its stock, and two
 * spans printing the size the shopper's market reads ("32DD" on /en-us, twice:
 * `pdp-size-grid__size` and `pdp-size-grid__size-local`). The harvest read the
 * two spans as one label ("32DD32DD") and so read no size on any of its pages.
 * The store's feed, JSON-LD and radio values are continental everywhere, which
 * this project cannot read as a band; the printed label is what the page says
 * to a US shopper.
 *
 * content.js hands over the one grid's options, the printed label and stock
 * of each. Refused when there is not exactly one grid, or it lists no size.
 *
 * @param {{grids:number, options:Array<{label:string, available:(string|null)}>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:null, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readMarliesDekkersSizeOptions(page) {
  const count = page && Number.isInteger(page.grids) ? page.grids : 0;
  if (count !== 1) return _rpdRefuse(`the page carries ${count} product size grids, where one was expected`);
  const sizes = ((page && Array.isArray(page.options)) ? page.options : [])
    .filter((o) => o && typeof o.label === 'string' && o.label.trim())
    .map((o) => ({ label: o.label.trim(), inStock: o.available === 'true' }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('the size grid lists no size');
  return { ok: true, options, brand: null, colour: null, source: 'marliesdekkers product size grid (printed label, data-available)', variantCount: sizes.length };
}

// ---------------------------------------------------------------------------
// Sweaty Betty (Phase 370)
// ---------------------------------------------------------------------------

/**
 * Sweaty Betty's size options on its own store (Salesforce Commerce Cloud under
 * a PWA Kit front end, read live 2026-09-27). Its bra pages print sizes as
 * buttons the harvest did not read (Phase 370's live check: no size and no
 * stock read on `main`, band/cup or letters), and its band/cup bras choose band
 * and cup apart, where a struck cup before a band is chosen matches neither
 * one band nor all of them. What the page states, for the colour on screen, is
 * its server-rendered page data, `<script id="mobify-data">`: the product
 * keyed by the colour group in the address ("SB10461_Black"), its size names
 * as printed ("32DD/E", "XS"), and every made variant with `orderable`.
 *
 * Refused when the data does not parse, holds no product for the address (a
 * move to another product inside the app, whose data is not rewritten), names
 * no colour, or lists no size in it.
 *
 * @param {string} mobifyText - the text of <script id="mobify-data">
 * @param {{productId:(string|null)}} page - the colour group in the address
 * @returns {{ok:true, options:Array, brand:(string|null), colour:string, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readSweatyBettySizeOptions(mobifyText, page) {
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product');
  const data = _rpdJsonAt(mobifyText || '', 0);
  if (!data) return _rpdRefuse('the page data does not parse');
  const holder = _rpdFindAll(data, (o) => o && o.productsById && typeof o.productsById === 'object', 8)[0];
  const product = holder && holder.productsById[productId];
  if (!product || !Array.isArray(product.variants) || !Array.isArray(product.variationAttributes)) return _rpdRefuse("the page data holds no product for the page's address");
  const colourValue = (Array.isArray(product.variationValues) ? product.variationValues : []).find((v) => v && v.id === 'color');
  const colour = colourValue && colourValue.valueId;
  if (!colour) return _rpdRefuse('the page data names no colour for the product');
  const sizeAttribute = product.variationAttributes.find((a) => a && a.id === 'size');
  const names = {};
  ((sizeAttribute && sizeAttribute.values) || []).forEach((v) => { if (v && v.value) names[v.value] = v.name; });
  const sizes = product.variants
    .filter((v) => v && v.variationValues && v.variationValues.color === colour && v.variationValues.size)
    .map((v) => ({ label: names[v.variationValues.size] || v.variationValues.size, inStock: v.orderable === true }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  return {
    ok: true,
    options,
    brand: typeof product.brand === 'string' ? product.brand : null,
    colour: colourValue.valueName || colour,
    source: 'sweatybetty mobify-data productsById variants',
    variantCount: sizes.length,
  };
}

// ---------------------------------------------------------------------------
// Marie Jo (Phase 370)
// ---------------------------------------------------------------------------

/**
 * Marie Jo's size options on its own store (Van de Velde's Next.js store, read
 * live 2026-09-27 on 459 bra, body and top pages). Its size tiles are drawn by
 * scripts after load and are not in the served page (Phase 370's live check:
 * no stock read on `main`). The page's own data, `<script id="__NEXT_DATA__">`,
 * carries the product on screen (`props.pageProps.product`, one colour, its id
 * the last segment of the address, "0120826NAT") and every SKU of it, each
 * printing its size in four systems and a stock count (capped at 5; 0 is sold
 * out, with or without a restock date). The US size is read, the size its US
 * store prints by default ("34DD"; its EU letters E and F are read through
 * cup_display where a page prints them).
 *
 * Refused when the data does not parse, describes another product than the
 * address, or lists no US size.
 *
 * @param {string} nextDataText - the text of <script id="__NEXT_DATA__">
 * @param {{productId:(string|null)}} page - the product id in the address
 * @returns {{ok:true, options:Array, brand:(string|null), colour:(string|null), source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readMarieJoSizeOptions(nextDataText, page) {
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product');
  const data = _rpdJsonAt(nextDataText || '', 0);
  const product = data && data.props && data.props.pageProps && data.props.pageProps.product;
  if (!product || !Array.isArray(product.skus)) return _rpdRefuse('the page data holds no product');
  if (String(product.id || '') !== productId) return _rpdRefuse("the page data describes another product than the page's address");
  const sizes = product.skus
    .filter((sku) => sku && sku.sizes && sku.sizes.US && typeof sku.sizes.US.size === 'string')
    .map((sku) => ({ label: sku.sizes.US.size, inStock: Number(sku.stock) > 0 }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no US size is listed');
  return { ok: true, options, brand: null, colour: null, source: 'mariejo __NEXT_DATA__ product skus', variantCount: sizes.length };
}

/**
 * Phase 456 (Phase 455's triage, T5): Marie Jo's store no longer serves
 * `__NEXT_DATA__` (read live 2026-10-22, the Tom Heartshape in Wengé loaded
 * directly and in the page it serves at the address), so the reader above read
 * nothing anywhere. The same SKU records now come in the page's streamed flight
 * data (inline `self.__next_f.push([1,"..."])` scripts, Next.js's app router):
 * a `"skus":[...]` list per product, each SKU's id its product code and size
 * ("0120826WENA070"), its sizes in four systems and its stock count. The US size
 * is read as before, a SKU with stock above 0 in stock. Only SKUs whose id begins
 * with the address's product code are read, so another colour's or product's
 * list on the page (a colour reached in-site appends its own) is never taken.
 *
 * Each text is a script's text: a flight push (its string decoded), or the inert
 * JSON benchmark/lib/minimize.js keeps of one (`{"skus":[...]}`).
 *
 * @param {string[]} texts
 * @param {{productId:(string|null)}} page
 * @returns {{ok:true, options:Array, brand:null, colour:null, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readMarieJoFlightSizes(texts, page) {
  const productId = page && page.productId ? String(page.productId).toUpperCase() : null;
  if (!productId) return _rpdRefuse('the page address names no product');
  const decoded = [];
  (Array.isArray(texts) ? texts : []).forEach((text) => {
    const t = String(text || '');
    const pushes = t.match(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g);
    if (pushes) {
      pushes.forEach((p) => { try { decoded.push(JSON.parse(p.slice(p.indexOf('"'), p.lastIndexOf('"') + 1))); } catch (err) { /* not a string */ } });
    } else decoded.push(t);
  });
  const joined = decoded.join('');
  const skus = [];
  let from = 0;
  for (let at = joined.indexOf('"skus":[', from); at !== -1; at = joined.indexOf('"skus":[', from)) {
    const start = at + '"skus":'.length;
    let depth = 0;
    let quoted = false;
    let end = -1;
    for (let i = start; i < joined.length; i += 1) {
      const ch = joined[i];
      if (quoted) { if (ch === '\\') i += 1; else if (ch === '"') quoted = false; continue; }
      if (ch === '"') quoted = true;
      else if (ch === '[' || ch === '{') depth += 1;
      else if (ch === ']' || ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
    }
    if (end === -1) break;
    try { (JSON.parse(joined.slice(start, end + 1)) || []).forEach((sku) => skus.push(sku)); } catch (err) { /* not a list */ }
    from = end + 1;
  }
  const own = skus.filter((sku) => sku && typeof sku.id === 'string' && sku.id.toUpperCase().startsWith(productId)
    && sku.sizes && sku.sizes.US && typeof sku.sizes.US.size === 'string');
  if (!own.length) return _rpdRefuse("the page data names no size for the address's product");
  const seen = new Set();
  const sizes = own.filter((sku) => { if (seen.has(sku.id)) return false; seen.add(sku.id); return true; })
    .map((sku) => ({ label: sku.sizes.US.size.trim(), inStock: typeof sku.stock === 'number' && sku.stock > 0 }));
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse("the page data names no size for the address's product");
  return { ok: true, options, brand: null, colour: null, source: "mariejo flight data skus for the address's product", variantCount: sizes.length };
}

// ---------------------------------------------------------------------------
// Halara (Phase 375)
// ---------------------------------------------------------------------------

/**
 * Halara's size options on its own US store (www.halara.com, read live
 * 2026-09-28). Its size tiles print the letter with its US dress size beside it
 * ("XS(2/4)", "L(12)"), which no size reader reads, so `main` read no stock
 * there ("Availability not tracked"). The store serves two front ends for the
 * same address (a Next.js page, and a React Router page that some loads are
 * redirected to with "?h_pdp_307=1"), and both carry the same JSON-LD
 * ProductGroup: its `url` (the product's own address) and `hasVariant`, one
 * Product per colour and size, each with `color`, `size` ("XS" to "XL") and an
 * Offer whose `availability` is schema.org's InStock or OutOfStock. The colour
 * on screen is the name the page prints beside "Color"; its tiles' sold-out
 * marks matched the Offers size for size on the pages read.
 *
 * Refused when no ProductGroup parses, it describes another product than the
 * address, the colour on screen is not named or not in it, or it lists no size.
 *
 * @param {string[]} jsonLdTexts - the text of every <script type="application/ld+json">
 * @param {{productId:(string|null), colourName:(string|null)}} page - the
 *   handle in the address, and the colour name the page shows
 * @returns {{ok:true, options:Array, brand:(string|null), colour:string, source:string, variantCount:number, otherColours:Array}|{ok:false, reason:string}}
 */
function readHalaraSizeOptions(jsonLdTexts, page) {
  const productId = page && page.productId ? String(page.productId).toLowerCase() : null;
  if (!productId) return _rpdRefuse('the page address names no product');
  const groups = [];
  (Array.isArray(jsonLdTexts) ? jsonLdTexts : []).forEach((text) => {
    const data = _rpdJsonAt(text || '', 0);
    (Array.isArray(data) ? data : [data]).forEach((node) => { if (node && node['@type'] === 'ProductGroup' && Array.isArray(node.hasVariant)) groups.push(node); });
  });
  if (groups.length !== 1) return _rpdRefuse(`the page carries ${groups.length} product groups`);
  const group = groups[0];
  const handle = (String(group.url || '').match(/\/products\/([^/?#]+)/) || [])[1];
  if (!handle || decodeURIComponent(handle).toLowerCase() !== productId) return _rpdRefuse("the page data describes another product than the page's address");
  const shown = page && typeof page.colourName === 'string' ? page.colourName.trim() : '';
  if (!shown) return _rpdRefuse('the page names no colour on screen');
  const byColour = new Map();
  group.hasVariant.forEach((v) => {
    if (!v || typeof v.color !== 'string' || typeof v.size !== 'string') return;
    const offer = Array.isArray(v.offers) ? v.offers[0] : v.offers;
    const colour = v.color.trim();
    if (!byColour.has(colour)) byColour.set(colour, []);
    // Phase 446: schema.org's LimitedAvailability is orderable (Zara prints it
    // "Few items left"), so it is in stock; OutOfStock, SoldOut and
    // Discontinued are sold out; anything else (no offer, a pre-order or
    // back-order) is neither, and says nothing of the listing as a whole.
    const availability = String((offer && offer.availability) || '');
    const inStockNow = !!offer && /schema\.org\/(InStock|LimitedAvailability)$/.test(availability);
    const soldOut = !!offer && /schema\.org\/(OutOfStock|SoldOut|Discontinued)$/.test(availability);
    byColour.get(colour).push({ label: v.size.trim(), inStock: inStockNow, ...(!inStockNow && !soldOut ? { stockUnknown: true } : {}) });
  });
  const sizes = byColour.get(shown);
  if (!sizes) return _rpdRefuse('the colour on screen is not in the page data');
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  return {
    ok: true,
    options,
    brand: null,
    colour: shown,
    source: 'halara JSON-LD ProductGroup hasVariant offers',
    variantCount: sizes.length,
    otherColours: _rpdOtherColours([...byColour.keys()].filter((c) => c !== shown).map((c) => ({ colour: c, sizes: byColour.get(c) }))),
  };
}

// ---------------------------------------------------------------------------
// Zara (Phase 377)
// ---------------------------------------------------------------------------

/**
 * Zara's size options on its own US store (www.zara.com/us, read live
 * 2026-09-28). `main` read its labels ("34C (US 34C)", "M") but no stock
 * ("Availability not tracked"), though its Lace Triangle Bra had XS and L sold
 * out. Every product page carries one JSON-LD ProductGroup: its
 * `productGroupID` (the eight digits after "-p" in the address) and
 * `hasVariant`, one Product per colour and size, each with `color`, `size`
 * (its printed label) and an Offer whose `availability` is schema.org's
 * InStock or OutOfStock, the same shape Halara's is. The colour on screen is
 * the one its page title names ("LACE TRIANGLE BRA - Violet | ZARA United
 * States"); its own product data (viewPayload) gave the same sizes and stock
 * on the pages read.
 *
 * Refused when no ProductGroup parses, it describes another product than the
 * address, the colour on screen is not named or not in it, or it lists no size.
 *
 * @param {string[]} jsonLdTexts - the text of every <script type="application/ld+json">
 * @param {{productId:(string|null), colourName:(string|null)}} page - the
 *   eight-digit product number in the address, and the colour the title names
 * @returns {{ok:true, options:Array, brand:(string|null), colour:string, source:string, variantCount:number, otherColours:Array}|{ok:false, reason:string}}
 */
function readZaraSizeOptions(jsonLdTexts, page) {
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product');
  const groups = [];
  (Array.isArray(jsonLdTexts) ? jsonLdTexts : []).forEach((text) => {
    const data = _rpdJsonAt(text || '', 0);
    (Array.isArray(data) ? data : [data]).forEach((node) => { if (node && node['@type'] === 'ProductGroup' && Array.isArray(node.hasVariant)) groups.push(node); });
  });
  if (groups.length !== 1) return _rpdRefuse(`the page carries ${groups.length} product groups`);
  const group = groups[0];
  if (String(group.productGroupID || '') !== productId) return _rpdRefuse("the page data describes another product than the page's address");
  const shown = page && typeof page.colourName === 'string' ? page.colourName.trim() : '';
  if (!shown) return _rpdRefuse('the page names no colour on screen');
  const byColour = new Map();
  group.hasVariant.forEach((v) => {
    if (!v || typeof v.color !== 'string' || typeof v.size !== 'string') return;
    const offer = Array.isArray(v.offers) ? v.offers[0] : v.offers;
    const colour = v.color.trim();
    if (!byColour.has(colour)) byColour.set(colour, []);
    // Phase 446: schema.org's LimitedAvailability is orderable (Zara prints it
    // "Few items left"), so it is in stock; OutOfStock, SoldOut and
    // Discontinued are sold out; anything else (no offer, a pre-order or
    // back-order) is neither, and says nothing of the listing as a whole.
    const availability = String((offer && offer.availability) || '');
    const inStockNow = !!offer && /schema\.org\/(InStock|LimitedAvailability)$/.test(availability);
    const soldOut = !!offer && /schema\.org\/(OutOfStock|SoldOut|Discontinued)$/.test(availability);
    byColour.get(colour).push({ label: v.size.trim(), inStock: inStockNow, ...(!inStockNow && !soldOut ? { stockUnknown: true } : {}) });
  });
  const sizes = byColour.get(shown);
  if (!sizes) return _rpdRefuse('the colour on screen is not in the page data');
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  return {
    ok: true,
    options,
    brand: null,
    colour: shown,
    source: 'zara JSON-LD ProductGroup hasVariant offers',
    variantCount: sizes.length,
    otherColours: _rpdOtherColours([...byColour.keys()].filter((c) => c !== shown).map((c) => ({ colour: c, sizes: byColour.get(c) }))),
  };
}

// ---------------------------------------------------------------------------
// next (US) (Phase 456)
// ---------------------------------------------------------------------------

/**
 * next's size options on its US store (www.next.us), from Dan's 14 pages saved
 * in the Shop tab (2026-10-22, batch 2), every bra page a different brand's
 * (Next, AIYLA, Pour Moi and more). The reader read sizes on one of the 14 and
 * stock on none: its sizes sit in a drawer the harvest doesn't read. Each page
 * carries a JSON-LD ProductGroup (`productGroupID` the style, "st209217") and,
 * beside it, one Product per size of the colour on screen, each `isVariantOf`
 * the page's own address ("/en/style/st209217/w14352"), its `size` as the store
 * prints it in US letters ("US 32 B", "US 34 DDD"; siteAdapters.js
 * printsThisProjectsCupLetters) and an Offer whose `availability` is schema.org's
 * InStock or SoldOut. Products the page carries for other listings (its
 * recommendations) name other addresses and are never read.
 *
 * Refused when no Product is a variant of the address, or they name more than
 * one colour.
 *
 * @param {string[]} jsonLdTexts - the text of every <script type="application/ld+json">
 * @param {{productId:(string|null)}} page - "<style>/<item>" from the address
 * @returns {{ok:true, options:Array, brand:null, colour:string, source:string, variantCount:number}|{ok:false, reason:string}}
 */
function readNextSizeOptions(jsonLdTexts, page) {
  const productId = page && page.productId ? String(page.productId).toLowerCase() : null;
  if (!productId) return _rpdRefuse('the page address names no product');
  const nodes = [];
  const collect = (node) => {
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node['@graph'])) node['@graph'].forEach(collect);
    nodes.push(node);
  };
  (Array.isArray(jsonLdTexts) ? jsonLdTexts : []).forEach((text) => collect(_rpdJsonAt(text || '', 0)));
  const ofAddress = (id) => {
    const at = String(id || '').split(/[?#]/)[0].toLowerCase().replace(/\/$/, '');
    return at.endsWith(`/style/${productId}`);
  };
  const variants = nodes.filter((n) => n['@type'] === 'Product' && n.isVariantOf && ofAddress(n.isVariantOf['@id']) && typeof n.size === 'string');
  if (!variants.length) return _rpdRefuse("the page data names no size for the page's address");
  const colours = [...new Set(variants.map((v) => String(v.color || '').trim()).filter(Boolean))];
  if (colours.length > 1) return _rpdRefuse('the page data names more than one colour for the address');
  const sizes = variants.map((v) => {
    const offer = Array.isArray(v.offers) ? v.offers[0] : v.offers;
    const availability = String((offer && offer.availability) || '');
    const inStockNow = !!offer && /schema\.org\/(InStock|LimitedAvailability)$/.test(availability);
    const soldOut = !!offer && /schema\.org\/(OutOfStock|SoldOut|Discontinued)$/.test(availability);
    // "US 32 B" as its drawer prints it, "32B": the store's US letters, band and cup.
    const label = v.size.replace(/^\s*US\s+/i, '').trim().replace(/^(\d{2})\s+([A-Z]{1,4})$/i, '$1$2');
    return { label, inStock: inStockNow, ...(!inStockNow && !soldOut ? { stockUnknown: true } : {}) };
  });
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed for the address');
  return { ok: true, options, brand: null, colour: colours[0] || null, source: "next JSON-LD Products, each a variant of the page's address", variantCount: sizes.length };
}

/**
 * Phase 470 (Dan's batch 8 and answer, 2026-11-04, revising his question 10): which of Nordstrom's
 * drawn rows are read, where its page data names no product. On Lift Up (8295030) with no type
 * picked, the rows run bands 30 to 42 and cups A, AA, B, the same 18 sizes as its page data; with
 * Plus picked, band 40 only. So the rows as drawn with no type picked; with one picked, its rows,
 * known to be that type's: they give the stock of the sizes they show, and say nothing of the rest
 * (decideAnswer.js, grid.rowsOfType). One band is a row only where a type is picked.
 *
 * @param {{types:Array<{value:string, checked?:boolean}>, bands:Array, cups:Array}} rows
 * @returns {{read:boolean, typePicked:(string|null)}}
 */
function nordstromRowsToRead(rows) {
  const r = rows || {};
  const picked = (r.types || []).find((t) => t && t.checked === true);
  const typePicked = picked ? picked.value : null;
  const cups = (r.cups || []).length >= 2;
  const bands = (r.bands || []).length >= (typePicked ? 1 : 2);
  return { read: bands && cups, typePicked };
}

// ---------------------------------------------------------------------------
// Savage X Fenty
// ---------------------------------------------------------------------------

/**
 * Phase 457 (the readers phase, item 4, the six brands' own sites): Savage X
 * Fenty's sizes and stock for the colour on screen, from its page's own data.
 * Read live 2026-10-22 on its Everyday Smooth Padded Demi T-Shirt Bra and Luxe
 * Lace Unlined Low-Cut Balconette (WebKit as an iPhone and as a computer): the
 * page's __NEXT_DATA__ holds the style's product group
 * (props.initialProps.apolloState.data.ROOT_QUERY["productGroup(...)"]), every
 * colour's every size as a SKU: its `permalink` (the colour's own address, the
 * last part of the page's: "...-BA2500783-1533"), its options (attribute
 * "Color", and its size, "size_bra" on a bra: "32DDD"), and its
 * `availableQuantity`. Its band/cup rows draw no stock of their own, so the card
 * said "Check stock when you pick your size". A SKU is in stock where its
 * available quantity is above 0 and it is not a pre-order (`isPreorder`), and
 * only where it names no member status it needs (`requiredUserStatus`, empty
 * on all 792 SKUs read): a size only members may buy is not claimed. Only SKUs
 * whose permalink is the page's own address are read; the group's other
 * colours, by theirs, give "In stock in other colors".
 *
 * @param {string} text - the page's __NEXT_DATA__
 * @param {{productId:string}} facts - the address's last part (retailerPageProductId())
 * @returns {{ok:true, options:Array, colour:null, source:string, variantCount:number, otherColours:Array}|{ok:false, reason:string}}
 */
function readSavageXSizeOptions(text, facts) {
  const slug = facts && facts.productId ? String(facts.productId).toUpperCase() : null;
  if (!slug) return _rpdRefuse('the page address names no product');
  let data;
  try { data = JSON.parse(text); } catch (err) { return _rpdRefuse('the page data does not parse'); }
  const rootQuery = data && data.props && data.props.initialProps && data.props.initialProps.apolloState
    && data.props.initialProps.apolloState.data && data.props.initialProps.apolloState.data.ROOT_QUERY;
  if (!rootQuery || typeof rootQuery !== 'object') return _rpdRefuse('the page data holds no product group');
  const skus = Object.keys(rootQuery).filter((k) => k.indexOf('productGroup(') === 0)
    .flatMap((k) => (rootQuery[k] && Array.isArray(rootQuery[k].skus) ? rootQuery[k].skus : []));
  const sized = (sku) => {
    const option = (Array.isArray(sku.options) ? sku.options : []).find((o) => o && o.attribute !== 'Color' && typeof o.value === 'string');
    if (!option) return null;
    const buyable = !(Array.isArray(sku.requiredUserStatus) && sku.requiredUserStatus.length);
    const quantity = typeof sku.availableQuantity === 'number' ? sku.availableQuantity : null;
    return { label: option.value.trim(), inStock: buyable && quantity != null && quantity > 0 && sku.isPreorder !== true, ...(quantity == null || !buyable ? { stockUnknown: true } : {}) };
  };
  const byColour = new Map();
  skus.forEach((sku) => {
    const at = String((sku && sku.permalink) || '').toUpperCase();
    const size = at && sized(sku);
    if (!size) return;
    if (!byColour.has(at)) byColour.set(at, []);
    byColour.get(at).push(size);
  });
  const mine = byColour.get(slug);
  if (!mine || !mine.length) return _rpdRefuse("the page data names no size for the page's address");
  const options = _rpdOptions(mine);
  return {
    ok: true,
    options,
    brand: null,
    colour: null,
    source: "Savage X Fenty's __NEXT_DATA__ product group, the SKUs at the page's own address",
    variantCount: mine.length,
    // The other colours have no names in the group, only their addresses, so none is named.
    otherColours: [],
  };
}

// ---------------------------------------------------------------------------
// TJ Maxx and Marshalls (Phase 480)
// ---------------------------------------------------------------------------

/**
 * Phase 480 (Dan's brief, the off-price stores): TJ Maxx's and Marshalls's sizes and stock for the colour on
 * screen. Both stores are TJX's one platform (tjmaxx.tjx.com, www.marshalls.com/us/store/), read live
 * 2026-11-11 at computer and iPhone widths. Every product page carries
 * `TJXdata.productData = {"<product id>": {variantTypes, skus}}` in an inline script: its variant types
 * name the colour ("Color") and the size ("Size"), and each SKU names one of each, by id and name, with its
 * `skuQuantity`. The page draws only the sizes the data lists (11 tiles for Wacoal's Perfect Primer's 11
 * SKUs in Skipper Blue), and a sold-out size is neither listed nor drawn: these stores sell what is left, so
 * a size the data leaves out is not sold here now, which the card says as for any size a listing doesn't
 * offer. A SKU is in stock where its quantity is above 0; with no quantity, its stock is not claimed.
 *
 * The colour on screen is the active colour swatch (`a.option-link.is-active`, its `data-typeid` the colour
 * type's id and `data-id` the colour's), or the only colour the SKUs name. The product must be the address's
 * own (the last number in /store/jump/product/.../<id>): a quick look at another product carries its own
 * data, which is never read for this page.
 *
 * @param {string} scriptText - the text of the inline script that sets TJXdata.productData
 * @param {{productId:(string|null), activeSwatches:Array<{typeId:string, id:string}>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:(string|null), source:string, variantCount:number, otherColours:Array}|{ok:false, reason:string}}
 */
function readTjxSizeOptions(scriptText, page) {
  if (typeof scriptText !== 'string') return _rpdRefuse('no page data');
  const at = scriptText.indexOf('TJXdata.productData');
  if (at === -1) return _rpdRefuse('no page data');
  const data = _rpdJsonAt(scriptText, scriptText.indexOf('=', at));
  if (!data || typeof data !== 'object') return _rpdRefuse('the page data is not JSON');
  const productId = page && page.productId ? String(page.productId) : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  const product = data[productId];
  if (!product || typeof product !== 'object' || !Array.isArray(product.skus)) return _rpdRefuse("the page data holds no product with the id in the page's address");
  const types = Array.isArray(product.variantTypes) ? product.variantTypes : [];
  const colourType = types.find((t) => t && /^colou?r$/i.test(String(t.displayName || '').trim()));
  const sizeTypes = types.filter((t) => t && /(^|\s)(size|band|cup)(\s|$)/i.test(String(t.displayName || '').trim()));
  if (!sizeTypes.length) return _rpdRefuse('the product names no size choice');
  const nameOf = (v) => (v && typeof v.name === 'string' ? v.name.trim() : '');
  const sized = product.skus.filter((sku) => sku && sku.variants && sizeTypes.every((t) => nameOf(sku.variants[t.id])));
  if (!sized.length) return _rpdRefuse('no size is listed');
  const colourOf = (sku) => (colourType && sku.variants[colourType.id] ? String(sku.variants[colourType.id].id || '') : '');
  const colourName = (sku) => (colourType && sku.variants[colourType.id] ? nameOf(sku.variants[colourType.id]) : '');
  const colourIds = [...new Set(sized.map(colourOf))];
  const active = [...new Set(((page && page.activeSwatches) || [])
    .filter((s) => s && colourType && String(s.typeId) === String(colourType.id))
    .map((s) => String(s.id))
    .filter((id) => colourIds.includes(id)))];
  let colourId = null;
  if (active.length === 1) colourId = active[0];
  else if (active.length === 0 && colourIds.length === 1) colourId = colourIds[0];
  if (colourId === null) return _rpdRefuse('which colour is on screen is not known');
  const sizeOf = (sku) => {
    const label = sizeTypes.map((t) => nameOf(sku.variants[t.id])).join('');
    const quantity = Number(sku.skuQuantity);
    const known = sku.skuQuantity !== undefined && sku.skuQuantity !== null && sku.skuQuantity !== '' && Number.isFinite(quantity);
    return { label, inStock: known && quantity > 0, ...(!known ? { stockUnknown: true } : {}) };
  };
  const mine = sized.filter((sku) => colourOf(sku) === colourId);
  const sizes = mine.map(sizeOf);
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  const others = colourIds.filter((id) => id !== colourId).map((id) => {
    const skus = sized.filter((sku) => colourOf(sku) === id);
    return { colour: colourName(skus[0]), sizes: skus.map(sizeOf) };
  });
  // Phase 490 (Dan's answer 2, 2026-11-13: "show the label her size button shows on the page, so she can find
  // it"): each size as its button shows it. TJX's buttons (a.option-link, data-typeid the size type, data-id the
  // size) carry the data's name in mixed case ("Md" for "MD"); Marshalls draws them upper case, TJ Maxx as
  // written (read live 2026-11-13). content.js hands over each button's rendered text; only a button showing
  // nothing but a size (no words, no range) is used, and withDrawnSpelling() takes its spelling only where it is
  // the same letter size. Band and cup sizes, and a list of two size choices, keep the data's spelling.
  const drawn = [];
  if (sizeTypes.length === 1 && Array.isArray(page && page.drawnSizes)) {
    const nameById = new Map();
    sized.forEach((sku) => { const v = sku.variants[sizeTypes[0].id]; if (v && v.id != null) nameById.set(String(v.id), nameOf(v)); });
    page.drawnSizes.forEach((d) => {
      if (!d || String(d.typeId) !== String(sizeTypes[0].id)) return;
      const value = nameById.get(String(d.id));
      const text = String(d.text == null ? '' : d.text).replace(/\s+/g, ' ').trim();
      if (value && /^[A-Za-z0-9]+(?:\/[A-Za-z0-9]+)?$/.test(text)) drawn.push({ value, text });
    });
  }
  return withDrawnSpelling({
    ok: true,
    options,
    brand: null,
    colour: colourName(mine[0]) || null,
    otherColours: _rpdOtherColours(others),
    source: 'TJX TJXdata.productData SKUs, the colour on screen',
    variantCount: sizes.length,
  }, drawn);
}

// ---------------------------------------------------------------------------
// Sierra (Phase 480)
// ---------------------------------------------------------------------------

/**
 * Phase 480 (Dan's brief, the off-price stores): Sierra's sizes and stock for the colour on screen
 * (www.sierra.com, TJX's outdoor and activewear store), read live 2026-11-11. Each product page carries its
 * SKUs in an inline script, `var skus = new TAFFY([ {property1: "01", property2: "34C", property3: "",
 * availabilityCss: "inStock", availabilityMsg: "", ...}, ... ])`: a JavaScript list, not JSON (its keys are
 * not quoted), read here field by field. `property1` is the colour (the value of the page's colour select,
 * `#selectedProperty1`), `property2` the size and `property3` a second size choice where there is one. A SKU
 * whose `availabilityCss` is "inStock", or whose message says only a few are left ("Almost Gone", "Only 1 left
 * in stock!"), is in stock; one whose message says it is out of stock or sold out is not; any other is not
 * claimed. Which product the data describes is checked against the address: the page's own
 * `google_tag_params` names its product id (prodid: '13J6K'), which must be the address's (~p~13j6k).
 *
 * @param {string} skusText - the text of the inline script holding `new TAFFY(`
 * @param {{productId:(string|null), dataProductId:(string|null), colourValue:(string|null), colourNames:Object<string,string>}} page
 * @returns {{ok:true, options:Array, brand:null, colour:(string|null), source:string, variantCount:number, otherColours:Array}|{ok:false, reason:string}}
 */
function readSierraSizeOptions(skusText, page) {
  if (typeof skusText !== 'string' || skusText.indexOf('TAFFY') === -1) return _rpdRefuse('no page data');
  const productId = page && page.productId ? String(page.productId).toLowerCase() : null;
  if (!productId) return _rpdRefuse('the page address names no product id');
  const dataId = page && page.dataProductId ? String(page.dataProductId).toLowerCase() : null;
  if (dataId !== productId) return _rpdRefuse(dataId ? 'the page data describes another product' : 'the page data names no product id');
  const start = skusText.indexOf('[', skusText.indexOf('TAFFY'));
  if (start === -1) return _rpdRefuse('the page data lists no SKU');
  const records = [];
  const objectPattern = /\{([^{}]*)\}/g;
  const fieldPattern = /([A-Za-z_$][\w$]*)\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  objectPattern.lastIndex = start;
  while ((m = objectPattern.exec(skusText)) !== null) {
    const record = {};
    let f;
    fieldPattern.lastIndex = 0;
    while ((f = fieldPattern.exec(m[1])) !== null) record[f[1]] = f[2].replace(/\\(.)/g, '$1');
    if (record.property1 !== undefined && record.property2 !== undefined) records.push(record);
    const after = skusText.slice(objectPattern.lastIndex).match(/^\s*([,\]])/);
    if (!after || after[1] === ']') break;
  }
  if (!records.length) return _rpdRefuse('the page data lists no SKU');
  const colours = [...new Set(records.map((r) => r.property1))];
  const value = page && typeof page.colourValue === 'string' && page.colourValue.trim() ? page.colourValue.trim() : null;
  let colour = null;
  if (value && colours.includes(value)) colour = value;
  else if (!value && colours.length === 1) colour = colours[0];
  if (colour === null) return _rpdRefuse('which colour is on screen is not known');
  const sizeOf = (r) => {
    const label = [r.property2, r.property3].map((p) => String(p || '').trim()).filter(Boolean).join('');
    const message = String(r.availabilityMsg || '');
    const soldOut = /out of stock|sold out|unavailable/i.test(message);
    const inStock = !soldOut && (String(r.availabilityCss || '') === 'inStock' || /almost gone|only \d+ left|left in stock/i.test(message));
    return { label, inStock, ...(!inStock && !soldOut ? { stockUnknown: true } : {}) };
  };
  const names = (page && page.colourNames) || {};
  const mine = records.filter((r) => r.property1 === colour);
  const sizes = mine.map(sizeOf).filter((s) => s.label);
  const options = _rpdOptions(sizes);
  if (!options.length) return _rpdRefuse('no size is listed in the colour on screen');
  const others = colours.filter((c) => c !== colour).map((c) => ({ colour: names[c] || '', sizes: records.filter((r) => r.property1 === c).map(sizeOf).filter((s) => s.label) }));
  return {
    ok: true,
    options,
    brand: null,
    colour: names[colour] || null,
    otherColours: _rpdOtherColours(others),
    source: "Sierra's TAFFY SKU list, the colour on screen",
    variantCount: sizes.length,
  };
}

// ---------------------------------------------------------------------------
// The address's product id, per retailer.
// ---------------------------------------------------------------------------

/**
 * @param {string} reader - 'walmart' | 'macys' | 'nordstrom'
 * @param {{pathname:string, search:string}} loc
 * @returns {string|null}
 */
function retailerPageProductId(reader, loc) {
  const pathname = (loc && loc.pathname) || '';
  const search = (loc && loc.search) || '';
  if (reader === 'walmart') {
    const m = pathname.match(/^\/ip\/(?:[^/]+\/)?(\d+)\/?$/);
    return m ? m[1] : null;
  }
  if (reader === 'macys') {
    const id = new URLSearchParams(search).get('ID');
    return id && /^\d+$/.test(id) ? id : null;
  }
  if (reader === 'nordstrom') {
    const m = pathname.match(/^\/s\/(?:[^/]+\/)?(\d+)\/?$/);
    return m ? m[1] : null;
  }
  if (reader === 'sweatybetty') {
    // "/us/shop/underwear/sports-bras/runners-high-sports-bra--SB10461_Black.html"
    // (and its canonical "...-SB10461_Black.html"): the colour group.
    const m = pathname.match(/[-/]([A-Z]{2}\d+_[A-Za-z0-9]+)\.html$/);
    return m ? m[1] : null;
  }
  if (reader === 'mariejo') {
    // "/en-us/p/marie-jo-tom-heartshape-bra-natural-0120826NAT": the article
    // and colour.
    const m = pathname.match(/\/p\/[^/]*-([0-9]{7}[A-Z0-9]{2,4})\/?$/);
    return m ? m[1] : null;
  }
  if (reader === 'halara') {
    // "/products/medium-support-ruched-double-straps-crisscross-sports-bra":
    // the product's handle, which its page data names as searchKey.
    const m = pathname.match(/^\/products\/([^/?#]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : null;
  }
  if (reader === 'zara') {
    // "/us/en/lace-triangle-bra-p01067730.html": the eight-digit product
    // number its JSON-LD names as productGroupID.
    const m = pathname.match(/-p(\d{8})\.html$/);
    return m ? m[1] : null;
  }
  if (reader === 'next') {
    // Phase 456: "/en/style/st209217/w14352": the style and the item (the colour).
    const m = pathname.match(/\/style\/([a-z]{2}\d+)\/([a-z0-9]+)\/?$/i);
    return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
  }
  if (reader === 'savagex') {
    // Phase 457: "/products/EVERYDAY-SMOOTH-PADDED-DEMI-T-SHIRT-BRA-BA2500783-1533":
    // the colour's own address, as its SKUs' permalinks name it.
    const m = pathname.match(/^\/products\/([A-Za-z0-9-]+-[A-Z]{2}\d+-\d+)\/?$/i);
    return m ? m[1] : null;
  }
  if (reader === 'tjx') {
    // Phase 480: "/store/jump/product/<category>/<name>/1001240289" on TJ Maxx, the same under /us/ on
    // Marshalls: the product's number, last.
    // Their phone sites: "/m/jump/product/..." and "/us/m/jump/product/...".
    const m = pathname.match(/\/(?:store|m)\/jump\/product\/(?:[^/]+\/)*(\d{7,})\/?$/);
    return m ? m[1] : null;
  }
  if (reader === 'sierra') {
    // Phase 480: "/brooks-dare-underwire-sports-bra-high-impact~p~13j6k/": the item number after "~p~".
    const m = pathname.match(/~p~([a-z0-9]+)\/?$/i);
    return m ? m[1].toLowerCase() : null;
  }
  if (reader === 'bouxavenue') {
    // "/us/p/gracie-sheer-lace-balconette-bra/109005_01BL.html": the master id
    // before the colour code. The market prefix (/us/, /au/, /ie/) is optional.
    const m = pathname.match(/\/p\/[^/]+\/(\d+)_[A-Za-z0-9]+\.html$/);
    return m ? m[1] : null;
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    readSavageXSizeOptions,
    readWalmartSizeOptions,
    readMacysSizeOptions,
    readNordstromSizeOptions,
    withDrawnSpelling,
    readNordstromDrawnSizes,
    readNordstromPickedSize,
    readBouxAvenueSizeOptions,
    readAubadeSizeOptions,
    readTorridSizeOptions,
    readAerieSizeOptions,
    readMarliesDekkersSizeOptions,
    readSweatyBettySizeOptions,
    readMarieJoSizeOptions,
    readMarieJoFlightSizes,
    readHalaraSizeOptions,
    readZaraSizeOptions,
    readNextSizeOptions,
    readTjxSizeOptions,
    readSierraSizeOptions,
    nordstromRowsToRead,
    retailerPageProductId,
    _rpdJsonAt,
    _rpdUnflattenNuxt,
  };
}
