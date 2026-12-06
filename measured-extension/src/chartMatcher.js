/**
 * Measured — real per-listing size-chart matching and confidence
 *
 * This module answers a question the rest of the pipeline has never
 * been able to answer: given a REAL chart read off THIS specific
 * listing (Fix 3's readListingSizeChart(), per-adapter), which bucket
 * do this user's measurements actually fall into, and how confident
 * should that match be?
 *
 * Governing principle (the reason this module exists at all): this
 * extension's whole purpose is to absorb the fact that every retailer
 * formats sizing differently — some measure only underbust, some only
 * publish S/M/L against a couple of band+cup combos — and still give a
 * confident answer. A retailer that only measures one dimension is not
 * automatically less trustworthy than one that measures two; it's only
 * less trustworthy when the actual match is uncertain for a REAL reason:
 * the measurement sits near a bucket boundary, the bucket itself is
 * unusually wide, the chart couldn't be read cleanly, or the chart
 * itself is ambiguous about which bucket applies. Fewer dimensions is
 * NOT on that list.
 *
 * That principle used to be implemented as a bonus: two agreeing
 * dimensions added to the score, and a single clean dimension was left
 * alone. A bonus is still a thumb on the scale, though, and it meant
 * two listings with a shopper equally well positioned in both could
 * land on different tiers purely because one retailer published a
 * second column. So dimensionality left the score entirely and became
 * its own signal, chartQualityFor() below. How much the listing
 * published is worth saying out loud; it is not part of how well the
 * size fits.
 *
 * Two real chart shapes are supported, because the two real retailers
 * this phase targets use genuinely different formats:
 *
 *   - `ranges` buckets — a retailer publishes direct numeric
 *     measurement ranges per size (e.g. "S: 32-33 in underbust").
 *     Position is literally how centered the raw measurement is
 *     within the range (1 = dead center, 0 = right at an edge).
 *
 *   - `pairs` buckets — a retailer instead lists specific band+cup
 *     combinations under each label (Old Navy's real format: "S = 32C,
 *     34B, 36A"). There's no continuous range to be "centered" in, but
 *     there IS a natural position signal: this user's own computed
 *     {band,cup} being LITERALLY one of the listed pairs is a strong,
 *     centered match; only a sister size (same volume, different
 *     band/cup) being listed is a weaker, boundary-adjacent match.
 *
 * Pure and Node-testable — no DOM, no chrome.* APIs, no dependency on
 * any other module (measurements/pairs are handed in already computed).
 */

// Phase 380: the values are in src/sizingConstants.js, loaded before this file.
const _cmK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
const WIDE_RANGE_INCHES = _cmK.WIDE_RANGE_INCHES;

/**
 * Phase 382 (C18): a position or score, to within the tolerance, so a cut-off
 * compares it as the number it stands for. 33.1" in a 32-34" range is 0.9, Best
 * Match; floating point made it 0.8999999999999986, Strong Match, and 32.1" in
 * 30.5-32.5" 0.3999999999999986, Limited Data where 0.4 is Possible Match.
 *
 * @param {number} value
 * @returns {number}
 */
function _cmSettle(value) {
  const scale = Math.round(1 / _cmK.SCORE_TOLERANCE);
  return Math.round(value * scale) / scale;
}

/**
 * @param {number} value
 * @param {[number, number]} range
 * @returns {number|null} 1 = dead center, 0 = at an edge, null = outside the range entirely
 */
function _rangePosition(value, range) {
  const [min, max] = range;
  if (typeof value !== 'number' || value < min || value > max) return null;
  const halfWidth = (max - min) / 2;
  if (halfWidth === 0) return 1; // a degenerate single-point range
  const mid = (min + max) / 2;
  return _cmSettle(1 - Math.abs(value - mid) / halfWidth);
}

// Phase 23: how far outside a real chart gap this project is willing to
// reach. Adjacent sizes on a sparse chart are typically 1.5"-2.5" apart,
// so 1.5" covers landing in a gap between two neighbouring sizes without
// ever reaching a size that isn't genuinely adjacent. Someone measuring
// well off the end of a chart still gets an honest "no match".
const NEAR_MISS_TOLERANCE_INCHES = _cmK.NEAR_MISS_TOLERANCE_INCHES;

/**
 * How far outside a range a value sits: 0 when inside, otherwise the
 * real distance in inches. null for a non-numeric value.
 */
function _rangeMiss(value, range) {
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  const [min, max] = range;
  if (value < min) return min - value;
  if (value > max) return value - max;
  return 0;
}

/**
 * Position score for a near-miss dimension. A dimension that is
 * actually INSIDE its range keeps its real centeredness (it is real
 * evidence, and shouldn't be penalised for a sibling dimension's miss);
 * one that sits outside gets a deliberately modest score that decays
 * with distance, so the overall match lands in the "real estimate, not
 * verified" tier rather than the confident one.
 */
function _nearMissPosition(value, range, miss) {
  if (miss === 0) return _rangePosition(value, range);
  return _cmSettle(Math.max(0, _cmK.NEAR_MISS_EDGE_POSITION - (miss / NEAR_MISS_TOLERANCE_INCHES) * _cmK.NEAR_MISS_DECAY));
}

// Phase 373, Part 1 (Dan's decision): a body outside every range of the chart
// is rated no higher than Limited Data. This is the lowest score the near-miss
// position above gives, at the tolerance's own edge, and it is below
// TIER_SCORE_POSSIBLE, so every near miss is rated as the worst near miss.
// Before, a near miss scored up to 0.5, Possible Match, while a body inside a
// size but near its edge scored below 0.4, Limited Data: missing every size
// rated better than fitting one (Phase 371, section 4).
const NEAR_MISS_SCORE_CEILING = _cmK.NEAR_MISS_SCORE_CEILING;

/**
 * Phase 373: how far a body sits outside one bucket, per dimension the bucket
 * prints and the body measures. Only the dimensions she misses are listed, each
 * with the edge she is past and which side of it she is on. The same order the
 * matcher reads them in: underbust, then bust.
 *
 * @returns {Array<{dimension:'underbust'|'bust', value:number, edge:number, miss:number, side:'above'|'below'}>}
 */
function _bucketMisses(measurements, bucket) {
  const out = [];
  ['underbust', 'bust'].forEach((dim) => {
    const range = bucket.ranges && bucket.ranges[dim];
    const value = measurements[dim];
    if (!range || typeof value !== 'number' || Number.isNaN(value)) return;
    const miss = _rangeMiss(value, range);
    if (!miss) return;
    const above = value > range[1];
    // Phase 382 (C5): where Measured widened a single printed value into a
    // range (singleValuesAsRanges()), the value the chart prints, so the "why"
    // line never gives the widened range as the chart's own.
    const printed = Array.isArray(bucket.widenedDimensions) && bucket.widenedDimensions.includes(dim) && bucket.printedRanges && bucket.printedRanges[dim];
    out.push({ dimension: dim, value, edge: above ? range[1] : range[0], miss, side: above ? 'above' : 'below',
      ...(printed ? { printedValue: above ? printed[1] : printed[0] } : {}) });
  });
  return out;
}

