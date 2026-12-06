/**
 * Measured — a brand's band range, and its sizing record
 *
 * Every brand is sized with Measured's own size (fitEngine.js), held inside the
 * brand's own `band_range`. Dan's rule (Phase 357's brief, MEASURED_PRINCIPLES.md
 * principle 3): a brand's own chart, grid, calculator or band rule replaces
 * Measured's size only where real-fit evidence shows it fits better, and Phase
 * 361 found that evidence for none. So each brand's method stays in brands.json,
 * declared and verified, as the record of what the brand recommends, and sizes
 * nobody.
 *
 * Phase 380 (Dan's decision, scope section 6, item 5): the code that would have
 * sized a shopper from those methods, which decided no answer anywhere (0 of
 * 8,383,201 catalogue answers, no benchmark case), is removed: the brands'
 * band-range charts, cup rules, two-axis grids, calculator, the refusals and gaps
 * they reported and the Sizebay model. Git keeps it. Bringing any brand's method
 * back is its own phase, with fit evidence (RULEBOOK.md). A declaration that
 * would size a shopper is refused here, loudly, so data alone cannot switch one
 * on.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as
 * fitEngine.js: in the browser, fitEngine.js's functions are already
 * in scope from its own preceding <script> tag; under Node, pulled in
 * explicitly via require().
 */

const _bfFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
const _bfValidBands = _bfFitEngine ? _bfFitEngine.VALID_BANDS : VALID_BANDS;
const _bfRawBandSize = _bfFitEngine ? _bfFitEngine.rawBandSize : rawBandSize;
const _bfCalculateCupSize = _bfFitEngine ? _bfFitEngine.calculateCupSize : calculateCupSize;
const _bfCalculateSize = _bfFitEngine ? _bfFitEngine.calculateSize : calculateSize;
// Phase 478: a brand's band_range in US bands (Naturana's is in its own EU numbers).
const _bfBandLabels = (typeof module !== 'undefined' && module.exports) ? require('./europeanBandLabels') : null;
const _bfBandRange = (brandEntry) => {
  const read = _bfBandLabels ? _bfBandLabels.brandBandRangeInUs : (typeof brandBandRangeInUs === 'function' ? brandBandRangeInUs : null);
  return read ? read(brandEntry) : (brandEntry && brandEntry.band_range);
};

// The methods a brand's `band_formula` can declare, each kept on record only.
const _BF_METHOD_KEYS = ['from_bras_size_chart', 'from_band_range_chart', 'cup_from_underbust', 'cup_from_cup_chart', 'cup_from_raw_band', 'from_size_calculator'];

/**
 * Is this chart reader DECLARED on, read strictly. Phase 166.
 *
 * Every reader below is switched on by one `band_formula` key, and every gate
 * used to read `=== true`. So a declaration spelled any other way, `"true"` or
 * `1`, switched its reader OFF without a word, and the brand was sized by the
 * generic math while its entry still looked wired: the exact state each reader's
 * own usability check exists to refuse. An absent key, or `false`, declares
 * nothing. Anything else is refused.
 *
 * @param {object} bandFormula - a brands.json entry's `band_formula`
 * @param {string} key - one of the six declaration keys (Phase 302 added from_size_calculator)
 * @returns {boolean}
 */
function _bfDeclares(bandFormula, key) {
  const value = bandFormula[key];
  if (value === undefined || typeof value === 'boolean') return value === true;
  throw new Error(`band_formula declares ${key} as ${JSON.stringify(value)}, which is neither true nor false; a declaration spelled any other way would switch its reader off without a word`);
}

function clampBandToRange(rawBand, bandRange) {
  // Phase 43: a brand entry need not document a band range, and one of them
  // does not. Nike records a band_range_note instead of a band_range because
  // its sizing is an alpha/cup system rather than a band ladder, and this
  // destructured undefined and threw.
  //
  // It was unreachable until Phase 41: brand identity came only from a
  // hostname, and nothing claimed a host selling Nike. Reading the brand off
  // a marketplace listing made Nike matchable, so the throw became live on
  // any Nike bra with a brand byline, landing in renderProductResponse's
  // catch as "Something went wrong while checking this listing" on a page
  // that used to produce an honest generic size.
  //
  // No documented range means nothing to clamp to, which is not an error.
  if (!Array.isArray(bandRange) || bandRange.length < 2) return _bfValidBands.reduce((closest, c) =>
    Math.abs(c - rawBand) < Math.abs(closest - rawBand) ? c : closest
  );
  const [min, max] = bandRange;
  const inRange = _bfValidBands.filter((b) => b >= min && b <= max);
  const candidates = inRange.length ? inRange : _bfValidBands;
  return candidates.reduce((closest, c) =>
    Math.abs(c - rawBand) < Math.abs(closest - rawBand) ? c : closest
  );
}

