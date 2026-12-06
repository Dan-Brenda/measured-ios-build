/**
 * Measured — Old Navy retailer adapter
 *
 * Old Navy has no live size selector or chart adapter of its own today
 * — sizing has only ever come from the fully generic, no-adapter
 * extraction paths (content.js's readSizeSelectorCandidates() for the
 * live selector, the generic Tier 3 table heuristic for a chart). This
 * file adds exactly one new capability: reading this retailer's real
 * per-listing size chart, which — unlike Victoria's Secret's — isn't a
 * table at all.
 *
 * Real DOM shape (live-verified, 2026-09-08, product #486608 "No-Show
 * Bralette"): a "Size & fit" accordion panel (one of several sharing
 * the class `.productInformationItem`, distinguished only by their own
 * heading text — "Product details" / "Size & fit" / "Fabric & care")
 * contains a plain bullet list mixing descriptive fit copy ("fitted",
 * "light support for a-c cups") with one size-mapping line per alpha
 * size, in a consistent, bounded format:
 *
 *   xs = 34a, 32b cup sizes
 *   s = 32c, 34b, 36a cup sizes
 *   m = 34c, 34d, 36B, 36c, 38b cup sizes
 *   l = 34d, 34dd, 36c, 36d, 38b, 40b cup sizes
 *   xl = 38dd, 40d, 40dd cup sizes
 *   xxl = 42d, 42dd cup sizes
 *
 * (Real quirk confirmed live: casing is inconsistent even within one
 * line — "36B" alongside lowercase "34c, 36c" on the same line — so
 * parsing is fully case-insensitive.)
 *
 * This is deliberately NOT general prose-chart NLP, which this project
 * ruled out earlier as unscoped for a good reason: no bounded format to
 * parse against. This IS bounded — one named retailer's own real,
 * consistent copy convention — the same kind of per-site bet already
 * made for readAvailableSizeGrid() elsewhere in this project. A
 * different retailer with differently-worded prose would need its own
 * adapter, not a change here.
 *
 * Produces src/chartMatcher.js's bucket shape directly
 * ({label, pairs, unit}) — chartMatcher.js has no idea this data came
 * from prose rather than a table.
 */

// Real bug, live-confirmed: content.js loads every retailer adapter as
// a plain <script> sharing ONE global scope (same reason src/*.js pure
// modules prefix their own internal helpers, e.g. sizeDataExtractor.js's
// `_sde*`) — an unprefixed top-level const here collided with
// retailerAdapters/target.js's own same-named BAND_CUP_TOKEN_RE, a
// SyntaxError that silently broke target.js's entire parse (so
// targetAdapter was never defined at all). Prefixed here to close this
// off for any future adapter too, not just target.js specifically.
// Phase 381 (C21): a label may carry a digit ("1x", "2x") or be two sizes
// joined by a slash ("s/m"), and a band/cup token may have a space in it
// ("34 c"). Each had dropped its whole line, or its pair, unread.
var _oldNavySizeFitLineRe = /^([a-z0-9]{1,4}(?:\s*\/\s*[a-z0-9]{1,4})?)\s*=\s*(.+?)\s*cup\s*sizes?$/i;
var _oldNavyBandCupTokenRe = /^(\d{2})\s*([a-z]{1,3})$/i;

// Phase 21 Part 2: the shared click-and-wait utility. Under Node it's
// require()d; in the content-script context src/domTrigger.js is loaded
// as a plain <script> before this file (see manifest.json), so its
// top-level function declarations are already in scope — the same
// dual-mode pattern every other cross-module reference here uses.
var _oldNavyDomTrigger = (typeof module !== 'undefined' && module.exports) ? require('../src/domTrigger') : null;

/**
 * @param {string} line - one <li>'s text, e.g. "m = 34c, 34d, 36B, 36c, 38b cup sizes"
 * @returns {{label:string, pairs:string[]}|null} null for any line that
 *   isn't one of this format's size-mapping lines (descriptive fit
 *   copy, model measurements, etc. all correctly fall through to null)
 */
