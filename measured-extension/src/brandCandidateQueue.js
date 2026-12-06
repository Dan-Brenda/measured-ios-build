/**
 * Measured — locally staged brand candidates
 *
 * Phase 46. Brand identity resolves through four paths (a registered code
 * adapter, per-host config, a brand's own `hosts` list, and page-content
 * matching in src/brandMatcher.js). When none match, `brandId` is null and
 * the honest generic calculated size is used. That is correct and this module
 * does not change it.
 *
 * What it adds: when that no-match happens on a page that genuinely offered
 * something to learn from, stage it locally, so a person's own ordinary
 * browsing accumulates a review queue instead of that information being read
 * once and thrown away.
 *
 * THREE THINGS THIS IS NOT, and they are the point rather than caveats:
 *
 *   1. Not automatic learning. Nothing staged here is ever promoted into
 *      brands.json by any code path. Promotion is a person reading the queue
 *      and deciding, exactly as every brand entry in this project was
 *      researched. src/brandCandidateQueue.test.js asserts this rather than
 *      leaving it as design intent.
 *
 *   2. Not shared, and never transmitted. This is per-user local storage in
 *      the same sense localSizingCache.js already is. There is no backend,
 *      nothing is sent anywhere, and the staged data is deliberately kept out
 *      of the payload content.js returns to the popup, so it cannot ride
 *      along with anything else either. The only way it leaves this module is
 *      a person pressing "Copy candidate brand queue".
 *
 *   3. Not a guess. Every field is something actually observed on a real
 *      page. An absent field stays absent. A partial entry is honest; a
 *      filled-in one would not be.
 *
 * Pure and Node-testable, same as localSizingCache.js: no DOM, no chrome.*,
 * no network. content.js is the one place allowed to touch chrome.storage.
 */

// Phase 49: asking the matcher "is this brand known now?" rather than
// re-deciding it here. If the queue used its own notion of "researched" the
// two would drift, and a candidate could sit in the reading list forever
// while the matcher happily resolved it. The dependency only runs one way:
// the queue consults the matcher, and the matcher still has no knowledge of
// the queue at all, so a staged candidate can never influence a match.
var _bcqBrandMatcher = (typeof module !== 'undefined' && module.exports) ? require('./brandMatcher') : null;
// Defensive on the browser side: a bare reference here would be a top-level
// ReferenceError if the matcher were ever not loaded, which takes this whole
// module down and with it the queue and its export button. It already did,
// caught by the popup harness: popup.html loaded this file but not the
// matcher. Degrading to "prune nothing" is the same safe fallback an empty
// brand list gets.
var _bcqMatchBrandByName = _bcqBrandMatcher
  ? _bcqBrandMatcher.matchBrandByName
  : (typeof matchBrandByName === 'function' ? matchBrandByName : null);

var BRAND_CANDIDATES_STORAGE_KEY = 'measuredBrandCandidates';

/** Bounded like the diagnostic ring, for the same reason: local storage is
 *  finite and an unbounded queue is a leak, not a feature. */
var MAX_BRAND_CANDIDATES = 50;

/** How many distinct URLs to keep per candidate. Enough to show the brand
 *  really was seen across more than one listing, not a browsing history. */
var MAX_SOURCES_PER_CANDIDATE = 3;

var CANDIDATE_STATUS_NOTE =
  'STAGED CANDIDATE, observed during ordinary browsing. Never promoted into brands.json '
  + 'automatically and never transmitted anywhere. Promotion means a person reading this, '
  + 'verifying it against the brand\'s own published sizing, and writing a real entry.';

/**
 * Whatever storage handed back, made safe to work with.
 *
 * @param {unknown} raw
 * @returns {{schemaVersion:number, candidates:object}}
 */
function parseStoredCandidateState(raw) {
  if (!raw || typeof raw !== 'object') return { schemaVersion: 1, candidates: {} };
  const candidates = (raw.candidates && typeof raw.candidates === 'object') ? raw.candidates : {};
  return { schemaVersion: 1, candidates };
}

