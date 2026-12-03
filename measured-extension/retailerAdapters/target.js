/**
 * Measured — Target retailer adapter
 *
 * Real DOM finding (live-verified 2026-09-08, Auden "Everyday Lightly
 * Lined Demi T-Shirt Bra", product A-53897836): the actual size chart
 * isn't in the product page's own DOM at all — it's rendered inside a
 * cross-origin `<iframe id="size-chart-fragment">` pointing at a
 * static, public per-brand content fragment on a separate Target host
 * (digitalcontent.target.com). A content script can't read that
 * through `iframe.contentDocument` — the browser blocks cross-origin
 * frame access outright, a real, hard constraint, not a design choice.
 *
 * Rather than needing a background service worker plus new
 * host_permissions to work around that, a direct fetch() of the
 * iframe's own `src` URL succeeds cleanly (live-confirmed: no CORS
 * rejection) — so this adapter reads the iframe's `src` attribute
 * (always readable, regardless of origin) and fetches that document's
 * real table directly from within the existing content script. No new
 * extension permissions needed.
 *
 * This makes readListingSizeChart() genuinely asynchronous, unlike
 * every other adapter's synchronous DOM read — content.js awaits
 * whatever an adapter's readListingSizeChart() returns, so a
 * synchronous adapter's plain return value (Old Navy, Victoria's
 * Secret) still flows through unchanged.
 *
 * TWO GENUINELY DIFFERENT REAL CHART SHAPES, live-confirmed across two
 * different Target-hosted brands (a real finding: Target itself is not
 * one consistent chart format, every brand fragment needs checking):
 *
 *   Auden's shape (verified 2026-09-08, product A-53897836), header
 *   `Under Bust | Bust (in) | Bra Size | Bralette & Cami Size`:
 *   one row per (Under Bust range, Bust value) pair, e.g.
 *   ["27\"-28\"", "35", "34A", "S"] — "Under Bust" is only printed on
 *   the FIRST row of each group (blank on subsequent rows, meaning
 *   "same as above, carries forward"). Parsed into `ranges` buckets.
 *
 *   Adore Me's shape (verified 2026-09-08, product A-89248507), header
 *   `Size | Cup Guide | Numeric Size | Bust (in) | Waist (in) | Hip (in)`:
 *   one row per alpha size, with the real band+cup combinations for
 *   that size listed directly in "Cup Guide" as a comma-separated list,
 *   e.g. ["S", "30D, 30DD, 32B, 32C, 32D, 34A, 34B", "2-4", "33-35",
 *   "26-28", "36-39"] — structurally much closer to Old Navy's real
 *   prose format (retailerAdapters/oldNavy.js) than to Auden's own
 *   chart. Parsed into `pairs` buckets, same shape as Old Navy's.
 *
 * The header row is inspected to tell which shape a given fragment
 * uses — never assumed positionally — so a chart that matches neither
 * known shape degrades to "no chart found" instead of misreading
 * columns as if they meant something else.
 *
 * A compound label ("M/L", "L/XL") is stored verbatim in either shape —
 * same principle already used for this project's other adapters'
 * compound chart cells, never split or interpreted further.
 */

// Real bug, live-confirmed: content.js loads every retailer adapter as
// a plain <script> sharing ONE global scope (same reason src/*.js pure
// modules prefix their own internal helpers, e.g. sizeDataExtractor.js's
// `_sde*`) — this file's own BAND_CUP_TOKEN_RE used to collide with
// retailerAdapters/oldNavy.js's identically-named const, a SyntaxError
// that silently broke this entire file's parse (targetAdapter was never
// defined at all as a result). Every purely-internal identifier below
// is prefixed to close this off for any future adapter too.
var _targetChartFragmentUrlPattern = /^https:\/\/digitalcontent\.target\.com\//;
// Phase 362: each token of a chart cell's list is read by src/sizeLabelReader.js,
// which the manifest loads before this file.
var _targetLabelReader = (typeof module !== 'undefined' && module.exports) ? require('../src/sizeLabelReader') : null;
var _targetReadSizeLabel = _targetLabelReader ? _targetLabelReader.readSizeLabel : readSizeLabel;