/**
 * Phase 357: does this entry take this project's own band, `rawBandSize()`, and
 * with it this project's own size wherever nothing else on the entry answers?
 *
 * Dan's rule: this project's own size is the default at every brand, and a
 * brand's method replaces it only where real-fit evidence shows the brand's
 * answer fits better. Phase 354 found none on file for any brand. So an entry
 * is sized as measured when it declares no method of its own:
 *
 *   - no band chart and no cup rule (`from_band_range_chart`, `cup_from_*`),
 *     and no band offset other than a flat zero. Victoria's Secret, Simone
 *     Pérèle and Felina declare `underbust_offset: 0`, and each entry's own note
 *     says that IS this project's formula. Cacique's zero offset is its
 *     calculator's whole-inch rule, which its `cup_from_raw_band` counts from,
 *     so Cacique keeps it. A grid (`from_bras_size_chart`) or calculator
 *     (`from_size_calculator`) answers first, in calculateBrandSize(); where it
 *     prints or gives nothing, the entry falls back to this project's own size,
 *     as it always has; or
 *   - `band_rule_record_only: true`. The five entries that took a brand's band
 *     offset and put this project's bust-minus-band cup on top (ThirdLove,
 *     Auden, Vanity Fair, Jockey, Honey Birdette) gave a size neither source
 *     gives, one or two cup volumes under this project's (Phase 354, Part 1).
 *     Dan's decision, Phase 357: their offsets stay recorded, as the brand's own
 *     band rule, and size nobody.
 *
 * Before Phase 357 such an entry was sized by the same zero-offset band with the
 * cup counted from the band. That was fitEngine's own formula then; this keeps
 * the two identical now that fitEngine's cup is counted from the body.
 *
 * Loud, like every other declaration: `band_rule_record_only` beside any band or
 * cup declaration, or on an entry with no band offset to record, is refused.
 *
 * @param {object} bandFormula - a brands.json entry's `band_formula`
 * @returns {boolean}
 */
function _bfBandIsMeasured(bandFormula) {
  if (_bfMethodRecordOnly(bandFormula)) return true;
  const recordOnly = _bfDeclares(bandFormula, 'band_rule_record_only');
  const ownBandOrCup = ['from_band_range_chart', 'cup_from_underbust', 'cup_from_cup_chart', 'cup_from_raw_band']
    .some((key) => _bfDeclares(bandFormula, key));
  const ownSize = ['from_bras_size_chart', 'from_size_calculator'].some((key) => _bfDeclares(bandFormula, key));
  const hasParityOffset = bandFormula.even_underbust_offset !== undefined || bandFormula.odd_underbust_offset !== undefined;
  const hasFlatOffset = bandFormula.underbust_offset !== undefined;
  if (recordOnly) {
    if (ownBandOrCup || ownSize) {
      throw new Error('band_formula declares band_rule_record_only beside a band or cup declaration; a record-only band rule sizes nobody, so nothing else on it can size either');
    }
    if (!hasParityOffset && !hasFlatOffset) {
      throw new Error('band_formula declares band_rule_record_only, but records no band offset; there is no band rule to keep on record');
    }
    return true;
  }
  return !ownBandOrCup && !hasParityOffset && (!hasFlatOffset || bandFormula.underbust_offset === 0);
}

/**
 * Phase 361: is every band or cup method this entry declares kept on record
 * only (`band_formula.method_record_only: true`)?
 *
 * Dan's rule, Phase 357's brief: this project's own size is the default at
 * every brand, and a brand's own chart, grid or calculator replaces it only
 * where real-fit evidence shows the brand's answer fits better. Phase 361 read
 * each competing brand's reviews for that evidence
 * (PHASE361_COMPETING_BRANDS_EVIDENCE_FINDINGS.md). Where they say the brand's
 * labels are ordinary, or are too thin to say, the method stays declared, as
 * the verified record of what the brand recommends, and sizes nobody: the
 * entry is sized as measured (_bfMeasuredBrandSize), and nothing it declares
 * answers first. A grid's missing cell and a calculator's refusal mean nothing
 * then, so neither is reported (Phase 380 removed the code that reported them).
 *
 * Unlike Phase 357's `band_rule_record_only`, which records an offset, this
 * sits BESIDE the declarations it keeps on record, so each one is still read
 * and still checked. Loud, like every other declaration: refused on an entry
 * that declares no method, beside `band_rule_record_only`, or beside a
 * combination no reader would accept.
 *
 * Letter-size tables (`alpha_size_table`) and a brand's own cup letters for
 * showing a size are translations, not methods, and are not touched by this:
 * Pepper's letter-sized cami is still sized by its calculator's letter chart.
 *
 * @param {object} bandFormula - a brands.json entry's `band_formula`
 * @returns {boolean}
 */