function parseSizeFitLine(line) {
  const match = _oldNavySizeFitLineRe.exec((line || '').trim());
  if (!match) return null;

  const label = match[1].replace(/\s+/g, '').toUpperCase();
  // A label is a size, never a bare number ("12 = ..." is not one).
  if (!/[a-z]/i.test(label)) return null;
  const pairs = match[2]
    .split(',')
    .map((token) => token.trim())
    .map((token) => {
      const tokenMatch = _oldNavyBandCupTokenRe.exec(token);
      return tokenMatch ? `${tokenMatch[1]}${tokenMatch[2].toUpperCase()}` : null;
    })
    .filter(Boolean);

  return pairs.length ? { label, pairs } : null;
}

/**
 * @param {Document} doc - injectable for testability; defaults to the real document
 * @returns {Array<{label:string, pairs:string[], unit:string}>|null}
 */
function readListingSizeChart(doc) {
  const root = doc || document;
  const panels = Array.from(root.querySelectorAll('.productInformationItem'));
  const sizeFitPanel = panels.find((panel) => {
    const heading = panel.querySelector('button, h2, h3, [class*="header"], [class*="title"]');
    return heading && /size\s*&?\s*fit/i.test(heading.textContent || '');
  });
  if (!sizeFitPanel) return null;

  const buckets = Array.from(sizeFitPanel.querySelectorAll('li'))
    .map((li) => parseSizeFitLine(li.textContent))
    .filter(Boolean)
    .map((bucket) => ({ ...bucket, unit: 'in' }));

  return buckets.length ? buckets : null;
}

// ===========================================================================
// This phase's Fix 2: Old Navy's "Size Guide" MODAL — a completely
// separate capability from readListingSizeChart() above. That reads a
// per-PRODUCT bra-specific band/cup mapping out of the static "Size &
// fit" accordion; this reads Old Navy's GENERAL apparel chest/underbust-
// by-dress-size chart (XXS-4X), which only opens after a real click on
// the page's "Size Guide" button — a genuinely different, click-
// triggered-modal DOM pattern from anything else built for this
// retailer so far, and one this project hasn't needed before.
//
// Real captured table (live-verified against
// oldnavy.gap.com/browse/product.do?pid=800564042's "Size Guide" modal,
// inches), one row per DRESS SIZE (not per letter) — multiple dress
// sizes share one letter (e.g. XS covers both 0 and 2), which is why
// parseSizeGuideRows() below groups and merges by label rather than
// assuming one row per letter:
//
//   XXS  00        chest 31.5          underbust 27.25
//   XS   0, 2       32.5-33.25          28-28.75
//   S    4, 6        34.5-35.5          29.5-30.25
//   M    8, 10       36.5-37.5          31-31.75
//   L    12, 14       39-41              33.125-34.875
//   XL   16, 18       43.5-46            37-39.125
//   XXL  20           48.75              41.375
//   2X   20, 22        48.75-51           41.375-43.375
//   3X   24, 26        53.375-55.75       45.375-47.5
//   4X   28, 30        58.25-60.75        49.75-52.25
//
// Real, confirmed quirk: dress size 20 appears under BOTH "XXL" and
// "2X" with identical values — a genuine missy-vs-plus overlap in Old
// Navy's own chart, not a scraping error. This parser does nothing
// special about it: it simply produces two buckets (XXL and 2X) that
// happen to share the same degenerate [48.75, 48.75] range. The
// resulting ambiguity is left entirely to chartMatcher.js's own,
// already-existing "more than one bucket matched" handling (candidates
// with equal top position -> ambiguous:true) — exactly the "genuinely
// lower-confidence case per the existing position-confidence model"
// this needs, with zero special-casing required here.
//
// This is a real two-measurement (chest AND underbust) chart, so the
// buckets below use chartMatcher.js's `ranges: {bust, underbust}`
// shape directly — no extra wiring needed for it to score with the
// higher confidence ceiling multi-dimensional charts already get
// (chartMatcher.js's own dimensionality bonus already reads whichever
// dimensions a bucket happens to provide).
// ===========================================================================