/**
 * The key a candidate de-duplicates on.
 *
 * Brand text where there is any, so repeat visits to the same unmatched brand
 * update one entry rather than appending forever. Where a page offered real
 * chart data but named no brand, the hostname is the only stable thing there
 * is to key on, and it is marked as such rather than pretending to be a brand.
 *
 * @param {{candidateBrandText?:string|null, hostname?:string|null}} observation
 * @returns {string|null}
 */
function brandCandidateKey(observation) {
  const text = observation && typeof observation.candidateBrandText === 'string'
    ? observation.candidateBrandText.trim().toLowerCase().replace(/\s+/g, ' ')
    : '';
  if (text) return `brand:${text}`;
  const host = (observation && observation.hostname) || '';
  return host ? `host:${host}` : null;
}

function _bcqCleanLabels(labels) {
  if (!Array.isArray(labels)) return null;
  const cleaned = labels.filter((l) => typeof l === 'string' && l.trim()).map((l) => l.trim());
  return cleaned.length ? cleaned : null;
}

function _bcqCleanFlatTable(table) {
  if (!table || typeof table !== 'object') return null;
  const flat = table.flat && typeof table.flat === 'object' ? table.flat : null;
  if (!flat || !Object.keys(flat).length) return null;
  const out = { flat };
  if (Array.isArray(table.bandRange) && table.bandRange.length === 2) out.bandRange = table.bandRange;
  return out;
}

/**
 * Turn one page observation into a stageable entry, or nothing.
 *
 * Returns null when there is nothing worth keeping. An entry with no brand
 * name AND no real chart or selector data is noise: it records that some page
 * somewhere was not recognized, which is already the normal case and tells a
 * reviewer nothing.
 *
 * @param {{
 *   candidateBrandText?: string|null,
 *   candidateSource?: string|null,
 *   hostname?: string|null,
 *   url?: string|null,
 *   productTitle?: string|null,
 *   alphaLabels?: string[]|null,
 *   bandCupGrid?: {availableBands?:number[], availableCups?:string[]}|null,
 *   listingChart?: {bandRange?:number[], flat?:object}|null,
 *   now?: number
 * }} observation
 * @returns {object|null}
 */
function buildBrandCandidate(observation) {
  const o = observation || {};
  const key = brandCandidateKey(o);
  if (!key) return null;

  const brandText = typeof o.candidateBrandText === 'string' ? o.candidateBrandText.trim() : '';
  const alphaLabels = _bcqCleanLabels(o.alphaLabels);
  const grid = (o.bandCupGrid && (_bcqCleanLabels(o.bandCupGrid.availableCups) || (Array.isArray(o.bandCupGrid.availableBands) && o.bandCupGrid.availableBands.length)))
    ? {
      availableBands: Array.isArray(o.bandCupGrid.availableBands) ? o.bandCupGrid.availableBands : [],
      availableCups: _bcqCleanLabels(o.bandCupGrid.availableCups) || [],
    }
    : null;
  const chart = _bcqCleanFlatTable(o.listingChart);

  // Part 1 requirement 3: nothing to learn from means nothing staged.
  if (!brandText && !alphaLabels && !grid && !chart) return null;

  const now = typeof o.now === 'number' ? o.now : 0;
  return {
    key,
    // What was actually read off the page, unmodified. Not normalized into a
    // brand id, because deciding what this brand IS is the reviewer's job.
    candidate_brand_text: brandText || null,
    candidate_source: (brandText && o.candidateSource) || null,
    hosts: o.hostname ? [o.hostname] : [],
    sources: o.url ? [o.url] : [],
    observed_product_title: (typeof o.productTitle === 'string' && o.productTitle.trim()) || null,
    observed_alpha_labels: alphaLabels,
    observed_band_cup_grid: grid,
    // Deliberately named and shaped like brands.json's own alpha_size_table,
    // so promoting a reviewed candidate is mostly moving structured data
    // rather than reformatting it. Only ever populated from a chart genuinely
    // read off the page.
    alpha_size_table: chart,
    first_seen: now,
    last_seen: now,
    times_seen: 1,
    verified_live: false,
    _status: CANDIDATE_STATUS_NOTE,
  };
}

