/**
 * Measured — each size's stock as the page's own stock answer gives it
 * (Phase 373, Part 4.3). Runs in the PAGE's world, on Target only
 * (manifest.json), before the page's own scripts.
 *
 * Target marks a size chip "Out of Stock" only for an item it flags sold out.
 * Its Target Plus listings sell by shipping alone, and an item whose shipping
 * is OUT_OF_STOCK but not flagged sold out keeps a plain chip: Avidlove's
 * white XL (target-1010249470), which Measured therefore called in stock, for
 * every body its answer was XL. The one place the page states each size's
 * stock is the answer its own script fetches after loading
 * (/cdui_orchestrations/v1/pages/pdp/deferred_enrichment/modules): every
 * child item of the listing with its shipping availability, which is what the
 * retailer benchmark's own answer key reads (benchmark/lib/truth.js target()).
 *
 * That request is the page's. It carries the shopper's store and location,
 * and Measured does not repeat it or make one of its own (Target refuses a
 * bare request anyway). This only listens: when the page's own fetch of that
 * answer resolves, a copy of the response is read, and each child item's
 * number and shipping status, and nothing else, is written to one inert
 * element, <script type="application/json" id="measured-page-child-stock">,
 * which content.js reads (readPageChildStock()) when the popup asks. The
 * page's own call is returned to it untouched, whatever happens here.
 *
 * Plain script, no module, nothing exported; everything in one closure so the
 * page's own globals are not touched but for the wrapped fetch (and, since
 * Phase 450, XMLHttpRequest's open, which only adds a listener to a wanted
 * request).
 */