var SIZE_LETTER_RE = /\b(XXS|XS|S|M|L|XL|XXL|2X|3X|4X)(?:\s*\/\s*(XXS|XS|S|M|L|XL|XXL|2X|3X|4X))?\b/i;

// Phase 381 (C20): one reader for a chart cell's number, the one
// src/listingSizeChart.js uses for every page chart ("31 ½", "32.5-33.25",
// "33⅛"). parseFloat read "31 ½" as 31 and a range as its lower end.
var _onReadMeasure = (typeof module !== 'undefined' && module.exports)
  ? require('../src/listingSizeChart')._lscReadMeasure
  : (typeof _lscReadMeasure === 'function' ? _lscReadMeasure : null);

/**
 * Groups raw per-dress-size rows by their letter label and merges each
 * group into one range (min of the lowest row, max of the highest row)
 * — the real shape Old Navy's own chart requires, since a single
 * letter can span multiple dress-size rows.
 *
 * @param {Array<{label:string, chest:number, underbust:number}>} rows
 * @returns {Array<{label:string, ranges:{bust:[number,number], underbust:[number,number]}, unit:string}>|null}
 */
function parseSizeGuideRows(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;

  const groups = {};
  for (const row of rows) {
    if (!row || !row.label) continue;
    const chest = Number(row.chest);
    const underbust = Number(row.underbust);
    if (!Number.isFinite(chest) || !Number.isFinite(underbust)) continue;

    const label = String(row.label).toUpperCase();
    if (!groups[label]) {
      groups[label] = { chestMin: chest, chestMax: chest, underbustMin: underbust, underbustMax: underbust };
    } else {
      const g = groups[label];
      g.chestMin = Math.min(g.chestMin, chest);
      g.chestMax = Math.max(g.chestMax, chest);
      g.underbustMin = Math.min(g.underbustMin, underbust);
      g.underbustMax = Math.max(g.underbustMax, underbust);
    }
  }

  const labels = Object.keys(groups);
  if (!labels.length) return null;

  return labels.map((label) => {
    const g = groups[label];
    return {
      label,
      ranges: { bust: [g.chestMin, g.chestMax], underbust: [g.underbustMin, g.underbustMax] },
      unit: 'in',
    };
  });
}

/**
 * Pulls the recognized size letter (XXS/XS/S/M/L/XL/XXL/2X/3X/4X) out
 * of a table cell's raw text (e.g. "0 (XXS)", "00", "2X") — tolerant of
 * whatever surrounding dress-size digits or punctuation the real cell
 * text carries, since a cell's exact format wasn't independently
 * re-confirmed this phase (see this module's own header comment).
 *
 * @param {string} cellText
 * @returns {string|null}
 */
function extractSizeLetter(cellText) {
  const match = SIZE_LETTER_RE.exec(cellText || '');
  if (!match) return null;
  // Phase 381 (C20): a cell printing two sizes, "M/L", is that two-size row,
  // never its first letter alone.
  return match[2] ? `${match[1]}/${match[2]}`.toUpperCase() : match[1].toUpperCase();
}

/**
 * Reads raw {label, chest, underbust} rows out of an already-open Size
 * Guide table. Deliberately generic (header-driven column detection,
 * not a fixed column order) rather than a single hard-coded selector
 * set, since this phase's live research could not pin down the modal's
 * exact internal markup beyond the button that opens it (see this
 * module's own header comment) — this degrades to an empty array
 * (never a throw) if the table doesn't look like a chest/underbust
 * chart at all.
 *
 * @param {HTMLTableElement} table
 * @returns {Array<{label:string|null, chest:number, underbust:number}>}
 */
