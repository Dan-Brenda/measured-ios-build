/**
 * Measured — the listing's own size chart, read off any page (Phase 369)
 *
 * An unknown seller's own chart ("S = bust 32-34, M = 35-37") is the best
 * evidence there is of what its sizes mean, and until this phase nothing on
 * the generic path read one. src/chartMatcher.js has always scored
 * `{label, ranges: {underbust, bust}}` and `{label, pairs}` buckets, but only
 * a named retailer adapter (retailerAdapters/oldNavy.js, target.js) built
 * them; the generic Tier 3 reader in src/sizeDataExtractor.js reads only a
 * band/cup-to-value table, and only a visible one. Shapellx's finding
 * (GROUNDWORK_ROADMAP.md) recorded the gap; Amazon's "Size Chart" popover,
 * which sits in every Amazon listing's page as a hidden table, was never read.
 *
 * This file reads the SHAPE of a size-chart table, then decides what it is
 * FOR, in two steps, because the second needs the listing's own sizes and the
 * first must not:
 *
 *   readChartGrid(grid, context)      one table (cells already spread across
 *       their row and column spans) into rows: each row's size labels, and its
 *       underbust and bust in inches, the band/cup sizes it lists, and its band
 *       and cup. Headers may run across the top or down the side; a table may
 *       print two charts side by side (Shapellx's SIZE | UNDERBUST | SIZE |
 *       UNDERBUST); ranges may be written 32-34, 32 to 34, 32″-34″ or 32½-34;
 *       inches and centimetres are both read, and a cell printing both is read
 *       in inches.
 *
 *   classifyListingChart(chart, listing)   what the chart is to THIS listing,
 *       by Dan's rule for charts (PHASE_NEXT_LISTING_SIZE_CHARTS.md):
 *         - 'translation': the chart maps measurements, or band/cup sizes, to
 *           the listing's own letter or number sizes. It is the listing's own
 *           source, used, and outranks the brand's table and the usual letter.
 *         - 'competing': it maps measurements to band/cup sizes (the "+4" band
 *           charts). Measured's own size stays the answer (Phases 359, 361);
 *           the chart is recorded, not followed.
 *         - 'conversion': band/cup sizes to other band/cup sizes (US to UK and
 *           EU). Recorded.
 *         - 'not-this-listing': its sizes are not the ones this listing sells
 *           (a generic category chart, another product's chart). Recorded.
 *         - 'not-a-bra-chart': no bust, underbust or band/cup column (a panty's
 *           waist and hip chart). Recorded.
 *         - 'unreadable': a chart-shaped table this reader cannot read, and why.
 *
 *   chooseListingChart(charts, listing)   the one translation chart the page
 *       gives, or none, with every chart's record. Two charts that agree (an
 *       inch tab and a centimetre tab) are one; two that disagree and neither
 *       is the listing's own popover are not guessed between.
 *
 * Only translation charts produce buckets. chartMatcher.js scores them exactly
 * as it scores an adapter's: a size answers only where her measurements fall in
 * its ranges, with the existing between-sizes and "can't reliably place you"
 * behaviour unchanged. Measurement ranges are used where the chart prints any;
 * a chart printing only the band/cup sizes each letter fits is used through
 * them (`pairs`). Printed values are read literally, as the adapters read them:
 * "32-34" is 32 to 34, a single "34.5" is 34.5 exactly. (Phase 371: at matching
 * time chartMatcher.js singleValuesAsRanges() reads a chart of single values as
 * the ranges halfway between its sizes; what is read here is as printed.)
 *
 * Pure: no DOM, no chrome.*. content.js hands it tables as grids of text (the
 * manifest loads it after sizeDataExtractor.js). Internal names carry `_lsc`
 * because content scripts share one global scope.
 */

var _lscLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _lscReadSizeLabel = _lscLabelReader ? _lscLabelReader.readSizeLabel : readSizeLabel;
var _lscFit = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
var _lscValidBands = _lscFit ? _lscFit.VALID_BANDS : VALID_BANDS;

// This project's own cup letters (fitEngine.js CUP_LETTERS), which a covers
// list is compared in, plus the US store spelling DDDD. A letter outside them
// (E, F, FF, GG ...) names a different cup in the UK, EU and US ladders, so a
// list printing one is not read as band/cup sizes (see _lscReadCovers()).
var _LSC_US_CUPS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'];
var _LSC_OTHER_CUPS = ['E', 'F', 'FF', 'GG', 'HH', 'JJ', 'KK', 'DDDD'];

// Phase 380: the values are in src/sizingConstants.js, loaded before this file.
var _lscK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
var _LSC_INCHES_PER_CM = 1 / _lscK.CM_PER_INCH;

