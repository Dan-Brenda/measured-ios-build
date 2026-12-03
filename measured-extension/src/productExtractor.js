/**
 * Measured — product page extraction
 *
 * Pulls a product's name/description off a retailer page two ways:
 * first by looking for schema.org JSON-LD (reliable when present —
 * many big retailers embed it), then by falling back to plain page
 * signals (title/meta/h1/breadcrumbs) when it isn't.
 *
 * Pure and Node-testable — no DOM access happens in this file.
 * content.js (the actual content script) reads the DOM and hands this
 * file plain strings.
 */

/**
 * Phase 343: where the page carries more than one Product, the one whose
 * own address is the page's wins. Popilush's product pages carry a
 * Product record for every product card on the page, and the first in
 * the document is its "Mystery Box: $9.9 for Everyday Surprises" promo;
 * the listing's own record is the fifth. Read live 2026-09-22 on 13
 * Popilush listings, every one the same. Where none names the page, the
 * first still wins, as before.
 *
 * @param {string[]} jsonLdStrings - raw textContent of every
 *   <script type="application/ld+json"> found on the page
 * @param {string} [pageUrl] - the page's own address, location.href
 * @returns {{name:string, description:string, brand:string, id:string|null, source:'jsonld'}|null}
 */
function extractProductFromJsonLd(jsonLdStrings, pageUrl, loadedUrl) {
  const nodes = [];

  for (const raw of jsonLdStrings) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      continue; // one malformed <script> tag shouldn't sink extraction
    }
    collectNodes(parsed, nodes);
  }

  const productNode = chooseListingProductNode(nodes, pageUrl, loadedUrl);
  if (!productNode) return null;

  return {
    name: productNode.name || '',
    description: stripHtml(productNode.description || ''),
    brand: (productNode.brand && productNode.brand.name) || '',
    // Fix 2 (local sizing cache): a stable per-product identity, used
    // as (part of) the cache key. Checked in the order a real JSON-LD
    // node is most likely to carry a genuinely stable identifier —
    // productGroupID (real, live-verified field on Victoria's Secret's
    // own "ProductGroup"-typed nodes, schema.org's dedicated field for
    // that type), then plain Product's own productID, then sku, then
    // mpn. Absent here (no JSON-LD id at all, or the heuristic
    // DOM-signals extraction path below, which has no structured data
    // to read at all) falls back to extractProductIdFromUrl() at the
    // call site.
    id: (productNode.productGroupID || productNode.productID || productNode.sku || productNode.mpn || null)?.toString().trim() || null,
    source: 'jsonld',
  };
}

/**
 * URL-based fallback for a stable product identity, used when JSON-LD
 * didn't carry one (or there's no JSON-LD at all). Deliberately
 * generic/retailer-agnostic: a `pid`/`productId`/`sku`/`id` query
 * parameter (several real retailers use one of these — Old Navy's own
 * product pages use `pid`) or, failing that, the last purely-numeric
 * path segment (Victoria's Secret's own `/bras-catalog/5000000022`
 * shape). Returns null (never a guess) when neither pattern is found —
 * callers must treat a null id as "no stable identity available for
 * this page," meaning the local sizing cache simply can't apply here,
 * not a reason to fabricate one.
 *
 * @param {string} url
 * @returns {string|null}
 */
function extractProductIdFromUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (err) {
    return null; // malformed/relative URL — no identity to extract
  }

  const queryKeys = ['pid', 'productId', 'productid', 'sku', 'id'];
  for (const key of queryKeys) {
    const value = parsed.searchParams.get(key);
    if (value) return value.trim();
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const numericSegment = segments.slice().reverse().find((seg) => /^\d{4,}$/.test(seg));
  return numericSegment || null;
}

/**
 * Phase 343, and Phase 381 (P6): which of the page's Product records is the
 * listing's. Where there is more than one, the one whose own address names
 * the page (Phase 343, Popilush); where none does, the first that names no
 * address at all, since one that names an address, and not this page's, is
 * another product's (a cross-sell thong listed first gave the listing its
 * name, brand and id); only where every record names another page, the first,
 * as before. One record is always the listing's.
 *
 * Phase 466 (Dan's brief, item 6): except a record that names the page the
 * document was first loaded at, and not this one, where the listing was reached
 * inside the site (`loadedUrl`, content.js documentLoadedAt(), another path):
 * that is the first page's product, written into the page when it loaded, never
 * this listing's (was: its name, brand and id read as this listing's, and the
 * sizing kept under that id).
 *
 * @param {object[]} nodes - every JSON-LD node on the page (collectNodes())
 * @param {string} [pageUrl]
 * @param {string|null} [loadedUrl] - the address the document was loaded at
 * @returns {object|null}
 */
function chooseListingProductNode(nodes, pageUrl, loadedUrl) {
  const firstPage = loadedUrl && productPath(loadedUrl) && productPath(loadedUrl) !== productPath(pageUrl) ? loadedUrl : null;
  const productNodes = (nodes || []).filter((node) => node && isProductType(node['@type']))
    .filter((node) => !firstPage || namesPage(node, pageUrl) || !namesPage(node, firstPage));
  if (productNodes.length <= 1) return productNodes[0] || null;
  return productNodes.find((node) => namesPage(node, pageUrl))
    || productNodes.find((node) => !namesAnyAddress(node, pageUrl))
    || productNodes[0];
}

