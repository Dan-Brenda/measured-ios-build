/**
 * Measured — what a page is, from its web address alone (Phase 416).
 *
 * Dan, 2026-10-10: on an Amazon search results page in the app, the card read
 * a heading of the results page ("Sustainability features") as a listing and
 * gave a size. A size belongs on one product's own page, never on a page of
 * many. This file names the pages that cannot be one product's page from the
 * address alone, before anything on the page is read:
 *
 *   'product' - a store whose product pages have an address of their own
 *               (the seven main retailers, Victoria's Secret, the Gap sites,
 *               and any store's /products/<handle>), and this is one;
 *   'browse'  - a search, results, category or home page, or (at a store
 *               whose product address is known) any page that is not a
 *               product's. The card says "Open a bra to see your size" and
 *               reads nothing;
 *   'unknown' - anything else. The page gate decides, as before.
 *
 * Only a whole path pattern is read; nothing guesses from words in the
 * address. A store's product address is the one its own listings use (the
 * retailer benchmark's 290 listings and Phase 407's live listings, every one
 * 'product' here; listingAddress.test.js checks every one).
 *
 * Phase 416 also used this for the size pill on phones; since Phase 422 the
 * pill carries its own copy of the one check it needs (src/sizePill.js
 * sizePillBraListing(); sizePill.test.js keeps its patterns the same as
 * these). This file was declared on Target for the pill and injected there
 * again by the card, and Firefox ran nothing after its second copy
 * (PHASE422_FIREFOX_TARGET_FIX_FINDINGS.md). Like every file Measured Size
 * puts on a page, its top level declares only `var`s and functions, so a
 * second copy never throws.
 *
 * Pure and Node-testable. Plain script in the page and the popup; exports for
 * node.
 */