function _bcqUnion(existing, incoming, cap) {
  const out = Array.isArray(existing) ? existing.slice() : [];
  (Array.isArray(incoming) ? incoming : []).forEach((value) => {
    if (value && out.indexOf(value) === -1) out.unshift(value);
  });
  return out.slice(0, cap);
}

/**
 * Fold a candidate into the store, updating rather than appending.
 *
 * The newest observation wins for the observed-data fields: a page's chart or
 * selector can genuinely change, and the most recent read is the one that
 * describes the site as it is now. Counts and first_seen accumulate, because
 * "seen on six listings across three weeks" is exactly the signal that tells
 * a reviewer which candidate is worth researching first.
 *
 * @param {{candidates:object}} store
 * @param {object} candidate
 * @param {number} [maxEntries]
 * @returns {{schemaVersion:number, candidates:object}}
 */
function mergeBrandCandidate(store, candidate, maxEntries) {
  const state = parseStoredCandidateState(store);
  if (!candidate || !candidate.key) return state;

  const limit = maxEntries || MAX_BRAND_CANDIDATES;
  const existing = state.candidates[candidate.key];
  const merged = existing
    ? {
      ...existing,
      ...candidate,
      hosts: _bcqUnion(existing.hosts, candidate.hosts, MAX_SOURCES_PER_CANDIDATE),
      sources: _bcqUnion(existing.sources, candidate.sources, MAX_SOURCES_PER_CANDIDATE),
      first_seen: existing.first_seen,
      times_seen: (existing.times_seen || 0) + 1,
      // An earlier visit that DID find chart data must not be erased by a
      // later visit to a listing that happened not to expose one.
      observed_alpha_labels: candidate.observed_alpha_labels || existing.observed_alpha_labels || null,
      observed_band_cup_grid: candidate.observed_band_cup_grid || existing.observed_band_cup_grid || null,
      alpha_size_table: candidate.alpha_size_table || existing.alpha_size_table || null,
    }
    : candidate;

  const candidates = { ...state.candidates, [candidate.key]: merged };

  // Evict the least recently seen once over the cap.
  const keys = Object.keys(candidates);
  if (keys.length > limit) {
    keys
      .sort((a, b) => (candidates[b].last_seen || 0) - (candidates[a].last_seen || 0))
      .slice(limit)
      .forEach((key) => { delete candidates[key]; });
  }
  return { schemaVersion: 1, candidates };
}

/**
 * Phase 49: drop candidates whose brand has since been researched.
 *
 * This queue is a reading list, which is a statement about the FUTURE: these
 * are the brands worth looking into next. A brand already in brands.json is
 * not one of them, and leaving it there makes the list wrong in the one way
 * that matters, by overstating how much work is outstanding.
 *
 * It needed doing explicitly rather than falling out of the existing code.
 * Staging is gated on a brand NOT matching, so once a brand is researched its
 * entry is never reached again and simply sits there. Hanes was the real
 * case: researched, matching live, and still listed at "seen: 3 times".
 * Nothing was deciding that, which is exactly why it needed deciding.
 *
 * Never prunes on an empty brand list. Brand data failing to load must not
 * look like "every brand has been researched" and wipe the queue.
 *
 * Entries with no brand name (keyed by host, staged for their size data
 * alone) are never pruned: there is no name to have researched.
 *
 * @param {{candidates:object}} store
 * @param {object[]} brands - brands.json's own array
 * @returns {{schemaVersion:number, candidates:object, resolved:string[]}}
 */