function extractSizeGuideRows(table) {
  if (!table) return [];
  const headerRow = table.querySelector('thead tr') || table.querySelector('tr');
  if (!headerRow) return [];

  const headerCells = Array.from(headerRow.querySelectorAll('th, td')).map((c) => (c.textContent || '').trim().toLowerCase());
  // Phase 381 (C20): "Underbust" says "bust" too, so the chest column is one
  // that names chest or bust and not under-bust; where the underbust column
  // came first, both had read the underbust.
  const underbustIdx = headerCells.findIndex((h) => /under\s*-?\s*bust/.test(h));
  const chestIdx = headerCells.findIndex((h) => /chest|bust/.test(h) && !/under\s*-?\s*bust/.test(h));
  if (chestIdx === -1 || underbustIdx === -1) return [];

  const bodyRows = table.querySelectorAll('tbody tr').length
    ? Array.from(table.querySelectorAll('tbody tr'))
    : Array.from(table.querySelectorAll('tr')).slice(1);

  // A cell's value, read as every page chart's is: a range's both ends, a
  // fraction whole. A cell in centimetres is not this reader's (its callers
  // select inches first); a cell it can't read gives no row.
  const measure = (text) => {
    const read = _onReadMeasure ? _onReadMeasure(text) : null;
    if (!read || read.unit === 'cm') return null;
    return [read.lo, read.hi];
  };
  const rows = [];
  bodyRows.forEach((tr) => {
    const cells = Array.from(tr.querySelectorAll('td, th')).map((c) => (c.textContent || '').trim());
    const label = extractSizeLetter(cells[0] || '');
    const chest = measure(cells[chestIdx]);
    const underbust = measure(cells[underbustIdx]);
    if (!label || !chest || !underbust) return;
    // Each end its own row: parseSizeGuideRows() merges a label's rows into
    // one range, so a range cell keeps both its ends.
    rows.push({ label, chest: chest[0], underbust: underbust[0] });
    if (chest[1] !== chest[0] || underbust[1] !== underbust[0]) rows.push({ label, chest: chest[1], underbust: underbust[1] });
  });
  return rows;
}

/**
 * Best-effort: if the modal offers an inches/cm toggle, make sure
 * inches is selected before reading the table — this project's own
 * per-listing charts are always read in inches (matching
 * PLACEHOLDER_EXAMPLES/CM_PER_INCH's existing inches-first convention
 * elsewhere in this codebase). Deliberately silent/non-fatal if no
 * such toggle is found: a chart that's already showing inches (or has
 * no toggle at all) needs no action.
 */
function ensureInchesSelected(root) {
  const candidates = Array.from(root.querySelectorAll('button, [role="tab"]'));
  const inTab = candidates.find((el) => /^in$|^inches$/i.test((el.textContent || '').trim()));
  if (inTab && inTab.getAttribute('aria-selected') !== 'true') {
    inTab.click();
  }
}

/**
 * Orchestrates the full click-open-wait-read choreography for Old
 * Navy's Size Guide modal, delegating the generic half (press, wait for
 * content that actually matches, wait for it to stop changing, retry
 * with backoff, report failure explicitly) to src/domTrigger.js.
 *
 * Phase 21 Part 2 replaced this function's own ad-hoc 2-second poll
 * with that shared utility. The poll had three real weaknesses, all of
 * which mattered: a fixed deadline that's simultaneously too slow for a
 * fast page and too short for a slow one, no retry, and — most
 * importantly — no way to tell a caller the difference between "this
 * page genuinely has no Size Guide" and "the modal didn't open in
 * time." Both returned a bare `null`, and the pipeline then silently
 * fell through to a borrowed reference chart. That silent fallthrough
 * is the first link in the chain that produced Phase 21 Part 1's
 * user-visible regression, so the explicit failure report is the point.
 *
 * Live-verification status (Phase 21, see PHASE21-MODAL-INVESTIGATION.md):
 * the "modal never opens" symptom reported in an earlier phase was
 * traced to Akamai Bot Manager serving gap.com's automated traffic a
 * JavaScript-stripped page (12 stylesheets, ZERO application bundles,
 * zero React roots) — no button on that page can work, for any code, by
 * any means. It is an automation-environment artifact, not a defect in
 * this function. The button selector below IS live-verified.
 *
 * @param {Document} [doc] - injectable for testability; defaults to the real document
 * @param {(line:string, result:object) => void} [onReport] - receives the explicit success/failure line
 * @param {{deadlineAt?:number}} [options] - Phase 381 (P22): the answer's
 *   deadline, handed to the shared wait (src/domTrigger.js)
 * @returns {Promise<Array<{label:string, ranges:object, unit:string}>|null>}
 */