function _bfMethodRecordOnly(bandFormula) {
  if (!_bfDeclares(bandFormula, 'method_record_only')) return false;
  const declared = (key) => _bfDeclares(bandFormula, key);
  const wholeSize = ['from_bras_size_chart', 'from_size_calculator'].filter(declared);
  const band = ['from_band_range_chart'].filter(declared);
  const cup = ['cup_from_underbust', 'cup_from_cup_chart', 'cup_from_raw_band'].filter(declared);
  if (!wholeSize.length && !band.length && !cup.length) {
    throw new Error('band_formula declares method_record_only, but declares no band or cup method; there is no method to keep on record');
  }
  if (declared('band_rule_record_only')) {
    throw new Error('band_formula declares method_record_only beside band_rule_record_only; one entry keeps one kind of record');
  }
  if (wholeSize.length > 1 || (wholeSize.length && (band.length || cup.length)) || cup.length > 1) {
    throw new Error(`band_formula declares method_record_only over ${[...wholeSize, ...band, ...cup].join(', ')}, a combination no reader accepts; the record would not be one the brand's method could be`);
  }
  return true;
}

/**
 * Phase 357: the size of an entry sized as measured (_bfBandIsMeasured above).
 *
 * Inside the brand's `band_range` it is `calculateSize()` exactly, flags and
 * all. Outside it, item 3c's clamp and honest size, as for every other entry:
 * the band moves to the range's edge, the cup there is bust minus that band as
 * it always was, and the honest size is `calculateSize()`'s.
 *
 * @returns {{band:number, cup:string, label:string}} calculateBrandSize()'s shape
 */
function _bfMeasuredBrandSize(underbustInches, bustInches, brandEntry) {
  const measured = _bfCalculateSize(underbustInches, bustInches);
  const raw = _bfRawBandSize(underbustInches);
  // Phase 478: read in US bands, so a range in the brand's own numbers holds her too.
  const range = _bfBandRange(brandEntry);
  const band = clampBandToRange(raw, range);
  if (band === measured.band) return measured;
  const size = { band, cup: _bfCalculateCupSize(bustInches, band), label: '' };
  size.label = `${band}${size.cup}`;
  if (measured.beyondLadder) {
    size.beyondLadder = true;
    size.trueDifference = measured.trueDifference;
  }
  size.bandClamped = band < measured.band ? 'above' : 'below';
  size.brandBandLimit = Array.isArray(range) && range.length >= 2
    ? (size.bandClamped === 'above' ? range[1] : range[0])
    : null;
  // PHASE 360: below the ladder's floor her honest size is her own, at her own
  // band (fitEngine.js SUB_LADDER_BANDS), not the 28 it is sized at elsewhere.
  const honest = measured.belowBandFloor || measured;
  size.honestBand = honest.band;
  size.honestCup = honest.cup;
  size.honestLabel = honest.label;
  if (measured.beyondBandLadder) {
    size.beyondBandLadder = true;
    size.trueBand = measured.trueBand;
    size.trueUnderbust = measured.trueUnderbust;
  }
  return size;
}

/**
 * A brand's size for her: Measured's own, held inside the brand's `band_range`
 * (_bfMeasuredBrandSize above), the shape of fitEngine.calculateSize().
 *
 * Phase 380: every method a brand declares is kept on record only
 * (`method_record_only`, Phase 361) or its band rule is (`band_rule_record_only`,
 * Phase 357), so the size is Measured's at every brand, as it has been since
 * Phase 361. An entry declaring a method that is not on record only, or a band
 * offset that is not, would be asking for code that no longer exists: it is
 * refused, loudly, rather than sized as if it said nothing. Each declaration is
 * still read strictly (_bfDeclares), so a misspelt one is refused too.
 *
 * @param {number} underbustInches
 * @param {number} bustInches
 * @param {object} brandEntry - a brands.json brand entry with a `band_formula`
 * @returns {{band:number, cup:string, label:string}}
 */
function calculateBrandSize(underbustInches, bustInches, brandEntry) {
  const formula = brandEntry.band_formula;
  const declared = _BF_METHOD_KEYS.filter((key) => _bfDeclares(formula, key));
  if (declared.length && !_bfMethodRecordOnly(formula)) {
    throw new Error(`band_formula declares ${declared.join(', ')} without method_record_only; a brand's own method sizes nobody until a phase brings it back with fit evidence (RULEBOOK.md)`);
  }
  if (!_bfBandIsMeasured(formula)) {
    throw new Error('band_formula declares a band offset that is not kept on record only (band_rule_record_only); a brand\'s own band rule sizes nobody until a phase brings it back with fit evidence (RULEBOOK.md)');
  }
  return _bfMeasuredBrandSize(underbustInches, bustInches, brandEntry);
}