/**
 * Phase 373, Part 1: the closest size on a ranges chart that reaches her
 * nowhere, however far. The sum of her misses over the dimensions it prints
 * (a bucket printing an underbust she has no underbust for is no bucket, as in
 * the matcher). Two different sizes equally close are not one size, and give a
 * null label: the chart still refuses her, and names none.
 *
 * @returns {{label:(string|null), misses:Array<object>, totalMiss:number}|null} null for a chart with no ranges bucket
 */
function _closestOutsideBucket(measurements, buckets) {
  const scored = [];
  for (const bucket of buckets) {
    if (!bucket || !bucket.ranges || (!bucket.ranges.underbust && !bucket.ranges.bust)) continue;
    if (bucket.ranges.underbust && typeof measurements.underbust !== 'number') continue;
    if (!bucket.ranges.underbust && typeof measurements.bust !== 'number') continue;
    const misses = _bucketMisses(measurements, bucket);
    scored.push({ bucket, misses, totalMiss: misses.reduce((sum, m) => sum + m.miss, 0) });
  }
  if (!scored.length) return null;
  const best = Math.min(...scored.map((s) => s.totalMiss));
  const closest = scored.filter((s) => Math.abs(s.totalMiss - best) < 1e-9);
  const labels = [...new Set(closest.map((s) => s.bucket.label))];
  if (labels.length !== 1) return { label: null, misses: [], totalMiss: best };
  return { label: labels[0], misses: closest[0].misses, totalMiss: best };
}

/**
 * Phase 373, Part 1: the "Why" line's distance, in words, from _bucketMisses().
 * "your bust, 38.2", is 0.7" above its range, which ends at 37.5"". Tenths of
 * an inch; a miss that rounds to nothing is given in hundredths.
 *
 * @param {Array<{dimension:string, value:number, edge:number, miss:number, side:string}>} misses
 * @returns {string|null}
 */
function chartMissPhrase(misses) {
  if (!Array.isArray(misses) || !misses.length) return null;
  const inches = (n) => {
    const tenth = Math.round(n * 10) / 10;
    return `${tenth === 0 ? Math.round(n * 100) / 100 : tenth}"`;
  };
  // Phase 382 (C5): a single printed value is named as printed, with her
  // distance from it: "is 1.9\" above the 38.5\" bust it prints".
  return misses.map((m) => (typeof m.printedValue === 'number'
    ? `your ${m.dimension}, ${inches(m.value)}, is ${inches(Math.abs(m.value - m.printedValue))} ${m.side} the ${inches(m.printedValue)} ${m.dimension} it prints`
    : `your ${m.dimension}, ${inches(m.value)}, is ${inches(m.miss)} ${m.side} its ${m.dimension} range, which ${m.side === 'above' ? 'ends' : 'starts'} at ${inches(m.edge)}`)).join(', and ');
}

// Fix 4: a real exact match is always strong evidence — this floor
// means position-within-bucket can only ever raise an exact match
// toward a perfect 1 (dead center of the bucket's own sister-chain),
// never drag it down toward "uncertain" just because it happens to sit
// at the edge of that chain. Being explicitly LISTED in the bucket at
// all is the strong signal; centeredness is a real, but secondary,
// refinement on top of that. This floor is about POSITION within a
// bucket, so it stays in the score untouched; it has nothing to do
// with the dimensionality bonus this phase moved out to
// chartQualityFor().
const EXACT_MATCH_FLOOR = _cmK.EXACT_MATCH_FLOOR;

/**
 * Fix 4: where a real exact match falls WITHIN a bucket's own listed
 * sister-size span is meaningful, not just binary "matched or didn't."
 * Old Navy's own real chart ("S = 32C, 34B, 36A") is a genuine sister
 * chain (each entry one true sister-size step from the next) — the
 * MIDDLE entry (34B) is the bucket's own most-central member; the
 * edges (32C, 36A) are real, exact, correctly-listed matches too, just
 * less centered within this specific bucket's own span.
 *
 * Sorting the bucket's pairs by band ascending recovers the chain's
 * natural order for a genuine sister chain (band increases as cup
 * decreases, or vice versa) — a bucket whose real pairs AREN'T a clean
 * single sister chain (e.g. several same-band cup variants alongside a
 * different band) still gets a defensible ordinal position from this,
 * just not a perfect "volume-centered" one; a known, documented
 * heuristic rather than a claim of a universally exact algorithm.
 *
 * @param {{band:number, cup:string, sisterPairs?:string[]}} measurements
 * @param {{pairs:string[]}} bucket
 * @returns {{position:number, matchType:'exact'|'sister'}|null}
 */
function _pairPosition(measurements, bucket) {
  const pair = `${measurements.band}${measurements.cup}`;
  const exactIdx = bucket.pairs.indexOf(pair);

  if (exactIdx !== -1) {
    if (bucket.pairs.length === 1) return { position: 1, matchType: 'exact' };
    const sortedPairs = [...bucket.pairs].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    const sortedIdx = sortedPairs.indexOf(pair);
    const center = (sortedPairs.length - 1) / 2;
    const centeredness = center === 0 ? 1 : 1 - Math.abs(sortedIdx - center) / center; // 0 (edge of the bucket's own span) to 1 (dead center)
    const position = _cmSettle(EXACT_MATCH_FLOOR + centeredness * (1 - EXACT_MATCH_FLOOR));
    return { position, matchType: 'exact' };
  }

  // Phase 447: which sister size the bucket lists, so the card can name it.
  const sisterHit = (measurements.sisterPairs || []).find((p) => bucket.pairs.includes(p));
  if (sisterHit) return { position: _cmK.LIST_SISTER_POSITION, matchType: 'sister', sisterPair: sisterHit };
  return null;
}

/**
 * Phase 371, Part 1.4 (Dan's decision): a chart that prints a single value per
 * size ("bust 34.5", CRZ YOGA's; Auden's one bust value per row at Target) is
 * read as ranges that split halfway between neighbouring sizes, and the first
 * and last sizes extend half the gap outward. So CRZ's S at bust 34.5 between
 * XS at 32.5 and M at 36.5 is 33.5 to 35.5. The normal matching and badge logic
 * then applies, unchanged. Before this a single value was a zero-width range:
 * only a body exactly on it was placed, and a body a fraction off was "between
 * sizes" (Phase 369).
 *
 * Per dimension. The neighbours of a value are the other values the chart
 * prints for that dimension among the rows that share the same printed range on
 * the other dimension: Auden prints a group of bust values under each underbust
 * range, and its neighbours are within the group. Unless every row prints the
 * other dimension as a range, the whole chart is one group (CRZ, where both are
 * single values; a chart printing one dimension; Old Navy's, Phase 376).
 * Consecutive values of the SAME size are neighbouring values but not
 * neighbouring sizes, so they merge into one range (Auden's S at 32" and 33").
 * Only a group whose every row prints the dimension as a single value, and
 * which has two or more distinct values, is widened; a chart mixing ranges and
 * single values, or a group of one value, is left as printed. A value printed
 * for two sizes is one position, and both get its range.
 *
 * Phase 376: a widened range reaches at most SINGLE_VALUE_REACH_INCHES (2")
 * either side of its printed value.
 *
 * Idempotent: a widened chart prints no single value. Pure: new bucket objects
 * are returned, each widened one carrying `printedRanges` (its ranges as
 * printed) and `widenedDimensions`.
 *
 * @param {Array<object>} buckets
 * @returns {Array<object>}
 */
