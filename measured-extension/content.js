/**
 * Measured — content script
 *
 * Runs on any page the shopper clicks Measured's icon on, not only on a
 * registered retailer's: since Phase 384 the popup injects it then
 * (src/pageScripts.js, under activeTab), and on *.gap.com the manifest
 * still declares it in every frame. Reads the page once asked
 * by the popup, classifies the product's style, and replies with what
 * it found. Kept intentionally thin — the actual parsing/classification
 * logic lives in productExtractor.js, styleClassifier.js, and
 * sizeDataExtractor.js (all pure, retailer-agnostic, Node-testable),
 * and the retailer-specific size-selector reading lives in
 * retailerAdapters/ (one file per retailer, since every site exposes
 * its size selector differently — confirmed live that Victoria's
 * Secret uses ARIA radiogroup/radio semantics, which will not be true
 * everywhere). All are loaded as separate <script> files ahead of this
 * one in manifest.json, so their functions/objects are already in
 * scope here.
 *
 * This file does ALL of this extension's DOM reading — every value it
 * hands to a pure module is a plain string/array, never a live DOM
 * node, so those modules stay Node-testable with zero jsdom
 * dependency. content.js itself is tested in a real browser DOM by
 * content.dom.test.html (run headless by `node audits/dom-test-run.js`),
 * as well as against live pages and popup.preview.html's simulated
 * responses.
 */

// Phase 384: these scripts are on this page, so the popup does not inject them
// again (src/pageScripts.js, ensurePageScripts()).
globalThis.__measuredPageScripts = 'loaded';

// One entry per retailer this extension has an adapter for. Adding a
// new retailer means adding one adapter file plus one line here — the
// dispatcher itself doesn't change. An adapter doesn't need to
// implement every capability (Old Navy's adapter today only reads a
// real per-listing size chart, not a live selector grid) — every call
// site below guards each method as optional.
const ADAPTERS = [victoriasSecretAdapter, oldNavyAdapter, targetAdapter];

/**
 * The point at which a parsed chart is worth stopping for. One bucket
 * is not a chart: chartMatcher.js would return that single option for
 * any measurements at all, so it discriminates nothing and is no reason
 * to skip looking for a real chart. Two or more can actually answer
 * "which size", which is the whole question.
 */
const MIN_BUCKETS_FOR_A_USABLE_CHART = SIZING_CONSTANTS.MIN_BUCKETS_FOR_A_USABLE_CHART;

/**
 * This hostname's verified size-label aliases from brands.json.
 *
 * Phase 35: ThirdLove's live selector uses its own 'Precise Size'
 * vocabulary (SM/MD/LG plus + and ++ variants), which no pattern can
 * safely guess at, so the mapping lives in brands.json as researched
 * brand data alongside every other verified fact about a retailer,
 * rather than as a hardcoded special case inside the matcher.
 *
 * Cached after the first read: the file never changes within a page's
 * life, and the alpha reader runs on every extraction.
 */
let _brandDataPromise = null;

/**
 * Phase 40: this page's brands.json entry, however it can be identified.
 *
 * Brand identity used to come only from a registered retailer adapter, so a
 * retailer without one was permanently anonymous and could never have its own
 * researched data applied, no matter how well verified that data was. That is
 * backwards: an adapter exists to handle a page whose structure needs code,
 * which is a completely separate question from whether we know whose page it
 * is. Blush needs no adapter (its size selector reads generically) and does
 * publish a real, verified size conversion, so hostname matching against a
 * `hosts` list in brands.json is enough to reach it.
 *
 * Adapters still win when present: they can distinguish brands within a single
 * host (Target's detectBrandId), which a hostname never can.
 */
/**
 * Phase 40: which brands.json entry claims this hostname, if any.
 *
 * Split out of loadBrandEntry() so it is reachable from content.dom.test.html
 * with a synthetic brand list, rather than only through a fetch plus a
 * location this harness cannot change. Exact hostname match on purpose: a
 * suffix match would let any host ending in a brand's domain claim its data.
 *
 * @param {object[]} brands
 * @param {string} hostname
 * @returns {object|null}
 */
function matchBrandByHost(brands, hostname) {
  if (!Array.isArray(brands) || !hostname) return null;
  return brands.find((entry) => entry && Array.isArray(entry.hosts) && entry.hosts.includes(hostname)) || null;
}

/**
 * Phase 41: everything on this page that claims to name the product's brand.
 *
 * Raw DOM harvesting only, exactly like the chart harvesting above: this
 * collects plain strings and src/brandMatcher.js decides what they mean.
 * Nothing here is new scraping invented for this feature except the
 * "labelled Brand row" reader, which is the generic shape of the field every
 * marketplace publishes.
 *
 * Ordered most trustworthy first. A per-host selector was verified against
 * that host specifically, so it outranks the generic markup readers; matching
 * is exact equality either way, so order only decides between two signals
 * naming DIFFERENT known brands, which is already a broken page.
 *
 * @param {object|null} product - readPage()'s result, for its JSON-LD brand
 * @returns {{structured: string[], title: string}}
 */
/**
 * Phase 51: does this spec-row label introduce the brand?
 *
 * A WHITELIST, deliberately, not a prefix or substring match. Every Amazon
 * listing checked live carries a "Brand Size" row right alongside the brand
 * one, and its value is a measurement rather than a brand: "Bust (in)" on
 * Bali, "US Size" on Maidenform, "Band" on Chantelle. Anything looser than an
 * exact set would harvest those as candidate brand names.
 *
 * It was exactly "Brand" until now, which is why it never fired on Amazon at
 * all: every one of those four pages labels the row "Brand Name". The three
 * that resolved correctly did so through the byline instead, so this reader
 * failing was invisible until a listing turned up with no byline element this
 * project knew about.
 *
 * @param {string} label
 * @returns {boolean}
 */
function isBrandRowLabel(label) {
  const normalized = (label || '').trim().replace(/\s*:\s*$/, '').replace(/\s+/g, ' ').toLowerCase();
  return normalized === 'brand' || normalized === 'brand name';
}

function collectBrandNameSignals(product) {
  const structured = [];
  let seller = null;
  const push = (text) => {
    if (typeof text !== 'string') return;
    const trimmed = text.trim();
    // A brand field is a short phrase. Anything long is a paragraph that
    // happens to sit in the element, and can only waste a comparison.
    if (trimmed && trimmed.length <= 120 && structured.indexOf(trimmed) === -1) structured.push(trimmed);
  };

  try {
    const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
    // Phase 221: a host whose own page data names the label its structured
    // brand field does not (www.fabletics.com: JSON-LD "fabletics" on YITTY
    // products too). First, so it decides between the two. It yields nothing
    // on any other page, which leaves every signal below as it was.
    const pageDataRule = siteConfig && siteConfig.pageDataBrand;
    if (pageDataRule && typeof brandNameFromPageData === 'function') {
      const script = document.getElementById(pageDataRule.scriptId);
      push(brandNameFromPageData(script ? script.textContent : null, location.pathname, pageDataRule));
    }

    // Phase 365: on Walmart, Macy's and Nordstrom, the brand the listing's own
    // product data names (readRetailerSizeOptionsForPage()). Walmart's pages
    // carry no JSON-LD brand at all, so Freya, Glamorise and Fruit of the Loom
    // listings there were read as unknown sellers. Nothing on any other host.
    const retailerData = (siteConfig && siteConfig.retailerProductData) ? readRetailerSizeOptionsForPage() : null;
    if (retailerData && retailerData.ok && retailerData.brand) push(retailerData.brand);
    // Phase 378, Part 2.2: Walmart's seller, which its brand field is weighed
    // against (src/brandMatcher.js brandFieldSetAside()).
    if (retailerData && retailerData.ok && typeof retailerData.seller === 'string' && retailerData.seller.trim()) seller = retailerData.seller.trim();

    // Phase 381 (P19): each selector checked on its own; one the page can't
    // parse had thrown out every brand signal after it.
    const selectors = parseableSelectors(siteConfig && siteConfig.brandNameSelectors);
    selectors.forEach((selector) => {
      document.querySelectorAll(selector).forEach((el) => push(el.textContent));
    });

    // The site's own structured statement, already parsed out of JSON-LD by
    // productExtractor.js. Free: no extra DOM work at all.
    if (product && product.brand) push(product.brand);

    document.querySelectorAll('meta[property="og:brand"], meta[name="brand"]').forEach((el) => push(el.getAttribute('content')));
    // Phase 381 (P7): the page-wide brand fields below are read outside any
    // block of other products (isInOtherProductBlock()): a cross-sell card's
    // own brand field, "Wacoal" under a Marlowe & Finch listing, is that
    // card's brand, not the listing's.
    const own = (el) => !isInOtherProductBlock(el, siteConfig);
    document.querySelectorAll('[itemprop="brand"]').forEach((el) => { if (own(el)) push(el.getAttribute('content') || el.textContent); });

    // A specification row whose label names the brand. This is the shape
    // department stores and marketplaces use for product details, in both
    // table and definition-list form.
    document.querySelectorAll('tr').forEach((row) => {
      const cells = row.querySelectorAll('th, td');
      if (cells.length >= 2 && isBrandRowLabel(cells[0].textContent) && own(row)) push(cells[1].textContent);
    });
    document.querySelectorAll('dt').forEach((term) => {
      if (isBrandRowLabel(term.textContent) && term.nextElementSibling && own(term)) push(term.nextElementSibling.textContent);
    });
  } catch (err) {
    // Harvesting is best effort. A selector that throws must never break an
    // extraction, exactly like every other reader in this file.
  }

  return { structured, title: (product && product.name) || document.title || '', ...(seller ? { seller } : {}) };
}

/**
 * Which brands.json entry describes this product, and how we know.
 *
 * Three steps, fastest and most certain first. The ordering is the design,
 * not an implementation detail:
 *
 *   1. a registered adapter for this hostname (it can also tell brands apart
 *      WITHIN one host, which nothing else can — see target.js)
 *   2. a brand's own `hosts` list (Phase 40)
 *   3. the brand written on the page itself (Phase 41)
 *
 * Step 3 runs only when 1 and 2 both find nothing, which is exactly the
 * "this could be anyone's product" case: a marketplace or department store
 * that no single brand can ever claim.
 *
 * @param {object|null} product
 * @returns {Promise<{entry:object|null, matchedVia:string|null}>}
 */
async function loadBrandEntry(product) {
  try {
    if (!_brandDataPromise) {
      // Phase 505: a record awaiting the bust reader is no record (src/brandMatcher.js).
      _brandDataPromise = fetch(chrome.runtime.getURL('brands.json')).then((res) => res.json()).then(publishedBrandData);
    }
    let data;
    try {
      data = await _brandDataPromise;
    } catch (err) {
      // Phase 381 (P20): the brand data itself failed to load. Said so in the
      // diagnostics (not "no brand text was found on this page"), and the
      // next read tries the file again rather than keeping the failure for
      // the life of the page.
      _brandDataPromise = null;
      return { entry: null, matchedVia: null, brandDataUnavailable: `${err && err.name}: ${err && err.message}` };
    }
    const brands = (data && data.brands) || [];

    const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
    const adapter = getActiveAdapter();

    // Phase 42: these are two different mechanisms and used to share one
    // label. ThirdLove reported `brandMatchedVia: "hostname adapter"`
    // alongside `hasRegisteredAdapter: false` in two consecutive live reads,
    // which is self-contradictory on its face: it cannot have matched
    // through an adapter that does not exist. ThirdLove has never had one.
    // What it actually has is a brandId in siteAdapters.js, which is
    // per-host config data, not code.
    //
    // Order also swapped, and this is the more correct one: a registered
    // adapter can tell brands apart WITHIN a host (target.js's
    // detectBrandId), so it outranks a static per-host constant. Where its
    // detectBrandId finds nothing, the static value below still applies.
    const adapterBrandId = adapter
      ? (adapter.detectBrandId ? adapter.detectBrandId(document) : adapter.brandId)
      : null;
    if (adapterBrandId) {
      return { entry: brands.find((entry) => entry.id === adapterBrandId) || null, matchedVia: 'hostname adapter' };
    }

    const configBrandId = (siteConfig && siteConfig.brandId) || null;
    if (configBrandId) {
      return { entry: brands.find((entry) => entry.id === configBrandId) || null, matchedVia: 'per-host brand config' };
    }

    // Phase 366, Part 3: a host that sells several lines and declares which of
    // its own categories is one brand's (Cacique on www.lanebryant.com). Read
    // off the page's breadcrumb links only; anywhere else on the host, and on
    // every other host, nothing changes.
    const crumbRule = siteConfig && siteConfig.brandFromBreadcrumb;
    if (crumbRule && typeof brandFromBreadcrumbPaths === 'function') {
      const paths = Array.from(document.querySelectorAll(crumbRule.selector)).map((a) => {
        try { return new URL(a.getAttribute('href'), location.href).pathname; } catch (err) { return null; }
      }).filter(Boolean);
      const crumbBrandId = brandFromBreadcrumbPaths(crumbRule, paths);
      const crumbEntry = crumbBrandId ? brands.find((entry) => entry.id === crumbBrandId) : null;
      if (crumbEntry) {
        return { entry: crumbEntry, matchedVia: "this store's own category for the page", matchedText: paths.join(' > ') };
      }
    }

    // Phase 426: a multi-label host that declares which label its page title
    // names (Cotton On Body on cottonon.com, src/brandMatcher.js brandFromTitleText()).
    const titleRule = siteConfig && siteConfig.brandFromTitle;
    if (titleRule && typeof brandFromTitleText === 'function') {
      const titleBrandId = brandFromTitleText(titleRule, document.title || '', location.pathname);
      const titleEntry = titleBrandId ? brands.find((entry) => entry.id === titleBrandId) : null;
      if (titleEntry) {
        return { entry: titleEntry, matchedVia: "this store's own page title", matchedText: document.title || '' };
      }
    }

    // Phase 431: a store selling several labels on its own brand's host, each
    // product's label its own vendor, named in its JSON-LD brand
    // (montelleintimates.com: Fleur't, Miel Seamless, Rya and Montelle's own
    // "Montelle Boutique"). A vendor the host declares is that entry; any other
    // vendor read is not the host's brand, and the page's own signals decide;
    // no vendor read, and the host's own list decides as before.
    const vendorRule = siteConfig && siteConfig.brandFromVendor;
    let vendorNotTheHosts = false;
    if (vendorRule && typeof brandFromVendorName === 'function') {
      const verdict = brandFromVendorName(vendorRule, product && product.brand);
      const vendorEntry = verdict && verdict.brandId ? brands.find((entry) => entry.id === verdict.brandId) : null;
      if (vendorEntry) return { entry: vendorEntry, matchedVia: "this product's own vendor on a store selling several labels", matchedText: verdict.vendor };
      if (verdict && verdict.otherVendor) vendorNotTheHosts = true;
    }

    const byHost = vendorNotTheHosts ? null : matchBrandByHost(brands, location.hostname);
    if (byHost) return { entry: byHost, matchedVia: "brand's own hosts list" };

    const signals = collectBrandNameSignals(product);
    const identified = identifyBrandFromPage(signals, brands);
    if (identified) {
      return {
        entry: brands.find((entry) => entry.id === identified.brandId) || null,
        matchedVia: identified.matchedVia,
        matchedText: identified.matchedText,
      };
    }

    // Phase 46: the final no-match. Report what the page DID claim its brand
    // was, if anything, so it can be staged for review rather than read once
    // and discarded. Reuses the signals already harvested above; nothing is
    // scraped again for this.
    return { entry: null, matchedVia: null, unmatchedCandidate: unmatchedBrandCandidate(signals) };
  } catch (err) {
    // Brand data is an enhancement: without it the readers behave exactly as
    // they did before, so a failed load must never break an extraction.
    return { entry: null, matchedVia: null };
  }
}

function getActiveAdapter() {
  return ADAPTERS.find((adapter) => adapter.hostnames.includes(location.hostname)) || null;
}

/**
 * Phase 380: a shopper's review is never the listing's own copy. Nordstrom's
 * review cards open like any accordion (a control over each comment), so a
 * reviewer's "runs small in the band and large in the cup" was read as the
 * listing's own fit instruction and moved every shopper up a band, at Strong
 * Match (nordstrom-8531138, Adore Me's London bra: 7 of 11 benchmark bodies).
 * Recognised by the page's shape, on any store: schema.org review markup; an
 * element whose id, class, test id or label names reviews or ratings as a word
 * (not "overview" or "preview"); or a card carrying its own star rating.
 *
 * Phase 423: shared with the listing's own sizes (readListingSizeLabels()),
 * so a reviews panel's filters are never the listing's sizes either. Read live
 * 2026-10-11 on Vuori's phone page: its reviews' "Size" filter is a set of
 * radios named "size" (class `gtm-reviews-size`, values 14 to 23), read beside
 * XXS to XXL, and a bra sold only in letters was taken for one sold in
 * something else ("Not available here" in Dan's Shop tab).
 *
 * @param {Element} el
 * @returns {boolean}
 */
const REVIEW_WORD = /(?:^|[^a-z])(?:reviews?|ratings?)(?:[^a-z]|$)/i;
function isInShopperReview(el, { starCards = true } = {}) {
  for (let node = el, depth = 0; node && node.nodeType === 1 && depth < 12; node = node.parentElement, depth += 1) {
    if (node.tagName === 'MAIN' || node.tagName === 'BODY') break;
    if (node.matches('[itemprop~="review"], [itemtype*="schema.org/Review" i]')) return true;
    const marks = ['id', 'class', 'data-testid', 'aria-label']
      .map((name) => node.getAttribute(name) || '')
      .join(' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2');
    if (REVIEW_WORD.test(marks)) return true;
    if (starCards && depth <= 2 && node.querySelector('[aria-label*="out of 5 stars" i], [data-testid="stars"]')) return true;
  }
  return false;
}

/**
 * Fix 1: generic (no VS-specific class names) DOM extraction of
 * expandable/accordion content — <details>, [aria-expanded]/
 * [aria-controls] pairs, and headings whose next sibling is CSS-hidden.
 * Distinguishes "hidden but present in the DOM" (captured normally)
 * from "genuinely not in the DOM yet, likely loaded after a click via
 * a network request" (flagged contentMayBeIncomplete, since that text
 * is invisible to this extension no matter what).
 *
 * Real bug, live-caught (this is what was actually behind two visibly
 * identical Old Navy bralette listings — same page structure, same
 * chart format — producing different results, one falling all the way
 * back to "no style detected"): this generic DOM-pattern scraper also
 * matches disclosure widgets that have NOTHING to do with product
 * content, because real sites legitimately build their own UI out of
 * the exact same [aria-expanded]/[aria-controls] and <details>-shaped
 * markup this function is watching for. Live-confirmed on a real Old
 * Navy product page: 13 of 14 [aria-expanded][aria-controls] elements
 * were the site's own NAVIGATION MEGAMENU flyouts, and a separate
 * "Show more" toggle revealed a pure link list of OTHER products'
 * names (a "you may also like" cross-link cluster). That text all
 * flows into style classification alongside the real product copy —
 * live-confirmed this leaked a stray "racerback" keyword match from an
 * unrelated related-product's name, which is exactly the kind of
 * single-count match styleClassifier.js's own doc comment already
 * warned could tie a genuine match and force a false "no style
 * detected" fallback. Two real products with visibly identical Size &
 * fit panels differ only in which of these unrelated widgets happen to
 * be mounted (and how many nav categories happen to be expanded) at
 * the moment the content script scrapes — a timing/DOM-composition
 * race, not a difference in the product content itself.
 *
 * Fixed with two retailer-general heuristics (neither is an Old-Navy-
 * specific patch — both rest on close-to-universal HTML/e-commerce
 * conventions):
 *   1. Scope to the page's <main> landmark when present (falling back
 *      to the full root otherwise), and separately exclude any match
 *      whose ancestor is a nav/header/footer landmark even within that
 *      scope — real product content never legitimately lives in site
 *      chrome, on any retailer.
 *   2. Skip any disclosure target that's (almost entirely) anchor-link
 *      text — a real fit/size/fabric accordion is prose about THIS
 *      product; a disclosure whose revealed content is just a list of
 *      links to OTHER pages is a link/tag cluster, never genuine
 *      product copy, regardless of which site built it.
 *
 * Phase 253: plus, on a host that declares them, siteAdapters.js's
 * excludeDescriptionWithin, containers whose text is not this listing's
 * own. Nothing inside one is read, by any of the three patterns.
 *
 * @param {Document} doc
 * @param {string[]} [excludedContainers] - selectors from the host's excludeDescriptionWithin
 * @returns {{textBlocks:string[], contentMayBeIncomplete:boolean}}
 */
function extractAccordionText(doc, excludedContainers) {
  const root = doc || document;
  const searchRoot = (root.querySelector && root.querySelector('main')) || root;
  const textBlocks = [];
  let contentMayBeIncomplete = false;
  const excluded = Array.isArray(excludedContainers) ? excludedContainers : [];

  // A bad selector costs only its own exclusion, never the read.
  function isExcluded(el) {
    return excluded.some((selector) => {
      try { return !!el.closest(selector); } catch (err) { return false; }
    });
  }

  function isChrome(el) {
    if (isExcluded(el)) return true;
    if (isInShopperReview(el)) return true;
    return !!el.closest('nav, [role="navigation"], header, [role="banner"], footer, [role="contentinfo"]');
  }

  // A real fit/size/fabric accordion is prose; a "you may also like"/
  // "related searches" disclosure is structurally just a list of <a>
  // links to other pages. >80% of an element's own text living inside
  // <a> tags is a link cluster by construction, not descriptive copy.
  function isLinkCluster(el) {
    const totalLen = (el.textContent || '').length;
    if (!totalLen) return false;
    const linkLen = Array.from(el.querySelectorAll('a')).reduce((sum, a) => sum + (a.textContent || '').length, 0);
    return linkLen / totalLen > 0.8;
  }

  searchRoot.querySelectorAll('details').forEach((node) => {
    if (isChrome(node)) return;
    const summary = node.querySelector('summary');
    const summaryText = summary ? summary.textContent : '';
    const bodyText = (summaryText ? node.textContent.replace(summaryText, '') : node.textContent) || '';
    if (bodyText.trim() && !isLinkCluster(node)) {
      textBlocks.push(bodyText.trim());
    } else if (summary && !bodyText.trim()) {
      // A real toggle control with no body text anywhere in the DOM —
      // likely loaded on demand, not just CSS-hidden.
      contentMayBeIncomplete = true;
    }
  });

  searchRoot.querySelectorAll('[aria-expanded][aria-controls]').forEach((control) => {
    if (isChrome(control)) return;
    const targetId = control.getAttribute('aria-controls');
    const target = targetId ? root.getElementById(targetId) : null;
    if (!target) {
      contentMayBeIncomplete = true; // the control exists, but its content isn't in the DOM at all
      return;
    }
    if (isChrome(target) || isLinkCluster(target)) return;
    const text = (target.textContent || '').trim();
    if (text) textBlocks.push(text);
  });

  searchRoot.querySelectorAll('h2, h3, h4').forEach((heading) => {
    if (isChrome(heading)) return;
    const sibling = heading.nextElementSibling;
    if (!sibling) return;
    const style = (root.defaultView || window).getComputedStyle(sibling);
    // display:none/visibility:hidden are one real hidden-accordion
    // technique; max-height:0 (usually paired with overflow:hidden, for
    // an animated collapse) is a separate, at least equally common one
    // — live-confirmed on a real Old Navy product page, where a
    // heading's collapsed panel sibling is display:grid/visibility:
    // visible but max-height:0px. Both must be checked, not just one.
    const collapsedByMaxHeight = parseFloat(style.maxHeight) === 0;
    if ((style.display === 'none' || style.visibility === 'hidden' || collapsedByMaxHeight) && !isLinkCluster(sibling)) {
      const text = (sibling.textContent || '').trim();
      if (text) textBlocks.push(text);
    }
  });

  return { textBlocks, contentMayBeIncomplete };
}

/**
 * Shared DOM visibility check — an element with zero rendered size is
 * either off-screen, display:none, or in an inactive tab panel, none
 * of which should be read as "the current, real state of the page."
 */
function isVisible(el) {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Phase 381 (P19): the selectors a host declares that the page can parse. One
 * malformed selector in a list (a typo, a `:has()` the browser doesn't know)
 * made querySelectorAll or closest() throw for the whole list, so the size
 * harvest failed as an extraction error on every page of that host. Each is
 * tried on its own and a bad one is left out; `dropped` says which, for the
 * diagnostics.
 *
 * @param {Array<string>|undefined} list
 * @returns {string[]}
 */
const _droppedHostSelectors = new Set();
function parseableSelectors(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((selector) => {
    if (typeof selector !== 'string' || !selector.trim()) return false;
    try {
      document.createDocumentFragment().querySelector(selector);
      return true;
    } catch (err) {
      _droppedHostSelectors.add(selector);
      return false;
    }
  });
}

/**
 * Phase 246, 294, 319, and Phase 381 (P3, P4): does an element sit in a block
 * that names itself another product offered beside this one, a size
 * calculator, or a review widget's star histogram, or in one of the host's
 * own declared containers (`excludeSizeControlsWithin`)?
 *
 * Only an ancestor's own tag, id or class is read, and a phrase must be whole
 * words in order ("complete-the-look", "completeTheLook", "wear-with"), the
 * same kind of self-naming test as Phase 206's model-size row. The history of
 * each name is at readSizeSelectorCandidates() below.
 *
 * Phase 381 adds the common names Stage 1's audit listed (P4): related
 * products, shop the look, you may also like, upsell, cross-sell, frequently
 * bought together, product carousel, quick add, bundle builder, recently
 * viewed, recommended products; and (P3) a size calculator, size finder, fit
 * finder or size quiz, which three of the four hosts' own exclusions already
 * name (ThirdLove's component-fitform-calculator, Evelyn & Bobbie's
 * .eb-size-finder and .eb-size-quiz): any other store's visible band/cup
 * calculator beside the listing's own XS-XL had been read as the listing's
 * sizes. The page-reading survey (audits/page-reading-survey.js) read every
 * benchmark page for these names first: "product grid", "product card" and
 * "carousel" alone are not on the list, because a listing's own product form
 * sits in a "grid__item" on SHEFIT's store.
 *
 * Used by every reader that must not take another product's controls, brand
 * or stock for the listing's: the size harvest, the brand fields, the buy
 * controls, the sold-out statements and the gate's product form.
 */
const OTHER_PRODUCT_BLOCK_NAMES = [
  ['complete', 'the', 'look'], ['wear', 'with'], ['pair', 'it', 'with'], ['recommendation'], ['recommendations'], ['star', 'distribution'],
  ['related', 'products'], ['related', 'product'], ['related', 'items'], ['shop', 'the', 'look'], ['you', 'may', 'also', 'like'],
  ['you', 'might', 'also', 'like'], ['upsell'], ['up', 'sell'], ['upsells'], ['cross', 'sell'], ['crosssell'], ['frequently', 'bought', 'together'],
  ['product', 'carousel'], ['products', 'carousel'], ['quick', 'add'], ['quickadd'], ['bundle', 'builder'], ['recently', 'viewed'],
  ['recommended', 'products'],
  ['calculator'], ['size', 'finder'], ['sizefinder'], ['fit', 'finder'], ['fitfinder'], ['size', 'quiz'], ['fit', 'quiz'],
];
function namesOtherProductBlock(node) {
  const words = [node.tagName, node.getAttribute('id'), node.getAttribute('class')].join(' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return OTHER_PRODUCT_BLOCK_NAMES.some((phrase) => words.some((_, i) => phrase.every((word, j) => words[i + j] === word)));
}
function isInOtherProductBlock(el, siteConfig) {
  if (!el || !el.parentElement) return false;
  const config = siteConfig !== undefined ? siteConfig : ((typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null);
  const declared = parseableSelectors(config && config.excludeSizeControlsWithin);
  if (declared.some((selector) => !!el.closest(selector))) return true;
  // A named ancestor that holds the page's own heading is the page, not a block
  // beside the listing: Patagonia's page wrapper carries the state class
  // "js-page-quickadd-initialized", which named the whole listing a quick add
  // (found by the benchmark, patagonia-32130: no size, no buy control read).
  const heading = document.querySelector('h1');
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (namesOtherProductBlock(node) && !(heading && node.contains(heading))) return true;
  }
  return false;
}

/**
 * Phase 297: an element's text as a sighted shopper reads it — its own text
 * with every descendant that measures zero left out.
 *
 * Read live 2026-09-20 on www.wearpepper.com. Pepper's own size control is a
 * row of <label>s, each one the size followed by a screen-reader note:
 *
 *   <label for="01-4-38">38<span class="visually-hidden">Variant sold out or
 *   unavailable</span></label>
 *
 * A sighted shopper sees "38". textContent says "38Variant sold out or
 * unavailable", thirty-three characters, and the harvest below keeps only
 * clusters whose items are eight characters or fewer, so every label of
 * Pepper's own control was dropped before any reader saw it — on the alpha
 * listing too ("XXSVariant sold out or unavailable"). That is the whole reason
 * Pepper's listings offered this project nothing of their own.
 *
 * The note is in the markup of EVERY option, sold out or not, so it is never
 * part of the size and is not read as a stock note (Phase 199's
 * readSelectOptionText() reads a real trailing note, "32A - Only one left",
 * which has a separator and appears only where it is true).
 *
 * WHY THIS IS NOT isVisible(). The obvious test — this file's own
 * `rect.width > 0 && rect.height > 0` — reads these two spans differently,
 * and the difference is the worst one available. Pepper's theme carries
 * Dawn's rule:
 *
 *   .product-form__input input:not(.disabled) + label > .visually-hidden
 *     { display: none; }
 *
 * so the note is `display:none`, and measures 0x0, on an option that is IN
 * STOCK, and stays a `position:absolute; width:1px; height:1px;
 * clip:rect(0,0,0,0)` box, which measures 1x1, on one that is SOLD OUT.
 * Measured live 2026-09-20, both states on the same listing. An isVisible()
 * test would therefore have kept the note on exactly the sold-out options,
 * pushed those labels back over the eight-character cut, and dropped them —
 * leaving a cluster of nothing but in-stock sizes, which every reader
 * downstream would have read as "this listing sells only these, and all of
 * them are available". That is a worse answer than reading nothing.
 *
 * So the test is the one thing that is true of both states and of every
 * screen-reader-only convention: a box under 2 CSS pixels cannot be showing a
 * shopper any text. Nothing about the sold-out mark is lost by leaving the
 * note out, because the mark is on the option's own input either way, which
 * is what isElementDisabled() below reads.
 *
 * Not Pepper-only. Surveyed across the roster's 46 Shopify stores on
 * 2026-09-20, eight print their options this way: Kiki de Montparnasse, Livy,
 * Pepper, Kindred Bravely, Fashion Forms, Harper Wilde, On Gossamer and
 * Le Mystere.
 *
 * An element whose text is ALL off screen reads as empty here and is dropped
 * by the same length test, which is the same answer for the same reason.
 *
 * @param {Element} el
 * @returns {string}
 */
function readVisibleText(el) {
  // A screen-reader-only box: 1px square and clipped, or collapsed to nothing.
  // Either way too small to print a character.
  const showsTextToShopper = (node) => {
    const rect = node.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2;
  };
  let text = '';
  const walk = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 3) { text += child.textContent; return; }
      if (child.nodeType !== 1) return;
      if (!showsTextToShopper(child)) return;
      walk(child);
    });
  };
  walk(el);
  return text.trim();
}

/**
 * Fix 1 (this phase's priority): generic, no-adapter-needed reading of
 * the live, purchasable size-SELECTOR UI — structurally different from
 * a size CHART (readChartCandidates() below): a chart is an
 * educational reference table, usually in a modal/accordion; a
 * selector is the "which of these can I actually add to bag right now"
 * control cluster directly on the page, and a far more universal
 * signal — retailers need SOME consistent, machine-readable way to
 * mark a size unselectable so their own checkout can't process an
 * out-of-stock order.
 *
 * Zero judgment happens here about which cluster IS a size selector —
 * that's sizeDataExtractor.js's selectSizeSelectorGrid()'s job, working
 * from plain data. This function only harvests every visible cluster
 * of same-parent clickable elements as raw {label, disabled} pairs.
 * Live-verified disabled-state signals (Old Navy's "Lace Balconette
 * Bra" struck-through sold-out sizes): the `disabled` DOM property,
 * `aria-disabled="true"`, a class name matching /sold-?out|unavailable
 * |disabled/i, or a strikethrough style (text-decoration: line-through,
 * on the element itself or a child span wrapping its label text).
 *
 * Phase 157: plus, on a host that declares them, siteAdapters.js's
 * soldOutOptionClasses, matched as whole class tokens. Torrid marks a
 * sold-out size only with class `unselectable`, which none of the generic
 * signals read. It is not added to the generic pattern because it is also
 * a common user-select utility class elsewhere.
 *
 * Phase 240: and siteAdapters.js's soldOutOptionInnerClasses, the same whole
 * class tokens matched on any element inside the option. Amazon's size swatch
 * is an LI whose own class says nothing; the sold-out mark is on the button
 * span inside it (`a-button-unavailable`).
 *
 * Phase 397: and siteAdapters.js's soldOutOptionInnerSelectors, selectors
 * matched on any element inside the option. Amazon's PHONE page (what Safari
 * on an iPhone is sent) marks a size it can't sell only on the swatch's own
 * <input aria-disabled="true">, with no a-button-unavailable anywhere.
 *
 * @returns {Array<Array<{label:string, disabled:boolean}>>}
 */
// Phase 466 (Dan's batch 7): what readSizeSelectorCandidates() last read of a host's drawn rows, for the diagnostics.
let _drawnSizeRowsRead = null;

function readSizeSelectorCandidates(opts = {}) {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const soldOutClasses = (siteConfig && Array.isArray(siteConfig.soldOutOptionClasses)) ? siteConfig.soldOutOptionClasses : [];
  const soldOutInnerClasses = (siteConfig && Array.isArray(siteConfig.soldOutOptionInnerClasses)) ? siteConfig.soldOutOptionInnerClasses : [];
  const soldOutInnerSelectors = (siteConfig && Array.isArray(siteConfig.soldOutOptionInnerSelectors)) ? siteConfig.soldOutOptionInnerSelectors : [];
  // Phase 242: on a host that declares them, containers whose size controls
  // belong to something other than this listing (ThirdLove's Precise Size
  // calculator and its complete-the-look products). Nothing inside one is
  // harvested, button or select.
  // Phase 381 (P19): each checked on its own, so one the page can't parse
  // leaves out that one alone (parseableSelectors()).
  // Phase 246: and on every host, a block that names itself another product
  // offered beside this one. Read live 2026-09-15: Agent Provocateur's Paige
  // Moulded Plunge Bra carries a <product-wear-with> block whose Paige Full Cup
  // Bra has its own "Select Size" list of bra sizes, longer than the listing's,
  // so it won the combined reader and 9 of the listing's in-stock sizes read
  // sold out; Curvy Kate's US store has section#complete-the-look with a brief's
  // "Select Size"; ThirdLove's complete-the-look is Phase 242's. Only the
  // ancestor's own tag, id or class is read, and the phrase must be whole words
  // in order ("complete-the-look", "completeTheLook", "wear-with"), the same
  // kind of self-naming test as Phase 206's model-size row.
  //
  // Phase 294: and a block that names itself a recommendation. Read live
  // 2026-09-20: every Blush PDP carries two carousels of other products,
  // div.recommendations and div.recommendation-look, each card with its own
  // rendered quick-add size row. On the alpha-only Delphine 1/4 Cup Bra a
  // recommended bra's 32B-38DD row was the only band/cup selector on the page,
  // so the listing was told "34D, This size is in stock"; on the Lace Push-Up a
  // recommended No-Show's 27 buttons outscored the listing's own 20. The word
  // is the noun, whole, so "recommended" and "recommender" are not read.
  // Shopify's own <product-recommendations> element is the same block.
  //
  // And "pair it with", which is the same block under a third name and NOT
  // Blush's: Pepper's alpha-only Limitless Wirefree Scoop Bra (sold XXS to XL)
  // carries a <pair-it-with> carousel whose bras have their own "Select Size"
  // list, 30A to 38B, read live 2026-09-20. That is the whole reason this is a
  // generic rule and not a Blush entry: a survey of 59 bra listings across 35
  // stores this phase found the leak on two brands, under three names.
  //
  // Phase 319: and a review widget's star histogram, which is not a cross-sell
  // but is read the same way. Yotpo's <ul class="yotpo-star-distribution"> is a
  // row of five buttons, one per star rating, each printing its review count.
  // Read live 2026-09-21 on Icebreaker's Queens Clasp Bra ("56", "41", "30",
  // "21", "10"): two counts look like bands, so readListingSizeScope() saw "a
  // band row on the page" and left a bra sold XS to XL on its band/cup answer.
  //
  // Phase 381: the names, and the host's own containers, are one test now
  // (isInOtherProductBlock() above), which the brand, stock and gate readers
  // share, with the common cross-sell and calculator names added (P3, P4).
  //
  // Phase 437 (the live sweep): and a shopper-reviews panel's filters, by the
  // review markup and names alone (isInShopperReview() without its star-card
  // test, which a product's own size row beside its rating summary would
  // meet). Read live 2026-10-17 on Knix's Uplift Push Up Bra: Okendo's reviews
  // filter "Current Band Size <32 32 ... 48+" and "Current Cup Size AA ... H+"
  // (div.oke-w-reviews-filters, checkboxes) was the only band and cup row
  // drawn, the listing's own sizes sitting in a closed dropdown, so the card
  // read bands from 32 and Knix's F as her cup, and told a 30D shopper the
  // bra's bands start at 32 on a listing selling 28 and 30.
  // Phase 538 (the store sweep's Stage 2b, fix 2): and, for the swim and underwear reader only (`opts.garment`), a row
  // the host's own markup names for another dimension than size (siteAdapters.js otherDimensionRows). Calvin Klein's
  // Invisibles hipsters at Amazon draw a "3 / 5" pack-count row (#inline-twister-row-number_of_items) beside their sizes
  // (#inline-twister-row-size_name), so the reader saw two size pickers and read neither. The bra card's read is unchanged.
  const otherDimensionRows = opts.garment && siteConfig && siteConfig.otherDimensionRows ? siteConfig.otherDimensionRows : null;
  const inOtherDimensionRow = (el) => {
    if (!otherDimensionRows || !el || typeof el.closest !== 'function') return false;
    try { return !!el.closest(otherDimensionRows); } catch (err) { return false; }
  };
  const isInExcludedContainer = (el) => isInOtherProductBlock(el, siteConfig) || isInShopperReview(el, { starCards: false }) || inOtherDimensionRow(el);

  // Phase 297: and the control a <label> is FOR, where the page marks the
  // label's own box with nothing at all.
  //
  // Read live 2026-09-20 on www.wearpepper.com's Limitless Wirefree Scoop Bra
  // in Scarlet: the six size labels carry no class, no aria-disabled and no
  // strikethrough, and the sold-out mark is on the radio each one is for —
  // `<input class="option disabled">` for S, M and XL, `class="option"` for
  // XXS, XS and L, which is the store's own list exactly. Read from the label
  // alone every size on the listing reads in stock, so making the labels
  // readable without this would have traded "no stock signal" for a false one.
  //
  // Only the label's own control, through HTMLLabelElement.control, so this
  // reads the one input the page itself says the label belongs to and never a
  // neighbour.
  // Phase 363: an aria-label note may name the size behind a plain word for
  // "size" before it: Kohl's letter buttons print "SMALL" under aria-label
  // "Select size SMALL - out of stock" (and mark it with a dashed border drawn
  // in a gradient, nothing else), and Target's chips print "DDD" under "Cup
  // Size, DDD - Out of Stock" and "32b" under "size, 32b - Out of Stock" (Phase
  // 359's false "in stock" claims). Only that prefix: "Select size XS" never
  // marks an "S", and "Notify me" names no size at all.
  const ARIA_SIZE_PREFIX = /^\s*(?:select\s+)?(?:(?:cup|band)\s+)?size\s*[,:]?\s*$/i;
  function ariaNoteNamesSize(noteLabel, visible) {
    const note = String(noteLabel || '').trim();
    const shown = String(visible || '').trim();
    if (!shown) return false;
    if (note === shown) return true;
    if (note.length <= shown.length || note.slice(-shown.length).toUpperCase() !== shown.toUpperCase()) return false;
    return ARIA_SIZE_PREFIX.test(note.slice(0, note.length - shown.length));
  }

  function marksDisabled(el) {
    if (el.disabled) return true;
    if (el.getAttribute('aria-disabled') === 'true') return true;
    // Phase 373, Part 4.2: an option's own stock attribute, where it states one:
    // Fleur du Mal's option links carry data-available and
    // data-variant-sold-out. Only these explicit spellings are read.
    if (el.getAttribute('data-variant-sold-out') === 'true' || el.getAttribute('data-sold-out') === 'true'
      || el.getAttribute('data-available') === 'false' || el.getAttribute('data-variant-available') === 'false') return true;
    if (/sold[\s-]?out|unavailable|disabled/i.test((el.className || '').toString())) return true;
    // Phase 373, Part 4.1: "oos", out of stock, as a whole class token. Curvy
    // Couture marks a sold-out size label only with it ("SizeSwatch oos", read
    // live 2026-09-28: its 34DD and 40DDD, sold out in its own list, were
    // called in stock). A token of its own, so "boost" and "zoos" are not it.
    if (el.classList && (el.classList.contains('oos') || el.classList.contains('is-oos'))) return true;
    // Phase 457 (the readers phase, item 2): "out of stock" spelled as one
    // class token. Araks marks each sold-out size block only with it (<li
    // class="outOfStock">, Dan's captures of 2026-10-22: exactly the sizes its
    // own product list says can't be bought), so once its letter fits were read
    // every size read in stock. A whole token, as "oos" is.
    if (el.classList && Array.from(el.classList).some((name) => /^(?:is-)?out[-_]?of[-_]?stock$/i.test(name))) return true;
    if (soldOutClasses.some((name) => el.classList && el.classList.contains(name))) return true;
    if (soldOutInnerClasses.some((name) => el.querySelector && el.querySelector('.' + CSS.escape(name)))) return true;
    if (soldOutInnerSelectors.some((selector) => el.querySelector && el.querySelector(selector))) return true;
    // Phase 202: a sold-out note in the option's own aria-label, naming the same
    // size it prints. Honeylove's cup and band links, read live 2026-09-13, carry
    // aria-label "A - out of stock" and are otherwise marked only by a diagonal
    // line drawn in a ::before gradient, which none of the signals here read.
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && typeof readSelectOptionText === 'function') {
      const note = readSelectOptionText(ariaLabel);
      // Phase 297: compared against the text the option prints, read the same
      // way the harvest below reads it, so an option carrying a screen-reader
      // note still matches its own aria-label.
      if (note && note.soldOut && ariaNoteNamesSize(note.label, readVisibleText(el))) return true;
    }
    const hasStrikethrough = (node) => {
      const style = window.getComputedStyle(node);
      return !!(style.textDecorationLine && style.textDecorationLine.includes('line-through'));
    };
    if (hasStrikethrough(el)) return true;
    return Array.from(el.querySelectorAll('*')).some(hasStrikethrough);
  }

  // Phase 366, Part 6: and the one control an option's wrapper holds. Target
  // wraps each size chip in an <li>: the <button> inside carries the sold-out
  // class (styles_unavailable__...) and the aria-label "size, 32b  - Out of
  // Stock", and the <li>, which prints the same "32b", carries neither. Both are
  // harvested, so the wrapper's cluster called 11 benchmark sizes in stock whose
  // own chips said otherwise (Phase 364's finding). Only a wrapper holding
  // exactly one button or radio that prints exactly what the wrapper prints, so
  // a row, a card or a group of options never borrows one option's mark.
  function wrappedControlMarksDisabled(el) {
    if (!el || !el.querySelectorAll || el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'LABEL') return false;
    const shown = readVisibleText(el);
    if (!shown) return false;
    const controls = el.querySelectorAll('button, [role="radio"]');
    if (controls.length === 1) return readVisibleText(controls[0]) === shown && marksDisabled(controls[0]);
    // Phase 373, Part 4.1: or its one radio input and that input's own label.
    // b.tempt'd wraps each size in an <li> holding <input type="radio"
    // class="is-soldout"> and the <label> it is for; the <li> is what is
    // harvested (each label is alone in its <li>, so labels form no row), and it
    // carries no mark, so its 7 sold-out sizes read in stock (Phase 371, live
    // 2026-09-27 and 2026-09-28). Only exactly one radio, whose own label prints
    // what the wrapper prints, as for a button above.
    if (controls.length > 1) return false;
    const radios = el.querySelectorAll('input[type="radio"]');
    if (radios.length !== 1) return false;
    const labels = Array.from(el.querySelectorAll('label')).filter((label) => label.control === radios[0]);
    return labels.length === 1 && readVisibleText(labels[0]) === shown && (marksDisabled(radios[0]) || marksDisabled(labels[0]));
  }

  function isElementDisabled(el) {
    if (marksDisabled(el)) return true;
    if (wrappedControlMarksDisabled(el)) return true;
    const control = (el.tagName === 'LABEL') ? el.control : null;
    return !!(control && control !== el && marksDisabled(control));
  }

  // Phase 199: an option printing a US size beside the brand's own ("34G (34I
  // US)", Bare Necessities; "34E (USA 34DDD/F)", Curvy Kate) is one size, just
  // a longer label. cupDisplay.js's parseDualSizeLabel() is the whole test, so
  // nothing else gets past the cut because of it.
  const isDualLabel = (text) => typeof parseDualSizeLabel === 'function' && !!parseDualSizeLabel(text);

  // Phase 283: and a cup option printing the same cup twice, its own letter and
  // the D-spelling beside it. ThirdLove's split cup row prints "H (DDDDD)", nine
  // characters, one over the cut, so its H cup reached no reader at all and a
  // listing selling 34H, 36H and 38H offered this project no H. The whole test
  // is sizeDataExtractor.js's looksLikeCupLabel(), cup letters and an optional
  // bracket of cup letters and nothing else, the same shape of narrow exemption
  // as isDualLabel above.
  const isCupWithSpelling = (text) => typeof looksLikeCupLabel === 'function'
    && /\(/.test(text) && looksLikeCupLabel(text);

  // Phase 355: and a letter size with its cup range in brackets. Nike's
  // "2XL (A-B)", "2XL (C-E)" and "2XL (F-G)" are nine characters, so a listing
  // selling them offered this project no 2XL. sizeDataExtractor.js's
  // looksLikeCupGroupLabel() is the whole test, shape only.
  const isCupGroupShaped = (text) => typeof looksLikeCupGroupLabel === 'function' && looksLikeCupGroupLabel(text);

  // Phase 364, Part 3: and a letter size that lists the band/cup sizes it is
  // made for: "L (32DD, 34D, 36C)", Honeylove's "XS (30A-E, 32A-C)" and True &
  // Co's "(X-Small) 30-32DD/DDD" on Amazon, 10 to 21 characters. The reader's
  // own shape (sizeDataExtractor.js listedSizesOfLabel()) is the whole test.
  const isListedSizeLabel = (text) => typeof listedSizesOfLabel === 'function' && text.length <= 40 && !!listedSizesOfLabel(text);

  // Phase 367, Part 2: and a band/cup size with Amazon's band in brackets
  // before it. "(32) 32B" and "(36) 36D" are eight characters and passed;
  // "(36) 36DD" and "(38) 38DDD" are nine and ten, so on amazon-B0D79RQ8M1 every
  // DD and DDD option was cut before any reader saw it, and a 36DDD shopper was
  // refused with 36DD, one cup size off, in stock. sizeLabelReader.js's own
  // reading is the whole test: a band/cup size whose only difference from a
  // plain one is that bracket.
  const isBracketedBandSize = (text) => {
    if (typeof readSizeLabel !== 'function' || text.length > 16 || text.charAt(0) !== '(') return false;
    const read = readSizeLabel(text);
    return !!read && read.system === 'band_cup' && Array.isArray(read.noise) && read.noise.length === 1
      && (read.noise[0] === 'repeated band' || read.noise[0] === 'bracketed band');
  };

  // Phase 369: and a letter size with a modifier. OEAK, PoseFree and Suekaphin
  // on Amazon sell "X-Small Plus" to "3X-Large Plus" beside the plain letters,
  // 10 to 13 characters, so none was harvested, and their own size charts put a
  // DDD cup in exactly those sizes. sizeLabelReader.js's reading is the whole
  // test (a letter with a modifier, nothing beside it). Read as sizes only for a
  // seller Measured does not recognise (sizeDataExtractor.js
  // selectAlphaSizeSelectorGrid(), options.modifiedLetters); for every other
  // listing they are set aside there, so it reads exactly as before.
  const isModifiedLetter = (text) => {
    if (typeof readSizeLabel !== 'function' || text.length > 20) return false;
    const read = readSizeLabel(text);
    return !!read && read.system === 'letter' && !!read.letterModifier && Array.isArray(read.noise) && read.noise.length === 0 && !read.also;
  };

  // Phase 371, Part 2.4: and a size with a pack count stuck to it, "36B 2 Pack",
  // "M (3-Pack)", "34DDSingle": nine characters and up, so cut before the reader
  // that takes the count off could. sizeLabelReader.js's reading is the whole
  // test: a band/cup or letter size whose only noise is the pack count.
  const isPackCountedSize = (text) => {
    if (typeof readSizeLabel !== 'function' || text.length > 24) return false;
    const read = readSizeLabel(text);
    return !!read && (read.system === 'band_cup' || read.system === 'letter') && Array.isArray(read.noise)
      && read.noise.length === 1 && read.noise[0] === 'pack count' && !read.also;
  };

  // Phase 371, Part 2.3: and two adjacent letter sizes sold as one option,
  // spelled out: Duufin's "Small-Medium" and "Large-X-Large" on Amazon, 12 and
  // 13 characters, so the listing offered this project no size at all.
  // sizeDataExtractor.js letterPairToken() is the whole test.
  const isLetterPairLabel = (text) => typeof letterPairToken === 'function' && text.length <= 24 && !!letterPairToken(text);

  // Phase 426: and a letter with the dress sizes it is cut for, Alo Yoga's
  // "XXS (00-0)", "XL (14-16)" (9 and 10 characters, read live 2026-10-12, so
  // only its XS to M options reached a reader and they read as nothing), and a
  // letter with a fit word, Hotmilk's "XXL Busty", "XL Regular", "S Full Cup".
  // sizeDataExtractor.js letterBesideDressSize() and sizeLabelReader.js's
  // letter_fit reading are the whole tests.
  const isLetterWithDressSize = (text) => typeof letterBesideDressSize === 'function' && text.length <= 16 && !!letterBesideDressSize(text);
  const isLetterWithFit = (text) => {
    if (typeof readSizeLabel !== 'function' || text.length > 24) return false;
    const read = readSizeLabel(text);
    return !!read && read.system === 'letter_fit' && Array.isArray(read.noise) && read.noise.length === 0;
  };
  // Phase 457 (the readers phase, item 2): and a letter with the one cup it is
  // made for, Araks's "XS DD-CUP", "LG DD-CUP" (9 characters, read on Dan's
  // captures of 2026-10-22, so only its D-CUP fits reached a reader).
  // sizeLabelReader.js's letter_cup reading of one cup is the whole test.
  const isLetterWithCup = (text) => {
    if (typeof readSizeLabel !== 'function' || text.length > 16) return false;
    const read = readSizeLabel(text);
    return !!read && read.system === 'letter_cup' && !!read.cup && !read.cupRange && Array.isArray(read.noise) && read.noise.length === 0;
  };

  // An option only that exemption let past the cut, marked so it can be set
  // aside wherever it is not read (buildProductPayload(), sizeDataExtractor.js).
  const onlyByModifier = (text) => text.length > 8 && !isDualLabel(text) && !isCupWithSpelling(text) && !isCupGroupShaped(text)
    && !isListedSizeLabel(text) && !isBracketedBandSize(text) && isModifiedLetter(text);

  // Phase 312: and on a host that declares them, the elements its size options
  // really are. Bluebella's are <div class="product-form__sizes--option">, in
  // rows of their own, read live 2026-09-21, so no size on any Bluebella
  // listing reached a reader and every answer said "Availability not tracked".
  // Everything below applies to them unchanged: the length cut, the grouping
  // by parent, the sold-out tests and the excluded containers.
  const optionSelectors = parseableSelectors(siteConfig && siteConfig.sizeOptionSelectors);
  // Phase 373, Part 4.2: and a link that names itself a product option value.
  // Fleur du Mal's store prints its band/cup sizes as <a data-option-value-id>
  // links (read live 2026-09-28), which nothing harvested, so its listings read
  // no size. Only a link carrying that attribute, never a link in general.
  // Phase 437 (the live sweep): and a theme's swatch <div>s inside this
  // product's own /cart/add form. Momcozy's store (the "t4s" Shopify theme,
  // read live 2026-10-17 on its Busty Cotton Nursing Bras and its Seamless &
  // Wireless All-Day Bra) draws its sizes as <div data-swatch-item> in
  // div.t4s-swatch__list, sold out marked "is--soldout", its <select> hidden,
  // so no size was read: a bra sold M to 3XL was offered an S, and one sold in
  // letters was shown her band and cup size. Only inside the cart form.
  const elements = Array.from(document.querySelectorAll(['button', '[role="radio"]', 'li', 'label', 'a[data-option-value-id]', 'form[action*="/cart/add"] [data-swatch-item]', ...optionSelectors].join(', ')))
    .filter(isVisible)
    .filter((el) => !isInExcludedContainer(el))
    // Real size tokens are always short ("32C", "XL") — a cheap,
    // DOM-only pre-filter to skip obviously-unrelated large-text
    // clusters (nav links, footer content) before any pattern
    // matching, which stays entirely in the pure module below.
    // Phase 297: the text a sighted shopper reads, not textContent, so a size
    // followed by a screen-reader note is measured as the size it prints.
    .filter((el) => {
      const text = readVisibleText(el);
      return text.length > 0 && (text.length <= 8 || isDualLabel(text) || isCupWithSpelling(text) || isCupGroupShaped(text) || isListedSizeLabel(text) || isBracketedBandSize(text) || isModifiedLetter(text) || isPackCountedSize(text) || isLetterPairLabel(text) || isLetterWithDressSize(text) || isLetterWithFit(text) || isLetterWithCup(text));
    });

  const groups = new Map();
  elements.forEach((el) => {
    const parent = el.parentElement;
    if (!parent) return;
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent).push(el);
  });

  // Phase 373, Part 4.2: an option that is the only one in its own wrapper.
  // Many store themes wrap each size in an element of its own: Simone Perele's
  // <span class="radio__button"> and Huit's and Leonisa's <div
  // class="variant-input">, each holding one radio and its label, and
  // Champion's <div> holding one <button> (all read live 2026-09-28). The label
  // or button is alone in its parent, so it formed no row, the wrapper is not
  // harvested, and those listings read no size at all. Where a harvested
  // element is alone in its parent, and that parent prints exactly what it
  // prints and holds no other control, the parent is the option, grouped with
  // its own siblings. Its stock is the wrapper's or the element's own mark
  // (liftedFrom, read in isElementDisabled() below). A group that already has
  // two options is untouched, so every row read before reads as before.
  const harvested = new Set(elements);
  const lifted = new Map();
  const liftedFrom = new Map();
  groups.forEach((siblings, parent) => {
    if (siblings.length !== 1) return;
    const only = siblings[0];
    const wrapper = parent;
    const outer = wrapper.parentElement;
    if (!outer || wrapper === document.body || harvested.has(wrapper) || isInExcludedContainer(wrapper)) return;
    if (readVisibleText(wrapper) !== readVisibleText(only)) return;
    if (wrapper.querySelectorAll('button, [role="radio"], input[type="radio"], select, a[href]').length > 1) return;
    if (!lifted.has(outer)) lifted.set(outer, []);
    lifted.get(outer).push(wrapper);
    liftedFrom.set(wrapper, only);
  });
  // Only where the outer element groups no options of its own: a row already
  // read is never mixed with lifted wrappers.
  lifted.forEach((wrappers, outer) => {
    if (wrappers.length >= 2 && !groups.has(outer)) groups.set(outer, wrappers.slice());
  });

  // Phase 206: a row that names itself the model's size is not a size on sale.
  // Honeylove's product photos carry a role="radiogroup" aria-label="Select
  // model size" of two buttons ("34D", "36D" on SoftForm, read live
  // 2026-09-13), which is a valid two-size combined grid, and
  // buildProductPayload tries that reader before the split band/cup rows.
  // Only the group's own name is read, by aria-label or aria-labelledby, and
  // it must say both "model" and "size", whole words: the same kind of
  // self-naming test the <select> harvest below already applies.
  const namesModelSize = (parent) => {
    const labelledBy = (parent.getAttribute('aria-labelledby') || '').split(/\s+/)
      .map((id) => { const node = id && document.getElementById(id); return node ? node.textContent : ''; });
    const name = [parent.getAttribute('aria-label'), ...labelledBy].join(' ');
    return /(^|[^a-z])model('?s)?([^a-z]|$)/i.test(name) && /(^|[^a-z])size([^a-z]|$)/i.test(name);
  };

  // Phase 366, Part 6: on a host whose split rows mark a chip for the pair it
  // makes with the chip selected in the other row (siteAdapters.js
  // `splitMarksNameThePair`, Target), which chip is selected: its own, or its
  // one wrapped control's, aria-label ending ", selected", or aria-checked,
  // aria-pressed or aria-selected "true". Recorded only on such a host, so
  // every other page's options are exactly as before.
  const marksNameThePair = !!(siteConfig && siteConfig.splitMarksNameThePair === true);
  // Phase 463 (Dan's batch 4): or a class the store declares for its selected
  // chip (siteAdapters.js `selectedOptionClasses`), as whole class tokens: Lane
  // Bryant's "selected" on the band button, Soma's "selectedSize". Soma marks
  // nothing else, so its selected band was never read.
  const selectedClasses = (siteConfig && Array.isArray(siteConfig.selectedOptionClasses)) ? siteConfig.selectedOptionClasses : [];
  const saysSelected = (node) => !!node && (/,\s*selected\s*$/i.test(node.getAttribute('aria-label') || '')
    || ['aria-checked', 'aria-pressed', 'aria-selected'].some((name) => node.getAttribute(name) === 'true')
    || (selectedClasses.length > 0 && !!node.classList && selectedClasses.some((name) => node.classList.contains(name))));
  const isSelectedOption = (el) => {
    if (saysSelected(el)) return true;
    const controls = el.querySelectorAll ? el.querySelectorAll('button, [role="radio"]') : [];
    if (controls.length === 1 && readVisibleText(controls[0]) === readVisibleText(el) && saysSelected(controls[0])) return true;
    // Phase 380, Stage 4, item 3: Macy's tile is a wrapper lifted as the option
    // (Phase 373, Part 4.2) holding one native radio and its label, and the
    // selected tile's radio is checked, with no aria mark.
    const radios = liftedFrom.has(el) ? el.querySelectorAll('input[type="radio"]') : [];
    return radios.length === 1 && radios[0].checked === true;
  };

  // Phase 367, Part 4: on such a host, the item each chip leads to, from its own
  // link (or its one wrapped control's). Target's chip "40", with D selected,
  // links to the Beige 40DD, because 40D is not made in Beige: the chip's mark
  // is that item's stock, and the item's band and cup come from the page's own
  // variation tree (src/shopifyVariantFeed.js pairsFromVariationTree()).
  const itemIdPattern = (marksNameThePair && siteConfig && siteConfig.madePairsJson && siteConfig.madePairsJson.pageIdPattern)
    ? new RegExp(siteConfig.madePairsJson.pageIdPattern) : null;
  const itemIdOf = (el) => {
    const links = [el, ...(el.querySelectorAll ? Array.from(el.querySelectorAll('button[href], a[href], [role="radio"][href]')) : [])]
      .map((node) => node.getAttribute && node.getAttribute('href')).filter(Boolean);
    const ids = [...new Set(links.map((href) => { const m = itemIdPattern.exec(href); return m ? m[1] : null; }).filter(Boolean))];
    return ids.length === 1 ? ids[0] : null;
  };

  // Phase 373, Part 4.3: on a host whose page fetches each item's stock after
  // loading (siteAdapters.js `pageChildStock`, Target), what that answer says,
  // as src/pageChildStock.js copied it from the page's own request. A chip whose
  // item that answer says cannot be shipped is sold out, marked or not: Target
  // marks only an item it flags sold out, so Avidlove's white XL, out of stock
  // for shipping, kept a plain chip and was called in stock. It only adds a
  // sold-out mark, never takes one away, and where the answer has not arrived
  // or does not name the item, the chip reads exactly as before.
  const childStock = (itemIdPattern && siteConfig && siteConfig.pageChildStock) ? readPageChildStock(siteConfig.pageChildStock) : null;
  // Phase 381 (K33): and where that answer has not arrived at all, an unmarked
  // chip's stock is not known: it is kept as an option, marked `stockUnread`,
  // and no stock is claimed for it (the Avidlove false "in stock" came back
  // whenever the popup asked before the page's own answer had).
  // Phase 450: kept where the variation tree is read (one bra, one card: chips
  // stating stock before the answer gave the SE6990 at 32/38 "36D, in stock" with
  // 36B selected and "32DDD, Not available here" with 34A, the states check's one
  // failure). Where no tree is read, the rows' safety net reads the selected band's
  // chips as the page states them (sizeDataExtractor.js `statedInStockPairs`,
  // decideAnswer.js onSelectedBandRows()), but not on a partner's listing.
  const childStockUnread = !!(itemIdPattern && siteConfig && siteConfig.pageChildStock) && !childStock;

  const clusters = [];
  groups.forEach((siblings, parent) => {
    if (siblings.length < 2) return; // a real selector has multiple options
    if (namesModelSize(parent)) return;
    clusters.push(siblings.map((el) => {
      // Phase 373: a lifted wrapper is sold out by its own mark or its option's.
      const item = { label: readVisibleText(el), disabled: isElementDisabled(el) || (liftedFrom.has(el) && isElementDisabled(liftedFrom.get(el))) };
      if (onlyByModifier(item.label)) item.modifiedLetter = true;
      if (marksNameThePair && isSelectedOption(el)) item.selected = true;
      if (itemIdPattern) { const id = itemIdOf(el); if (id) item.itemId = id; }
      if (childStock && item.itemId && !item.disabled && childStock[item.itemId] === false) {
        item.disabled = true;
        item.soldOutByPageStock = true;
      }
      if (childStockUnread && item.itemId && !item.disabled) item.stockUnread = true;
      return item;
    }));
  });

  // Phase 466 (Dan's batch 7, his six iPhone pages of 2026-10-27): on a host that
  // declares them (siteAdapters.js `drawnSizeRows`, Nordstrom), the band and cup
  // rows the page draws as radios named for the address's product
  // ("sizeDimension1-3865966", "sizeDimension2-3865966"), each size in a wrapper of
  // its own, two levels down, so no grouping above ever made a row of them and the
  // card said the listing's sizes couldn't be read. Each row is read by its name:
  // the value, the checked radio as the selected chip, the disabled border as the
  // mark (nordstromDrawnRadios()). On his pages the cup marks are the selected
  // band's (Pure Luxe: band 36 checked crosses B to DD, band 32 only DD), so the
  // host also declares `splitMarksNameThePair` (463.1, 463.2).
  // Phase 470 (Dan's batch 8 and answer, revising his question 10): where the page also
  // draws a row of size types (Lift Up's "Regular" and "Plus"), with none picked the rows
  // are read as drawn; with one picked, they are that type's, and a size outside them is
  // unknown (src/retailerProductData.js nordstromRowsToRead(), grid.rowsOfType).
  const drawnRows = siteConfig && siteConfig.drawnSizeRows;
  if (drawnRows && typeof retailerPageProductId === 'function' && typeof nordstromDrawnRadios === 'function') {
    const listingId = retailerPageProductId(siteConfig.retailerProductData, location);
    const row = (prefix) => (listingId ? nordstromDrawnRadios(`${prefix}-${listingId}`) : []);
    const types = drawnRows.sizeType ? row(drawnRows.sizeType) : [];
    const bands = row(drawnRows.band);
    const cups = row(drawnRows.cup);
    const chosen = nordstromRowsToRead({ types, bands, cups });
    _drawnSizeRowsRead = !listingId ? null : { bands: bands.length, cups: cups.length, sizeTypes: types.map((r) => r.value), typePicked: chosen.typePicked, read: chosen.read };
    if (_drawnSizeRowsRead && _drawnSizeRowsRead.read) {
      [bands, cups].forEach((radios) => clusters.push(radios.map((r) => ({
        label: r.value,
        disabled: r.marked === true,
        ...(marksNameThePair && r.checked ? { selected: true } : {}),
      }))));
    }
  }

  // Phase 371, Part 2.2: on a host that declares them (siteAdapters.js
  // `slottedSizeSwatches`, Amazon), size swatches that carry a price or a stock
  // line in their own button: "30E $89.95", "34DDD Currently unavailable." (the
  // Aubade listing Phase 368 found, amazon-B01N120NB7). Their text is longer
  // than any size, so the harvest above cut every one, and the page's "Only 1
  // left in stock" was shown for every size. Each swatch's size is its own
  // title element, and it is sold out where its own text says it is
  // unavailable or the host's sold-out class marks it. The row folds all but
  // the selected swatch away (display: none) until "see all" is pressed; they
  // are still this listing's sizes, so every swatch in the row is read, shown
  // or not. Only swatches of that slotted shape are read here: every other
  // swatch on the host reads exactly as before.
  const slotted = siteConfig && siteConfig.slottedSizeSwatches;
  // Phase 381 (P19): the four selectors it names must all parse, or the
  // slotted read is left out, never the whole harvest.
  if (slotted && parseableSelectors([slotted.row, slotted.option, slotted.button, slotted.label]).length === 4) {
    const unavailable = new RegExp(slotted.unavailableText, 'i');
    document.querySelectorAll(slotted.row).forEach((row) => {
      if (isInExcludedContainer(row)) return;
      const items = [];
      row.querySelectorAll(slotted.option).forEach((option) => {
        if (!option.querySelector(slotted.button)) return;
        const title = option.querySelector(slotted.label);
        const label = title ? (title.textContent || '').replace(/\s+/g, ' ').trim() : '';
        if (!label || label.length > 24) return;
        items.push({ label, disabled: unavailable.test(option.textContent || '') || isElementDisabled(option) });
      });
      if (items.length >= 2) clusters.push(items);
    });
  }

  // Phase 199: a native <select>. Its options never have a rendered box of
  // their own, so the button rule above could never reach them: Curvy Kate's
  // own store, Agent Provocateur and Amazon all list sizes this way, read live
  // 2026-09-13. Each visible select is one cluster, after the button clusters,
  // so where a page shows both the buttons win a tie exactly as before.
  //
  // Only a select that names itself a size control is read, by its own
  // name, id or aria-label, or its placeholder ("Select Size"), the same kind
  // of cheap pre-filter as the length cut. A quantity or sort select is not.
  // The words are matched whole, and a quantity select is refused outright:
  // Victoria's Secret's quantity select, read live, carries the product slug
  // in its id ("quantity-selector-...-add-2-cups-push-up-bra").
  // Options with no value (a placeholder) or a link for a value (Curvy Kate's
  // size finder, whose options are collection pages) are not sizes on sale.
  //
  // A sold-out option is marked by the same signals as a button, plus a
  // sold-out note in its own text. Curvy Kate marks sold out by leaving the
  // size off the list; that needs nothing here.
  //
  // Every item is marked fromSelect, so cupDisplay.js can refuse a list printing
  // letters no declared vocabulary reads (Phase 199, _cdIsForeignSelectList).
  document.querySelectorAll('select').forEach((select) => {
    if (!isVisible(select) || isInExcludedContainer(select)) return;
    const options = Array.from(select.options);
    const naming = [select.name, select.id, select.getAttribute('aria-label'), options.length ? options[0].textContent : ''].join(' ');
    if (/quantity|(^|[^a-z])qty([^a-z]|$)/i.test(naming) || !/(^|[^a-z])(size|band|cup)([^a-z]|$)/i.test(naming)) return;
    const items = [];
    options.forEach((option) => {
      const value = option.getAttribute('value');
      if (value === '' || /^(https?:)?\/|^https?:/i.test(value || '')) return;
      const read = (typeof readSelectOptionText === 'function')
        ? readSelectOptionText(option.textContent)
        : { label: (option.textContent || '').trim(), soldOut: false };
      if (!read || !(read.label.length <= 8 || isDualLabel(read.label) || isCupWithSpelling(read.label) || isCupGroupShaped(read.label) || isListedSizeLabel(read.label) || isBracketedBandSize(read.label) || isModifiedLetter(read.label) || isPackCountedSize(read.label) || isLetterPairLabel(read.label) || isLetterWithDressSize(read.label) || isLetterWithFit(read.label))) return;
      items.push({ label: read.label, disabled: read.soldOut || isElementDisabled(option), fromSelect: true, ...(onlyByModifier(read.label) ? { modifiedLetter: true } : {}) });
    });
    if (items.length >= 2) clusters.push(items);
  });

  // Phase 426 (the brief's dropdowns: read where the page has them, without a
  // click that changes the page): a closed custom dropdown in the listing's own
  // cart form. Knix's own size control is a <ul role="listbox"> of buttons, each
  // carrying data-option-name="Size" and data-option-value ("XS", "XS+", "XS++"
  // ... "XXXXL+"), inside its /cart/add product form, closed (aria-hidden, no
  // box) until tapped: read 2026-10-09 in the phone benchmark's three Knix
  // pages, none of which read a size. The same store's cart drawer carries other
  // products' size listboxes outside that form, which are not read. Only
  // options that name themselves size options (data-option-name, or the
  // listbox's own label), each labelled by its option value or its text; a
  // sold-out note in its text, a disabled mark or aria-disabled marks it sold out.
  listingCartForms().forEach((form) => {
    form.querySelectorAll('[role="listbox"]').forEach((listbox) => {
      if (isVisible(listbox)) return; // an open or always-shown list is read as buttons above
      const labelledBy = (listbox.getAttribute('aria-labelledby') || '').split(/\s+/)
        .map((id) => { const node = id && document.getElementById(id); return node ? (node.textContent || '') : ''; }).join(' ');
      // The innermost marked element of each option (a role="option" <li> around a button carrying the value is one option).
      const options = Array.from(listbox.querySelectorAll('[data-option-value], [role="option"]'))
        .filter((option) => !option.querySelector('[data-option-value], [role="option"]'));
      if (options.length < 2) return;
      const namesSize = options.every((option) => /^size$/i.test(option.getAttribute('data-option-name') || ''))
        || /(^|[^a-z])size([^a-z]|$)/i.test(`${listbox.getAttribute('aria-label') || ''} ${labelledBy}`);
      if (!namesSize) return;
      const items = [];
      options.forEach((option) => {
        const text = (option.getAttribute('data-option-value') || option.textContent || '').replace(/\s+/g, ' ').trim();
        const read = (typeof readSelectOptionText === 'function') ? readSelectOptionText(text) : { label: text, soldOut: false };
        if (!read || !read.label || read.label.length > 24) return;
        const soldOutNote = typeof readSelectOptionText === 'function' && !!readSelectOptionText((option.textContent || '').replace(/\s+/g, ' ').trim()).soldOut;
        const marked = option.disabled === true || option.getAttribute('aria-disabled') === 'true' || /sold-?out|unavailable|disabled/i.test(String(option.className || ''));
        items.push({ label: read.label, disabled: read.soldOut || soldOutNote || marked, fromListbox: true, ...(onlyByModifier(read.label) ? { modifiedLetter: true } : {}) });
      });
      if (items.length >= 2) clusters.push(items);
    });
    // Phase 437 (the live sweep): the same closed list with no listbox around
    // it. Read live 2026-10-17 on Knix's Uplift Push Up Bra: its size control is
    // now a <bra-size-selector> whose options are <div>s carrying
    // data-option-name="Size" and data-option-value ("28B" ... "42E/DDD"),
    // hidden until tapped, each sold-out one printing "- Out of stock" inside
    // it, in the /cart/add form. Nothing read them, so the card showed her size
    // in a letter the listing doesn't sell (32F where the listing stops at
    // E/DDD). Only hidden options naming themselves size options, outside any
    // listbox read above, grouped by their own parent, each read as above.
    const groups = new Map();
    form.querySelectorAll('[data-option-name][data-option-value]').forEach((option) => {
      if (!/^size$/i.test(option.getAttribute('data-option-name') || '')) return;
      if (option.closest('[role="listbox"]') || option.querySelector('[data-option-value]') || isVisible(option)) return;
      if (isInExcludedContainer(option)) return;
      const parent = option.parentElement;
      if (!parent) return;
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(option);
    });
    groups.forEach((options) => {
      if (options.length < 2) return;
      const items = [];
      options.forEach((option) => {
        const text = (option.getAttribute('data-option-value') || '').replace(/\s+/g, ' ').trim();
        const read = (typeof readSelectOptionText === 'function') ? readSelectOptionText(text) : { label: text, soldOut: false };
        if (!read || !read.label || read.label.length > 24) return;
        const soldOutNote = typeof readSelectOptionText === 'function' && !!readSelectOptionText((option.textContent || '').replace(/\s+/g, ' ').trim()).soldOut;
        const marked = option.getAttribute('aria-disabled') === 'true' || /sold-?out|unavailable|disabled/i.test(String(option.className || ''));
        items.push({ label: read.label, disabled: read.soldOut || soldOutNote || marked, fromListbox: true, ...(onlyByModifier(read.label) ? { modifiedLetter: true } : {}) });
      });
      if (items.length >= 2) clusters.push(items);
    });
  });

  return clusters;
}

/**
 * Phase 338: what one variant's schema.org `offers` says about stock, or null.
 *
 * Only the two values this project is prepared to act on are read. Anything
 * else — PreOrder, BackOrder, Discontinued, a missing offer, or more than one
 * offer on a single variant, where nothing says which is the one on screen —
 * answers null, and readListingGroupStock() refuses the whole listing on it.
 * Refusing costs a stock line; guessing would tell a shopper a size is in
 * stock when the page does not say so.
 *
 * Read live 2026-09-22 across SKIMS's own bra catalogue: every variant carries
 * exactly one offer, and its availability is InStock or OutOfStock and nothing
 * else.
 *
 * @param {object|Array|undefined} offers
 * @returns {boolean|null}
 */
function _schemaAvailability(offers) {
  const offer = Array.isArray(offers) ? (offers.length === 1 ? offers[0] : null) : offers;
  if (!offer || typeof offer !== 'object') return null;
  const value = String(offer.availability || '').replace(/^https?:\/\/schema\.org\//i, '').toLowerCase();
  if (value === 'instock') return true;
  if (value === 'outofstock') return false;
  return null;
}

/**
 * Phase 380, Stage 2: a path segment decoded, or kept as printed where its
 * percent-escapes are malformed. decodeURIComponent() throws a URIError on "a%E2%80",
 * and one call sat in the gate read, unguarded: the page never answered and the
 * popup waited out its 20 seconds.
 *
 * @param {string} text
 * @returns {string}
 */
function safeDecodeURIComponent(text) {
  try { return decodeURIComponent(text); } catch (err) { return text; }
}

// Phase 440: the one size a JSON-LD `size` array names, or '' where it names
// several (see readListingVariants()).
function _oneListedSize(sizes) {
  const named = sizes.filter((entry) => entry);
  return named.length === 1 ? named[0] : '';
}

/**
 * Phase 209: the listing's own variants, from its schema.org ProductGroup, and
 * the colour its size options are showing. src/cupDisplay.js
 * findRelabelledSizes() decides what they mean.
 *
 * Read live on 2026-09-13 on Bare Necessities' Dream Comfort: one JSON-LD
 * ProductGroup whose hasVariant lists 91 Products per colour, each with
 * `color`, `size` ("36HH") and the barcode as `sku`. The size listbox shows one
 * colour's options, and the colour picked is a checked radio named after the
 * product's own handle ("sculptresse-dream-comfort-full-cup-bra-11505-Color");
 * recommended products' radios on the same page carry their own handles. A
 * swatch is a link to ?variant=<id>, so the URL names it too.
 *
 * Null when the page has no ProductGroup, or more than one, since then
 * nothing says which listing the size options belong to.
 *
 * Phase 251: a `size` given as an array is read as its first non-empty
 * entry. lululemon's variants carry `"size": ["14", null]` (36 bra PDPs read
 * 2026-09-19, every one), which String() turned into "14,", a label no
 * vocabulary knows.
 *
 * Phase 440: only when it is the one size the array names. Marie Jo's store
 * draws a colour it navigated to in-site (a swatch, a search result) with each
 * colour's `"size": ["A", "B", "C", "D", "DD"]`, the cups it is made in, and
 * its __NEXT_DATA__ still the first colour's, which its own reader refuses (read
 * live 2026-10-18 on the Avero Heartshape Bra). Read as its first entry, every
 * colour was sold in "A", cup letters only, and the listing was answered "Not
 * a bra size" (Dan, on his iPhone). A list of sizes names no one size.
 *
 * @param {{pathname:string, search:string}} [loc]
 * @returns {{variants:Array<{color:string, size:string, code:string}>, colour:(string|null)}|null}
 */
function readListingVariants(loc) {
  const where = loc || location;
  const groups = [];
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value.hasVariant)) groups.push(value);
    if (Array.isArray(value['@graph'])) value['@graph'].forEach(visit);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((node) => {
    try { visit(JSON.parse(node.textContent)); } catch (err) { /* not JSON: not a listing */ }
  });
  if (groups.length !== 1) return null;

  const listed = groups[0].hasVariant.filter((v) => v && typeof v === 'object');
  const variants = listed.map((v) => ({
    color: String(v.color || ''),
    size: String((Array.isArray(v.size) ? _oneListedSize(v.size) : v.size) || ''),
    code: String(v.gtin13 || v.gtin || v.gtin12 || v.gtin14 || v.gtin8 || v.sku || ''),
    // Phase 338: this variant's own availability, for readListingGroupStock().
    // null where the page says nothing this project is willing to read, which
    // that reader refuses on rather than guessing at.
    available: _schemaAvailability(v.offers),
  }));
  const colours = new Set(variants.map((v) => v.color));

  const handle = safeDecodeURIComponent((where.pathname || '').split('/').filter(Boolean).pop() || '');
  const picked = handle
    ? [...new Set(Array.from(document.querySelectorAll('input[type="radio"]:checked'))
      .filter((radio) => (radio.name || '').startsWith(`${handle}-`) && colours.has(radio.value))
      .map((radio) => radio.value))]
    : [];
  let colour = picked.length === 1 ? picked[0] : null;
  if (colour === null) {
    const variantId = new URLSearchParams(where.search || '').get('variant');
    const named = variantId && listed.find((v) => v.offers && typeof v.offers.url === 'string'
      && new RegExp(`[?&]variant=${variantId}(&|$)`).test(v.offers.url));
    if (named) colour = String(named.color || '');
  }
  // Phase 458: what the group says its variants differ by (schema.org `variesBy`), where it says.
  const variesBy = [].concat(groups[0].variesBy || []).map((v) => String(v));
  return { variants, colour, variesBy };
}

/**
 * Phase 333: every size the listing's one ProductGroup says it is made in, sold
 * out or not, spaces removed ("30 A" reads "30A"), for the popup's
 * findUnmadeListingSize() (src/sizeAvailability.js). Null where there is no
 * single ProductGroup, or it names no sizes.
 *
 * Unlike the page's band and cup rows, this does not change when a band is
 * clicked. Read live 2026-09-22 on SKIMS's Ultimate Teardrop Push-Up Bra in
 * Clay: 37 sizes from 30A to 44D, the cups A, B, C, D, DD and F, and no DDD in
 * any band, while the cup row after a click on band 30 held A to D alone.
 *
 * @returns {string[]|null}
 */
function readListingMadeSizes() {
  const listing = readListingVariants();
  if (!listing) return null;
  // Phase 458 (Dan's answer at the merge of Phase 457): a group that says its variants
  // differ by colour and not by size (Spanx's: one variant per colour, each naming one
  // size, "variesBy" https://schema.org/color) is not a list of the sizes it is made in;
  // read as one, it gave Spanx's 30D the closest 32A.
  if (listing.variesBy && listing.variesBy.length && !listing.variesBy.some((v) => /size/i.test(v))) return null;
  const sizes = [...new Set(listing.variants.map((variant) => variant.size.replace(/\s+/g, '')).filter(Boolean))];
  return sizes.length ? sizes : null;
}

/**
 * Phase 314: the listing's own sizes where its JSON-LD is one schema.org
 * Product with one Offer per size, not a ProductGroup.
 *
 * Read live 2026-09-21 on Pour Moi's US store (ASP.NET, not Shopify): every
 * one of the 233 listings in its swim, lingerie and sport sitemaps carries
 * exactly one `Product`, whose `offers[]` give each made size as
 * `itemOffered.size` ("32C", "32DD/E", "34DDD/F"), with its availability.
 * The same pages also carry other products' "complete the look" size
 * selects (a matching bra's 32DD/E and up on a brief's page), which is why
 * only this, the listing's own record, is read.
 *
 * Empty when no Product lists Offer sizes, or more than one does, since
 * then nothing says which listing the sizes belong to. A Product with none
 * claims nothing either way.
 *
 * @returns {string[]}
 */
function readListingOfferSizes() {
  const sized = [];
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== 'object') return;
    if (value['@type'] === 'Product') {
      const sizes = [].concat(value.offers || [])
        .map((offer) => offer && offer.itemOffered && offer.itemOffered.size)
        .filter((size) => typeof size === 'string' && size.trim())
        .map((size) => size.trim());
      if (sizes.length) sized.push(sizes);
    }
    if (Array.isArray(value['@graph'])) value['@graph'].forEach(visit);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((node) => {
    try { visit(JSON.parse(node.textContent)); } catch (err) { /* not JSON: not a listing */ }
  });
  return sized.length === 1 ? sized[0] : [];
}

/**
 * Phase 239 (scope item 3l): this Shopify store's own variant list for the
 * product on screen, which says which sizes the style is never made in and
 * which are sold out. The page's size selector cannot: a sold-out option is
 * dropped from the grid, so both simply aren't there.
 *
 * THE ONE NETWORK REQUEST THIS CONTENT SCRIPT MAKES. Everything else here reads
 * the rendered page. So, deliberately:
 *   - a read-only GET of /products/<handle>.js on the same origin as the page,
 *     the store the shopper is already on, with credentials omitted;
 *   - only on a Shopify storefront (its own script#shopify-features) whose URL
 *     is a /products/<handle> page, so no other retailer is ever asked;
 *   - not on a store whose size letters change with a toggle (Phase 205),
 *     since which letters the feed uses could not be told;
 *   - only while building a result the popup asked for, and never cached;
 *   - bounded by SHOPIFY_FEED_TIMEOUT_MS, and every failure (timeout, 404,
 *     429, a CSP refusal, JSON for another product, a size this project
 *     cannot read) gives a null feed, which is exactly today's behaviour.
 * No new permission: manifest.json's existing host access covers it. See
 * src/shopifyVariantFeed.js and GROUNDWORK_ROADMAP.md's Phase 239 record.
 *
 * @param {object|null} brandEntry
 * @returns {Promise<{variantFeed:({madePairs:string[], soldOutPairs:string[]}|null), outcome:string, handle?:string, variantCount?:number, variantsPerSize?:number}>}
 */
function feedEntry(brandEntry, hostConfig) {
  const vocabulary = hostConfig && hostConfig.variantFeedCupVocabulary;
  if (typeof vocabulary !== 'string') return brandEntry;
  return { ...(brandEntry || {}), cup_display: { vocabulary } };
}

// Phase 446: the colours the product's own record named at the last read, so the
// page-change watch (pageOptionsFingerprint()) can tell a swatch click.
let shopifyRecordColours = [];

async function readShopifyVariantFeedForPage(brandEntry) {
  if (typeof readShopifyVariantFeed !== 'function') return { variantFeed: null, outcome: 'src/shopifyVariantFeed.js is not loaded, so no request was made' };
  if (!isShopifyStorefront({ shopifyFeaturesScript: !!document.querySelector('script#shopify-features') })) {
    return { variantFeed: null, outcome: 'not a Shopify storefront, so no request was made' };
  }
  const handle = shopifyProductHandle(location.pathname);
  if (!handle) return { variantFeed: null, outcome: 'a Shopify storefront, but not a /products/<handle> page, so no request was made' };
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (hostConfig && hostConfig.sizeSystemToggle) {
    return { variantFeed: null, outcome: 'this store relabels its sizes with a toggle, so no request was made', handle };
  }

  const controller = (typeof AbortController === 'function') ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), SHOPIFY_FEED_TIMEOUT_MS) : null;
  try {
    const response = await fetch(shopifyFeedPath(handle), {
      method: 'GET',
      credentials: 'omit',
      signal: controller ? controller.signal : undefined,
    });
    if (!response.ok) return { variantFeed: null, outcome: `the store answered HTTP ${response.status}, so the result stands without it`, handle };
    recordReaderFetch(response.url || shopifyFeedPath(handle), response); // Phase 452: developer mode only
    // Phase 283: on a host that declares one, the list's Size option is read
    // through that cup vocabulary (src/cupDisplay.js). ThirdLove's list prints
    // its own letters bare ("32E", "34H") where its size selector prints both
    // ("E (DD)"), so without this every ThirdLove list refused as
    // 'unreadable-sizes'. Read-side only, and only for this request: the brand
    // entry itself is untouched, so what the popup shows is unchanged.
    const json = await response.json();
    const read = readShopifyVariantFeed(json, handle, feedEntry(brandEntry, hostConfig));
    if (!read.ok) return { variantFeed: null, outcome: `read and refused: ${read.reason}`, handle };
    // Phase 366, Part 2: her size in the listing's other colours, where the
    // page's address names the variant on screen and its chosen colour agrees.
    let otherColours = null;
    // Phase 446: and the colour on screen's own sizes, where the address's
    // variant or (with no variant named) the page's one chosen swatch names it.
    let colourOnScreen = null;
    try {
      const colourOption = (Array.isArray(json.options) ? json.options : []).find((o) => o && /^(colou?r|shade)$/i.test(String(o.name || '').trim()));
      shopifyRecordColours = colourOption && Array.isArray(colourOption.values) ? colourOption.values.map(String) : [];
      const pageColour = readChosenColourOnPage() || readChosenSwatchColour(colourOption && Array.isArray(colourOption.values) ? colourOption.values : []);
      const colourStock = (typeof readShopifyColourStock === 'function')
        ? readShopifyColourStock(json, handle, feedEntry(brandEntry, hostConfig), new URLSearchParams(location.search).get('variant'), pageColour)
        : { ok: false };
      if (colourStock.ok) {
        otherColours = otherColourSizes(colourStock.shown, colourStock.colours, 'this store\'s own variant list');
        if (colourStock.shownStock) colourOnScreen = { colour: colourStock.shown, by: colourStock.by, ...colourStock.shownStock };
      }
    } catch (err) {
      otherColours = null;
      colourOnScreen = null;
    }
    // Plain arrays only: this travels to the popup through Chrome messaging (Phase 238).
    // Phase 258: variantsPerSize rides beside it, for applyVariantFeedStockPairs().
    // Phase 363: and the half cups it makes, only where it lists any.
    return { variantFeed: { madePairs: read.madePairs, soldOutPairs: read.soldOutPairs, ...halfCupFacts(read) }, outcome: 'read', handle, variantCount: read.variantCount, variantsPerSize: read.variantsPerSize, otherColours, colourOnScreen };
  } catch (err) {
    const timedOut = !!(err && err.name === 'AbortError');
    return { variantFeed: null, outcome: timedOut ? `no answer within ${SHOPIFY_FEED_TIMEOUT_MS}ms, so the result stands without it` : `the request failed (${err && err.name}), so the result stands without it`, handle };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Phase 338: the listing's own in-stock and sold-out sizes, from the page's
 * schema.org ProductGroup, on a host that declares it (siteAdapters.js
 * `listingGroupStock`).
 *
 * The same two facts readShopifyVariantFeedForPage() above fetches, for a
 * store that serves no feed to fetch. SKIMS is headless — every feed path
 * answers 404 (Phase 292, re-checked this phase) — and its listings carry the
 * product data anyway, so this makes NO request at all: it reads the page
 * already on screen, which is what the rest of this content script does.
 *
 * Declared per host rather than taken wherever a ProductGroup exists. What a
 * ProductGroup lists varies by store (a retailer's may carry every colour's
 * variants, Phase 209's Bare Necessities read), and a stock claim is only
 * worth making where the shape has been checked on that store's own pages.
 *
 * @param {object|null} brandEntry
 * @returns {{variantFeed:({madePairs:string[], soldOutPairs:string[]}|null), outcome:string, variantCount?:number, variantsPerSize?:number}}
 */
function readListingGroupStockForPage(brandEntry) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (!hostConfig || hostConfig.listingGroupStock !== true) {
    return { variantFeed: null, outcome: 'this store is not declared to take its stock from its own product data' };
  }
  if (typeof readListingGroupStock !== 'function') {
    return { variantFeed: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };
  }
  const listing = readListingVariants();
  if (!listing) return { variantFeed: null, outcome: 'the page has no single schema.org ProductGroup, so nothing says which listing its sizes are' };
  const read = readListingGroupStock(listing.variants, feedEntry(brandEntry, hostConfig));
  if (!read.ok) return { variantFeed: null, outcome: `read and refused: ${read.reason}` };
  // Plain arrays only: this travels to the popup through Chrome messaging (Phase 238).
  return {
    variantFeed: { madePairs: read.madePairs, soldOutPairs: read.soldOutPairs, ...halfCupFacts(read) },
    outcome: "read from the listing's own product data",
    variantCount: read.variantCount,
    variantsPerSize: read.variantsPerSize,
  };
}

/**
 * Phase 363, Part 3: the half cups a variant list makes, and which are sold out,
 * in this project's letters with "½" ("32DD½"), as plain arrays for Chrome
 * messaging; nothing at all where it lists none, so every other payload is
 * exactly as before.
 */
function halfCupFacts(read) {
  if (!read || !Array.isArray(read.madeHalfPairs) || !read.madeHalfPairs.length) return {};
  return { madeHalfPairs: read.madeHalfPairs.slice(), soldOutHalfPairs: (read.soldOutHalfPairs || []).slice(), halfVariantsPerSize: read.halfVariantsPerSize };
}

/**
 * Phase 358: the listing's in-stock band and cup pairs, from the request the
 * page itself sends when a band is chosen, on a host that declares it
 * (siteAdapters.js `bandVariationStockPairs`, Brooks only).
 *
 * Brooks serves no feed and no ProductGroup, and its split rows cannot state
 * combinations: read live 2026-09-23, the sale Underwire's rows mark band 40
 * in stock with nothing orderable at 40. Each band button names the store's
 * own Product-Variation request for that band in `data-url`, colour included,
 * and the answer says which cups are orderable with it. One request per band
 * printed (seven on the Underwire), sent together, same origin, credentials
 * omitted, bounded by SHOPIFY_FEED_TIMEOUT_MS like the Shopify feed, only when
 * the popup asks and never cached. src/shopifyVariantFeed.js
 * readBandVariationStock() reads the answers.
 *
 * Refuses rather than guesses: a band button asking another origin or another
 * path, buttons for more than one product, or any band unanswered gives no
 * pairs, and the host's `stockPairsRequired` then claims nothing about stock.
 *
 * @param {object|null} brandEntry
 * @returns {Promise<{inStockPairs:(string[]|null), outcome:string, bandsRead?:number}>}
 */
async function readBandVariationStockForPage(brandEntry) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const declared = hostConfig && hostConfig.bandVariationStockPairs;
  if (!declared) return { inStockPairs: null, outcome: 'this store is not declared to answer its stock per band' };
  if (typeof readBandVariationStock !== 'function') return { inStockPairs: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };

  // The page's own buttons and the requests they name: bands, and (Phase 360)
  // cups, on a host declaring them. Every one must ask this store's own
  // variation answer for the same product, or nothing is sent.
  let productId = null;
  const collect = (selector, what) => {
    const requests = new Map();
    for (const button of (selector ? document.querySelectorAll(selector) : [])) {
      if (!isVisible(button)) continue;
      const value = (button.getAttribute('data-attr-value') || '').trim();
      let url;
      try { url = new URL(button.getAttribute('data-url') || '', location.href); } catch (err) { url = null; }
      if (!value || !url || url.origin !== location.origin || !/\/Product-Variation$/.test(url.pathname)) {
        return { refused: `a ${what} button asks for something other than this store's own variation answer, so no request was made` };
      }
      const pid = url.searchParams.get('pid');
      if (!pid || (productId && pid !== productId)) return { refused: `the ${what} buttons belong to more than one product, so no request was made` };
      productId = pid;
      if (!requests.has(value)) requests.set(value, url.href);
    }
    return { requests };
  };
  const bands = collect(declared.bandButtons, 'band');
  if (bands.refused) return { inStockPairs: null, outcome: bands.refused };
  if (!bands.requests.size) return { inStockPairs: null, outcome: 'no band button was on screen, so no request was made' };
  const cups = collect(declared.cupButtons, 'cup');
  if (cups.refused) return { inStockPairs: null, outcome: cups.refused };

  // PHASE 360: ask per cup where the page prints fewer cups this project can
  // read than bands (Brooks: 3 or 4 against 5 to 7), else per band as in
  // Phase 358. A cup's answer lists the bands orderable with it, and read live
  // on the Underwire and the Convertible 2.0 it matched the store read one size
  // at a time. Only cups that read are asked: a pair in a letter this project
  // cannot read is skipped either way (readBandVariationStock()). What is asked
  // is decided by what the page prints, never by her size: the owner ruled out
  // asking for fewer bands chosen by her size (2026-09-26), since Brooks would
  // see which. Each answer weighs about 170 to 240 KB. A first request for the
  // colour alone, answering which bands and cups have any stock, was built and
  // measured this phase and dropped: it saved requests on a listing with little
  // in stock and cost one on every fully stocked one.
  const readableCups = [...cups.requests.keys()].filter((cup) => typeof readableSelectorCup === 'function' && readableSelectorCup(cup, brandEntry));
  const byCup = readableCups.length > 0 && readableCups.length < bands.requests.size;
  const asked = byCup
    ? readableCups.map((cup) => ({ cup, href: cups.requests.get(cup) }))
    : [...bands.requests].map(([band, href]) => ({ band, href }));

  const controller = (typeof AbortController === 'function') ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), SHOPIFY_FEED_TIMEOUT_MS) : null;
  try {
    const answers = await Promise.all(asked.map(async (one) => {
      const response = await fetch(one.href, {
        method: 'GET',
        credentials: 'omit',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        signal: controller ? controller.signal : undefined,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      recordReaderFetch(one.href, response); // Phase 452: developer mode only
      return { ...(one.cup != null ? { cup: one.cup } : { band: one.band }), json: await response.json() };
    }));
    const read = readBandVariationStock(answers, declared, brandEntry);
    if (!read.ok) return { inStockPairs: null, outcome: `read and refused: ${read.reason}` };
    // Plain arrays only: this travels to the popup through Chrome messaging (Phase 238).
    return { inStockPairs: read.inStockPairs, outcome: 'read', bandsRead: read.bandsRead, requests: answers.length, askedBy: byCup ? 'cup' : 'band' };
  } catch (err) {
    const timedOut = !!(err && err.name === 'AbortError');
    return { inStockPairs: null, outcome: timedOut ? `no answer within ${SHOPIFY_FEED_TIMEOUT_MS}ms, so no stock is claimed` : `a request failed (${(err && err.message) || (err && err.name)}), so no stock is claimed` };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Phase 360: the listing's in-stock band and cup pairs from the page's own
 * product data, for the colour on screen, on a host that declares it
 * (siteAdapters.js `listingStockPairsJson`, CUUP only).
 *
 * CUUP's wired bras mark no sold-out size (Phase 358). The product JSON names
 * every orderable size keyed by colour, band and cup, and matched CUUP's own
 * per-band answer size for size when read live (src/shopifyVariantFeed.js
 * readKeyedVariantStock()). It keeps the colour the page loaded with when the
 * shopper picks another, so the colour is read off the selected swatch. No
 * request is made: the data is already on the page.
 *
 * Refuses rather than guesses: no product data, data describing CUUP's size
 * finder (its wireless bras, Phase 358), or not exactly one colour selected.
 *
 * @param {object|null} brandEntry
 * @returns {{inStockPairs:(string[]|null), outcome:string, variantCount?:number}}
 */
function readListingStockPairsJsonForPage(brandEntry) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const declared = hostConfig && hostConfig.listingStockPairsJson;
  if (!declared) return { inStockPairs: null, outcome: 'this store is not declared to name its stock in its product data' };
  if (typeof readKeyedVariantStock !== 'function') return { inStockPairs: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };
  const input = document.querySelector(declared.selector);
  if (!input) return { inStockPairs: null, outcome: 'no product data on the page' };
  let json;
  try { json = JSON.parse(input.value || input.textContent || ''); } catch (err) { return { inStockPairs: null, outcome: 'the product data is not JSON' }; }
  if (declared.unlessTrue && json && json[declared.unlessTrue] === true) return { inStockPairs: null, outcome: `the product data says ${declared.unlessTrue}, so its sizes are not band and cup` };
  const at = (pathKeys) => pathKeys.reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), json);
  const colours = at(declared.colours);
  const selected = [...new Set([...document.querySelectorAll(declared.colourButton)].map((button) => (button.getAttribute('data-attr-value') || '').trim()).filter(Boolean))];
  if (selected.length !== 1) return { inStockPairs: null, outcome: `${selected.length} colours are marked selected, so which colour is on screen is not known` };
  const read = readKeyedVariantStock(at(declared.records), selected[0], colours && typeof colours === 'object' ? Object.keys(colours) : [], brandEntry);
  if (!read.ok) return { inStockPairs: null, outcome: `read and refused: ${read.reason}` };
  return { inStockPairs: read.inStockPairs, outcome: 'read', variantCount: read.variantCount };
}

/**
 * Phase 446 (group F): Fantasie's, Freya's and Elomi's own stock per band and
 * cup, printed in the product page for the colour on screen (siteAdapters.js
 * `availableSizesScript`; src/shopifyVariantFeed.js readAvailableSizesScripts()).
 * The product code is the address's own (/p/fl4510blk/); nothing is requested.
 *
 * @param {object|null} entry - the entry the page's rows are read through
 * @returns {{inStockPairs:(string[]|null), madePairs?:string[], outcome:string}}
 */
function readAvailableSizesForPage(entry) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (!hostConfig || hostConfig.availableSizesScript !== true) return { inStockPairs: null, outcome: 'this store is not declared to print its stock per size in its page' };
  if (typeof readAvailableSizesScripts !== 'function') return { inStockPairs: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };
  const code = (location.pathname.match(/\/p\/([a-z0-9]+)\/?$/i) || [])[1];
  const texts = Array.from(document.querySelectorAll('script:not([src])')).map((s) => s.textContent || '')
    .filter((t) => t.indexOf('productAvailableSizes') !== -1 || t.indexOf('sizesAvailability') !== -1);
  const read = readAvailableSizesScripts(texts, code, entry);
  if (!read.ok) return { inStockPairs: null, outcome: `read and refused: ${read.reason}` };
  return { inStockPairs: read.inStockPairs, madePairs: read.madePairs, outcome: `read (${read.copies} ${read.copies === 1 ? 'copy' : 'copies'} for ${String(code).toUpperCase()})` };
}

/**
 * Phase 466 (Dan's brief, item 6): the address the document itself was loaded
 * at, from the browser's own record of that load (its Navigation Timing entry),
 * or null where it keeps none. A listing reached inside the site (from the
 * store's search, a category or another listing: history.pushState) keeps the
 * first page's, and the scripts written into that page still describe it.
 *
 * @returns {string|null}
 */
function documentLoadedAt() {
  try {
    const nav = typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('navigation')[0] : null;
    return nav && typeof nav.name === 'string' && /^https?:/.test(nav.name) ? nav.name : null;
  } catch (err) {
    return null;
  }
}

/**
 * Phase 466: whether the listing on screen was reached inside the site, so the
 * document was loaded at another path than the address on screen's (a colour
 * or size changed in place moves only the query, and counts as the same page).
 *
 * @returns {boolean}
 */
function reachedInSite() {
  const at = documentLoadedAt();
  if (!at) return false;
  const bare = (p) => String(p || '').replace(/\/+$/, '');
  try { return bare(new URL(at).pathname) !== bare(location.pathname); } catch (err) { return false; }
}

/**
 * Phase 446: the product records the page's own scripts hold (Soma's flight
 * data). Phase 466 (the brief's item 6, Soma's in-site road): none where the
 * listing was reached inside the site, since the scripts written into the page
 * are the first page's and its record that page's product (Soma's app router
 * leaves the first page's flight scripts in place); the page re-read at its own
 * address (readServedPageDataForPage()) gives this listing's instead. Was: the
 * one record on the page read as this listing's, another bra's stock in a colour
 * both share by name ("BLACK").
 *
 * @returns {object[]}
 */
function inlineProductRecords() {
  if (reachedInSite()) return [];
  return Array.from(document.querySelectorAll('script:not([src])')).map((s) => productRecordFromScript(s.textContent || '')).filter(Boolean);
}

/**
 * Phase 446 (group E): Soma's own product record (siteAdapters.js
 * `optionDefsSkuStock`; src/shopifyVariantFeed.js readOptionDefsSkuStock()),
 * for the colour its checked colour radio names (one value, however many
 * copies the page draws; a value the record names as a colour). Nothing is
 * requested.
 *
 * @param {object|null} entry - the entry the page's rows are read through
 * @returns {{inStockPairs:(string[]|null), madePairs?:string[], outcome:string}}
 */
function readOptionDefsSkuStockForPage(entry) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (!hostConfig || hostConfig.optionDefsSkuStock !== true) return { inStockPairs: null, outcome: 'this store is not declared to name its stock per size in its product record' };
  if (typeof readOptionDefsSkuStock !== 'function') return { inStockPairs: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };
  let records = inlineProductRecords();
  // Phase 457: or, where the page holds none, the record of the page re-read at this address.
  const servedRecord = !records.length && _servedPageData && _servedPageData.href === location.href ? _servedPageData.productRecord : null;
  if (servedRecord) records = [servedRecord];
  if (records.length !== 1) return { inStockPairs: null, outcome: `${records.length} product records on the page, where one was expected` };
  const colours = new Set(records[0].optionDefs.filter((o) => o && o.type === 'Color').map((o) => String(o.label || '').trim().toUpperCase()));
  const chosen = [...new Set(Array.from(document.querySelectorAll('input[type="radio"]:checked'))
    .map((input) => String(input.value || '').trim().toUpperCase()).filter((v) => colours.has(v)))];
  if (chosen.length !== 1) return { inStockPairs: null, outcome: `${chosen.length} colours are marked chosen, so which colour is on screen is not known` };
  const read = readOptionDefsSkuStock(records[0], chosen[0], entry);
  if (!read.ok) return { inStockPairs: null, outcome: `read and refused: ${read.reason}` };
  return { inStockPairs: read.inStockPairs, madePairs: read.madePairs, outcome: `read (${chosen[0]}, ${read.variantCount} sizes)` };
}

/**
 * Phase 373, Part 4.3: each item's stock as the page's own stock answer gives
 * it, from the element src/pageChildStock.js writes in the page's world
 * (siteAdapters.js `pageChildStock`, Target). An item is in stock where its
 * shipping status is IN_STOCK, LIMITED_STOCK or PRE_ORDER, and, with no
 * shipping status, where it is not flagged sold out: the retailer benchmark's
 * own reading of the same answer (benchmark/lib/truth.js target()). Nothing is
 * requested. Null where the element is absent or unreadable.
 *
 * @param {{nodeId:string}} declared
 * @returns {Object<string, boolean>|null} item number to in stock
 */
function readPageChildStock(declared) {
  const node = declared && declared.nodeId ? document.getElementById(declared.nodeId) : null;
  if (!node) return null;
  let raw;
  try { raw = JSON.parse(node.textContent || ''); } catch (err) { return null; }
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  Object.keys(raw).forEach((id) => {
    const s = raw[id];
    if (!/^\d+$/.test(id) || !s || typeof s !== 'object') return;
    out[id] = typeof s.ship === 'string' ? /^(?:IN_STOCK|LIMITED_STOCK|PRE_ORDER)/.test(s.ship) : s.soldOut !== true;
  });
  return Object.keys(out).length ? out : null;
}

/**
 * Phase 450 (Dan's brief, item 3): whether a size chip the page leaves unmarked
 * says nothing about its stock. On a host whose page fetches each item's stock
 * after loading (`pageChildStock`, Target), a partner's listing (Target Plus,
 * `partnerSellerSelector`) leaves a size it can't ship unmarked (Phase 381's
 * K33, Avidlove's white XL), so until that answer arrives an unmarked chip
 * there states nothing. On the store's own listings a chip is crossed for a
 * size sold out, and an unmarked one is available, as the page says.
 *
 * @returns {boolean}
 */
function unmarkedChipsStateNothing() {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (!hostConfig || !hostConfig.pageChildStock || !hostConfig.partnerSellerSelector) return false;
  if (readPageChildStock(hostConfig.pageChildStock)) return false;
  return !!document.querySelector(hostConfig.partnerSellerSelector);
}

/**
 * Phase 364, Part 5: the band/cup combinations this listing makes, from its
 * own page data, on a host that declares where (siteAdapters.js
 * `madePairsJson`, Target: the variation tree in __NEXT_DATA__). The colour on
 * screen is the page's own item's, from its URL, else the one its title names
 * (src/shopifyVariantFeed.js readVariationHierarchyPairs()). Nothing is
 * requested.
 *
 * @returns {{madePairs:(string[]|null), colour?:(string|null), outcome:string}}
 */
function readMadePairsJsonForPage(brandEntry) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const declared = hostConfig && hostConfig.madePairsJson;
  if (!declared) return { madePairs: null, outcome: 'this store is not declared to name its combinations in its page data' };
  if (typeof readVariationHierarchyPairs !== 'function') return { madePairs: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };
  const node = document.querySelector(declared.selector);
  const copiedTree = !!document.getElementById('measured-page-variation-tree');
  if (!node && !copiedTree) return { madePairs: null, outcome: 'no page data' };
  let json = null;
  try { json = node ? JSON.parse(node.textContent || '') : null; } catch (err) { if (!copiedTree) return { madePairs: null, outcome: 'the page data is not JSON' }; }
  // The tree sits deep in the page's props; found by its key, breadth first.
  const queue = json ? [json] : [];
  let hierarchy = null;
  for (let seen = 0; queue.length && seen < 200000 && !hierarchy; seen += 1) {
    const value = queue.shift();
    if (!value || typeof value !== 'object') continue;
    if (Array.isArray(value[declared.key])) { hierarchy = value[declared.key]; break; }
    Object.keys(value).forEach((k) => { if (value[k] && typeof value[k] === 'object') queue.push(value[k]); });
  }
  const idMatch = declared.pageIdPattern ? new RegExp(declared.pageIdPattern).exec(location.pathname) : null;
  // Phase 444: the item the address names as chosen (`?preselect=<item>`), read
  // here so the copied tree can be known by it (Phase 466, below).
  let chosen = '';
  try { chosen = declared.chosenItemParam ? (new URL(location.href).searchParams.get(declared.chosenItemParam) || '') : ''; } catch (err) { chosen = ''; }
  if (!/^\d+$/.test(chosen)) chosen = '';
  // Phase 381: reached by a link inside the site, the page data still
  // describes the page first loaded (a search page's has no tree, another
  // listing's names other items). Then the tree the page's own product answer
  // carried, as src/pageChildStock.js copied it, where it names this item.
  const treeNames = (tree, id) => {
    let found = false;
    const walk = (nodes) => (nodes || []).forEach((n) => { if (!found && n) { if (String(n.tcin) === id) found = true; else walk(n.variation_hierarchy); } });
    walk(tree);
    return found;
  };
  const namesItem = (tree) => (idMatch ? treeNames(tree, idMatch[1]) : true);
  // Phase 466 (Dan's Auden on build 105, his batch 5): the item on screen, by the
  // address's chosen item, else the one item the page's selected chips link to.
  const shownItem = chosen || (declared.pageIdPattern ? selectedItemOnPage(new RegExp(declared.pageIdPattern)) : null) || '';
  // Phase 466 (item 6): the page data's own tree is this listing's where it names
  // the address's item or the item on screen. Where it names neither and an item
  // is on screen, it is the tree of the listing first loaded (reached in-site from
  // another listing, with no copy of this one's answer): never read as this one's
  // (was: kept, and another bra's combinations and stock read as this bra's).
  const pageDataOwn = !!hierarchy && (namesItem(hierarchy) || (!!shownItem && treeNames(hierarchy, shownItem)));
  const pageDataOther = !!hierarchy && !pageDataOwn && !!shownItem;
  let treeFrom = 'page data';
  if (!hierarchy || !pageDataOwn) {
    const copied = document.getElementById('measured-page-variation-tree');
    let read = null;
    try { read = copied ? JSON.parse(copied.textContent || '') : null; } catch (err) { read = null; }
    // Only a copied tree that names the item replaces the page data's; the
    // page data's is kept otherwise (a listing opened on its parent item's
    // address names no leaf, and reads as before).
    // Phase 450: or whose product the address names (its parent item: the
    // SE6990 reached from a search page sits at A-51440048, no leaf of its tree,
    // and its copied tree was refused, so the Shop tab read only its chips).
    const ownsPage = (t) => !!(t && idMatch && t.parent && String(t.parent) === idMatch[1]);
    // Phase 466 (Dan's Auden on build 105, his batch 5): or that names the item
    // on screen. His six pages, reached from Target's search at the parent's
    // address (A-87990581?preselect=53897184), held the whole tree, its items
    // naming the preselect item, but no `parent`, so the tree was refused, the
    // card read only the drawn rows ("Pick your band size to confirm" at another
    // band) and named the closest among the selected band's cups (32DD over his
    // sister size 34DD, in stock in Cocoa).
    const namesChosen = (t) => !!(shownItem && t && Array.isArray(t.items) && t.items.map(String).includes(shownItem));
    // Phase 462: the latest copy first, then the trees of listings opened before
    // it on this page (src/pageChildStock.js `earlier`): a listing returned to
    // in-site is shown from Target's own memory, nothing fetched, and the latest
    // copy is then another bra's.
    const copies = read ? [read, ...(Array.isArray(read.earlier) ? read.earlier : [])] : [];
    const own = copies.find((t) => t && Array.isArray(t.variation_hierarchy) && (namesItem(t.variation_hierarchy) || ownsPage(t) || namesChosen(t)));
    if (own) {
      hierarchy = own.variation_hierarchy;
      treeFrom = "the page's own product answer";
    } else if (pageDataOther) {
      return { madePairs: null, outcome: `the page data's ${declared.key} is another listing's (it names neither the address's item nor the one on screen), and no copy names this one` };
    }
  }
  if (!hierarchy) return { madePairs: null, outcome: `no ${declared.key} in the page data` };
  // Phase 389: the item on screen, where the address names the listing's
  // parent rather than one of its items. Read live on Target's Maidenform
  // SE1102 (2026-10-06): opened at A-52250308, and after a chip is clicked
  // still at A-52250308 (?preselect=53071890), its title naming no colour, so
  // no colour was known and the combinations were every colour's. Every chip
  // the page marks selected (colour, band and cup) links to the item on
  // screen; where they agree on one item the tree names, that item's colour is
  // the one on screen.
  let pageId = idMatch ? idMatch[1] : null;
  const leafIds = new Set();
  const collect = (nodes) => (nodes || []).forEach((n) => {
    if (!n) return;
    if (Array.isArray(n.variation_hierarchy) && n.variation_hierarchy.length) collect(n.variation_hierarchy);
    else if (n.tcin != null) leafIds.add(String(n.tcin));
  });
  collect(hierarchy);
  // Phase 444 (Dan's brief, item 2; Phase 445's page interactions): a colour or
  // size chosen in place leaves Target's path at the first item and names the
  // one on screen in the address's own parameter (`?preselect=<item>`,
  // siteAdapters.js `chosenItemParam`). Read by the path, the card kept the
  // first colour's stock: "32DDD in stock" on a colour that marks it sold out.
  // The item the address names as chosen wins where the tree has it.
  if (chosen && leafIds.has(chosen)) {
    pageId = chosen;
  } else if (declared.pageIdPattern && !(pageId && leafIds.has(pageId))) {
    const shown = selectedItemOnPage(new RegExp(declared.pageIdPattern));
    if (shown && leafIds.has(shown)) pageId = shown;
  }
  const read = readVariationHierarchyPairs(hierarchy, { pageId, title: document.title }, brandEntry);
  if (!read.ok) return { madePairs: null, outcome: `read and refused: ${read.reason}`, hierarchy, pageId };
  return { madePairs: read.madePairs, colour: read.colour, pairByItem: read.pairByItem || null, hierarchy, outcome: treeFrom === 'page data' ? 'read' : `read from ${treeFrom}` };
}

/**
 * Phase 450: the colour a split-row page marks chosen in its own colour chips
 * ("Color, Black, selected", Target's), or null unless exactly one colour is.
 * Never another product's block on the page.
 *
 * @param {object|null} hostConfig
 * @returns {string|null}
 */
function selectedColourChipName(hostConfig) {
  const names = new Set();
  document.querySelectorAll('[aria-label]').forEach((node) => {
    const m = /^colou?r,\s*(.+?),\s*selected\s*$/i.exec(node.getAttribute('aria-label') || '');
    if (!m || isInOtherProductBlock(node, hostConfig)) return;
    names.add(m[1].replace(/\s*-\s*out of stock\s*$/i, '').trim());
  });
  return names.size === 1 ? [...names][0] : null;
}

/**
 * Phase 389: the one item every option the page marks selected links to, by
 * its address (aria-label ending ", selected", or aria-checked, aria-pressed
 * or aria-selected "true", as content.js's harvest reads a selected chip),
 * or null where they name none or more than one.
 *
 * @param {RegExp} itemIdPattern - the item number in a link (siteAdapters.js `madePairsJson.pageIdPattern`)
 * @returns {string|null}
 */
function selectedItemOnPage(itemIdPattern) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const ids = new Set();
  document.querySelectorAll('[href]').forEach((node) => {
    const label = node.getAttribute('aria-label') || '';
    const marked = /,\s*selected\s*$/i.test(label) || ['aria-checked', 'aria-pressed', 'aria-selected'].some((name) => node.getAttribute(name) === 'true');
    if (!marked || isInOtherProductBlock(node, hostConfig)) return;
    const m = itemIdPattern.exec(node.getAttribute('href') || '');
    if (m) ids.add(m[1]);
  });
  return ids.size === 1 ? [...ids][0] : null;
}

/**
 * Phase 389: one bra, one card. Every band and cup the listing makes in the
 * colour on screen, each with its stock as the page's own stock answer gives
 * it (readPageChildStock()), as chips linking to their items, so the card is
 * the same whichever band or cup is selected.
 *
 * Target's chips show only the selected band's cups and every band at the
 * selected cup, so the pairs whose stock a chip showed changed with the
 * selection: Dan's Maidenform SE1102 at 32"/38" (32DDD, not made) was offered
 * 34D with 34C selected, 36D with 36C, 34C with 38C (2026-10-06, the live
 * 1.0.0). The page's stock answer names every child item, selected or not.
 *
 * The colour on screen is readVariationHierarchyPairs()'s (the page's own
 * item's); a tree of several colours with none known is not used, since a
 * pair's item would be any colour's. An item the answer does not name gets no
 * chip, so its pair is offered with no stock shown, as before.
 *
 * @param {{hierarchy?:Array, colour?:(string|null), pairByItem?:Object<string,string>}} made - readMadePairsJsonForPage()'s read
 * @param {Object<string, boolean>|null} stock - readPageChildStock()'s answer
 * @returns {Array<{itemId:string, disabled:boolean, row:'page stock'}>|null}
 */
function pageStockChipsForTree(made, stock) {
  if (!made || !Array.isArray(made.hierarchy) || !made.pairByItem || !stock) return null;
  const leaves = [];
  const walk = (nodes, colour) => (nodes || []).forEach((node) => {
    if (!node || typeof node !== 'object') return;
    const level = String(node.name || '').trim().toLowerCase();
    const here = (level === 'color' || level === 'colour') ? String(node.value) : colour;
    if (Array.isArray(node.variation_hierarchy) && node.variation_hierarchy.length) walk(node.variation_hierarchy, here);
    else if (node.tcin != null) leaves.push({ tcin: String(node.tcin), colour: here });
  });
  walk(made.hierarchy, null);
  const colours = new Set(leaves.map((leaf) => leaf.colour).filter((c) => c != null));
  if (!made.colour && colours.size > 1) return null;
  const chips = leaves
    .filter((leaf) => (!made.colour || leaf.colour === made.colour) && made.pairByItem[leaf.tcin] && Object.prototype.hasOwnProperty.call(stock, leaf.tcin))
    .map((leaf) => ({ itemId: leaf.tcin, disabled: stock[leaf.tcin] === false, row: 'page stock' }));
  return chips.length ? chips : null;
}

/**
 * Phase 381: the listing's sizes from its variation tree, as a row of options,
 * where the tree names them in one "size" level and the page renders no size
 * control to read (src/shopifyVariantFeed.js readVariationHierarchySizes(),
 * target-1011548023). Each option's stock is the page's own stock answer for
 * its item (readPageChildStock()); without that answer the tree is not used,
 * since it says nothing of stock.
 *
 * @returns {{options:(Array<{label:string, disabled:boolean, itemId:string, fromProductData:true}>|null), outcome:string}}
 */
function readTreeSizeOptionsForPage() {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (!hostConfig || !hostConfig.madePairsJson || typeof readVariationHierarchySizes !== 'function') return { options: null, outcome: 'not a host whose page data names its sizes this way' };
  const made = readMadePairsJsonForPage(null);
  if (!made.hierarchy) return { options: null, outcome: `no tree of sizes: ${made.outcome}` };
  const read = readVariationHierarchySizes(made.hierarchy, { pageId: made.pageId, title: document.title });
  // Phase 450 (Phase 449's known issue 7a; Dan's brief, item 2): a tree of band
  // and cup levels, where the page shows no size row the reader finds (the
  // SE6990's phone page on some loads: "32DDD, Good Match" for a bra made in
  // bands 34 to 40). The bands and cups the tree makes in the colour on screen,
  // as two rows, so every reader after this takes them as it takes the chips:
  // the combinations from the same tree (pairsFromVariationTree()), each one's
  // stock from the page's own answer where it has arrived, none claimed before.
  if (!read.ok && read.reason === 'not-one-size-level' && Array.isArray(made.madePairs) && made.madePairs.length) {
    const ladder = (typeof SIZING_CONSTANTS !== 'undefined' && SIZING_CONSTANTS.CUP_LETTERS) || [];
    const parsed = made.madePairs.map((pair) => /^(\d{2})([A-Z]+)$/.exec(pair)).filter(Boolean);
    const bands = [...new Set(parsed.map((m) => m[1]))].sort((a, b) => Number(a) - Number(b));
    const cups = [...new Set(parsed.map((m) => m[2]))].sort((a, b) => ladder.indexOf(a) - ladder.indexOf(b));
    const row = (labels) => labels.map((label) => ({ label, printed: label, disabled: false, fromProductData: true }));
    if (bands.length && cups.length && (bands.length >= 2 || cups.length >= 2)) {
      return { options: null, rows: [row(bands), row(cups)], outcome: `read: bands ${bands.join(', ')} and cups ${cups.join(', ')} from the page's variation tree, in ${made.colour || 'every colour'}` };
    }
  }
  if (!read.ok) return { options: null, outcome: `read and refused: ${read.reason}` };
  const stock = hostConfig.pageChildStock ? readPageChildStock(hostConfig.pageChildStock) : null;
  if (!stock) return { options: null, outcome: "the page's own stock answer has not arrived, so the tree's sizes have no stock" };
  const options = read.options.filter((o) => o.itemId && Object.prototype.hasOwnProperty.call(stock, o.itemId))
    .map((o) => ({ label: o.label, printed: o.label, disabled: stock[o.itemId] === false, itemId: o.itemId, fromProductData: true }));
  return options.length >= 2 ? { options, outcome: `read: ${options.length} sizes in ${read.colour || 'its one colour'}` } : { options: null, outcome: 'fewer than two of its sizes have stock in the page\'s answer' };
}

/**
 * Phase 364, Part 2: a listing's sizes, each with the band/cup sizes it covers
 * and its stock, from the page's own product data, on a host that declares it
 * (siteAdapters.js `listedSizesJson`, CUUP's wireless bras, whose band and cup
 * rows are only a size finder). The colour on screen is the selected swatch's,
 * as for the wired bras' stock. src/shopifyVariantFeed.js
 * readKeyedListedSizes() reads it; nothing is requested.
 *
 * @returns {{grid:({availableLabels:string[], offeredLabels:string[], listedSizes:object}|null), outcome:string}}
 */
function readListedSizesJsonForPage() {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const declared = hostConfig && hostConfig.listedSizesJson;
  if (!declared) return { grid: null, outcome: 'this store is not declared to name its sizes this way' };
  if (typeof readKeyedListedSizes !== 'function') return { grid: null, outcome: 'src/shopifyVariantFeed.js is not loaded' };
  const input = document.querySelector(declared.selector);
  if (!input) return { grid: null, outcome: 'no product data on the page' };
  let json;
  try { json = JSON.parse(input.value || input.textContent || ''); } catch (err) { return { grid: null, outcome: 'the product data is not JSON' }; }
  if (declared.onlyWhen && !(json && json[declared.onlyWhen] === true)) return { grid: null, outcome: `the product data does not say ${declared.onlyWhen}` };
  const at = (pathKeys) => pathKeys.reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), json);
  const colours = at(declared.colours);
  const selected = [...new Set([...document.querySelectorAll(declared.colourButton)].map((button) => (button.getAttribute('data-attr-value') || '').trim()).filter(Boolean))];
  if (selected.length !== 1) return { grid: null, outcome: `${selected.length} colours are marked selected, so which colour is on screen is not known` };
  const read = readKeyedListedSizes(at(declared.records), selected[0], colours && typeof colours === 'object' ? Object.keys(colours) : [], declared.fields);
  if (!read.ok) return { grid: null, outcome: `read and refused: ${read.reason}` };
  return { grid: { availableLabels: read.availableLabels, offeredLabels: read.offeredLabels, listedSizes: read.listedSizes }, outcome: 'read' };
}

/**
 * Phase 366, Part 2: the colour a Shopify product page shows chosen, from its
 * own colour control: a checked radio in a group named for the colour option
 * ("Color", "Colour", "options[Color]", "Color-2"), or a selected option of a
 * select named that way. Null unless exactly one value is chosen.
 *
 * @returns {string|null}
 */
function readChosenColourOnPage() {
  const colourName = (name) => /(^|\[|-|_)(colou?r|shade)(\]|-\d+|$)/i.test(String(name || '').trim());
  const chosen = new Set();
  document.querySelectorAll('input[type="radio"]:checked').forEach((input) => {
    if (colourName(input.name) && input.value) chosen.add(input.value.trim());
  });
  document.querySelectorAll('select').forEach((select) => {
    if (colourName(select.name) && select.value) chosen.add(select.value.trim());
  });
  return chosen.size === 1 ? [...chosen][0] : null;
}

/**
 * Phase 446 (group D): the colour a swatch control marks chosen, where the
 * page's colour control is not a radio or a select: Bare Necessities' swatch
 * buttons (read live 2026-10-19: `button.br-swatch--selected`,
 * `aria-pressed="true"`, `aria-label="Cafe"`, drawn twice, for the phone and
 * the computer layout). Only labels the product's own record names as one of
 * its colours count (`colours`), so a pressed accordion or a size is never a
 * colour; one colour, however many copies of its swatch are marked; two
 * different colours marked chosen (another product's block among them) and
 * nothing is read. Never a shopper's review panel.
 *
 * @param {string[]} colours - the colour values the store's own record names
 * @returns {string|null} the record's spelling of the one chosen colour
 */
function readChosenSwatchColour(colours) {
  const want = new Map((colours || []).map((c) => [String(c).trim().toLowerCase(), String(c).trim()]).filter(([k]) => k));
  if (!want.size) return null;
  const chosen = new Set();
  const marked = '[aria-pressed="true"], [aria-checked="true"], [aria-selected="true"], [class*="swatch"][class*="selected"], [class*="swatch"][class*="active"]';
  document.querySelectorAll(marked).forEach((el) => {
    if (typeof isInShopperReview === 'function' && isInShopperReview(el)) return;
    const names = [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-value'), el.childElementCount === 0 ? el.textContent : null];
    for (const name of names) {
      const key = String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (key && want.has(key)) { chosen.add(want.get(key)); break; }
    }
  });
  return chosen.size === 1 ? [...chosen][0] : null;
}

/**
 * Phase 366, Part 2: the listing's other colours and the sizes in stock in
 * each, in the shape the popup reads (payload.otherColours). `colours` holds
 * each colour's in-stock band/cup pairs in this project's letters, or its
 * in-stock letter sizes as the letter reader reads them. A colour named twice
 * in the data is one colour, its sizes joined; the colour on screen is never
 * listed as another, however the data spells it, and a colour with nothing in
 * stock is left out. Null when no other colour has a size in stock.
 *
 * @param {string|null} shown - the colour on screen, as the data names it
 * @param {Array<{colour:string, pairs?:(string[]|null), labels?:(string[]|null)}>} colours
 * @param {string} source
 * @returns {{shown:(string|null), colours:Array<{colour:string, pairs:(string[]|null), labels:(string[]|null)}>, source:string}|null}
 */
/**
 * Phase 414 (rule C, Dan's answer 3 at the merge of Phase 409): the store's own
 * fit field, on a host that declares where it is (siteAdapters.js
 * `storeFitField`), as src/fitInstructionParser.js storeFitNoteFrom() words it.
 * Read live on every read and handed to the popup as a line only: it never
 * joins the product's text, the fit instructions or anything that sizes her.
 *
 * @returns {{store:string, by:string, statements:Array<object>, line:string}|null}
 */
function readStoreFitNote() {
  const config = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) ? SITE_ADAPTERS[location.hostname].storeFitField : null;
  if (!config || typeof storeFitNoteFrom !== 'function') return null;
  let statements = [];
  if (config.kind === 'headingList') {
    const heading = Array.from(document.querySelectorAll('h2, h3'))
      .find((el) => (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase() === config.heading.toLowerCase());
    const next = heading ? heading.nextElementSibling : null;
    const list = next ? (next.tagName === 'UL' ? next : next.querySelector('ul')) : null;
    if (list) statements = Array.from(list.querySelectorAll('li')).map((li) => li.textContent || '');
  } else if (config.kind === 'fitTip') {
    statements = Array.from(document.querySelectorAll(config.within))
      .map((el) => (/Fit Tip:\s*[^.]+\./i.exec(el.textContent || '') || [])[0])
      .filter(Boolean);
  }
  return storeFitNoteFrom(statements, config.store);
}

function otherColourSizes(shown, colours, source) {
  const key = (name) => String(name || '').trim().toLowerCase();
  const byName = new Map();
  (colours || []).forEach((c) => {
    const name = String((c && c.colour) || '').trim();
    if (!name || (shown && key(name) === key(shown))) return;
    const pairs = (Array.isArray(c.pairs) && c.pairs.length) ? c.pairs : null;
    const labels = (Array.isArray(c.labels) && c.labels.length) ? c.labels : null;
    if (!pairs && !labels) return;
    const had = byName.get(key(name));
    if (!had) { byName.set(key(name), { colour: name, pairs, labels }); return; }
    if (pairs) had.pairs = [...new Set([...(had.pairs || []), ...pairs])];
    if (labels) had.labels = [...new Set([...(had.labels || []), ...labels])];
  });
  const list = [...byName.values()];
  return list.length ? { shown: shown || null, colours: list, source } : null;
}

/**
 * Phase 365: the listing's size options and stock, from the product data the
 * page itself carries, on a host that declares which retailer's it is
 * (siteAdapters.js `retailerProductData`: Walmart, Macy's and Nordstrom).
 *
 * Phase 359's benchmark found none of the three gives the harvest above a size
 * it can read: Walmart wraps each size tile alone and hides long lists behind
 * "View all N", Macy's prints band and cup as two rows that cannot state
 * pairs, and Nordstrom's dropdown renders no option until it is opened.
 * src/retailerProductData.js reads each page's own data instead and returns
 * one cluster of {label, disabled}, which buildProductPayload() uses in place
 * of the harvested clusters, so every reader after it is unchanged. No request
 * is made: the data is already on the page.
 *
 * What is read here is only what says which product and colour are on screen:
 * the product id in the address, the colour tile or swatch the page marks
 * selected, and the data script's text. Refused, with the harvest used as
 * before, whenever the reader refuses (src/retailerProductData.js says when).
 *
 * The same answer serves the brand signals (collectBrandNameSignals()), so the
 * parse is remembered for the page and facts it was made from.
 *
 * @returns {{ok:true, options:Array, brand:(string|null), colour:(string|null), source:string, variantCount:number}|{ok:false, reason:string}}
 */
let _retailerSizeOptionsMemo = null;

/**
 * Phase 440 (Dan's addition and his decision, 2026-10-18): the store's own page
 * for the address on screen, where the page drawn there describes another
 * product, on a host declaring it (siteAdapters.js `servedPageDataWhenStale`,
 * Marie Jo only).
 *
 * Marie Jo's store reaches a colour in-site (a swatch, a search result) with no
 * page load: the address names the new colour and its __NEXT_DATA__ still
 * describes the first, which readMarieJoSizeOptions() refuses. Read live
 * 2026-10-18 on the Avero Heartshape Bra, Black Tailor to Scarlet. The data
 * for the colour on screen is nowhere on the page, so the card had no sizes and
 * named a size the bra isn't made in. The page the store serves at that address
 * carries it, exactly as a reload would.
 *
 * So, deliberately, and only then:
 *   - a read-only GET of location.href, the page she is on, on its own origin,
 *     credentials omitted;
 *   - only on a declared host, and only when the drawn data names another
 *     product than the address (never on a page loaded directly);
 *   - only its declared data script is kept, for this address alone, and the
 *     same reader reads it, refusing as it would on the page itself;
 *   - bounded by SHOPIFY_FEED_TIMEOUT_MS, and every failure leaves the page as
 *     it was (no sizes read).
 * No new permission: manifest.json's existing host access covers it.
 *
 * Phase 457 (the readers phase, item 1; Dan's answer 3 at the merge of Phase
 * 456): the same re-read, on the same terms, on two more declared stores, each
 * only where the page holds no product data at all (`when`):
 *   - Victoria's Secret (`when: 'no product data'`, script clientProps): a page
 *     served "basic", its block empty, with band and cup radios drawn (Dan's
 *     Logo Shine Strap Push-Up, 2026-10-22, the Shop tab). Only the served
 *     page's clientProps block is kept, and retailerAdapters/victoriasSecret.js
 *     readSizeList() reads it as it reads the page's own.
 *   - Soma (`when: 'no product record'`, productRecord): a product page holding
 *     no product record (Dan's two pages reached from Soma's search). Only the
 *     served page's one product record is kept, read by
 *     readOptionDefsSkuStockForPage().
 *
 * @returns {Promise<{outcome:string}>}
 */
let _servedPageData = null;

/** Phase 457: the kept script text of the page re-read at this address, or null. */
function servedPageScriptText(script) {
  return _servedPageData && _servedPageData.href === location.href && _servedPageData.script === script && typeof _servedPageData.text === 'string' ? _servedPageData.text : null;
}

/**
 * Phase 457: whether the page on screen needs the re-read, by the host's
 * declared `when` (Marie Jo's, the default: the drawn data names another
 * product than the address).
 *
 * @param {object} declared - siteAdapters.js servedPageDataWhenStale
 * @returns {{needed:boolean, outcome?:string}}
 */
function servedPageDataNeeded(declared) {
  if (declared.when === 'no product data') {
    const adapter = getActiveAdapter();
    if (!adapter || typeof adapter.readSizeList !== 'function') return { needed: false, outcome: 'no reader for this page, so no request was made' };
    const own = adapter.readSizeList(document, location.pathname);
    // Phase 466 (item 6): or the block is another product's (the listing reached in-site from another one).
    if (own.read || !/holds no product data|is not this page's product/.test(own.reason || '')) return { needed: false, outcome: "the page's own data describes the listing, so no request was made" };
    if (!document.querySelector('div[role="radiogroup"][aria-label="Band"], div[role="radiogroup"][aria-label="Band and Cup"]')) {
      return { needed: false, outcome: 'the page draws no band and cup sizes for its data to name, so no request was made' };
    }
    return { needed: true };
  }
  if (declared.when === 'no product record') {
    // Phase 466: a record written into a page first loaded at another listing is that listing's (inlineProductRecords()).
    if (inlineProductRecords().length) return { needed: false, outcome: "the page's own product record is on it, so no request was made" };
    if (!document.querySelector('input[type="radio"]')) return { needed: false, outcome: 'the page draws no sizes for a record to name, so no request was made' };
    return { needed: true };
  }
  const drawn = readRetailerSizeOptionsForPage();
  // Phase 456 (T5): or where the page's flight data names no size for the address's product.
  if (drawn.ok || !/another product than the page's address|names no size for the address's product/.test(drawn.reason || '')) {
    return { needed: false, outcome: "the page's own data describes the address on screen, so no request was made" };
  }
  return { needed: true };
}

/**
 * Phase 457: the address the re-read asks for. The page on screen's own
 * (Marie Jo, Victoria's Secret), or, on a host declaring `address: 'canonical'`
 * (Soma), the listing's own address the page names in its canonical link, on
 * the same origin and ending in the same product number as the address on
 * screen. Read live 2026-10-22 in WebKit as an iPhone: a Soma bra reached from
 * its own category page or search keeps the search's query in its address
 * (catId, collectionId, queryId, parentId and more), and Soma serves that
 * address with no product record; the same listing's canonical address, which
 * every Soma page names, carries it. Null where no such address is named.
 *
 * @param {object} declared - siteAdapters.js servedPageDataWhenStale
 * @returns {string|null}
 */
function servedPageAddress(declared) {
  if (declared.address !== 'canonical') return location.href;
  const link = document.querySelector('link[rel="canonical"][href]');
  let named = null;
  try { named = link ? new URL(link.getAttribute('href'), location.href) : null; } catch (err) { named = null; }
  if (!named || named.origin !== location.origin) return null;
  const last = (p) => (String(p).replace(/\/+$/, '').match(/\/(\d{5,})$/) || [])[1] || null;
  const own = last(location.pathname);
  return own && last(named.pathname) === own ? named.href : null;
}

async function readServedPageDataForPage() {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const declared = hostConfig && hostConfig.servedPageDataWhenStale;
  if (!declared) return { outcome: 'this store is not declared to need it, so no request was made' };
  const onScreen = location.href;
  if (_servedPageData && _servedPageData.href === onScreen) return { outcome: 'read before for this address' };
  const need = servedPageDataNeeded(declared);
  if (!need.needed) return { outcome: need.outcome };
  // Phase 457: the address asked for (the page's own, or the listing's own address it names).
  const href = servedPageAddress(declared);
  if (!href) return { outcome: 'the page names no address of its own for this listing, so no request was made' };
  const controller = (typeof AbortController === 'function') ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), SHOPIFY_FEED_TIMEOUT_MS) : null;
  try {
    const response = await fetch(href, { method: 'GET', credentials: 'omit', signal: controller ? controller.signal : undefined });
    if (!response.ok) return { outcome: `the page answered ${response.status}, so no sizes are read` };
    recordReaderFetch(href, response); // Phase 452: developer mode only
    const html = await response.text();
    if (declared.productRecord) {
      // Phase 457 (Soma): only the served page's one product record is kept.
      const records = (html.match(/<script(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/g) || [])
        .map((tag) => productRecordFromScript(tag)).filter(Boolean);
      if (records.length !== 1) return { outcome: `the page served holds ${records.length} product records, where one was expected, so no stock is read` };
      _servedPageData = { href: onScreen, productRecord: records[0] };
      return { outcome: 'read from the page served at this address' };
    }
    const found = new RegExp(`<script id="${declared.script}"[^>]*>([\\s\\S]*?)</script>`).exec(html);
    if (declared.when === 'no product data') {
      // Phase 457 (Victoria's Secret): only the served page's block is kept.
      if (!found) return { outcome: `the page served carries no ${declared.script}, so no sizes are read` };
      _servedPageData = { href: onScreen, script: declared.script, text: found[1] };
      const adapter = getActiveAdapter();
      const read = adapter && typeof adapter.readSizeList === 'function' ? adapter.readSizeList(document, location.pathname, found[1]) : { read: false, reason: 'no reader for this page' };
      return { outcome: read.read ? 'read from the page served at this address' : `read and refused: ${read.reason}` };
    }
    // Phase 456 (T5): or, where it carries none, its flight data (Marie Jo's store since 2026-10).
    const flight = found ? null : (html.match(/<script(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/g) || []).filter((t) => t.indexOf('skus') !== -1);
    if (!found && !flight.length) return { outcome: `the page served carries no ${declared.script}, so no sizes are read` };
    _servedPageData = found ? { href: onScreen, script: declared.script, text: found[1] } : { href: onScreen, script: declared.script, text: null, flight };
    _retailerSizeOptionsMemo = null;
    const read = readRetailerSizeOptionsForPage();
    return { outcome: read.ok ? 'read from the page served at this address' : `read and refused: ${read.reason}` };
  } catch (err) {
    const timedOut = !!(err && err.name === 'AbortError');
    return { outcome: timedOut ? `no answer within ${SHOPIFY_FEED_TIMEOUT_MS}ms, so no sizes are read` : `the request failed (${(err && err.message) || (err && err.name)}), so no sizes are read` };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Phase 456 (T1): the radios Nordstrom draws under one name, each with its value,
 * whether it is checked, and its stock mark: sold out where its label's border is
 * the page's own disabled border colour (`--ndls-color-border-disabled`, drawn on
 * the label's ::after; the label's class is a build hash, so the colour is read),
 * or the radio is disabled; with no such colour defined, null (nothing said).
 *
 * @param {string} name
 * @returns {Array<{value:string, checked:boolean, marked:(boolean|null)}>}
 */
function nordstromDrawnRadios(name) {
  const disabledBorder = (() => {
    const token = (getComputedStyle(document.documentElement).getPropertyValue('--ndls-color-border-disabled') || '').trim();
    const hex = token.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!hex) return null;
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
  })();
  return Array.from(document.querySelectorAll('input[type="radio"]'))
    .filter((input) => input.name === name)
    .map((input) => {
      const label = input.id ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`) : input.closest('label');
      let marked = null;
      if (disabledBorder && label) {
        try { marked = (getComputedStyle(label, '::after').boxShadow || '').indexOf(disabledBorder) !== -1; } catch (err) { marked = null; }
      }
      if (input.disabled) marked = true;
      return { value: input.value || '', checked: input.checked === true, marked, text: label ? (label.textContent || '').replace(/\s+/g, ' ').trim() : '' };
    });
}

/**
 * Phase 480 (Dan's answer 4): the radios drawn under any of these names, each
 * value with its label's text ("Medium" drawn as "M"), for
 * src/retailerProductData.js withDrawnSpelling().
 *
 * @param {string[]} names
 * @returns {Array<{value:string, text:string}>}
 */
function drawnRadioSpellings(names) {
  return Array.from(document.querySelectorAll('input[type="radio"]'))
    .filter((input) => names.includes(input.name))
    .map((input) => {
      const label = input.id ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`) : input.closest('label');
      return { value: input.value || '', text: label ? (label.textContent || '').replace(/\s+/g, ' ').trim() : '' };
    });
}

/**
 * Phase 456 (Phase 455's triage, T1): on Nordstrom, where its page data names
 * no product (a listing reached from its own search: the Shop tab's road), the
 * size radios the page draws for the address's product and their stock mark
 * (src/retailerProductData.js readNordstromDrawnSizes()). A size is marked sold
 * out when its label's border is the page's own disabled border colour
 * (`--ndls-color-border-disabled`, drawn on the label's ::after); with no such
 * colour defined, nothing is said of any size's stock. The page data's refusal
 * stands where no radio is drawn.
 *
 * @param {{ok:false, reason:string}} refused - readNordstromSizeOptions()'s answer
 * @param {string|null} productId
 */
function nordstromDrawnSizesOr(refused, productId) {
  if (!productId || typeof readNordstromDrawnSizes !== 'function') return refused;
  // Phase 480 (Dan's answer 4): with each label's text, so a size is named as its button says.
  const radios = nordstromDrawnRadios(`size-${productId}`).map(({ value, marked, text }) => ({ value, marked, text }));
  const drawn = readNordstromDrawnSizes({ productId, radios });
  return drawn.ok ? drawn : refused;
}

/**
 * Phase 466 (Dan's batch 7): on a host whose product data reader is Nordstrom's,
 * the size picked in its closed size dropdown for the address's product
 * (src/retailerProductData.js readNordstromPickedSize()), as "32DDD"; or null.
 *
 * @returns {string|null}
 */
function listingPickedSize() {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  if (!hostConfig || hostConfig.retailerProductData !== 'nordstrom' || typeof readNordstromPickedSize !== 'function' || typeof retailerPageProductId !== 'function') return null;
  const productId = retailerPageProductId('nordstrom', location);
  const anchors = Array.from(document.querySelectorAll('[id^="size-filter-"][id$="-anchor"]')).map((el) => ({ id: el.id, text: el.textContent || '' }));
  const read = readNordstromPickedSize({ productId, anchors });
  return read.ok ? read.label : null;
}

/**
 * Phase 456 (T5): the texts of the scripts that may hold Marie Jo's SKU lists:
 * its flight pushes, or the inert JSON a saved page keeps of one.
 */
function marieJoFlightTexts(scripts) {
  return Array.from(scripts || []).map((el) => el.textContent || '').filter((t) => t.indexOf('skus') !== -1);
}

function readRetailerSizeOptionsForPage(opts = {}) {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const reader = hostConfig && hostConfig.retailerProductData;
  if (!reader) return { ok: false, reason: 'this store is not declared to name its sizes in its product data' };
  if (typeof retailerPageProductId !== 'function') return { ok: false, reason: 'src/retailerProductData.js is not loaded' };
  try {
    const productId = retailerPageProductId(reader, location);
    let node = null;
    let facts = null;
    if (reader === 'bouxavenue') {
      // Phase 368: the size data is on the page's own buttons, not in a
      // script, and it is rewritten in place when the colour changes, so it is
      // read fresh each time rather than remembered.
      const notify = document.querySelector('[data-notify-me-info]');
      return readBouxAvenueSizeOptions({
        productId,
        bands: Array.from(document.querySelectorAll('.js-band-size-button[data-band-size]'))
          .map((el) => ({ band: el.getAttribute('data-band-size'), cups: el.getAttribute('data-cup-sizes-availability') || '' })),
        notifyInfo: notify ? notify.getAttribute('data-notify-me-info') : null,
        targetProduct: notify ? notify.getAttribute('data-target-product') : null,
      });
    }
    if (reader === 'aubade') {
      // Phase 368: the product's own size dropdown, read whether or not it is
      // open (src/retailerProductData.js readAubadeSizeOptions()).
      // The popover itself: a label <span> and a hidden <input> beside it share
      // its id as a prefix ("...-selected-value", "...-input").
      const mains = Array.from(document.querySelectorAll('x-popover[id^="popover-variant-dropdown-template"][id*="__main-"]'));
      const buttons = mains.length === 1 ? Array.from(mains[0].querySelectorAll('button[role="option"]')) : [];
      return readAubadeSizeOptions({
        mainDropdowns: mains.length,
        options: buttons.map((el) => ({
          value: el.getAttribute('value') || '',
          disabled: el.classList.contains('is-disabled') || !!el.querySelector('.variant-picker__dropdown-sold-out-label'),
        })),
      });
    }
    if (reader === 'torrid') {
      // Phase 429: the product's own size list under "Size:", read whether or
      // not its dropdown is open (src/retailerProductData.js readTorridSizeOptions()).
      const lists = Array.from(document.querySelectorAll('#product-content .size-variation ul.swatches.size'))
        .filter((el) => !isInOtherProductBlock(el, hostConfig));
      const items = lists.length === 1 ? Array.from(lists[0].querySelectorAll('li')) : [];
      return readTorridSizeOptions({
        lists: lists.length,
        options: items.map((li) => {
          const a = li.querySelector('a.swatchanchor');
          // Phase 456 (Dan's batch 2): a letter-sized style prints each size three ways,
          // Torrid's own number, its letter and the US numeric size ("00", "M", "10"), and
          // the link's title is the first, which no reader reads. The letter it prints is read.
          const letter = a && a.querySelector('.td-size-val-2');
          const printed = letter ? (letter.textContent || '').replace(/\s+/g, ' ').trim() : '';
          const label = /^(?:XXS|XS|S|M|L|XL|XXL|[1-6]X)$/i.test(printed) ? printed : (a ? (a.getAttribute('title') || a.textContent || '') : '');
          return { label: label.replace(/\s+/g, ' ').trim(), disabled: li.classList.contains('unselectable') };
        }).filter((o) => o.label),
      });
    }
    if (reader === 'aerie') {
      // Phase 446: the product's own size dropdown in its add-to-bag block, read
      // whether or not it is open (src/retailerProductData.js readAerieSizeOptions()).
      const lists = Array.from(document.querySelectorAll('.add-to-bag-shared-view ul.dropdown-menu'))
        .filter((el) => el.querySelector('.sku-size') && !isInOtherProductBlock(el, hostConfig));
      const items = lists.length === 1 ? Array.from(lists[0].querySelectorAll('li[data-value]')) : [];
      return readAerieSizeOptions({
        lists: lists.length,
        options: items.map((li) => {
          const size = li.querySelector('.sku-size');
          return { label: size ? size.textContent.replace(/\s+/g, ' ').trim() : '', disabled: li.classList.contains('visually-disabled') || !!li.querySelector('[aria-label="Sold Out"]') };
        }).filter((o) => o.label),
      });
    }
    if (reader === 'marliesdekkers') {
      // Phase 374: the product's size grid, each option's printed label and its
      // stock (src/retailerProductData.js readMarliesDekkersSizeOptions()).
      const grids = Array.from(document.querySelectorAll('fieldset.pdp-size-grid'));
      const inputs = grids.length === 1 ? Array.from(grids[0].querySelectorAll('input[type="radio"]')) : [];
      return readMarliesDekkersSizeOptions({
        grids: grids.length,
        options: inputs.map((input) => {
          const holder = input.closest('label') || input.parentElement;
          const printed = holder && holder.querySelector('.pdp-size-grid__size');
          return { label: printed ? printed.textContent : '', available: input.getAttribute('data-available') };
        }),
      });
    }
    if (reader === 'walmart') {
      node = document.getElementById('__NEXT_DATA__');
      // Every variant tile the page marks chosen; the tile's id is the value's
      // own ("actual_color-nude"). The reader keeps those of the colour.
      facts = {
        itemId: productId,
        selectedValueIds: Array.from(document.querySelectorAll('[data-testid="variant-tile-chip"][aria-checked="true"]')).map((el) => el.id).filter(Boolean),
      };
    } else if (reader === 'macys') {
      node = document.getElementById('__NUXT_DATA__');
      // The swatch radios are named for the product ("color-swatches-235665"),
      // so another product's swatches on the page are never read.
      facts = {
        productId,
        checkedColourIds: productId
          ? Array.from(document.querySelectorAll('input[type="radio"]:checked')).filter((input) => input.name === `color-swatches-${productId}`).map((input) => input.value)
          : [],
      };
    } else if (reader === 'sweatybetty' || reader === 'mariejo') {
      // Phase 370: the product and its stock are in the page's own data.
      node = document.getElementById(reader === 'sweatybetty' ? 'mobify-data' : '__NEXT_DATA__');
      facts = { productId };
      // Phase 456 (Phase 455's triage, T5): Marie Jo's store serves no __NEXT_DATA__ now;
      // the same SKUs come in its streamed flight data (src/retailerProductData.js
      // readMarieJoFlightSizes()), or in the page served at this address (Phase 440).
      // Read fresh each time: a colour reached in-site appends its own.
      if (reader === 'mariejo' && !node) {
        const served = _servedPageData && _servedPageData.href === location.href && Array.isArray(_servedPageData.flight) ? _servedPageData.flight : null;
        return readMarieJoFlightSizes(served || marieJoFlightTexts(document.querySelectorAll('script:not([src])')), { productId });
      }
    } else if (reader === 'halara') {
      // Phase 375: every colour's sizes and stock are in the page's JSON-LD
      // ProductGroup, on both of its front ends; the colour on screen is the
      // name the page prints beside "Color" (Color_colorLabel__ on its Next.js
      // page, the span after a "Color" span on its React Router page). Read fresh
      // each time: the colour changes in place.
      const named = document.querySelector('[class*="Color_colorLabel__"]');
      const label = named ? null : Array.from(document.querySelectorAll('span')).find((el) => el.childElementCount === 0 && /^colou?r:?$/i.test((el.textContent || '').trim()) && el.nextElementSibling);
      const shown = named || (label && label.nextElementSibling);
      return readHalaraSizeOptions(
        Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((el) => el.textContent || ''),
        { productId, colourName: shown ? (shown.textContent || '').trim() : null },
      );
    } else if (reader === 'zara') {
      // Phase 377: every colour's sizes and stock are in the page's JSON-LD
      // ProductGroup; the colour on screen is the one the page title names
      // ("LACE TRIANGLE BRA - Violet | ZARA United States"). Read fresh each
      // time: the colour changes in place.
      const titled = (document.title || '').match(/^.+ - ([^|]+?)\s*\|\s*ZARA\b/);
      return readZaraSizeOptions(
        Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((el) => el.textContent || ''),
        { productId, colourName: titled ? titled[1] : null },
      );
    } else if (reader === 'next') {
      // Phase 456 (Dan's batch 2): every size of the colour on screen and its stock
      // are in the page's JSON-LD, one Product per size, each a variant of the
      // page's address (src/retailerProductData.js readNextSizeOptions()). Read
      // fresh each time: a move inside the store names another address.
      return readNextSizeOptions(
        Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((el) => el.textContent || ''),
        { productId },
      );
    } else if (reader === 'savagex') {
      // Phase 457: every colour's SKUs and their stock, in the page's own __NEXT_DATA__.
      node = document.getElementById('__NEXT_DATA__');
      facts = { productId };
    } else if (reader === 'tjx') {
      // Phase 480: TJ Maxx's and Marshalls's SKUs and their quantities, in the page's own inline
      // TJXdata.productData; the colour on screen is the active colour swatch (src/retailerProductData.js
      // readTjxSizeOptions()).
      node = Array.from(document.querySelectorAll('script:not([src])'))
        .find((script) => (script.textContent || '').indexOf('TJXdata.productData') !== -1) || null;
      facts = {
        productId,
        activeSwatches: Array.from(document.querySelectorAll('a.option-link.is-active[data-typeid][data-id]'))
          .filter((el) => !isInOtherProductBlock(el, hostConfig))
          .map((el) => ({ typeId: el.getAttribute('data-typeid'), id: el.getAttribute('data-id') })),
        // Phase 490 (Dan's answer 2): each option button's text as she sees it (innerText: Marshalls's
        // text-transform upper case applied), so a size is named as its button shows it.
        drawnSizes: Array.from(document.querySelectorAll('a.option-link[data-typeid][data-id]'))
          .filter((el) => !isInOtherProductBlock(el, hostConfig))
          .map((el) => ({ typeId: el.getAttribute('data-typeid'), id: el.getAttribute('data-id'), text: String((el.querySelector('.option-name') || el).innerText || '') })),
      };
    } else if (reader === 'sierra') {
      // Phase 480: Sierra's SKUs, in the page's own `new TAFFY([...])` list; the colour on screen is
      // its colour select's value, and the product the page describes is its google_tag_params prodid
      // (src/retailerProductData.js readSierraSizeOptions()).
      node = Array.from(document.querySelectorAll('script:not([src])'))
        .find((script) => /new TAFFY\(/.test(script.textContent || '')) || null;
      const tag = Array.from(document.querySelectorAll('script:not([src])'))
        .map((script) => (script.textContent || '').match(/google_tag_params\s*=\s*\{[^}]*?prodid:\s*'([A-Za-z0-9]+)'/))
        .find(Boolean);
      const select = document.getElementById('selectedProperty1');
      const colourNames = {};
      if (select) Array.from(select.options).forEach((o) => { if (o.value) colourNames[o.value] = (o.textContent || '').trim(); });
      facts = { productId, dataProductId: tag ? tag[1] : null, colourValue: select ? select.value : null, colourNames };
    } else if (reader === 'nordstrom') {
      node = Array.from(document.querySelectorAll('script:not([src])'))
        .find((script) => /^\s*window\.__INITIAL_CONFIG__\s*=/.test((script.textContent || '').slice(0, 200))) || null;
      // Phase 480: Nordstrom Rack names its colour radios for the product ("color-product-page-3865966", read
      // live 2026-11-11), declared on its adapter (`colourRadiosNamedForProduct`); Nordstrom's are "color".
      const colourNames = ['color'].concat(hostConfig.colourRadiosNamedForProduct && productId ? [`color-product-page-${productId}`] : []);
      // Phase 480 (Dan's answer 4, 2026-11-12): and the size radios drawn for the product, each value with its
      // label's text, so the card names each size as its button does (Nordstrom Rack's phone page draws "M" for
      // its data's "Medium"; its radios are named for the product like its colours, "size-product-page-<id>").
      const sizeNames = [`size-${productId}`].concat(hostConfig.colourRadiosNamedForProduct && productId ? [`size-product-page-${productId}`] : []);
      facts = {
        productId,
        checkedColourValues: Array.from(document.querySelectorAll('input[type="radio"]:checked')).filter((input) => colourNames.includes(input.name)).map((input) => input.value),
        drawnSpellings: productId ? drawnRadioSpellings(sizeNames) : [],
      };
    } else {
      return { ok: false, reason: `no reader for "${reader}"` };
    }
    // Phase 440: the page served at this address, where the one drawn here
    // describes another product (readServedPageDataForPage()).
    const served = _servedPageData && _servedPageData.href === location.href && node && node.id === _servedPageData.script
      ? _servedPageData.text : null;
    if (!served && (!node || !node.textContent)) return reader === 'nordstrom' ? nordstromDrawnSizesOr({ ok: false, reason: 'the page carries no product data' }, productId) : { ok: false, reason: 'the page carries no product data' };
    const text = served || node.textContent;
    // Phase 538 (fix 5): the swim and underwear reader asks for the sizes every colour shares where no colour is marked.
    if (opts.garment && reader === 'nordstrom' && facts) facts = { ...facts, sharedSizesWhenColourUnknown: true };
    const key = JSON.stringify([location.href, text.length, facts]);
    if (_retailerSizeOptionsMemo && _retailerSizeOptionsMemo.key === key && _retailerSizeOptionsMemo.node === node) {
      const remembered = _retailerSizeOptionsMemo.value;
      return (reader === 'nordstrom' && !remembered.ok && /holds no product with the id/.test(remembered.reason || '')) ? nordstromDrawnSizesOr(remembered, productId) : remembered;
    }
    const value = reader === 'walmart' ? readWalmartSizeOptions(text, facts)
      : reader === 'macys' ? readMacysSizeOptions(text, facts)
      : reader === 'sweatybetty' ? readSweatyBettySizeOptions(text, facts)
      : reader === 'mariejo' ? readMarieJoSizeOptions(text, facts)
      : reader === 'savagex' ? readSavageXSizeOptions(text, facts)
      : reader === 'tjx' ? readTjxSizeOptions(text, facts)
      : reader === 'sierra' ? readSierraSizeOptions(text, facts)
      : readNordstromSizeOptions(text, facts);
    _retailerSizeOptionsMemo = { key, node, value };
    // Phase 456 (T1): drawn fresh each time, never remembered; the radios change with the colour.
    if (reader === 'nordstrom' && !value.ok && /holds no product with the id/.test(value.reason || '')) return nordstromDrawnSizesOr(value, productId);
    return value;
  } catch (err) {
    return { ok: false, reason: `crashed (${err && err.name})` };
  }
}

// ---------------------------------------------------------------------------
// Phase 511 (SU-6, Dan's brief docs/archive/PHASE_NEXT_SU6_SU7_READERS_GATES.md): a swim or underwear listing's
// sizes, as it labels them, and their stock, for the garment src/pageGate.js pageGateAnswer() names with the
// swimUnderwear flag on. Asked only with the flag on (the popup's request carries it); with it off nothing here
// runs. It reads only: nothing on the page is pressed and no request is made. No card reads it until SU-8.
//
// The same readers the bra card uses, where the store is the same (the store's own product data,
// readRetailerSizeOptionsForPage(), for the colour on screen; the drawn buttons, readSizeSelectorCandidates()),
// and the shape SU-8 builds against (src/sizeLabelReader.js garmentSizeRead()).
// ---------------------------------------------------------------------------

/** A piece's garment from its own name ("Loindaflow Queens Swim Bottoms"): 'top', 'bottom', 'one_piece' or 'piece'. */
function garmentPieceOfName(name) {
  // The 1.1.0 audit (F2.12): a set's pickers named for the piece alone ("Top Size", "Bottom Size", "Bottoms", "Shorts
  // Size", "Bra Size"; a Shopify store's option names): that piece, so the set is sized piece by piece (512.4).
  const bare = String(name || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z]+/g, ' ').replace(/(?:^| )sizes?(?= |$)/g, ' ').trim();
  if (/^(?:swim |bikini )?(?:top|tops|bra)$/.test(bare)) return 'top';
  if (/^(?:swim |bikini )?(?:bottom|bottoms|brief|briefs|short|shorts|skirt|skirts)$/.test(bare)) return 'bottom';
  if (typeof readListingGarment !== 'function') return 'piece';
  const read = readListingGarment({ title: String(name || ''), crumbs: [], productTypes: [], sizeLabels: [] });
  if (read && read.refused) return read.refused.reason === 'cover_up' ? 'cover_up' : 'piece';
  return read && read.garment === 'swim_top' ? 'top' : read && read.garment === 'swim_bottom' ? 'bottom'
    : read && read.garment === 'one_piece' ? 'one_piece' : 'piece';
}

/**
 * Linked separates on TJ Maxx and Marshalls: a collection page ("... Top And ... Bottoms Swim Collection") draws each
 * piece in its own `section#product-<id>`, with its own colours and size buttons, and the page's TJXdata.productData
 * holds every piece's SKUs by that id. Each piece is read on its own, by the same reader as one listing
 * (src/retailerProductData.js readTjxSizeOptions()), its colours and buttons those of its own section.
 * Null where the page is not such a collection.
 */
function readTjxCollectionPieces(hostConfig) {
  const node = Array.from(document.querySelectorAll('script:not([src])'))
    .find((script) => (script.textContent || '').indexOf('TJXdata.productData') !== -1);
  if (!node || typeof readTjxSizeOptions !== 'function') return null;
  const sections = Array.from(document.querySelectorAll('section[id^="product-"]'))
    .filter((el) => /^product-\d+$/.test(el.id) && !isInOtherProductBlock(el, hostConfig));
  if (sections.length < 2) return null;
  const nameSelector = (hostConfig && hostConfig.productNameSelector) || 'h2.product-title';
  const groups = sections.map((section) => {
    const productId = section.id.slice('product-'.length);
    const read = readTjxSizeOptions(node.textContent || '', {
      productId,
      activeSwatches: Array.from(section.querySelectorAll('a.option-link.is-active[data-typeid][data-id]'))
        .map((el) => ({ typeId: el.getAttribute('data-typeid'), id: el.getAttribute('data-id') })),
      drawnSizes: Array.from(section.querySelectorAll('a.option-link[data-typeid][data-id]'))
        .map((el) => ({ typeId: el.getAttribute('data-typeid'), id: el.getAttribute('data-id'), text: String((el.querySelector('.option-name') || el).innerText || '') })),
    });
    const titled = section.querySelector(nameSelector);
    const image = section.querySelector('img.main-image[alt]');
    const name = ((titled && titled.textContent) || (image && image.getAttribute('alt')) || '').replace(/\s+/g, ' ').trim();
    return { piece: garmentPieceOfName(name), name: name || null, options: read.ok ? read.options : [], colour: read.ok ? read.colour : null, reason: read.ok ? null : read.reason };
  });
  return { groups };
}

/**
 * A Shopify product's own options, as its page names them: each option's radios share the option's name
 * ("Loose Fit Adele Swim Top (Size)", "Mid-Thigh Swim Shorts (Size)", "Color") and belong to the product's own form,
 * and the product's variants (the page's `meta` script, readShopifyProductMeta()) and its JSON-LD offers (each
 * variant's address, "?variant=<id>", with its availability) say which combinations are sold and in stock.
 * Each size option is a piece: a set sold with two size pickers on one listing is two pieces, each named.
 *
 * A size's stock is read for the colour the page has chosen; where it has chosen none, a size is in stock (or sold
 * out) only where every colour agrees, else its stock is unknown, never claimed.
 * Null where the page has no such options, or its variants or offers can't be read.
 */
function readShopifyOptionPieces() {
  if (!/\/products\//.test(location.pathname) || typeof readShopifyProductMeta !== 'function') return null;
  const meta = readShopifyProductMeta();
  if (!meta || !meta.product || !Array.isArray(meta.product.variants) || !meta.product.variants.length) return null;
  const radios = Array.from(document.querySelectorAll('input[type="radio"][name]'))
    .filter((input) => /^product-form/.test(input.getAttribute('form') || '') || !!input.closest('form[action*="/cart/add"]'));
  const names = [];
  radios.forEach((input) => { if (!names.includes(input.name)) names.push(input.name); });
  if (names.length < 1) return null;
  const variants = meta.product.variants.map((v) => ({ id: String(v && v.id), parts: String((v && v.public_title) || '').split(' / ').map((p) => p.trim()) }));
  // Each option's position in a variant's title: the position whose values are that option's radio values.
  const valuesOf = (name) => radios.filter((r) => r.name === name).map((r) => r.value);
  const positionOf = (name) => {
    const values = valuesOf(name);
    const width = Math.max(...variants.map((v) => v.parts.length));
    for (let i = 0; i < width; i += 1) {
      const seen = new Set(variants.map((v) => v.parts[i]));
      if (values.length && values.every((value) => seen.has(value))) return i;
    }
    return -1;
  };
  // A size option: named for size and not for colour ("Short Sleeve Adele Swim Top | Plus Size (Color)" is a colour),
  // its values read as sizes (src/sizeLabelReader.js readGarmentSizeLabel()), four in five at least.
  const readsAsSizes = (name) => {
    const values = valuesOf(name);
    const known = values.filter((v) => typeof readGarmentSizeLabel === 'function' && readGarmentSizeLabel(v, null).kind !== 'unknown').length;
    return values.length > 0 && known >= Math.ceil(values.length * 0.8);
  };
  const sizeNames = names.filter((n) => /size/i.test(n) && !/colou?r/i.test(n) && readsAsSizes(n) && positionOf(n) !== -1);
  if (!sizeNames.length) return null;
  const colourName = names.find((n) => /colou?r/i.test(n) && positionOf(n) !== -1) || null;
  const chosenColour = colourName ? (radios.find((r) => r.name === colourName && r.checked) || {}).value || null : null;
  // Each variant's availability, from the product's JSON-LD offers.
  const available = new Map();
  Array.from(document.querySelectorAll('script[type="application/ld+json"]')).forEach((script) => {
    let data = null;
    try { data = JSON.parse(script.textContent || ''); } catch (err) { return; }
    [].concat(data || []).forEach((node) => [].concat((node && node.offers) || []).forEach((offer) => {
      const id = offer && typeof offer.url === 'string' ? (offer.url.match(/[?&]variant=(\d+)/) || [])[1] : null;
      if (id && typeof offer.availability === 'string') available.set(id, /InStock|LimitedAvailability|OnlineOnly/.test(offer.availability));
    }));
  });
  if (!variants.some((v) => available.has(v.id))) return null;
  const colourAt = colourName ? positionOf(colourName) : -1;
  const groups = sizeNames.map((name) => {
    const at = positionOf(name);
    const options = valuesOf(name).map((label) => {
      const mine = variants.filter((v) => v.parts[at] === label && (!chosenColour || colourAt === -1 || v.parts[colourAt] === chosenColour) && available.has(v.id));
      const states = [...new Set(mine.map((v) => available.get(v.id)))];
      // One state across the colours (or the colour chosen): read; two: unknown. Sold out where every one is.
      return { label, disabled: states.length === 1 && states[0] === false, stock: states.length === 1 ? states[0] : null };
    });
    const pieceName = name.replace(/\s*\(\s*size\s*\)\s*$/i, '').replace(/^size$/i, '').trim();
    return { piece: sizeNames.length > 1 ? garmentPieceOfName(pieceName) : 'whole', name: sizeNames.length > 1 ? pieceName : null, options };
  });
  return { groups, colour: chosenColour, stockKnown: groups.every((g) => g.options.every((o) => o.stock !== null)) };
}

/**
 * Phase 512 (SU-9, RULEBOOK 512.8): what the page says about whose listing this is, for the swim and underwear card's
 * brand join (src/garmentCard.js garmentBrandFor()): its host, the brand names it gives (the same signals the bra card
 * reads, collectBrandNameSignals(), with the JSON-LD product and a Shopify product's vendor) and its title. Read only
 * with the swimUnderwear flag on (settleGate()). Nothing is pressed and no request is made.
 *
 * The store's own declared brand comes first, as on the bra card (its adapter's, or its per-host config's): a store
 * that sells its own label (Victoria's Secret, Aerie) names it even on a page that carries no product data.
 *
 * @returns {{host:string, storeBrandId:(string|null), names:string[], title:string}}
 */
function readGarmentPageBrand() {
  let product = null;
  let storeBrandId = null;
  try {
    const adapter = getActiveAdapter();
    const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
    storeBrandId = (adapter ? (adapter.detectBrandId ? adapter.detectBrandId(document) : adapter.brandId) : null) || (siteConfig && siteConfig.brandId) || null;
  } catch (err) {
    storeBrandId = null; // a store with no declared brand
  }
  try {
    const jsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((el) => el.textContent || '');
    product = typeof extractProductFromJsonLd === 'function' ? extractProductFromJsonLd(jsonLd, location.href, documentLoadedAt()) : null;
  } catch (err) {
    product = null; // an unreadable JSON-LD block is read as none
  }
  const signals = collectBrandNameSignals(product);
  const names = [...signals.structured];
  const meta = typeof readShopifyProductMeta === 'function' ? readShopifyProductMeta() : null;
  const vendor = meta && meta.product && typeof meta.product.vendor === 'string' ? meta.product.vendor.trim() : '';
  if (vendor && !names.includes(vendor)) names.push(vendor);
  return { host: location.hostname, storeBrandId, names, title: (product && product.name) || signals.title || '' };
}

/**
 * Phase 538 (fix 5): the store's own variation tree in its page data (siteAdapters.js madePairsJson, the tree
 * readMadePairsJsonForPage() reads for band and cup), with the item the address chooses (?preselect=) and the page's own
 * item id; null where the host declares none or the page carries none.
 *
 * @param {object|null} hostConfig
 * @returns {{hierarchy:object[], chosenItem:string, pageItem:string}|null}
 */
function readPageVariationTree(hostConfig) {
  const declared = hostConfig && hostConfig.madePairsJson;
  if (!declared) return null;
  const node = document.querySelector(declared.selector);
  if (!node) return null;
  let json = null;
  try { json = JSON.parse(node.textContent || ''); } catch (err) { return null; }
  const queue = [json];
  let hierarchy = null;
  for (let seen = 0; queue.length && seen < 200000 && !hierarchy; seen += 1) {
    const value = queue.shift();
    if (!value || typeof value !== 'object') continue;
    if (Array.isArray(value[declared.key])) { hierarchy = value[declared.key]; break; }
    Object.keys(value).forEach((k) => { if (value[k] && typeof value[k] === 'object') queue.push(value[k]); });
  }
  if (!hierarchy) return null;
  let chosenItem = '';
  try { chosenItem = declared.chosenItemParam ? (new URL(location.href).searchParams.get(declared.chosenItemParam) || '') : ''; } catch (err) { chosenItem = ''; }
  const idMatch = declared.pageIdPattern ? new RegExp(declared.pageIdPattern).exec(location.pathname) : null;
  return { hierarchy, chosenItem, pageItem: idMatch ? idMatch[1] : '' };
}

/**
 * The listing's sizes and stock, for the garment the gate named.
 *
 * @param {{garment?:string|null, refused?:object|null}} gate - pageGateAnswer() with the flag on
 * @returns {object} src/sizeLabelReader.js garmentSizeRead()'s shape, or {read:false, garment, reason}
 */
function readGarmentSizesForPage(gate) {
  const garment = gate && gate.garment ? gate.garment : null;
  if (!gate || gate.refused) {
    return { read: false, garment: null, refused: gate && gate.refused ? gate.refused.reason : null, reason: 'the page gate refuses this listing' };
  }
  if (garment === 'bra') return { read: false, garment, reason: "a bra: its sizes are read by the bra readers" };
  if (typeof garmentSizeRead !== 'function' || typeof GARMENT_SIZE_GARMENTS === 'undefined' || !GARMENT_SIZE_GARMENTS.includes(garment)) {
    return { read: false, garment, reason: 'not a swim or underwear listing' };
  }
  try {
    const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
    // 1. Linked separates: each piece of a collection page, on its own.
    if (hostConfig && hostConfig.retailerProductData === 'tjx') {
      const linked = readTjxCollectionPieces(hostConfig);
      if (linked) {
        const sized = linked.groups.filter((g) => g.piece !== 'cover_up');
        return garmentSizeRead({
          garment, source: 'TJX TJXdata.productData SKUs, each piece of the collection in its own colour on screen',
          stockRead: true, setShape: 'linked_separates', colour: null,
          groups: sized.map((g) => ({ piece: g.piece, name: g.name, options: g.options })),
          reason: sized.length ? null : 'every piece of the collection is a cover-up',
        });
      }
    }
    // 2. The store's own product data, for the colour on screen (Macy's, Nordstrom, TJ Maxx, Marshalls, Aerie,
    //    Walmart): every size it makes in that colour, sold out where the data says it isn't available.
    const retailer = readRetailerSizeOptionsForPage({ garment: true });
    if (retailer.ok) {
      return garmentSizeRead({ garment, source: retailer.source, colour: retailer.colour || null, stockRead: retailer.stockUnread !== true, groups: [{ piece: 'whole', options: retailer.options }] });
    }
    // 3. A Shopify product's own options (each named, a set's two size pickers included), with each size's stock
    //    from its variants' offers.
    const shopify = readShopifyOptionPieces();
    if (shopify) {
      return garmentSizeRead({
        garment, source: "the Shopify product's own options, its variants and their JSON-LD offers",
        colour: shopify.colour, stockRead: true, groups: shopify.groups, setShape: shopify.groups.length > 1 ? 'two_pickers' : null,
      });
    }
    // 4. The page's drawn size buttons: where the listing's own data names its sizes (a Shopify product's variants,
    //    its JSON-LD; readListingSizeLabels()), only the picker holding those, never a recommended product's.
    let ownLabels = [];
    try { ownLabels = readListingSizeLabels(); } catch (err) { ownLabels = []; }
    // Phase 531 (the store sweep's cause 6): only those that read as sizes (ThirdLove's variants name a colour there).
    if (typeof listingOwnGarmentSizes === 'function') ownLabels = listingOwnGarmentSizes(ownLabels, garment);
    const candidates = readSizeSelectorCandidates({ garment: true });
    let picked = pickGarmentSizeClusters(candidates, garment, ownLabels);
    // Phase 514: where those name none and several pickers are drawn, the Shopify product's own variant titles
    // (readListingMetaSizeLabels(), the bra card's Phase 311 read of this product's variants and nothing else's) say
    // which picker is the listing's. ViX's cheeky bottom draws its own XS to XL beside a recommended bottom's S to XL,
    // and carries no JSON-LD variants and no size radios (read live 2026-11-21); its variants are "Cheeky / XS" to
    // "Cheeky / XL". Only asked where the page was otherwise unread, so no page read before reads otherwise.
    if (!picked.ok && !ownLabels.length && typeof readListingMetaSizeLabels === 'function') {
      let metaLabels = [];
      try { metaLabels = readListingMetaSizeLabels(); } catch (err) { metaLabels = []; }
      if (metaLabels.length) {
        const again = pickGarmentSizeClusters(candidates, garment, metaLabels);
        if (again.ok) picked = again;
      }
    }
    // 5. Phase 514: a listing sold in one size only, which draws no picker: its product's own variant titles
    //    (src/sizeLabelReader.js oneSizeOfVariantTitles()). The page states no stock here, so none is claimed.
    if (!picked.ok && typeof oneSizeOfVariantTitles === 'function' && typeof readShopifyProductMeta === 'function') {
      const meta = /\/products\//.test(location.pathname) ? readShopifyProductMeta() : null;
      const one = meta ? oneSizeOfVariantTitles(meta.product.variants.map((v) => String((v && v.public_title) || '')), garment) : null;
      if (one) {
        return garmentSizeRead({
          garment, source: "the Shopify product's own variant titles: one size, no picker drawn", stockRead: false,
          groups: [{ piece: 'whole', options: [{ label: one }] }],
        });
      }
    }
    // 6. Phase 538 (the store sweep's Stage 2b, fix 5): a page that draws no size picker at load, on a host that names its
    //    items in its page data (siteAdapters.js madePairsJson: Target's __NEXT_DATA__ variation_hierarchy), the sizes its
    //    own tree names (src/sizeLabelReader.js variationTreeSizes()). Target's phone page draws its chips only behind a
    //    "Size" tap, so its Auden, Hanes and Shade & Shore listings read no sizes. The tree states no stock: none claimed.
    if (!picked.ok && typeof variationTreeSizes === 'function') {
      const tree = readPageVariationTree(hostConfig);
      const labels = tree ? variationTreeSizes(tree.hierarchy, { chosenItem: tree.chosenItem, pageItem: tree.pageItem }) : null;
      if (labels && labels.length) {
        return garmentSizeRead({
          garment, source: "the page's own variation tree (no size buttons drawn)", stockRead: false,
          groups: [{ piece: 'whole', options: labels.map((label) => ({ label })) }],
        });
      }
    }
    if (!picked.ok) return { read: false, garment, reason: picked.reason };
    // A page that marks no size sold out states no stock: each size's stock is unknown (null), never "in stock".
    const marks = picked.groups.some((g) => g.options.some((o) => o.disabled === true));
    return garmentSizeRead({
      garment,
      source: `the page's drawn size buttons${marks ? ', sold-out marks read' : ', no sold-out mark on the page'}`,
      stockRead: marks || !!(hostConfig && hostConfig.listsOnlySizesLeft),
      groups: picked.groups,
    });
  } catch (err) {
    return { read: false, garment, reason: `crashed (${err && err.name})` };
  }
}

/**
 * Phase 220: this listing's own sizes, from the two structured places a
 * product page names them, for src/styleClassifier.js readListingSizeScope().
 *
 * - The JSON-LD ProductGroup's variant `size`, read by the function above.
 *   Bare Necessities' U Plunge Bra, read live on 2026-09-14: 2 to 7.
 * - Radio inputs named for the Size option: "Size" on lovenood.com, "Size-2"
 *   on fashionforms.com, "<handle>-Size" on Bare Necessities, all read on
 *   2026-09-14. Bare Necessities' recommended products carry radios under
 *   their own handles, so only this page's handle counts there.
 *
 * - Phase 358: on a host that declares it (siteAdapters.js
 *   `listingSizeLabelsJson`), the sizes the product's own JSON names, read by
 *   readDeclaredListingSizeLabels() below. CUUP's wireless bras.
 *
 * Deliberately NOT the generic button clusters: pagination, star filters and
 * carousel dots look like sizes there. Another product's radios under the same
 * name can only add labels, and one band/cup label among them makes
 * readListingSizeScope() return null, which changes nothing.
 *
 * @param {{pathname:string, search:string}} [loc]
 * @returns {string[]}
 */
function readListingSizeLabels(loc) {
  const where = loc || location;
  const labels = [];
  const listing = readListingVariants(where);
  if (listing) listing.variants.forEach((variant) => { if (variant.size) labels.push(variant.size); });
  const handle = safeDecodeURIComponent((where.pathname || '').split('/').filter(Boolean).pop() || '').toLowerCase();
  document.querySelectorAll('input[type="radio"]').forEach((radio) => {
    // Phase 423: not a reviews panel's filter (Vuori's phone page names its
    // reviews' size filter "size"), nor another product's block.
    if (isInShopperReview(radio) || isInOtherProductBlock(radio)) return;
    // Trimmed: Fashion Forms' rendered name is "Size-2" plus a newline.
    const name = (radio.name || '').trim().toLowerCase();
    if ((/^size(-\d+)?$/.test(name) || (handle && name === `${handle}-size`)) && radio.value) labels.push(radio.value);
  });
  readDeclaredListingSizeLabels().forEach((label) => labels.push(label));
  return labels;
}

/**
 * Phase 426: the listing's fit options that print the cups each is made for:
 * Kindred Bravely's fit row, radios labelled "Regular (B-D)", "Busty (E-H)" and
 * "Super Busty (I-K)" beside its XS to 3X; Hotmilk's fit button "Regular (A–DD
 * Cup)" (pressed, the listing's own) beside a link "Busty (DDD–I Cup)" to the
 * other listing of the same bra (both read live 2026-10-12). Their text is
 * longer than the size harvest's cut, and they are not sizes: each names a cup
 * range, which the popup checks her cup against. Read as printed, never
 * clicked; a link is marked, since it leads to another listing. Not in a
 * shopper's review or another product's block.
 *
 * @returns {Array<{label:string, fit:string, cupRange:string[], link:boolean, selected:boolean}>}
 */
function readFitOptions() {
  if (typeof fitOptionOf !== 'function') return [];
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const out = [];
  const seen = new Set();
  document.querySelectorAll('button, [role="radio"], label, a[href]').forEach((el) => {
    if (!isVisible(el) || isInShopperReview(el) || isInOtherProductBlock(el, siteConfig)) return;
    const text = readVisibleText(el).replace(/\s+/g, ' ');
    if (!text || text.length > 40) return;
    const fit = fitOptionOf(text);
    if (!fit) return;
    const key = text.toUpperCase();
    if (seen.has(key)) return;
    seen.add(key);
    const control = el.tagName === 'LABEL' ? el.control : null;
    const selected = el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true'
      || el.getAttribute('aria-selected') === 'true' || !!(control && control.checked);
    out.push({ label: text, fit: fit.fit, cupRange: fit.cupRange, link: el.tagName === 'A', selected });
  });
  return out;
}

/**
 * Phase 426: each fit's letters and their stock, from the listing's one JSON-LD
 * ProductGroup, whose variants Kindred Bravely names "<product> | <colour>
 * <fit> / <letter>" ("... | Sage Busty (E-H) / M"), each with its own
 * availability (read live 2026-10-12). The page's size radios show one fit's
 * stock at a time and none is chosen at load, so this is where her own fit's
 * stock is read, without a click. Keyed by the fit option's label; a fit no
 * variant names is left out. {} where there is no such group.
 *
 * @param {string[]} fitLabels
 * @param {object|null} aliases
 * @returns {Object<string, {offered:string[], available:string[]}>}
 */
function readFitLetterStock(fitLabels, aliases) {
  const out = {};
  if (!Array.isArray(fitLabels) || !fitLabels.length || typeof parseAlphaSizeToken !== 'function') return out;
  let group = null;
  try {
    const groups = [];
    const visit = (value) => {
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value.hasVariant)) groups.push(value);
      if (Array.isArray(value['@graph'])) value['@graph'].forEach(visit);
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((node) => {
      try { visit(JSON.parse(node.textContent)); } catch (err) { /* not JSON */ }
    });
    group = groups.length === 1 ? groups[0] : null;
  } catch (err) {
    group = null;
  }
  if (!group) return out;
  group.hasVariant.forEach((variant) => {
    const name = String((variant && variant.name) || '').replace(/\s+/g, ' ').trim();
    const fitLabel = fitLabels.find((label) => new RegExp(`(^|\\s)${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*/\\s*[^/]+$`, 'i').test(name));
    if (!fitLabel) return;
    const letter = parseAlphaSizeToken(name.slice(name.lastIndexOf('/') + 1).trim(), aliases);
    if (!letter) return;
    const available = _schemaAvailability(variant.offers);
    if (!out[fitLabel]) out[fitLabel] = { offered: [], available: [] };
    if (!out[fitLabel].offered.includes(letter)) out[fitLabel].offered.push(letter);
    if (available === true && !out[fitLabel].available.includes(letter)) out[fitLabel].available.push(letter);
  });
  return out;
}

/**
 * Phase 358: the sizes a listing really sells, where the page's band and cup
 * rows are only a way of choosing one, on a host that declares where its
 * product JSON names them (siteAdapters.js `listingSizeLabelsJson`).
 *
 * Read live 2026-09-23 on CUUP's The Wireless Plunge - Mesh (1088077). The page
 * shows Band 30 to 42 and Cup A to G, and choosing 32 and F prints "Your Size:
 * SF-G": the rows are CUUP's own size finder, in CUUP's own band, and what is
 * sold is 18 letter sizes crossed with a cup group (XSA-C to 1XF-G). The
 * product JSON the page carries in `input[name="optimizedBase"]` says so
 * itself, `isSizeSelectorPDP: true`, and maps every colour, band and cup to
 * the size it sells (`sizeSelectorAllAttributesKeyData`). Only the sizes are
 * read here. The mapping is CUUP's band and cup, not this project's, and
 * stays unwired (brands.json cuup, Phase 355).
 *
 * Nothing unless exactly one holder parses and its flag is true, so a wired
 * CUUP bra (`isSizeSelectorPDP: false`, real band and cup options) reads
 * nothing here.
 *
 * @returns {string[]}
 */
function readDeclaredListingSizeLabels() {
  const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
  const fromSelect = readDeclaredListingSizeSelect(hostConfig && hostConfig.listingSizeLabelsSelect);
  if (fromSelect.length) return fromSelect;
  const declared = hostConfig && hostConfig.listingSizeLabelsJson;
  if (!declared) return [];
  const holders = document.querySelectorAll(declared.selector);
  if (holders.length !== 1) return [];
  let data = null;
  try { data = JSON.parse(holders[0].value || holders[0].textContent || ''); } catch (err) { return []; }
  if (!data || typeof data !== 'object' || data[declared.onlyWhen] !== true) return [];
  const records = data[declared.records];
  if (!records || typeof records !== 'object') return [];
  const labels = [];
  Object.values(records).forEach((record) => {
    const size = record && typeof record[declared.field] === 'string' ? record[declared.field].trim() : '';
    if (size && !labels.includes(size)) labels.push(size);
  });
  return labels;
}

/**
 * Phase 372: the sizes a listing sells, from the one <select> a host declares
 * as its size field (siteAdapters.js `listingSizeLabelsSelect`), named by the
 * field label beside it, where the select names itself nothing the size
 * harvest can read.
 *
 * Read live 2026-09-27 on Medela's own store (breastfeedingsupply.com,
 * nopCommerce): each product's size is `select#product_attribute_41` (the
 * number differs by product) whose first option is "Please select", beside a
 * <dt> reading "Sizes"; its colour is another such select beside "Color". So
 * the harvest, which reads a select only when its own name says size, read no
 * size, and a listing sold Small to Extra Extra Large was answered 36C. The
 * page shows stock only after a size is chosen, so only the labels are read
 * here, for the listing's size scope: no option is read as in stock or sold
 * out, and the card says availability is not tracked, as it did.
 *
 * Nothing unless exactly one declared select's field label matches, and it
 * offers two sizes or more past its placeholder.
 *
 * @param {{selector:string, fieldLabel:string, placeholderValue:string}|undefined} declared
 * @returns {string[]}
 */
function readDeclaredListingSizeSelect(declared) {
  if (!declared || !declared.selector) return [];
  const labelPattern = new RegExp(declared.fieldLabel || '^sizes?$', 'i');
  const selects = Array.from(document.querySelectorAll(declared.selector)).filter((select) => {
    const field = select.closest('dd');
    const term = field && field.previousElementSibling;
    return !!term && term.tagName === 'DT' && labelPattern.test((term.textContent || '').replace(/\*/g, '').trim());
  });
  if (selects.length !== 1) return [];
  const labels = [];
  Array.from(selects[0].options).forEach((option) => {
    const value = option.getAttribute('value');
    const text = (option.textContent || '').trim();
    if (!text || value === '' || value === (declared.placeholderValue || '0')) return;
    if (!labels.includes(text)) labels.push(text);
  });
  return labels.length >= 2 ? labels : [];
}

/**
 * Phase 311: this listing's own sizes from the variant titles in Shopify's
 * `meta` script, which name this product's variants and nothing else's, on
 * a /products/ path. content.js reads these only where readListingSizeLabels()
 * above and the letter-size selector both gave nothing, so a listing that was
 * read before is read exactly as before.
 *
 * Read live 2026-09-21 on every Bluebella US listing sold in letter sizes: no
 * JSON-LD, no size radio, and a picker of plain divs, so no size was read and
 * the Tanya Open Longline Bra, sold XS to XL, was answered 32D as if it were
 * sold in band and cup. Its meta titles are "Black / XS" to "Black / XL".
 *
 * A title is one value per option, colour included, so an option position
 * whose value is the same on every variant is dropped: Bluebella sells one
 * colour per listing, and "Black" is not a size. One variant says nothing
 * about which position is the size, so it gives every part.
 *
 * Phase 319: and where two or more positions vary, a position none of whose
 * values could be a size (src/styleClassifier.js looksLikeSizeOptionValue())
 * is dropped too. Phase 311 kept every varying position, so a listing sold in
 * several colours read its colours as sizes and was scoped as nothing. Read
 * live 2026-09-21, that was the whole of the letter-size defect at Knix and
 * Momcozy and most of it at Evelyn & Bobbie: from "Royal Reverie / XS" on,
 * Knix's Revolution Scoop Bra read "Royal Reverie", "Cheetah Print" and seven
 * more colours beside its sizes, and the bra was answered 32D. If
 * no position could be a size, every varying one is kept, as before.
 *
 * @param {{pathname:string}} [loc]
 * @returns {string[]}
 */
function readListingMetaSizeLabels(loc) {
  const where = loc || location;
  if (!/\/products\//.test(where.pathname || '')) return [];
  const meta = readShopifyProductMeta();
  if (!meta) return [];
  const rows = meta.product.variants.map((variant) => String((variant && variant.public_title) || '').split(' / ').map((part) => part.trim()));
  const width = Math.max(0, ...rows.map((row) => row.length));
  const positions = [];
  for (let i = 0; i < width; i += 1) {
    const values = rows.map((row) => row[i] || '');
    if (rows.length > 1 && new Set(values).size === 1) continue;
    positions.push(values);
  }
  const sizePositions = (rows.length > 1 && positions.length > 1 && typeof looksLikeSizeOptionValue === 'function')
    ? positions.filter((values) => values.some(looksLikeSizeOptionValue))
    : [];
  const labels = [];
  (sizePositions.length ? sizePositions : positions)
    .forEach((values) => values.forEach((value) => { if (value) labels.push(value); }));
  return labels;
}

/**
 * Phase 311: Shopify's analytics `meta` object for the product on screen, or
 * null. Every classic Shopify theme prints it, for this product and nothing
 * else (Phase 307, which reads its variant titles for the page gate).
 *
 * @returns {{product:{variants:Array<{public_title:string}>}, page:object}|null}
 */
function readShopifyProductMeta() {
  let meta = null;
  try {
    const metaScript = Array.from(document.querySelectorAll('script:not([src])'))
      .find((script) => (script.textContent || '').indexOf('var meta = {"product"') !== -1);
    const found = metaScript && metaScript.textContent.match(/var meta = (\{.*?\});\s*(?:\n|for\b)/s);
    meta = found ? JSON.parse(found[1]) : null;
  } catch (err) {
    // An unreadable meta script is read as no meta.
  }
  return (meta && meta.page && meta.page.pageType === 'product' && meta.product && Array.isArray(meta.product.variants))
    ? meta : null;
}

/**
 * Phase 260: for a brand whose brands.json entry declares
 * listing_brand_size_chart, a listing sold in bare numbers, and its own
 * "Brand Size" chart. Null unless the brand declares it, no band/cup grid
 * was read, readListingSizeScope() did not already place the listing, and
 * the page's size buttons are all two-digit numbers
 * (sizeDataExtractor.js readNumberedSizeLabels()).
 *
 * The chart is read from every <table> whose first header cell is "Brand
 * Size", VISIBLE OR NOT, unlike readChartCandidates(). On Amazon the chart
 * lives in the size-chart popover (table#fit-sizechartv2-0-table-0), which
 * is in the DOM from page load but hidden until the shopper opens it: read
 * live 2026-09-19 on all eight numbered Fruit of the Loom listings, it
 * measured zero width on every one. The visibility rule exists to skip an
 * inactive brand-line tab (Victoria's Secret); here the header is the scope,
 * and only this brand's pages are read this way.
 *
 * A null chart is kept, not dropped: the listing is still sold in the
 * brand's numbers, and styleAdjustment.js then says the chart couldn't be
 * read rather than showing a band/cup size as if it were one of them.
 *
 * @returns {{soldLabels:string[], chart:({brandSizes:string[], byBandCup:object, tablesRead:number}|null)}|null}
 */
function readListingBrandSizing(brandEntry, selectorClusters, bandCupGridFound, listingSizeScopeFound) {
  if (!brandEntry || !brandEntry.listing_brand_size_chart || bandCupGridFound || listingSizeScopeFound) return null;
  if (typeof readNumberedSizeLabels !== 'function' || typeof readBrandSizeChart !== 'function') return null;
  const soldLabels = readNumberedSizeLabels(selectorClusters);
  if (!soldLabels) return null;
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const tables = Array.from(document.querySelectorAll('table'))
    .map((table) => Array.from(table.querySelectorAll('tr')).map((tr) =>
      // Phase 407: without the unit Amazon's phone page prints twice and hides (chartRowCells()).
      chartRowCells(tr.querySelectorAll('th,td'), siteConfig).map((cell) => (cell.textContent || '').trim().replace(/\s+/g, ' '))))
    .filter((rows) => rows.length && rows[0] && /^brand\s*size$/i.test(rows[0][0] || ''));
  return { soldLabels, chart: readBrandSizeChart(tables) };
}

/**
 * Phase 205: the buttons of a store's own letter toggle, as
 * {name, active} pairs, on a host whose siteAdapters.js entry declares a
 * sizeSystemToggle; null on every other host. Only visible buttons are read.
 * Deciding what they mean is src/cupDisplay.js readerEntryForSizeToggle()'s job.
 *
 * Phase 210: or a native <select>, declared by selectSelector, whose options are
 * the states (Honeylove's Sizing menu, US UK EU FR IT AU RU JP). Each option is
 * one {name: its value, active: selected} pair. Only a visible select offering
 * every declared state is read, so a sort or quantity select never is. Where two
 * such selects are visible, a state counts as showing if either shows it, so
 * two that disagree give two states showing, which is refused.
 *
 * @returns {Array<{name:string, active:boolean}>|null}
 */
function readSizeSystemToggleButtons() {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const toggle = siteConfig && siteConfig.sizeSystemToggle;
  if (toggle && toggle.selectSelector) {
    const names = Object.keys(toggle.states || {});
    const showing = new Map();
    Array.from(document.querySelectorAll(toggle.selectSelector))
      .filter(isVisible)
      .filter((select) => names.length > 0 && names.every((name) => Array.from(select.options).some((option) => option.value === name)))
      .forEach((select) => Array.from(select.options).forEach((option) => {
        showing.set(option.value, !!(showing.get(option.value) || option.selected));
      }));
    return Array.from(showing, ([name, active]) => ({ name, active }));
  }
  if (!toggle || !toggle.buttonSelector) return null;
  // Phase 341: a control whose own visible text is its name, declared by
  // nameFromText. The three Wacoal Europe storefronts label theirs with a
  // <span>US</span> / <span>UK</span> and no attribute to read.
  const nameOf = (el) => (toggle.nameFromText
    ? (el.textContent || '')
    : (el.getAttribute(toggle.nameAttribute) || '')).trim();
  const buttons = Array.from(document.querySelectorAll(toggle.buttonSelector))
    .filter(isVisible)
    .map((el) => ({
      name: nameOf(el),
      active: !!(el.classList && el.classList.contains(toggle.showingClass)),
    }));
  // Phase 341: one page can carry the same toggle more than once, and copies
  // that agree are one state, not several. A Freya listing page prints four of
  // them, one per size facet, all moving together; readerEntryForSizeToggle()
  // refuses anything but exactly one state showing, so without this every
  // listing page on those stores would lose its stock check.
  //
  // This is the rule the <select> branch above already applies, for the same
  // reason and with the same consequence: a state counts as showing if any
  // copy shows it, so copies that genuinely DISAGREE still give two states
  // showing and are still refused.
  const merged = new Map();
  buttons.forEach((b) => merged.set(b.name, !!(merged.get(b.name) || b.active)));
  return Array.from(merged, ([name, active]) => ({ name, active }));
}

/**
 * Fix 2/6: harvests raw chart candidates for sizeDataExtractor.js to
 * interpret. Tier 2 uses siteAdapters.js's selectors (verified for
 * this hostname); Tier 3 falls back to generic heading/table-header
 * pattern matching on ANY unconfigured domain. Only currently-visible
 * tables are considered — on a page like Victoria's Secret's, that
 * alone is what keeps this from reading an inactive brand-line tab's
 * hidden table, without this file needing to know what a "tab" is.
 *
 * @returns {{tier2Candidates:Array|null, tier3Candidates:Array|null}}
 */
/**
 * Phase 21 Part 2: some retailers' size charts don't exist in the DOM
 * until a trigger is pressed (Victoria's Secret's own modal is the
 * live-verified example: zero <table> elements anywhere on a freshly
 * loaded product page). readChartCandidates() below is a passive
 * querySelector, so without this step it can only ever find charts that
 * are already rendered — which is why VS's Tier-2 path silently found
 * nothing on every normal page load.
 *
 * Deliberately kept as its own step rather than folded into
 * readChartCandidates(): opening is async and has a real, visible side
 * effect on the page, while reading is synchronous and side-effect
 * free. Keeping them separate also leaves readChartCandidates()'s
 * signature (and its existing tests) untouched.
 *
 * @returns {Promise<boolean>} true if this code opened a modal that the caller should dismiss afterwards
 */
/**
 * The container that actually holds this site's chart tables.
 *
 * Live-proven bug (Victoria's Secret, captured directly against the
 * real page this phase): the old code used document.querySelector(),
 * which returns the FIRST match. VS's page carries TWO elements
 * matching its configured selector. The first is an empty
 * `fabric-dialog-container` shell that exists before the size chart is
 * ever opened and holds zero tables; the second, created when the modal
 * opens, holds all 80 of them.
 *
 * Scoping to the first match therefore found nothing, which broke two
 * things at once: the trigger's readiness predicate never fired, so it
 * spent its entire retry budget (three attempts of four seconds plus
 * backoff, which is the 12.75s of the reported 12,836ms extraction),
 * and the Tier 2 harvest came back empty, dropping this fully
 * configured retailer through to the generic Tier 3 scan as if it had
 * no configuration at all.
 *
 * Selecting by CONTENT rather than document order also means the next
 * class rename on that site cannot resurrect this: any container the
 * selector matches is fine as long as it is the one with the chart in
 * it.
 *
 * @returns {{container:Element, tables:Element[]}|null}
 */
function findChartContainerWithTables(siteConfig) {
  if (!siteConfig || !siteConfig.chartContainerSelector) return null;
  const tableSelector = siteConfig.chartTableSelector || 'table';
  let best = null;
  document.querySelectorAll(siteConfig.chartContainerSelector).forEach((container) => {
    const tables = Array.from(container.querySelectorAll(tableSelector)).filter(isVisible);
    if (tables.length && (!best || tables.length > best.tables.length)) {
      best = { container, tables };
    }
  });
  return best;
}

/**
 * The line/brand label for the chart tables currently on screen.
 *
 * Live-proven bug (same capture): the old labelForTable() walked UP
 * from each table calling closest('[role="tab"][aria-label]'), but a
 * tab control is never an ancestor of the panel it controls. It is a
 * sibling. So every candidate came back unlabeled, and the sub-chart
 * matcher then had nothing to match a product line against, which is
 * why it reported "none could be confidently matched" even once the
 * tables had been found.
 *
 * The real structure, verified live: the brand toggle is two
 * [role="tab"][aria-label] buttons ("Victoria's Secret" / "Pink") with
 * aria-selected, and only the SELECTED line's tables are visible. So
 * the currently-selected tab's label is the correct label for every
 * visible table, with no tree walking needed.
 */
function currentChartLineLabel(siteConfig) {
  if (!siteConfig || !siteConfig.brandTabSelector) return null;
  const tabs = Array.from(document.querySelectorAll(siteConfig.brandTabSelector));
  if (!tabs.length) return null;
  const selected = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true');
  // With no explicit selection, a single available tab is unambiguous;
  // several with none selected is genuinely unknown, so say nothing
  // rather than guess a line.
  const chosen = selected || (tabs.length === 1 ? tabs[0] : null);
  return chosen ? chosen.getAttribute('aria-label') : null;
}

async function openChartTriggerIfConfigured() {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  if (!siteConfig || !siteConfig.chartTriggerSelector) return false;
  if (typeof triggerAndAwaitContent === 'undefined') return false;

  const result = await triggerAndAwaitContent({
    doc: document,
    root: document.body,
    triggerSelector: siteConfig.chartTriggerSelector,
    // Phase 22 Fix 1: watch the chart's own container, not the whole
    // body — a scrolling page mutates constantly, and every one of
    // those callbacks used to be treated as "maybe the chart arrived".
    observeSelector: siteConfig.chartContainerSelector,
    // Ready means "the tables this site's own config points at are
    // present and visible" — the same thing readChartCandidates() is
    // about to look for, so we never read a modal that opened empty.
    isReady: () => {
      const found = findChartContainerWithTables(siteConfig);
      return found ? found.tables : null;
    },
    label: 'size chart modal',
    onReport: (line) => console.info(line),
    // Phase 381 (P22): never past the answer's deadline.
    ...(answerDeadlineAt !== null ? { deadlineAt: answerDeadlineAt } : {}),
  });

  // Phase 22 Fix 1: report whether WE PRESSED the trigger, not whether
  // the read succeeded — pressing is what obliges us to put the page
  // back, and a failed read leaves the modal open just as visibly as a
  // successful one.
  return result.attempts > 0;
}

function readChartCandidates() {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;

  function tableToRows(table) {
    return Array.from(table.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th,td')).map((cell) => cell.textContent.trim())
    );
  }

  // A table qualifies as a real size chart if its header row's cells
  // match the pattern this project has actually verified live
  // ("US | Alpha Sizes") OR the generic header-keyword heuristic below
  // — kept separate so Tier 2's site-specific selector scoping and
  // Tier 3's fully generic fallback don't share an assumption neither
  // one actually needs.
  function hasBandCupHeader(rows) {
    if (!rows.length) return false;
    return rows[0].some((cell) => /band|bust|cup|size/i.test(cell));
  }

  let tier2Candidates = null;
  if (siteConfig) {
    const found = findChartContainerWithTables(siteConfig);
    if (found) {
      // One label for every visible table: only the selected line's
      // tables are on screen, so they all belong to it. See
      // currentChartLineLabel() for why the previous per-table ancestor
      // walk could never have worked.
      const lineLabel = currentChartLineLabel(siteConfig);
      tier2Candidates = found.tables.map((table) => ({ label: lineLabel, rows: tableToRows(table) }));
    }
  }

  let tier3Candidates = null;
  if (!tier2Candidates || !tier2Candidates.length) {
    // Generic, retailer-agnostic heuristic for any unconfigured domain:
    // a visible table whose header row mentions band/bust/cup/size. Not
    // scoped to pages with a "size chart/guide" heading — some
    // retailers' charts have no such heading at all.
    const genericTables = Array.from(document.querySelectorAll('table'))
      .filter(isVisible)
      .filter((table) => hasBandCupHeader(tableToRows(table)));
    if (genericTables.length) {
      tier3Candidates = genericTables.map((table) => ({ label: null, rows: tableToRows(table) }));
    }
  }

  return { tier2Candidates, tier3Candidates };
}

/**
 * Phase 407: a size-chart row's cells, without the cells of a unit the chart
 * prints twice and hides. A host declares it (siteAdapters.js
 * `chartUnitCells`: the class of its default unit's cells, the class of the
 * other unit's, and the control that is checked once the other unit is chosen);
 * Amazon's phone page is the one that does. Every other host's rows are as
 * they were.
 *
 * @param {Iterable<Element>} rowCells - the row's cells, as the caller reads them
 * @param {object|null} siteConfig - SITE_ADAPTERS[location.hostname]
 * @returns {Element[]}
 */
function chartRowCells(rowCells, siteConfig) {
  const cells = Array.from(rowCells || []);
  const units = siteConfig && siteConfig.chartUnitCells;
  if (!units) return cells;
  const hidden = document.querySelector(units.altChosen) ? units.def : units.alt;
  return cells.filter((cell) => !(cell.classList && cell.classList.contains(hidden)));
}

/**
 * Phase 369: a table cell's text as its lines read, with a space where a line
 * or block ends. textContent runs "32A<br>32B" together as "32A32B".
 */
function pageChartCellText(node) {
  let out = '';
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) { out += child.data; return; }
    if (child.nodeType !== 1) return;
    const tag = child.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') return;
    if (tag === 'BR') { out += ' '; return; }
    const inner = pageChartCellText(child);
    out += /^(P|DIV|LI|UL|OL|H[1-6]|SECTION)$/.test(tag) ? ` ${inner} ` : inner;
  });
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Phase 369: the words a size-chart table is titled with: its caption, or the
 * nearest heading before it in its own container (Amazon's popover prints "US
 * REGULAR BODY MEASUREMENT" above its table). Recorded with the chart, and read
 * for a unit ("in cm") the table itself does not print.
 */
function pageChartHeading(table) {
  const short = (el) => {
    const t = el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
    return t && t.length <= 120 ? t : '';
  };
  if (table.caption && short(table.caption)) return short(table.caption);
  let node = table;
  for (let depth = 0; node && depth < 5; depth += 1) {
    let sibling = node.previousElementSibling;
    for (let n = 0; sibling && n < 4; n += 1) {
      if (/^H[1-6]$/.test(sibling.tagName) || /title|heading|caption/i.test(sibling.className || '')) {
        const t = short(sibling);
        if (t) return t;
      }
      const inner = sibling.querySelector && sibling.querySelector('h1,h2,h3,h4,h5,h6');
      if (inner && short(inner)) return short(inner);
      sibling = sibling.previousElementSibling;
    }
    node = node.parentElement;
  }
  return null;
}

// Phase 369: how many size-chart tables a page's charts are read from. A size
// guide prints a handful (a tab per unit, a table per line); a page with more
// is a comparison grid or a catalogue, not one listing's chart.
const PAGE_SIZE_CHART_LIMIT = SIZING_CONSTANTS.PAGE_SIZE_CHART_LIMIT;

/**
 * Phase 369, Part 1: every size-chart table on the page, read by
 * src/listingSizeChart.js, on screen or not.
 *
 * The generic scan above (readChartCandidates()) reads only VISIBLE tables, and
 * only as a band/cup-to-letter table. A listing's own chart usually sits in a
 * size-guide modal or drawer that is already in the page but closed: Amazon's
 * "Size Chart" popover is served in every listing's page, hidden, and so are
 * most stores' size-guide drawers and size-chart apps' modals. Nothing is
 * clicked or fetched here; a chart that only arrives on a click is not read.
 *
 * Returns each table that reads as a size chart, with where it came from:
 * `listingOwn` marks Amazon's popover, which the page ties to this listing.
 * Which of them is THIS listing's chart, and what it is for, is decided once
 * the listing's own sizes are read (buildProductPayload(), chooseListingChart()).
 *
 * @returns {Array<{chart:object, heading:(string|null), source:string, listingOwn:boolean, visible:boolean}>}
 */
function readPageSizeChartTables() {
  if (typeof readChartGrid !== 'function' || typeof expandSpans !== 'function') return [];
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const out = [];
  const tables = Array.from(document.querySelectorAll('table'));
  for (const table of tables) {
    if (out.length >= PAGE_SIZE_CHART_LIMIT) break;
    if (table.querySelector('table')) continue; // a layout table around the real one
    const trs = Array.from(table.rows || []);
    if (trs.length < SIZING_CONSTANTS.PAGE_CHART_MIN_ROWS || trs.length > SIZING_CONSTANTS.PAGE_CHART_MAX_ROWS) continue;
    if (!/bust|chest|rib|band|cup|size|under/i.test(table.textContent || '')) continue;
    // Phase 407: chartRowCells(), not every cell (Amazon's phone page's hidden unit).
    const rows = trs.map((tr) => chartRowCells(tr.cells, siteConfig).map((cell) => ({ text: pageChartCellText(cell), rowspan: cell.rowSpan, colspan: cell.colSpan })));
    const heading = pageChartHeading(table);
    // Phase 407: and #sizeChart_feature_div, where Amazon's PHONE page keeps the
    // same chart, in its "Size guide" card rather than a popover (OEAK's Jelly
    // Bra, dp/B0DZ6DVL76, read 2026-10-09 in WebKit as an iPhone). None of the
    // 67 computer pages in the retailer benchmark has that element.
    const amazonPopover = !!table.closest('#sizeChartV2Data_feature_div, #a-popover-sizeGuide, .fit-sizechartv2-popover-content, #sizeChart_feature_div');
    const source = amazonPopover ? 'amazon-size-chart' : 'page-table';
    // Phase 426: the host's own cup letters for its grids, where it declares
    // them (siteAdapters.js `pageChartCupLetters`, Cake Maternity).
    const cupLetters = siteConfig && siteConfig.pageChartCupLetters ? siteConfig.pageChartCupLetters : null;
    const chart = readChartGrid(expandSpans(rows), cupLetters ? { heading, source, cupLetters } : { heading, source });
    if (!chart.ok) continue;
    out.push({ chart, heading, source, listingOwn: amazonPopover, visible: isVisible(table) });
  }
  return out;
}

/**
 * Phase 523 (UX-7, A; Dan's decision of 2026-11-26): every size-chart grid on a swim or underwear listing's page, read by
 * src/listingSizeChart.js readGarmentChartGrid(), on screen or not. A size guide's modal or drawer that is already in the
 * page counts; nothing is clicked or fetched, no picture is read, and a grid in another product's block (a cross-sell,
 * a size calculator: isInOtherProductBlock()) is never read. Two shapes: a table, and a grid of rows and cells drawn
 * without one (Blush's size guide: a "table" of divs, a row per size line, read live 2026-11-26).
 *
 * Each grid comes with the words its own section carries (its own and its containers' class names and ids, up to the
 * size guide itself, and its heading), whether the store marks that section as the one shown (`active`: a tab the page
 * opens on for this product), and the unit the page marks it in. Which of them is this listing's chart, if any, is the
 * card's to decide (src/garmentCard.js chooseListingGarmentChart()). Asked only with the swimUnderwear flag on.
 *
 * @returns {Array<{chart:object, section:string[], active:boolean, unit:(string|null), source:string, visible:boolean}>}
 */
function readGarmentPageCharts() {
  if (typeof readGarmentChartGrid !== 'function' || typeof expandSpans !== 'function') return [];
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const BODY_WORDS = /waist|hip|bust|chest/i;
  const out = [];
  const seen = new Set();
  const STOP = /^(BODY|MAIN|FORM|DIALOG)$/;
  const isBoundary = (el) => STOP.test(el.tagName) || el.getAttribute('role') === 'dialog' || /\b(modal|drawer|popup|size[-_]?(chart|guide))\b/i.test(String(el.className || ''));
  const contextOf = (el) => {
    const section = [];
    let active = false;
    let unit = null;
    // Phase 534 (B3): whole unit words, or a unit after a word about sizes; never "fade in", "slide-in" or a flag icon
    // (src/listingSizeChart.js pageChartUnitOfClass()).
    const unitOf = (node) => (typeof pageChartUnitOfClass === 'function' && node.className && node.className.baseVal === undefined
      ? pageChartUnitOfClass(String(node.className)) : null);
    for (let node = el, depth = 0; node && node !== document.body && depth < 8; node = node.parentElement, depth += 1) {
      const words = [node.getAttribute('id') || '', node.className && node.className.baseVal === undefined ? String(node.className) : ''].join(' ').trim();
      if (words) section.push(words);
      if (depth > 0 && depth < 5 && (/(^|\s)(active|is-active|selected|is-selected|current|open|is-open)(\s|$)/i.test(String(node.className || ''))
        || node.getAttribute('aria-selected') === 'true' || node.getAttribute('aria-hidden') === 'false')) active = true;
      if (!unit && depth < 3) unit = unitOf(node);
      if (depth > 0 && isBoundary(node)) break;
    }
    const heading = el.tagName === 'TABLE' ? pageChartHeading(el) : null;
    if (heading) section.push(heading);
    return { section, active, unit, heading };
  };
  const _unitInWords = (text) => (/\bcm\b|centimet/i.test(text || '') ? 'cm' : (/\binch|\(in\)/i.test(text || '') ? 'in' : undefined));
  // Phase 540 (the review's B1 and D2): on a multi-brand store whose size guide is its own (a department or off-price store),
  // each chart read here is that guide, never the brand's own chart nor this listing's: Good Match at most (garmentCard.js).
  const storeGuide = typeof isStoreSizeGuideHost === 'function' && isStoreSizeGuideHost(location.hostname);
  const take = (el, rows, source) => {
    if (out.length >= PAGE_SIZE_CHART_LIMIT || seen.has(el)) return;
    seen.add(el);
    if (isInOtherProductBlock(el, siteConfig)) return;
    const ctx = contextOf(el);
    const chart = readGarmentChartGrid(expandSpans(rows), { unit: ctx.unit || _unitInWords(ctx.heading), heading: ctx.heading });
    if (!chart.ok) return;
    out.push({ chart, section: ctx.section, active: ctx.active, unit: ctx.unit, source, visible: isVisible(el), ...(storeGuide ? { storeGuide: true } : {}) });
  };
  // Tables.
  for (const table of Array.from(document.querySelectorAll('table'))) {
    if (table.querySelector('table')) continue;
    const trs = Array.from(table.rows || []);
    if (trs.length < SIZING_CONSTANTS.PAGE_CHART_MIN_ROWS || trs.length > SIZING_CONSTANTS.PAGE_CHART_MAX_ROWS) continue;
    if (!BODY_WORDS.test(table.textContent || '')) continue;
    take(table, trs.map((tr) => chartRowCells(tr.cells, siteConfig).map((cell) => ({ text: pageChartCellText(cell), rowspan: cell.rowSpan, colspan: cell.colSpan }))), 'page-table');
  }
  // Grids drawn without a table: an element named as a table or a chart (or given the role), whose rows each hold the
  // same number of cells, three or more, each cell a short run of text.
  const grids = Array.from(document.querySelectorAll('[role="table"], [role="grid"], [class*="table" i], [class*="chart" i], [class*="grid" i]'));
  for (const el of grids) {
    if (el.tagName === 'TABLE' || el.closest('table') || el.querySelector('table')) continue;
    const rows = Array.from(el.children).filter((r) => r.children.length);
    if (rows.length < SIZING_CONSTANTS.PAGE_CHART_MIN_ROWS || rows.length > 40) continue;
    const width = rows[0].children.length;
    if (width < 3 || width > 20 || !rows.every((r) => r.children.length === width)) continue;
    if (!rows.every((r) => Array.from(r.children).every((c) => c.childElementCount <= 3 && (c.textContent || '').length <= 60))) continue;
    if (!BODY_WORDS.test(el.textContent || '')) continue;
    take(el, rows.map((r) => Array.from(r.children).map((cell) => ({ text: pageChartCellText(cell), rowspan: 1, colspan: 1 }))), 'page-grid');
  }
  return out;
}

/**
 * Phase 431: the tables of a retailer's own chart fragment whose shape its
 * adapter doesn't read (retailerAdapters/target.js readSizeChartFragment()),
 * read as readPageSizeChartTables() reads the page's, and marked the
 * listing's own: the page names the fragment as this listing's size chart.
 *
 * @param {Array<{rows:object[][], heading:(string|null), source:string}>} tables
 * @returns {Array<{chart:object, heading:(string|null), source:string, listingOwn:boolean, visible:boolean}>}
 */
function readFragmentChartTables(tables) {
  if (!tables || !tables.length || typeof readChartGrid !== 'function' || typeof expandSpans !== 'function') return [];
  const out = [];
  for (const table of tables) {
    if (out.length >= PAGE_SIZE_CHART_LIMIT) break;
    const rows = table.rows || [];
    if (rows.length < SIZING_CONSTANTS.PAGE_CHART_MIN_ROWS || rows.length > SIZING_CONSTANTS.PAGE_CHART_MAX_ROWS) continue;
    const chart = readChartGrid(expandSpans(rows), { heading: table.heading, source: table.source });
    if (!chart.ok) continue;
    out.push({ chart, heading: table.heading, source: table.source, listingOwn: true, visible: false });
  }
  return out;
}

/**
 * Phase 369: the listing's own chart from the tables readPageSizeChartTables()
 * found, now that the listing's own sizes are read, and every chart's record.
 *
 * A retailer adapter's own chart reader (Old Navy's, Target's) keeps priority:
 * it was verified against its site. So does a band/cup-to-letter table the
 * generic scan already read (extractSizeChart()), whose answers are unchanged.
 * Only where neither answered is a translation chart from the page used.
 *
 * @returns {{buckets:(object[]|null), records:object[], why:string}}
 */
function choosePageSizeChart(extraction, alphaGrid, grid, title) {
  const tables = (extraction && extraction.pageSizeCharts) || [];
  if (!tables.length) return { buckets: null, records: [], why: 'no size-chart table on this page' };
  if (typeof chooseListingChart !== 'function') return { buckets: null, records: [], why: 'the chart reader is not loaded' };
  const result = chooseListingChart(tables, { alphaGrid, grid, title: title || null });
  const records = result.records.map((r) => ({ ...r, visible: !!(tables[r.index] && tables[r.index].visible) }));
  const standDown = (why) => ({ buckets: null, records: records.map((r) => ({ ...r, used: false })), why });
  if (extraction.listingChart && extraction.listingChart.length) {
    // Phase 382 (C26): kept as the fallback, for the style step to use if the
    // adapter's chart fails the matcher's plausibility check (it had blocked
    // the page's chart whether or not it could place anyone).
    return { ...standDown("this retailer's own chart reader answered, and keeps priority"), fallback: result.buckets || null };
  }
  // Phase 382 (C26): only a checked table keeps priority over the page's own
  // chart: structured data (Tier 1) or a site's configured chart (Tier 2).
  // Tier 3, any visible table whose first row names a band or size, is the
  // least-checked reader of all, and outranked the page chart reader, which
  // checks what a chart is to this listing before using it.
  if (extraction.sizeChart && extraction.sizeChart.chart && extraction.sizeChart.tier !== 3) {
    // Phase 431: the translation chart it stood down kept apart (never the
    // fallback, which would answer), so the popup can see where the two disagree.
    return { ...standDown('a band/cup-to-letter table on this page was already read, and keeps priority'), setAside: result.buckets || null };
  }
  return {
    buckets: result.buckets, records, why: result.buckets ? "this listing's own chart, from this page" : 'no chart on this page translates this listing\'s own sizes',
    ...(result.overruled ? { overruled: result.overruled } : {}),
    ...(result.alsoLists ? { alsoLists: result.alsoLists } : {}),
  };
}

/**
 * Phase 312: a set sold as separate pieces, read only after the gate has
 * refused the page, so it changes nothing about what passes.
 *
 * Bluebella's "Set" listings have no cart form and no size of their own; each
 * piece is listed with a link to its own page (see src/pageGate.js's
 * chooseSetBraPieces()). The host declares where: siteAdapters.js
 * `productSetPieces`. Null anywhere that declares nothing, and on a page with
 * no pieces, so every other refusal reads exactly as before.
 *
 * @returns {{pieceCount:number, braPieces:Array<{name:string, url:string}>}|null}
 */
function readProductSetPieces() {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const config = siteConfig && siteConfig.productSetPieces;
  if (!config || typeof chooseSetBraPieces !== 'function') return null;
  const pieces = [];
  document.querySelectorAll(config.piece).forEach((block) => {
    const nameNode = block.querySelector(config.name);
    const link = block.querySelector(config.link);
    const href = link && link.getAttribute('href');
    if (!nameNode || !href) return;
    let url;
    try { url = new URL(href, location.href); } catch (err) { return; }
    // Only this store's own product pages: the link is what the popup offers.
    if (url.origin !== location.origin || !/^\/products\/[^/]+\/?$/.test(url.pathname)) return;
    const name = (nameNode.textContent || '').replace(/\s+/g, ' ').trim();
    if (!name) return;
    pieces.push({ name, url: url.origin + url.pathname, handle: url.pathname.split('/')[2] });
  });
  if (!pieces.length) return null;
  // The store's own handle-to-guide map, an inline script on the page.
  // Bluebella's is `window.sizeGuides = { "<handle>": "bra", ... }`.
  let guides = null;
  if (config.guideMap) {
    const pattern = new RegExp(`window\\.${config.guideMap}\\s*=\\s*\\{([^}]*)\\}`);
    for (const script of document.querySelectorAll('script:not([src])')) {
      const found = pattern.exec(script.textContent || '');
      if (!found) continue;
      guides = {};
      for (const pair of found[1].matchAll(/"([^"]+)"\s*:\s*"([^"]*)"/g)) guides[pair[1]] = pair[2];
      break;
    }
  }
  const pieceCount = new Set(pieces.map((piece) => piece.url)).size;
  return { pieceCount, braPieces: chooseSetBraPieces(pieces, guides) };
}

/**
 * Phase 325: a purchase control that is not a <button> and names no cart in
 * its class, but is styled as a button and says only "Add to bag".
 *
 * Read live 2026-09-22 on Agent Provocateur's US store: 56 page loads, every
 * one refused as "not a bra product", in stock or not, the Willa bra Phase 315
 * left uninvestigated among them. The page is Angular, and its purchase
 * control is
 * <action class="w-12 button ..."><span class="button__body">Add to bag</span></action>.
 * No <button>, no add-to-cart class, no form posting to a cart, so every
 * listing failed the gate's buy half. With this read, 28 of 28 bras whose
 * control says "Add to bag" pass.
 *
 * Deliberately narrow: the element carries "button" in its class or is
 * role="button" (a <button> is already read above); its WHOLE text is "Add to bag" or
 * "Add to cart"; and it is on screen. Prose that merely mentions adding to a
 * bag never counts. The gate's bra half is untouched, so this cannot admit a
 * page that does not say "bra" or sell band/cup sizes.
 *
 * @returns {boolean}
 */
function hasStyledAddToBagControl() {
  const WHOLE_ADD_TEXT = /^add to (bag|cart|basket)$/i;
  // Phase 381 (P10): never one in a block of other products.
  return styledButtonControls().some((control) => WHOLE_ADD_TEXT.test(control.text) && !isInOtherProductBlock(control.el));
}

/**
 * Phase 325: the whole visible texts of controls styled as buttons that are
 * not <button>s, whitespace collapsed. Read by hasStyledAddToBagControl(), and
 * by the gate's refusal for the owner's listing-unavailable statement (Phase
 * 315): an Agent Provocateur bra sold out in every size shows the same
 * <action class="button"> reading "Out of stock" where "Add to bag" would be,
 * read live 2026-09-22 on 9 such bras.
 *
 * Cheap on purpose: the gate re-reads its signals every 250 ms while it waits
 * (Phase 315), and a page can have a hundred or more elements with "button"
 * in a class. A control is a few spans, not a container, and its text is
 * short, so anything else is skipped before its box is measured. Measured
 * live: under 1 ms a read on Bluebella, Agent Provocateur and SKIMS pages.
 *
 * Kept as elements (styledButtonControls() below) so Phase 342 can look at
 * what sits above one, and Phase 381 at the block one sits in.
 */

/**
 * Phase 315, 325: the whole texts of the page's purchase controls, <button>s,
 * role buttons, submit inputs and controls styled as buttons, for the gate's
 * refusal of a bra sold out in every size (src/pageGate.js
 * readsAsListingUnavailable()).
 *
 * Phase 381 (P9): never a control in a block of other products
 * (isInOtherProductBlock()): a cross-sell card's "Sold out" is that card's.
 * @returns {string[]}
 */
function ownPurchaseControlTexts() {
  return Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"]'))
    .filter((el) => !isInOtherProductBlock(el))
    .map((el) => (el.tagName === 'INPUT' ? el.value : el.textContent) || '')
    .concat(styledButtonControls().filter((control) => !isInOtherProductBlock(control.el)).map((control) => control.text));
}

/**
 * Phase 307, 309: the page's forms that post this product to the cart. Not a
 * form naming itself a quick add (Fleur du Mal renders empty
 * QuickAddProductForm templates on every page), and, Phase 381 (P12), not a
 * form in a block of other products (isInOtherProductBlock()): a matching
 * bra's form placed first in a "complete the look" block had given a brief the
 * bra's band/cup sizes, and so a pass through the gate as a bra.
 * @returns {HTMLFormElement[]}
 */
function listingCartForms() {
  return Array.from(document.querySelectorAll('form[action*="/cart/add"]'))
    .filter((form) => !/quick/i.test(`${form.getAttribute('id') || ''} ${form.getAttribute('class') || ''}`))
    .filter((form) => !isInOtherProductBlock(form));
}

/**
 * Phase 325's read of controls styled as buttons (see the note above
 * ownPurchaseControlTexts() for why it is this cheap).
 * @returns {Array<{el:Element, text:string}>}
 */
function styledButtonControls() {
  const controls = [];
  document.querySelectorAll('[class*="button" i], [role="button"]').forEach((el) => {
    if (el.tagName === 'BUTTON' || el.childElementCount > 4) return;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 40) return;
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) controls.push({ el, text });
  });
  return controls;
}

/**
 * Phase 342: each styled control that says to pick a size, with the option
 * labels of the nearest size selector above it, for src/pageGate.js's
 * hasSizeSelectionControl().
 *
 * Agent Provocateur's bra and the "complete the look" knickers beside it
 * carry the same markup, and the bra's is the one that renders early (Phase
 * 327: 0.40 to 0.81 s, against 3.6 to 14.5 s for the carousel's). What tells
 * them apart is the selector each sits in: the bra's offers "32A" to "38F",
 * the knickers' "1" to "6". So this walks up from the control and stops at
 * the first ancestor that holds options at all — the nearest selector, never
 * the page's.
 *
 * Only controls whose whole text is the instruction are walked, which is one
 * or two on a page, so the gate's 250 ms re-read stays cheap.
 *
 * @returns {Array<{text:string, sizeLabels:string[]}>}
 */
function styledSizeSelectionControls() {
  if (typeof isSizeSelectionText !== 'function') return [];
  const depth = typeof SIZE_SELECTION_SELECTOR_DEPTH === 'number' ? SIZE_SELECTION_SELECTOR_DEPTH : 8;
  return styledButtonControls()
    // Phase 381 (P10): never a control in a block of other products.
    .filter((control) => isSizeSelectionText(control.text) && !isInOtherProductBlock(control.el))
    .map((control) => {
      let node = control.el;
      for (let up = 0; up < depth && node && node.parentElement; up += 1) {
        node = node.parentElement;
        const labels = [];
        node.querySelectorAll('select option, [role="option"], [role="radio"], input[type="radio"]').forEach((option) => {
          const label = ((option.tagName === 'INPUT' ? option.value : option.textContent) || '').replace(/\s+/g, ' ').trim();
          if (label && label.length <= 24) labels.push(label);
        });
        if (labels.length) return { text: control.text, sizeLabels: labels };
      }
      return { text: control.text, sizeLabels: [] };
    });
}

/**
 * Fix 5: cheap raw signals for src/pageGate.js's looksLikeBraProductPage()
 * gate — deliberately quick DOM queries only, run BEFORE readPage()'s
 * heavier JSON-LD/accordion/chart-scanning work. Applies on every
 * currently-listed host (not just future broader host permissions):
 * this already skips real work on e.g. a cart or homepage that happens
 * to match one of manifest.json's URL patterns.
 *
 * @returns {{text:string, hasAddToCartControl:boolean, hasHydrogenCartForm:boolean, hasSizeSelectionControl:boolean, hasSizeSelectorSignal:boolean}}
 */
// Phase 531: the stores' own add-to-cart elements, by tag (Adore Me's). Phase 538 (the store sweep's Stage 2b, fix 3):
// and Kohl's buy section. Read for the swim and underwear gate only (src/pageGate.js hasGarmentBuySignal()).
const STORE_BUY_ELEMENTS = 'am-a2c, [data-add-to-cart-section="true"]';

function quickPageScanSignals() {
  const breadcrumbNodes = document.querySelectorAll(
    'nav[aria-label*="readcrumb"] a, nav[aria-label*="readcrumb"] span'
  );
  const breadcrumbText = Array.from(breadcrumbNodes).map((node) => node.textContent).join(' ');
  const text = `${document.title} ${location.pathname} ${breadcrumbText}`;

  // Phase 381 (P10): a buy control in a block of other products (a quick-add
  // on a carousel, isInOtherProductBlock()) is another product's, so it
  // doesn't make this page one that sells something.
  const ownControl = (el) => !isInOtherProductBlock(el);
  // Phase 437 (the live sweep): or "Add to basket", which Panache's new store
  // prints (read live 2026-10-17, its Tango Plunge Bra and Dream Comfort Full
  // Cup Bra: a disabled <button type="submit"> reading "Add to basket" until a
  // size is picked, so both read "Couldn't find a bra here").
  const hasAddToCartControl = Array.from(document.querySelectorAll(
    '[class*="add-to-cart" i], [class*="add-to-bag" i], [class*="add-to-basket" i], [data-test*="add-to-cart" i], [aria-label*="add to bag" i], [aria-label*="add to cart" i], [aria-label*="add to basket" i]'
  )).some(ownControl) || Array.from(document.querySelectorAll('button')).some((b) => /add to (bag|cart|basket)/i.test(b.textContent || '') && ownControl(b))
    // Phase 457 (the six brands' own sites): or a set's control buying the bra
    // alone, its whole text "Add top only" (Adore Me's sets, read 2026-10-22 in
    // WebKit as an iPhone: its Harlowe and Elska bras, the bra and its panty
    // sold together, "Add top only" their one buy control), so both read
    // "Couldn't find a bra here".
    || Array.from(document.querySelectorAll('button')).some((b) => /^\s*add top only\s*$/i.test(b.textContent || '') && ownControl(b))
    // Phase 490 (Dan's batch 9): or a submit or button <input> whose value is
    // the instruction (src/pageGate.js readsAsAddToCartValue()). Sierra's buy
    // control is `<input type="submit" value="Add to Cart: $19.99">`, so every
    // Sierra page waited 5 seconds and was read as no bra.
    || (typeof readsAsAddToCartValue === 'function'
      && Array.from(document.querySelectorAll('input[type="submit"], input[type="button"]')).some((input) => readsAsAddToCartValue(input.value || '') && ownControl(input)))
    || hasStyledAddToBagControl()
    // Phase 437: or a BigCommerce store's own cart form, its product's id and
    // the "add" action carried as hidden inputs. Panache's phone page draws its
    // "Add to basket" button only once a size is chosen, so this form is the
    // one buy signal it has at load (read live 2026-10-17).
    || Array.from(document.querySelectorAll('form input[type="hidden"][name="action"][value="add"]'))
      .some((input) => !!input.form && !!input.form.querySelector('input[name="product_id"]') && ownControl(input.form));

  // Phase 531 (the store sweep's cause 4): a store's own add-to-cart element, the listing's buy control where the page
  // prints no add-to-cart wording and has no cart form. Adore Me's <am-a2c>, whose one button reads "Sold out" on a
  // listing sold out in every size (src/pageGate.js hasGarmentBuySignal()). Phase 538 (fix 3): and Kohl's buy section,
  // on a page whose every "Add to Cart" is a recommended product's. Read for the swim and underwear gate only: the bra
  // gate's buy half (hasBuySignal()) never reads it.
  const hasStoreBuyElement = Array.from(document.querySelectorAll(STORE_BUY_ELEMENTS)).some(ownControl);

  const hasSizeSelectorSignal = !!document.querySelector(
    '[aria-label*="size" i], [class*="size-select" i], select[name*="size" i]'
  );

  // Phase 342: and the listing's own purchase control before a size is
  // picked. Agent Provocateur's bra says "Select Size" beside its own band/cup
  // <select> from 0.4 s, while the "Add to bag" Phase 325 reads belongs to the
  // knickers carousel and lands 3.6 to 14.5 s later. Read as a signal of its
  // own rather than folded into hasAddToCartControl, so the diagnostics say
  // which control answered.
  const sizeSelectionControls = styledSizeSelectionControls();
  const hasSizeSelectionControlSignal = typeof hasSizeSelectionControl === 'function'
    && hasSizeSelectionControl(sizeSelectionControls);

  // Phase 307: on a product page's own path, the form that posts this
  // product to the cart. Read live 2026-09-21: Fleur du Mal's submit button
  // reads "Select" until a size is chosen ("Add to bag" is only in its
  // data-add-label), so every one of its listings failed the gate at load.
  // A form that names itself a quick add is skipped: Fleur du Mal renders
  // empty QuickAddProductForm templates on every page, the thong's included.
  // getAttribute, because Curvy Kate's <input name="id"> shadows form.id.
  //
  // And this product's own sizes, which stand in for the bra word when they
  // are band/cup sizes: Curvy Kate's Scantilly Mirage Wired Plunge Slip Dress
  // says "bra" nowhere in its title, path or breadcrumb, and is sold 30E to
  // 40J. Only sizes that are this product's own, never the page's:
  //   - first, the variant titles in Shopify's analytics `meta` script,
  //     which every Shopify storefront theme prints for the product on
  //     screen and nothing else ("Black / 34B" on Natori's bustiers, whose
  //     band and cup are buttons outside the form; "black / black / 32a" on
  //     Fleur du Mal's cami). Each " / " part is a label, and a band part
  //     with the cup part after it one more ("Black / 34 / B");
  //   - only where there is no meta, the options of the first product form.
  //     Not every form: Curvy Kate's WonderFull Vibe High Leg Brief carries
  //     a second one for its matching bra, 32GG up, and Fleur du Mal's
  //     thong a bra's quick-add list outside any form;
  //   - Phase 310: only where neither gave a label, the sizes of the
  //     listing's own schema.org ProductGroup, through readListingVariants()
  //     (Phase 209), which reads none when the page has more than one.
  //     SKIMS is headless Shopify: no meta, and its forms post to /cart, not
  //     /cart/add. Its underwire bikini tops say "bra" nowhere and were
  //     refused, though their one ProductGroup lists "30 A" to "38 DD".
  //     Read live 2026-09-21 on all 172 SKIMS swim listings: the 16 sold in
  //     band/cup now pass, and the 154 sold XXS-4X or "OS" are refused as
  //     before.
  let hasProductFormSubmit = false;
  let hasProductVariantForm = false;
  let hasHydrogenCartForm = false;
  const ownSizeLabels = [];
  let ownSizeLabelsSource = null;
  if (/\/products\//.test(location.pathname)) {
    // Phase 381 (P12): listingCartForms(), which also leaves out a form in a
    // block of other products.
    const productForms = listingCartForms();
    hasProductFormSubmit = productForms.some((form) => !!form.querySelector('button[type="submit"], input[type="submit"], button:not([type])'));
    // Phase 309: and a product form with no submit control at all, as long
    // as it carries the variant it would add. Read live 2026-09-21 on every
    // Bluebella listing: its form's only buttons are "Size Chart" and the
    // wishlist, both type="button", and its purchase control is a
    // <div id="AddToCart"> reading "Select Your Size" until a band and a cup
    // are both picked. The form's <select name="id"> is there from load.
    hasProductVariantForm = productForms.some((form) => !!form.querySelector('[name="id"]'));
    // Phase 315: and a Shopify Hydrogen (headless) cart form, which posts to
    // /cart with a hidden `cartFormInput` holding a LinesAdd action. Read live
    // 2026-09-21: Varley's button reads "Out of stock" whenever the size the
    // page opens on is sold out, though another size is buyable. Its payload
    // names the product it adds ("handle":"form-park-bra"), and when it names
    // one it must be this page's; SKIMS's names none until a size is picked.
    const pageHandle = safeDecodeURIComponent((location.pathname.match(/\/products\/([^/]+)/) || [])[1] || '').toLowerCase();
    hasHydrogenCartForm = Array.from(document.querySelectorAll('form[action$="/cart"]')).some((form) => {
      const input = form.querySelector('input[name="cartFormInput"]');
      let payload = null;
      try {
        payload = input ? JSON.parse(input.value) : null;
      } catch (err) {
        // An unreadable payload is read as no cart form.
      }
      if (!payload || payload.action !== 'LinesAdd') return false;
      const lines = (payload.inputs && Array.isArray(payload.inputs.lines)) ? payload.inputs.lines : [];
      const named = lines
        .map((line) => line && line.selectedVariant && line.selectedVariant.product && line.selectedVariant.product.handle)
        .filter(Boolean)
        .map((handle) => String(handle).toLowerCase());
      return !named.length || named.includes(pageHandle);
    });
    const meta = readShopifyProductMeta();
    if (meta) {
      ownSizeLabelsSource = 'variant titles';
      meta.product.variants.forEach((variant) => {
        const parts = String((variant && variant.public_title) || '').split(' / ').map((part) => part.trim());
        parts.forEach((part, i) => {
          if (part) ownSizeLabels.push(part);
          if (/^[0-9]{2}$/.test(part) && /^[A-O]{1,4}$/i.test(parts[i + 1] || '')) ownSizeLabels.push(`${part}${parts[i + 1]}`);
        });
      });
    } else if (productForms.length) {
      ownSizeLabelsSource = 'product form';
      productForms[0].querySelectorAll('option, input[type="radio"], label').forEach((el) => {
        const label = ((el.tagName === 'INPUT' ? el.value : el.textContent) || '').replace(/\s+/g, ' ').trim();
        if (label && label.length <= 24) ownSizeLabels.push(label);
      });
    }
    if (!ownSizeLabels.length) {
      const listing = readListingVariants();
      if (listing && listing.variants.length) {
        ownSizeLabelsSource = 'listing JSON-LD';
        listing.variants.forEach((variant) => { if (variant.size) ownSizeLabels.push(variant.size); });
      }
    }
    // Phase 314: and only where none of those gave a label, the Offer sizes
    // of the listing's one JSON-LD Product, through readListingOfferSizes().
    // Pour Moi's US store has no meta, no /cart/add form and no
    // ProductGroup. Its swim tops, swimsuits, bodies and basques say "bra"
    // nowhere, so 78 of the 233 listings read 2026-09-21, all sold in
    // band/cup, were refused.
    if (!ownSizeLabels.length) {
      const offerSizes = readListingOfferSizes();
      if (offerSizes.length) {
        ownSizeLabelsSource = 'listing JSON-LD offers';
        ownSizeLabels.push(...offerSizes);
      }
    }
  } else if (typeof hasBraSignal === 'function' && !hasBraSignal({ text, ownSizeLabels: [] })) {
    // Phase 381 (P14): off a /products/ path, where the page says "bra"
    // nowhere the gate reads, this product's own sizes from the sources that
    // are this listing's alone: the retailer's own product data (Walmart's
    // /ip/, Macy's, Nordstrom), the page's own variation tree (Target's /p/),
    // and its one JSON-LD ProductGroup or Product. Band/cup swimwear on those
    // paths had been refused, against the swimwear decision (scope section
    // 1). Never the page's buttons, which may be another product's. A page
    // that says "bra" is gated exactly as before, without reading these.
    const retailer = (typeof readRetailerSizeOptionsForPage === 'function') ? readRetailerSizeOptionsForPage() : null;
    if (retailer && retailer.ok) {
      ownSizeLabelsSource = "the retailer's own product data";
      retailer.options.forEach((option) => { if (option && option.label) ownSizeLabels.push(option.label); });
    }
    if (!ownSizeLabels.length) {
      const made = readMadePairsJsonForPage(null);
      if (made.madePairs && made.madePairs.length) {
        ownSizeLabelsSource = "the page's own variation tree";
        ownSizeLabels.push(...made.madePairs);
      }
    }
    // The JSON-LD only where the listing's record names this page: off a
    // product path, a lone record may be a collection's or a carousel's.
    const records = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((node) => node.textContent);
    const own = (typeof listingProductNode === 'function') ? listingProductNode(records, location.href, documentLoadedAt()) : null;
    const namesThisPage = !!own && typeof namesPage === 'function' && namesPage(own, location.href);
    if (!ownSizeLabels.length && namesThisPage) {
      const listing = readListingVariants();
      if (listing && listing.variants.length) {
        ownSizeLabelsSource = 'listing JSON-LD';
        listing.variants.forEach((variant) => { if (variant.size) ownSizeLabels.push(variant.size); });
      }
    }
    if (!ownSizeLabels.length && namesThisPage) {
      const offerSizes = readListingOfferSizes();
      if (offerSizes.length) {
        ownSizeLabelsSource = 'listing JSON-LD offers';
        ownSizeLabels.push(...offerSizes);
      }
    }
  }

  // Phase 426: and this product's own category names (its Shopify record's tags
  // and type), for the gate's bra word (src/pageGate.js categoryNamesABra()).
  const ownCategoryNames = /\/products\//.test(location.pathname) ? readOwnProductCategoryNames() : [];

  return {
    text, hasAddToCartControl, hasProductFormSubmit, hasProductVariantForm, hasHydrogenCartForm,
    hasSizeSelectionControl: hasSizeSelectionControlSignal, ownSizeLabels, ownSizeLabelsSource, hasSizeSelectorSignal,
    ownCategoryNames, hasStoreBuyElement,
  };
}

/**
 * Phase 426: this product's own tags and product type, from the Shopify product
 * record the page carries for its own handle (a theme's product JSON, such as
 * Livy's `script[data-product-header-product-infos-json]`), and the product
 * type in Shopify's `meta` script. Only a record whose handle is this page's:
 * a carousel's or a set's records name other handles. Read live 2026-10-12 on
 * www.li-vy.com, whose lingerie triangles are tagged "soutien-gorge" and whose
 * swim triangles "swimwear". [] where the page carries no such record.
 *
 * @returns {string[]}
 */
/**
 * Phase 507: the store's own category for this product, as text: its JSON-LD
 * breadcrumb (BreadcrumbList item names, alone or in an @graph) and a JSON-LD
 * Product's own `category`, then the page's breadcrumb trail (the gate's
 * selectors). Nordstrom Rack's girls' packs carry "Home > Kids > Girls' Clothing
 * > Underwear, Socks & Bras > Bras" in JSON-LD alone (read live 2026-11-15; its
 * drawn breadcrumb is not a nav the gate reads). Never the site's menus.
 *
 * @returns {string}
 */
function readPageCategoryText() {
  const parts = [];
  try {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      const type = [].concat(node['@type'] || []);
      if (type.includes('BreadcrumbList') && Array.isArray(node.itemListElement)) {
        node.itemListElement.forEach((item) => {
          const name = item && (item.name || (item.item && typeof item.item === 'object' && item.item.name));
          if (typeof name === 'string' && name.trim()) parts.push(name.trim());
        });
      }
      if (type.includes('Product') && typeof node.category === 'string' && node.category.trim()) parts.push(node.category.trim());
      if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit);
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
      const text = script.textContent || '';
      if (text.length > 2000000) return;
      try { visit(JSON.parse(text)); } catch (err) { /* not JSON: skipped */ }
    });
    document.querySelectorAll('nav[aria-label*="readcrumb"] a, nav[aria-label*="readcrumb"] span').forEach((node) => {
      const text = (node.textContent || '').trim();
      if (text) parts.push(text);
    });
  } catch (err) {
    // Best effort: no category, and the address and title still decide.
  }
  return parts.join(' > ');
}

function readOwnProductCategoryNames() {
  const names = [];
  try {
    const handle = safeDecodeURIComponent((location.pathname.match(/\/products\/([^/?#]+)/) || [])[1] || '').toLowerCase();
    if (!handle) return names;
    const needle = `"handle":"${handle}"`;
    document.querySelectorAll('script[type="application/json"]').forEach((node) => {
      const text = node.textContent || '';
      if (text.length > 2000000 || text.toLowerCase().indexOf(needle) === -1) return;
      let data = null;
      try { data = JSON.parse(text); } catch (err) { return; }
      const record = [data, data && data.product].find((r) => r && typeof r === 'object' && String(r.handle || '').toLowerCase() === handle);
      if (!record) return;
      if (Array.isArray(record.tags)) record.tags.forEach((tag) => { if (typeof tag === 'string' && tag.trim()) names.push(tag.trim()); });
      if (typeof record.type === 'string' && record.type.trim()) names.push(record.type.trim());
    });
    const meta = readShopifyProductMeta();
    if (meta && typeof meta.product.type === 'string' && meta.product.type.trim()) names.push(meta.product.type.trim());
  } catch (err) {
    // Best effort: no category names, and the gate reads as before.
  }
  return [...new Set(names)];
}

/**
 * Fix 6: real detection for "the whole listing is unavailable"
 * (out-of-stock/discontinued, independent of any specific size) —
 * previously nothing distinguished this from "your specific size isn't
 * available," so a discontinued product was recommended a size against
 * exactly as confidently as an in-stock one.
 *
 * This is the SECOND real bug found in this function (both live-caught
 * on genuinely in-stock, purchasable Victoria's Secret products), and
 * both were the same root mistake in different clothing: matching more
 * DOM than the actual purchase mechanism, then reading THAT wider
 * match's aggregated state/text.
 *
 *   Bug A (previously fixed): treated "every add-to-cart-shaped control
 *   is disabled" as proof of unavailability. Wrong — a disabled Add to
 *   Bag button is a common, benign state (no variant selected yet, or
 *   a brief pre-hydration render). Removed entirely.
 *
 *   Bug B (this fix): the selector included `[aria-label*="add to bag"
 *   i]`, which — live-confirmed on a real VS product page — also
 *   matches a wrapping `<section aria-label="Purchase, add to bag
 *   section">` that contains the Add to Bag button AS ONE OF SEVERAL
 *   children (quantity selector, returns-policy blurb, etc). Reading
 *   `el.textContent` on that match reads the WHOLE section's
 *   aggregated text, not the button's own label. Live-confirmed this
 *   product's page also has a real, separate "FREE In-Store Pickup"
 *   tab button with its own reserved (conditionally "Unavailable")
 *   text node, for in-store pickup only, completely unrelated to
 *   whether the item ships — exactly the false-positive shape reported
 *   live. That specific button happens to sit outside the matched
 *   section on this page today, so it wasn't the literal cause this
 *   time, but the mechanism (matching a container, not the control) is
 *   the same latent risk and needed fixing regardless of exactly which
 *   page tripped it first.
 *
 * Fixed by only ever considering actual `<button>`/`[role="button"]`
 * ELEMENTS (never a wrapping `<section>`/`<div>` matched by class/aria-
 * label substring) and reading only THAT element's own text/aria-
 * label — never a container's aggregated subtree text. A real add-to-
 * cart control is always a single interactive control, never a whole
 * section, so this is strictly narrower, not just differently tuned.
 *
 * @returns {boolean}
 */
/**
 * Phase 52: the retailer's own stock line, where a host states it in prose.
 *
 * Raw harvesting only, scoped to the selectors that host declares. The
 * scoping is not a nicety: Amazon's own recommendation carousels carry
 * "Only 1 left in stock" about completely different products, so a page-wide
 * search reports another item's stock as this one's.
 *
 * Returns null for every host that declares nothing, which is all of them
 * except Amazon. Those keep the button-based detection unchanged.
 *
 * @returns {string|null}
 */
function readStockStatusText() {
  try {
    const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
    // Phase 381 (P19): each selector checked on its own.
    const selectors = (siteConfig && siteConfig.availabilityTextSelectors) ? parseableSelectors(siteConfig.availabilityTextSelectors) : null;
    if (!selectors) return null;
    for (let i = 0; i < selectors.length; i += 1) {
      const el = document.querySelector(selectors[i]);
      const text = el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '';
      if (text) return text.slice(0, 300);
    }
    return null;
  } catch (err) {
    // A bad selector must never break an extraction, exactly like every
    // other reader in this file.
    return null;
  }
}

/**
 * Phase 363: every schema.org offer on the page states it cannot be bought
 * (OutOfStock, SoldOut or Discontinued), and there are at least two. Any offer
 * stating anything else (InStock, LimitedAvailability, PreOrder, BackOrder,
 * OnlineOnly, InStoreOnly) and it is false, as it is where no offer states one.
 *
 * @returns {boolean}
 */
function allProductOffersOutOfStock() {
  const stated = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node.availability === 'string') stated.push(node.availability);
    Object.keys(node).forEach((key) => walk(node[key]));
  };
  const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((script) => script.textContent);
  // Phase 381 (P8): where the page carries more than one Product record, only
  // the listing's own offers say whether it is sold out (a cross-sell's sold-out
  // offers are that product's). productExtractor.js listingProductNode() picks
  // the record the product itself is read from. With one record or none, every
  // offer on the page, as before.
  let productRecords = 0;
  const countProducts = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(countProducts); return; }
    if ([].concat(node['@type'] || []).some((t) => t === 'Product' || t === 'ProductGroup')) productRecords += 1;
    Object.keys(node).forEach((key) => countProducts(node[key]));
  };
  scripts.forEach((text) => { try { countProducts(JSON.parse(text)); } catch (_) { /* not JSON: says nothing */ } });
  const listing = productRecords > 1 && typeof listingProductNode === 'function' ? listingProductNode(scripts, location.href, documentLoadedAt()) : null;
  if (listing) walk(listing);
  else scripts.forEach((text) => { try { walk(JSON.parse(text)); } catch (_) { /* not JSON: says nothing */ } });
  const soldOut = (a) => /(^|\/)(OutOfStock|SoldOut|Discontinued)$/i.test(a.trim());
  if (stated.length >= 2 && stated.every(soldOut)) return true;
  // Phase 437 (the live sweep): or the one offer the listing states, sold out,
  // where the page says so in words too. Macy's State of Day Cotton Blend
  // Bralette (read live 2026-10-17) prints "This item is unavailable" where its
  // size and bag controls would be, its one JSON-LD offer OutOfStock, and was
  // told "Couldn't find a bra here".
  return stated.length === 1 && soldOut(stated[0])
    && /\b(this (item|product|style) is (currently )?(unavailable|no longer available|sold out))\b/i.test((document.body && document.body.innerText) || '');
}

function detectProductUnavailable() {
  // Phase 381 (P8): a buy control in a block of other products (a quick-add
  // reading "Sold out") says nothing about this listing.
  const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter((el) => !isInOtherProductBlock(el)).filter((el) => {
    const ownText = (el.textContent || '').trim();
    const ariaLabel = el.getAttribute('aria-label') || '';
    return /add to (bag|cart)/i.test(ownText)
      || /add to (bag|cart)/i.test(ariaLabel)
      || /add-to-(cart|bag)/i.test((el.className || '').toString())
      || /add-to-(cart|bag)/i.test(el.getAttribute('data-test') || el.getAttribute('data-testid') || '');
  });

  // Phase 52: the retailer's own words first, where it states them in prose.
  //
  // This function used to return false right here whenever no add-to-cart
  // button was found, reading "there is no buy button" as "this product is
  // available". That is backwards, and it was live: a real Amazon listing
  // (dp/B00VW2N64W) says "Currently unavailable. We don't know when or if
  // this item will be back in stock." and offers only "Add to List", and a
  // shopper was shown an ordinary recommendation for it.
  const stated = classifyStockText(readStockStatusText());
  if (stated.state === 'unavailable') return true;

  // Phase 363: the retailer's own product data, where it states every offer
  // out of stock. Read on Kohl's (kohls-7625508, the retailer benchmark,
  // 2026-09-26): all 34 of its schema.org offers say OutOfStock, and its size
  // buttons carry no mark at all, so every letter it sells read as in stock.
  // Only where at least two offers state an availability and not one says it
  // can be bought; of the benchmark's 187 listings this fires on that one only,
  // whose sizes are all sold out by Kohl's own data.
  if (allProductOffersOutOfStock()) return true;

  // Phase 446 (found by the page interactions' Walmart drawing): the listing's
  // own product data for the colour on screen (readRetailerSizeOptionsForPage():
  // Walmart, Macy's, Nordstrom and the others declared), two or more sizes and
  // not one in stock. Hanes's wireless bra in Nude (p440-walmart-105764066, every
  // size OUT_OF_STOCK): with nothing in stock no letter row was read, and the card
  // answered her band/cup size "Not carried here" on a bra sold in letters.
  // Only where every size is plainly sold out: a size the data says nothing
  // definite of (`stockUnknown`: Zara's offer missing, or a pre-order) keeps
  // the listing as it was (found by the phone benchmark: Zara's "Few items
  // left" size read as sold out made its White bra "Product unavailable").
  try {
    const own = readRetailerSizeOptionsForPage();
    if (own && own.ok && Array.isArray(own.options) && own.options.length >= 2 && own.options.every((o) => o && o.disabled === true && !o.stockUnknown)) return true;
  } catch (err) { /* unread: as before */ }

  // No buy control and no statement either way. Not evidence of availability,
  // but nothing here can prove the opposite either, so this keeps the
  // long-standing behaviour rather than guessing in the other direction.
  if (!buttons.length) return false;

  const wholeProductPattern = /\b(out of stock|no longer available|currently unavailable|discontinued|sold out)\b/i;
  return buttons.some((el) => wholeProductPattern.test(el.textContent || '') || wholeProductPattern.test(el.getAttribute('aria-label') || ''));
}

function readPage() {
  const jsonLdStrings = Array.from(
    document.querySelectorAll('script[type="application/ld+json"]')
  ).map((node) => node.textContent);

  const breadcrumbNodes = document.querySelectorAll(
    'nav[aria-label*="readcrumb"] a, nav[aria-label*="readcrumb"] span'
  );

  // Phase 47: where THIS host actually keeps its product name and
  // description, when the generic guesses do not work on it.
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const siteText = readSiteProductText(siteConfig);
  // Phase 352: the part of this host's meta description it writes about
  // something else (Amazon's "and other <category> at Amazon.com"), dropped
  // before it is classified. See siteAdapters.js metaDescriptionDrop.
  const metaDescription = document.querySelector('meta[name="description"]')?.content || '';

  const base = extractProductFromJsonLd(jsonLdStrings, location.href, documentLoadedAt()) || extractProductFromDomSignals({
    title: document.title,
    metaDescription: (siteConfig && siteConfig.metaDescriptionDrop) ? metaDescription.replace(siteConfig.metaDescriptionDrop, '') : metaDescription,
    // Feeds the SAME h1-preferred-over-title rule, just a better h1.
    // productExtractor.js's logic is sound and unchanged: retailer <title>
    // tags really are padded with cruft. The bug was never that rule, it was
    // that "the first h1 on the page" is not always the product name.
    h1: (siteText && siteText.name) || document.querySelector('h1')?.textContent || '',
    breadcrumbText: Array.from(breadcrumbNodes).map((node) => node.textContent).join(' '),
  });
  if (!base) return null;

  // Fix 1: always additionally scrape accordion/expandable content,
  // regardless of which base-extraction path won — a real, live-
  // verified finding is that JSON-LD's description and a DOM panel can
  // be byte-identical (Victoria's Secret today), so this capability
  // matters most for OTHER retailers, not as a special case here.
  // Phase 47: a host that declares where its description lives uses that
  // instead of the generic walk. Not as an optimisation: on Amazon the
  // generic walk collects tens of thousands of characters of unrelated
  // disclosure widgets, and styleClassifier.js picks its winner by counting
  // keyword occurrences, so the text it counts across is the input that
  // decides the answer.
  //
  // Phase 253: a host can instead keep the walk and name containers it must
  // not read. Every Bare Necessities PDP carries a hidden details modal
  // filled with placeholder data for another product, "The Absolute
  // Minimizer", and its three counts of "minimizer" changed the style of 546
  // of the 605 bras in that store's feed.
  const accordion = siteText && siteText.descriptionBlocks
    ? {
      textBlocks: siteText.descriptionBlocks,
      // Honest rather than assumed: with declared regions, finding none of
      // them means this page's description really is missing from what we
      // can see, which is the same thing this flag exists to say.
      contentMayBeIncomplete: siteText.descriptionBlocks.length === 0,
    }
    : extractAccordionText(document, siteConfig && siteConfig.excludeDescriptionWithin);
  const fullText = buildFullText(base.description, accordion.textBlocks);

  // Local sizing cache (this phase's Fix 2): a stable per-product id,
  // preferring JSON-LD's own id (productExtractor.js) and falling back
  // to a URL-based one — a heuristic-DOM-signals extraction (no
  // structured data at all) always needs this fallback, and even a
  // JSON-LD hit can lack a usable id field on some retailer.
  const id = base.id || extractProductIdFromUrl(location.href);

  return { ...base, id, fullText, contentMayBeIncomplete: accordion.contentMayBeIncomplete };
}

// --- Local sizing cache (Fix 2) — thin chrome.storage.local wrapper ---
// This is the ONLY place in this module that touches chrome.storage;
// all the actual freshness/signature/eviction DECISIONS live in the
// pure, Node-tested src/localSizingCache.js. Per this phase's locked-
// in scope: per-user, local-only (chrome.storage.local) — nothing here
// is ever transmitted anywhere, and this is never the only path: any
// failure (unavailable API, corrupted stored value, a thrown error)
// degrades to parseStoredCacheState()'s safe empty state, which
// resolveCacheTier() already treats as tier 'unknown' — i.e. exactly
// today's full live-extraction behavior, never a crash and never a
// silent block on the real pipeline running.
const SIZING_CACHE_STORAGE_KEY = 'measuredSizingCache';

// Phase 404: nothing about a private window's browsing is saved (Mozilla's
// add-on policy 6.3, applied in every browser; Dan's decision, 2026-10-09). In
// a private or Incognito window this reader still reads the listing cache (an
// earlier normal window's answer can serve), and saves nothing: not the
// listing cache, not the diagnostic record, not the brand list. The popup says
// so with every request (`privateWindow`, from src/browserCompat.js's
// measuredIsPrivateWindow()); the page itself says so as well where the browser
// marks a content script in a private tab (`extension.inIncognitoContext`).
// Never turned back off: a tab does not leave its window's privacy.
let readingInPrivateWindow = (() => {
  try {
    return !!(typeof chrome !== 'undefined' && chrome.extension && chrome.extension.inIncognitoContext === true);
  } catch (err) {
    return false;
  }
})();

function mayKeepWhatThisPageRead() {
  return !readingInPrivateWindow;
}

async function loadSizingCache() {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return { entries: {} };
    }
    const result = await chrome.storage.local.get(SIZING_CACHE_STORAGE_KEY);
    return parseStoredCacheState(result && result[SIZING_CACHE_STORAGE_KEY]);
  } catch (err) {
    return { entries: {} };
  }
}

async function saveSizingCache(cacheState) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    if (!mayKeepWhatThisPageRead()) return;
    await chrome.storage.local.set({ [SIZING_CACHE_STORAGE_KEY]: cacheState });
  } catch (err) {
    // Best-effort only: a failed save just means the next visit reads
    // as 'unknown' again (same as today, always), never breaks this one.
  }
}

/**
 * Phase 54: read a description region without reading its field LABELS as prose.
 *
 * A spec table is a set of discrete facts: a label naming a field, and a value
 * stating this garment's answer for it. Only the value is a claim about the
 * garment. The label is a question, and it names its subject whatever the
 * answer turns out to be, so a classifier scanning it token-by-token reads the
 * subject as the answer. The real Bravado listing is exactly that: its row
 * says "Underwire type: Wire Free", and flattening it to prose produced the
 * single word "underwire" as though the page had claimed it.
 *
 * So the labels are dropped and the values kept. That alone is why this is not
 * a keyword fix: no vocabulary addition removes a word the page never claimed.
 *
 * Dropping is not enough on its own, though. Deleting a label leaves the value
 * above it touching the value below it, and two values run together read as a
 * phrase that appears in neither field. Target's real spec section shows the
 * shape live: its own flattening already produces the substring "Open Bra cup"
 * out of "Garment back type: Open" followed by "Bra cup construction details".
 * Nothing in this project's vocabulary happens to match that today, which is
 * luck, not a property. So each label becomes a separator instead, and the
 * values come back as the discrete facts they actually are.
 *
 * The reading itself stays exactly where it was: innerText on the LIVE
 * element. That is not a detail, it is the constraint that shaped this
 * function. An earlier attempt cloned the region and removed the label nodes
 * from the copy, which reads cleanly but then has to fall back to textContent,
 * since a detached clone has no layout and innerText comes back empty from it.
 * On the real Bali listing (dp/B00NGGOC86) that swap took the #aplus region
 * from 424 characters of prose to roughly 14,000 characters of stylesheet and
 * img tags, because textContent returns <style> contents and display:none
 * nodes that innerText correctly omits. It would have undone Phase 47's whole
 * point, which was bounding this text in the first place.
 *
 * So labels are matched by their own text instead, left to right.
 * querySelectorAll returns document order and innerText is in document order
 * too, so a single forward pass pairs each label with its own occurrence
 * rather than with a word that happens to repeat earlier in the region.
 *
 * Nothing here is mutated, cloned or reflowed. The shopper's page is theirs.
 *
 * Hosts declaring no attributeLabelSelectors are untouched, which is every
 * host but Amazon today. Prose accordions have no labels to drop.
 *
 * Phase 417: a host's excludeDescriptionWithin (Phase 253's containers whose
 * text is not this listing's own) now holds inside a declared region too, by
 * the same forward pass: each outermost excluded container's own visible
 * text is cut out where it stands. Amazon's A+ comparison tables name the
 * brand's OTHER bras, and on its phone page the one beside OEAK's jelly bra
 * shows "Strapless Adhesive Bra" and "Strapless Sticky Bra", which read the
 * listing as a stick-on: "Not a bra size" on the phone, its letter size on
 * the computer, whose layout keeps that table out of view.
 *
 * @param {Element} el - the region element, never mutated
 * @param {string[]|null|undefined} attributeLabelSelectors - label elements within it
 * @param {string[]|null|undefined} [excludedContainers] - containers within it whose text is not this listing's
 * @returns {string} flattened text, or '' when the region is empty
 */
function readDescriptionRegionText(el, attributeLabelSelectors, excludedContainers, { undrawnToo = false } = {}) {
  // Phase 446: a region the page draws collapsed (Amazon's phone page, its A+
  // modules) is read with the text it holds undrawn too, scripts and styles left
  // out, so the phone reads the words the computer page draws (one bra, one card).
  const allText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('script, style, noscript, template').forEach((n) => n.remove());
    return copy.textContent || '';
  };
  const flatten = (node) => ((undrawnToo ? allText(node) : (node.innerText || node.textContent || ''))).replace(/\s+/g, ' ').trim();
  let text = flatten(el);
  if (text && Array.isArray(excludedContainers) && excludedContainers.length) {
    let found = [];
    excludedContainers.forEach((selector) => {
      // A bad selector costs only its own exclusion, never the region.
      try { found = found.concat(Array.from(el.querySelectorAll(selector))); } catch (err) { /* skipped */ }
    });
    // Outermost only, in document order: an inner match's text is already
    // inside its container's, and looking for it again could cut a repeat
    // of the same words from the listing's own copy further on.
    found = found
      .filter((node, i) => found.indexOf(node) === i && !found.some((other) => other !== node && other.contains(node)))
      .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
    const parts = [];
    let rest = text;
    found.forEach((node) => {
      const cut = flatten(node);
      const at = cut ? rest.indexOf(cut) : -1;
      // Text that can't be found is left as it reads (a container drawn out
      // of view has no visible text to cut).
      if (at === -1) return;
      parts.push(rest.slice(0, at));
      rest = rest.slice(at + cut.length);
    });
    parts.push(rest);
    text = parts.map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
  }
  if (!text || !Array.isArray(attributeLabelSelectors) || attributeLabelSelectors.length === 0) {
    return text;
  }

  let labels;
  try {
    // One query rather than one per selector: a combined selector list comes
    // back in document order across all of them, which the forward pass needs.
    labels = el.querySelectorAll(attributeLabelSelectors.join(', '));
  } catch (err) {
    // A bad selector costs the label handling, never the region itself.
    return text;
  }

  // A character no product copy contains, so splitting on it below cannot cut
  // a real sentence in half the way punctuation could.
  const MARK = '\u0000';
  let cursor = 0;
  labels.forEach((label) => {
    const name = flatten(label);
    if (!name) return;
    const at = text.indexOf(name, cursor);
    // A label whose text cannot be found is skipped rather than guessed at:
    // its row then reads exactly the way it always did.
    if (at === -1) return;
    text = text.slice(0, at) + MARK + text.slice(at + name.length);
    cursor = at + MARK.length;
  });

  return text
    .split(MARK)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('. ');
}

/**
 * Phase 47: this host's own product name and description regions.
 *
 * Raw harvesting only, like every other reader in this file: it returns plain
 * strings and productExtractor.js decides what they mean.
 *
 * Returns null for every host that declares nothing, which is almost all of
 * them. The generic path (first h1, then <title>, plus the accordion walk) is
 * unchanged for those and remains the right default. This is an addition for
 * hosts the generic guesses genuinely do not fit, not a rework of the rule.
 *
 * @param {object|null} siteConfig - this hostname's siteAdapters.js entry
 * @returns {{name:string|null, descriptionBlocks:string[]|null}|null}
 */
function readSiteProductText(siteConfig) {
  if (!siteConfig || (!siteConfig.productNameSelector && !siteConfig.descriptionSelectors)) return null;
  try {
    let name = null;
    if (siteConfig.productNameSelector) {
      // Phase 397: one selector, or several tried in order, the first that
      // names something winning (Amazon's phone page has no #productTitle).
      [].concat(siteConfig.productNameSelector).some((selector) => {
        const el = document.querySelector(selector);
        const text = el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
        if (text) name = text;
        return !!text;
      });
    }

    let descriptionBlocks = null;
    if (Array.isArray(siteConfig.descriptionSelectors)) {
      descriptionBlocks = [];
      siteConfig.descriptionSelectors.forEach((selector) => {
        const el = document.querySelector(selector);
        if (!el) return;
        const undrawn = siteConfig.descriptionUndrawnText;
        const undrawnToo = !!(undrawn && Array.isArray(undrawn.selectors) && undrawn.selectors.includes(selector)
          && (!undrawn.pageHas || document.querySelector(undrawn.pageHas)));
        // Phase 446: a region read with its undrawn text is read wherever the
        // page repeats it (Amazon's computer page has five `#aplus`, the
        // brand story first and the product's own modules after it), each
        // once: one inside another is part of it.
        const all = undrawnToo ? Array.from(document.querySelectorAll(selector)) : [el];
        all.filter((node) => !all.some((other) => other !== node && other.contains(node))).forEach((node) => {
          const text = readDescriptionRegionText(node, siteConfig.attributeLabelSelectors, siteConfig.excludeDescriptionWithin, { undrawnToo });
          // No single region is universal, so whichever exist are collected.
          // An absent one is normal and costs nothing.
          if (text) descriptionBlocks.push(text);
        });
      });
    }

    return { name, descriptionBlocks };
  } catch (err) {
    // A bad selector must never break an extraction. Falling back to the
    // generic path is exactly the behaviour that existed before this.
    return null;
  }
}

/**
 * Phase 46: stage an unresearched brand locally for later review.
 *
 * The whole chrome.storage boundary for the candidate queue, in one place, in
 * the one file allowed to touch chrome.* at all. Everything that DECIDES
 * anything (is this worth staging, does it merge with an existing entry, what
 * gets evicted) lives in src/brandCandidateQueue.js and is Node-testable,
 * exactly like localSizingCache.js above.
 *
 * Its own storage key, never the sizing cache's and never brands.json's. The
 * lifecycles are unrelated: a cache entry goes stale with the page, a
 * candidate stays until a person reviews it.
 *
 * @param {object} observation - see buildBrandCandidate()
 */
async function stageBrandCandidate(observation) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    if (!mayKeepWhatThisPageRead()) return;
    const candidate = buildBrandCandidate(observation);
    // Nothing worth staging is the common case, not a failure.
    if (!candidate) return;
    const stored = await chrome.storage.local.get(BRAND_CANDIDATES_STORAGE_KEY);
    // Phase 49: drop anything since researched, on the way past. Staging is
    // gated on a brand NOT matching, so a researched brand's entry is never
    // reached again and would otherwise sit in the reading list forever.
    // Hanes was the real case: researched, matching live, still listed.
    // Guarded separately: brand data failing to load must not stop staging.
    // pruneResolvedCandidates treats an empty list as "prune nothing", which
    // is the right fallback, since the alternative reading of no brand data
    // is "every brand has been researched" and that would wipe the queue.
    let brands = [];
    try {
      const data = await _brandDataPromise;
      brands = (data && data.brands) || [];
    } catch (err) {
      brands = [];
    }
    const cleaned = pruneResolvedCandidates(stored && stored[BRAND_CANDIDATES_STORAGE_KEY], brands);
    const next = mergeBrandCandidate(cleaned, candidate);
    await chrome.storage.local.set({ [BRAND_CANDIDATES_STORAGE_KEY]: next });
  } catch (err) {
    // A review queue is an observer. A failure here costs a queue entry and
    // nothing else.
  }
}

/**
 * The diagnostic session for the request currently being handled.
 *
 * Module-level, not local to buildProductPayload, because of a real
 * gap found in live testing: the session used to be created inside
 * buildProductPayload, which is reached only AFTER the page gate has
 * passed and a product has been identified. So the three earliest and
 * most confusing failures (the gate rejecting a real product page, no
 * product signal after a retry, and the extraction itself throwing)
 * recorded nothing at all. The one case most in need of a captured
 * diagnostic was the one case that never produced one.
 */
let activeDiagnosticSession = null;

function beginDiagnosticSession(adapter) {
  activeDiagnosticSession = createDiagnosticSession({
    url: location.href,
    hostname: location.hostname,
    // Adapters identify themselves with brandId; there is no `name`
    // field. Reading `.name` gave undefined, so every report so far has
    // claimed no adapter was registered even on Old Navy, where one is.
    adapterName: (adapter && adapter.brandId) || null,
    now: Date.now(),
  });
  return activeDiagnosticSession;
}

/**
 * Records one final step naming how this request ended, then finishes
 * and persists the session. Called on EVERY terminal path, including
 * the ones that never reach extraction, so a report always exists to
 * copy no matter which stage failed.
 */
async function endDiagnosticSession(session, outcomeName, outcomeData) {
  if (!session) return;
  recordStageSafely(session, outcomeName, () => outcomeData, Date.now());
  finishSession(session, Date.now());
  // A finished session is no longer the active one. Without this, the
  // `activeDiagnosticSession || beginDiagnosticSession(...)` fallback in
  // buildProductPayload keeps appending to a session that has already
  // been finished and saved, so every later run's steps pile onto the
  // first run's report and reading it back gives whichever stage
  // happened first, from a completely different visit. Caught by a test
  // asserting real recorded values rather than merely that a report
  // existed.
  if (session === activeDiagnosticSession) activeDiagnosticSession = null;
  // Phase 452: the last finished record, for a developer-mode capture of this page.
  lastFinishedDiagnosticSession = session;
  await saveDiagnosticSession(session);
}

// Phase 452: the last finished diagnostic record, held in memory only (a capture's
// copy of the reader's diagnostics, read by __measuredCaptureContext() below).
let lastFinishedDiagnosticSession = null;

/**
 * This phase's Fix 2. Best-effort, exactly like saveSizingCache above:
 * a diagnostic that fails to save must never break the real
 * recommendation it was only observing.
 */
async function saveDiagnosticSession(session) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    if (!mayKeepWhatThisPageRead()) return;
    const stored = await chrome.storage.local.get(DIAGNOSTICS_STORAGE_KEY);
    const next = appendDiagnosticSession(stored && stored[DIAGNOSTICS_STORAGE_KEY], session);
    await chrome.storage.local.set({ [DIAGNOSTICS_STORAGE_KEY]: next });
  } catch (err) {
    // Intentionally silent.
  }
}

/**
 * How a person actually gets the report out. Running one line in the
 * product page's own console beats asking someone to reconstruct a
 * six-step chain from memory, and it survives the popup being closed,
 * which is where the failure is seen but not where the extraction runs.
 *
 * Attached to `window` rather than exported because this is the content
 * script's boundary with a human, not with other modules.
 */
if (typeof window !== 'undefined') {
  window.__measuredDiagnostics = async function measuredDiagnostics(which) {
    try {
      const stored = await chrome.storage.local.get(DIAGNOSTICS_STORAGE_KEY);
      const sessions = (stored && stored[DIAGNOSTICS_STORAGE_KEY] && stored[DIAGNOSTICS_STORAGE_KEY].sessions) || [];
      if (which === 'all') return sessions.map(formatDiagnosticReport).join('\n\n----------\n\n');
      return formatDiagnosticReport(sessions[0]);
    } catch (err) {
      return `Could not read diagnostics: ${err && err.message}`;
    }
  };
}

/**
 * The actual DOM-heavy extraction work this cache exists to skip:
 * style classification (needs the full accordion-noise-filtered text)
 * and both chart pipelines (Tier 1/2/3 table matching, plus a named
 * adapter's own real per-listing chart parser). Factored out so the
 * three-tier cache logic below reads as "when do we need to call
 * this," not tangled up with what it actually does.
 *
 * Deliberately does NOT include grid/alphaGrid/productUnavailable —
 * live per-size availability and stock status change far more often
 * than a chart or style classification, and reading them is cheap DOM
 * work regardless of tier, so respondWithProduct() always re-checks
 * those fresh, on every tier, independent of this cache.
 *
 * @returns {Promise<{styleKey:string|null, ambiguous:boolean, sizeChart:object, listingChart:object|null, fitInstructions:object, sourceSnippets:string[], extractionTier:string}>}
 */
async function runFullSizingExtraction(product, adapter, diagnostics) {
  // Every recording below goes through recordStageSafely: assembling a
  // diagnostic fact must never be able to break the extraction it is
  // only observing. See extractionDiagnostics.js for the two real
  // production failures that rule exists because of.
  const mark = (name, build) => recordStageSafely(diagnostics, name, build, Date.now());
  const text = `${product.name} ${product.fullText}`;
  // This phase's Fix 1: the multi-axis classification, not just the
  // single primary key. styleAttributes carries the OTHER real,
  // simultaneously-true facts about the same garment (its lining, its
  // construction, its strap configuration) that used to compete against
  // the cut for one winner and get silently discarded when they lost.
  // Phase 220: the name on its own too, since accessory keywords ("push up
  // pads", "nipple covers") are matched in the name only.
  const classification = classifyStyleAxes(text, { name: product.name });
  const { styleKey, ambiguous, styleAttributes } = classification;
  mark('style classification', () => ({
    styleKey,
    ambiguous,
    primaryAxis: classification.primaryAxis,
    unresolvedAxis: classification.unresolvedAxis,
    tiedBetween: classification.tiedBetween,
    otherAttributes: styleAttributes.map((attribute) => attribute.styleKey),
    // Whether this style routes to the alpha (S/M/L) path lives in
    // styleModifiers.json, which only the popup loads. The popup's own
    // recommendation record at the end of this report names the code
    // path that actually ran, so it is answered there rather than
    // guessed at here.
    classifiedTextLength: text.length,
  }));

  // Phase 431: Target's fragment is fetched once; a shape its adapter doesn't
  // read is handed to the page's chart reader below as the listing's own tables.
  const fragment = (adapter && adapter.readSizeChartFragment) ? await adapter.readSizeChartFragment(document) : null;
  const proseChart = fragment ? fragment.buckets : ((adapter && adapter.readListingSizeChart) ? await adapter.readListingSizeChart(document) : null);
  const fragmentTables = (fragment && !fragment.buckets && fragment.tables) || [];
  mark("this listing's own prose chart", () => ({
    adapterProvidesOne: !!(adapter && adapter.readListingSizeChart),
    bucketsFound: proseChart ? proseChart.length : 0,
    ...(fragment ? { fragmentTablesForThePageReader: fragmentTables.length } : {}),
  }));

  // This phase's Fix 2: Old Navy's Size Guide MODAL — a completely
  // separate, click-triggered capability from the prose accordion
  // above (see retailerAdapters/oldNavy.js's own header comment for
  // the real captured shape). Both chart sources are simply
  // concatenated into ONE listingChart array rather than one replacing
  // the other: chartMatcher.js's matchMeasurementsToChart() already
  // scores a mixed pool of `pairs` and `ranges` buckets together and
  // picks whichever candidate is genuinely the best match, so a
  // product-specific bra-cup mapping (when one exists) and the general
  // apparel dress-size chart (when read) compete fairly on the same
  // real per-listing data — no extra "prefer X over Y" logic needed
  // here, and this naturally means the general chart only ever affects
  // an alpha-sized product in practice, since a band/cup-native style's
  // adjustment path never consults listingChart at all.
  // Phase 24: remember WHY a click-gated chart read came back empty.
  // "This product has no Size Guide" and "the modal was pressed but its
  // content never rendered in time" both produced null, so a timing
  // failure was indistinguishable from genuine absence — and the
  // fallback it degraded into was then cached as this page's final
  // answer. That is what made the same product resolve on one load and
  // fall back on the next, with no way to recover without a reload.
  let chartReadIncomplete = false;
  // The four questions this phase's Fix 2 asks about the modal, answered
  // from the real run rather than reasoned about afterwards: was the
  // trigger found, was it clicked, did content appear, and what
  // happened. triggerAndAwaitContent() already distinguishes
  // 'trigger-not-found' (never clicked anything) from
  // 'content-never-appeared' (clicked, waited, nothing usable arrived),
  // and reports how many attempts it spent; that distinction was
  // previously written only to console.info, where nobody was looking.
  // This phase's Fix 1 (real waste, measured on a live Old Navy
  // extraction): the modal read used to run unconditionally, with no
  // reference to what the prose chart above had already found. On a
  // real "Cotton Cami Bralette" the prose chart returned six usable
  // buckets, a complete answer, and the modal step then still pressed
  // the Size Guide trigger three times and spent 12,855ms failing with
  // content-never-appeared. The final recommendation was correct purely
  // because step 6 already had it. Those 12.8 seconds bought nothing,
  // and they are the dominant cost of the whole extraction.
  //
  // The modal is a FALLBACK, so it now runs only when the prose chart
  // did not already produce a chart that can answer. "Can answer" means
  // at least two buckets: a one-bucket chart cannot discriminate
  // between sizes, since every measurement matches the only option, so
  // it is not yet a reason to stop looking for a real one.
  //
  // Deliberately written against the generic capability rather than
  // against Old Navy: any adapter carrying both readers gets this, and
  // today Old Navy is the only one that does.
  //
  // Phase 447 (Dan's decision, 2026-10-19): read it beside the prose chart
  // too. The prose lines list bra sizes; where they don't list hers, her
  // measurements decide (chartMatcher.js chartForHer()), and only the Size
  // Guide has them. Her size isn't known here, and pressing the trigger only
  // when her size is missing from the lines would tell the store something
  // about it, so every listing with both is read the same way. Read live on
  // 2026-10-19 the Size Guide opened at the first press (1.3 s to 1.9 s); a
  // failed read here leaves the lines' answer standing, so it never marks the
  // chart read incomplete.
  const proseChartCanAnswer = !!proseChart && proseChart.length >= MIN_BUCKETS_FOR_A_USABLE_CHART;
  const modalStartedAt = Date.now();
  let modalResult = null;
  let modalSkippedReason = null;
  let modalChart = null;
  if (adapter && adapter.readSizeGuideChart) {
    modalChart = await adapter.readSizeGuideChart(document, (line, result) => {
      modalResult = result;
      if (!proseChartCanAnswer && result && !result.ok && (result.reason === 'content-never-appeared' || result.deadlineReached)) chartReadIncomplete = true;
      if (typeof console !== 'undefined') console.info(line);
    }, answerDeadlineAt !== null ? { deadlineAt: answerDeadlineAt } : undefined);
  }
  mark('click-triggered Size Guide modal', () => ({
    adapterProvidesOne: !!(adapter && adapter.readSizeGuideChart),
    // Stated outright rather than left as an absent step, for the same
    // reason the cache skip is: silence reads as "never attempted",
    // which is a different and more alarming thing than "not needed".
    skipped: !!modalSkippedReason,
    whySkipped: modalSkippedReason,
    // Phase 35 Part 1 (real diagnostic bug, found while confirming a
    // live timesClicked:0 result): this was derived from
    // `reason !== 'trigger-not-found'`, which is true whenever the read
    // SUCCEEDED. But triggerAndAwaitContent short-circuits on content
    // that is already present BEFORE it ever looks for the trigger, so
    // that path reported "triggerFound: true" about an element nobody
    // had searched for. A report is worth less than nothing if it
    // asserts facts that were never established.
    triggerFound: !modalResult
      ? null
      : (modalResult.ok && modalResult.attempts === 0
        ? 'not looked for, usable content was already present'
        : modalResult.reason !== 'trigger-not-found'),
    timesClicked: modalResult ? modalResult.attempts : null,
    contentAppeared: modalResult ? !!modalResult.ok : null,
    whyItFailed: (modalResult && !modalResult.ok) ? modalResult.reason : null,
    bucketsParsed: modalChart ? modalChart.length : 0,
    tookMs: Date.now() - modalStartedAt,
  }));
  const listingChart = (proseChart || modalChart) ? [...(proseChart || []), ...(modalChart || [])] : null;

  const currentLineSignal = adapter && adapter.detectProductLine ? adapter.detectProductLine(location.pathname) : null;
  const lineAliases = adapter ? adapter.lineAliases : null;
  // Phase 21 Part 2: open a click-triggered chart modal first when this
  // site has one configured, then read it, then put the page back.
  const genericChartStartedAt = Date.now();
  const weOpenedChartModal = await openChartTriggerIfConfigured();
  const { tier2Candidates, tier3Candidates } = readChartCandidates();
  // Phase 22 Fix 1: dismiss whenever WE pressed the trigger, including
  // when the read then failed — leaving a modal we opened sitting on
  // the user's screen was the most visible form of this bug.
  if (weOpenedChartModal && typeof dismissOpenedOverlay !== 'undefined') dismissOpenedOverlay(document);
  const sizeChart = extractSizeChart({ tier2Candidates, tier3Candidates }, currentLineSignal, lineAliases);
  mark('generic size-chart table scan', () => ({
    weOpenedAModalOurselves: weOpenedChartModal,
    // Both are genuinely null, not empty, on a host with no adapter
    // configured, which is the common case for any retailer this
    // project has not been pointed at yet.
    tier2CandidatesFound: tier2Candidates ? tier2Candidates.length : 0,
    tier3CandidatesFound: tier3Candidates ? tier3Candidates.length : 0,
    productLine: currentLineSignal,
    resolvedTier: sizeChart.tier,
    // sizeDataExtractor's own vocabulary: a non-empty note with a null
    // tier means "tables were found but none could be confidently
    // matched," which is a completely different problem from "no table
    // exists on this page at all" (null tier, empty note).
    note: sizeChart.note || '(none)',
    producedAChart: !!sizeChart.chart,
    tookMs: Date.now() - genericChartStartedAt,
  }));

  // Phase 369, Part 1: every size-chart table on the page, closed modals and
  // drawers included, read into rows. Which one is this listing's, and what it
  // is for, waits for the listing's own sizes (choosePageSizeChart()).
  const pageChartsStartedAt = Date.now();
  let pageSizeCharts = [];
  // Phase 382 (C35): a failure reading them is said in the diagnostics, where
  // it was swallowed into "no tables" (no answer changes: none is read either way).
  let pageSizeChartsError = null;
  try { pageSizeCharts = readPageSizeChartTables(); } catch (err) { pageSizeCharts = []; pageSizeChartsError = String((err && err.message) || err); }
  try { pageSizeCharts = pageSizeCharts.concat(readFragmentChartTables(fragmentTables)); } catch (err) { pageSizeChartsError = pageSizeChartsError || String((err && err.message) || err); }
  mark("size-chart tables on this page, closed ones included", () => ({
    tablesRead: pageSizeCharts.length,
    ...(pageSizeChartsError ? { error: `the tables could not be read: ${pageSizeChartsError}` } : {}),
    tables: pageSizeCharts.map((t) => ({ source: t.source, heading: t.heading, visible: t.visible, rows: t.chart.rows.length, measures: t.chart.measures, unit: t.chart.unit, bandCupLists: t.chart.hasCovers })),
    tookMs: Date.now() - pageChartsStartedAt,
  }));

  // This phase's Fix 1: deterministic band/conditional/vague
  // classification, computed here (not just left to styleAdjustment.js
  // downstream) so it's part of what this cache actually stores, per
  // this phase's own spec — cheap to compute (pure regex matching), so
  // caching it is about auditability/consistency, not performance.
  const fitInstructions = parseFitInstructions(product.fullText);

  // A later phase's Part 2 (source-evidence auditability): which real
  // extraction path actually produced this result — see
  // sizeDataExtractor.js's own doc comment for the four-category
  // vocabulary this maps onto.
  const extractionTier = deriveExtractionTierLabel(sizeChart, listingChart);

  // The specific text this extraction was actually based on — a real
  // chart-content or copy change is what should invalidate a stale
  // entry, not the page merely being old.
  const sourceSnippets = [text, JSON.stringify(sizeChart.chart), JSON.stringify(listingChart), pageSizeCharts.map((t) => t.chart.rows.map((r) => [Object.values(r.sizes).map((s) => s.key).join('|'), r.underbust && r.underbust.range, r.bust && r.bust.range, r.covers && r.covers.sizes.join('|')].join(';')).join('/')).join('//')];

  mark('extraction finished', () => ({
    extractionTier,
    // The pooled bucket count the popup's chart matcher will actually
    // see. Zero here with a style that needs a chart is the single most
    // informative failure signal in the whole report.
    listingChartBuckets: listingChart ? listingChart.length : 0,
    chartReadIncomplete,
    fitInstructionsFound: Object.keys(fitInstructions || {}).filter((key) => fitInstructions[key]),
  }));

  return { styleKey, ambiguous, styleAttributes, sizeChart, listingChart, pageSizeCharts, fitInstructions, sourceSnippets, extractionTier, chartReadIncomplete };
}

/**
 * Phase 364, Part 7: the size options, waited for.
 *
 * The page's sizes are read once, synchronously, at the start of
 * buildProductPayload(), and that answer is kept for the page's life. The
 * #267-#271 merge found Amazon building its size list after load: on a cold
 * first load the list read empty, and the popup could answer from nothing. So
 * where the page shows a size control and none of the readers yet reads a size
 * from it, the read waits, polling, until one does; or until the page has
 * been quiet for SIZE_OPTIONS_QUIET_MS, so a page whose sizes are simply not
 * readable (Macy's today) costs well under a second; or SIZE_OPTIONS_WAIT_MS
 * at most. A page with sizes already there, or with no size control at all,
 * is not delayed.
 *
 * @returns {Promise<{ready:boolean, sizeControl:boolean, waitedMs:number}>}
 */
const SIZE_OPTIONS_WAIT_MS = 3000;
const SIZE_OPTIONS_POLL_MS = 150;
const SIZE_OPTIONS_QUIET_MS = 700;

/**
 * Phase 381 (P22): how long, from the popup's ask, an answer has before the
 * popup stops waiting for it (src/popupPanelState.js DEFAULT_TIMEOUT_MS, 20 s,
 * less 2.5 s for the popup to render what arrives). Every wait after the gate
 * (the size list, a chart's trigger and its tries) is cut to what is left:
 * Victoria's Secret's and Old Navy's added up to 22.75 s, and an answer that
 * late was never shown. A chart not read in time is marked incomplete, as a
 * chart that timed out always has been, so the next popup open tries it again.
 * src/domTrigger.test.js holds this under the popup's own limit.
 */
const ANSWER_BUDGET_MS = 17500;

/**
 * Phase 381 (K33): on a host whose sizes' stock comes from the answer the page
 * fetches after loading (siteAdapters.js `pageChildStock`, Target;
 * src/pageChildStock.js), waits for that answer, polling, up to
 * PAGE_CHILD_STOCK_WAIT_MS and never past the answer's deadline. Target's page
 * asks for it right after load, so only a popup opened in that first moment
 * waits; where it still hasn't come, the chips' stock is read as unknown
 * (readSizeSelectorCandidates(), `stockUnread`) and the answer is kept
 * provisional, read again at the next open.
 *
 * @returns {Promise<{declared:boolean, arrived:boolean, waitedMs:number}>}
 */
const PAGE_CHILD_STOCK_WAIT_MS = 3000;
async function waitForPageChildStock() {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const declared = siteConfig && siteConfig.pageChildStock;
  if (!declared || !siteConfig.madePairsJson) return { declared: false, arrived: false, waitedMs: 0 };
  const started = Date.now();
  while (!readPageChildStock(declared) && Date.now() - started < PAGE_CHILD_STOCK_WAIT_MS && answerTimeLeft() > SIZE_OPTIONS_POLL_MS) {
    await new Promise((resolve) => setTimeout(resolve, SIZE_OPTIONS_POLL_MS));
  }
  return { declared: true, arrived: !!readPageChildStock(declared), waitedMs: Date.now() - started };
}
let answerDeadlineAt = null;
const answerTimeLeft = () => (answerDeadlineAt === null ? Infinity : answerDeadlineAt - Date.now());
function sizeOptionsReadable(adapter) {
  if (adapter && adapter.readAvailableSizeGrid) {
    try { if (adapter.readAvailableSizeGrid()) return true; } catch (err) { /* read as not yet */ }
  }
  // Phase 364 and 365 merged: on Walmart, Macy's and Nordstrom the page's own
  // product data gives the sizes (readRetailerSizeOptionsForPage()), which the
  // harvest below never reads there, so a page it reads is not waited on.
  if (readRetailerSizeOptionsForPage().ok) return true;
  const clusters = readSizeSelectorCandidates();
  const buttons = clusters.filter((cluster) => !cluster.some((item) => item.fromSelect));
  return !!((typeof selectSizeSelectorGrid === 'function' && selectSizeSelectorGrid(clusters))
    || (typeof selectAlphaSizeSelectorGrid === 'function' && selectAlphaSizeSelectorGrid(buttons, null))
    || (typeof selectSplitBandCupSelectorGrid === 'function' && selectSplitBandCupSelectorGrid(clusters)));
}
function pageShowsSizeControl() {
  return !!document.querySelector('[aria-label*="size" i], [class*="size-select" i], select[name*="size" i], [id*="size_name" i]');
}
async function waitForSizeOptions(adapter) {
  const started = Date.now();
  if (sizeOptionsReadable(adapter)) return { ready: true, sizeControl: true, waitedMs: 0 };
  if (!pageShowsSizeControl()) return { ready: false, sizeControl: false, waitedMs: 0 };
  let lastChange = Date.now();
  let observer = null;
  try {
    observer = new MutationObserver(() => { lastChange = Date.now(); });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
  } catch (err) { observer = null; }
  try {
    // Phase 381 (P22): and never past the answer's deadline.
    while (Date.now() - started < SIZE_OPTIONS_WAIT_MS && answerTimeLeft() > SIZE_OPTIONS_POLL_MS) {
      await new Promise((resolve) => setTimeout(resolve, SIZE_OPTIONS_POLL_MS));
      if (sizeOptionsReadable(adapter)) return { ready: true, sizeControl: true, waitedMs: Date.now() - started };
      if (Date.now() - lastChange >= SIZE_OPTIONS_QUIET_MS) break;
    }
  } finally {
    if (observer) observer.disconnect();
  }
  return { ready: sizeOptionsReadable(adapter), sizeControl: true, waitedMs: Date.now() - started };
}

async function buildProductPayload(product, forceFresh, session) {
  if (!product) {
    return { ok: false, reason: 'no-product-signal' };
  }

  const adapter = getActiveAdapter();
  // Phase 364, Part 7: sizes that are still being built are waited for, briefly.
  const sizeOptionsWait = await waitForSizeOptions(adapter);
  // Phase 381 (K33): and on a host whose sizes' stock is the page's own
  // deferred answer (Target), that answer, briefly.
  const pageStockWait = await waitForPageChildStock();
  // Phase 440: on a host declaring it (Marie Jo), the page served at this
  // address where the drawn one describes another colour.
  let servedPageData;
  try {
    servedPageData = await readServedPageDataForPage();
  } catch (err) {
    servedPageData = { outcome: `crashed (${err && err.name}), so the page is read as it is` };
  }

  // Record what every step of the chain actually did, so one
  // reproduction on a real browser answers "which step broke" instead
  // of narrowing it by elimination across several rounds. See
  // src/extractionDiagnostics.js for why.
  //
  // Continues the session the message handler already opened (so the
  // page gate's own result is part of the same report), and starts one
  // when this function is called directly, as the DOM test harness
  // does.
  //
  // Phase 39: the caller passes its own session explicitly where it can.
  // The global is a fallback, and it is genuinely unsafe on the delayed
  // retry path below, which resumes 300ms later by which time a forced
  // re-check may have installed a different session as the active one.
  const diagnostics = session || activeDiagnosticSession || beginDiagnosticSession(adapter);
  recordStageSafely(diagnostics, 'product read from the page', () => ({
    productName: product.name,
    productId: product.id || '(none found, so caching does not apply to this page)',
    source: product.source,
    fullTextLength: (product.fullText || '').length,
    // Phase 47: where the name and the classified text actually came from.
    //
    // fullTextLength alone was reported for several phases and was not
    // enough. On Amazon it read in the tens of thousands and nobody could
    // tell from a report whether that was a rich product description or the
    // generic accordion walk sweeping up the whole page, which is what it
    // was. The size only means something alongside its source.
    productTextFrom: (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]
      && SITE_ADAPTERS[location.hostname].descriptionSelectors)
      ? "this host's own declared description regions"
      : 'the generic accordion and disclosure walk',
    contentMayBeIncomplete: !!product.contentMayBeIncomplete,
  }), Date.now());

  // Fix 1: prefer an adapter's own (already-verified) live-selector
  // reading when one exists and actually found something — for
  // Victoria's Secret today, that means unchanged, byte-identical
  // behavior. Only fall back to the generic, no-adapter-needed
  // extractor when the adapter path found nothing (no adapter
  // registered at all, or its selector genuinely wasn't found this
  // load) — this is what actually closes the real Old Navy gap:
  // content.js used to call adapter.readAvailableSizeGrid() only
  // `if (adapter)`, meaning ANY unconfigured retailer's real,
  // fully-rendered size selector was never read at all.
  //
  // This phase's Fix 2 (local sizing cache): grid/alphaGrid, below,
  // and productUnavailable/brandId, near the bottom, are deliberately
  // NEVER cached — live per-size availability and stock status change
  // far more often than a chart or style classification, and reading
  // them is cheap DOM work regardless of tier, so they're always
  // re-checked fresh here, on every visit, independent of the cache
  // tier resolved below.
  // Phase 457: with the block of the page re-read at this address, where one was (Victoria's Secret).
  const adapterGrid = (adapter && adapter.readAvailableSizeGrid) ? adapter.readAvailableSizeGrid(undefined, undefined, servedPageScriptText('clientProps')) : null;
  // Phase 365: on Walmart, Macy's and Nordstrom, the listing's own product
  // data gives the size options for the colour on screen, and they replace the
  // harvest, which reads none of those pages. Where it refuses, the harvest
  // stands exactly as before.
  const retailerSizeOptions = readRetailerSizeOptionsForPage();
  const selectorClusters = retailerSizeOptions.ok ? [retailerSizeOptions.options] : readSizeSelectorCandidates();
  // Phase 381: where the page shows no size row any reader reads, the sizes its
  // own variation tree names, with the page's own stock for each
  // (readTreeSizeOptionsForPage(), Target; target-1011548023).
  let treeSizeOptions = null;
  if (!retailerSizeOptions.ok && !(selectSizeSelectorGrid(selectorClusters)
    || selectAlphaSizeSelectorGrid(selectorClusters.filter((cluster) => !cluster.some((item) => item.fromSelect)), null)
    || selectSplitBandCupSelectorGrid(selectorClusters))) {
    treeSizeOptions = readTreeSizeOptionsForPage();
    if (treeSizeOptions.options) selectorClusters.push(treeSizeOptions.options);
    // Phase 450: or its bands and cups, as two rows.
    else if (treeSizeOptions.rows) treeSizeOptions.rows.forEach((row) => selectorClusters.push(row));
  }
  // Phase 366, Part 7: each option's own text, kept beside the label every
  // reader after this may rename (a brand's letters, a relabelled size), so the
  // popup can print the store's own label (src/sizeDataExtractor.js
  // _sdePrintedLabels()). A copy of each option, so a remembered read (the
  // retailer data's) is never changed in place.
  selectorClusters.forEach((cluster, i) => {
    selectorClusters[i] = cluster.map((item) => (item && typeof item.printed !== 'string' ? { ...item, printed: item.label } : item));
  });
  recordStageSafely(diagnostics, "the listing's own product data", () => (retailerSizeOptions.ok
    ? { read: true, source: retailerSizeOptions.source, colour: retailerSizeOptions.colour, brand: retailerSizeOptions.brand, sizes: retailerSizeOptions.options.length, soldOut: retailerSizeOptions.options.filter((o) => o.disabled).length }
    : { read: false, reason: retailerSizeOptions.reason, ...(treeSizeOptions ? { sizesFromThePagesVariationTree: treeSizeOptions.outcome } : {}) }), Date.now());
  // Three readers, most-specific first, the same shape chart-reading
  // uses. Phase 31 added the third: ThirdLove and SKIMS present the
  // size selector as TWO clusters (bands, then cups) rather than one
  // cluster of combined "34C" tokens, and the combined reader returns
  // null on that shape. Their sold-out marking was being detected
  // correctly and then discarded along with the whole cluster, which is
  // the real reason those retailers reported no availability data at
  // all. See PHASE31-AVAILABILITY-INVESTIGATION.md.
  // Phase 142: the band/cup grid itself is built just below the brand
  // lookup, because reading it correctly now depends on whose letters the
  // page prints.

  // Fix 2 (an earlier phase): the alpha-sized (S/M/L) sibling of the
  // band/cup grid above — a real, live selector for an alpha-sized
  // style (Old Navy's own bralette S/M/L/XL/XXL/2X cluster, live-
  // confirmed 2026-09-08) deserves the same real availability answer a
  // band/cup product gets, not a silent dead end. Runs against the
  // SAME raw clusters — a product only has one selector shape or the
  // other in practice.
  // Phase 40: one read of brands.json serves both the label aliases and the
  // brand identity below, rather than two independent lookups that could
  // disagree about who this retailer is.
  // Phase 41: it also carries HOW the brand was identified, so the hostname
  // path and the read-it-off-the-page path stay distinguishable in a report
  // instead of collapsing into one undifferentiated "we knew the brand".
  const brandMatch = await loadBrandEntry(product);
  // Phase 350: on a host that prints every brand in this project's letters
  // (Next's US store), the brand's own cup_display is not applied.
  const hostPrintsThisProjectsCupLetters = !!((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).printsThisProjectsCupLetters;
  const brandEntry = (typeof entryForHostCupLetters === 'function')
    ? entryForHostCupLetters(brandMatch.entry, (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null)
    : brandMatch.entry;
  // Phase 369: the harvest now keeps a letter with a modifier over eight
  // characters ("Large Plus"); for a brand on record those are set aside here,
  // so every reader sees that listing's options exactly as before.
  // Phase 426: except a brand whose own record says its listings sell them as
  // sizes (Knix's "S+", "M++": sizeDataExtractor.js brandReadsModifiedLetters()).
  const brandSellsModifiedLetters = !!brandEntry && typeof brandReadsModifiedLetters === 'function' && brandReadsModifiedLetters(brandEntry);
  if (brandEntry && !brandSellsModifiedLetters) {
    selectorClusters.forEach((cluster, i) => {
      selectorClusters[i] = cluster.filter((item) => !(item && item.modifiedLetter));
    });
  }
  // Phase 355: plus the brand's letter sizes that each cover a band and cup
  // range (brands.json cup_group_sizes), read as sizes with their own stock.
  const cupGroupAliases = (typeof aliasesWithCupGroupSizes === 'function')
    ? aliasesWithCupGroupSizes((brandEntry && brandEntry.size_label_aliases) || null, brandEntry && brandEntry.cup_group_sizes)
    : ((brandEntry && brandEntry.size_label_aliases) || null);
  // Phase 414 (Phase 409's fix 7): letter sizes printed with the cups each is
  // made for ("Medium B/C"), for a brand with no cup-group record of its own:
  // each reads as its letter, and its cups go to the popup (alphaGrid.letterCupRanges).
  const letterCupRanges = (!(brandEntry && brandEntry.cup_group_sizes) && typeof letterCupRangeAliases === 'function')
    ? letterCupRangeAliases(selectorClusters.flat().map((o) => o && o.label), cupGroupAliases)
    : null;
  // Phase 426: letter sizes printed with one fit word, the same on every option
  // (Hotmilk's "M Busty", "S Regular"): each reads as its letter, and the fit is
  // kept for the cups its own fit option names (readFitOptions(), below).
  const letterFits = (!letterCupRanges && typeof letterFitAliases === 'function')
    ? letterFitAliases(selectorClusters.flat().map((o) => o && o.label), cupGroupAliases)
    : null;
  const sizeLabelAliases = letterCupRanges ? letterCupRanges.aliases : (letterFits ? letterFits.aliases : cupGroupAliases);

  // Phase 373, Part 2: European band/cup labels ("70B", "EU 75C", "FR 90B",
  // "IT 2B") renamed to the US sizes they are, through the brand's own chart or
  // the project's EU/FR/IT band table, before any reader sees them
  // (src/europeanBandLabels.js says when a listing's labels count as European
  // and which cups are read). Each option keeps its printed text, which the
  // popup shows. A label no published source converts is left as printed, which
  // reads as no size, as before. Every other listing is untouched.
  let europeanBands = null;
  if (typeof europeanBandRelabels === 'function') {
    try {
      europeanBands = europeanBandRelabels(selectorClusters.flat().map((o) => o && o.label).filter(Boolean), brandEntry);
    } catch (err) {
      europeanBands = null;
    }
    if (europeanBands && Object.keys(europeanBands.renamed).length) {
      // Phase 427: a label the brand declares its own mislabel (Livy's "34B"
      // among its French sizes, src/europeanBandLabels.js `strays`) keeps its
      // place and is marked unread, as cupDisplay.js marks a label it can't
      // read, so no reader takes it for the US size it looks like.
      const strays = europeanBands.strays || [];
      selectorClusters.forEach((cluster, i) => {
        selectorClusters[i] = cluster.map((item) => (item && Object.prototype.hasOwnProperty.call(europeanBands.renamed, item.label)
          ? { ...item, label: europeanBands.renamed[item.label], europeanBand: europeanBands.system }
          : (item && strays.includes(item.label) ? { ...item, disabled: true, unreadCup: true, printedDisabled: !!item.disabled, europeanStray: true } : item)));
      });
    }
  }
  recordStageSafely(diagnostics, 'European band labels', () => (europeanBands
    ? { system: europeanBands.system, decidedBy: europeanBands.decidedBy, renamed: Object.keys(europeanBands.renamed).length, unread: europeanBands.unread.slice(0, 20) }
    : { system: null }), Date.now());

  // Phase 142: a brand that prints its own cup letters on its size selector
  // (Montelle's bare E and F, Honey Birdette's DD/E and DDD/F, both live and
  // both read) has them renamed into this project's letters by
  // src/cupDisplay.js BEFORE the parsers see them. The parsers know only our
  // letters, so they used to drop those options, and the stock check then
  // "substituted" a shopper away from a size the listing really sells. Only
  // the band/cup readers get the renamed labels. An adapter's own grid is
  // unchanged, and so is the alpha reader below.
  //
  // Phase 205: whose letters the page prints can change within a visit.
  // Panache's US store opens in our letters, but its US | UK toggle relabels the
  // same buttons in UK letters without a reload (Phase 198). On a host whose
  // siteAdapters.js entry declares that toggle, its state at this moment picks
  // the reading, through src/cupDisplay.js readerEntryForSizeToggle(). A toggle
  // whose state cannot be told gives the band/cup readers no options at all.
  //
  // Phase 341: and the path, because a store can serve a whole storefront in
  // the other system and print no toggle on it. Freya's, Fantasie's and
  // Elomi's /uk/ and /row/ pages are in UK letters and say so nowhere in the
  // DOM; the host declares that with whenNoToggle.
  const sizeToggle = (typeof readerEntryForSizeToggle === 'function')
    ? readerEntryForSizeToggle(
      brandEntry,
      (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) ? SITE_ADAPTERS[location.hostname].sizeSystemToggle : null,
      readSizeSystemToggleButtons(),
      location.pathname
    )
    : { entry: brandEntry, state: null, refused: false };
  // Phase 363, Part 2: a brand that declares no lettering of its own, and a
  // seller Measured does not recognise, is read in the lettering this listing's
  // own set of cup letters chooses (src/cupLetterSequence.js), where it
  // chooses one. UK letters by the letters themselves (FF, GG and the like, no
  // DDD) for any such brand; the two readings the benchmark's evidence chose
  // for a set that cannot tell (E with no DD; DD and F with no E) only for a
  // seller with no brands.json entry, since a recognised brand's record is
  // where its letters are decided (Huit's and La Perla's decline exactly this).
  // Not on a host with a declared letter toggle, whose state already decides.
  // Everything else is read exactly as before.
  const ownListingCupLettering = (sizeToggle.state === null && !sizeToggle.refused
    && typeof readListingCupLettering === 'function' && typeof cupLettersPrinted === 'function')
    ? readListingCupLettering(cupLettersPrinted((selectorClusters || []).flat().map((o) => o && o.label)),
      // Phase 414: the labels counted, so a stray DDD in a UK listing is told apart.
      (typeof cupLetterCounts === 'function') ? cupLetterCounts((selectorClusters || []).flat().map((o) => o && o.label)) : null,
      // Phase 470: a host declaring what its E means (next (US)).
      (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null)
    : null;
  // Phase 454 (brand research 3): a brand whose listings print UK letters at
  // this store, by its record (brands.json `cup_letters_at_stores`: Freya,
  // Fantasie, Elomi and Panache at the US stores read on 2026-10-21), is read
  // in UK letters where the listing's own letters can't say: E alone, D to F,
  // or none read yet. The listing's own letters still decide where they do
  // (src/cupLetterSequence.js brandStoreCupLettering()). Not on a host with a
  // declared letter toggle, whose state already decides.
  const brandStoreLettering = (sizeToggle.state === null && !sizeToggle.refused && brandMatch.entry
    && typeof brandStoreCupLettering === 'function' && typeof cupLettersPrinted === 'function')
    ? brandStoreCupLettering(sizeToggle.entry, location.hostname,
      cupLettersPrinted((selectorClusters || []).flat().map((o) => o && o.label)), ownListingCupLettering)
    : null;
  const listingCupLettering = brandStoreLettering || ownListingCupLettering;
  // Phase 367, Part 3: and for a brand declaring letters of its own, where the
  // listing's only add to them (src/cupDisplay.js
  // listingLettersExtendBrandLetters(): Nordstrom's SKIMS listing prints SKIMS's
  // DD as E, a letter SKIMS never prints). A recognised brand declaring nothing
  // is still read as before.
  const brandDeclaresLetters = !!(brandMatch.entry && sizeToggle.entry && sizeToggle.entry.cup_display);
  // Phase 433 (the final audit's M-1): and for a recognised brand whose entry
  // records no cup vocabulary at all (no cup_display, no cup_ladder, no
  // cup_letters_by_listing), the listing's own lettering evidence decides, as
  // for a seller with no entry. Kohl's Dominique Maxine (kohls-5188206) prints
  // E, F, G, H, I with no DD: its F, her 32DDD, was read as this project's F and
  // its G shown to her, a cup too big. A recorded vocabulary still overrules it
  // (src/cupLetterSequence.js listingLetteringDecides()).
  let readerEntry = (listingCupLettering && typeof listingLetteringDecides === 'function'
    && listingLetteringDecides(listingCupLettering, brandMatch.entry ? sizeToggle.entry : null, !!brandMatch.entry)
    && typeof entryForListingCupLetters === 'function')
    ? entryForListingCupLetters(sizeToggle.entry, listingCupLettering)
    : sizeToggle.entry;
  // The entry the listing's own lettering chose, before any letters are named
  // unread below: only that lettering is handed to the popup to show sizes in.
  const letteredEntry = readerEntry;
  // Phase 373, Part 3 (Dan's decision): a brand whose listings' own letters
  // decide (brands.json `cup_letters_by_listing`, Wonderbra: two companies under
  // one name). UK letters are read above, by the letters. Otherwise the listing
  // is read in this project's letters, and the letters it prints that no marker
  // explains are left unread, one by one, rather than the whole list refused
  // (Phase 199) or guessed: with DD or DDD printed (this project's US letters),
  // its E and F; with neither, every letter past D (Hanesbrands' A to I with E
  // and F, whose E, F, G and H nobody has established). A to D, and DD and DDD
  // where printed, read as ours.
  if (readerEntry === sizeToggle.entry && sizeToggle.entry && sizeToggle.entry.cup_letters_by_listing === true
    && sizeToggle.state === null && !sizeToggle.refused && typeof cupLettersPrinted === 'function') {
    const printed = cupLettersPrinted((selectorClusters || []).flat().map((o) => o && o.label));
    const usMarked = printed.some((l) => l === 'DD' || l === 'DDD' || l === 'DDDD');
    const unread = usMarked
      ? printed.filter((l) => l === 'E' || l === 'F')
      : (printed.some((l) => l === 'E' || l === 'F') ? printed.filter((l) => !['AAA', 'AA', 'A', 'B', 'C', 'D'].includes(l)) : []);
    if (unread.length) readerEntry = { ...sizeToggle.entry, cup_letters_unread: { letters: unread, reason: 'listing letters no marker explains' } };
  }
  // Phase 367, Part 3: where the listing's letters extended the brand's own,
  // which letters they added, so a size read through one of them, and only
  // such a size, is rated as a reading the listing does not state
  // (src/styleAdjustment.js withListingCupLetters()).
  const extended = (brandDeclaresLetters && letteredEntry !== sizeToggle.entry && typeof listingLettersExtendBrandLetters === 'function')
    ? listingLettersExtendBrandLetters(sizeToggle.entry, listingCupLettering)
    : null;
  // Phase 373: a lettering is handed on only where one was taken; letters named
  // unread (a brand whose listings' letters decide) are shown as printed.
  // Phase 437 (the live sweep): and where the page printed no cup letters to
  // choose one (Panache's store draws its cup row only once a band is chosen),
  // the lettering the store's own declared state gives (siteAdapters.js
  // `sizeSystemToggle`: Panache's store prints UK letters on every page), so
  // her size is shown in the store's letters, "32E" for her 32DDD, never a
  // "32DDD" its cup row never prints. A brand declaring letters of its own
  // keeps them.
  const storeLettering = (!listingCupLettering && sizeToggle.entry && sizeToggle.entry.cup_display && sizeToggle.entry.cup_display.vocabulary
    && !(brandMatch.entry && brandMatch.entry.cup_display))
    ? { vocabulary: sizeToggle.entry.cup_display.vocabulary, decidedBy: 'store' } : null;
  const listingCupLetters = letteredEntry === sizeToggle.entry ? storeLettering
    : (extended ? { ...listingCupLettering, decidedBy: 'brand', added: extended.added, brandName: sizeToggle.entry.display_name || null } : listingCupLettering);
  // Phase 209: a listing can relist some of its own sizes under a second letter
  // system, per colour. Bare Necessities' Dream Comfort in Cameo Rose prints UK
  // 36F's bra as "36G (36I US)" as well. The page's own variant barcodes say
  // which, through src/cupDisplay.js findRelabelledSizes(), and those options
  // are read as the size the barcode names or refused.
  const listingVariants = (!sizeToggle.refused && typeof findRelabelledSizes === 'function') ? readListingVariants() : null;
  const relabels = listingVariants
    ? findRelabelledSizes(listingVariants.variants, listingVariants.colour, readerEntry)
    : null;
  const bandCupClusters = sizeToggle.refused
    ? []
    : ((typeof readSelectorClusters === 'function')
      ? readSelectorClusters(selectorClusters, readerEntry, relabels)
      : selectorClusters);
  // Phase 297: a host that declares stockPairsRequired has said its two rows
  // do not state which combinations exist, so a row marked right through says
  // "nothing is chosen", not "nothing is for sale" (sizeDataExtractor.js).
  const splitOptions = {
    marksStateNothing: !!(typeof SITE_ADAPTERS !== 'undefined'
      && SITE_ADAPTERS[location.hostname]
      && SITE_ADAPTERS[location.hostname].stockPairsRequired === true),
    // Phase 366, Part 6: Target's marks name a pair (see siteAdapters.js).
    marksNameThePair: !!(typeof SITE_ADAPTERS !== 'undefined'
      && SITE_ADAPTERS[location.hostname]
      && SITE_ADAPTERS[location.hostname].splitMarksNameThePair === true),
    // Phase 450 (Dan's brief, item 3): only the selected band's cup chips state a
    // pair where the cup row follows the band, and none on a partner's listing
    // whose own stock answer hasn't arrived (sizeDataExtractor.js).
    cupRowFollowsBand: !!(typeof SITE_ADAPTERS !== 'undefined'
      && SITE_ADAPTERS[location.hostname]
      && SITE_ADAPTERS[location.hostname].cupRowFollowsBand === true),
    unmarkedStatesNothing: unmarkedChipsStateNothing(),
    // Phase 470: rows of one picked size type can draw a single band.
    oneBandRow: !!(_drawnSizeRowsRead && _drawnSizeRowsRead.read && _drawnSizeRowsRead.typePicked),
  };
  // Phase 414 (Phase 409's fix 7): the retailer's own product data states each
  // size's stock, so a list whose every readable size is sold out is read as
  // that (Nordstrom's Honeylove 7965216: 17 of 18 sold out, the one in stock
  // "38 F/G", letters Honeylove's record leaves unread), not as no list.
  const gridRead = adapterGrid
    || selectSizeSelectorGrid(bandCupClusters, { allSoldOutIsAList: retailerSizeOptions.ok === true })
    || selectSplitBandCupSelectorGrid(bandCupClusters, splitOptions);
  // Phase 470: rows of one picked size type say nothing of a size outside them (decideAnswer.js).
  const grid = (gridRead && !retailerSizeOptions.ok && _drawnSizeRowsRead && _drawnSizeRowsRead.read && _drawnSizeRowsRead.typePicked)
    ? { ...gridRead, rowsOfType: _drawnSizeRowsRead.typePicked } : gridRead;
  // Phase 41: which of the three identification paths produced the brand,
  // recorded rather than inferred. Without this, a brand read off a
  // marketplace listing and a brand known from its own hostname look
  // identical in a report, and the new path's behaviour would be
  // unauditable exactly where it is least certain.
  recordStageSafely(diagnostics, 'brand identification', () => ({
    brandId: brandEntry ? brandEntry.id : null,
    brandMatchedVia: brandMatch.matchedVia || '(no brand identified)',
    brandMatchedText: brandMatch.matchedText || null,
    // Phase 52: what the page CLAIMED its brand was, even when nothing
    // matched. Without this, brandMatchedText being null is ambiguous
    // between "no brand text was found on the page" and "brand text was
    // found and no researched entry matched it", and those are completely
    // different situations. A real survey read three pages as extraction
    // failures on exactly that ambiguity: all three had their brand text
    // read correctly, and simply are not researched brands. The information
    // already existed, it went only to the candidate queue and never into
    // the report anyone was reading.
    brandCandidateTextFound: brandMatch.unmatchedCandidate
      ? brandMatch.unmatchedCandidate.text
      : (brandMatch.matchedText || null),
    // Phase 381 (P20): and where Measured's own brand data failed to load,
    // that is what happened, not a page with no brand on it.
    ...(brandMatch.brandDataUnavailable ? { brandDataUnavailable: brandMatch.brandDataUnavailable } : {}),
    meaningOfNoBrand: brandEntry
      ? null
      : brandMatch.brandDataUnavailable
        ? "Measured's own brand data (brands.json) failed to load, so no brand could be identified on any page; the page itself was not the problem"
        : (brandMatch.unmatchedCandidate
        ? "this page named its brand and it is not one this project has researched, so the honest generic size was used. Extraction worked; the brand is simply unknown"
        : 'no brand text was found on this page at all, which is worth checking against the live DOM before trusting'),
    hostname: location.hostname,
    hasRegisteredAdapter: !!getActiveAdapter(),
    meaning: brandEntry
      ? "this brand's own researched formula and data were applied"
      : 'no researched brand matched, so the universal formula was used, which is the honest fallback rather than a failure',
  }), Date.now());

  // Phase 199: the alpha reader and the vocabulary diagnostic see only what
  // they saw before this phase, never a <select> list. Read live on
  // 2026-09-13, ThirdLove's bra page carries two visible "Select Size" selects
  // of XS to 3X, and both belong to the complete-the-look underwear, not the
  // bra. On an alpha-sized listing a select like that could answer for the
  // wrong product. Band/cup reading is what this phase extends.
  const buttonClusters = selectorClusters.filter((cluster) => !cluster.some((item) => item.fromSelect));
  // Phase 364, Part 2: where no letter selector was read, a host whose product
  // data names its sizes, each with the band/cup sizes it covers (CUUP's
  // wireless bras, readListedSizesJsonForPage()), gives the letter grid.
  // Phase 364 and 365 merged: "2XL" to "9XL" are read on a letter list where
  // the listing sells no band/cup size, as on a product-data list (Phase 365).
  // A listing with any band/cup option (Leonisa's bra-and-panty sets, whose
  // panty prints 3XL) reads them as before.
  const noBandCupSizes = !grid && !selectorClusters.some((cluster) => cluster.some((item) => parseSizeToken(item.label)));
  // Phase 369: and a letter with a modifier ("Large Plus") is read as a size of
  // its own, only for a seller Measured does not recognise: a brand on record
  // says how its own "+" sizes read (ThirdLove's, Knix's), and those stay as
  // Phases 35 and 319 left them.
  // Phase 426: and for a brand whose own record says its listings sell them
  // (Knix), each its own size, never its plain letter ("S+" is not "S").
  // Phase 490: and one size from the page's own data is a size row at a store that lists only the sizes it
  // still has (siteAdapters.js `listsOnlySizesLeft`: TJ Maxx's New Balance, one size left).
  const listsOnlySizesLeft = ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).listsOnlySizesLeft === true;
  const buttonAlphaGrid = selectAlphaSizeSelectorGrid(buttonClusters, sizeLabelAliases, { noBandCupSizes, modifiedLetters: noBandCupSizes && (!brandEntry || brandSellsModifiedLetters), listsOnlySizesLeft });
  const alphaGrid = buttonAlphaGrid || readListedSizesJsonForPage().grid;
  // Phase 427 (Dan, 2026-10-12): a listing whose title gives its cup group
  // ("Vital Sports Bra D-DD"): the same bra in another cup group, where the page
  // links it by its own title with only the cup group changed
  // (src/sizeLabelReader.js siblingCupGroupTitles(); Hotmilk's link to its Busty
  // listing is 426's). A related product's link is not the same bra. Read
  // 2026-10-12: neither lululemon's nor Athleta's pages link one.
  if (alphaGrid && !alphaGrid.fitRow && !alphaGrid.listingFit && typeof siblingCupGroupTitles === 'function') {
    try {
      // The product's own name as the page prints it: its heading, or where a
      // page has none its schema.org name element (Cake Maternity's phone page
      // prints "... Nursing Bra (G - K Cup)" in a <p itemprop="name">, its
      // computer page in an <h1>), so both pages read the same title.
      const heading = document.querySelector('h1') || document.querySelector('[itemprop="name"]');
      const title = heading ? (heading.textContent || '').replace(/\s+/g, ' ').trim() : '';
      if (title && title.length <= 200) alphaGrid.productHeading = title;
      const siblings = title ? siblingCupGroupTitles(title, Array.from(document.querySelectorAll('a[href]'), (a) => a.textContent || '')) : [];
      if (siblings.length) alphaGrid.titleCupSiblings = siblings;
    } catch (err) {
      // A page that can't be walked keeps its grid as read.
    }
  }
  if (buttonAlphaGrid && letterCupRanges) buttonAlphaGrid.letterCupRanges = letterCupRanges.ranges;
  // Phase 426: a host whose size options carry no stock mark of their own
  // (siteAdapters.js `sizeOptionsShowNoStock`, Cake Maternity) says nothing
  // about stock through them: the letters stand, their stock is not claimed.
  if (buttonAlphaGrid && ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).sizeOptionsShowNoStock === true) {
    buttonAlphaGrid.stockUnread = true;
    buttonAlphaGrid.stockNotShown = true;
  }
  // Phase 426: the listing's fit options and the cups each names, in this
  // project's letters (read through the brand's or the listing's lettering, as
  // a band/cup option is; a letter that lettering doesn't name is left null).
  // One fit on every letter (Hotmilk): its own fit option's cups hold for every
  // letter, checked as "Medium B/C" is (Phase 414). A fit row beside plain
  // letters (Kindred Bravely): each fit, its cups and its letters' stock, for
  // the popup to name the fit her cup is in.
  const fitCupLadder = (typeof SIZING_CONSTANTS !== 'undefined' && SIZING_CONSTANTS.CUP_LETTERS) || [];
  const fitCupOurs = (cup) => {
    const read = (typeof readSelectorLabel === 'function') ? readSelectorLabel(`34${cup}`, readerEntry) : `34${cup}`;
    const m = /^34([A-Z]+)$/.exec(String(read || '').toUpperCase());
    return m && fitCupLadder.includes(m[1]) ? m[1] : null;
  };
  const fitCupsOf = (option) => {
    const ours = option.cupRange.map(fitCupOurs);
    return ours.every(Boolean) && fitCupLadder.indexOf(ours[0]) <= fitCupLadder.indexOf(ours[1]) ? ours : null;
  };
  // Phase 431 (the contradiction paths Phase 430 couldn't cap): where the letters
  // print their own cups ("Medium B/C"), the fit options aren't read for the
  // answer, which the letters' cups decide; any that print cups are kept, so the
  // popup can see where the two disagree about her cup (decideAnswer.js
  // listingContradiction()).
  if (buttonAlphaGrid && letterCupRanges) {
    const unread = readFitOptions().filter((o) => !o.link).map((o) => ({ label: o.label, cups: fitCupsOf(o) })).filter((o) => o.cups);
    if (unread.length) buttonAlphaGrid.fitOptionsBesideLetterCups = unread;
  }
  if (buttonAlphaGrid && !letterCupRanges) {
    const cupsOf = fitCupsOf;
    const fitOptions = readFitOptions();
    const sameFit = (a, b) => String(a || '').replace(/\s+/g, ' ').toUpperCase() === String(b || '').replace(/\s+/g, ' ').toUpperCase();
    if (letterFits) {
      const own = fitOptions.filter((o) => sameFit(o.fit, letterFits.fit) && !o.link);
      const option = own.length === 1 ? own[0] : null;
      let cups = option ? cupsOf(option) : null;
      // Where its fit option prints no cups, a host that names them in its
      // product titles (siteAdapters.js `fitCupsInTitle`, Hotmilk: "Wirefree
      // Nursing Bra G–M | My Everyday FlexFit Black") gives the listing's cups.
      if (!cups && ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).fitCupsInTitle === true && typeof readSizeLabel === 'function') {
        const lead = String(document.title || '').split('|')[0].trim();
        const range = /\b([A-O]{1,4})\s*[-\u2013\u2014]\s*([A-O]{1,4})\s*$/.exec(lead);
        const read = range ? readSizeLabel(`${range[1]}-${range[2]}`) : null;
        if (read && read.system === 'cup' && Array.isArray(read.cupRange)) cups = cupsOf({ cupRange: read.cupRange });
      }
      // The bra's other fits the page names (Hotmilk links its Busty listing
      // from its Regular one), so the popup can say which holds her cup.
      const otherFits = fitOptions.filter((o) => !sameFit(o.fit, letterFits.fit))
        .map((o) => ({ label: o.label, fit: o.fit, cups: cupsOf(o), link: o.link }));
      buttonAlphaGrid.listingFit = { fit: letterFits.fit, label: option ? option.label : null, cups, otherFits };
    } else {
      const row = fitOptions.filter((o) => !o.link);
      if (new Set(row.map((o) => o.fit)).size >= 2) {
        const stock = readFitLetterStock(row.map((o) => o.label), sizeLabelAliases);
        buttonAlphaGrid.fitRow = row.map((o) => ({
          label: o.label,
          cups: cupsOf(o),
          printedCups: o.cupRange.slice(),
          selected: o.selected,
          ...(stock[o.label] ? { offeredLabels: stock[o.label].offered, availableLabels: stock[o.label].available } : {}),
        }));
      }
    }
  }
  // Phase 383 (Dan's decisions at the merge of Phases 381 and 382, items 1 and
  // 2): where no band/cup or letter row was read, a row of bands alone ("34,
  // 36, 38": the band-only listing), or a listing sold in one size only
  // (src/sizeDataExtractor.js). The popup's engine decides what each means for her.
  // Phase 437: never on a host whose cup row is drawn only once a band is
  // chosen (siteAdapters.js `cupRowAfterBandChoice`, Panache's store): its band
  // row alone is half a split selector, not a listing sold by band.
  const cupRowAfterBandChoice = ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).cupRowAfterBandChoice === true;
  const bandOnlyGrid = (!grid && !alphaGrid && !cupRowAfterBandChoice && typeof selectBandOnlySelectorGrid === 'function')
    ? selectBandOnlySelectorGrid(selectorClusters) : null;
  const oneSizeOption = (!grid && !alphaGrid && !bandOnlyGrid && typeof selectOneSizeOnlyOption === 'function')
    ? selectOneSizeOnlyOption(selectorClusters) : null;
  // Phase 366, Part 2: on Walmart, Macy's and Nordstrom, the same product data
  // holds every other colour. Each option is read through the same readers the
  // colour on screen went through: the brand's and the listing's letters
  // (readSelectorClusters()), then the band/cup or letter token readers. Read
  // option by option, with no cluster-size or majority test, because a list
  // from product data is known to be the listing's sizes (a colour made in one
  // size is still read) and only her own size is looked up in it. Read in the
  // kind the colour on screen was: band/cup where a grid was read, letters
  // where only letters were.
  let retailerOtherColours = null;
  if (retailerSizeOptions.ok && Array.isArray(retailerSizeOptions.otherColours) && retailerSizeOptions.otherColours.length && (grid || alphaGrid)) {
    try {
      retailerOtherColours = otherColourSizes(retailerSizeOptions.colour || null, retailerSizeOptions.otherColours.map(({ colour, options }) => {
        const inStock = (list) => (list || []).filter((o) => o && !o.disabled);
        const renamed = (grid && !sizeToggle.refused)
          ? (((typeof readSelectorClusters === 'function') ? readSelectorClusters([options], readerEntry, null) : [options])[0] || [])
          : [];
        const printsXxl = options.some((o) => parseAlphaSizeToken(o.label, sizeLabelAliases) === 'XXL');
        return {
          colour,
          pairs: grid ? [...new Set(inStock(renamed).map((o) => parseSizeToken(o.label)).filter(Boolean).map((t) => `${t.band}${t.cup}`))] : null,
          labels: (!grid && alphaGrid)
            ? [...new Set(inStock(options).map((o) => parseAlphaSizeToken(o.label, sizeLabelAliases) || numberedLargeLetter(o.label, printsXxl)).filter(Boolean))]
            : null,
        };
      }), "this listing's own product data");
    } catch (err) {
      retailerOtherColours = null;
    }
  }
  // Phase 364, Part 3: letter options that list the band/cup sizes they are made
  // for ("XS (30A-E, 32A-C)") print their cups in the listing's own letters. The
  // lettering is read from those letters here, by Phase 363's rule
  // (src/cupLetterSequence.js), for the popup to read them through when the
  // brand declares no letters of its own.
  if (alphaGrid && alphaGrid.listedSizes && typeof readListingCupLettering === 'function') {
    const printedCups = new Set();
    Object.values(alphaGrid.listedSizes).forEach((sizes) => sizes.forEach((size) => {
      [size.cup, size.cupAlso, ...(size.cupRange || [])].filter(Boolean).forEach((cup) => printedCups.add(String(cup).toUpperCase()));
    }));
    alphaGrid.listedLettering = readListingCupLettering([...printedCups]);
  }
  // Phase 35 capability addition: a selector whose labels this project
  // does not understand is a DIFFERENT fact from no selector at all,
  // and used to look identical. Recorded so the next retailer with its
  // own naming convention shows up as a findable gap.
  const unrecognizedVocabulary = (!alphaGrid && !grid)
    ? detectUnrecognizedSizeVocabulary(buttonClusters, sizeLabelAliases)
    : null;

  // This phase's Fix 2: the local sizing cache's three-tier
  // resolution. `productKey` is null when neither JSON-LD nor the URL
  // yielded a stable id (readPage() already tried both) — with no
  // stable identity to key on, caching simply doesn't apply to this
  // page, and every visit behaves like tier 'unknown' (full
  // extraction), which is the same safe default an unavailable/
  // corrupted cache degrades to.
  const productKey = product.id ? buildProductKey(location.hostname, product.id) : null;
  const now = Date.now();
  let cacheState = productKey ? await loadSizingCache() : { entries: {} };
  // A forced fresh read reports tier 'unknown', which is the same
  // state a first-ever visit produces, so the whole live pipeline
  // runs and its result replaces the stored entry.
  const tierResult = (productKey && !forceFresh)
    ? resolveCacheTier(cacheState, productKey, now)
    : { tier: 'unknown', entry: null };

  // A later phase's Part 2: WHEN this data was actually captured — the
  // original extraction moment, not "now," whenever this visit is
  // answered entirely from a fresh cache hit without re-scraping
  // anything (a stale-but-unchanged refresh legitimately updates this
  // to "just re-confirmed now," which is what refreshTimestamp() below
  // already does to the cache entry itself).
  let provenanceTimestamp = now;

  // Recorded even though the reporter has already ruled caching out, so
  // that stays a demonstrated fact on every future report rather than
  // something to re-establish by hand each time.
  recordStageSafely(diagnostics, 'live size selector on the page', () => ({
    // Phase 381 (P19): any selector this host declares that the page could not
    // parse, left out on its own rather than failing the whole read.
    ...(_droppedHostSelectors.size ? { unparseableHostSelectors: [..._droppedHostSelectors] } : {}),
    // Phase 466 (Dan's batch 7): the rows a host draws for the address's product (Nordstrom), and whether they were read.
    ...(_drawnSizeRowsRead ? { drawnSizeRows: _drawnSizeRowsRead } : {}),
    bandCupGridFound: !!grid,
    // Which of the three readers produced it, so a report distinguishes
    // a verified per-site read from the generic ones.
    bandCupGridReadBy: adapterGrid ? "this retailer's own adapter"
      : (grid && grid.splitSelector ? 'generic split band and cup selector'
        : (grid ? 'generic combined size-token selector' : null)),
    // Phase 413: Victoria's Secret's own size list for the colour on screen
    // (retailerAdapters/victoriasSecret.js readSizeList()): read, or why not.
    ...(adapterGrid && adapterGrid.sizeList ? { sizeListForTheColourOnScreen: adapterGrid.sizeList } : {}),
    alphaGridFound: !!alphaGrid,
    usedVerifiedLabelAliases: !!sizeLabelAliases,
    // Phase 205: on a host with a declared letter toggle, which state it was in
    // when the options were read, which vocabulary read them, and whether they
    // were refused because the state could not be told. Null on every other host.
    sizeSystemToggleState: sizeToggle.state,
    // Phase 363: the lettering the listing's own cup letters chose, if any.
    listingCupLetters,
    sizeSystemToggleReadAs: sizeToggle.state === null ? null
      : (sizeToggle.refused ? 'refused, no band/cup options read'
        : ((sizeToggle.entry && sizeToggle.entry.cup_display && sizeToggle.entry.cup_display.vocabulary) || 'as printed')),
    // Phase 209: sizes this listing relists under a second letter system, found
    // from its own barcodes: the colour read, each printed size read as the size
    // its barcode names, and those refused. Null when the listing shows none.
    relabelledSizes: relabels ? {
      colour: relabels.colour,
      readAs: relabels.read,
      refused: relabels.refused,
      refusedUnlessProven: relabels.ambiguousCups,
    } : null,
    // The gap this makes visible: selector-shaped options were found,
    // but their labels are a vocabulary this project has no mapping
    // for. Silence here would be indistinguishable from a page with no
    // size selector on it at all.
    foundSelectorWithUnrecognizedLabels: !!unrecognizedVocabulary,
    unrecognizedLabels: unrecognizedVocabulary ? unrecognizedVocabulary.labels : [],
    // selectAlphaSizeSelectorGrid() returns {availableLabels: [...]},
    // an object, not an array. This line called .map() on it and threw
    // a TypeError, which startExtraction()'s catch turned into
    // {ok:false}, which the popup renders as "Couldn't identify this as
    // a bra product" on a page that had been identified perfectly well.
    // The instrumentation built to observe a failure was creating one.
    // It only fired when a real alpha size selector existed, which is
    // why every fixture in the DOM harness passed: all of them had
    // alphaGridFound:false, so this branch was never once executed.
    alphaSizesOffered: (alphaGrid && alphaGrid.availableLabels) || [],
  }), now);
  recordStageSafely(diagnostics, 'cache', () => ({
    tier: tierResult.tier,
    forcedFreshRead: !!forceFresh,
    meaning: forceFresh
      ? 'cache deliberately bypassed for this read, so every step below ran live'
      : (tierResult.tier === 'fresh'
        ? 'served from cache, no live extraction ran at all this visit'
        : 'a real live extraction ran this visit'),
    entrySchemaVersion: tierResult.entry ? tierResult.entry.schemaVersion : null,
  }), now);

  let extraction;
  if (tierResult.tier === 'fresh') {
    // TIER 1 (known + fresh): use the cached result directly, skip
    // the real DOM-heavy extraction (classifyStyle's full-text scan,
    // both chart pipelines) entirely.
    extraction = tierResult.entry;
    provenanceTimestamp = tierResult.entry.timestamp;

    // A report from a fresh cache hit used to simply STOP after the
    // cache step: every stage recorded inside runFullSizingExtraction
    // (style classification, this listing's own prose chart, the
    // click-triggered Size Guide modal, the generic table scan) was
    // absent, with nothing saying why. Reading such a report, "these
    // steps were skipped because we already had the answer" is
    // indistinguishable from "these steps were never attempted at all,"
    // and the second reading suggests a whole missing code path that
    // does not actually exist. That ambiguity cost a full round of
    // investigation, so the skip is now stated outright, along with
    // what the cached answer actually contains.
    recordStageSafely(diagnostics, 'chart-reading steps SKIPPED', () => ({
      why: 'this page was answered from a fresh cache entry, so no live chart reading ran this visit',
      whatWasSkipped: [
        'style classification',
        "this listing's own prose chart",
        'click-triggered Size Guide modal',
        'generic size-chart table scan',
      ],
      // The results those skipped steps produced when they DID run, so
      // a cached report still answers "was a real chart ever found for
      // this product" rather than leaving it unknown.
      cachedStyleKey: extraction.styleKey,
      cachedExtractionTier: extraction.extractionTier,
      cachedListingChartBuckets: extraction.listingChart ? extraction.listingChart.length : 0,
      cachedSizeChartTier: extraction.sizeChart ? extraction.sizeChart.tier : null,
      cachedAtIso: new Date(extraction.timestamp).toISOString(),
      toForceAFreshRead: 'reload the page after the cache entry goes stale, or clear the extension\'s storage',
    }), Date.now());
  } else {
    // TIER 3 (unknown) or TIER 2 (known + stale) both need a real,
    // live re-extraction — the only difference is what happens to the
    // cache AFTER it runs, handled below.
    extraction = await runFullSizingExtraction(product, adapter, diagnostics);

    if (productKey) {
      const freshSignature = computeSignature(extraction.sourceSnippets);
      if (tierResult.tier === 'stale' && freshSignature === tierResult.entry.signature) {
        // TIER 2a (known + stale, but UNCHANGED): keep using the
        // cached values (not the freshly-recomputed ones, though they
        // should be identical when the signature matches) and just
        // refresh the timestamp, per this phase's own spec.
        extraction = tierResult.entry;
        cacheState = refreshTimestamp(cacheState, productKey, now);
      } else {
        // TIER 2b (known + stale, CHANGED) or TIER 3 (unknown): store
        // the newly-extracted result as this entry's new truth.
        cacheState = setCached(cacheState, productKey, {
          styleKey: extraction.styleKey,
          ambiguous: extraction.ambiguous,
          styleAttributes: extraction.styleAttributes,
          sizeChart: extraction.sizeChart,
          listingChart: extraction.listingChart,
          pageSizeCharts: extraction.pageSizeCharts,
          fitInstructions: extraction.fitInstructions,
          extractionTier: extraction.extractionTier,
          signature: freshSignature,
          sourceSnippets: extraction.sourceSnippets,
          pageUrl: location.href,
        }, now);
      }
      await saveSizingCache(cacheState);
    }
  }

  // Phase 220: the listing's own sizes, read live on every tier like the grid,
  // decide whether the style the words named can stand. A pad sold A to D or
  // a bra sold 2 to 7 sells no band/cup size, so it is out of scope whatever
  // its name says. Cached classifications go through the same function.
  //
  // Phase 248: spelled-out letters ("Small", "3X-Large") are read in their
  // short form, and where the page names its sizes nowhere structured, the
  // options of the alpha selector read above stand in. Read live on 2026-09-19:
  // Amazon and Target list sizes as buttons only, with no JSON-LD variant and
  // no size radio, so a listing sold only in Small to 3X-Large read no sizes
  // here at all and kept the band/cup style its words named. The alpha grid is
  // not the generic button harvest Phase 220 ruled out: it is a selector this
  // reader already took for letter sizes, and every option on it, sold out or
  // not, must be a letter size before anything changes.
  //
  // Phase 311: and only where neither gave a label, the variant titles in
  // Shopify's `meta` script (readListingMetaSizeLabels()). Bluebella prints
  // its sizes nowhere else: no JSON-LD, no size radio, and a picker of divs.
  const structuredSizeLabels = (typeof readListingSizeScope === 'function')
    ? readListingSizeLabels().map((label) => normalizeFullWordSizeLabel(label) || label)
    : [];
  const metaSizeLabels = (typeof readListingSizeScope === 'function' && !structuredSizeLabels.length && !(alphaGrid && alphaGrid.offeredLabels))
    ? readListingMetaSizeLabels().map((label) => normalizeFullWordSizeLabel(label) || label)
    : [];
  const listingSizeLabelsFrom = structuredSizeLabels.length ? 'structured data'
    : (alphaGrid && alphaGrid.offeredLabels ? 'the letter-size selector'
      : (metaSizeLabels.length ? "the store's variant titles" : null));
  const listingSizeLabels = structuredSizeLabels.length ? structuredSizeLabels
    : ((alphaGrid && alphaGrid.offeredLabels) || metaSizeLabels);
  // Phase 319: plus the letter sizes this HOST declares (siteAdapters.js
  // listingLetterSizeLabels), for this question alone. Knix's "XS+" to
  // "XXXXL++" and Evelyn & Bobbie's "S+" are letter sizes with a cup depth,
  // read live from each store's own variants, the same kind of label as
  // Blush's S+. They are declared, never pattern-matched, as Phase 294 did,
  // and only here: the availability reader and every brand entry read nothing
  // new.
  // Phase 369: and, for a seller Measured does not recognise, the letters with a
  // modifier its letter list read as sizes ("Large Plus",
  // selectAlphaSizeSelectorGrid()'s options.modifiedLetters): letter sizes, as
  // the host's declared ones are, for this question alone.
  const modifiedLetterLabels = (!brandEntry && alphaGrid && typeof _sdeModifiedLetter === 'function')
    ? (alphaGrid.offeredLabels || []).filter((label) => _sdeModifiedLetter(label))
    : [];
  const hostLetterSizeLabels = [
    ...((((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).listingLetterSizeLabels) || []),
    ...modifiedLetterLabels,
  ];
  const scopeSizeLabelAliases = hostLetterSizeLabels.length
    ? { ...(sizeLabelAliases || {}), recognized_unmapped: [...((sizeLabelAliases && sizeLabelAliases.recognized_unmapped) || []), ...hostLetterSizeLabels] }
    : sizeLabelAliases;
  const listingSizeScope = (typeof readListingSizeScope === 'function')
    // Phase 294: with this brand's own declared letter sizes, so Blush's S+
    // and M+ count as letter sizes on a listing that sells nothing else.
    ? readListingSizeScope(listingSizeLabels, selectorClusters, !!grid, scopeSizeLabelAliases)
    : null;
  // Phase 260: a listing sold in bare numbers that look like bands, by a brand
  // whose entry says those numbers are its own brand sizes (Fruit of the Loom,
  // listing_brand_size_chart). readListingSizeScope() returns null for them,
  // since 34 to 50 are band-shaped. The numbers come from the page's own size
  // buttons, the chart from its "Brand Size" table, and styleAdjustment.js
  // answers from that chart alone.
  const listingBrandSizing = readListingBrandSizing(brandEntry, selectorClusters, !!grid, !!listingSizeScope);
  const brandSizedScope = listingBrandSizing
    ? { sellsBandCupSizes: false, brandSized: true, vocabularies: ["the brand's numbered sizes"], labels: listingBrandSizing.soldLabels }
    : null;
  const textStyle = { styleKey: extraction.styleKey, ambiguous: extraction.ambiguous, styleAttributes: extraction.styleAttributes };
  // Phase 261: the opposite case to listingSizeScope — the words named a
  // style styleModifiers.json sizes in letters, and this listing's own
  // selector sells real band/cup sizes. Last of the three, because the two
  // above are about a listing that sells NO band/cup size and this one only
  // runs when a band/cup grid was read, so they cannot both be true. Gated on
  // the brand's entry (band_cup_selector_overrides_letter_style, declared by
  // Fruit of the Loom alone), for the reason readListingBandCupScope() gives.
  // Phase 414 (Phase 409's fix 5, Dan's decision at its merge): and for every
  // brand and seller where no letter option was read beside the band and cup
  // rows. Kohl's sells Paramour's and Vanity Fair's full-figure bras, and
  // Walmart a YANDW bralette, in band and cup sizes (36C to 46DDD; 42E/DD) with
  // "bralette" in their words, and those went down the letter path, found no
  // letter and lost their stock line. A listing that also sells letter sizes is
  // left as it was: which kind its words mean is not settled by its sizes.
  // The sold-out pairs count too (offeredPairs), so a listing mostly sold out
  // still shows what it is made in.
  const bandCupScope = ((brandEntry && brandEntry.band_cup_selector_overrides_letter_style) || !alphaGrid)
    && grid && typeof readListingBandCupScope === 'function'
    ? readListingBandCupScope((brandEntry && brandEntry.band_cup_selector_overrides_letter_style) ? grid.availablePairs
      : (Array.isArray(grid.offeredPairs) && grid.offeredPairs.length ? grid.offeredPairs : grid.availablePairs), textStyle.styleKey)
    : null;
  // Phase 307: a garment with a bra built in whose live selector sells real
  // band/cup sizes, on every brand (readClothingSizedStyleBandCupScope()).
  // Where no grid was read, the store's own variant list below gets the
  // same question.
  const clothingSizedScope = (!listingSizeScope && !brandSizedScope && !bandCupScope
    && grid && typeof readClothingSizedStyleBandCupScope === 'function')
    ? readClothingSizedStyleBandCupScope(grid.availablePairs, textStyle.styleKey)
    : null;
  // Phase 311: with the product's own name, which says it is a bra where its
  // words name no style (Bluebella's Latex Bra, sold XS to XL).
  // Phase 426: and its own category, where that names it a bra (Livy's triangles).
  const categoryIsABra = /\/products\//.test(location.pathname) && typeof categoryNamesABra === 'function'
    && categoryNamesABra(readOwnProductCategoryNames());
  let style = listingSizeScope ? applyListingSizeScope(textStyle, listingSizeScope, { productName: product.name, categoryIsABra })
    : (brandSizedScope ? applyListingSizeScope(textStyle, brandSizedScope)
      : (bandCupScope ? applyListingSizeScope(textStyle, bandCupScope)
        : (clothingSizedScope ? applyListingSizeScope(textStyle, clothingSizedScope) : textStyle)));
  recordStageSafely(diagnostics, "this listing's own brand size chart", () => ({
    brandDeclaresOne: !!(brandEntry && brandEntry.listing_brand_size_chart),
    numberedSizesSold: listingBrandSizing ? listingBrandSizing.soldLabels : null,
    chartTablesRead: listingBrandSizing && listingBrandSizing.chart ? listingBrandSizing.chart.tablesRead : 0,
    chartBrandSizes: listingBrandSizing && listingBrandSizing.chart ? listingBrandSizing.chart.brandSizes : null,
    styleUsed: style.styleKey,
  }), Date.now());
  // Phase 261: why a listing whose words said "bralette" did, or did not,
  // keep that style. Without this the only visible trace of the decision is
  // the style key itself, which cannot say which of the four conditions
  // stopped it.
  recordStageSafely(diagnostics, "this listing's own band and cup sizes", () => ({
    brandDeclaresOne: !!(brandEntry && brandEntry.band_cup_selector_overrides_letter_style),
    styleFromText: extraction.styleKey,
    bandCupSizesSold: bandCupScope ? bandCupScope.labels : (grid ? grid.availablePairs : null),
    overridesTheTextStyle: !!bandCupScope,
    styleUsed: style.styleKey,
  }), Date.now());
  recordStageSafely(diagnostics, "this listing's own sizes", () => ({
    labelsRead: [...new Set(listingSizeLabels)],
    labelsReadFrom: listingSizeLabelsFrom,
    sellsNoBandCupSize: !!listingSizeScope,
    soldInLetterSizes: !!(listingSizeScope && listingSizeScope.letterSized),
    vocabularies: listingSizeScope ? listingSizeScope.vocabularies : [],
    styleFromText: extraction.styleKey,
    styleUsed: style.styleKey,
    // Phase 222: a letter-sized listing is a bra sized in letters, not out of scope.
    meaning: !listingSizeScope
      ? 'nothing here overrides the style from the text: no sizes read, or at least one could be band/cup, or letter sizes are mixed with another kind'
      : listingSizeScope.letterSized
        ? 'every size this listing sells is a letter size, so it takes the letter-size path whatever band/cup style its words say'
        : "every size this listing sells is cup letters alone, a plain number or a measurement, so it is out of scope whatever its words say",
  }), Date.now());

  // Phase 239: live on every tier like the grid, and never cached. A failure
  // of any kind is a null feed, and the result goes ahead exactly as before.
  let shopifyFeed = { variantFeed: null, outcome: 'not attempted' };
  try {
    // Phase 437 (the live sweep): read in the lettering the listing's own cup
    // letters chose, where they chose one: the store's list prints its sizes as
    // its page does. Bare Necessities' Freya Fascinate (read live 2026-10-17)
    // prints UK letters, D to GG, read as UK on the page, and its list was
    // refused as "unreadable-sizes" through Freya's own entry, so a 30D never
    // made in it (its 30s start at DD) was shown at Strong Match.
    shopifyFeed = await readShopifyVariantFeedForPage(letteredEntry !== sizeToggle.entry ? letteredEntry : brandEntry);
  } catch (err) {
    shopifyFeed = { variantFeed: null, outcome: `crashed (${err && err.name}), so the result stands without it` };
  }
  // Phase 338: where no feed was read and the host declares its product data
  // instead (SKIMS), the same two facts come off the page. Second, never
  // first: a store serving both is answered by the feed, which is exact to the
  // handle. A failure of any kind leaves the feed null, exactly as before.
  if (!shopifyFeed.variantFeed) {
    let groupStock = { variantFeed: null, outcome: 'not attempted' };
    try {
      groupStock = readListingGroupStockForPage(brandEntry);
    } catch (err) {
      groupStock = { variantFeed: null, outcome: `crashed (${err && err.name}), so the result stands without it` };
    }
    if (groupStock.variantFeed) shopifyFeed = groupStock;
  }
  // Phase 358: and where neither gave a list, on a host that answers its stock
  // per band (Brooks), only when there is a split grid for the pairs to narrow.
  let bandVariation = { inStockPairs: null, outcome: 'not attempted' };
  // Phase 360: or, on a host that names its stock in the page's own product
  // data (CUUP's wired bras), from that, with no request at all.
  let listingStockJson = { inStockPairs: null, outcome: 'not attempted' };
  // Phase 446: or, on a host that prints it in its page (Fantasie, Freya, Elomi), from that.
  let availableSizes = { inStockPairs: null, outcome: 'not attempted' };
  if (!shopifyFeed.variantFeed && grid && grid.splitSelector === true && grid.availablePairs == null) {
    if (!sizeToggle.refused) {
      try {
        availableSizes = readAvailableSizesForPage(readerEntry);
        // Phase 446: or Soma's product record, the same two facts.
        if (!availableSizes.inStockPairs) {
          const skuStock = readOptionDefsSkuStockForPage(readerEntry);
          if (!/not declared/.test(skuStock.outcome)) availableSizes = skuStock;
        }
      } catch (err) {
        availableSizes = { inStockPairs: null, outcome: `crashed (${err && err.name}), so no stock is claimed` };
      }
    }
    try {
      listingStockJson = availableSizes.inStockPairs ? listingStockJson : readListingStockPairsJsonForPage(brandEntry);
    } catch (err) {
      listingStockJson = { inStockPairs: null, outcome: `crashed (${err && err.name}), so no stock is claimed` };
    }
    if (!listingStockJson.inStockPairs && !availableSizes.inStockPairs) {
      try {
        bandVariation = await readBandVariationStockForPage(brandEntry);
      } catch (err) {
        bandVariation = { inStockPairs: null, outcome: `crashed (${err && err.name}), so no stock is claimed` };
      }
    }
  }
  const explicitPairs = listingStockJson.inStockPairs || bandVariation.inStockPairs;
  // Phase 446: the page's own sizes for the colour on screen, made and in stock
  // (Fantasie, Freya, Elomi): a store's own list, as a Shopify one is.
  const pagePairsFeed = availableSizes.inStockPairs
    ? { madePairs: availableSizes.madePairs, soldOutPairs: availableSizes.madePairs.filter((pair) => !availableSizes.inStockPairs.includes(pair)), variantsPerSize: 1, emptyIsAnswer: true, storeList: true }
    : null;
  const unreadMarkedInStock = (typeof gridMarksUnreadCupInStock === 'function') ? gridMarksUnreadCupInStock(grid) : true;
  // Phase 258: on a host that declares it (Montelle), a split band and cup
  // selector takes its in-stock pairs from that list, since its two rows say
  // nothing about which combinations are in stock. Anywhere else, and on any
  // doubt, the grid is exactly as read.
  //
  // Phase 358: Brooks's in-stock pairs go in as a list made of them alone with
  // nothing sold out, which is exactly what applyVariantFeedStockPairs() takes
  // (made minus sold out). They never become the payload's variantFeed: a cup
  // that is not orderable may be sold out or never made, and that field's
  // copy says which.
  //
  // Phase 446: a Shopify store's own variant list is the pairs list Phase 436
  // names for every host (`storeList`), not only the hosts that declared it
  // before 436 stopped claiming every band with every cup. Where the list holds
  // several colours, the colour on screen's own variants give the pairs, once
  // the address's variant or the page's one chosen swatch names that colour
  // (readShopifyColourStock()); otherwise nothing is claimed, as before.
  const colourOnScreen = shopifyFeed.colourOnScreen;
  const pairsFeed = shopifyFeed.variantFeed
    ? ((shopifyFeed.variantsPerSize !== 1 && colourOnScreen && colourOnScreen.variantsPerSize === 1)
      ? { madePairs: colourOnScreen.madePairs, soldOutPairs: colourOnScreen.soldOutPairs, variantsPerSize: 1, storeList: shopifyFeed.outcome === 'read', colourOnScreen: colourOnScreen.colour }
      : { ...shopifyFeed.variantFeed, variantsPerSize: shopifyFeed.variantsPerSize, storeList: shopifyFeed.outcome === 'read' })
    // Phase 360: an empty list from either explicit answer is the answer,
    // nothing in stock (`emptyIsAnswer`), not a list that could not be read.
    // Unless the page marks in stock a cup letter this project cannot read
    // (Brooks's E, F, FF, G; Phase 353's cupRow): the answers skip those, so
    // an empty list then means nothing READABLE is in stock, which is not
    // "nothing in stock", and it is refused as before.
    : (pagePairsFeed || (explicitPairs ? { madePairs: explicitPairs, soldOutPairs: [], variantsPerSize: 1, emptyIsAnswer: !unreadMarkedInStock } : null));
  const stockPairs = (typeof applyVariantFeedStockPairs === 'function')
    ? applyVariantFeedStockPairs(grid, pairsFeed,
      (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null)
    : { grid, applied: false, reason: 'src/shopifyVariantFeed.js is not loaded' };
  // Phase 364, Part 5: on a host whose page data names every band and cup
  // combination it makes (Target's variation_hierarchy), a split grid nothing
  // above gave pairs to keeps only those combinations: a combination is only
  // in stock if the listing offers it. The rows still decide stock.
  let madePairsRead = { madePairs: null, outcome: 'not attempted' };
  let gridShown = stockPairs.grid;
  if (!stockPairs.applied && gridShown && gridShown.splitSelector === true && gridShown.availablePairs == null) {
    try {
      madePairsRead = readMadePairsJsonForPage(brandEntry);
    } catch (err) {
      madePairsRead = { madePairs: null, outcome: `crashed (${err && err.name}), so the grid stands as read` };
    }
    // Phase 367, Part 4: on a host whose chips link to the item they choose
    // (Target), the pairs are the tree's own, and stock is claimed only where
    // a chip shows it (src/shopifyVariantFeed.js pairsFromVariationTree()).
    // Where the tree is not read there, no pair is claimed at all: its two rows
    // cannot say which combinations exist, so the card makes no stock claim
    // rather than claim every combination of them.
    const hostConfig = (typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || null;
    const chipsLinkItems = !!(hostConfig && hostConfig.splitMarksNameThePair === true && hostConfig.madePairsJson);
    // Phase 389: one bra, one card. Where the page's own stock answer names
    // the items of the colour on screen, every pair's stock is that answer's,
    // not only the pairs the selected chips link to. A chip the page marks
    // sold out still counts (a mark only ever adds a sold-out pair); an
    // unmarked chip adds nothing the answer does not already say.
    if (chipsLinkItems && madePairsRead.madePairs && hostConfig.pageChildStock) {
      const fromAnswer = pageStockChipsForTree(madePairsRead, readPageChildStock(hostConfig.pageChildStock));
      if (fromAnswer) {
        const marked = (Array.isArray(gridShown.chipItems) ? gridShown.chipItems : []).filter((chip) => chip && chip.disabled);
        gridShown = { ...gridShown, chipItems: [...marked, ...fromAnswer], stockFromPageAnswer: true };
      }
    }
    const restricted = chipsLinkItems
      ? ((typeof pairsFromVariationTree === 'function') ? pairsFromVariationTree(gridShown, madePairsRead.madePairs ? madePairsRead : null) : { applied: false })
      : ((typeof restrictToMadePairs === 'function') ? restrictToMadePairs(gridShown, madePairsRead.madePairs) : { applied: false });
    if (restricted.applied) gridShown = restricted.grid;
    else if (chipsLinkItems) {
      gridShown = { ...gridShown, pairsRequired: true, pairsListDeclared: true };
      // Phase 450 (Dan's brief, item 3): the colour its chips speak for, where the
      // page marks one chosen, so a crossed chip reads "sold out in this color".
      const colour = selectedColourChipName(hostConfig);
      if (colour) gridShown.colourShown = colour;
    }
  }
  // Phase 436 (Dan's brief, item 3: the stock promise's Target finds): on a host
  // whose page data names every combination it makes (Target's variation tree),
  // a row of whole sizes is printed for every colour on Target Plus sellers'
  // pages (target-1012501757, Bali's Breathe minimizer: 36DD in Black, Gloss and
  // Silver Satin, not in the Almond on screen; target-1000880915, Natori's
  // Feathers: 32C in Black, not Cafe), and an unmarked chip read "in stock" for a
  // size the colour on screen isn't made in. Only sizes the tree makes in the
  // colour on screen keep a stock claim; the rest stay listed, so her size there
  // reads as not available here, never as one this bra isn't made in.
  if (gridShown && gridShown.splitSelector !== true && Array.isArray(gridShown.availablePairs)
    && ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).madePairsJson) {
    try {
      if (!madePairsRead.madePairs) madePairsRead = readMadePairsJsonForPage(brandEntry);
    } catch (err) {
      madePairsRead = { madePairs: null, outcome: `could not be read: ${err && err.message}` };
    }
    if (Array.isArray(madePairsRead.madePairs) && madePairsRead.madePairs.length && madePairsRead.colour) {
      const made = new Set(madePairsRead.madePairs);
      const keep = (pairs) => (Array.isArray(pairs) ? pairs.filter((pair) => made.has(pair)) : pairs);
      gridShown = { ...gridShown, availablePairs: keep(gridShown.availablePairs), ...(Array.isArray(gridShown.stockShownPairs) ? { stockShownPairs: keep(gridShown.stockShownPairs) } : {}) };
    }
  }
  recordStageSafely(diagnostics, "the combinations this listing's own page data says it makes", () => ({
    outcome: madePairsRead.outcome,
    madePairs: madePairsRead.madePairs,
    colour: madePairsRead.colour || null,
    // Phase 367, Part 4: the pairs whose stock a chip shows.
    stockShownPairs: (gridShown && gridShown.stockShownPairs) || null,
  }), Date.now());
  recordStageSafely(diagnostics, "this store's answer to choosing each band", () => ({
    outcome: bandVariation.outcome,
    bandsRead: bandVariation.bandsRead || null,
    // Phase 360: how many requests it took (the overview included), and
    // whether they asked per band or per cup.
    requests: bandVariation.requests || null,
    askedBy: bandVariation.askedBy || null,
    inStockPairs: bandVariation.inStockPairs,
  }), Date.now());
  recordStageSafely(diagnostics, "this store's product data for the colour on screen", () => ({
    outcome: listingStockJson.outcome,
    variantCount: listingStockJson.variantCount || null,
    inStockPairs: listingStockJson.inStockPairs,
  }), Date.now());
  recordStageSafely(diagnostics, "this store's sizes printed in its page", () => ({
    outcome: availableSizes.outcome,
    sizesMade: availableSizes.madePairs ? availableSizes.madePairs.length : null,
    inStockPairs: availableSizes.inStockPairs,
  }), Date.now());
  recordStageSafely(diagnostics, "this Shopify store's own variant list", () => ({
    outcome: shopifyFeed.outcome,
    handle: shopifyFeed.handle || null,
    variantCount: shopifyFeed.variantCount || null,
    sizesMade: shopifyFeed.variantFeed ? shopifyFeed.variantFeed.madePairs.length : null,
    sizesSoldOut: shopifyFeed.variantFeed ? shopifyFeed.variantFeed.soldOutPairs.length : null,
    stockPairsFromList: stockPairs.applied,
    stockPairsReason: stockPairs.reason,
    colourOnScreen: colourOnScreen ? `${colourOnScreen.colour} (by its ${colourOnScreen.by})` : null,
  }), Date.now());

  // Phase 307: the same question as clothingSizedScope above, asked of the
  // store's own variant list where the page gave no grid. Read live
  // 2026-09-21: Fleur du Mal's Jersey Built-In Bra Cami and Curvy Kate's
  // Scantilly Mirage Wired Plunge Slip Dress both sell their sizes from a
  // dropdown, so no grid is read, and both would otherwise be told they are
  // "sold in clothing sizes" while the list says 32A to 38D and 30E to 40J.
  const listedClothingSizedScope = (style.styleKey === textStyle.styleKey && shopifyFeed.variantFeed
    && typeof readClothingSizedStyleBandCupScope === 'function')
    ? readClothingSizedStyleBandCupScope(shopifyFeed.variantFeed.madePairs, textStyle.styleKey)
    : null;
  if (listedClothingSizedScope) style = applyListingSizeScope(textStyle, listedClothingSizedScope);
  // Phase 507 (Dan's answers, ANSWERS_507.md and ANSWERS_507_GIRLS.md): a girls'
  // bra listing gets an honest refusal, not a size. The store's category, the
  // address, then the title (src/styleClassifier.js readGirlsListing()); last,
  // so it stands over every other style.
  const girlsListing = typeof readGirlsListing === 'function'
    ? readGirlsListing({ categoryText: readPageCategoryText(), path: location.pathname, title: product && product.name })
    : null;
  if (girlsListing) style = applyGirlsListing(style);
  recordStageSafely(diagnostics, "a girls' listing", () => ({
    girls: !!girlsListing,
    by: girlsListing ? girlsListing.by : null,
    styleUsed: style.styleKey,
  }), Date.now());
  recordStageSafely(diagnostics, 'a garment with a bra built in, sold in band and cup sizes', () => ({
    styleFromText: extraction.styleKey,
    fromTheSelector: !!clothingSizedScope,
    fromTheStoreList: !!listedClothingSizedScope,
    styleUsed: style.styleKey,
  }), Date.now());

  // Phase 369, Part 1: the listing's own size chart, from the tables read off
  // this page, now that the listing's own sizes are known. A chart that
  // translates them is used (popup.js hands it to the letter path as the
  // listing's chart); every other chart is recorded with what it is.
  let pageChart = { buckets: null, records: [], why: 'not read' };
  try { pageChart = choosePageSizeChart(extraction, alphaGrid, grid, product && product.name); } catch (err) { pageChart = { buckets: null, records: [], why: `not read: ${err && err.message}` }; }
  recordStageSafely(diagnostics, "this listing's own size chart, from the page", () => ({
    used: !!pageChart.buckets,
    why: pageChart.why,
    charts: pageChart.records,
    sizes: pageChart.buckets ? pageChart.buckets.map((b) => b.label) : null,
  }), Date.now());

  await endDiagnosticSession(diagnostics, 'result handed to the popup', { outcome: 'a real product payload was produced' });

  // Phase 46: a brand nobody has researched yet, staged locally for review.
  //
  // Deliberately here rather than inside loadBrandEntry: this is the first
  // point where the chart and selector data are real, and the whole premise
  // is reusing what extraction already produced rather than scraping again.
  //
  // Fire and forget, and guarded, for the same reason recordStageSafely
  // exists: a review queue is an observer. It must never be able to delay or
  // break the recommendation it is observing.
  if (!brandEntry) {
    try {
      stageBrandCandidate({
        candidateBrandText: brandMatch.unmatchedCandidate ? brandMatch.unmatchedCandidate.text : null,
        candidateSource: brandMatch.unmatchedCandidate ? brandMatch.unmatchedCandidate.source : null,
        hostname: location.hostname,
        url: location.href,
        productTitle: product.name || null,
        alphaLabels: (alphaGrid && alphaGrid.availableLabels) || null,
        bandCupGrid: grid || null,
        listingChart: (extraction.sizeChart && extraction.sizeChart.chart) || extraction.listingChart || null,
        now,
      });
    } catch (err) {
      // Nothing staged, nothing broken.
    }
  }

  // Phase 381 (K33): chips read before the page's own stock answer arrived.
  const pageStockUnread = pageStockWait.declared && !pageStockWait.arrived
    && selectorClusters.some((cluster) => cluster.some((item) => item && item.stockUnread));
  recordStageSafely(diagnostics, "the page's own stock answer", () => (pageStockWait.declared
    ? { arrived: pageStockWait.arrived, waitedMs: pageStockWait.waitedMs, chipsStockUnread: pageStockUnread }
    : { declared: false }), Date.now());
  recordStageSafely(diagnostics, 'the page served at this address', () => ({ outcome: servedPageData.outcome }), Date.now());

  // Phase 436: a host whose cup row is rewritten to the selected band's cups
  // (siteAdapters.js `cupRowFollowsBand`) says so on the grid, so the engine
  // never reads a cup missing from that row as one the listing doesn't make.
  if (gridShown && gridShown.splitSelector === true && ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).cupRowFollowsBand === true) {
    gridShown = { ...gridShown, cupRowFollowsBand: true };
  }
  // Phase 480: an off-price store that lists only the sizes it still has (siteAdapters.js
  // `listsOnlySizesLeft`: TJ Maxx, Marshalls, Sierra) says so on the grid, so the engine never reads a size
  // missing from its list as one the bra isn't made in: it may be made, and sold out here.
  if (gridShown && ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).listsOnlySizesLeft === true) {
    gridShown = { ...gridShown, listsOnlySizesLeft: true };
  }

  // Phase 450 (found by the live checklist's WebKit form, Target's answers all
  // refused): Phase 381's K33 reached letter grids and split rows, never one row
  // of whole sizes ("size, 36d", Bali's Breathe minimizer, a Target Plus listing),
  // which went on saying "36D, This size is in stock" off unmarked chips before
  // the page's own answer, Avidlove's false claim on another shape. Such a grid
  // now shows no size's stock (`stockShownPairs` empty, sizeAvailability.js
  // withStockShown()) until the answer comes; a chip's mark still says sold out.
  if (pageStockUnread && gridShown && gridShown.splitSelector !== true && Array.isArray(gridShown.availablePairs) && !Array.isArray(gridShown.stockShownPairs)) {
    gridShown = { ...gridShown, stockShownPairs: [] };
  }

  // Phase 450 (Phase 449's known issue 7a): see `sizeListUnread` below.
  const sizesNotDrawnYet = !gridShown && !alphaGrid && !bandOnlyGrid && !oneSizeOption && !!treeSizeOptions && !treeSizeOptions.options && !treeSizeOptions.rows
    && !!((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).madePairsJson;
  const payload = {
    ok: true,
    status: 'ready',
    // Phase 46: note what is NOT here. The staged queue is deliberately kept
    // out of this payload. It lives only in its own chrome.storage namespace,
    // read directly by the popup's review action, so it cannot ride along
    // with a message, a diagnostic, or anything else that travels.
    product: { ...product, styleKey: style.styleKey, ambiguous: style.ambiguous, styleAttributes: style.styleAttributes },
    // Sibling fields, not nested in `product`: these describe the
    // page/listing, not the item itself, so productExtractor.js
    // (deliberately DOM-free) doesn't need to know about either.
    //
    // Phase 238: this whole object reaches the popup through sendResponse
    // or port.postMessage, which serialize it as JSON. Only plain objects,
    // arrays, strings, finite numbers, booleans and null survive; a Set or
    // Map arrives as {}. grid.availablePairs was a Set and was lost that
    // way. src/chromeMessageWire.js and the harnesses check this payload.
    // Phase 258: with Montelle's in-stock pairs from its own list, a plain array.
    grid: gridShown,
    // Phase 381 (K33): a letter grid read from chips whose stock the page's
    // own answer has not given yet says so (decideAnswer.js claims no stock).
    alphaGrid: (alphaGrid && pageStockUnread) ? { ...alphaGrid, stockUnread: true } : alphaGrid,
    // Phase 381 (K33): and the answer is kept provisional (startExtraction()),
    // read again at the next open, when the page's answer has come.
    ...(pageStockUnread ? { pageStockUnread: true } : {}),
    // Phase 364, Part 7: the page shows a size control and, after the wait
    // above, no size on it read. The popup says the sizes could not be read
    // rather than answering as if the listing had none, and startExtraction()
    // keeps this answer provisional so the next popup open reads again.
    // Phase 450 (Phase 449's known issue 7a): or, on a host whose page data names
    // its sizes (Target), no size row read and no tree to read them from (reached
    // in-site before its own answer was copied): the card says it couldn't read the
    // listing's sizes yet, never badges her calculated size as the listing's, and
    // the page is read again when its row draws (watchForPageChange()).
    sizeListUnread: !gridShown && !alphaGrid && !bandOnlyGrid && !oneSizeOption && ((sizeOptionsWait.sizeControl === true && sizeOptionsWait.ready !== true) || sizesNotDrawnYet),
    // Phase 466 (Dan's batch 7): the size picked in a closed dropdown the page draws
    // for the listing (Nordstrom on a computer, reached from its search), where no
    // size list is read. Recorded only: it states no stock, and no card reads it.
    ...(!gridShown && !alphaGrid && listingPickedSize() ? { listingPickedSize: listingPickedSize() } : {}),
    ...(sizesNotDrawnYet ? { sizesNotDrawnYet: true } : {}),
    sizeOptionsWaitedMs: sizeOptionsWait.waitedMs,
    // Phase 383 (items 1 and 2): a listing sold by band alone, or in one size only.
    ...(bandOnlyGrid && !gridShown ? { bandOnly: bandOnlyGrid } : {}),
    ...(oneSizeOption && !gridShown ? { oneSizeOnly: oneSizeOption } : {}),
    // Phase 383 (item 5, Dan's decision): Measured's own brand data failed to
    // load, so no brand could be looked up; the popup says so (Phase 381's P20
    // said it in the diagnostics only).
    ...(brandMatch.brandDataUnavailable ? { brandDataUnavailable: true } : {}),
    // This phase's Fix 6 (an earlier phase): a real, distinct "the
    // whole listing is unavailable" signal, checked independently of
    // any specific size's own availability — see
    // detectProductUnavailable()'s own doc comment for the signal this
    // is built from. Always live, never cached — see this function's
    // opening comment.
    productUnavailable: detectProductUnavailable(),
    // Phase 52: purchasable, and the retailer saying how little is left.
    // Deliberately NOT folded into productUnavailable: "nearly gone" and
    // "cannot be bought" mean different things to a shopper, and collapsing
    // them would be its own false statement.
    stockStatus: classifyStockText(readStockStatusText()),
    // Phase 239: which sizes this style is made in and which are sold out, from
    // a Shopify store's own variant list; null everywhere else and on any
    // failure. Read only by the popup's calculation panel.
    variantFeed: shopifyFeed.variantFeed,
    // Phase 366, Part 2: the sizes in stock in the listing's other colours, from
    // data the page already holds, or null. The popup names at most three
    // colours where her size is not in stock in the colour on screen.
    otherColours: retailerOtherColours || shopifyFeed.otherColours
      // Phase 414 (Dan's answer 3 at the merge of Phase 413): Victoria's
      // Secret's own size list, the same style's other colours only.
      || ((adapterGrid && Array.isArray(adapterGrid.sameStyleColours) && adapterGrid.sizeList)
        ? otherColourSizes(adapterGrid.sizeList.colour || null, adapterGrid.sameStyleColours, "the store's own size list, this style's colours")
        : null),
    // Phase 333: every size the listing's own ProductGroup says it is made in,
    // or null. Read only where the popup checks no stock (a host declaring
    // `stockPairsRequired` with no list, SKIMS), so a size never made there is
    // not shown as a confident match.
    listingMadeSizes: (() => { try { return readListingMadeSizes(); } catch (err) { return null; } })(),
    // Phase 414 (rule C): the store's own fit field, a line for the card, or null.
    storeFitNote: (() => { try { return readStoreFitNote(); } catch (err) { return null; } })(),
    // A multi-brand retailer (Target) determines its brandId per-page
    // via detectBrandId(); a single-brand adapter (VS, Old Navy) just
    // has a static one. Never both — detectBrandId() wins when present.
    // Always live, never cached, for the same reason as above.
    // Phase 40: falls back to a hostname match in brands.json, so a
    // retailer with verified data but no adapter (Blush) is no longer
    // anonymous and can actually have that data applied. loadBrandEntry()
    // still prefers the adapter's answer wherever one exists.
    // Phase 41: and finally the brand written on the page itself, for a
    // marketplace that no single brand's hosts list can ever claim.
    brandId: (adapter ? (adapter.detectBrandId ? adapter.detectBrandId(document) : adapter.brandId) : null)
      || (brandEntry ? brandEntry.id : null),
    // Phase 350: this host prints every brand in this project's letters, so
    // the popup shows sizes as printed rather than in the brand's own letters.
    hostPrintsThisProjectsCupLetters,
    // Phase 363: the lettering this listing's own cup letters chose, and the
    // band/cup options were read in, for a brand declaring none
    // ({vocabulary, reading, decidedBy, pastDD}); null wherever they were read
    // as printed. The popup shows sizes in it, and rates a size shown in a
    // reading chosen by evidence rather than by the letters Limited Data.
    listingCupLetters,
    sizeChart: extraction.sizeChart,
    // Phase 369: a retailer adapter's chart, else the listing's own chart read
    // off the page (choosePageSizeChart()), in the same bucket shape.
    listingChart: extraction.listingChart || pageChart.buckets || null,
    // Phase 369: every size chart the page carries and what each is to this
    // listing (translation, used; the "+4" band/cup rival, recorded; a
    // conversion, another product's, a waist-and-hip chart, unreadable), and
    // whether listingChart above came from one of them.
    listingChartFromPage: !!(pageChart.buckets && !extraction.listingChart),
    // Phase 382 (C26): the page's own chart where an adapter's took priority,
    // used only if the adapter's fails the matcher's plausibility check
    // (src/decideAnswer.js).
    pageListingChartFallback: pageChart.fallback || null,
    // Phase 431: what the page's chart reader set aside, for decideAnswer.js
    // listingContradiction() to compare (never used to answer).
    ...(pageChart.overruled ? { pageListingChartOverruled: pageChart.overruled } : {}),
    ...(pageChart.alsoLists ? { pageListingChartAlsoLists: pageChart.alsoLists } : {}),
    ...(pageChart.setAside ? { pageListingChartSetAside: pageChart.setAside } : {}),
    pageSizeCharts: pageChart.records,
    // Phase 260: {soldLabels, chart} for a listing sold in the brand's own
    // numbered sizes (readListingBrandSizing()), null everywhere else. Live
    // on every tier, like the listing's sizes it depends on.
    listingBrandSizing,
    // Phase 24: true when a click-gated chart read was attempted and
    // genuinely timed out, as opposed to this product simply not having
    // one. Lets a later popup open retry rather than inherit a fallback.
    chartReadIncomplete: !!extraction.chartReadIncomplete,
    fitInstructions: extraction.fitInstructions,
    // A later phase's Part 2 (source-evidence auditability): reuses
    // this same extraction's own fields (sourceSnippets, extractionTier,
    // and the local cache's own timestamp semantics) rather than a
    // second, separate storage mechanism — surfaced only in the
    // popup's existing deep "How Measured calculated this" panel, never
    // on the default-visible card. product.fullText (not the raw,
    // partly-serialized sourceSnippets array meant for change-detection
    // hashing) is the genuinely readable "what did this extraction
    // actually see" text a person could sanity-check by eye.
    provenance: {
      sourceSnippet: product.fullText || '',
      // Phase 260: a brand size chart read off this listing is a chart
      // configured for this brand and verified live, which is what
      // 'adapter chart' names in sizeDataExtractor.js's vocabulary. Without
      // this the calculation panel would say "static fallback" beside an
      // answer read off this page.
      extractionTier: (listingBrandSizing && listingBrandSizing.chart) ? 'adapter chart' : extraction.extractionTier,
      timestamp: provenanceTimestamp,
    },
  };
  return finishListingPayload(payload, diagnostics);
}

// ===========================================================================
// Phase 384: Dan's two decisions at the review of PR #301.
// ===========================================================================

/**
 * The gate's question for item 2 (src/pageGate.js readsAsSelectedSizeUnavailable()).
 * @param {object} signals - quickPageScanSignals()'s answer
 * @returns {boolean}
 */
function notifiesOnSelectedSize(signals) {
  if (typeof readsAsSelectedSizeUnavailable !== 'function') return false;
  try {
    return readsAsSelectedSizeUnavailable(signals, ownPurchaseControlTexts());
  } catch (err) {
    return false;
  }
}

/**
 * The size selected on the page, from the listing's own size options: a chip
 * or radio whose aria-label ends ", selected" (Target's "Band Size, 36,
 * selected") or that is aria-checked, aria-pressed or aria-selected, a checked
 * radio, or the chosen option of a <select> named for size. Never one in a
 * block of other products. Read the way the listing's sizes were read (`kind`):
 * on a band/cup listing a whole size or a band and a cup (split rows), on a
 * letter listing a letter ("M" is a cup letter too, so the kind decides), on a
 * band-only listing a band. Anything else (a colour, a tab) does not read and
 * is left out. Null unless exactly one size reads.
 *
 * @param {'pair'|'letter'|'band'} kind
 * @returns {{pair?:string, band?:number, letter?:string, printed:string}|null}
 */
function readSelectedOwnSize(kind) {
  const texts = [];
  const saysSelected = (el) => /,\s*selected\s*$/i.test(el.getAttribute('aria-label') || '')
    || ['aria-checked', 'aria-pressed', 'aria-selected'].some((name) => el.getAttribute(name) === 'true')
    || (el.tagName === 'INPUT' && el.type === 'radio' && el.checked === true);
  document.querySelectorAll('button, a, [role="radio"], [role="option"], input[type="radio"], li').forEach((el) => {
    if (!saysSelected(el) || isInOtherProductBlock(el)) return;
    let text = el.tagName === 'INPUT'
      ? ((el.labels && el.labels[0] && el.labels[0].textContent) || el.value || '')
      : (isVisible(el) ? readVisibleText(el) : '');
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (text && text.length <= 24) texts.push(text);
  });
  document.querySelectorAll('select').forEach((select) => {
    if (isInOtherProductBlock(select)) return;
    const name = `${select.name || ''} ${select.id || ''} ${select.getAttribute('aria-label') || ''}`;
    if (!/size/i.test(name)) return;
    const option = select.selectedOptions && select.selectedOptions[0];
    const text = option ? String(option.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (text && text.length <= 24) texts.push(text);
  });
  const printed = texts.join(' ');
  if (kind === 'letter') {
    const letters = new Set(texts.map((text) => (typeof parseAlphaSizeToken === 'function' ? parseAlphaSizeToken(text) : null)).filter(Boolean));
    return letters.size === 1 ? { letter: [...letters][0], printed } : null;
  }
  const pairs = new Set();
  const bands = new Set();
  const cups = new Set();
  texts.forEach((text) => {
    const whole = typeof parseSizeToken === 'function' ? parseSizeToken(text) : null;
    if (whole) { pairs.add(`${whole.band}${whole.cup}`); return; }
    const band = typeof parseBandOnlyToken === 'function' ? parseBandOnlyToken(text) : null;
    if (band != null) { bands.add(band); return; }
    const cup = typeof parseCupOnlyToken === 'function' ? parseCupOnlyToken(text) : null;
    if (cup) cups.add(cup);
  });
  if (kind === 'band') return (!pairs.size && bands.size === 1) ? { band: [...bands][0], printed } : null;
  if (pairs.size === 1 && !bands.size && !cups.size) return { pair: [...pairs][0], printed };
  if (!pairs.size && bands.size === 1 && cups.size === 1) return { pair: `${[...bands][0]}${[...cups][0]}`, printed };
  return null;
}

// Item 1: the stores Measured is built and benchmarked for (benchmark/), named
// here because nothing else in the extension names all seven (Kohl's has no
// site adapter of its own).
const BENCHMARKED_RETAILER_DOMAINS = ['amazon.com', 'walmart.com', 'target.com', 'macys.com', 'nordstrom.com', 'kohls.com', 'jcpenney.com'];

/**
 * Item 1: whether Measured knows this store: one of the seven retailers, a
 * host with a retailer adapter or a site adapter, or a brand's own store
 * (brands.json `hosts`).
 * @returns {Promise<boolean>}
 */
async function storeIsKnown() {
  const host = location.hostname.toLowerCase();
  const bare = host.replace(/^www\./, '');
  if (BENCHMARKED_RETAILER_DOMAINS.some((domain) => bare === domain || bare.endsWith(`.${domain}`))) return true;
  if (getActiveAdapter()) return true;
  // Phase 446: an entry that only declares a reader for the store's page data
  // (`knownStore: false`: Aerie's dropdown, Soma's record) doesn't make the store
  // known; where its sizes go unread (Aerie's phone page) the card says so, as before.
  const declared = typeof SITE_ADAPTERS !== 'undefined' ? (SITE_ADAPTERS[host] || SITE_ADAPTERS[bare] || SITE_ADAPTERS[`www.${bare}`]) : null;
  if (declared && declared.knownStore !== false) return true;
  try {
    const data = _brandDataPromise ? await _brandDataPromise : null;
    const brands = data && data.brands;
    return !!(matchBrandByHost(brands, host) || matchBrandByHost(brands, bare) || matchBrandByHost(brands, `www.${bare}`));
  } catch (err) {
    return true; // brand data failed to load: Phase 383's own card says so
  }
}

/**
 * Both of Dan's decisions, applied to a finished read.
 *
 * Item 1: on a store Measured does not know, where none of the listing's sizes
 * were read, `storeUnknown` tells the popup to show her base size under "Your
 * size", at Limited Data, with "Measured can't read this store's sizes, so this
 * is your base size, not one from this listing." (src/decideAnswer.js). The
 * field is set only then, so every other payload is exactly as before.
 *
 * Item 2: where the page's own purchase control asks to be notified, the size
 * selected on the page is marked sold out, and nothing else: a band/cup pair
 * joins the grid's `soldOutPairs` (and leaves `availablePairs`), a letter
 * leaves `availableLabels`, a band leaves a band-only listing's bands. Where
 * no size was read in stock, or the selected size cannot be told, it is the
 * listing-unavailable answer the gate gave before (Phase 315).
 */
async function finishListingPayload(payload, diagnostics) {
  if (!payload || !payload.ok) return payload;

  if (notifiesOnSelectedSize(quickPageScanSignals())) {
    const grid = payload.grid;
    const alpha = payload.alphaGrid;
    const bandOnly = payload.bandOnly;
    const gridHasStock = !!(grid && (Array.isArray(grid.availablePairs)
      ? grid.availablePairs.length > 0
      : (grid.availableBands || []).length > 0 && (grid.availableCups || []).length > 0));
    const anyInStock = gridHasStock || !!(alpha && (alpha.availableLabels || []).length) || !!(bandOnly && (bandOnly.availableBands || []).length);
    const kind = gridHasStock ? 'pair' : (alpha && (alpha.availableLabels || []).length ? 'letter' : 'band');
    const selected = anyInStock ? readSelectedOwnSize(kind) : null;
    // Phase 389: one bra, one card. Where every pair's stock is the page's own
    // stock answer (content.js pageStockChipsForTree(), Target), that answer
    // already names the selected item's, and the selected size is read like
    // every other. Read live in Dan's Chrome on the SE1102 (2026-10-06): White
    // 36B and 36DD showed only "Notify me when available", for pickup at his
    // store, while the page said "Shipping: Arrives by Fri" and the answer
    // IN_STOCK, so the selected size alone was called sold out and the card
    // changed with the selection.
    const answered = !!(selected && selected.pair && grid && grid.stockFromPageAnswer === true
      && [...(grid.stockShownPairs || []), ...(grid.soldOutPairs || [])].includes(selected.pair));
    let marked = null;
    if (answered) {
      recordStageSafely(diagnostics, 'a "Notify me" on the selected size', () => ({ anyInStock, selected, marked: false, answeredByPageStock: true }), Date.now());
    } else if (selected && selected.pair && grid) {
      marked = { ...grid, soldOutPairs: [...new Set([...(grid.soldOutPairs || []), selected.pair])] };
      if (Array.isArray(grid.availablePairs)) marked.availablePairs = grid.availablePairs.filter((pair) => pair !== selected.pair);
      payload = { ...payload, grid: marked };
    } else if (selected && selected.letter && alpha) {
      const keep = (alpha.availableLabels || []).filter((label) => parseAlphaSizeToken(label) !== selected.letter);
      if (keep.length !== (alpha.availableLabels || []).length) {
        marked = { ...alpha, availableLabels: keep };
        payload = { ...payload, alphaGrid: marked };
      }
    } else if (selected && selected.band != null && bandOnly) {
      marked = { ...bandOnly, availableBands: (bandOnly.availableBands || []).filter((band) => band !== selected.band) };
      payload = { ...payload, bandOnly: marked };
    }
    if (!answered) {
      recordStageSafely(diagnostics, 'a "Notify me" on the selected size', () => ({
        anyInStock, selected, marked: !!marked,
      }), Date.now());
      if (!marked) return { ok: false, reason: 'listing-unavailable' };
      payload = { ...payload, selectedSizeNotify: { printed: selected.printed, ...(selected.pair ? { pair: selected.pair } : {}), ...(selected.letter ? { letter: selected.letter } : {}), ...(selected.band != null ? { band: selected.band } : {}) } };
    }
  }

  const sizesRead = !!(payload.grid || payload.alphaGrid || payload.bandOnly || payload.oneSizeOnly);
  if (!sizesRead && !payload.brandDataUnavailable && !(await storeIsKnown())) {
    payload = { ...payload, storeUnknown: true };
  }
  return payload;
}

// ===========================================================================
// Phase 22 Fix 2: extraction state machine + live popup connection.
//
// The constraint this exists for: an MV3 popup is DESTROYED the moment
// it closes. Any "wait for the async answer" logic living in the
// popup's own script dies with it. Since Phase 21 made chart reading
// genuinely slower and more real (waits, retries, backoff), the popup
// was routinely asking a question whose answer arrived after the popup
// no longer existed to hear it — which is exactly why "wait a few
// seconds and reopen" became the de facto workaround, and why the
// first open looked blank.
//
// So the work is owned by the CONTENT SCRIPT, which lives as long as
// the page does:
//   - the popup's request never blocks on the work; it is answered
//     immediately with either a finished result or `status:'pending'`
//   - the work continues whether or not the popup is still open
//   - when it finishes, the result is kept here AND pushed to any
//     popup that happens to be open right now
//   - a later popup open is answered instantly from that kept result,
//     without pressing the retailer's Size Guide trigger a second time
// ===========================================================================

const extractionState = { key: null, status: 'idle', payload: null, retriedChartRead: false, retriedSizeRead: false, retriedStockRead: false };
const connectedPopupPorts = new Set();

/**
 * A stable identity for "the product this page is showing", so a repeat
 * popup open can be recognised as the same question. Falls back to the
 * URL when the page exposes no product id.
 */
function currentExtractionKey(product) {
  return (product && product.id) ? `${location.hostname}::${product.id}` : location.href;
}

/**
 * Phase 381 (P2): what the page's own size options say right now, for
 * deciding whether a finished answer still describes the page. The answer is
 * kept per product (`host::product id`), which a colour chosen in place does
 * not move, so the first colour's sizes and stock were replayed for the second
 * (against the rule that stock is read live, never cached). The address and
 * every size option's text and sold-out mark are compared; where they differ,
 * the answer is read again (its chart and style still come from the sizing
 * cache, so nothing is pressed twice). A page whose options can't be read
 * compares as its address alone.
 *
 * Phase 444: and the page's own stock answer (siteAdapters.js `pageChildStock`,
 * Target), by how much of it has arrived (pageStockAnswerKey()). On the iPhone
 * app's Shop tab the card reads a Target page as it finishes loading, and the
 * answer can come later: the chips read before it carry no stock, and an answer
 * made then said "Check stock when you pick your size" for the page's life.
 *
 * @param {string} [stockKey] - pageStockAnswerKey() as it was when the answer was begun
 * @returns {string}
 */
function pageStockFingerprint(stockKey) {
  return `${pageOptionsFingerprint()}${stockKey === undefined ? pageStockAnswerKey() : stockKey}`;
}

/**
 * Phase 444: how much of the page's own stock answer (and the variation tree
 * src/pageChildStock.js copies with it) has arrived, on a host that declares
 * one; '' elsewhere.
 *
 * @returns {string}
 */
function pageStockAnswerKey() {
  const siteConfig = (typeof SITE_ADAPTERS !== 'undefined') ? SITE_ADAPTERS[location.hostname] : null;
  const declared = siteConfig && siteConfig.pageChildStock;
  if (!declared) return '';
  const size = (id) => { const node = document.getElementById(id); return node ? String(node.textContent || '').length : 0; };
  return `#stock=${size(declared.nodeId)}:${size('measured-page-variation-tree')}`;
}

/** The address, every size option's label, sold-out mark and selection, and an adapter's chosen colour. */
function pageOptionsFingerprint() {
  let options = '';
  try {
    options = readSizeSelectorCandidates()
      .map((cluster) => cluster.map((item) => `${item.label}${item.disabled ? '!' : ''}${item.selected ? '*' : ''}`).join(','))
      .join('|');
  } catch (err) {
    options = '';
  }
  // Phase 413: and the colour a retailer adapter reads as chosen. On Victoria's
  // Secret a colour clicked leaves the address as it was, and two colours'
  // band and cup rows can read alike, so the colour itself decides.
  let colour = '';
  try {
    const adapter = getActiveAdapter();
    colour = (adapter && typeof adapter.chosenColourKey === 'function') ? (adapter.chosenColourKey() || '') : '';
  } catch (err) {
    colour = '';
  }
  // Phase 446: and on a Shopify page, the colour its own control or swatch marks
  // chosen (the colours its record named at the last read), since the colour on
  // screen now decides the split rows' stock and a swatch click may change no size mark.
  if (!colour && shopifyRecordColours.length) {
    try {
      colour = readChosenColourOnPage() || readChosenSwatchColour(shopifyRecordColours) || '';
    } catch (err) {
      colour = '';
    }
  }
  // Phase 446 (found by the page interactions' Macy's drawing): and on any store,
  // every colour radio or select's chosen value. Macy's moves its swatch radio
  // (color-swatches-<id>) and keeps its address, and where the size tiles read the
  // same in both colours nothing else here changed: the card kept the first
  // colour's stock.
  let colourControls = '';
  try {
    const named = (n) => /colou?r|swatch|shade/i.test(String(n || ''));
    // Phase 490 (Dan's answer, 2026-11-13): and a colour select the store's adapter names (`colourSelectIds`:
    // Sierra's selectedProperty1, set in place when she picks a colour), which the test above doesn't know.
    const declaredIds = ((typeof SITE_ADAPTERS !== 'undefined' && SITE_ADAPTERS[location.hostname]) || {}).colourSelectIds;
    const declared = (Array.isArray(declaredIds) ? declaredIds : [])
      .map((id) => document.getElementById(id))
      .filter((s) => s && s.tagName === 'SELECT' && !named(s.name) && !named(s.id));
    colourControls = [
      ...Array.from(document.querySelectorAll('input[type="radio"]:checked')).filter((i) => named(i.name)).map((i) => `${i.name}=${i.value}`),
      ...Array.from(document.querySelectorAll('select')).filter((s) => named(s.name) || named(s.id)).map((s) => `${s.name || s.id}=${s.value}`),
      ...declared.map((s) => `${s.name || s.id}=${s.value}`),
    ].join(',');
  } catch (err) {
    colourControls = '';
  }
  // Phase 466 (Dan's batch 6): and the listing's own JSON-LD record, by its name, brand and ids. Nordstrom reached from
  // its search writes the record into the head (React Helmet) after the first read, which found no brand; its arrival
  // is a change, so the open card reads the page again.
  let record = '';
  try {
    const node = typeof listingProductNode === 'function'
      ? listingProductNode(Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent || ''), location.href, documentLoadedAt())
      : null;
    if (node) {
      const brand = node.brand && typeof node.brand === 'object' ? node.brand.name : node.brand;
      record = [node.name, brand, node.sku, node.productID, node.productGroupID, node.url].filter(Boolean).map(String).join('|');
    }
  } catch (err) {
    record = '';
  }
  return `${location.href}#${options}${colour ? `#colour=${colour}` : ''}${colourControls ? `#controls=${colourControls}` : ''}${record ? `#record=${record}` : ''}`;
}

function broadcastToPopups(payload) {
  connectedPopupPorts.forEach((port) => {
    try {
      port.postMessage({ type: 'MEASURED_RESULT', payload });
    } catch (err) {
      connectedPopupPorts.delete(port); // the popup closed mid-send
    }
  });
}

/**
 * Runs the real extraction once for a given product, keeps the result,
 * and pushes it to any open popup. Never runs twice concurrently for
 * the same product — a second popup open while work is in flight must
 * NOT press the retailer's Size Guide trigger again.
 */
async function startExtraction(product, key, forceFresh, session) {
  extractionState.key = key;
  extractionState.status = 'running';
  extractionState.payload = null;
  extractionState.fingerprint = null;
  // Phase 444: the stock answer as it stood when this read began, so one that
  // arrives while it runs still reads as a change afterwards.
  const stockKeyAtStart = pageStockAnswerKey();
  // Phase 462: and the page's options as they stood when it began. A colour or
  // band tapped while this read runs left its answer made from the page before
  // the tap, and the options read at the end (after it) as the page now is, so
  // the change never read as one and the open card kept the earlier state.
  // Where the page showed no size options yet (still drawing), the end's.
  const optionsAtStart = pageOptionsFingerprint();
  let sizesAtStart = false;
  try { sizesAtStart = readSizeSelectorCandidates().length > 0; } catch (err) { sizesAtStart = false; }

  let payload;
  try {
    payload = await buildProductPayload(product, forceFresh, session);
  } catch (err) {
    payload = { ok: false, status: 'failed', reason: 'extraction-error' };
    // A crash inside extraction used to vanish entirely: the session
    // was only saved on the success path, so the report for the run
    // that actually broke did not exist. It is now saved WITH the
    // error, which is the single most useful thing a report can carry.
    //
    // Phase 39: this run's OWN session, not whichever one happens to be
    // globally active. A forced re-check begins a new session while an
    // earlier read may still be in flight, so reading the global here
    // could end, and file a crash against, the wrong read entirely.
    await endDiagnosticSession(session || activeDiagnosticSession, 'extraction crashed', {
      error: `${err && err.name}: ${err && err.message}`,
      where: (err && err.stack || '').split('\n').slice(0, 3).join(' | '),
    });
  }
  // Phase 381 (P2): what the page's size options said when this answer was
  // made, so a later open replays it only while they still say it.
  if (payload && payload.ok) {
    const optionsNow = pageOptionsFingerprint();
    extractionState.fingerprint = `${sizesAtStart && optionsAtStart !== optionsNow ? optionsAtStart : optionsNow}${stockKeyAtStart}`;
  }

  // Phase 24: a result built on a chart read that TIMED OUT is real
  // enough to show immediately, but it is not this page's final answer —
  // it is whatever the fallback could manage. Marking it provisional
  // lets a later popup open try the chart once more instead of
  // inheriting the fallback for the rest of the page's life, which is
  // what made the same product look permanently broken on one load and
  // fine on the next.
  if (payload && payload.ok && payload.chartReadIncomplete && !extractionState.retriedChartRead) {
    extractionState.status = 'done-provisional';
  } else if (payload && payload.ok && payload.sizeListUnread && !extractionState.retriedSizeRead) {
    // Phase 364, Part 7: the same for a size list that had not loaded: shown
    // now, honestly, and read again, once, when the popup next opens.
    extractionState.status = 'done-provisional';
  } else if (payload && payload.ok && payload.pageStockUnread && !extractionState.retriedStockRead) {
    // Phase 381 (K33): and for chips read before the page's own stock answer
    // arrived: no stock claimed now, read again, once, at the next open.
    extractionState.status = 'done-provisional';
  } else {
    extractionState.status = payload && payload.ok ? 'done' : 'failed';
  }
  extractionState.payload = payload;
  broadcastToPopups(payload);
}

// A popup opens a port for the lifetime of that popup instance. It is
// the only way a result that finishes AFTER the request can reach a
// popup that is still open — and it correctly goes nowhere when the
// popup has already been destroyed.
//
// Guarded the same way this file already guards chrome.storage: the
// live-updates channel is an enhancement, and its absence must never
// stop the extraction itself from running and being cached (which is
// what makes the NEXT popup open correct regardless).
// ===========================================================================
// FRAME SCOPING (Phase 34)
//
// manifest.json now sets all_frames:true for gap.com, because Old
// Navy's real Size Guide chart lives inside a same-origin iframe that
// the content script could never previously reach. That means this
// entire file now also loads inside every matching frame on the page,
// including ad frames, analytics frames, and the chart frame itself.
//
// So every entry point is scoped explicitly rather than left to chance.
// The page gate WOULD reject the chart frame on its own (verified
// directly against the live asset: no bra word in its title or path,
// and no add-to-cart control, so both halves of the gate fail
// independently, and it has no title, h1 or JSON-LD for product
// extraction to find either). But relying on that would mean every
// unrelated iframe still ran the gate, still opened a diagnostic
// session, and still replied to the popup's message. chrome.tabs
// .sendMessage with no frameId reaches EVERY frame, so several frames
// answering one request is a real problem, not a theoretical one.
// ===========================================================================

const IS_TOP_FRAME = (() => {
  try {
    return window.top === window;
  } catch (err) {
    return false; // cross-origin ancestor: not our top frame either way
  }
})();

const IS_GAP_SIZE_CHART_FRAME = !IS_TOP_FRAME && location.pathname.includes('/sizeChart/');

/**
 * The bridge between the chart frame and the top frame's existing
 * trigger/wait machinery (Phase 34, Fix 2).
 *
 * The design question was how a postMessage can satisfy
 * domTrigger.js's waitForContent(), which is built entirely around a
 * MutationObserver and an isReady() predicate polling the top-frame
 * DOM. A message is not a DOM mutation, so a naive listener would
 * resolve nothing, and adding a separate promise for this one case
 * would give the project a second, parallel way of waiting that the
 * retry, backoff, settle and timeout logic knows nothing about.
 *
 * Instead the received chart is stored here AND a sentinel node in the
 * top-frame DOM is mutated. That mutation is a real one, so the
 * existing observer wakes exactly as it does for any other content
 * arriving, isReady() reads the stored value, and every piece of the
 * existing machinery applies unchanged: the same retry budget, the
 * same backoff, the same settle window, the same timeout, the same
 * dismiss-on-failure, and critically the same honest failure
 * vocabulary. A frame that never loads or never posts is
 * indistinguishable from any other content that never appeared, and is
 * reported as 'content-never-appeared'; a Size Guide button that was
 * never found is still 'trigger-not-found'.
 */
const GAP_CHART_MESSAGE = 'MEASURED_GAP_SIZE_CHART';
let _bridgedGapChart = null;

function readBridgedGapChart() {
  return _bridgedGapChart;
}

function _wakeChartObservers() {
  try {
    let sentinel = document.getElementById('measuredChartBridge');
    if (!sentinel) {
      sentinel = document.createElement('div');
      sentinel.id = 'measuredChartBridge';
      sentinel.hidden = true;
      document.documentElement.appendChild(sentinel);
    }
    // The attribute change IS the mutation the existing observer is
    // already watching for. Nothing reads this value; its only job is
    // to be a change.
    sentinel.setAttribute('data-received-at', String(Date.now()));
  } catch (err) {
    // A sentinel we cannot create only costs us the immediate wake-up;
    // the attempt's own timeout still applies.
  }
}

if (IS_GAP_SIZE_CHART_FRAME) {
  // Inside the chart frame this is ALL that runs. No page gate, no
  // product extraction, no diagnostics, no message listener.
  const postChart = () => {
    try {
      const buckets = (typeof parseGapBraChart !== 'undefined') ? parseGapBraChart(document) : null;
      if (buckets && buckets.length) {
        window.parent.postMessage({ type: GAP_CHART_MESSAGE, buckets }, location.origin);
      }
    } catch (err) {
      // Never let a chart-frame failure surface as a page error; the
      // top frame's own timeout reports it honestly instead.
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', postChart);
  } else {
    postChart();
  }
  // The asset swaps which category is `.active` after load, so a
  // single parse at load can miss the bras chart entirely.
  const chartObserver = new MutationObserver(postChart);
  chartObserver.observe(document.documentElement, { attributes: true, subtree: true, childList: true });
}

if (IS_TOP_FRAME) {
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.type !== GAP_CHART_MESSAGE || !Array.isArray(data.buckets) || !data.buckets.length) return;
    _bridgedGapChart = data.buckets;
    _wakeChartObservers();
  });
}

if (IS_TOP_FRAME && chrome.runtime && chrome.runtime.onConnect) {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'measured-popup') return;
    connectedPopupPorts.add(port);
    port.onDisconnect.addListener(() => connectedPopupPorts.delete(port));
    watchForPageChange();
  });
}

// ===========================================================================
// Phase 444 (Dan's brief, 2026-10-18): the page changed under an open card.
// Target changes colour without loading a page, and the card kept its first
// reading ("Sandbank Brown 36C" after Red was picked); where that first
// colour's stock was read, the card could go on saying "in stock" for a colour
// her size is sold out in. And on the iPhone app's Shop tab, where the card
// stays open, out of sight, for the page's whole life, Target's own stock
// answer could land after the card had read the page, which then said "Check
// stock when you pick your size" for good.
//
// While a card is open (a port is connected), what the answer was made from
// (extractionState.fingerprint: the address, every size option's label,
// sold-out mark and selection, a chosen colour, the page's own stock answer)
// is compared with the page as it is now, whenever the page has changed. Once
// it differs, and has held still for PAGE_CHANGE_SETTLE_MS, every open card is
// told (MEASURED_PAGE_CHANGED): it takes its answer down at once and asks
// again, and the next ask reads the page again (answerPastTheGate()). Nothing
// is clicked or requested; a read in progress is left to finish. At most
// PAGE_CHANGE_MAX_PER_MINUTE a minute, so a page whose options keep moving
// can't keep a card re-reading.
//
// Phase 462 (Dan's Auden, build 100, 2026-10-25): that limit was 6, and a
// shopper tapping colours and bands reaches 6 in well under a minute. Past it
// the open card kept the last colour's reading: his page saved on Black 34C
// held the Red 32C reading of 15 seconds before ("32DDD is sold out in this
// color", where Black has it in stock). A read here clicks nothing (its chart
// and style come from the sizing cache), so the limit is now one a person
// tapping every two seconds never reaches; a page flipping on its own faster
// than PAGE_CHANGE_SETTLE_MS is never read at all.
// ===========================================================================
const PAGE_CHANGE_POLL_MS = 400;
// The 1.1.0 audit (F4.3 / F7.5): what a swim or underwear card was made from, where the bra gate refused the listing and
// so the bra read (which sets extractionState.fingerprint) never ran. Set when such a card is answered; the watcher
// compares the page with it as with the bra read's.
let garmentPageFingerprint = null;
// Phase 531 (the store sweep's Stage 2a, its cause 9; the coordinator's answer 4 at ANSWERS_526_STAGE1.md, Dan's Target
// case): the size charts a swim or underwear card was read with (src/listingSizeChart.js garmentChartsKey()), or null.
// While the card is open, a chart that comes into the page afterwards, as when the shopper opens the size guide herself
// and the store draws its chart only then (12 of the 99 listings the sweep froze with their guide open: Halara, Pact, Calvin Klein's underwear,
// SKIMS swim), is read and sent to the card (MEASURED_GARMENT_CHARTS), which redraws only where it gives another answer
// (popup.js renderGarmentCard()). Nothing is clicked or fetched: the page is read as she left it.
let garmentChartsAtRead = null;
// Phase 531 (the coordinator's answer 6 at MERGE_531, 2026-11-30): the page gate's answer for a swim or underwear card
// whose sizes the page didn't draw when it was read, or null. Some stores draw the size list only after her tap (the
// sweep found Aerie, SKIMS underwear, Calvin Klein swim and JCPenney so); while the card is open, the list the page then
// draws is read and sent to the card (MEASURED_GARMENT_SIZES), which redraws only where its answer differs, as for the
// guide she opens. Nothing is clicked or fetched.
let garmentSizesAwaited = null;
const PAGE_CHANGE_SETTLE_MS = 600;
const PAGE_CHANGE_MAX_PER_MINUTE = 30;
let pageChangeWatching = false;

function watchForPageChange() {
  if (pageChangeWatching || !IS_TOP_FRAME || typeof MutationObserver !== 'function') return;
  pageChangeWatching = true;
  let dirty = true;
  let href = location.href;
  let seen = null;
  let seenSince = 0;
  let toldFor = null;
  const told = [];
  let chartsDirty = true;
  let chartsSeen = null;
  let chartsSince = 0;
  let sizesDirty = true;
  let sizesSeen = null;
  let sizesSince = 0;
  new MutationObserver(() => { dirty = true; chartsDirty = true; sizesDirty = true; }).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, characterData: true,
    attributeFilter: ['class', 'disabled', 'aria-disabled', 'aria-checked', 'aria-selected', 'aria-pressed', 'aria-label', 'data-selected', 'href'],
  });
  setInterval(() => {
    if (location.href !== href) { href = location.href; dirty = true; }
    // Phase 531: a swim or underwear card's charts, once the page has changed and held still.
    if (chartsDirty && connectedPopupPorts.size && garmentChartsAtRead !== null && extractionState.status !== 'running') {
      chartsDirty = false;
      let charts = null;
      try { charts = readGarmentPageCharts(); } catch (err) { charts = null; }
      const key = charts ? garmentChartsKey(charts) : garmentChartsAtRead;
      if (key === garmentChartsAtRead) chartsSeen = null;
      else if (key !== chartsSeen) { chartsSeen = key; chartsSince = Date.now(); chartsDirty = true; }
      else if (Date.now() - chartsSince < PAGE_CHANGE_SETTLE_MS) chartsDirty = true;
      else {
        while (told.length && Date.now() - told[0] > 60000) told.shift();
        if (told.length >= PAGE_CHANGE_MAX_PER_MINUTE) chartsDirty = true;
        else {
          told.push(Date.now());
          garmentChartsAtRead = key;
          chartsSeen = null;
          connectedPopupPorts.forEach((port) => {
            try {
              port.postMessage({ type: 'MEASURED_GARMENT_CHARTS', charts });
            } catch (err) {
              connectedPopupPorts.delete(port);
            }
          });
        }
      }
    }
    // Phase 531 (answer 6 at MERGE_531): a swim or underwear card's sizes, drawn after its read (her tap), once the page
    // has drawn them and held still. Read as the card's read reads them (readGarmentSizesForPage()); told once.
    if (sizesDirty && connectedPopupPorts.size && garmentSizesAwaited !== null && extractionState.status !== 'running') {
      sizesDirty = false;
      let sizes = null;
      try { sizes = readGarmentSizesForPage(garmentSizesAwaited); } catch (err) { sizes = null; }
      const key = sizes && sizes.read === true ? JSON.stringify(sizes) : null;
      if (key === null) sizesSeen = null;
      else if (key !== sizesSeen) { sizesSeen = key; sizesSince = Date.now(); sizesDirty = true; }
      else if (Date.now() - sizesSince < PAGE_CHANGE_SETTLE_MS) sizesDirty = true;
      else {
        while (told.length && Date.now() - told[0] > 60000) told.shift();
        if (told.length >= PAGE_CHANGE_MAX_PER_MINUTE) sizesDirty = true;
        else {
          told.push(Date.now());
          garmentSizesAwaited = null;
          sizesSeen = null;
          // From here the page is watched as a read listing's is (the 1.1.0 audit, F4.3): its stock, against these sizes.
          garmentPageFingerprint = pageStockFingerprint();
          connectedPopupPorts.forEach((port) => {
            try {
              port.postMessage({ type: 'MEASURED_GARMENT_SIZES', sizes });
            } catch (err) {
              connectedPopupPorts.delete(port);
            }
          });
        }
      }
    }
    if (!dirty || !connectedPopupPorts.size) return;
    const baseline = extractionState.fingerprint || garmentPageFingerprint;
    if (extractionState.status === 'running' || !baseline) return;
    dirty = false;
    const now = pageStockFingerprint();
    if (now === baseline || now === toldFor) { seen = null; return; }
    if (now !== seen) { seen = now; seenSince = Date.now(); dirty = true; return; }
    if (Date.now() - seenSince < PAGE_CHANGE_SETTLE_MS) { dirty = true; return; }
    while (told.length && Date.now() - told[0] > 60000) told.shift();
    if (told.length >= PAGE_CHANGE_MAX_PER_MINUTE) { dirty = true; return; }
    told.push(Date.now());
    toldFor = now;
    seen = null;
    connectedPopupPorts.forEach((port) => {
      try {
        port.postMessage({ type: 'MEASURED_PAGE_CHANGED' });
      } catch (err) {
        connectedPopupPorts.delete(port);
      }
    });
  }, PAGE_CHANGE_POLL_MS);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'MEASURED_GET_PRODUCT_INFO') return;
  // Only the top frame ever answers. chrome.tabs.sendMessage with no
  // frameId reaches every frame, so without this the chart frame and
  // any ad or analytics frame would each run the gate, each open a
  // diagnostic session, and each try to reply to one request.
  if (!IS_TOP_FRAME) return;
  // Phase 404: before anything this request reads could be saved.
  if (message.privateWindow === true) readingInPrivateWindow = true;
  // Phase 452: a card in developer mode says so, so this read keeps what it fetches for a capture.
  if (message.devMode === true) noteCaptureDevMode(true);

  // A session opens HERE, before the very first gate, so that every
  // possible outcome of this request produces a report. See
  // activeDiagnosticSession's own comment for the gap this closes.
  const diagnostics = beginDiagnosticSession(getActiveAdapter());

  // Phase 416 (Dan, 2026-10-10): a search, results, category or home page,
  // known from its address alone (src/listingAddress.js), is not one
  // product's page, and nothing on it is read. The popup asks no page like
  // this; any other caller is answered the same.
  if (typeof listingAddressKind === 'function' && listingAddressKind(location.href) === 'browse') {
    endDiagnosticSession(diagnostics, 'stopped at the page gate', {
      outcome: "this page's address is a search, results, category or home page, not one product's, so nothing on it was read",
    });
    sendResponse({ ok: false, reason: 'not-a-single-product' });
    return undefined;
  }

  // Fix 5: a cheap pre-check before any of the heavier DOM-scanning/
  // chart-matching pipeline runs at all. Deliberately simple — a gate,
  // not a classifier — and deliberately lenient: if this is unsure,
  // it lets the real pipeline run rather than risk a false negative on
  // an actual product page.
  // Phase 315: when the page does say "bra" and only the purchase control
  // is missing, watch for it for up to GATE_BUY_SIGNAL_WAIT_MS before
  // refusing, and answer asynchronously. Read live 2026-09-21: Savage X
  // Fenty renders its buy button only once a pricing call returns, 1.7 to 5
  // seconds after navigation, and on 3 of 66 listings across the roster
  // (SKIMS, Alo, Honeylove) the gate refused at its first ask and passed
  // 0.6 to 1.2 seconds later. A popup opened in that window was told
  // "Couldn't identify this as a bra product" for good. The popup already
  // shows its loading state, so only a page refused anyway waits longer.
  const gateStartedAt = Date.now();
  // Phase 381 (P22): the popup stops waiting ANSWER_BUDGET_MS after it asks.
  // A read already running keeps the deadline it started with.
  if (extractionState.status !== 'running') answerDeadlineAt = gateStartedAt + ANSWER_BUDGET_MS;
  const firstSignals = quickPageScanSignals();
  const mayWait = typeof shouldWaitForBuySignal === 'function' && typeof GATE_BUY_SIGNAL_WAIT_MS === 'number';
  // The 1.1.0 audit (F4.8): with the swimUnderwear flag on, a swim or underwear listing asked before its buy control
  // renders waits for it too (it was told "Couldn't find a bra, swimsuit or underwear here" for good). Flag off, as before.
  let garmentWait = false;
  if (mayWait && message.swimUnderwear === true && typeof shouldWaitForGarmentBuySignal === 'function' && typeof readGarmentPageInputs === 'function') {
    try {
      garmentWait = shouldWaitForGarmentBuySignal(firstSignals, readGarmentPageInputs(document, location, { sizeLabels: firstSignals.ownSizeLabels }));
    } catch (err) {
      garmentWait = false;
    }
  }
  if (looksLikeBraProductPage(firstSignals) || notifiesOnSelectedSize(firstSignals) || !mayWait || !(shouldWaitForBuySignal(firstSignals) || garmentWait)) {
    settleGate(firstSignals, 0);
    return undefined;
  }
  const gatePoll = setInterval(() => {
    const signals = quickPageScanSignals();
    const waitedMs = Date.now() - gateStartedAt;
    const garmentBought = garmentWait && (typeof hasGarmentBuySignal === 'function' ? hasGarmentBuySignal(signals) : (typeof hasBuySignal === 'function' && hasBuySignal(signals)));
    if (!looksLikeBraProductPage(signals) && !notifiesOnSelectedSize(signals) && !garmentBought && waitedMs < GATE_BUY_SIGNAL_WAIT_MS) return;
    clearInterval(gatePoll);
    settleGate(signals, waitedMs);
  }, GATE_BUY_SIGNAL_POLL_MS);
  return true; // sendResponse is called after the wait

  function settleGate(signals, waitedMs) {
    // Phase 511 (SU-6): with the swimUnderwear flag on (the popup's request says so), the answer this request
    // gives first also carries what the listing is and, for swim and underwear, its sizes and their stock
    // (readGarmentSizesForPage()), as `garmentRead`. No card reads it until SU-8, so every card is today's.
    // With the flag off, sendResponse is the one this listener was handed, unchanged.
    if (message.swimUnderwear === true && typeof pageGateAnswer === 'function' && typeof readGarmentPageInputs === 'function') {
      const handed = sendResponse;
      sendResponse = (answer) => {
        let garmentRead = null;
        try {
          const gate = pageGateAnswer(signals, readGarmentPageInputs(document, location, { sizeLabels: signals.ownSizeLabels }), { swimUnderwear: true });
          garmentRead = { gate, sizes: readGarmentSizesForPage(gate), page: readGarmentPageBrand() };
          // Phase 523 (UX-7, A): the listing's own size charts, read off the page with no click, for the card to choose from.
          if (gate && gate.garment && !gate.refused && typeof readGarmentPageCharts === 'function') garmentRead.charts = readGarmentPageCharts();
          // The 1.1.0 audit (F4.3 / F7.5): a swim or underwear card the bra read won't follow, the page as it was read.
          if (gate && gate.passed !== true && garmentRead.sizes && garmentRead.sizes.read === true) garmentPageFingerprint = pageStockFingerprint();
          // Phase 531 (the store sweep's cause 9): the charts this card was read with, so a chart the shopper's own tap
          // brings into the page (her size guide, opened) is told to it (watchForPageChange()).
          garmentChartsAtRead = gate && gate.garment && gate.garment !== 'bra' && !gate.refused && typeof garmentChartsKey === 'function'
            ? garmentChartsKey(garmentRead.charts || []) : null;
          // Phase 531 (answer 6 at MERGE_531): sizes the page hasn't drawn yet, awaited while the card is open.
          garmentSizesAwaited = gate && gate.garment && gate.garment !== 'bra' && !gate.refused && garmentRead.sizes && garmentRead.sizes.read !== true ? gate : null;
        } catch (err) {
          garmentRead = { error: `crashed (${err && err.name})` };
        }
        handed(answer && typeof answer === 'object' ? { ...answer, garmentRead } : answer);
      };
    }
    // Phase 384 (Dan's decision, PR #301): a "Notify me" control beside the
    // listing's own sizes speaks for the selected size, so the page is read and
    // only that size is marked (finishListingPayload()).
    const notifyOnSelected = notifiesOnSelectedSize(signals);
    const gatePassed = looksLikeBraProductPage(signals) || notifyOnSelected;
    recordStageSafely(diagnostics, 'page gate', () => ({
      passed: gatePassed,
      // The two things the gate actually decides on, verbatim, so a
      // wrongly-rejected real product page is diagnosable in one read
      // instead of by guessing which half failed.
      sawBraWordIn: signals.text,
      foundAddToCartControl: signals.hasAddToCartControl,
      foundSizeSelectorSignal: signals.hasSizeSelectorSignal,
      // Phase 307: the product form's own submit control and whether its
      // options sell band/cup sizes, the two ways past the gate added then.
      foundProductFormSubmit: signals.hasProductFormSubmit,
      // Phase 309: a product form carrying its variant, with no submit
      // control yet, the third way past the add-to-cart half.
      foundProductVariantForm: signals.hasProductVariantForm,
      productFormSellsBandCupSizes: (typeof sellsBandCupSizes === 'function')
        ? sellsBandCupSizes(signals.ownSizeLabels) : null,
      // Phase 310: which of the product's own size sources those came from.
      ownSizeLabelsSource: signals.ownSizeLabelsSource,
      // Phase 315: a Shopify Hydrogen cart form, the fourth way past the
      // add-to-cart half, and how long the gate waited for a purchase
      // control to render (0 when it did not wait).
      foundHydrogenCartForm: signals.hasHydrogenCartForm,
      // Phase 342: the listing's own purchase control before a size is
      // picked ("Select Size"), beside its own band/cup or alpha selector,
      // the fifth way past the add-to-cart half.
      foundSizeSelectionControl: signals.hasSizeSelectionControl,
      // Phase 384: passed on a "Notify me" control beside the listing's own sizes.
      notifyOnSelectedSize: notifyOnSelected,
      waitedForBuySignalMs: waitedMs,
    }), Date.now());

    if (!gatePassed) {
      // Phase 312: still refused, but a set sold as separate pieces says which
      // piece to open, rather than that this is not a bra product.
      let productSet = null;
      try { productSet = readProductSetPieces(); } catch (err) { productSet = null; }
      // Owner's decision, applied to Phase 315 at merge: a bra with nothing
      // buyable in any size, its only purchase control reading "Sold out" or
      // "Notify me when available" (Varley's Always Jay Bra), is told the
      // listing is unavailable rather than that it is not a bra product.
      // readsAsListingUnavailable() (src/pageGate.js) asks only when the
      // gate's bra half passed; the gate itself is unchanged.
      let listingUnavailable = false;
      if (!productSet && typeof readsAsListingUnavailable === 'function') {
        try {
          // Phase 325: and the controls styled as buttons that are not
          // <button>s, visible only (Agent Provocateur's "Out of stock").
          listingUnavailable = readsAsListingUnavailable(signals, ownPurchaseControlTexts())
            // Phase 414 (Phase 407's question 1): or where the page says it is
            // sold out in plain text, not on a control, and every offer in its
            // own JSON-LD is sold out (allProductOffersOutOfStock(), 1.1.7):
            // Shapermint's "Out of stock" paragraph, all 24 offers OutOfStock.
            // Asked only where the gate's bra half passed and no buy control
            // was found, so nothing is let through.
            || (typeof hasBraSignal === 'function' && typeof hasBuySignal === 'function' && hasBraSignal(signals) && !hasBuySignal(signals)
              && allProductOffersOutOfStock());
        } catch (err) {
          listingUnavailable = false;
        }
      }
      endDiagnosticSession(diagnostics, 'stopped at the page gate', {
        outcome: productSet
          ? `a set of ${productSet.pieceCount} separate pieces with no size of its own; ${productSet.braPieces.length} of them named for the shopper to open`
          : (listingUnavailable
            ? 'a bra page whose only purchase control says it is sold out or unavailable, so nothing downstream ran'
            : 'this page was not treated as a bra product page at all, so nothing downstream ran'),
      });
      sendResponse(productSet
        ? { ok: false, reason: 'product-set', setPieceCount: productSet.pieceCount, setBraPieces: productSet.braPieces }
        : { ok: false, reason: listingUnavailable ? 'listing-unavailable' : 'not-a-recognized-product-page' });
      return;
    }
    answerPastTheGate();
  }

  function answerPastTheGate() {
    const product = readPage();
    const key = currentExtractionKey(product);

    // A forced fresh read has to defeat BOTH caches, which is the part
    // that made this confusing for so long. The persistent
    // chrome.storage.local sizing cache is the one people think of, and
    // it is handled in buildProductPayload; this in-memory extractionState
    // is the other, and on its own it will happily replay a finished
    // payload for the rest of the page's life without re-running a single
    // step. Clearing the key here sends every branch below down the
    // full-extraction path.
    const forceFresh = !!message.forceFresh;
    if (forceFresh) {
      extractionState.key = null;
      extractionState.status = 'idle';
      extractionState.payload = null;
      extractionState.retriedChartRead = false;
      extractionState.retriedSizeRead = false;
      extractionState.retriedStockRead = false;
      // The THIRD cache, and the one that mattered most for verification.
      // A chart bridged over from the size-guide iframe used to survive a
      // forced re-check, so every re-check after the first resolved
      // instantly from it: triggerAndAwaitContent's already-present
      // short-circuit fired before the trigger was touched, giving
      // timesClicked:0 and tookMs:0 every time. The data was genuine, but
      // a repeat forced read could not re-exercise the click path at all,
      // which is precisely the path this project has spent the most time
      // verifying. Clearing it makes "forced" mean what it says.
      _bridgedGapChart = null;
    }

    // Already answered for this exact product: reply instantly, and
    // critically, do NOT re-run extraction — that is what keeps a repeat
    // popup open from pressing the retailer's Size Guide trigger again.
    // Phase 381 (P2): and only while the page's size options read as they did
    // (pageStockFingerprint()); a colour chosen in place is read again.
    // Phase 444: and a provisional answer likewise, which is replayed below
    // only while the page still says what it was made from; the page having
    // changed (another colour, Target's stock answer arrived), it is read
    // again with the card waiting, never shown first.
    const stillThisPage = extractionState.fingerprint == null || extractionState.fingerprint === pageStockFingerprint();
    if (extractionState.key === key && extractionState.status === 'done' && stillThisPage) {
      sendResponse(extractionState.payload);
      return;
    }

    // Phase 24: the previous answer came back on a chart read that timed
    // out. Show it straight away (never make someone wait again for a
    // result we already have), and quietly try the chart ONCE more in the
    // background — if it succeeds this time, the port pushes the better
    // answer and the panel upgrades in place. Bounded to a single retry
    // per page so a product that genuinely has no readable chart doesn't
    // press its trigger on every open.
    if (extractionState.key === key && extractionState.status === 'done-provisional' && stillThisPage) {
      sendResponse(extractionState.payload);
      // Phase 364: one retry for either reason; both are spent by it.
      if (extractionState.payload && extractionState.payload.sizeListUnread) extractionState.retriedSizeRead = true;
      if (extractionState.payload && extractionState.payload.pageStockUnread) extractionState.retriedStockRead = true;
      if (extractionState.payload && extractionState.payload.chartReadIncomplete) extractionState.retriedChartRead = true;
      startExtraction(product, key, forceFresh, diagnostics);
      return;
    }

    // Work is already in flight for this product (e.g. the popup was
    // closed and reopened mid-extraction): report that honestly and let
    // the port deliver the result. Starting a second run here would
    // press the trigger again.
    if (extractionState.key === key && extractionState.status === 'running') {
      sendResponse({ ok: true, status: 'pending' });
      return;
    }

    if (!product) {
      // The page may still be hydrating (client-rendered content arriving
      // after the initial HTML). One short retry before giving up, rather
      // than an unbounded poll — real Victoria's Secret product pages were
      // observed returning no product signal at all on some loads.
      setTimeout(() => {
        const retried = readPage();
        if (retried) {
          startExtraction(retried, currentExtractionKey(retried), forceFresh, diagnostics);
        } else {
          const payload = { ok: false, status: 'failed', reason: 'no-product-signal' };
          extractionState.key = key;
          extractionState.status = 'failed';
          extractionState.payload = payload;
          endDiagnosticSession(diagnostics, 'no product could be read from the page', {
            outcome: 'the page gate passed, but neither JSON-LD nor the title/h1 fallback yielded a product, twice',
            retriedAfterMs: 300,
          });
          broadcastToPopups(payload);
        }
      }, 300);
      sendResponse({ ok: true, status: 'pending' });
      return;
    }

    // Start the real work and answer immediately. The popup renders a
    // loading state off this reply rather than waiting on a channel that
    // may outlive it.
    startExtraction(product, key, forceFresh, diagnostics);
    sendResponse({ ok: true, status: 'pending' });
  }
});

// Phase 416 (Dan's decision, 2026-10-09): "Show me on the page". The card asks
// whether the size it names is exactly one option on this page (the button is
// offered only then), and, on her tap, to scroll to it and outline it
// (src/sizeOnPage.js). Nothing on the page is clicked, selected or changed.
// Asked only by the card she opened, on the page it read.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || (message.type !== 'MEASURED_LOCATE_SIZE' && message.type !== 'MEASURED_SHOW_SIZE')) return undefined;
  if (!IS_TOP_FRAME || typeof locateSizeOnPage !== 'function') return undefined;
  let located;
  try {
    located = locateSizeOnPage(document, message.target || {});
  } catch (err) {
    located = { found: false, reason: 'error' };
  }
  if (message.type === 'MEASURED_LOCATE_SIZE') {
    const answer = { found: !!located.found, how: located.how || null, reason: located.reason || null };
    // The option texts found, and (for audits/show-on-page-check.js) where they are now.
    if (located.found) answer.labels = located.labels || located.elements.map((el) => readVisibleText(el));
    if (located.found && message.withRects) {
      answer.rects = located.elements.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, left: r.left, width: r.width, height: r.height }; });
      answer.viewport = { width: window.innerWidth, height: window.innerHeight };
    }
    sendResponse(answer);
    return undefined;
  }
  if (!located.found) {
    sendResponse({ shown: false, reason: located.reason || null });
    return undefined;
  }
  let shown;
  try {
    shown = showSizeOnPage(located.elements);
  } catch (err) {
    shown = { shown: false };
  }
  sendResponse({ shown: !!shown.shown, how: located.how, reducedMotion: !!shown.reducedMotion });
  return undefined;
});

// ===========================================================================
// Phase 452 (Dan, 2026-10-20): developer mode only, what a "Save page for
// testing" capture needs from the reader (src/pageCapture.js), and the
// self-checks' scan of the page's size buttons (src/selfChecks.js).
//
// In developer mode (measuredDevMode stored as true, as popup.js's developer
// tools need; the card also says so with each request), each store answer the
// reader fetches for this page (a Shopify store's product record, a store's
// size-and-stock answer, the store's own page, Target's chart page) is copied as
// it arrives and kept in memory, the last 16, so a capture can hold what the
// reader read and a replay can serve it. Outside developer mode nothing is
// copied and nothing is kept. Nothing here makes a request, saves anything or
// changes what the reader reads.
// ===========================================================================
let captureRecording = false;
const recordedReaderFetches = [];

function noteCaptureDevMode(on) {
  captureRecording = on === true;
}

try {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get('measuredDevMode', (stored) => {
      if (stored && stored.measuredDevMode === true) noteCaptureDevMode(true);
    });
  }
} catch (err) {
  // No storage here: never developer mode.
}

/** A copy of one store answer the reader fetched, in developer mode only. */
function recordReaderFetch(url, response) {
  if (!captureRecording || readingInPrivateWindow || !response || typeof response.clone !== 'function') return;
  try {
    const copy = response.clone();
    const contentType = (response.headers && typeof response.headers.get === 'function' && response.headers.get('content-type')) || '';
    copy.text().then((body) => {
      recordedReaderFetches.push({ url: String(url), status: response.status, contentType, body: body.length > 3000000 ? null : body, at: Date.now() });
      while (recordedReaderFetches.length > 16) recordedReaderFetches.shift();
    }, () => {});
  } catch (err) {
    // A copy that fails is a capture without it, never a read that fails.
  }
}
globalThis.__measuredRecordReaderFetch = recordReaderFetch;

/** What the reader read on this page, for a capture: its answer (the page's facts), its diagnostics and the store answers it fetched. */
globalThis.__measuredCaptureContext = function measuredCaptureContext() {
  return {
    href: location.href,
    status: extractionState.status,
    answer: extractionState.payload || null,
    diagnostics: activeDiagnosticSession || lastFinishedDiagnosticSession || null,
    recording: captureRecording,
    fetches: recordedReaderFetches.slice(),
  };
};

// The card's developer-mode asks. Each needs src/pageCapture.js, which the card
// puts on the page first, in developer mode only (popup.js captureThisPage()).
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Phase 512 (SU-8): the swim and underwear card's question for stock (answerGarmentStockMessage(), defined below).
  if (message && message.type === 'MEASURED_GARMENT_STOCK') return answerGarmentStockMessage(message, sendResponse);
  if (!message || (message.type !== 'MEASURED_CAPTURE_PAGE' && message.type !== 'MEASURED_SCAN_SIZE_BUTTONS')) return undefined;
  if (!IS_TOP_FRAME) return undefined;
  if (message.type === 'MEASURED_SCAN_SIZE_BUTTONS') {
    try {
      sendResponse(typeof globalThis.__measuredScanSizeButtons === 'function' ? { ok: true, scan: globalThis.__measuredScanSizeButtons(document) } : { ok: false, reason: 'src/pageCapture.js is not on the page' });
    } catch (err) {
      sendResponse({ ok: false, reason: String((err && err.message) || err) });
    }
    return undefined;
  }
  if (typeof globalThis.__measuredCapturePage !== 'function') {
    sendResponse({ ok: false, reason: 'src/pageCapture.js is not on the page' });
    return undefined;
  }
  globalThis.__measuredCapturePage(message.options || {}).then(
    (result) => sendResponse(result),
    (err) => sendResponse({ ok: false, reason: `the capture failed (${(err && err.message) || err})` }),
  );
  return true;
});

// ===========================================================================
// Phase 512 (SU-8; Dan's answer 3 at MERGE_511): stock a swim or underwear page doesn't state, read the bra card's
// ways, only with the swimUnderwear flag on and only when the card asks (after it has drawn): Victoria's Secret's page
// re-read at its own address (Phase 457, readServedPageDataForPage(), where siteAdapters.js declares it), then the same
// size reader over it; else a Shopify product's own feed (/products/<handle>.js, the read-only same-origin GET the bra
// card makes, Phase 239), each size's availability in the colour on screen, or where every colour agrees. Never "in
// stock" without seeing it: a size the feed doesn't name keeps the page's own reading.
// ===========================================================================

/** A Shopify product's feed, as each size's stock, laid onto the page's own sizes; null where it can't be read. */
async function readGarmentShopifyFeed(sizes) {
  if (!sizes || sizes.read !== true || !Array.isArray(sizes.pieces) || sizes.pieces.length !== 1) return { sizes: null, outcome: 'not one size picker' };
  if (typeof isShopifyStorefront !== 'function' || !isShopifyStorefront({ shopifyFeaturesScript: !!document.querySelector('script#shopify-features') })) {
    return { sizes: null, outcome: 'not a Shopify storefront, so no request was made' };
  }
  const handle = shopifyProductHandle(location.pathname);
  if (!handle) return { sizes: null, outcome: 'not a /products/<handle> page, so no request was made' };
  const controller = (typeof AbortController === 'function') ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), SHOPIFY_FEED_TIMEOUT_MS) : null;
  try {
    const response = await fetch(shopifyFeedPath(handle), { method: 'GET', credentials: 'omit', signal: controller ? controller.signal : undefined });
    if (!response.ok) return { sizes: null, outcome: `the store answered HTTP ${response.status}` };
    recordReaderFetch(response.url || shopifyFeedPath(handle), response); // Phase 452: developer mode only
    const product = await response.json();
    const names = (Array.isArray(product.options) ? product.options : []).map((o) => String((o && o.name) || o || '').trim().toLowerCase());
    const sizeAt = names.findIndex((n) => /size/.test(n));
    const colourAt = names.findIndex((n) => /colou?r/.test(n));
    if (sizeAt === -1 || !Array.isArray(product.variants)) return { sizes: null, outcome: 'the feed names no size option' };
    const colour = sizes.colour ? String(sizes.colour).trim().toLowerCase() : null;
    const byLabel = new Map();
    product.variants.forEach((v) => {
      const value = (k) => String((v && v[`option${k + 1}`]) || '').trim();
      if (colour && colourAt !== -1 && value(colourAt).toLowerCase() !== colour) return;
      const label = value(sizeAt).toUpperCase();
      if (!label) return;
      const seen = byLabel.get(label) || [];
      seen.push(v.available === true);
      byLabel.set(label, seen);
    });
    if (!byLabel.size) return { sizes: null, outcome: 'the feed lists no size in the colour on screen' };
    let read = 0;
    const piece = sizes.pieces[0];
    const next = piece.sizes.map((s) => {
      const seen = byLabel.get(String(s.label).trim().toUpperCase());
      if (!seen) return s;
      read += 1;
      // Several colours, none chosen: in stock or sold out only where every one agrees (RULEBOOK 511.4).
      const all = seen.every(Boolean); const none = seen.every((x) => !x);
      return { ...s, inStock: all ? true : (none ? false : s.inStock) };
    });
    if (!read) return { sizes: null, outcome: 'the feed names none of the page\'s sizes' };
    return { sizes: { ...sizes, stockRead: true, source: `${sizes.source}; Shopify feed`, pieces: [{ ...piece, sizes: next }] }, outcome: 'read from the Shopify feed' };
  } catch (err) {
    return { sizes: null, outcome: `the request failed (${err && err.name})` };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * The card's question for stock (`MEASURED_GARMENT_STOCK`, the swimUnderwear flag on only), answered asynchronously:
 * true where it will answer, undefined where the message isn't this one. Asked from the page's last message listener
 * (below), so the page keeps its four.
 */
function answerGarmentStockMessage(message, sendResponse) {
  if (!message || message.type !== 'MEASURED_GARMENT_STOCK' || message.swimUnderwear !== true) return undefined;
  if (!IS_TOP_FRAME) return undefined;
  (async () => {
    try {
      const signals = quickPageScanSignals();
      const gate = pageGateAnswer(signals, readGarmentPageInputs(document, location, { sizeLabels: signals.ownSizeLabels }), { swimUnderwear: true });
      let sizes = readGarmentSizesForPage(gate);
      if (!sizes || sizes.read !== true || sizes.stockRead) { sendResponse({ sizes, outcome: 'the page states stock, or reads no sizes' }); return; }
      const served = await readServedPageDataForPage();
      if (served && /^read/.test(served.outcome || '')) {
        const again = readGarmentSizesForPage(gate);
        if (again && again.read && again.stockRead) { sendResponse({ sizes: again, outcome: served.outcome }); return; }
      }
      const feed = await readGarmentShopifyFeed(sizes);
      sendResponse(feed.sizes ? { sizes: feed.sizes, outcome: feed.outcome } : { sizes, outcome: feed.outcome });
    } catch (err) {
      sendResponse({ sizes: null, outcome: `crashed (${err && err.name})` });
    }
  })();
  return true;
}