// Sane body measurements, in inches. A value outside them is not a
// measurement of this kind (a dress size, a strap length, a misread cell).
var _LSC_LIMITS = _lscK.CHART_ROW_LIMITS_INCHES;
// Phase 376: where most of a column's values must fall for the column to be
// read at all (src/chartMatcher.js PLAUSIBLE_INCHES, the same figures).
var _LSC_PLAUSIBLE = _lscK.PLAUSIBLE_INCHES;
// A printed range wider than this is not one size's range.
var _LSC_WIDEST_RANGE = _lscK.CHART_ROW_WIDEST_RANGE_INCHES;

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** One cell's text, with every spelling of a number, a dash and a quote made one. */
function _lscClean(text) {
  return String(text == null ? '' : text)
    .replace(/[   ]/g, ' ')
    .replace(/\s*½/g, '.5').replace(/\s*¼/g, '.25').replace(/\s*¾/g, '.75')
    // Phase 376: eighths too (Old Navy's chart prints 33⅛ and 34⅞), which were
    // left unread, dropping the cell's value. A fraction after a decimal is not read.
    .replace(/(\d)\s*⅛/g, '$1.125').replace(/(\d)\s*⅜/g, '$1.375').replace(/(\d)\s*⅝/g, '$1.625').replace(/(\d)\s*⅞/g, '$1.875')
    .replace(/(\d)\s+([1357])\/8(?!\d)/g, (m, d, n) => `${d}.${String(Number(n) * 125).padStart(3, '0')}`)
    .replace(/(\d)\s+1\/2(?!\d)/g, '$1.5').replace(/(\d)\s+1\/4(?!\d)/g, '$1.25').replace(/(\d)\s+3\/4(?!\d)/g, '$1.75')
    .replace(/[‐-―−～~]/g, '-')
    .replace(/[“”„″ʺ˝]/g, '"')
    .replace(/[‘’′]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** "X - Small" and "x-small" read as the size they print. */
function _lscLabelText(text) {
  return _lscClean(text).replace(/\s*-\s*/g, '-').replace(/\s*\/\s*/g, '/');
}

// ---------------------------------------------------------------------------
// Headers
// ---------------------------------------------------------------------------

var _LSC_UNDERBUST = /under\s*-?\s*bust|rib\s*-?\s*cage|under\s*-?\s*band|band\s*(?:measure|circum|width|length)|under\s*-?\s*chest|chest\s*band|below\s*(?:the\s*)?bust|torso\s*circum/i;
var _LSC_BUST = /bust|chest|bosom/i;
var _LSC_OTHER_BODY = /waist|hip|seat|thigh|inseam|height|weight|shoulder|torso(?!\s*circum)|neck|arm|sleeve|length|width|strap|cup\s*depth|wire|pad/i;
var _LSC_COVERS = /bra\s*sizes?|fits?\b|fit\s*(?:bra|band)|equivalent|cup\s*guide|band\s*(?:&|and|\/|\+)\s*cup|sizes?\s*covered|recommended|corresponding|suitable/i;
var _LSC_CUP = /\bcups?\b/i;
var _LSC_BAND = /\bband\b/i;
var _LSC_SIZE = /size|label|tag|\balpha\b|\bletter\b|\bus\b|\buk\b|\beu\b|\bau\b|\bfr\b|\bit\b|\bint(?:ernational)?\b/i;

/**
 * What a header cell names. Measurement words win over "size" ("Bust Size" is
 * a measurement), underbust over bust, and a body measurement that is not a
 * bra's (waist, hip, strap length) is named so it is never read as one.
 *
 * @returns {'underbust'|'bust'|'covers'|'cup'|'band'|'size'|'other'|null}
 */
function _lscHeaderRole(text) {
  const h = _lscClean(text).toLowerCase();
  if (!h) return null;
  if (/differ/.test(h)) return 'other';
  if (_LSC_UNDERBUST.test(h)) return 'underbust';
  if (_LSC_BUST.test(h)) return 'bust';
  if (_LSC_OTHER_BODY.test(h)) return 'other';
  if (_LSC_COVERS.test(h)) return 'covers';
  if (_LSC_CUP.test(h) && !/bra\s*size/.test(h)) return 'cup';
  if (_LSC_BAND.test(h) && !_LSC_SIZE.test(h.replace(/band\s*size/, ''))) return 'band';
  if (_LSC_SIZE.test(h)) return 'size';
  return null;
}

/** The unit a header or a cell names, or null. */
function _lscUnitIn(text) {
  const t = _lscClean(text).toLowerCase();
  if (/\bcm\b|centimet|\(cm|cm\)|\dcm/.test(t)) return 'cm';
  if (/\binch|\(in\)|\bin\b\.?|\d"|"$|\binches\b/.test(t)) return 'in';
  return null;
}

// ---------------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------------

/**
 * A printed measurement: "32-34", "32 to 34", "32"-34"", "32.5", "81-86 cm".
 * A cell printing both units ("32-34 in / 81-86 cm") is read in inches. Null
 * for anything else, including a cell with more numbers than a range has.
 *
 * @returns {{lo:number, hi:number, unit:(string|null), point:boolean}|null}
 */
function _lscReadMeasure(cell) {
  let t = _lscClean(cell);
  if (!t || t === '-' || /^n\/?a$/i.test(t)) return null;
  // Both units in one cell: keep the inch half.
  if (/cm/i.test(t) && /\d\s*(?:"|in\b|inch)/i.test(t)) {
    const parts = t.split(/[\/()|]|\bor\b/).map((p) => p.trim()).filter(Boolean);
    const inch = parts.find((p) => /\d\s*(?:"|in\b|inch)/i.test(p) && !/cm/i.test(p));
    if (inch) t = inch;
  }
  const unit = _lscUnitIn(t);
  const body = t.replace(/cm|inches|inch|in\b\.?|"/gi, ' ').replace(/\s+/g, ' ').trim();
  const range = /^(\d{1,3}(?:\.\d+)?)\s*(?:-|to)\s*(\d{1,3}(?:\.\d+)?)$/i.exec(body);
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    if (hi < lo) return null;
    return { lo, hi, unit, point: false };
  }
  const single = /^(\d{1,3}(?:\.\d+)?)$/.exec(body);
  if (single) return { lo: Number(single[1]), hi: Number(single[1]), unit, point: true };
  return null;
}

/** A cup name list: "A/B/C", "D-DD" (a range, read along the US ladder), "B, C". */
function _lscReadCups(text) {
  const t = _lscClean(text).toUpperCase().replace(/\s+/g, '');
  if (!t) return null;
  const range = /^([A-Z]{1,4})-([A-Z]{1,4})$/.exec(t);
  if (range) {
    const a = _LSC_US_CUPS.indexOf(range[1]);
    const b = _LSC_US_CUPS.indexOf(range[2]);
    if (a === -1 || b === -1 || b < a) return null;
    return _LSC_US_CUPS.slice(a, b + 1);
  }
  const parts = t.split(/[\/,&+]/).filter(Boolean);
  if (!parts.length || !parts.every((p) => _LSC_US_CUPS.includes(p) || _LSC_OTHER_CUPS.includes(p))) return null;
  return parts;
}

/**
 * The band/cup sizes a cell lists: "32A, 32B, 34A", "30 A/B/C 32 D/DD",
 * "32B/32C/34A", "34A 34B 36A", "32 B-D". Bands are this project's (28 to 54,
 * even). A size in a cup letter this project's ladder does not share with the
 * US one (E, F, FF ...) is left out and counted in `otherLadder`: which cup it
 * means depends on a ladder the chart does not name (an Amazon seller's "32E"
 * is a DD on one chart and a DDD on the next), so only the sizes whose letters
 * mean one cup are read. Measured's own size is compared in US letters, so a
 * DD or DDD shopper is then placed through a true sister size the chart does
 * print, rated as the weaker match it is (src/chartMatcher.js).
 *
 * @returns {{sizes:string[], otherLadder:number, oddBands:number[]}|null}
 */
function _lscReadCovers(cell) {
  const t = _lscClean(cell).toUpperCase();
  if (!/\d{2}\s*[A-Z]/.test(t)) return null;
  const sizes = [];
  const oddBands = [];
  let otherLadder = 0;
  const cup = '(?:AA|DDDD|DDD|DD|FF|GG|HH|JJ|KK|[A-K])';
  const re = new RegExp(`(\\d{2})\\s*(${cup}(?:\\s*(?:[/&,+]|-)\\s*${cup}(?![A-Z0-9]))*)(?![A-Z])`, 'g');
  let m;
  let consumed = '';
  while ((m = re.exec(t))) {
    consumed += m[0];
    const band = Number(m[1]);
    const cups = _lscReadCups(m[2].replace(/\s+/g, ''));
    if (!cups) continue;
    if (!_lscValidBands.includes(band)) { if (!oddBands.includes(band)) oddBands.push(band); continue; }
    cups.forEach((c) => {
      if (!_LSC_US_CUPS.includes(c)) { otherLadder += 1; return; }
      const size = `${band}${c}`;
      if (!sizes.includes(size)) sizes.push(size);
    });
  }
  // Most of the cell must be the list: "Best for 32A and up" is prose.
  const letters = t.replace(/[^A-Z0-9]/g, '');
  if (!consumed || consumed.replace(/[^A-Z0-9]/g, '').length < letters.length * _lscK.CHART_LIST_SHARE) return null;
  if (!sizes.length && !oddBands.length && !otherLadder) return null;
  return { sizes, otherLadder, oddBands };
}

/** The band sizes a band cell names: "32", "32-34", "32/34", "32, 34, 36". */
function _lscReadBands(cell) {
  const t = _lscClean(cell);
  const range = /^(\d{2})\s*-\s*(\d{2})$/.exec(t);
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    return _lscValidBands.filter((b) => b >= lo && b <= hi);
  }
  const parts = t.split(/[\/,&\s]+/).filter(Boolean);
  if (!parts.length || !parts.every((p) => /^\d{2}$/.test(p))) return null;
  const bands = parts.map(Number).filter((b) => _lscValidBands.includes(b));
  return bands.length ? bands : null;
}

/**
 * What kind of size a label is, and a key two spellings of the same size
 * share ("X-Large" and "XL", "2XL" and "XX-Large"). Read by
 * src/sizeLabelReader.js, so the shapes are the ones every reader shares.
 *
 * @returns {{system:string, key:string, text:string}|null}
 */
function _lscLabel(text) {
  const printed = _lscLabelText(text);
  if (!printed) return null;
  let read = _lscReadSizeLabel(printed);
  // "S (4-6)", "Small 32A-34B": the size before a note or a list beside it.
  if (read.system === 'unknown' || read.system === 'measurement') {
    const head = /^([^\s(\[:]+)(?:\s*[(\[:]|\s+\d)/.exec(printed);
    if (head) {
      const again = _lscReadSizeLabel(head[1]);
      if (again.system !== 'unknown' && again.system !== 'measurement') read = again;
    }
  }
  const key = _lscKeyOf(read);
  return key ? { system: read.system, key, text: printed } : null;
}

// The abbreviated large sizes read as the spelled-out ones already are
// (sizeLabelReader.js reads "3X-Large" as XXXL): "2XL" is XXL, "3XL" XXXL.
var _LSC_SAME_LETTER = { '2XL': 'XXL', '3XL': 'XXXL', XXXXL: '4XL', XXXXXL: '5XL', '2XS': 'XXS', '3XS': 'XXXS' };

function _lscKeyOf(read) {
  if (!read) return null;
  switch (read.system) {
    case 'letter': {
      const letter = _LSC_SAME_LETTER[read.letter] || read.letter;
      return `L:${letter}${read.letterModifier || ''}`;
    }
    case 'letter_pair': return `P:${(read.letters || []).map((l) => _LSC_SAME_LETTER[l] || l).join('/')}`;
    case 'band_cup': return read.band != null && read.cup ? `B:${read.band}${read.cup}` : null;
    case 'number': return read.number != null ? `N:${read.number}` : null;
    case 'cup': return read.cup ? `C:${read.cup}` : null;
    default: return null;
  }
}

/** The key of one of the listing's own options, as the page's readers print it. */
function sizeKeyOfLabel(label) {
  const read = _lscLabel(label);
  return read ? read.key : null;
}

// ---------------------------------------------------------------------------
// One table
// ---------------------------------------------------------------------------

function _lscTranspose(grid) {
  const width = Math.max(0, ...grid.map((r) => r.length));
  const out = [];
  for (let c = 0; c < width; c += 1) out.push(grid.map((r) => (r[c] == null ? '' : r[c])));
  return out;
}

/** The index of the header row among the first few, or -1. */
function _lscHeaderRowIndex(grid) {
  const limit = Math.min(grid.length, 6);
  for (let i = 0; i < limit; i += 1) {
    const roles = grid[i].map(_lscHeaderRole);
    const sizes = roles.filter((r) => r === 'size').length;
    const reads = roles.filter((r) => ['underbust', 'bust', 'covers', 'cup', 'band', 'other'].includes(r)).length;
    // A header names a size column and something about it, or two things a
    // bra chart is keyed by (Band | Cup, Under Bust | Bust) with the size in
    // the first column.
    if ((sizes >= 1 && (reads >= 1 || sizes >= 2)) || (reads >= 2 && roles.some((r) => r === 'underbust' || r === 'bust' || r === 'covers'))) {
      // A header row's cells are words; a data row's are mostly sizes and numbers.
      const wordy = grid[i].filter((c) => /[a-z]{3,}/i.test(_lscClean(c))).length;
      if (wordy >= 2) return i;
    }
  }
  return -1;
}

/**
 * Where each chart begins across a header row. Shapellx prints two charts side
 * by side, SIZE | UNDERBUST | SIZE | UNDERBUST: a size column that follows a
 * measurement column starts a new one. Adjacent size columns (Brand Size | US
 * Size) belong to one.
 */
function _lscSegments(roles) {
  const starts = [];
  roles.forEach((role, i) => {
    if (role !== 'size') return;
    if (i === 0 || (roles[i - 1] !== 'size' && roles[i - 1] != null && starts.length)) starts.push(i);
    else if (!starts.length) starts.push(i);
  });
  if (starts.length < 2) return [[0, roles.length]];
  const segments = starts.map((s, n) => [n === 0 ? 0 : s, n + 1 < starts.length ? starts[n + 1] : roles.length]);
  // Only when every segment carries something besides sizes.
  const real = segments.every(([a, b]) => roles.slice(a, b).some((r) => r && r !== 'size'));
  return real ? segments : [[0, roles.length]];
}

/**
 * Phase 426: a band-by-cup grid of the listing's own sizes. Cake Maternity's
 * letter bras each carry one in the page, hidden in their "Help me find my fit"
 * modal (Popping Candy, read live 2026-10-12): a header "SIZE | E | F | G | H |
 * I | J | K", then a row per band, "32 | (blank) | S | S | S | S | M | M", each
 * cell the size that band and cup buy, a blank where the bra isn't made. Read
 * as the chart it is, each size with the band/cup sizes it holds (`covers`),
 * the shape a "Small: 32A, 32B, 34A" chart reads as, so classifyListingChart()
 * judges it the same way. The cups are the listing's own letters: a letter
 * this project's ladder doesn't share is read only through the lettering the
 * host declares (`context.cupLetters`, theirs to ours), and otherwise counted
 * in `otherLadder` and left out, as _lscReadCovers() does.
 *
 * Null for any other table: at least three cup columns and two band rows,
 * every header past the first a cup name, every row's first cell a band and
 * every other cell a size label or blank.
 *
 * @param {string[][]} rowsIn - the table's cleaned cells
 * @param {{cupLetters?:Object<string,string>, heading?:string, source?:string}} ctx
 * @returns {object|null}
 */
function _lscReadBandCupMatrix(rowsIn, ctx) {
  // Phase 431: the same grid printed the other way round, a cup per row and a
  // band per column (ThirdLove's on Target: "Cup/Band | 30 | 32 ...", rows "A",
  // "A 1/2", "B" ...), read as its transpose. A half cup is a letter this
  // project's ladder doesn't share, so its cells are left out and counted.
  if (rowsIn[0] && /^cups?\s*(?:\/\s*band)?$/i.test(rowsIn[0][0] || '') && rowsIn[0].slice(1).filter(Boolean).every((c) => /^\d{2}$/.test(c))) {
    const width = rowsIn[0].length;
    const flipped = [];
    for (let c = 0; c < width; c += 1) flipped.push(rowsIn.map((r) => (c === 0 ? (r === rowsIn[0] ? 'Band' : String(r[0] || '').replace(/\s*1\/2$|\s*½$/, '½')) : (r[c] || ''))));
    return _lscReadBandCupMatrix(flipped, ctx);
  }
  const header = rowsIn[0];
  if (header.length < 4 || (header[0] && !/^(size|band|bra size|band size|underband)$/i.test(header[0]))) return null;
  const cups = header.slice(1).map((c) => c.toUpperCase().replace(/\s*CUP$/, ''));
  if (!cups.every((c) => /^(AA|A|B|C|D|DD|DDD|E|F|FF|G|GG|H|HH|I|J|JJ|K|KK|L|M|N)½?$/.test(c))) return null;
  const body = rowsIn.slice(1);
  if (body.length < 2 || !body.every((r) => /^\d{2}$/.test(r[0] || ''))) return null;
  const mapping = (ctx && ctx.cupLetters) || {};
  const ours = (cup) => (Object.prototype.hasOwnProperty.call(mapping, cup) ? mapping[cup] : cup);
  const bySize = new Map();
  let otherLadder = 0;
  for (const r of body) {
    const band = Number(r[0]);
    for (let c = 1; c < header.length; c += 1) {
      const cell = r[c] || '';
      // A dash or "N/A" is a cup the bra isn't made in, as a blank is (Tiramisu's "-").
      if (!cell || /^(?:[-\u2013\u2014]+|n\/?a)$/i.test(cell)) continue;
      const label = _lscLabel(cell);
      if (!label || label.system === 'band_cup') return null;
      if (!bySize.has(label.key)) bySize.set(label.key, { label, sizes: [], otherLadder: 0 });
      const entry = bySize.get(label.key);
      const cup = ours(cups[c - 1]);
      if (!_LSC_US_CUPS.includes(cup) || !_lscValidBands.includes(band)) { entry.otherLadder += 1; otherLadder += 1; continue; }
      const size = `${band}${cup}`;
      if (!entry.sizes.includes(size)) entry.sizes.push(size);
    }
  }
  if (bySize.size < 2) return null;
  const rows = [...bySize.values()].map((e) => ({
    sizes: { 0: e.label }, underbust: null, bust: null,
    covers: { sizes: e.sizes, otherLadder: e.otherLadder, oddBands: [], fromBandCupGrid: true }, segment: 0,
  }));
  return {
    ok: true,
    rows,
    columns: [{ index: 0, header: header[0] || '', role: 'size' }, ...cups.map((c, i) => ({ index: i + 1, header: c, role: 'cup' }))],
    measures: [],
    hasCovers: rows.some((r) => r.covers.sizes.length),
    otherBody: false,
    unit: null,
    transposed: false,
    segments: 1,
    heading: (ctx && ctx.heading) || null,
    source: (ctx && ctx.source) || null,
    notes: [`a band-by-cup grid of sizes${otherLadder ? `, ${otherLadder} cells in cup letters this project's ladder doesn't share` : ''}${Object.keys(mapping).length ? ', read through the host\'s declared cup letters' : ''}`],
  };
}

/**
 * One size-chart table, read.
 *
 * @param {string[][]} grid - the table's cell text, row by row, with every
 *   spanned cell repeated across the rows and columns it spans
 * @param {{heading?:string, unit?:('in'|'cm'), source?:string}} [context]
 * @returns {object} {ok:true, rows, columns, unit, transposed, segments, notes}
 *   or {ok:false, reason}
 */
function readChartGrid(grid, context) {
  const ctx = context || {};
  const rowsIn = (grid || []).map((r) => (r || []).map((c) => _lscClean(c))).filter((r) => r.some((c) => c));
  if (rowsIn.length < 2) return { ok: false, reason: 'fewer than two rows' };
  const matrix = _lscReadBandCupMatrix(rowsIn, ctx);
  if (matrix) return matrix;

  let table = rowsIn;
  let headerAt = _lscHeaderRowIndex(table);
  let transposed = false;
  if (headerAt === -1) {
    const flipped = _lscTranspose(rowsIn).filter((r) => r.some((c) => c));
    const at = _lscHeaderRowIndex(flipped);
    if (at !== -1) { table = flipped; headerAt = at; transposed = true; }
  }
  if (headerAt === -1) return { ok: false, reason: 'no header naming a size and a measurement' };

  const notes = [];
  const header = table[headerAt];
  // Phase 431: a header naming fewer columns than its rows print is misaligned,
  // and no column can be trusted to be what its header says: a dress size printed
  // unheaded second would put every bust under "Underbust". A header cell that
  // spans two columns counts as two (expandSpans()): All in Motion's fragment on
  // Target heads its letter and dress-size columns with one "Size" (colspan 2),
  // and is read.
  const body = table.slice(headerAt + 1);
  const wider = body.filter((r) => {
    let last = r.length - 1;
    while (last >= 0 && !r[last]) last -= 1;
    return last + 1 > header.length;
  }).length;
  if (!transposed && body.length && wider > body.length / 2) {
    return { ok: false, reason: `its rows print more columns than its header names (${header.length}), so no column can be read by its header` };
  }
  const roles = header.map(_lscHeaderRole);
  const segments = _lscSegments(roles);
  if (segments.length > 1) notes.push(`${segments.length} charts side by side`);

  const tableUnit = ctx.unit || _lscUnitIn(ctx.heading || '') || null;
  const rows = [];
  const columns = [];
  const measureValues = { underbust: [], bust: [] };

  segments.forEach(([from, to]) => {
    const cols = [];
    // A column headed with another size system (UK Size, EU Size) prints that
    // system's letters, which this project does not read as US ones.
    for (let c = from; c < to; c += 1) cols.push({ index: c, header: header[c], role: roles[c], unit: _lscUnitIn(header[c]), otherSystem: /\b(uk|eu|au|fr|it|int|eur|euro|european|british)\b/i.test(_lscClean(header[c])) });
    const sizeCols = cols.filter((c) => c.role === 'size');
    // A first column with no header of its own holds the sizes (Amazon's
    // popover prints "Brand Size" there; many tables leave it blank).
    if (!sizeCols.length && cols.length && !cols[0].role) { cols[0].role = 'size'; sizeCols.push(cols[0]); }
    // Sections: a later row repeating a header, or a title row of one cell.
    let carry = {};
    for (let r = headerAt + 1; r < table.length; r += 1) {
      const row = table[r];
      const cells = cols.map((c) => row[c.index] || '');
      const filled = cells.filter((c) => c);
      if (!filled.length) continue;
      if (filled.length === 1 && cols.length > 2 && filled[0] === cells[0] && !_lscLabel(filled[0])) { carry = {}; continue; }
      if (cells.map(_lscHeaderRole).filter((x) => x && x !== 'size').length >= 2 && !_lscReadMeasure(cells[1] || '')) { carry = {}; continue; }
      const out = { sizes: {}, underbust: null, bust: null, covers: null, cups: null, bands: null };
      cols.forEach((c, i) => {
        let cell = cells[i];
        // A blank measurement or band cell under a grouped value carries it
        // down, as a spanned cell does (Target's Auden chart, many band charts).
        if (!cell && (c.role === 'underbust' || c.role === 'band') && carry[c.index] != null) cell = carry[c.index];
        if (!cell) return;
        if (c.role === 'underbust' || c.role === 'bust') {
          const m = _lscReadMeasure(cell);
          if (!m) return;
          out[c.role] = { ...m, unit: m.unit || c.unit || tableUnit };
          measureValues[c.role].push(out[c.role]);
          if (c.role === 'underbust') carry[c.index] = cell;
        } else if (c.role === 'band') {
          const bands = _lscReadBands(cell);
          if (bands) { out.bands = bands; carry[c.index] = cell; }
        } else if (c.role === 'cup' || c.role === 'covers') {
          const covers = _lscReadCovers(cell);
          if (covers) { if (!out.covers && !c.otherSystem) out.covers = covers; } else {
            const cups = _lscReadCups(cell);
            if (cups) out.cups = cups;
          }
        } else if (c.role === 'size') {
          // A size column printing band/cup lists is a covers column ("Bra
          // Size: 32A, 32B, 34A", Amazon's "US Size: 30D 32A 32B 32C"). Asked
          // first: the list's first entry would read as a size of its own. Of
          // several such columns (US, UK, EU), the first not marked as another
          // system's is read.
          // A letter or number read first ("S (32A-34B)" is the size S).
          const label = _lscLabel(cell);
          const covers = (label && label.system !== 'band_cup') ? null : _lscReadCovers(cell);
          if (covers && (covers.sizes.length + covers.otherLadder + covers.oddBands.length) > 1) {
            if (!out.covers && !c.otherSystem) out.covers = covers;
            return;
          }
          // Keyed by position within its own chart, so two charts printed
          // side by side share their size columns.
          if (label) out.sizes[c.index - from] = label;
        }
      });
      // A band column beside a cup-only column lists band/cup sizes (Band 32 | Cup A/B/C).
      if (!out.covers && out.bands && out.cups) {
        const sizes = [];
        let otherLadder = 0;
        out.bands.forEach((b) => out.cups.forEach((c) => { if (!_LSC_US_CUPS.includes(c)) otherLadder += 1; else sizes.push(`${b}${c}`); }));
        out.covers = { sizes, otherLadder, oddBands: [], fromBandAndCup: true };
      }
      if (!Object.keys(out.sizes).length) continue;
      // What a row keeps: its sizes, its measurements and the band/cup sizes
      // it lists. The band and cup cells are read into `covers` above.
      delete out.cups;
      delete out.bands;
      out.segment = segments.length > 1 ? from : 0;
      rows.push(out);
    }
    cols.forEach((c) => columns.push({ index: c.index, header: c.header, role: c.role }));
  });

  if (!rows.length) return { ok: false, reason: 'no row names a size' };

  // Units: a column's own, else the table's, else read from the values'
  // size. An underbust or bust over 60 inches is centimetres; one this side
  // of 60 is inches; a column with values each way is not read.
  const unitOf = (kind) => {
    const vals = measureValues[kind];
    if (!vals.length) return null;
    const named = vals.map((v) => v.unit).filter(Boolean);
    if (named.length === vals.length && new Set(named).size === 1) return named[0];
    const max = Math.max(...vals.map((v) => v.hi));
    const min = Math.min(...vals.map((v) => v.lo));
    if (min >= _lscK.CHART_CM_FROM) return 'cm';
    if (max <= _lscK.CHART_INCHES_TO) return 'in';
    // Phase 382 (C22): values each side of 58-60 are still one unit when only
    // one is possible for a body. A plus-size inch chart's busts, 32" to 62",
    // would be a 12.6" bust in centimetres; a centimetre chart's 55 to 120
    // would be a 120" bust in inches. The column was dropped, and the note
    // blamed plausibility.
    const [possibleLo, possibleHi] = _lscK.POSSIBLE_INCHES[kind];
    if (min * _LSC_INCHES_PER_CM < possibleLo && max <= possibleHi) return 'in';
    if (max > possibleHi && min * _LSC_INCHES_PER_CM >= possibleLo) return 'cm';
    return null;
  };
  const units = { underbust: unitOf('underbust'), bust: unitOf('bust') };
  const unreadable = [];
  ['underbust', 'bust'].forEach((kind) => {
    if (measureValues[kind].length && !units[kind]) unreadable.push(kind);
  });
  // Phase 382 (C11): a value no body measures in inches, per kind (the
  // matcher's own POSSIBLE_INCHES, which refuses an adapter's chart for one).
  const impossible = { underbust: [], bust: [] };

  rows.forEach((row) => {
    ['underbust', 'bust'].forEach((kind) => {
      const m = row[kind];
      if (!m) return;
      const unit = m.unit || units[kind];
      if (!unit || unreadable.includes(kind)) { row[kind] = null; return; }
      const f = unit === 'cm' ? _LSC_INCHES_PER_CM : 1;
      const lo = Math.round(m.lo * f * 100) / 100;
      const hi = Math.round(m.hi * f * 100) / 100;
      const [min, max] = _LSC_LIMITS[kind];
      const [possibleLo, possibleHi] = _lscK.POSSIBLE_INCHES[kind];
      if (lo < possibleLo || hi > possibleHi) impossible[kind].push(lo < possibleLo ? lo : hi);
      if (lo < min || hi > max || hi - lo > _LSC_WIDEST_RANGE) { row[kind] = null; return; }
      row[kind] = { range: [lo, hi], point: m.point, unit };
    });
  });
  if (unreadable.length) notes.push(`${unreadable.join(' and ')} printed in no unit this reader can tell`);
  // Phase 376: a column whose values, in inches, mostly fall outside what a
  // body measures (src/chartMatcher.js PLAUSIBLE_INCHES) is misread (another
  // column, or the wrong unit), and none of it is read, rather than keeping
  // the few rows that happen to fall inside.
  ['underbust', 'bust'].forEach((kind) => {
    const [lo, hi] = _LSC_PLAUSIBLE[kind];
    const read = rows.map((r) => r[kind]).filter(Boolean);
    const raw = measureValues[kind].length;
    const outside = raw - read.filter((m) => m.range[0] >= lo && m.range[1] <= hi).length;
    if (raw && outside > raw / 2) {
      rows.forEach((r) => { r[kind] = null; });
      notes.push(`${kind} values mostly outside ${lo} to ${hi} inches, not read`);
    }
  });

  // Phase 382 (C11): a column read as body measurements with a row no body
  // could measure (S 34-35, M 36-37, L 99-104) is a misread, and the chart is
  // refused, as the matcher refuses an adapter's (promise 7). The row was
  // dropped and the rest used as the listing's chart.
  const misread = ['underbust', 'bust'].find((kind) => impossible[kind].length && rows.some((r) => r[kind]));
  if (misread) return { ok: false, reason: `it prints a ${misread} of ${impossible[misread][0]}, which is not a body measurement in inches` };

  const measures = ['underbust', 'bust'].filter((k) => rows.some((r) => r[k]));
  const hasCovers = rows.some((r) => r.covers && r.covers.sizes.length);
  const otherBody = columns.some((c) => c.role === 'other' && /waist|hip/i.test(c.header || ''));
  return {
    ok: true,
    rows,
    columns,
    measures,
    hasCovers,
    otherBody,
    unit: [...new Set(measures.map((k) => units[k]).filter(Boolean))].join('+') || null,
    transposed,
    segments: segments.length,
    heading: ctx.heading || null,
    source: ctx.source || null,
    notes,
  };
}

// ---------------------------------------------------------------------------
// What the chart is to this listing
// ---------------------------------------------------------------------------

var _LSC_OTHER_GARMENT = /\b(camisoles?|cami|tanks?|panty|panties|briefs?|thongs?|bikinis?|boy\s?shorts?|hipsters?|underwear|shapewear|shapers?|slips?|sleepwear|pajamas?|robes?|leggings?|pants?|shorts|tops?|tees?|t-shirts?|dress(es)?|swim\w*|socks?|hosiery|tights|jackets?|sweaters?)\b/i;

/** The other garment a chart's heading names, where it names no bra; else null. */
function _lscOtherGarment(heading) {
  const h = _lscClean(heading || '');
  if (!h || /\bbra(s|lettes?)?\b/i.test(h)) return null;
  const m = _LSC_OTHER_GARMENT.exec(h);
  return m ? m[0] : null;
}

// Phase 431: words naming a bra's cut, which a chart's heading may name.
var _LSC_BRA_STYLE = /\b(halter|strapless|racer\s?back|nursing|maternity|long\s?line|plunge|push[\s-]?up|balconette|balcony|bandeau|front[\s-]?close|minimi[sz]er)\b/gi;

/**
 * The cut a chart's heading names that the listing's own title doesn't, or
 * null ("Halter" for "US Women Halter Bra Size Chart" on a listing whose title
 * names no halter).
 */
function _lscOtherStyle(heading, title) {
  const h = _lscClean(heading || '');
  if (!h) return null;
  const t = _lscClean(title || '').toLowerCase().replace(/[\s-]+/g, '');
  const named = h.match(_LSC_BRA_STYLE) || [];
  const other = named.find((w) => !t.includes(w.toLowerCase().replace(/[\s-]+/g, '')));
  return other || null;
}

/**
 * The listing's own sizes, as keys: its letter or number options, and whether
 * it sells band/cup sizes.
 *
 * @param {{alphaGrid?:object|null, grid?:object|null}} listing
 */
function _lscListingKeys(listing) {
  const alpha = listing && listing.alphaGrid;
  const labels = (alpha && (alpha.offeredLabels || alpha.availableLabels)) || [];
  // A key two different options share names neither: LUCKMEEY sells
  // "(Small) 34A/C" and "(Small) 34D/F", and a chart row "Small" is not one
  // of them.
  const byKey = new Map();
  const shared = new Set();
  labels.forEach((label) => {
    const key = sizeKeyOfLabel(label);
    if (!key) return;
    if (byKey.has(key) && byKey.get(key) !== String(label)) shared.add(key);
    else byKey.set(key, String(label));
  });
  shared.forEach((key) => byKey.delete(key));
  const grid = listing && listing.grid;
  const sellsBandCup = !!(grid && ((grid.availableBands && grid.availableBands.length) || (grid.availablePairs && grid.availablePairs.length)));
  return { byKey, sellsBandCup, sellsLetters: byKey.size > 0 };
}

/**
 * @param {object} chart - readChartGrid()'s answer
 * @param {{alphaGrid?:object|null, grid?:object|null}} listing
 * @returns {{kind:string, reason:string, shape?:string, labelColumn?:number, matched?:string[], buckets?:object[]}}
 */
function classifyListingChart(chart, listing) {
  if (!chart || !chart.ok) return { kind: 'unreadable', reason: (chart && chart.reason) || 'not read' };
  // A brand's size guide printed on the page is often a chart per garment:
  // Kohl's prints Vanity Fair's whole guide on a Vanity Fair bra, and its
  // "Women's Camisoles" chart (S to 3XL by bust) is the camisoles', not this
  // bra's. A chart whose own heading names another garment, and no bra, is
  // not this listing's.
  const garment = _lscOtherGarment(chart.heading);
  if (garment) return { kind: 'not-this-listing', reason: `its heading names another garment ("${chart.heading}")` };
  const { byKey, sellsBandCup, sellsLetters } = _lscListingKeys(listing);
  const braData = chart.measures.length || chart.hasCovers;
  if (!braData) {
    const conversion = chart.rows.filter((r) => Object.keys(r.sizes).length >= 2).length >= chart.rows.length / 2;
    if (conversion) return { kind: 'conversion', reason: 'a conversion between size systems, with no measurements' };
    return { kind: 'not-a-bra-chart', reason: chart.otherBody ? 'waist and hip measurements, not bust or underbust' : 'no bust, underbust or band/cup column' };
  }

  // The size column that names the listing's own sizes.
  const sizeColumns = [...new Set(chart.rows.flatMap((r) => Object.keys(r.sizes).map(Number)))];
  let best = null;
  sizeColumns.forEach((col) => {
    const keys = [...new Set(chart.rows.map((r) => r.sizes[col] && r.sizes[col].key).filter(Boolean))];
    const matched = keys.filter((k) => byKey.has(k));
    const systems = chart.rows.map((r) => r.sizes[col] && r.sizes[col].system).filter(Boolean);
    const bandCup = systems.filter((s) => s === 'band_cup').length > systems.length / 2;
    const entry = { col, keys, matched, bandCup };
    if (!best || matched.length > best.matched.length) best = entry;
  });
  if (!best) return { kind: 'unreadable', reason: 'no size column' };

  // A band/cup chart with measurements: the "+4" style rival method.
  const bandCupColumns = sizeColumns.filter((col) => {
    const systems = chart.rows.map((r) => r.sizes[col] && r.sizes[col].system).filter(Boolean);
    return systems.filter((s) => s === 'band_cup').length > systems.length / 2;
  });

  const enough = best.matched.length >= 2 && best.matched.length >= Math.ceil(byKey.size / 2);
  if (!sellsLetters || !enough || best.bandCup) {
    if (bandCupColumns.length && chart.measures.length) {
      return { kind: 'competing', reason: 'maps measurements to band/cup sizes; Measured\'s own size stays the answer', labelColumn: bandCupColumns[0] };
    }
    if (bandCupColumns.length && !chart.measures.length) {
      return { kind: 'conversion', reason: 'band/cup sizes to other sizes, with no measurements' };
    }
    if (!sellsLetters) {
      return { kind: 'not-this-listing', reason: sellsBandCup ? 'a letter chart on a listing sold in band/cup sizes' : 'the listing\'s own sizes were not read' };
    }
    return { kind: 'not-this-listing', reason: `names ${best.matched.length} of the listing's ${byKey.size} sizes` };
  }

  // A translation: this listing's own sizes, by measurement or by band/cup size.
  const col = best.col;
  const labelFor = (row) => byKey.get(row.sizes[col].key) || row.sizes[col].text;
  const sized = chart.rows.filter((r) => r.sizes[col]);
  const measured = sized.filter((r) => r.underbust || r.bust);
  const listed = sized.filter((r) => r.covers && r.covers.sizes.length);
  const why = measuresNotUsable(chart, measured, labelFor);
  const useMeasures = measured.length >= 2 && !why;
  const buckets = [];
  if (useMeasures) {
    measured.forEach((row) => {
      const ranges = {};
      if (row.underbust) ranges.underbust = row.underbust.range;
      if (row.bust) ranges.bust = row.bust.range;
      buckets.push({ label: labelFor(row), ranges, unit: 'in' });
    });
  } else {
    // A list naming odd bands ("31A 32B 33A 34B", Champion's) is not band/cup
    // sizes as this project reads them; its even entries are not read alone.
    if (sized.some((r) => r.covers && r.covers.oddBands.length)) {
      return { kind: 'unreadable', reason: `${why ? `${why}; and ` : ''}its band/cup lists name odd bands (31A, 33A), which are not band sizes` };
    }
    const byLabel = new Map();
    listed.forEach((row) => {
      const label = labelFor(row);
      if (!byLabel.has(label)) byLabel.set(label, []);
      row.covers.sizes.forEach((size) => { if (!byLabel.get(label).includes(size)) byLabel.get(label).push(size); });
    });
    byLabel.forEach((pairs, label) => buckets.push({ label, pairs }));
  }
  if (buckets.length < 2) {
    return {
      kind: 'unreadable',
      reason: why ? `${why}, and it lists no band/cup sizes for two or more of them`
        : (measured.length >= 2 ? 'fewer than two sizes with a measurement' : 'fewer than two sizes with band/cup sizes this project reads in US letters'),
    };
  }
  const leftOut = useMeasures ? 0 : listed.reduce((n, r) => n + r.covers.otherLadder, 0);
  // Phase 431 (the contradiction paths Phase 430 couldn't cap): a chart placing
  // her by its measurements that also lists the band/cup sizes each size fits
  // (Avidlove's "Size | Bust (inches) | Cup" on Target) keeps those lists, so
  // the popup can see where the two place her differently (decideAnswer.js
  // listingContradiction()). Never used to answer.
  let alsoLists = null;
  if (useMeasures && listed.length >= 2 && !sized.some((r) => r.covers && r.covers.oddBands.length)) {
    const byLabel = new Map();
    listed.forEach((row) => {
      const label = labelFor(row);
      if (!byLabel.has(label)) byLabel.set(label, []);
      row.covers.sizes.forEach((size) => { if (!byLabel.get(label).includes(size)) byLabel.get(label).push(size); });
    });
    alsoLists = [...byLabel.entries()].map(([label, pairs]) => ({ label, pairs }));
    if (alsoLists.length < 2) alsoLists = null;
  }
  return {
    ...(alsoLists ? { alsoLists } : {}),
    kind: 'translation',
    shape: useMeasures ? 'measurements' : 'band/cup sizes',
    reason: `maps ${useMeasures ? chart.measures.join(' and ') : 'band/cup sizes'} to ${best.matched.length} of the listing's ${byKey.size} own sizes`
      + (why ? ` (its measurements are not used: ${why})` : '')
      + (leftOut ? ` (${leftOut} band/cup sizes in E, F or other letters whose ladder it does not name are left out)` : ''),
    labelColumn: col,
    matched: best.matched,
    buckets,
  };
}

/** Whether two rows' printed measurements place the same body: on every dimension both print, overlapping by at least half the narrower range. */
function _lscSamePlace(a, b) {
  const dims = ['underbust', 'bust'].filter((k) => a[k] && b[k]);
  if (!dims.length) return false;
  return dims.every((k) => {
    const [a0, a1] = a[k].range;
    const [b0, b1] = b[k].range;
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    const narrower = Math.min(a1 - a0, b1 - b0);
    return narrower === 0 ? overlap >= 0 : overlap >= narrower / 2;
  });
}

/**
 * Why a translation chart's measurements are not what places her, or null
 * when they are. Two real reasons, both read on Amazon (Phase 369's sample):
 *
 *   - They measure the garment, not the body. Comper's popover prints an S at
 *     bust 26" and underbust 24" beside the band/cup sizes it fits, 30A to
 *     32B: no 30A body has a 24" underbust. Said by the heading ("product
 *     measurement", "garment", "laid flat"), or by underbusts sitting further
 *     from the bands the same rows list than any band rule this project has
 *     seen places them: a band more than 6" above the underbust, or more than
 *     3" below it. The "+4" and "+5" rules stay inside that.
 *   - They do not decide the size. TOSHOW prints one row per band/cup size, so
 *     the same underbust 29-31" is an S at A and B and an M at C: the letter
 *     depends on the cup, which the row's band/cup size says and the
 *     measurement does not. Where two different sizes print the same
 *     measurements and the chart lists band/cup sizes, those are read.
 */
function measuresNotUsable(chart, measured, labelFor) {
  if (measured.length < 2) return null;
  if (/product\s*measure|garment|laid\s*flat|\bflat\b|item\s*measure/i.test(chart.heading || '')) {
    return 'its heading says it measures the garment, not the body';
  }
  const checks = measured.filter((r) => r.underbust && r.covers && r.covers.sizes.length);
  if (checks.length) {
    const far = checks.filter((r) => {
      const bands = r.covers.sizes.map((size) => parseInt(size, 10));
      const band = bands.reduce((a, b) => a + b, 0) / bands.length;
      const underbust = (r.underbust.range[0] + r.underbust.range[1]) / 2;
      return band - underbust > 6 || band - underbust < -3;
    });
    if (far.length > checks.length / 2) return 'its underbusts sit far from the bands the same rows list, so they measure the garment, not the body';
  }
  const listsSizes = measured.filter((r) => r.covers && r.covers.sizes.length).length >= 2;
  // Through the chart, not at one seam: a single overlapping pair (LetsJoli's
  // 2XL and 3XL) is two sizes that both reach her, which chartMatcher.js
  // already rates as the uncertain match it is.
  const clashing = new Set();
  measured.forEach((a, i) => measured.slice(i + 1).forEach((b) => {
    if (labelFor(a) !== labelFor(b) && _lscSamePlace(a, b)) { clashing.add(a); clashing.add(b); }
  }));
  if (clashing.size > measured.length / 3 && listsSizes) return 'the same measurements are printed under different sizes, so the size depends on the band/cup size each row lists';
  return null;
}

function _lscSameBuckets(a, b) {
  if (a.length !== b.length) return false;
  const near = (x, y) => Math.abs(x - y) <= 0.5;
  return a.every((bucket, i) => {
    const other = b[i];
    if (!other || other.label !== bucket.label) return false;
    if (bucket.pairs || other.pairs) return JSON.stringify(bucket.pairs || []) === JSON.stringify(other.pairs || []);
    return ['underbust', 'bust'].every((k) => {
      const x = bucket.ranges[k];
      const y = other.ranges[k];
      if (!x || !y) return !x && !y;
      return near(x[0], y[0]) && near(x[1], y[1]);
    });
  });
}

/**
 * The page's charts, each read and classified, and the one translation chart
 * among them, or none.
 *
 * @param {Array<{grid:string[][], heading?:string, source?:string, listingOwn?:boolean}>} tables
 *   `listingOwn`: a chart the page itself ties to this listing (Amazon's "Size
 *   Chart" popover), which wins over another chart that disagrees with it.
 * @param {{alphaGrid?:object|null, grid?:object|null}} listing
 * @returns {{buckets:(object[]|null), used:(number|null), records:object[]}}
 */
function chooseListingChart(tables, listing) {
  const records = [];
  const translations = [];
  (tables || []).forEach((table, i) => {
    const chart = table.chart || readChartGrid(table.grid, { heading: table.heading, source: table.source, unit: table.unit });
    const verdict = classifyListingChart(chart, listing);
    const record = {
      index: i,
      source: table.source || null,
      heading: table.heading || null,
      kind: verdict.kind,
      reason: verdict.reason,
      shape: verdict.shape || null,
      rows: chart && chart.ok ? chart.rows.length : 0,
      measures: chart && chart.ok ? chart.measures : [],
      unit: chart && chart.ok ? chart.unit : null,
    };
    records.push(record);
    if (verdict.kind === 'translation') translations.push({ index: i, buckets: verdict.buckets, own: !!table.listingOwn, matched: verdict.matched.length, alsoLists: verdict.alsoLists || null });
  });
  if (!translations.length) return { buckets: null, used: null, records };

  // Charts that agree (an inch tab and a centimetre tab, a desktop and a
  // mobile copy) are one chart.
  const distinct = [];
  translations.forEach((t) => {
    if (!distinct.some((d) => _lscSameBuckets(d.buckets, t.buckets))) distinct.push(t);
  });
  // Phase 431: of charts that disagree, one whose heading names a cut this
  // listing's own title doesn't is that other style's chart, not this one's.
  // Comper's Amazon popover prints "US Regular" and "US Women Halter Bra Size
  // Chart" for one listing of several back styles, none of them a halter.
  let candidates = distinct;
  if (distinct.length > 1 && listing && listing.title) {
    const ours = distinct.filter((d) => !_lscOtherStyle(tables[d.index].heading || (records[d.index] && records[d.index].heading), listing.title));
    if (ours.length && ours.length < distinct.length) {
      distinct.filter((d) => !ours.includes(d)).forEach((d) => {
        records[d.index].note = `its heading names another style ("${_lscOtherStyle(records[d.index].heading, listing.title)}"), which this listing's title doesn't`;
      });
      candidates = ours;
    }
  }
  let chosen = null;
  if (candidates.length === 1) chosen = candidates[0];
  else {
    const own = candidates.filter((d) => d.own);
    if (own.length === 1) chosen = own[0];
  }
  if (!chosen) {
    records.forEach((r) => { if (r.kind === 'translation') r.note = 'several charts on this page disagree, and none is tied to this listing, so none is used'; });
    return { buckets: null, used: null, records };
  }
  records[chosen.index].used = true;
  // Phase 431: the charts the one tied to this listing won over (they disagree
  // with it, and none names another style), kept for the popup to compare.
  const overruled = candidates.filter((d) => d !== chosen).map((d) => d.buckets);
  return {
    buckets: chosen.buckets, used: chosen.index, records,
    ...(overruled.length ? { overruled } : {}),
    ...(chosen.alsoLists ? { alsoLists: chosen.alsoLists } : {}),
  };
}

/**
 * A table's rows as cell text, with every spanned cell repeated across the
 * rows and columns it spans (a merged "Under Bust 27-28" beside four bust
 * rows is the underbust of all four).
 *
 * @param {Array<Array<{text:string, rowspan?:number, colspan?:number}>>} rows
 * @returns {string[][]}
 */
function expandSpans(rows) {
  const out = [];
  (rows || []).forEach((row, r) => {
    if (!out[r]) out[r] = [];
    let c = 0;
    (row || []).forEach((cell) => {
      while (out[r][c] !== undefined) c += 1;
      const rs = Math.max(1, Math.min(50, Number(cell.rowspan) || 1));
      const cs = Math.max(1, Math.min(20, Number(cell.colspan) || 1));
      for (let dr = 0; dr < rs; dr += 1) {
        if (!out[r + dr]) out[r + dr] = [];
        for (let dc = 0; dc < cs; dc += 1) out[r + dr][c + dc] = cell.text == null ? '' : String(cell.text);
      }
      c += cs;
    });
  });
  return out.map((row) => Array.from(row || [], (x) => (x === undefined ? '' : x)));
}

// ---------------------------------------------------------------------------
// Phase 523 (UX-7, A): a swim or underwear listing's own chart
// ---------------------------------------------------------------------------

// The measurements a swim or underwear chart is read by, and the rows they may print, in inches (a waist of 18 to 70, hips
// of 24 to 80; bust and underbust as the bra reader's own limits). Read only for a swim or underwear listing, with the
// swimUnderwear flag on (content.js readGarmentPageCharts()); nothing here is asked on a bra listing.
var _LSCG_LIMITS = { waist: [18, 70], hips: [24, 80], bust: _LSC_LIMITS.bust, underbust: _LSC_LIMITS.underbust };
var _LSCG_MEASURES = ['waist', 'hips', 'bust', 'underbust'];

/** What a swim or underwear chart's header cell names: a measurement it is read by, a size, another measurement, or null. */
function _lscgRole(text) {
  const h = _lscClean(text).toLowerCase();
  if (!h) return null;
  if (_LSC_UNDERBUST.test(h)) return 'underbust';
  if (/\bwaist/.test(h) && !/high|low|rise|length|to\s/.test(h)) return 'waist';
  if (/\bhips?\b|\bseat\b/.test(h)) return 'hips';
  if (/\bbust\b|\bchest\b/.test(h)) return 'bust';
  if (_LSC_OTHER_BODY.test(h)) return 'other';
  if (_LSC_SIZE.test(h)) return 'size';
  // Phase 540 (C1): a column headed "Equivalent" holds the brand's own size numbers (Simone Perele's 1 to 8, beside its
  // panty letters): a size column. The swim and underwear reader only; the bra reader's headers are unchanged.
  if (/^equivalents?$/.test(h)) return 'size';
  return null;
}

/**
 * Phase 540 (C1): a cell printing one value, or one range, in inches and then the same in centimeters with only a space
 * between ("31\" 79cm", "31-32\" 79-81 cm"): its inch half ("31\"", "31-32\""), else null.
 */
var _LSCG_TWO_UNIT_CELL = /^(\d{1,3}(?:\.\d+)?(?:\s*-\s*\d{1,3}(?:\.\d+)?)?)\s*(?:"|in\b\.?|inch(?:es)?)\s+\d{1,3}(?:\.\d+)?(?:\s*-\s*\d{1,3}(?:\.\d+)?)?\s*cm\.?$/i;
function _lscgTwoUnitCell(text) {
  const m = _LSCG_TWO_UNIT_CELL.exec(_lscClean(text));
  return m ? `${m[1]}"` : null;
}

/** The header row (or, transposed, column) of a swim or underwear chart: a size and at least one measurement it is read by. */
function _lscgHeaderAt(grid) {
  const limit = Math.min(grid.length, 4);
  for (let i = 0; i < limit; i += 1) {
    const roles = grid[i].map(_lscgRole);
    if (roles.some((r) => _LSCG_MEASURES.includes(r)) && (roles.includes('size') || !roles[0])) return i;
  }
  return -1;
}

// Phase 530 (the coordinator's brief PHASE_NEXT_SU_CHART_READER.md, form 3): a measure the chart's own words name where its
// header doesn't. A cell naming its measures ("Bust: 33 Waist: 27 Seat: 36.5 Thigh: 21.5", Cotton On's, read live
// 2026-11-29), or a caption naming the one measure a column holds ("Hip measurement").
var _LSCG_NAMED_MEASURE = /\b(bust|chest|waist|hips?|seat)\s*:?\s*(\d{1,3}(?:\.\d+)?(?:\s*(?:-|to)\s*\d{1,3}(?:\.\d+)?)?)/gi;

/** Each measurement a cell names, with its value as printed: {waist:'27', hips:'36.5'}. */
function _lscgNamedIn(cell) {
  const out = {};
  const re = new RegExp(_LSCG_NAMED_MEASURE.source, 'gi');
  let m;
  while ((m = re.exec(_lscClean(cell))) !== null) {
    const role = _lscgRole(m[1]);
    if ((role === 'waist' || role === 'hips' || role === 'bust') && !out[role]) out[role] = m[2];
  }
  return out;
}

/**
 * A grid whose header row names a column by its unit alone ("IN", "CM") and whose every cell below names the measures it
 * holds, with that column made one column per measure every one of its cells names, headed by that measure and the
 * unit. A column a cell of which names none is left as it is (its chart is then skipped, as before).
 */
function _lscgExpandNamedCells(rows) {
  if (rows.length < 3) return rows;
  let out = rows;
  const width = Math.max(...rows.map((r) => r.length));
  for (let c = width - 1; c >= 0; c -= 1) {
    const head = rows[0][c] || '';
    if (_LSCG_MEASURES.includes(_lscgRole(head))) continue;
    const named = rows.slice(1).map((r) => _lscgNamedIn(r[c] || ''));
    const roles = ['waist', 'hips', 'bust'].filter((role) => named.every((n) => n[role]));
    if (!roles.length) continue;
    const unit = _lscUnitIn(head);
    out = out.map((r, i) => [...r.slice(0, c), ...roles.map((role) => (i === 0 ? `${role}${unit ? ` (${unit})` : ''}` : named[i - 1][role])), ...r.slice(c + 1)]);
  }
  return out;
}

/** The one measurement a chart's caption names ("Hip measurement (inches)"), or null where it names none or several. */
function _lscgCaptionRole(heading) {
  const words = _lscClean(heading).toLowerCase();
  if (!words) return null;
  const roles = new Set();
  if (_LSC_UNDERBUST.test(words)) roles.add('underbust');
  if (/\bwaist/.test(words)) roles.add('waist');
  if (/\bhips?\b|\bseat\b/.test(words)) roles.add('hips');
  if (/\bbust\b|\bchest\b/.test(words) && !_LSC_UNDERBUST.test(words)) roles.add('bust');
  return roles.size === 1 ? [...roles][0] : null;
}

/**
 * Phase 530 (form 4): the unit a chart printing none can only be, as Fix E's rule records one (`unit_inferred`,
 * Phase 521, F2.18): inches only where every value is one size's measure in inches and some can't be in centimeters,
 * centimeters only the other way round; else none.
 */
function _lscgOnlyUnit(cells, roles) {
  let inches = true;
  let cms = true;
  let any = false;
  cells.forEach((row) => row.forEach((m, k) => {
    if (!m) return;
    any = true;
    const [min, max] = _LSCG_LIMITS[roles[k]];
    if (m.lo < min || m.hi > max) inches = false;
    if (m.lo * _LSC_INCHES_PER_CM < min || m.hi * _LSC_INCHES_PER_CM > max) cms = false;
  }));
  if (!any || inches === cms) return null;
  return inches ? 'in' : 'cm';
}

/** A size cell printing a letter and its numbers ("M / 8 - 10", Araks's, read live 2026-11-29): its two parts, else null. */
function _lscgTwoSystems(cell) {
  const m = /^(.+?)\s+\/\s+(.+)$/.exec(_lscClean(cell));
  if (!m) return null;
  const letters = (s) => /[a-z]/i.test(s) && !/\d/.test(s);
  const numbers = (s) => /\d/.test(s) && !/[a-z]/i.test(s);
  return (letters(m[1]) && numbers(m[2])) || (numbers(m[1]) && letters(m[2])) ? [m[1], m[2]] : null;
}

/**
 * Phase 523 (UX-7, A; Dan's decision of 2026-11-26): one size-chart grid on a swim or underwear listing, read: each row's
 * size labels (as printed, a cell per size column, for the card to match against the listing's own labels) and its waist,
 * hips, bust and underbust, in the unit the grid prints (`<measurement>_in` or `_cm`, [lo, hi], the recorded charts' own
 * shape, the swim and underwear charts on file). Headers across the top or down the side; a grid with no unit of its own takes the one its
 * header, its context (`ctx.unit`, the page's own "in" or "cm" mark) or its numbers make certain, else it is not read.
 * Pure: content.js hands it the grid as text. Never a picture, never a click.
 *
 * @param {string[][]} grid - the grid's cell text, spans repeated (expandSpans())
 * @param {{unit?:('in'|'cm'), heading?:string}} [ctx]
 * @returns {{ok:true, rows:object[], measurements:string[], unit:string, transposed:boolean}|{ok:false, reason:string}}
 */
function readGarmentChartGrid(grid, ctx) {
  const context = ctx || {};
  // Phase 530 (form 3): a column whose cells name their measures is read as those measures.
  const rowsIn = _lscgExpandNamedCells((grid || []).map((r) => (r || []).map((c) => _lscClean(c))).filter((r) => r.some((c) => c)));
  if (rowsIn.length < 2) return { ok: false, reason: 'fewer than two rows' };
  let table = rowsIn;
  let at = _lscgHeaderAt(table);
  let transposed = false;
  if (at === -1) {
    const flipped = _lscTranspose(rowsIn).filter((r) => r.some((c) => c));
    const flippedAt = _lscgHeaderAt(flipped);
    if (flippedAt !== -1) { table = flipped; at = flippedAt; transposed = true; }
  }
  // Phase 530 (form 3): a header naming a size and one column it doesn't name, the chart's caption naming the one
  // measure that column holds: that measure. Its values are still read as one size's measure, or the chart is not read.
  let captioned = null;
  const captionRole = at === -1 ? _lscgCaptionRole(context.heading) : null;
  if (captionRole) {
    const first = rowsIn[0].map(_lscgRole);
    const sizeAt = first.indexOf('size') !== -1 ? first.indexOf('size') : (!first[0] ? 0 : -1);
    const unnamed = first.map((r, i) => (r === null && i !== sizeAt ? i : -1)).filter((i) => i >= 0);
    if (sizeAt !== -1 && unnamed.length === 1 && !first.some((r) => _LSCG_MEASURES.includes(r))) { at = 0; captioned = { col: unnamed[0], role: captionRole }; }
  }
  if (at === -1) return { ok: false, reason: 'no header naming a size and a waist, hips or bust' };
  const header = table[at];
  const roles = header.map(_lscgRole);
  if (captioned) roles[captioned.col] = captioned.role;
  // A first column with no header of its own holds the sizes: where no column is headed as one, and (Phase 530, form 2)
  // beside one that is, where it prints letters (Montelle's and Pepper's, read live 2026-11-29: the letters the listing
  // sells beside a "DRESS SIZE" or "PANT SIZE" column).
  const firstPrintsLetters = table.slice(at + 1).filter((r) => r[0]).length >= 2
    && table.slice(at + 1).every((r) => !r[0] || (/[a-z]/i.test(r[0]) && !_lscReadMeasure(r[0])));
  if (!roles[0] && (!roles.includes('size') || firstPrintsLetters)) roles[0] = 'size';
  const sizeCols = roles.map((r, i) => (r === 'size' ? i : -1)).filter((i) => i >= 0);
  const measureCols = roles.map((r, i) => (_LSCG_MEASURES.includes(r) ? i : -1)).filter((i) => i >= 0);
  // One column per measurement: a second column naming the same one (a grid printing inches beside centimeters) is read
  // only through the unit its header names.
  const body = table.slice(at + 1).filter((r) => sizeCols.some((c) => r[c]));
  if (body.length < 2) return { ok: false, reason: 'fewer than two sizes' };
  const headerUnit = (i) => _lscUnitIn(header[i]);
  // Phase 540 (the coordinator's brief SU_STAGE2C_AND_WORDS.md, C1): a measure column whose every cell prints its value in
  // inches and then in centimeters, side by side with no mark between them (Bluebella's, `31" 79cm`), is read through its
  // inch half, as a cell splitting the two with a slash or brackets already is (_lscReadMeasure()).
  const twoUnitCols = new Set(measureCols.filter((c) => body.filter((r) => r[c]).length >= 2 && body.every((r) => !r[c] || _lscgTwoUnitCell(r[c]))));
  const values = [];
  const cells = body.map((r) => measureCols.map((c) => {
    const m = _lscReadMeasure(twoUnitCols.has(c) && r[c] ? _lscgTwoUnitCell(r[c]) : (r[c] || ''));
    if (m) values.push(m);
    return m;
  }));
  // The grid's unit: its own header's or cells', the page's mark, else (Phase 530, form 4) the only unit its numbers can
  // be, marked inferred (`unitInferred`: Good Match at most, Fix E's rule, as a recorded chart's `unit_inferred`).
  // A unit printed over its sizes (Kiki's corner, "IN" and "CM", read live 2026-11-28) is printed too.
  // So is one printed in a measure's column on a row naming no size between its header and its sizes (Commando's, each
  // measure's row printing "Inches" and then "Centimeters" in a cell of its own, read down the side).
  const unitRows = table.slice(at + 1).filter((r) => !sizeCols.some((c) => r[c]));
  const ownRowUnits = unitRows.flatMap((r) => measureCols.map((c) => (r[c] && !_lscReadMeasure(r[c]) ? _lscUnitIn(r[c]) : null)));
  const marked = measureCols.map(headerUnit).concat(values.map((v) => v.unit), ownRowUnits).filter(Boolean);
  const overSizes = sizeCols.map(headerUnit).filter(Boolean);
  if (!marked.length && new Set(overSizes).size === 1) marked.push(overSizes[0]);
  let unit = null;
  let unitInferred = false;
  if (new Set(marked).size === 1) unit = marked[0];
  else if (marked.length) return { ok: false, reason: 'prints inches and centimeters in one column set' };
  else if (context.unit === 'in' || context.unit === 'cm') unit = context.unit;
  else {
    unit = _lscgOnlyUnit(cells, measureCols.map((c) => roles[c]));
    unitInferred = !!unit;
  }
  if (!unit) return { ok: false, reason: 'its unit is not printed and its numbers could be either' };
  const toIn = unit === 'cm' ? _LSC_INCHES_PER_CM : 1;
  // Phase 530 (form 2): a size column whose every cell prints a letter and its numbers ("M / 8 - 10") is read as both,
  // each part a label of its row (the chart's own row naming the size in each system, RULEBOOK 512.6 (2)).
  const twoSystems = sizeCols.filter((c) => body.every((r) => _lscgTwoSystems(r[c] || '')));
  const rows = [];
  for (let r = 0; r < body.length; r += 1) {
    const out = { labels: sizeCols.map((c) => body[r][c] || '').concat(...twoSystems.map((c) => _lscgTwoSystems(body[r][c]))) };
    let any = false;
    for (let k = 0; k < measureCols.length; k += 1) {
      const m = cells[r][k];
      const role = roles[measureCols[k]];
      if (!m || out[`${role}_${unit}`]) continue;
      const [lo, hi] = [m.lo * toIn, m.hi * toIn];
      const [min, max] = _LSCG_LIMITS[role];
      if (lo < min || hi > max || hi - lo > _LSC_WIDEST_RANGE) return { ok: false, reason: `a ${role} of ${m.lo} to ${m.hi} ${unit} is not one size's ${role}` };
      out[`${role}_${unit}`] = [m.lo, m.hi];
      any = true;
    }
    if (any) rows.push(out);
  }
  const measurements = _LSCG_MEASURES.filter((m) => rows.filter((r) => r[`${m}_${unit}`]).length >= 2);
  if (rows.length < 2 || !measurements.length) return { ok: false, reason: 'fewer than two sizes with a waist, hips or bust' };
  return { ok: true, rows, measurements, unit, unitInferred, transposed, sizeColumns: sizeCols.length + twoSystems.length * 2, heading: context.heading || null };
}

/**
 * Phase 531 (the store sweep's Stage 2a, its cause 9; the coordinator's answer 4 at ANSWERS_526_STAGE1.md): what the size
 * charts a page carries print, as one key (content.js readGarmentPageCharts()'s entries). A chart the shopper's own tap
 * shows (a size guide already in the page, opened) keeps the key: what it prints is what the card read. A chart that
 * appears only once she opens the guide (Halara's, Pact's, Calvin Klein's underwear: 12 of the 99 listings the sweep froze with their guide open)
 * changes it, and the page tells the card (content.js watchForPageChange()). Order and visibility don't count.
 *
 * @param {Array<{chart:object}>} entries
 * @returns {string}
 */
function garmentChartsKey(entries) {
  return (Array.isArray(entries) ? entries : [])
    .map((e) => JSON.stringify(e && e.chart ? e.chart : null))
    .sort()
    .join('\n');
}

/** A class name's unit words, as the last part of a token: inches or centimetres. */
var PAGE_CHART_UNIT_WORDS = { in: 'in', inch: 'in', inches: 'in', imperial: 'in', cm: 'cm', centimeter: 'cm', centimeters: 'cm',
  centimetre: 'cm', centimetres: 'cm', metric: 'cm' };
/** The words about sizes a unit may follow in a token ("length-in", "toggle-inch", "size-label-cm", "m-tab-content--in"). */
var PAGE_CHART_UNIT_LEADS = /^(length|lengths|size|sizes|sizing|label|panel|tab|tabs|content|chart|charts|table|unit|units|toggle|show|switch|measure|measures|measurement|measurements|sc|guide|conversion|selector|btn|button|option|in)$/;

/**
 * Phase 534 (the review of PRE_FINAL_BUILD.md, Part 5, B3): the unit a page marks a size chart's section in, from its
 * class name, or null. A whole unit word counts ("inch", "cm", "metric", "imperial"), and a unit after a word about
 * sizes ("length-in", "toggle-inch", "size-label-cm", "m-tab-content--in", "sc-content-header-in-cm"). A bare "in" never
 * does (Bootstrap's "fade in"), nor a unit after any other word: "fade-in", "slide-in", "zoom-in", "sign-in", "opt-in",
 * "new-in", and a flag icon's country, "flag-icon-in" (India) and "flag-icon-cm" (Cameroon). Centimetres first where
 * both are named, as content.js read it before.
 *
 * @param {string} className - an element's class attribute (an SVG's animated className is not a string: no unit)
 * @returns {('in'|'cm'|null)}
 */
function pageChartUnitOfClass(className) {
  if (typeof className !== 'string' || !className) return null;
  const units = className.toLowerCase().split(/\s+/).map((token) => {
    const parts = token.split(/[-_]+/).filter(Boolean);
    const unit = parts.length ? PAGE_CHART_UNIT_WORDS[parts[parts.length - 1]] : null;
    if (!unit) return null;
    if (parts.length === 1) return parts[0] === 'in' ? null : unit;
    return PAGE_CHART_UNIT_LEADS.test(parts[parts.length - 2]) ? unit : null;
  });
  if (units.includes('cm')) return 'cm';
  if (units.includes('in')) return 'in';
  return null;
}

/**
 * Phase 540 (the coordinator's brief SU_STAGE2C_AND_WORDS.md, Part B; the review's B1 and D2): the multi-brand stores whose
 * size guide on a listing's page is the store's own (a department or off-price store's guide, generic or its copy of a
 * brand's chart), never the brand's own chart on its own site nor this listing's own. A swim or underwear chart read there
 * rates Good Match at most, as a recorded retailer's copy does (the engine's chartEvidence()). Not here: Amazon and
 * Walmart, whose chart is set per listing by its seller, and Target, whose size chart is the item's own (Phase 431).
 */
var STORE_SIZE_GUIDE_HOSTS = ['kohls.com', 'jcpenney.com', 'macys.com', 'nordstrom.com', 'nordstromrack.com', 'tjmaxx.tjx.com',
  'marshalls.com', 'sierra.com', 'barenecessities.com', 'breastfeedingsupply.com'];

/** Whether a page on this host shows the store's own size guide (Phase 540): the host or a subdomain of one listed. */
function isStoreSizeGuideHost(host) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  return STORE_SIZE_GUIDE_HOSTS.some((s) => h === s || h.endsWith(`.${s}`));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isStoreSizeGuideHost,
    STORE_SIZE_GUIDE_HOSTS,
    garmentChartsKey,
    pageChartUnitOfClass,
    readGarmentChartGrid,
    readChartGrid,
    classifyListingChart,
    chooseListingChart,
    expandSpans,
    sizeKeyOfLabel,
    _lscReadMeasure,
    _lscReadCovers,
    _lscHeaderRole,
  };
}