// The chart-fragment iframe's own URL path names the real brand
// directly (e.g. ".../women-intimates/auden/bras.html") — mapped to
// brands.json's id ONLY for brands whose entry there is explicitly
// documented as sourced from this exact digitalcontent.target.com CDN
// (see brands.json's own "sources" fields). A Target-hosted brand not
// in this map (Adore Me, live-confirmed 2026-09-08 to use this same
// iframe mechanism but with no brands.json entry at all) correctly
// falls back to the generic formula, same as any other unrecognized
// brand — never a guessed mapping.
var _targetKnownBrandPaths = {
  auden: 'auden_target',
  'vanity-fair': 'vanity_fair',
  playtex: 'playtex',
};

/**
 * @param {Document} doc - injectable for testability; defaults to the real document
 * @returns {string|null} a brands.json id, or null when this page's
 *   brand isn't one of the ones already verified against this CDN
 */
function detectBrandId(doc) {
  const root = doc || document;
  const iframe = root.getElementById('size-chart-fragment');
  if (!iframe || !iframe.src) return null;
  const match = /\/women-intimates\/([a-z0-9-]+)\//i.exec(iframe.src);
  if (!match) return null;
  return _targetKnownBrandPaths[match[1].toLowerCase()] || null;
}

function _targetFindColumnIndex(headerRow, pattern) {
  return (headerRow || []).findIndex((cell) => pattern.test((cell || '').trim()));
}

// Phase 381 (C19): one reader for a chart cell's number, the one
// src/listingSizeChart.js uses for every page chart ("29.5"-30.5"", "32½-34",
// "41-42", "81-86 cm"). The whole-number pattern here dropped a half-inch range
// (so the group before it kept its range), and parseFloat read the bust
// "41-42" as 41.
var _targetReadMeasure = (typeof module !== 'undefined' && module.exports)
  ? require('../src/listingSizeChart')._lscReadMeasure
  : (typeof _lscReadMeasure === 'function' ? _lscReadMeasure : null);
var _targetCmPerInch = ((typeof module !== 'undefined' && module.exports) ? require('../src/sizingConstants') : SIZING_CONSTANTS).CM_PER_INCH;

/** A cell's measurement in inches, [low, high], or null; a cell printed in centimetres is converted. */
function _targetReadInches(text, rangeOnly) {
  const read = _targetReadMeasure ? _targetReadMeasure(text) : null;
  if (!read || (rangeOnly && read.point)) return null;
  const k = read.unit === 'cm' ? 1 / _targetCmPerInch : 1;
  return [read.lo * k, read.hi * k];
}

// A group's under-bust is a printed range; a single number is not a group heading.
function _targetParseUnderBustRange(text) {
  return _targetReadInches(text, true);
}

function _targetParseBandCupList(text) {
  return (text || '')
    .split(',')
    .map((token) => token.trim())
    .map((token) => {
      const read = _targetReadSizeLabel(token);
      if (read.system !== 'band_cup' || read.noise.length || read.cupFirst || read.cupJoin || read.cupHalf || read.cupRange
        || read.labelSystem || read.alsoSize || read.band < 10 || read.band > 99 || read.cup.length > 3) return null;
      return `${read.band}${read.cup}`;
    })
    .filter(Boolean);
}

/**
 * Auden's real shape: one row per (Under Bust range, Bust value) pair,
 * "Under Bust" carrying forward across blank cells within a group.
 *
 * @param {Array<string[]>} dataRows - rows AFTER the header row
 * @param {{underBustIdx:number, bustIdx:number, alphaIdx:number}} cols
 * @returns {Array<{label:string, ranges:{underbust:[number,number], bust:[number,number]}, unit:string}>}
 */
