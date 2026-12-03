/**
 * Measured — per-user local sizing cache (three-tier freshness model)
 *
 * Scope decision locked in for this phase: this is a PER-USER, LOCAL
 * cache only (chrome.storage.local in the real extension). It is NOT a
 * shared, cross-user, server-side database — that would need a backend
 * this project doesn't have, and is explicitly a separate future
 * phase, not this one. Nothing this module touches is ever
 * transmitted anywhere; every function here is pure (no network, no
 * DOM, no chrome.* calls) — the one place this project is allowed to
 * actually call chrome.storage.local is content.js, exactly like every
 * other chrome-API/DOM boundary in this codebase. That thin integration
 * layer is a few lines wrapping these pure functions; everything that
 * actually DECIDES what to do (is this fresh? has it changed? what
 * gets evicted?) lives here, so it's fully Node-testable.
 *
 * Three-tier resolution (this phase's spec, verbatim):
 *   1. Known + fresh  -> use the cached result directly, skip
 *      re-scraping entirely.
 *   2. Known + stale  -> re-scrape, compute a signature over the same
 *      text the extraction actually used, compare to the cached
 *      signature. Unchanged -> keep cached values, just refresh the
 *      timestamp. Changed -> replace the cache entry.
 *   3. Unknown        -> full extraction, then store the result.
 *
 * What gets cached (per the spec): chart data (or "no chart found"),
 * style classification, fitInstructionParser.js's parse result,
 * confidence signals, a timestamp, and — for auditability, cheap to do
 * locally — the source text snippet(s) the extraction was based on and
 * the page URL. Deliberately NOT cached: live per-size availability
 * (grid/alphaGrid) or "is this product currently in stock" — those
 * change far more often than a chart/style classification and are
 * cheap DOM reads regardless of tier, so content.js always re-checks
 * them fresh, on every tier, independent of this cache.
 */

// Documented default, not a magic number scattered through the code —
// picked from the middle of this phase's own suggested 24-48h window.
var STALENESS_THRESHOLD_MS = 36 * 60 * 60 * 1000; // 36 hours

/**
 * Bumped whenever the MEANING of a cached value changes, as opposed to
 * the page it was read from changing. computeSignature() already
 * handles the latter: it detects "this product's text is different
 * now." It cannot possibly detect "the same text would now be
 * interpreted differently," because the input text is identical.
 *
 * That gap is a real, shipped bug, not a hypothetical. This phase
 * restructured styleClassifier.js so "Wicked Unlined Lace Balconette
 * Bra" resolves to balconette instead of unlined. Every user who had
 * already opened that product was holding a cache entry saying
 * `styleKey: 'unlined'` with a matching signature, so it would have
 * stayed FRESH, kept serving the old wrong answer, and never
 * re-extracted for up to a full staleness window after the fix
 * shipped. Version-stamping entries makes a classifier change take
 * effect on the very next page view instead.
 *
 * History:
 *   1 - implicit (unstamped entries predating this constant)
 *   2 - multi-axis style classification (styleAttributes added, and
 *       styleKey itself resolves differently for cross-axis names)
 *   3 - Phase 220: accessory keywords matched in the product name, so a
 *       push-up pad cached as pushUp resolves to braAccessory
 *   4 - Phase 224: post-surgery names and breast-form pockets are
 *       mastectomy, so a post-surgery bra cached as sportsCompression or
 *       wireless resolves to mastectomy
 *   5 - Phase 249: sports bras named by support or impact level, or as
 *       "sports bra", resolve to sportsBra, and compression and
 *       encapsulation count in the name only, so a sports bra cached with
 *       no style, or as sportsCompression from its description, resolves
 *       afresh
 *   6 - Phase 253: Bare Necessities' hidden details modal, placeholder
 *       copy for another product, is no longer read, so a bra there cached
 *       as minimizer from that copy resolves afresh. The page did not
 *       change, what content.js reads from it did, so the signature alone
 *       would keep a fresh entry for up to a full staleness window
 */
var CACHE_SCHEMA_VERSION = 6;

// A simple, bounded cap so a user's chrome.storage.local can't grow
// unboundedly over months of browsing. Eviction is oldest-first by
// timestamp — see pruneOldest() below.
var MAX_CACHE_ENTRIES = 200;

/**
 * @param {string} hostname - location.hostname, always available even
 *   with no adapter registered
 * @param {string} productId - productExtractor.js's extractProductId()
 * @returns {string}
 */
function buildProductKey(hostname, productId) {
  return `${hostname}::${productId}`;
}

/**
 * Cheap, deterministic content signature (FNV-1a, 32-bit) — not a
 * security hash, just a fast, stable way to tell "did the specific
 * text this extraction was based on actually change" apart from
 * "nothing changed, this page just happens to be old." Order-
 * sensitive and whitespace-normalized so trivial reformatting doesn't
 * look like a real content change.
 *
 * @param {string[]} textParts - the exact text blocks the extraction
 *   used (chart rows/prose, relevant description/accordion text)
 * @returns {string} an 8-hex-digit signature
 */