(function measuredPageChildStock() {
  if (window.__measuredPageChildStock) return;
  window.__measuredPageChildStock = true;
  const NODE_ID = 'measured-page-child-stock';
  const TREE_NODE_ID = 'measured-page-variation-tree';
  // Phase 381: and the product answer itself (/cdui_orchestrations/v1/pages/pdp),
  // which Target's app fetches when the listing is reached by a link inside the
  // site (from search, a category or another listing). Then the page's
  // __NEXT_DATA__ still describes the page first loaded (read live 2026-09-30 on
  // Dan's SE6990 from a search page: its `page` was "/s", no variation tree, no
  // deferred stock answer), so no chip joined its item and his 32DDD read
  // "Availability not tracked". That answer carries every item's shipping
  // status (the same `children` shape) and the listing's variation tree, which
  // is copied, with the item numbers it names, to a second inert element that
  // content.js reads where __NEXT_DATA__'s tree does not name the page's item.
  // Phase 450 (Dan's brief, item 2; build 94's Shop tab never showed the
  // Auden's stock): and wherever else the page's own product answer may come
  // from on a phone, read the same way (only an answer that holds a variation
  // tree or child items with their shipping is copied): Target's product
  // aggregation (redsky pdp_client) and a listing's Next.js page data fetched
  // for an in-site link (/_next/data/.../p/...).
  const WANTED = /\/cdui_orchestrations\/v1\/pages\/pdp(?:\/deferred_enrichment\/|\/?(?:\?|$))|\/redsky_aggregations\/v1\/web\/pdp_client_v\d|\/_next\/data\/[^?]*\/p\//;

  function childStatuses(json) {
    const out = {};
    const seen = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node.children)) {
        node.children.forEach((child) => {
          const f = child && child.fulfillment;
          if (!child || !/^\d+$/.test(String(child.tcin || '')) || !f || typeof f !== 'object') return;
          const ship = f.shipping_options && typeof f.shipping_options.availability_status === 'string' ? f.shipping_options.availability_status : null;
          out[String(child.tcin)] = { ship, soldOut: f.sold_out === true };
        });
      }
      Object.keys(node).forEach((key) => walk(node[key]));
    };
    walk(json);
    return out;
  }

  // The first variation tree in the answer, with every item number it names.
  function variationTree(json) {
    const seen = new Set();
    let tree = null;
    let parent = null;
    const itemOf = (node) => (/^\d+$/.test(String((node && node.tcin) || '')) ? String(node.tcin) : null);
    // Phase 466: the nearest enclosing object that names an item (`product.tcin`
    // above a module holding the tree), where the tree's own node names none.
    const find = (node, around) => {
      if (tree || !node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      // Phase 450: and the product the tree belongs to (its parent item), which a
      // listing reached from a search page is often addressed by (the SE6990's
      // A-51440048, no leaf of its own tree), so content.js knows the tree is this page's.
      if (Array.isArray(node.variation_hierarchy) && node.variation_hierarchy.length) { tree = node.variation_hierarchy; parent = itemOf(node) || around; return; }
      const here = itemOf(node) || around;
      Object.keys(node).forEach((key) => find(node[key], here));
    };
    find(json, null);
    if (!tree) return null;
    const items = [];
    const walk = (nodes) => (nodes || []).forEach((n) => { if (n && n.tcin) items.push(String(n.tcin)); if (n) walk(n.variation_hierarchy); });
    walk(tree);
    // A parent is never one of the tree's own items (an enclosing child item is not the product).
    if (parent && items.includes(parent)) parent = null;
    return items.length ? { items, ...(parent ? { parent } : {}), variation_hierarchy: tree } : null;
  }

  function writeNode(id, value) {
    let node = document.getElementById(id);
    if (!node) {
      node = document.createElement('script');
      node.type = 'application/json';
      node.id = id;
      (document.head || document.documentElement).appendChild(node);
    }
    node.textContent = JSON.stringify(value);
  }

  // Phase 462 (Dan's Auden, build 100): the trees of listings opened earlier on
  // this page, newest first, beside the latest. Target's app keeps the answers it
  // has fetched and shows a listing returned to in-site from them, fetching
  // nothing, so the copy held another bra's tree, content.js refused it as not
  // this page's, and the card read only the drawn rows ("Pick your band size to
  // confirm" at band 34) until a reload. Each product's tree once, the last
  // EARLIER_KEPT of them.
  const EARLIER_KEPT = 11;
  const productOf = (tree) => (tree && (tree.parent || (tree.items && tree.items[0]))) || null;

  function writeTree(tree) {
    let known = null;
    const node = document.getElementById(TREE_NODE_ID);
    if (node) { try { known = JSON.parse(node.textContent || 'null'); } catch (err) { known = null; } }
    const product = productOf(tree);
    const earlier = [];
    if (known && Array.isArray(known.variation_hierarchy)) {
      const { earlier: before, ...latest } = known;
      [latest, ...(Array.isArray(before) ? before : [])].forEach((t) => {
        const p = productOf(t);
        if (t && Array.isArray(t.variation_hierarchy) && p !== product && !earlier.some((e) => productOf(e) === p)) earlier.push(t);
      });
    }
    writeNode(TREE_NODE_ID, earlier.length ? { ...tree, earlier: earlier.slice(0, EARLIER_KEPT) } : tree);
  }

  function record(json) {
    const tree = variationTree(json);
    if (tree) writeTree(tree);
    const found = childStatuses(json);
    if (!Object.keys(found).length) return;
    let node = document.getElementById(NODE_ID);
    let known = {};
    if (node) { try { known = JSON.parse(node.textContent || '{}') || {}; } catch (err) { known = {}; } }
    const next = { ...known, ...found };
    if (!node) {
      node = document.createElement('script');
      node.type = 'application/json';
      node.id = NODE_ID;
      (document.head || document.documentElement).appendChild(node);
    }
    node.textContent = JSON.stringify(next);
  }

  // Phase 450: and the same answers fetched with XMLHttpRequest, as a page may
  // fetch them on another device: the response is read once it has loaded,
  // the request itself untouched.
  const XHR = window.XMLHttpRequest;
  if (typeof XHR === 'function' && XHR.prototype && typeof XHR.prototype.open === 'function') {
    const pageOpen = XHR.prototype.open;
    XHR.prototype.open = function measuredListeningOpen(method, url) {
      try {
        if (WANTED.test(String(url || ''))) {
          this.addEventListener('load', function measuredReadAnswer() {
            try {
              const type = this.responseType;
              const json = type === 'json' ? this.response : ((type === '' || type === 'text') ? JSON.parse(this.responseText) : null);
              if (json && typeof json === 'object') record(json);
            } catch (err) {
              // An answer that isn't JSON is not one of these.
            }
          });
        }
      } catch (err) {
        // Listening must never cost the page its own request.
      }
      return pageOpen.apply(this, arguments);
    };
  }

  const pageFetch = window.fetch;
  if (typeof pageFetch !== 'function') return;
  window.fetch = function measuredListeningFetch(...args) {
    const pending = pageFetch.apply(this, args);
    try {
      const target = args[0];
      const url = typeof target === 'string' ? target : (target && target.url) || String(target || '');
      if (WANTED.test(url)) {
        pending.then((response) => response.clone().json()).then(record).catch(() => {});
      }
    } catch (err) {
      // Listening must never cost the page its own request.
    }
    return pending;
  };
}());