function parseRangesShapeRows(dataRows, cols) {
  const buckets = [];
  let currentRange = null;
  const widest = Math.max(cols.underBustIdx, cols.bustIdx, cols.alphaIdx);

  (dataRows || []).forEach((row) => {
    if (!row) return;

    // Phase 335: an under-bust group can be written two ways, and only one of
    // them was read.
    //
    // This function was built for a chart whose continuation rows repeat every
    // column with the under-bust cell left BLANK ("same as above, carries
    // forward"). Auden's real chart does not do that. It spans the under-bust
    // cell with `rowspan`, so a continuation row has no cell there at all: it
    // is one cell short, and every column after the spanned one sits one index
    // to the left. Live on 2026-09-22 its chart is 63 data rows, 36 of which
    // name a bralette size; the length guard below dropped all 54 continuation
    // rows before anything else looked at them, leaving 5 buckets built from
    // the group-leader rows alone.
    //
    // That is what made Auden look like a chart that "prints one bust value
    // per row" (Phase 322's reading of the same listings). It prints seven or
    // eight per group; only the first survived. A body between two of the
    // surviving values matched nothing containing her, which is how a
    // 34"/40.5" body reached the "M/L" row three listings deep.
    //
    // Both shapes are read now. A row of the header's own width is positional
    // as before; a row exactly one cell short is a spanned continuation, whose
    // columns after the spanned one shift left by one and whose range carries
    // forward. Anything shorter than that is still skipped, unread.
    const spanned = row.length === widest && cols.underBustIdx < widest;
    const idx = (i) => (spanned && i > cols.underBustIdx ? i - 1 : i);
    if (!spanned && row.length <= widest) return;

    const underBustCell = spanned ? '' : row[cols.underBustIdx];

    if (underBustCell && underBustCell.trim()) {
      const parsed = _targetParseUnderBustRange(underBustCell);
      if (parsed) currentRange = parsed;
    }
    if (!currentRange) return; // no range established yet — malformed leading row, skip

    // Phase 381 (C19): the bust cell read whole, a range "41-42" as both ends.
    const bust = _targetReadInches(row[idx(cols.bustIdx)]);
    const label = (row[idx(cols.alphaIdx)] || '').trim();
    if (!label || label === '-' || !bust) return;

    // A single published bust value (not a range) becomes a degenerate
    // [v, v] range — chartMatcher.js's position math already handles a
    // zero-width range as an exact-value match, so this needs no
    // special-casing.
    buckets.push({ label, ranges: { underbust: currentRange, bust }, unit: 'in' });
  });

  return buckets;
}

/**
 * Adore Me's real shape: one row per alpha size, with real band+cup
 * combinations listed directly in a "Cup Guide"-style column — the
 * same `pairs` bucket shape Old Navy's real prose chart produces.
 *
 * @param {Array<string[]>} dataRows - rows AFTER the header row
 * @param {{labelIdx:number, cupGuideIdx:number}} cols
 * @returns {Array<{label:string, pairs:string[]}>}
 */
function parsePairsShapeRows(dataRows, cols) {
  const buckets = [];

  (dataRows || []).forEach((row) => {
    if (!row || row.length <= Math.max(cols.labelIdx, cols.cupGuideIdx)) return;
    const label = (row[cols.labelIdx] || '').trim();
    const pairs = _targetParseBandCupList(row[cols.cupGuideIdx]);
    if (label && pairs.length) buckets.push({ label, pairs });
  });

  return buckets;
}

/**
 * Detects which of the two known real Target chart shapes a table
 * uses (from its own header row) and dispatches accordingly. A table
 * matching neither known shape returns an empty array rather than
 * guessing at what its columns mean.
 *
 * @param {Array<string[]>} allRows - EVERY row, including the header
 * @returns {Array<{label:string, pairs?:string[], ranges?:object, unit?:string}>}
 */
function parseSizeChartTable(allRows) {
  if (!allRows || allRows.length < 2) return [];
  const [header, ...dataRows] = allRows;

  const cupGuideIdx = _targetFindColumnIndex(header, /cup\s*guide/i);
  const labelIdx = _targetFindColumnIndex(header, /^size$/i);
  if (cupGuideIdx !== -1 && labelIdx !== -1) {
    return parsePairsShapeRows(dataRows, { labelIdx, cupGuideIdx });
  }

  const underBustIdx = _targetFindColumnIndex(header, /under\s*bust/i);
  const alphaIdx = _targetFindColumnIndex(header, /bralette|cami/i);
  const bustIdx = _targetFindColumnIndex(header, /^bust/i);
  if (underBustIdx !== -1 && alphaIdx !== -1 && bustIdx !== -1) {
    return parseRangesShapeRows(dataRows, { underBustIdx, bustIdx, alphaIdx });
  }

  return []; // a real chart was found, but its shape isn't one this adapter recognizes yet — don't guess
}

/**
 * Phase 431: the fragment's own title, the words before its first table
 * ("Fruit of the loom seamless wireless", "VANGLE INC", "Hanesbrands Bali Size
 * Chart"), as a chart's heading is read on any page (content.js
 * pageChartHeading()). Null where there are none or they run long.
 */