function pruneResolvedCandidates(store, brands) {
  const state = parseStoredCandidateState(store);
  const list = Array.isArray(brands) ? brands : [];
  if (!list.length || !_bcqMatchBrandByName) return { schemaVersion: 1, candidates: state.candidates, resolved: [] };

  const candidates = {};
  const resolved = [];
  Object.keys(state.candidates).forEach((key) => {
    const entry = state.candidates[key];
    const text = entry && entry.candidate_brand_text;
    const hit = text ? _bcqMatchBrandByName(list, text) : null;
    if (hit) {
      resolved.push(hit.brand.id);
      return;
    }
    candidates[key] = entry;
  });
  return { schemaVersion: 1, candidates, resolved };
}

function _bcqDate(ms) {
  if (!ms) return 'unknown';
  try {
    return new Date(ms).toISOString().slice(0, 10);
  } catch (err) {
    return 'unknown';
  }
}

/**
 * The queue as plain text, for a person to paste somewhere and read. Same
 * model as formatDiagnosticReport(): written for someone who is not looking
 * at this code.
 *
 * No em dashes or en dashes: user-facing text composed at runtime, so
 * src/copyAudit.test.js's file scan cannot see it and this module's own test
 * checks the real output instead.
 *
 * @param {{candidates:object}} store
 * @returns {string}
 */
function formatBrandCandidateQueue(store) {
  const state = parseStoredCandidateState(store);
  const entries = Object.keys(state.candidates)
    .map((key) => state.candidates[key])
    .sort((a, b) => (b.times_seen || 0) - (a.times_seen || 0) || (b.last_seen || 0) - (a.last_seen || 0));

  if (!entries.length) {
    return 'MEASURED BRAND CANDIDATE QUEUE\n\nNothing staged yet. Candidates are added when a product page '
      + 'names a brand this project has not researched, or publishes real size data, and nothing matched.';
  }

  const lines = ['MEASURED BRAND CANDIDATE QUEUE'];
  lines.push(`${entries.length} staged. Nothing here has been promoted, verified, or sent anywhere.`);
  lines.push('');

  entries.forEach((entry, index) => {
    lines.push(`${index + 1}. ${entry.candidate_brand_text || '(no brand name found on the page)'}`);
    if (entry.candidate_source) lines.push(`   found in: ${entry.candidate_source}`);
    lines.push(`   seen: ${entry.times_seen} time${entry.times_seen === 1 ? '' : 's'}, ${_bcqDate(entry.first_seen)} to ${_bcqDate(entry.last_seen)}`);
    if (entry.hosts && entry.hosts.length) lines.push(`   hosts: ${entry.hosts.join(', ')}`);
    if (entry.observed_product_title) lines.push(`   example product: ${entry.observed_product_title}`);
    if (entry.observed_alpha_labels) lines.push(`   letter sizes offered: ${entry.observed_alpha_labels.join(', ')}`);
    if (entry.observed_band_cup_grid) {
      const g = entry.observed_band_cup_grid;
      lines.push(`   band/cup selector: bands ${(g.availableBands || []).join(', ') || 'none read'} | cups ${(g.availableCups || []).join(', ') || 'none read'}`);
    }
    if (entry.alpha_size_table) {
      const cells = Object.keys(entry.alpha_size_table.flat).length;
      lines.push(`   a real size chart was read off this page: ${cells} cells${entry.alpha_size_table.bandRange ? `, bands ${entry.alpha_size_table.bandRange.join(' to ')}` : ''}`);
      lines.push(`   chart data: ${JSON.stringify(entry.alpha_size_table)}`);
    }
    if (entry.sources && entry.sources.length) lines.push(`   seen at: ${entry.sources.join(' | ')}`);
    lines.push('');
  });

  lines.push('None of the above is used by the extension. It is a reading list.');
  return lines.join('\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BRAND_CANDIDATES_STORAGE_KEY,
    MAX_BRAND_CANDIDATES,
    MAX_SOURCES_PER_CANDIDATE,
    CANDIDATE_STATUS_NOTE,
    parseStoredCandidateState,
    brandCandidateKey,
    buildBrandCandidate,
    mergeBrandCandidate,
    pruneResolvedCandidates,
    formatBrandCandidateQueue,
  };
}