function computeSignature(textParts) {
  const combined = (textParts || []).map((p) => (p || '').trim()).join('␟');
  let hash = 0x811c9dc5;
  for (let i = 0; i < combined.length; i++) {
    hash ^= combined.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * @param {{timestamp:number}} entry
 * @param {number} now - injectable for testability (Date.now() at call sites)
 * @returns {boolean}
 */
function isStale(entry, now) {
  return (now - entry.timestamp) > STALENESS_THRESHOLD_MS;
}

/**
 * Defensively turns whatever chrome.storage.local actually handed back
 * into a always-safe, always-valid cacheState — this is the one place
 * "corrupted" is handled, so every other function in this module can
 * assume a well-shaped `{entries: {...}}` object and never needs its
 * own defensive check. Anything that isn't recognizably a cacheState
 * (undefined — nothing stored yet; null; a stray string/number; an
 * object missing `entries`; `entries` itself not a plain object)
 * degrades to a fresh, empty cacheState — which resolveCacheTier()
 * already treats as tier 'unknown', so a corrupted or missing cache
 * behaves EXACTLY like a first-ever visit: full live extraction, never
 * a crash.
 *
 * @param {*} raw - whatever was read back from storage
 * @returns {{entries:object}}
 */
function parseStoredCacheState(raw) {
  if (!raw || typeof raw !== 'object') return { entries: {} };
  if (!raw.entries || typeof raw.entries !== 'object' || Array.isArray(raw.entries)) return { entries: {} };
  return raw;
}

/**
 * @param {{entries:{[key:string]:object}}|null|undefined} cacheState
 * @param {string} productKey
 * @returns {object|null}
 */
function getCached(cacheState, productKey) {
  return (cacheState && cacheState.entries && cacheState.entries[productKey]) || null;
}

/**
 * The three-tier decision itself, as one small, easy-to-call function —
 * callers (content.js) branch on `.tier`, never re-derive staleness
 * themselves.
 *
 * @param {{entries:object}|null|undefined} cacheState
 * @param {string} productKey
 * @param {number} now
 * @returns {{tier:'fresh'|'stale'|'unknown', entry:object|null}}
 */
function resolveCacheTier(cacheState, productKey, now) {
  const entry = getCached(cacheState, productKey);
  if (!entry) return { tier: 'unknown', entry: null };
  // An entry written by an older interpretation of the same page is
  // not stale data, it is data that no longer means what it says (see
  // CACHE_SCHEMA_VERSION). Treated as 'unknown' rather than 'stale'
  // deliberately: 'stale' would re-scrape, find an unchanged signature,
  // and then KEEP the outdated cached values under tier 2a. Only
  // 'unknown' forces the freshly-extracted result to actually be used.
  if (entry.schemaVersion !== CACHE_SCHEMA_VERSION) return { tier: 'unknown', entry: null };
  return { tier: isStale(entry, now) ? 'stale' : 'fresh', entry };
}

/**
 * Oldest-first eviction, applied only once the cap is actually
 * exceeded — simple by design (this is a bounded local cache, not a
 * performance-critical LRU), never removes more than necessary.
 *
 * @param {{[key:string]:{timestamp:number}}} entries
 * @returns {{[key:string]:object}} a NEW entries object, never mutated in place
 */
function pruneOldest(entries) {
  const keys = Object.keys(entries);
  if (keys.length <= MAX_CACHE_ENTRIES) return entries;

  const sortedByAge = keys.slice().sort((a, b) => entries[a].timestamp - entries[b].timestamp);
  const toDrop = new Set(sortedByAge.slice(0, keys.length - MAX_CACHE_ENTRIES));

  const pruned = {};
  keys.forEach((key) => {
    if (!toDrop.has(key)) pruned[key] = entries[key];
  });
  return pruned;
}

/**
 * Replaces (or creates) one entry, stamping `timestamp` to `now` and
 * applying the size cap. Immutable — returns a new cacheState, never
 * mutates the one passed in, matching this project's pure-module
 * convention everywhere else.
 *
 * @param {{entries:object}|null|undefined} cacheState
 * @param {string} productKey
 * @param {object} entryData - everything EXCEPT timestamp (this function stamps that)
 * @param {number} now
 * @returns {{entries:object}}
 */
function setCached(cacheState, productKey, entryData, now) {
  const existingEntries = (cacheState && cacheState.entries) || {};
  const nextEntries = {
    ...existingEntries,
    [productKey]: { ...entryData, schemaVersion: CACHE_SCHEMA_VERSION, timestamp: now },
  };
  return { entries: pruneOldest(nextEntries) };
}

/**
 * Tier 2's "stale but unchanged" case: keep every cached value exactly
 * as-is, only bump the timestamp so this entry doesn't get re-checked
 * again until the next full staleness window — a real, live-scraped
 * re-verification just happened, so this is not a stale claim.
 *
 * @param {{entries:object}} cacheState
 * @param {string} productKey
 * @param {number} now
 * @returns {{entries:object}}
 */
function refreshTimestamp(cacheState, productKey, now) {
  const entry = getCached(cacheState, productKey);
  if (!entry) return cacheState;
  return setCached(cacheState, productKey, entry, now);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    STALENESS_THRESHOLD_MS,
    CACHE_SCHEMA_VERSION,
    MAX_CACHE_ENTRIES,
    buildProductKey,
    computeSignature,
    isStale,
    parseStoredCacheState,
    getCached,
    resolveCacheTier,
    setCached,
    refreshTimestamp,
  };
}