function _targetFragmentHeading(fragmentDoc, table) {
  const body = fragmentDoc.body;
  if (!body || !table) return null;
  let text = '';
  const walker = fragmentDoc.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (table.contains(node)) break;
    if (node.parentElement && /^(SCRIPT|STYLE)$/.test(node.parentElement.tagName)) continue;
    text += ` ${node.textContent}`;
  }
  text = text.replace(/\s+/g, ' ').trim();
  return text && text.length <= 120 ? text : null;
}

/**
 * The listing's size-chart fragment, fetched once: Auden's and Adore Me's
 * shapes read here, as since Phase 335 (`buckets`), and every table of a
 * fragment in any other shape handed on as cells (`tables`), for the page's
 * chart reader (src/listingSizeChart.js, content.js readPageSizeChartTables())
 * to read and judge as it judges any table on a page.
 *
 * Phase 431 (Dan's decision 4 at the merge of Phase 428): the shapes this file
 * never knew were the 77 benchmark cards' unread charts on Target: Fruit of the
 * Loom's band-by-cup grid ("Size | A | B | C ..." with a letter in each cell),
 * Avidlove's seller list ("Size | Bust (inches) | Cup", "32B.32C.34A"),
 * All in Motion's and True & Co's measurement charts, Jockey Generation's bust
 * chart. Read by the shared reader, each is used only where it translates this
 * listing's own sizes; Bali's "Bust Measurement" grid (bust by cup, Phase 417's
 * answer 3) names no size per row and stays unread.
 *
 * @param {Document} doc
 * @returns {Promise<{buckets:(object[]|null), tables:Array<{rows:Array<Array<{text:string, rowspan:number, colspan:number}>>, heading:(string|null), source:string, url:string}>}|null>}
 */
async function readSizeChartFragment(doc) {
  const root = doc || document;
  const iframe = root.getElementById('size-chart-fragment');
  if (!iframe || !iframe.src || !_targetChartFragmentUrlPattern.test(iframe.src)) return null;

  let html;
  try {
    const response = await fetch(iframe.src);
    if (!response.ok) return null;
    // Phase 452: a copy for a developer-mode capture (content.js recordReaderFetch()); nothing otherwise.
    if (typeof globalThis.__measuredRecordReaderFetch === 'function') globalThis.__measuredRecordReaderFetch(iframe.src, response);
    html = await response.text();
  } catch (e) {
    return null; // network failure, blocked request, etc. — degrade to no chart, same as "not found"
  }

  const fragmentDoc = new DOMParser().parseFromString(html, 'text/html');
  const tables = Array.from(fragmentDoc.querySelectorAll('table')).filter((t) => !t.querySelector('table'));
  if (!tables.length) return null;

  const allRows = Array.from(tables[0].querySelectorAll('tr')).map((tr) =>
    Array.from(tr.querySelectorAll('th,td')).map((cell) => cell.textContent.trim())
  );
  const buckets = parseSizeChartTable(allRows);
  if (buckets.length) return { buckets, tables: [] };

  const heading = _targetFragmentHeading(fragmentDoc, tables[0]);
  return {
    buckets: null,
    tables: tables.map((table) => ({
      rows: Array.from(table.querySelectorAll('tr')).map((tr) => Array.from(tr.querySelectorAll('th,td')).map((cell) => ({
        text: cell.textContent.replace(/\s+/g, ' ').trim(), rowspan: cell.rowSpan || 1, colspan: cell.colSpan || 1,
      }))),
      heading,
      source: 'target-size-chart',
      url: iframe.src,
    })),
  };
}

/**
 * @param {Document} doc - injectable for testability; defaults to the real document
 * @returns {Promise<Array<{label:string, pairs?:string[], ranges?:object, unit?:string}>|null>}
 */
async function readListingSizeChart(doc) {
  const read = await readSizeChartFragment(doc);
  return read && read.buckets ? read.buckets : null;
}

var targetAdapter = {
  // No single static brandId: Target hosts many different brands under
  // one domain, each with its own real sizing (Auden's own formula
  // genuinely differs from a generic one) — detectBrandId() below
  // determines the actual current brand per-page, the same pattern
  // retailerAdapters/victoriasSecret.js's detectProductLine() already
  // uses for its own multi-brand structure.
  hostnames: ['www.target.com'],
  readListingSizeChart,
  readSizeChartFragment,
  detectBrandId,
  parseSizeChartTable,
  parseRangesShapeRows,
  parsePairsShapeRows,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = targetAdapter;
}