/**
 * Does this brand have a REAL, published, live-verified band formula?
 *
 * Phase 69 (real bug, introduced by Phase 68 and caught while ordering
 * the brand roster). Path 2's gate originally asked only whether a
 * `band_formula` object existed alongside `formula_verified_live`. Six
 * brands pass that and must not: the Hanesbrands cluster carries
 * `band_formula: { published: false, note: "CORRECTED ..." }`, an object
 * whose entire purpose is to RECORD THAT THE FORMULA CLAIM WAS
 * WITHDRAWN after an audit found it unsupported. Reading the presence of
 * that object as evidence of a formula inverts the meaning of the audit
 * that created it, and it granted top-tier confidence to Bali, Hanes,
 * Playtex, Warner's, Maidenform and Lilyette on the strength of a
 * formula this project had already concluded does not exist.
 *
 * `formula_verified_live` alone was never sufficient either. On those
 * six it is true and means "we verified, live, that there is nothing
 * published here", which is the opposite of what path 2 needs.
 *
 * So this asks for all three, and the offsets are the load-bearing part:
 * a real offset field, `published` not explicitly false, and live
 * verification of it.
 *
 * Phase 129: a declared band chart (shape D) does NOT open this gate, by
 * design rather than by omission. Every declaring entry keeps `published:
 * false` and carries no offset field, so nothing below changed. Wiring a
 * chart changes the band a shopper is given; whether that earns a tier is a
 * separate decision this project leaves to a human looking at the entry.
 * Phase 130's `cup_from_underbust` opens nothing either, for the same reason.
 *
 * @param {object|null} brandEntry - a brands.json entry
 * @returns {boolean}
 */
function hasVerifiedBandFormula(brandEntry) {
  // PHASE 357: unchanged for an entry whose band rule is record-only
  // (band_rule_record_only): the rule was verified, and Dan's instruction was
  // not to move confidence tiers. The size is this project's own there, and
  // hasRecordOnlyBandRule() below is how the copy knows to say so.
  const formula = brandEntry && brandEntry.band_formula;
  if (!formula || formula.published === false) return false;
  const hasOffset = formula.underbust_offset !== undefined
    || formula.even_underbust_offset !== undefined
    || formula.odd_underbust_offset !== undefined;
  return hasOffset && brandEntry.formula_verified_live === true;
}

/**
 * Phase 357: is this entry's band rule kept on record only
 * (`band_formula.band_rule_record_only: true`)? Such an entry is sized with
 * this project's own size (_bfBandIsMeasured), while hasVerifiedBandFormula()
 * still grants its tier. popup.js hands this to the copy, which must then not
 * say the size came from the brand's own sizing.
 *
 * @param {object|null} brandEntry - a brands.json entry
 * @returns {boolean}
 */
function hasRecordOnlyBandRule(brandEntry) {
  const formula = brandEntry && brandEntry.band_formula;
  return !!formula && _bfDeclares(formula, 'band_rule_record_only');
}

/**
 * Phase 364 (Dan's decision on Phase 361's Cacique item): was this entry's
 * verified band rule verified at whole-inch measurements only
 * (`band_formula.verified_whole_inch_only: true`)? Cacique's calculator takes
 * whole inches and agrees with Measured's own size on every whole-inch body;
 * on a fractional one it answers nothing, so nothing verified the size there.
 * styleAdjustment.js verifiedFormulaConfidence() then grants the verified tier
 * only where both measurements are whole inches. Loud like every declaration,
 * and only beside a rule hasVerifiedBandFormula() passes: on any other entry
 * it would limit nothing, which is a declaration that says something false.
 *
 * @param {object|null} brandEntry - a brands.json entry
 * @returns {boolean}
 */
/**
 * Phase 364: are this entry's band and cup methods kept on record only
 * (`band_formula.method_record_only: true`, Phase 361)? For
 * src/crossRetailerRouting.js, which ranks destinations by verification only
 * where the verified rule still sets the size.
 *
 * @param {object|null} brandEntry - a brands.json entry
 * @returns {boolean}
 */
function hasRecordOnlyMethod(brandEntry) {
  const formula = brandEntry && brandEntry.band_formula;
  return !!formula && _bfMethodRecordOnly(formula);
}

function hasWholeInchOnlyVerification(brandEntry) {
  const formula = brandEntry && brandEntry.band_formula;
  if (!formula || !_bfDeclares(formula, 'verified_whole_inch_only')) return false;
  if (!hasVerifiedBandFormula(brandEntry)) {
    throw new Error('band_formula declares verified_whole_inch_only on a rule hasVerifiedBandFormula() does not pass; there is no verified tier for it to limit');
  }
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    calculateBrandSize,
    clampBandToRange,
    hasVerifiedBandFormula,
    hasRecordOnlyBandRule,
    hasWholeInchOnlyVerification,
    hasRecordOnlyMethod,
    bandIsMeasured: _bfBandIsMeasured,
  };
}