async function readSizeGuideChart(doc, onReport, options) {
  const root = doc || (typeof document !== 'undefined' ? document : null);
  if (!root) return null;

  const trigger = (typeof triggerAndAwaitContent !== 'undefined')
    ? triggerAndAwaitContent
    : (_oldNavyDomTrigger && _oldNavyDomTrigger.triggerAndAwaitContent);
  if (!trigger) return null;

  const result = await trigger({
    doc: root,
    root,
    triggerSelector: '[data-testid="size-guide-button"]',
    // "Ready" is deliberately the REAL end goal (a table this adapter
    // can actually parse rows out of), not merely "a modal appeared" —
    // so a modal that opens with an empty or unrelated table keeps
    // waiting instead of being read too early.
    // Ready means EITHER a parseable table in this document (the
    // original shape, kept because it costs nothing and this adapter
    // should not stop working if Gap ever inlines the chart again) OR
    // a chart bridged over from the size-guide iframe.
    //
    // Phase 34: the real chart is in a same-origin iframe, so it can
    // never appear in this document at all. The bridged result is read
    // here rather than awaited separately so that this stays ONE wait
    // with one retry budget, one timeout and one failure vocabulary.
    // See content.js's readBridgedGapChart for why a postMessage is
    // able to satisfy a MutationObserver-driven predicate.
    isReady: (node) => {
      const bridged = (typeof readBridgedGapChart !== 'undefined') ? readBridgedGapChart() : null;
      if (bridged && bridged.length) return bridged;
      return Array.from(node.querySelectorAll('table')).find((t) => extractSizeGuideRows(t).length > 0) || null;
    },
    label: 'Old Navy Size Guide modal',
    onReport: onReport || ((line) => { if (typeof console !== 'undefined') console.info(line); }),
    ...(options && typeof options.deadlineAt === 'number' ? { deadlineAt: options.deadlineAt } : {}),
  });

  // Phase 22 Fix 1 (real bug): dismissal used to happen only on the
  // SUCCESS path, so a modal we opened and then failed to read was left
  // sitting open on the user's screen — the most common way this was
  // actually seen in the wild. `attempts > 0` means WE pressed the
  // trigger, and that alone is what obliges us to put the page back,
  // whether the read succeeded or not.
  const dismiss = (typeof dismissOpenedOverlay !== 'undefined')
    ? dismissOpenedOverlay
    : (_oldNavyDomTrigger && _oldNavyDomTrigger.dismissOpenedOverlay);
  const putPageBack = () => {
    if (result.attempts > 0 && dismiss) dismiss(root.ownerDocument || root);
  };

  if (!result.ok) {
    putPageBack();
    return null;
  }

  // Phase 34: a chart bridged from the size-guide iframe is already
  // parsed into this project's bucket shape, with its own unit read
  // from the iframe's own toggle rather than assumed, so it is used
  // as-is. result.value is whatever isReady returned, so this is the
  // exact object the wait resolved on.
  if (Array.isArray(result.value) && result.value.length && result.value[0] && result.value[0].ranges) {
    putPageBack();
    return result.value;
  }

  ensureInchesSelected(root);

  // Re-read after the unit toggle: switching to inches re-renders the
  // numbers, so the rows captured before it would be the wrong unit.
  const table = Array.from(root.querySelectorAll('table')).find((t) => extractSizeGuideRows(t).length > 0);
  const buckets = table ? parseSizeGuideRows(extractSizeGuideRows(table)) : null;

  putPageBack();
  return buckets;
}