function singleValuesAsRanges(buckets) {
  if (!Array.isArray(buckets) || buckets.length < 2) return buckets;
  const isPoint = (r) => Array.isArray(r) && r.length === 2 && r[0] === r[1] && typeof r[0] === 'number';
  const isRange = (r) => Array.isArray(r) && r.length === 2 && typeof r[0] === 'number' && typeof r[1] === 'number' && r[1] > r[0];
  if (!buckets.some((b) => b && b.ranges && (isPoint(b.ranges.underbust) || isPoint(b.ranges.bust)))) return buckets;

  // Each bucket, as printed, and the ranges it will carry.
  const out = buckets.map((b) => ({ printed: b, ranges: b && b.ranges ? { ...b.ranges } : null, widened: [] }));
  ['underbust', 'bust'].forEach((dim) => {
    const other = dim === 'underbust' ? 'bust' : 'underbust';
    // Phase 376: rows are grouped by the other dimension's range only where
    // EVERY row printing this dimension prints the other one as a range
    // (Auden's). Otherwise the whole chart is one group, so a chart mixing
    // ranges and single values is seen as mixed and left as printed. Before,
    // a row whose other dimension was a single value went into a group of its
    // own kind: Old Navy's bras chart prints XXS (dress size 00) and XXL (20)
    // as single values and every other size as a range, so XXS and XXL, seven
    // sizes apart, were split halfway to each other, XXS became bust 22.9" to
    // 40.1", and a 32"/38" shopper (between M and L) was told XXS.
    const printing = out.filter((o) => o.printed && o.printed.ranges && o.printed.ranges[dim]);
    const byOther = printing.length > 0 && printing.every((o) => isRange(o.printed.ranges[other]));
    const groups = new Map();
    out.forEach((o) => {
      const r = o.printed && o.printed.ranges;
      if (!r || !r[dim]) return;
      const key = byOther ? `${r[other][0]}-${r[other][1]}` : 'all';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    groups.forEach((rows) => {
      if (!rows.every((o) => isPoint(o.printed.ranges[dim]))) return;
      const sorted = rows.slice().sort((a, b) => a.printed.ranges[dim][0] - b.printed.ranges[dim][0]);
      const values = [...new Set(sorted.map((o) => o.printed.ranges[dim][0]))];
      if (values.length < 2) return;
      // Runs of consecutive values that name one size, one run per size change.
      const labelsAt = values.map((v) => [...new Set(sorted.filter((o) => o.printed.ranges[dim][0] === v).map((o) => o.printed.label))].sort().join('|'));
      const runStart = [];
      values.forEach((v, i) => { if (i === 0 || labelsAt[i] !== labelsAt[i - 1]) runStart.push(i); });
      runStart.forEach((start, r) => {
        const end = (r + 1 < runStart.length ? runStart[r + 1] : values.length) - 1;
        // Phase 376: never more than SINGLE_VALUE_REACH_INCHES from a printed
        // value. Neighbouring sizes a chart prints are a few inches apart, so
        // the halfway line is within it; values further apart are not
        // neighbouring sizes (rows the reader could not read, or a chart
        // printing a few sizes only), and the gap between them is left to the
        // near-miss rule rather than handed to either side.
        const lo = Math.max(values[start] - SINGLE_VALUE_REACH_INCHES,
          start === 0 ? values[0] - (values[1] - values[0]) / 2 : (values[start - 1] + values[start]) / 2);
        const hi = Math.min(values[end] + SINGLE_VALUE_REACH_INCHES,
          end === values.length - 1 ? values[end] + (values[end] - values[end - 1]) / 2 : (values[end] + values[end + 1]) / 2);
        sorted.forEach((o) => {
          const v = o.printed.ranges[dim][0];
          if (v >= values[start] && v <= values[end]) { o.ranges[dim] = [lo, hi]; o.widened.push(dim); }
        });
      });
    });
  });
  // A run gives its size one range, so its rows are now the same bucket: kept once.
  const seen = new Set();
  return out.filter((o) => {
    if (!o.widened.length) return true;
    const key = `${o.printed.label}|${JSON.stringify(o.ranges.underbust || null)}|${JSON.stringify(o.ranges.bust || null)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((o) => (o.widened.length
    ? { ...o.printed, ranges: o.ranges, printedRanges: o.printed.ranges, widenedDimensions: o.widened.slice() }
    : o.printed));
}

// Phase 376: the most a single printed value is read to stand for, either side
// of it (singleValuesAsRanges()). Halfway to a neighbouring size is inside it
// wherever the neighbours are 4" or less apart.
const SINGLE_VALUE_REACH_INCHES = _cmK.SINGLE_VALUE_REACH_INCHES;

// Phase 376: body measurements a women's bra chart prints, in inches. A chart
// whose values on either dimension MOSTLY fall outside PLAUSIBLE is being
// misread (centimetres read as inches, a dress size or a garment measurement
// read as the body's), and a chart printing ANY value outside POSSIBLE is too.
const PLAUSIBLE_INCHES = _cmK.PLAUSIBLE_INCHES;
const POSSIBLE_INCHES = _cmK.POSSIBLE_INCHES;

/**
 * Phase 376: whether a chart read is plausible as a body chart in inches, and
 * if not, why. Every chart any reader hands the matcher (a retailer adapter's,
 * the listing's own read off the page) passes through here, so a misread chart
 * is refused whichever reader produced it, and the popup falls back to the
 * next source (the brand's table, the usual letter) as it does for a chart
 * that cannot place her. `pairs` buckets carry no measurements and are not
 * judged.
 *
 * The case that asked for it: nothing stopped a chart read in the wrong unit
 * from being matched. A centimetre chart read as inches puts every size above
 * a real body, and the "outside every range" path then names the smallest
 * size, stated with confidence (PHASE_NEXT_URGENT_XXS_REGRESSION.md).
 *
 * @param {Array<object>} buckets
 * @returns {{plausible:boolean, reason:(string|null)}}
 */
function chartPlausibility(buckets) {
  if (!Array.isArray(buckets)) return { plausible: true, reason: null };
  for (const dim of ['bust', 'underbust']) {
    const values = [];
    buckets.forEach((b) => {
      const r = b && b.ranges && b.ranges[dim];
      if (Array.isArray(r) && r.length === 2) values.push(r[0], r[1]);
    });
    if (!values.length) continue;
    const [pLo, pHi] = PLAUSIBLE_INCHES[dim];
    const [hLo, hHi] = POSSIBLE_INCHES[dim];
    if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < hLo || v > hHi)) {
      return { plausible: false, reason: `it prints a ${dim} of ${values.find((v) => !(v >= hLo && v <= hHi))}, which is not a body measurement in inches` };
    }
    const outside = values.filter((v) => v < pLo || v > pHi).length;
    if (outside > values.length / 2) {
      return { plausible: false, reason: `its ${dim} values mostly fall outside ${pLo} to ${pHi} inches, so it is not read as a body chart in inches` };
    }
  }
  return { plausible: true, reason: null };
}

/**
 * Phase 382 (C10, C16): the listing chart the style step may use, or null.
 * A chart the plausibility check refuses, or one naming fewer than
 * MIN_BUCKETS_FOR_A_USABLE_CHART sizes (which can't tell one size from another,
 * as content.js and the page reader already hold), is no chart: it places no
 * one, and no longer stands in the way of the brand's table or the usual
 * letter. Before, a refused chart still blocked the usual letter (an unknown
 * seller's centimetre chart read as inches: 32DDD, where no chart gives M),
 * and a retailer adapter's one-bucket chart answered at Best Match.
 *
 * @param {Array<object>|null} buckets
 * @returns {Array<object>|null}
 */
function usableListingChart(buckets) {
  if (!Array.isArray(buckets) || !buckets.length) return null;
  const sizes = new Set(buckets.filter((b) => b && b.label).map((b) => String(b.label)));
  if (sizes.size < _cmK.MIN_BUCKETS_FOR_A_USABLE_CHART) return null;
  return chartPlausibility(buckets).plausible ? buckets : null;
}

/**
 * @param {{underbust:number, bust?:number, band:number, cup:string, sisterPairs?:string[]}} measurements
 * @param {Array<{label:string, ranges?:{underbust:[number,number], bust?:[number,number]}, pairs?:string[], unit?:string}>} buckets
 * @returns {{matched:boolean, bucket:object|null, dimensionPositions:object|null, rangeWidths:object, matchType:string|null, pairMatchType:string|null, ambiguous:boolean, note:string}}
 */
/**
 * Phase 433 (S-2): where a size's ranges sit, for telling the larger of two
 * equally close sizes: the sum of its ranges' midpoints (underbust and bust,
 * whichever it prints).
 */
function _bucketSpan(bucket) {
  const r = (bucket && bucket.ranges) || {};
  const mid = (range) => (Array.isArray(range) && range.length === 2 ? (Number(range[0]) + Number(range[1])) / 2 : 0);
  return mid(r.underbust) + mid(r.bust);
}

/**
 * Phase 447 (Dan's decision, 2026-10-19): which of a listing's two kinds of
 * chart answers for her, where it has both. Old Navy prints bra-size lines in
 * its "Size & fit" panel ("l = 34d, 34dd, 36c ... cup sizes") and a measurement
 * Size Guide; content.js hands the matcher both. The lines decide only where
 * they list her own size: they are the store's own translation of it. Where
 * they don't (only a sister size, or nothing), her measurements decide, on the
 * measurement rows alone, and a sister size doesn't enter the answer: the
 * Ruched Cotton Bralette at 32/38 sits between M and L, nearer M, and its lines
 * had given L through 34DD, a band made for an underbust an inch and more
 * past hers. A chart of one kind is returned as it is.
 *
 * @param {{band?:number, cup?:string}} measurements
 * @param {Array<object>} buckets
 * @returns {Array<object>}
 */
function chartForHer(measurements, buckets) {
  if (!Array.isArray(buckets)) return buckets;
  const lists = buckets.filter((b) => b && !b.ranges && Array.isArray(b.pairs));
  const measured = buckets.filter((b) => b && b.ranges && (b.ranges.underbust || b.ranges.bust));
  if (!lists.length || !measured.length) return buckets;
  const pair = measurements ? `${measurements.band}${measurements.cup}` : null;
  return lists.some((b) => b.pairs.includes(pair)) ? lists : measured;
}

function matchMeasurementsToChart(measurements, allBuckets, options) {
  // Phase 447: a listing printing both bra-size lines and measurements is
  // matched on the one that answers for her (chartForHer()).
  const rawBuckets = chartForHer(measurements, allBuckets);
  // Phase 376: a chart that is not plausibly a body chart in inches is not matched.
  const plausibility = chartPlausibility(rawBuckets);
  if (!plausibility.plausible) {
    return { matched: false, bucket: null, dimensionPositions: null, rangeWidths: {}, matchType: null, pairMatchType: null, ambiguous: false, implausibleChart: true, note: `This chart is not used: ${plausibility.reason}.` };
  }
  // Phase 371: single printed values are read as the ranges between sizes.
  const buckets = singleValuesAsRanges(rawBuckets);
  if (!measurements || !buckets || buckets.length === 0) {
    return { matched: false, bucket: null, dimensionPositions: null, rangeWidths: {}, matchType: null, pairMatchType: null, ambiguous: false, note: 'No chart buckets to match against.' };
  }

  const candidates = [];
  for (const bucket of buckets) {
    if (bucket.ranges) {
      // Phase 369: a listing's own chart may print the bust alone ("S = bust
      // 32-34"), read off any page by src/listingSizeChart.js. Underbust is
      // required wherever the bucket prints one, exactly as before; a bucket
      // printing no underbust is matched on its bust, and one printing
      // neither is no bucket.
      if (!bucket.ranges.underbust && !bucket.ranges.bust) continue;
      const dims = {};
      const widths = {};
      if (bucket.ranges.underbust) {
        const underbustPos = _rangePosition(measurements.underbust, bucket.ranges.underbust);
        if (underbustPos === null) continue; // underbust is always required for a ranges bucket that prints one
        dims.underbust = underbustPos;
        widths.underbust = bucket.ranges.underbust[1] - bucket.ranges.underbust[0];
      } else if (typeof measurements.bust !== 'number') {
        continue;
      }

      if (bucket.ranges.bust && typeof measurements.bust === 'number') {
        const bustPos = _rangePosition(measurements.bust, bucket.ranges.bust);
        if (bustPos === null) continue; // this bucket specifies bust and measures it, but the user's bust falls outside it
        dims.bust = bustPos;
        widths.bust = bucket.ranges.bust[1] - bucket.ranges.bust[0];
      }

      candidates.push({ bucket, dimensionPositions: dims, rangeWidths: widths, matchType: 'range', pairMatchType: null });
    } else if (bucket.pairs) {
      const pairResult = _pairPosition(measurements, bucket);
      if (!pairResult) continue;
      candidates.push({ bucket, dimensionPositions: { pair: pairResult.position }, rangeWidths: {}, matchType: 'pair', pairMatchType: pairResult.matchType,
        ...(pairResult.sisterPair ? { sisterListed: pairResult.sisterPair } : {}) });
    }
  }

  // Phase 23: a real chart can leave GAPS between adjacent sizes, and
  // falling in one is not the same as being off the chart entirely.
  //
  // Live case that forced this: Old Navy's own Size Guide chart lists
  // discrete measured points, not contiguous coverage — M ends at 37.5"
  // bust, L begins at 39". A real person measuring 34.25"/38.5" sits
  // solidly inside L's underbust range and half an inch below its bust
  // range, so strict containment rejected every bucket and the whole
  // retailer-specific chart was discarded in favour of a borrowed
  // reference table from a different retailer. "No size on this chart
  // fits you" was simply the wrong reading of a sparse chart.
  //
  // So: only when nothing contains the measurements, allow a bounded
  // near-miss — every dimension must be inside its range or within
  // NEAR_MISS_TOLERANCE_INCHES of it. Someone genuinely off the chart
  // is still rejected, strict containment always wins outright, and a
  // near miss is scored low enough to read as a real estimate with a
  // caveat rather than a verified match.
  if (candidates.length === 0) {
    const nearMisses = [];
    for (const bucket of buckets) {
      if (!bucket.ranges || (!bucket.ranges.underbust && !bucket.ranges.bust)) continue;

      const dims = {};
      const widths = {};
      let totalMiss = 0;
      // Phase 369: as above, a bucket printing no underbust is reached on its bust.
      if (bucket.ranges.underbust) {
        const underbustMiss = _rangeMiss(measurements.underbust, bucket.ranges.underbust);
        if (underbustMiss === null || underbustMiss > NEAR_MISS_TOLERANCE_INCHES) continue;
        dims.underbust = _nearMissPosition(measurements.underbust, bucket.ranges.underbust, underbustMiss);
        widths.underbust = bucket.ranges.underbust[1] - bucket.ranges.underbust[0];
        totalMiss = underbustMiss;
      } else if (typeof measurements.bust !== 'number') {
        continue;
      }

      if (bucket.ranges.bust && typeof measurements.bust === 'number') {
        const bustMiss = _rangeMiss(measurements.bust, bucket.ranges.bust);
        if (bustMiss === null || bustMiss > NEAR_MISS_TOLERANCE_INCHES) continue;
        dims.bust = _nearMissPosition(measurements.bust, bucket.ranges.bust, bustMiss);
        widths.bust = bucket.ranges.bust[1] - bucket.ranges.bust[0];
        totalMiss += bustMiss;
      }

      nearMisses.push({ bucket, dimensionPositions: dims, rangeWidths: widths, matchType: 'range-nearest', pairMatchType: null, totalMiss });
    }

    if (nearMisses.length) {
      nearMisses.sort((a, b) => a.totalMiss - b.totalMiss);
      // Phase 382 (C1): another size exactly as close; the copy must not call
      // the pick the closer. Phase 433 (the final audit's S-2, Dan's decision
      // 2026-10-13: of two equally close sizes, the larger): the pick is the one
      // whose ranges sit higher, not the chart's print order (amazon-B0DRFCXVZ9
      // at 31"/38": M and L equally close, M shown where the brand's key says L).
      const tied = nearMisses.filter((m) => Math.abs(m.totalMiss - nearMisses[0].totalMiss) < _cmK.SCORE_TOLERANCE);
      // Of those, one in stock on the listing first (options.inStock), then one it sells
      // (options.sold, its own options), so an equally close size she can buy is never
      // passed over for one she can't.
      const canon = (l) => String(l || '').trim().toUpperCase().replace(/^2XL$/, 'XXL').replace(/^3XL$/, 'XXXL');
      const sold = Array.isArray(options && options.sold) && options.sold.length ? new Set(options.sold.map(canon)) : null;
      const inStock = Array.isArray(options && options.inStock) && options.inStock.length ? new Set(options.inStock.map(canon)) : null;
      const larger = (m, best) => {
        if (inStock && inStock.has(canon(m.bucket.label)) !== inStock.has(canon(best.bucket.label))) return inStock.has(canon(m.bucket.label));
        if (sold && sold.has(canon(m.bucket.label)) !== sold.has(canon(best.bucket.label))) return sold.has(canon(m.bucket.label));
        const a = _bucketSpan(m.bucket);
        const b = _bucketSpan(best.bucket);
        if (a !== b) return a > b;
        const pm = _letterPlace(m.bucket.label);
        const pb = _letterPlace(best.bucket.label);
        return !!(pm && pb && pm.run === pb.run && pm.at > pb.at);
      };
      const closest = tied.reduce((best, m) => (larger(m, best) ? m : best), tied[0]);
      const tiedWith = tied.find((m) => m.bucket.label !== closest.bucket.label);
      return {
        matched: true,
        bucket: closest.bucket,
        dimensionPositions: closest.dimensionPositions,
        rangeWidths: closest.rangeWidths,
        matchType: 'range-nearest',
        pairMatchType: null,
        nearestMatch: true,
        // Phase 373: how far outside the closest size she is, which the "why"
        // line names.
        nearestMisses: _bucketMisses(measurements, closest.bucket),
        ...(tiedWith ? { tiedWith: tiedWith.bucket.label } : {}),
        ambiguous: false,
        note: `Your measurements fall between sizes on this chart. ${closest.bucket.label} is the closest.`,
      };
    }

    // Phase 373, Part 1: no size is within reach. The chart still spoke, so
    // its closest size, however far, is carried for the refusal to name.
    const outside = _closestOutsideBucket(measurements, buckets);
    return {
      matched: false, bucket: null, dimensionPositions: null, rangeWidths: {}, matchType: null, pairMatchType: null, ambiguous: false,
      ...(outside ? { outsideChart: { label: outside.label, misses: outside.misses, totalMiss: outside.totalMiss } } : {}),
      note: "This chart doesn't have a bucket covering these measurements.",
    };
  }

  candidates.sort((a, b) => Math.min(...Object.values(b.dimensionPositions)) - Math.min(...Object.values(a.dimensionPositions)));
  const best = candidates[0];
  // Phase 382 (C1): another size holding her exactly as well (print order
  // picked between them; the copy must not call the pick the closer).
  const weakestOf = (c) => Math.min(...Object.values(c.dimensionPositions));
  const tiedWith = candidates.find((c) => c.bucket.label !== best.bucket.label && Math.abs(weakestOf(c) - weakestOf(best)) < _cmK.SCORE_TOLERANCE);
  const sizesHolding = new Set(candidates.map((c) => c.bucket.label)).size;

  return {
    matched: true,
    bucket: best.bucket,
    dimensionPositions: best.dimensionPositions,
    rangeWidths: best.rangeWidths,
    matchType: best.matchType,
    pairMatchType: best.pairMatchType,
    // Phase 447: the sister size a list chart names for her, where it named one.
    ...(best.sisterListed ? { sisterListed: best.sisterListed } : {}),
    ...(tiedWith ? { tiedWith: tiedWith.bucket.label } : {}),
    // Phase 382 (C3): more than one SIZE holds her, not more than one row. Two
    // rows of one size (a chart printing S twice, for two band ranges) are one
    // answer, and were marked down and said to border a size that didn't hold her.
    ambiguous: sizesHolding > 1,
    note: sizesHolding > 1 ? 'These measurements fall within more than one size bucket on this chart.' : '',
  };
}

// Phase 322: the position below which composeChartMatchPositionExplanation()
// (src/badgeCopy.js) already says "near the edge of this size", and
// styleAdjustment.js's isNearSizeBoundary() already treats a match as near a
// boundary. One threshold, so the letter named is named exactly where the
// sentence already claims an edge.
const NEAR_EDGE_POSITION = _cmK.NEAR_EDGE_POSITION;

// Phase 335: the two cut-offs getChartConfidence() below turns a score into a
// tier at, named so the "why" sentence can be written to the same numbers.
//
// They were duplicated before, badly. The rating cut a chart match at 0.9 and
// 0.75 on its own SCORE (the weakest dimension position, minus 0.3 for a
// bucket 4+ inches wide and 0.25 for an ambiguous chart), while
// composeChartMatchPositionExplanation() (src/badgeCopy.js) cut its sentence
// at 0.9 and 0.6 on the RAW position, penalties and all not applied. The two
// therefore disagreed by construction: a weakest position of 0.667 with no
// penalty scored 0.667, a "Possible Match", under a sentence that said her
// measurements "fall comfortably within" the size. Read live at Old Navy
// (Phase 322's own example, reproduced in audits/confidence-anomaly-live-check.js).
//
// Exported so there is one definition of "comfortably within" and one of
// "right in the middle", shared by the badge and the sentence beneath it.
// Nothing here moves a tier boundary: these are the values getChartConfidence()
// already used.
const TIER_SCORE_CENTRED = _cmK.TIER_SCORE_CENTRED;
const TIER_SCORE_COMFORTABLE = _cmK.TIER_SCORE_COMFORTABLE;

// Phase 344: the third cut-off, below which a chart match is rated Limited
// Data. Named for the same reason as the two above: the "why" sentence under
// that badge now reads it, so a match the badge calls Limited Data is never
// described as a clear placement. Its value is the one getChartConfidence()
// has always used; nothing here moves it.
const TIER_SCORE_POSSIBLE = _cmK.TIER_SCORE_POSSIBLE;

// Phase 322: letter order, for a `pairs` chart, whose buckets carry no
// measurements to say which letter is the larger. A label outside it names no
// direction, so no alternate is named for it.
const LETTER_ORDER = _cmK.ALPHA_SIZE_ORDER;

/**
 * Phase 382 (C25): a letter's place in its own run, the plus run (1X to 5X)
 * included and "2XL"/"3XL" read as XXL/XXXL, so a pairs chart's neighbour is
 * named on plus sizes too. Two letters of different runs have no order here.
 *
 * @returns {{run:string, at:number}|null}
 */
function _letterPlace(label) {
  const raw = String(label || '').trim().toUpperCase();
  const letter = _cmK.LETTER_SPELLINGS[raw] || raw;
  const misses = LETTER_ORDER.indexOf(letter);
  if (misses !== -1) return { run: 'misses', at: misses };
  const plus = _cmK.PLUS_SIZE_ORDER.indexOf(letter);
  return plus === -1 ? null : { run: 'plus', at: plus };
}

function _midpoint(range) {
  return (range[0] + range[1]) / 2;
}

/**
 * Phase 322: the other letter THIS chart puts her next to, when the match is
 * below the top of the scale because of where her own measurements sit on it.
 *
 * Only for the three readings composeChartMatchPositionExplanation() already
 * words as a boundary: no letter contained her (nearestMatch), two letters
 * did (ambiguous), or she sits near one letter's edge (weakest position under
 * NEAR_EDGE_POSITION). A match that is low for any other reason, a range 4
 * inches wide or a sister size listed in one letter only, is not a boundary
 * and gets null: there is no second letter the chart points at.
 *
 * `ranges` buckets: the other letter must reach her on every dimension the
 * way a near miss must (inside its range or within NEAR_MISS_TOLERANCE_INCHES
 * of it), and sit on the side she leans to, on the dimension where her match
 * is weakest. Its direction comes from the chart's own ranges. Two letters
 * with the same ranges (Old Navy prints dress size 20 as both XXL and 2X)
 * give no direction, and nothing is named.
 *
 * `pairs` buckets: only when her own size, or a true sister size, is listed
 * under two letters. Her own size listed elsewhere outranks a sister listed
 * elsewhere. Direction is letter order.
 *
 * A compound row ("M/L") is neither named nor named from.
 *
 * More than one different letter equally close is not one letter, and gets
 * null rather than a pick.
 *
 * @param {{underbust?:number, bust?:number, band?:number, cup?:string, sisterPairs?:string[]}} measurements
 * @param {Array<object>} buckets - the chart matchMeasurementsToChart() read
 * @param {ReturnType<typeof matchMeasurementsToChart>} matchResult
 * @returns {{label:string, direction:'up'|'down'}|null}
 */
function boundaryAlternate(measurements, rawBuckets, matchResult) {
  // Phase 371: the same chart matchMeasurementsToChart() read, single values
  // widened; Phase 447: of a listing's lines and measurements, the same one.
  const buckets = singleValuesAsRanges(chartForHer(measurements, rawBuckets));
  if (!measurements || !Array.isArray(buckets) || !matchResult || !matchResult.matched || !matchResult.bucket) return null;
  const matched = matchResult.bucket;
  // A compound row ("M/L", Auden's chart between S and L) is not a size
  // (Phase 296), so it is never named, and a match on one has no single
  // letter to be next to.
  const compound = (label) => String(label || '').includes('/');
  if (compound(matched.label)) return null;
  const others = buckets.filter((b) => b && b.label && b.label !== matched.label && !compound(b.label));
  if (!others.length) return null;

  if (matchResult.matchType === 'pair') {
    if (!matchResult.ambiguous) return null;
    const pair = `${measurements.band}${measurements.cup}`;
    const sisters = measurements.sisterPairs || [];
    const exact = others.filter((b) => (b.pairs || []).includes(pair));
    const pool = exact.length ? exact : others.filter((b) => (b.pairs || []).some((p) => sisters.includes(p)));
    const labels = [...new Set(pool.map((b) => b.label))];
    if (labels.length !== 1) return null;
    const from = _letterPlace(matched.label);
    const to = _letterPlace(labels[0]);
    if (!from || !to || from.run !== to.run || from.at === to.at) return null;
    // Phase 447: the size of hers that letter lists, so the card names it.
    const listed = exact.length ? pair : sisters.find((p) => pool.some((b) => (b.pairs || []).includes(p)));
    return { label: labels[0], direction: to.at > from.at ? 'up' : 'down', ...(listed ? { pair: listed } : {}) };
  }

  if (!matched.ranges || !matchResult.dimensionPositions) return null;
  const positions = matchResult.dimensionPositions;
  const nearEdge = Math.min(...Object.values(positions)) < NEAR_EDGE_POSITION;
  if (!matchResult.nearestMatch && !matchResult.ambiguous && !nearEdge) return null;

  // The dimension her match is weakest on, and which way she leans on it.
  const dims = Object.keys(positions).filter((k) => matched.ranges[k] && typeof measurements[k] === 'number');
  if (!dims.length) return null;
  const weakest = dims.reduce((a, b) => (positions[b] < positions[a] ? b : a));
  const leanUp = measurements[weakest] > _midpoint(matched.ranges[weakest]);
  if (measurements[weakest] === _midpoint(matched.ranges[weakest]) && !matchResult.ambiguous) return null;

  const reach = [];
  for (const bucket of others) {
    if (!bucket.ranges || (!bucket.ranges.underbust && !bucket.ranges.bust)) continue;
    let total = 0;
    let within = true;
    for (const k of dims) {
      if (!bucket.ranges[k]) { within = false; break; }
      const miss = _rangeMiss(measurements[k], bucket.ranges[k]);
      if (miss === null || miss > NEAR_MISS_TOLERANCE_INCHES) { within = false; break; }
      total += miss;
    }
    if (!within) continue;
    const delta = _midpoint(bucket.ranges[weakest]) - _midpoint(matched.ranges[weakest]);
    if (delta === 0) continue;
    // Ambiguous matches name the other letter that also contains her, which
    // may sit either way; every other reading names the letter she leans to.
    if (!matchResult.ambiguous && (delta > 0) !== leanUp) continue;
    reach.push({ label: bucket.label, total, up: delta > 0 });
  }
  if (!reach.length) return null;
  const best = Math.min(...reach.map((r) => r.total));
  const closest = reach.filter((r) => r.total === best);
  if (new Set(closest.map((r) => r.label)).size !== 1) return null;
  const up = new Set(closest.map((r) => r.up));
  if (up.size !== 1) return null;
  return { label: closest[0].label, direction: closest[0].up ? 'up' : 'down' };
}

/**
 * How much chart there was to work with. Deliberately NOT a second
 * confidence rating, and deliberately not part of the score.
 *
 * These two questions were blended into one number until this phase:
 * "how well do your measurements sit inside the size we matched" and
 * "how much sizing data did this listing actually publish". Only the
 * first is about fit. The second was riding along as a +0.15 bonus,
 * which meant a retailer publishing two measurements could reach a tier
 * that an equally well positioned single-measurement match could not,
 * for a reason that had nothing to do with the shopper's own fit.
 *
 * The condition below is the SAME one the removed bonus used, so this
 * carries the identical fact, just where it belongs: two or more
 * dimensions that both indicate a reasonably centered match is a
 * genuinely richer reading than one dimension, or than two where one
 * disagrees.
 *
 * @param {ReturnType<typeof matchMeasurementsToChart>|null} matchResult
 * Phase 382 (Dan's decision at the merge of Phase 380, C17): "Basic chart"
 * split in two, each with its own line. 'Basic chart' is a chart that placed
 * her on one measurement per size (one printed dimension, or a chart listing
 * band/cup sizes); 'Chart, near a size edge' one that measured her on two,
 * with one of them near a size's edge (a near miss included).
 *
 * Phase 383 (Dan's decision at the merge of Phases 381 and 382): and a third,
 * 'Chart of bra sizes', a chart that lists the bra sizes each letter fits ("S:
 * 32C, 34B, 36A"), which placed her by her own bra size (matchResult's one
 * `pair` position), not by a measurement, and had been called 'Basic chart'.
 *
 * @returns {'Detailed chart'|'Basic chart'|'Chart of bra sizes'|'Chart, near a size edge'|'Limited data'}
 */
const CHART_QUALITY_DETAILED = 'Detailed chart';
const CHART_QUALITY_BASIC = 'Basic chart';
const CHART_QUALITY_BRA_SIZES = 'Chart of bra sizes';
const CHART_QUALITY_NEAR_EDGE = 'Chart, near a size edge';
const CHART_QUALITY_LIMITED = 'Limited data';

function chartQualityFor(matchResult) {
  if (!matchResult || !matchResult.matched || !matchResult.dimensionPositions) return CHART_QUALITY_LIMITED;
  const dimensions = Object.keys(matchResult.dimensionPositions);
  const positions = Object.values(matchResult.dimensionPositions);
  if (positions.length >= 2 && positions.every((p) => p >= _cmK.CHART_DETAIL_POSITION)) return CHART_QUALITY_DETAILED;
  if (dimensions.length === 1 && dimensions[0] === 'pair') return CHART_QUALITY_BRA_SIZES;
  return positions.length >= 2 ? CHART_QUALITY_NEAR_EDGE : CHART_QUALITY_BASIC;
}

/**
 * Position-dominant confidence for a real per-listing chart match.
 * Deliberately separate from styleAdjustment.js's getConfidence(),
 * which scores STYLE detection/classification confidence and stays
 * exactly as-is for the static styleModifiers.json fallback table (no
 * real per-listing chart at all) — that generic-fallback cap wasn't
 * wrong and isn't changing. This function only ever runs when a real
 * chart was actually read off the current listing.
 *
 * @param {ReturnType<typeof matchMeasurementsToChart>} matchResult
 * @param {'clean'|'failed'} extractionFidelity - 'failed' is a hard
 *   override to the lowest tier regardless of how well positioned the
 *   match looks, since a badly-extracted chart's numbers can't be
 *   trusted at all.
 * @returns {{confidence:string, score:number, reason:string, chartQuality:string}}
 */
function getChartConfidence(matchResult, extractionFidelity) {
  if (extractionFidelity === 'failed') {
    return { confidence: 'Uncertain, check size chart', score: 0, reason: "This listing's size chart couldn't be read cleanly, so this match can't be trusted.", chartQuality: CHART_QUALITY_LIMITED };
  }
  if (!matchResult || !matchResult.matched) {
    return { confidence: 'Uncertain, check size chart', score: 0, reason: "Your measurements didn't clearly fall into any size on this chart.", chartQuality: CHART_QUALITY_LIMITED };
  }

  const positions = Object.values(matchResult.dimensionPositions);
  // The weakest dimension is the dominant signal — one bad dimension
  // should pull the whole match down, not get averaged away by a good one.
  let score = Math.min(...positions);

  // A bucket spanning 4+ inches makes "centered" mean less: being in
  // the middle of an unusually wide range is real, independent
  // uncertainty, not resolved just because the position score is high.
  const hasWideRange = Object.values(matchResult.rangeWidths || {}).some((w) => w >= WIDE_RANGE_INCHES);
  if (hasWideRange) score -= _cmK.WIDE_RANGE_PENALTY;

  // The dimensionality bonus that used to sit here (+0.15 for two
  // agreeing dimensions) has moved out of the score entirely, into
  // chartQuality below. Everything left in this function answers one
  // question: how well do these measurements sit inside the size that
  // was matched. How MUCH chart there was to work with is a different
  // question, and folding it in meant a thin chart and a detailed one
  // could not reach the same tier on identical positioning, however
  // well positioned the thin one was. They are separate signals now.

  // A chart ambiguous between two buckets is itself real uncertainty,
  // independent of how centered the best-scoring bucket looked.
  if (matchResult.ambiguous) score -= _cmK.AMBIGUITY_PENALTY;

  // Phase 373, Part 1: a body outside every range is never rated above Limited
  // Data (NEAR_MISS_SCORE_CEILING above says why).
  if (matchResult.nearestMatch) score = Math.min(score, NEAR_MISS_SCORE_CEILING);

  score = _cmSettle(Math.max(0, Math.min(1, score)));

  // Fix 4: a fourth, top tier — a measurement genuinely dead-center
  // (within a numeric range, or at the true middle of a multi-member
  // sister-size bucket) is meaningfully more confident than one that's
  // merely "solidly within" a bucket. Driven entirely by this same
  // score, not a separate calculation.
  let confidence;
  if (score >= TIER_SCORE_CENTRED) confidence = 'Great match';
  else if (score >= TIER_SCORE_COMFORTABLE) confidence = 'Good match';
  else if (score >= TIER_SCORE_POSSIBLE) confidence = 'Likely fits';
  else confidence = 'Uncertain, check size chart';

  return { confidence, score, reason: '', chartQuality: chartQualityFor(matchResult) };
}

/**
 * A later phase's live copy review replaced this tier vocabulary
 * entirely: "Great" vs. "Good" read as near-synonyms, not a clear
 * ranking, and the old "Worth trying" phrase named an internal
 * mechanism ("weaker signal") a customer has no reason to understand.
 * These four labels/phrases are the copy of record — word-for-word,
 * not paraphrased — wired onto the exact same underlying score this
 * module already computes; only the vocabulary changed, not how a
 * tier gets assigned.
 *
 * This phase revised it again, for two reasons. "Worth Trying" is
 * advice, not a description of the result, and next to three labels
 * that all describe a match it read as a different kind of statement;
 * "Possible Match" describes the same tier in the same terms as its
 * neighbours. And "Low Confidence" was the last place the word
 * "confidence" was still shown to a shopper. It is gone from every
 * user-facing string in this project now: this badge answers "how well
 * does this size fit you", the line beneath it answers "how much did
 * this listing tell us", and neither is served by a word that sounds
 * like a single blended score.
 *
 * @returns {Array<{tier:string, phrase:string}>}
 */
function confidenceTierLegend() {
  return [
    // Phase 68: this said "on the retailer's chart", which is now only
    // half true and was the more misleading half. Band/cup styles reach
    // this tier through a live-verified brand formula instead, and no
    // chart will ever be available to them (see
    // BAND-CUP-CHART-READER-FINDINGS.md), so a legend naming only the
    // chart would describe most shoppers' best possible result as
    // something they had failed to get.
    // Phase 414 (Dan's answer 6 at the merge of Phase 409): or a brand whose own
    // sizing is verified, with her size read from the listing (the broader Best Match).
    // Phase 430 (the rating rework, Dan's decisions 1 and 3 of 2026-10-12): the
    // ladder renamed Best, Strong, Good and Fair Match, and Best is the full
    // package: her own size, from a confirmed source, in stock on this listing.
    // Stock no longer lowers her own size below Strong Match; it has its own line.
    // Phase 523 (UX-7, B): the legend's four lines are Dan's, word for word (2026-11-26, RULEBOOK 523.2); explanations
    // live on the how-it-works page.
    { tier: 'Best Match', phrase: 'Your size, matched here and in stock.' },
    // Phase 433 (the final audit's S-3 and N11, Dan's decision 2026-10-13): her own
    // size with nothing of the listing read is Good Match now, and Strong and Good no
    // longer claim the brand's chart in the same words: Strong's is a chart that
    // matches the brand's real listings (the answer-key gate), Good's the chart alone.
    // Phase 513: it ends at "real listings." ("Check stock when you pick your size" retired everywhere, Dan, 2026-11-20).
    { tier: 'Strong Match', phrase: "Your size, from this listing's or brand's own chart." },
    { tier: 'Good Match', phrase: 'A close pick, with less to go on.' },
    // Phase 348: this said the listing "doesn't provide enough sizing
    // information", which is true only of the first of three ways a result
    // lands here. A listing can publish a chart that still can't place her
    // (Phase 344's sentence under the badge says exactly that, and this row
    // repeats its words), and a size can be rated this low because it is a
    // distant substitute, or a size she chose, rather than hers. One row is
    // shared by all three, so it names all three. Copy only: no cut-off moved.
    // Phase 430: renamed Fair Match, a real answer with less behind it.
    { tier: 'Fair Match', phrase: 'A standard size for your measurements.' },
  ];
}

/**
 * Phase 380, Stage 4 (Dan's decision on scope section 6, item 9, B24): the
 * badges that are not a fit rating, which the four-row legend above never
 * explained (on the benchmark 90 cards: 39 "Not carried here", 31 "Not a bra
 * size", 20 "Not on their chart"). The popup shows the row for the badge on
 * the card above the four tiers.
 */
const NON_RATING_LEGEND = Object.freeze({
  'Not carried here': "Your band is outside the sizes this brand makes.",
  'Not a bra size': "This product isn't sized by band and cup.",
  'Not on their chart': "This chart has no size for your measurements.",
  'Between chart sizes': "Your measurements fall between two sizes on this chart; both are shown.",
  // Phase 433 (the final audit's S8): the badge renamed; its sentence was already in her words.
  'Outside standard sizes': "Your measurements are past the sizes Measured Size can work out.",
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    NON_RATING_LEGEND,
    matchMeasurementsToChart,
    chartForHer,
    singleValuesAsRanges,
    chartPlausibility,
    usableListingChart,
    SINGLE_VALUE_REACH_INCHES,
    boundaryAlternate,
    chartMissPhrase,
    NEAR_MISS_SCORE_CEILING,
    NEAR_MISS_TOLERANCE_INCHES,
    NEAR_EDGE_POSITION,
    TIER_SCORE_CENTRED,
    TIER_SCORE_COMFORTABLE,
    TIER_SCORE_POSSIBLE,
    getChartConfidence,
    confidenceTierLegend,
    chartQualityFor,
    CHART_QUALITY_DETAILED,
    CHART_QUALITY_BASIC,
    CHART_QUALITY_BRA_SIZES,
    CHART_QUALITY_NEAR_EDGE,
    CHART_QUALITY_LIMITED,
  };
}