/**
 * The listing's Product record from the page's raw JSON-LD strings (Phase 381,
 * P8: its offers alone say whether the listing is sold out).
 *
 * @param {string[]} jsonLdStrings
 * @param {string} [pageUrl]
 * @returns {object|null}
 */
function listingProductNode(jsonLdStrings, pageUrl, loadedUrl) {
  const nodes = [];
  (jsonLdStrings || []).forEach((raw) => {
    try { collectNodes(JSON.parse(raw), nodes); } catch (err) { /* one malformed tag says nothing */ }
  });
  return chooseListingProductNode(nodes, pageUrl, loadedUrl);
}

/** Does a record name any address (url, @id, an offer's url) that reads as a path? */
function namesAnyAddress(node, pageUrl) {
  const offers = [].concat(node.offers || []).map((offer) => offer && offer.url);
  return [node.url, node['@id'], ...offers].some((address) => !!productPath(address, pageUrl) && !/^#/.test(String(address)));
}

function collectNodes(value, into) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectNodes(item, into));
    return;
  }
  if (value && typeof value === 'object') {
    into.push(value);
    // Many retailers wrap several JSON-LD nodes (Product,
    // BreadcrumbList, Organization, ...) in one @graph array.
    if (Array.isArray(value['@graph'])) {
      collectNodes(value['@graph'], into);
    }
  }
}

function isProductType(type) {
  const types = Array.isArray(type) ? type : [type];
  // Real Victoria's Secret product pages use "ProductGroup" (a set of
  // color/size variants) as the top-level type, not plain "Product" —
  // confirmed against a live page, not assumed from the schema.org
  // spec alone.
  return types.includes('Product') || types.includes('ProductGroup');
}

/**
 * Phase 343: does this Product record's own address (`url`, `@id`, or an
 * offer's `url`) name the page it is on? Paths are compared, never hosts
 * or queries: an offer's address carries `?variant=`. A Shopify listing
 * opened inside a collection (/collections/bras/products/<handle>) is
 * the same listing as /products/<handle>, so there the handle is compared.
 * @returns {boolean}
 */
function namesPage(node, pageUrl) {
  const page = productPath(pageUrl);
  if (!page) return false;
  const offers = [].concat(node.offers || []).map((offer) => offer && offer.url);
  return [node.url, node['@id'], ...offers].some((address) => {
    const own = productPath(address, pageUrl);
    if (!own) return false;
    if (own === page) return true;
    const handle = (path) => (path.match(/\/products\/([^/]+)$/) || [])[1];
    return !!handle(own) && handle(own) === handle(page);
  });
}

function productPath(address, base) {
  if (typeof address !== 'string' || !address) return null;
  try {
    const path = decodeURIComponent(new URL(address, base).pathname).toLowerCase().replace(/\/+$/, '');
    return path || null;
  } catch (err) {
    return null;
  }
}

function stripHtml(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * @param {{title?:string, metaDescription?:string, h1?:string, breadcrumbText?:string}} signals
 * @returns {{name:string, description:string, brand:string, id:null, source:'heuristic'}|null}
 */
function extractProductFromDomSignals(signals) {
  const { title = '', metaDescription = '', h1 = '', breadcrumbText = '' } = signals || {};
  // h1 wins over <title> because retailer <title> tags are usually
  // padded with cruft like "Buy X, Color - Order Bras online - Site"
  // (confirmed on a live page) that a plain product name shouldn't
  // carry into the style classifier or the UI.
  const name = h1.trim() || title.trim();
  if (!name) return null;

  return {
    name,
    description: `${metaDescription} ${breadcrumbText}`.trim(),
    brand: '',
    // No structured data on this path at all — extractProductIdFromUrl()
    // is the only source of a stable identity here; the call site
    // fills it in (this function stays DOM-free, and has no URL to read).
    id: null,
    source: 'heuristic',
  };
}

/**
 * Joins the base description with any extra DOM-scraped text blocks
 * (content.js's accordion/expandable extraction) into one field for
 * style classification and magnitude parsing to read. Case-insensitive
 * de-duped: a real, live-verified finding is that a retailer's JSON-LD
 * description and its DOM "About This Product" panel can be
 * byte-identical (confirmed on Victoria's Secret) — without de-dupe, a
 * page like that would double-count every keyword occurrence and skew
 * styleClassifier.js's count-based winner selection.
 *
 * Stays pure/DOM-free: takes already-extracted strings, never touches
 * `document` itself.
 *
 * @param {string} baseDescription
 * @param {string[]} extraTextBlocks
 * @returns {string}
 */
function buildFullText(baseDescription, extraTextBlocks) {
  const blocks = [baseDescription, ...(extraTextBlocks || [])]
    .map((block) => (block || '').trim())
    .filter(Boolean);

  const seen = new Set();
  return blocks
    .filter((block) => {
      const key = block.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(' ');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { extractProductFromJsonLd, extractProductFromDomSignals, extractProductIdFromUrl, buildFullText, chooseListingProductNode, listingProductNode };
}