// ===========================================================================
// The Size Guide iframe chart (Phase 34).
//
// The oldest open bug in this project turned out not to be a selector
// problem, a timing problem, or genuine data absence. Old Navy's Size
// Guide chart really does exist with real data, but it lives inside a
// same-origin iframe (#iframe-size-guide, pointing at
// /Asset_Archive/AllBrands/sizeChart/v3/chart.html), and the content
// script had never run inside iframes at all. Every previous attempt
// was querying a document that structurally could not contain it.
//
// Structure verified directly against the live asset on 2026-09-09 by
// loading that URL and reading its real DOM:
//
//   - There is no <table> anywhere. It is a column-major div grid:
//     .headerColumn carries the row labels ("Size", "chest", "waist"),
//     and each .main > .column is one full size.
//   - Every measurement cell holds BOTH units interleaved as .span
//     children, with the inactive unit carrying .hide. Reading
//     textContent directly gives corrupted concatenations: the real
//     XXS chest cell reads "31 ½80", which is 31.5 inches followed by
//     80 cm run together.
//   - Values use Unicode vulgar fractions, so parseFloat truncates
//     them silently: parseFloat("31 ½") is 31, losing the half inch.
//   - A cell holds ONE value or TWO. Two means a range (XS chest is
//     32½ to 33½); one means a single measurement (XXS chest is 31½).
// ===========================================================================

var _onFractions = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅓': 1 / 3, '⅔': 2 / 3 };
var _onCmPerInch = ((typeof module !== 'undefined' && module.exports) ? require('../src/sizingConstants') : SIZING_CONSTANTS).CM_PER_INCH;

/**
 * One cell value: an optional whole number and an optional Unicode
 * vulgar fraction ("31 ½", "24", "½").
 *
 * Returns null for anything that is not a real measurement, and that
 * distinction is the point. The drafted version of this regex made
 * BOTH groups optional, so an empty cell matched and yielded 0 rather
 * than null. A false zero is worse than an honest gap here: it flows
 * into chartMatcher.js as a real measurement and can win a match,
 * silently recommending a size on the strength of a cell that had no
 * data in it. An absent value must stay absent.
 *
 * @param {string} text
 * @returns {number|null}
 */
function parseGapChartNumber(text) {
  // Real cells separate the whole number from the fraction with a
  // non-breaking space on some rows, which \s does not match.
  const trimmed = (text || '').replace(/ /g, ' ').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(?:(\d+)\s*)?([½¼¾⅛⅜⅝⅞⅓⅔])?$/);
  if (!match) return null;
  const whole = match[1];
  const fraction = match[2];
  // At least one of the two must actually be present. Without this an
  // empty string satisfies the pattern and reads as zero.
  if (whole == null && fraction == null) return null;
  return (whole ? parseInt(whole, 10) : 0) + (fraction ? _onFractions[fraction] : 0);
}

/**
 * Which unit the chart is currently displaying.
 *
 * Read rather than assumed: the toggle is a real control the shopper
 * can flip, and the .hide class moves with it, so parsing the visible
 * spans without checking this would silently produce centimetres
 * labelled as inches. Verified live that the buttons are
 * button.inches-toggle / button.cm-toggle and that the active one
 * carries `active`.
 */
function detectGapChartUnit(root) {
  const cmToggle = root.querySelector('button.cm-toggle');
  if (cmToggle && /\bactive\b/.test((cmToggle.className || '').toString())) return 'cm';
  return 'in';
}