// A store whose product pages have an address of their own: every other page
// there is not one product's. Matched on the host's own name or its
// subdomains ("www.amazon.com", "amazon.com").
var LISTING_ADDRESS_STORES = [
  // /dp/<ASIN>, /gp/product/<ASIN>, the phone site's /gp/aw/d/<ASIN>; a title
  // slug may come first ("/Warners-...-Bra/dp/B07...").
  { host: 'amazon.com', product: /\/(?:dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}(?:[/?#]|$)/i },
  { host: 'walmart.com', product: /^\/ip\/./i },
  // "/p/<slug>/-/A-<tcin>"
  { host: 'target.com', product: /^\/p\/(?:[^/]+\/)?-\/A-\d+/i },
  { host: 'macys.com', product: /^\/shop\/product\/./i },
  // Nordstrom's /s/ is a product; its search is /sr.
  { host: 'nordstrom.com', product: /^\/s\/./i },
  { host: 'kohls.com', product: /^\/product\/prd-\d+/i },
  // JCPenney's /p/ is a product; its search is /s/ and its categories /g/.
  { host: 'jcpenney.com', product: /^\/p\/./i },
  // "/us/vs/bras-catalog/5000000022/..."; "/us/vs/bras" is the category.
  { host: 'victoriassecret.com', product: /^\/(?:[a-z]{2}\/)?[a-z]+\/[a-z0-9-]+-catalog\/\d+/i },
  // Old Navy, Gap, Banana Republic, Athleta: product.do; category.do and search.do are not.
  { host: 'gap.com', product: /^\/browse\/product\.do$/i },
  // Phase 416's survey of the app's stores (audits/results-pages-check.js): stores whose
  // category page was read as a listing (Lane Bryant's Cacique bras page gave 32DDD) or
  // was left unsettled, or was refused only as "not a bra", each by its own listings' address.
  // Lane Bryant and Cacique: "/<slug>/prd-353108.html".
  { host: 'lanebryant.com', product: /\/prd-\d+(?:\.html)?$/i },
  // Wacoal Europe: "/us/en/lingerie/bras/.../p/aa1050blk/"; "/c/100/" is the bras category.
  { host: 'freyalingerie.com', product: /\/p\/[a-z0-9]+\/?$/i },
  { host: 'elomilingerie.com', product: /\/p\/[a-z0-9]+\/?$/i },
  { host: 'fantasie.com', product: /\/p\/[a-z0-9]+\/?$/i },
  { host: 'panache-lingerie.com', product: /^\/shop\/product\/./i },
  // "/us/p/<slug>/109005_01BL.html"; "/lingerie/bras" is the category.
  { host: 'bouxavenue.com', product: /^\/(?:[a-z]{2}\/)?p\/[^/]+\/[^/]+\.html$/i },
  // "/t/<slug>/<style>"; "/w/womens-sports-bras-..." is the category.
  { host: 'nike.com', product: /^\/(?:[a-z]{2}\/)?t\/./i },
  // Shopify stores whose categories are not collections ("/womens/sports-bras", "/cp/bras/", "/pages/...").
  { host: 'fabletics.com', product: /(?:^|\/)products\/[^/]+/i },
  { host: 'shopcuup.com', product: /(?:^|\/)products\/[^/]+/i },
  { host: 'shefit.com', product: /(?:^|\/)products\/[^/]+/i },
  // Phase 480, the off-price stores, by their own listings' addresses (docs/archive/phase480-off-price/listings.json):
  // TJ Maxx and Marshalls "/store/jump/product/<slug>/<id>" (phones "/m/jump/product/...", Marshalls under "/us/"),
  // their bras pages "/store/shop/womens-bras/_/N-3404991388"; Sierra "/<slug>~p~13j6k/", its pages "/s~womens-bras/";
  // Nordstrom Rack as Nordstrom, "/s/<slug>/<id>", its search "/search".
  { host: 'tjx.com', product: /\/(?:store|m)\/jump\/product\/./i },
  { host: 'marshalls.com', product: /\/(?:store|m)\/jump\/product\/./i },
  { host: 'sierra.com', product: /~p~[a-z0-9]+\/?$/i },
  { host: 'nordstromrack.com', product: /^\/s\/./i },
];

// Any store: a page that lists products or searches them, by its path.
// "/search", "/search.jsp", "/catalogsearch/result", "/searchresults", and
// Amazon's "/s".
// Brooks' "/en_us/search-result/" too.
var SEARCH_PATH = /(?:^|\/)(?:search|search[-_]?results?|catalogsearch|search\.(?:jsp|do|html?|aspx?|php))(?:[/.?#]|$)/i;
// Shopify's collection pages: "/collections/bras", "/collections/bras/lace".
// "/collections/bras/products/<handle>" is a product.
var COLLECTION_PATH = /(?:^|\/)collections\/[^/]+/i;
var PRODUCTS_PATH = /(?:^|\/)products\/[^/]+/i;
// A store's front page, or its front page for a country or language:
// "/", "/us/", "/en-us", "/us/en/", "/en_us".
var HOME_PATH = /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?){0,2}$/i;

function _laParse(address) {
  try {
    const url = new URL(String(address || ''));
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url;
  } catch (err) {
    return null;
  }
}

function _laStoreFor(hostname) {
  const host = String(hostname || '').toLowerCase();
  return LISTING_ADDRESS_STORES.find((store) => host === store.host || host.endsWith(`.${store.host}`)) || null;
}

/**
 * @param {string} address - the page's whole address
 * @returns {'product'|'browse'|'unknown'}
 */
function listingAddressKind(address) {
  const url = _laParse(address);
  if (!url) return 'unknown';
  const path = url.pathname || '/';
  const store = _laStoreFor(url.hostname);
  if (store) return store.product.test(path) ? 'product' : 'browse';
  if (PRODUCTS_PATH.test(path)) return 'product';
  if (HOME_PATH.test(path) || SEARCH_PATH.test(path) || COLLECTION_PATH.test(path)) return 'browse';
  return 'unknown';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { listingAddressKind, LISTING_ADDRESS_STORES };
}
