/**
 * Measured — multi-garment-type size breakdown
 *
 * The main popup shows one "true" band/cup size, but that number only
 * really applies to everyday/underwire-style bras — sports bras,
 * bralettes, nursing bras, and shapewear are sized completely
 * differently. This module computes a row per entry in
 * garment-types.json from the SAME stored raw measurements, without
 * fabricating a number where the underlying sizing system genuinely
 * can't produce one honestly (sports_compression without a specific
 * listing's own chart, shapewear's brand-specific jump sizing).
 *
 * Pure and Node-testable, same guarded-module.exports pattern as
 * every other module here.
 */

const _gtsFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
const _gtsCalculateSize = _gtsFitEngine ? _gtsFitEngine.calculateSize : calculateSize;
// Phase 382 (S28): the bralette row is the usual letter conversion, the
// consensus of the brand letter charts on file (principle 4), no longer
// Victoria's Secret's own table standing in for every brand ("Curvy XXL" at
// 44"/50").
const _gtsLetterConsensusFor = (typeof module !== 'undefined' && module.exports) ? require('./letterConsensus').letterConsensusFor : letterConsensusFor;

/**
 * Phase 382 (S28): past either ladder the card names no size ("34O+", "54+",
 * "≤28": styleAdjustment.js), and this breakdown shows the same label, with no
 * letter looked up from a band or cup the ladder clamped. It showed "34O" and
 * "54I".
 */
function pastLadderLabel(base) {
  if (base.beyondBandLadder) return base.trueBand < base.band ? `≤${base.band}` : `${base.band}+`;
  if (base.beyondLadder) return `${base.label}+`;
  return null;
}

// The example_bucket_table in garment-types.json uses "E"/"F" (UK-style
// naming) for what this project calls "DD"/"DDD" everywhere else —
// normalize before comparing so the two conventions don't silently
// fail to match.
const CUP_ALIASES = { E: 'DD', F: 'DDD' };
function normalizeCupLabel(cup) {
  return CUP_ALIASES[cup] || cup;
}

/**
 * Buckets a band/cup into the S/M/L/etc. letter used by
 * sports_compression's reference example_bucket_table (the Nike-style
 * alpha+cup pattern). Returns null if the combination falls outside
 * what this illustrative table covers — callers should render that as
 * "check the listing's own chart," not guess.
 */
function bucketSportsCompression(band, cup, exampleBucketTable) {
  for (const bucketLabel of Object.keys(exampleBucketTable)) {
    const rule = exampleBucketTable[bucketLabel];
    if (!rule) continue;
    const bands = Array.isArray(rule.band) ? rule.band : [rule.band];
    if (!bands.includes(band)) continue;

    const cupList = rule.cup_by_band ? rule.cup_by_band[String(band)] : rule.cup;
    if (!cupList) continue;

    if (cupList.map(normalizeCupLabel).includes(cup)) return bucketLabel;
  }
  return null;
}

function rowForGarmentType(garmentType, base, styleModifiers) {
  const { id, display_name: displayName, sizing_system: sizingSystem } = garmentType;
  const pastLadder = pastLadderLabel(base);

  if (sizingSystem === 'band_cup') {
    if (pastLadder) return { id, displayName, label: pastLadder, note: garmentType.recommendation_language || '' };
    // Phase 364, Part 4: a body below the band ladder (Phase 360) is named at
    // her own band, as the main card names her, with the 28 most stores sell
    // her in beside it. The letter rows below still read the 28, the size
    // every letter table has a row for.
    if (base.belowBandFloor) {
      const own = base.belowBandFloor;
      const sister = own.steps === 1 ? `your sister size at band 28, ${base.label}` : `at band 28, ${base.label}`;
      return { id, displayName, label: own.label, note: `Band ${own.band} is below the smallest band most stores make; ${sister}, holds the same cup volume.` };
    }
    return { id, displayName, label: base.label, note: garmentType.recommendation_language || '' };
  }

  if (sizingSystem === 'jump_sized') {
    // No jump-size conversion table exists anywhere in this project's
    // data — inventing one would be a fabricated number, not a
    // calculation, so this row says so plainly instead.
    // Phase 458: the row says so in place of a size (it showed "See size chart").
    return { id, displayName, label: null, noSizeLabel: 'Read on each listing', note: 'Jump-sized (XXS to 4X), not band/cup based.' };
  }

  if (sizingSystem === 'alpha_range_bucket' && id === 'bralette_wireless') {
    // Phase 382 (S28): the usual letter conversion (src/letterConsensus.js),
    // the letter most brand charts on file give her size, as a listing of an
    // unknown seller answers. It read styleModifiers.json's bralette table,
    // Victoria's Secret's own, for every brand. No usual letter for her cell:
    // `label: null`, which renderGarmentBreakdown() shows as "No letter size" (Phase 458:
    // was "See size chart"; the card never sends her to a chart, Dan's rule of 2026-10-22).
    const rule = styleModifiers.bralette;
    const usual = pastLadder ? null : _gtsLetterConsensusFor(base.band, base.cup, null, null);
    return { id, displayName, label: usual ? usual.label : null, note: rule.note };
  }

  if (sizingSystem === 'alpha_range_bucket' && id === 'sports_compression') {
    // Phase 458 (Dan's standing rule, 2026-10-22: the card gives the answer): past the
    // reference table, the usual letter, as the bralette row gives it; it said "See size
    // chart" and "Check the listing's own size chart".
    const fromTable = pastLadder ? null : bucketSportsCompression(base.band, base.cup, garmentType.example_bucket_table);
    const usual = (pastLadder || fromTable) ? null : _gtsLetterConsensusFor(base.band, base.cup, null, null);
    const label = fromTable || (usual ? usual.label : null);
    // Phase 382 (S28): garment-types.json's confidence_note is a note to this
    // project ("...tier 2 at best..."), never a line for her.
    return {
      id,
      displayName,
      label,
      note: label ? '' : 'No letter size for your measurements.',
    };
  }

  // Phase 458: a bandeau, sold in letters, gets the usual letter too (it showed "See size chart").
  if (sizingSystem === 'alpha_range_bucket' && id === 'bandeau') {
    const usual = pastLadder ? null : _gtsLetterConsensusFor(base.band, base.cup, null, null);
    return { id, displayName, label: usual ? usual.label : null, note: usual ? '' : 'No letter size for your measurements.' };
  }

  // sports_impact_level (sizing_system: 'not_applicable') is filtered
  // out by the caller before this function is ever reached — it isn't
  // a size at all, per the doc's own words: "surface as a secondary
  // recommendation, not folded into the size output."
  return { id, displayName, label: null, note: '' };
}

/**
 * @param {number} underbust
 * @param {number} bust
 * @param {object} garmentTypesDoc - parsed garment-types.json
 * @param {object} styleModifiers - parsed styleModifiers.json
 * @returns {Array<{id:string, displayName:string, label:string|null, note:string}>}
 */
function calculateAllGarmentTypeSizes(underbust, bust, garmentTypesDoc, styleModifiers) {
  const base = _gtsCalculateSize(underbust, bust);
  return garmentTypesDoc.garment_types
    .filter((gt) => gt.sizing_system !== 'not_applicable')
    .map((gt) => rowForGarmentType(gt, base, styleModifiers));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculateAllGarmentTypeSizes, bucketSportsCompression };
}