/**
 * Maps this chart's own row labels onto the dimensions this project
 * works in. Done by pattern rather than position, because the bras
 * chart's labels were not reachable for direct capture (see this
 * function's caller) and a positional assumption would fail silently
 * if they differ. A label this project has no use for (waist) is
 * skipped rather than guessed at.
 */
function _onDimensionForLabel(label) {
  const text = (label || '').toLowerCase();
  if (/underbust|under bust|band|rib/.test(text)) return 'underbust';
  if (/chest|bust/.test(text)) return 'bust';
  return null;
}

/**
 * Parses the Gap-family size chart out of the size-guide document.
 *
 * @param {Document|Element} [doc]
 * @returns {Array<{label:string, ranges:object, unit:string}>|null}
 */
function parseGapBraChart(doc) {
  const root = doc || (typeof document !== 'undefined' ? document : null);
  if (!root) return null;

  // .active is the gate for "this is the bra chart", not jeans or
  // shoes: the asset ships every category's chart in one document and
  // marks the selected one active.
  const chart = root.querySelector('.chart.womens-bras.active .sizechart');
  if (!chart) return null;

  // Phase 376: each value's unit is read from the chart's own markup first.
  // The asset writes every measurement as <div class='span'><span
  // class='inches'>31 ½</span></div> or <span class='cm'>80</span>, so a
  // value names its own unit, whatever the toggle or the .hide classes say.
  // Where a value carries no unit class, the toggle's unit is used, and only
  // where the chart has a toggle at all: a value whose unit nothing on the
  // chart names is not read (never assumed to be inches).
  const hasToggle = !!root.querySelector('button.inches-toggle, button.cm-toggle');
  const toggleUnit = hasToggle ? detectGapChartUnit(root) : null;
  const unitOfSpan = (span) => {
    const inner = span.querySelector('.inches, .cm');
    if (inner) return inner.classList.contains('cm') ? 'cm' : 'in';
    return toggleUnit;
  };

  // Only the spans for the unit actually on screen. The others are
  // present in the DOM and carry .hide; including them is what
  // produces the "31 ½80" corruption.
  const cellValues = (cell) => {
    if (!cell) return [];
    return Array.from(cell.querySelectorAll('.span'))
      .filter((span) => !span.classList.contains('hide'))
      .map((span) => {
        const unit = unitOfSpan(span);
        const value = parseGapChartNumber(span.textContent);
        if (!unit || value == null) return null;
        return unit === 'cm' ? value / _onCmPerInch : value;
      })
      .filter((value) => value != null);
  };

  const labels = Array.from(chart.querySelectorAll('.headerColumn .cell:not(.alpha)'))
    .map((cell) => (cell.textContent || '').trim());

  const buckets = [];
  Array.from(chart.querySelectorAll('.main .column')).forEach((column) => {
    const primary = column.querySelector('.cell.alpha.primary');
    const label = primary ? (primary.textContent || '').trim().toUpperCase() : '';
    if (!label) return;

    const measurementCells = Array.from(column.querySelectorAll(':scope > .cell:not(.alpha)'));
    const ranges = {};
    labels.forEach((rawLabel, index) => {
      const dimension = _onDimensionForLabel(rawLabel);
      if (!dimension) return;
      const values = cellValues(measurementCells[index]);
      if (!values.length) return; // an empty cell contributes nothing, rather than a zero
      ranges[dimension] = [Math.min(...values), Math.max(...values)];
    });

    if (Object.keys(ranges).length) buckets.push({ label, ranges, unit: 'in' });
  });

  return buckets.length ? buckets : null;
}

var oldNavyAdapter = {
  brandId: 'old_navy',
  hostnames: ['oldnavy.gap.com'],
  parseGapBraChart,
  parseGapChartNumber,
  detectGapChartUnit,
  readListingSizeChart,
  parseSizeFitLine,
  readSizeGuideChart,
  parseSizeGuideRows,
  extractSizeGuideRows,
  extractSizeLetter,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = oldNavyAdapter;
}
