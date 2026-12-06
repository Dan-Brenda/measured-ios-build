/**
 * Measured — grid-availability projection
 *
 * Computing an "ideal" size isn't enough — a specific product listing
 * only sells some subset of bands and cups. This module takes a
 * style-adjusted size and the actual band/cup options scraped off a
 * live product page, and finds the closest sizes that are really for
 * sale there — always giving an honest, ranked answer when the grid
 * has any usable data at all, and only giving up entirely when the
 * scraped grid itself is empty or unusable, or (Phase 349) when nothing
 * in stock is within MAX_SUBSTITUTE_INCHES of the shopper's own size, or
 * (Phase 366) on her own band within MAX_SAME_BAND_CUP_STEPS cup sizes, or
 * (Phase 367) on another band, anything but a true sister size one band away.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as
 * fitEngine.js/styleAdjustment.js.
 */

const _szFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
const _szK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
const _szCupLetters = _szFitEngine ? _szFitEngine.CUP_LETTERS : CUP_LETTERS;
const _szValidBands = _szFitEngine ? _szFitEngine.VALID_BANDS : VALID_BANDS;
// Phase 360: bands below the ladder a body is sized in (fitEngine.js), read on
// a grid and counted in band steps like any other band.
const _szSubLadderBands = _szFitEngine ? _szFitEngine.SUB_LADDER_BANDS : SUB_LADDER_BANDS;
// Null for anything else: band 26's index is -1, so -1 cannot mean "not a band".
const _szBandIndex = (band) => ((_szValidBands.includes(band) || _szSubLadderBands.includes(band)) ? (band - _szValidBands[0]) / 2 : null);

const MAX_CANDIDATES = _szK.MAX_CANDIDATES;

// Priority order candidates are picked in, per the spec's own
// instruction: "prioritize true sister sizes first, then same-band
// cup swaps, then anything else in range." This is a real design
// choice, not incidental — raw index-distance alone would rank a true
// sister-size trade (2 steps by construction: band+1/cup-1) BEHIND a
// same-band or band-only swap (1 step), even though sister-sizing is
// the volume-preserving substitution this app trusts everywhere else.
// Category-first, distance-second is what actually implements the
// spec's stated priority.
const CATEGORY_ORDER = _szK.CATEGORY_ORDER;

/**
 * Phase 345: how many band steps a substitute may spend and still be ranked
 * by CATEGORY_ORDER.
 *
 * CATEGORY_ORDER had no distance term, so "prefer the volume-exact size"
 * became "spend any amount of band to keep the volume exact". Phase 337
 * measured it over every brand store that publishes its catalogue
 * (audits/sister-size-distance-cost.js): 3,987 shoppers sent to a sister size
 * 2 or more bands away, up to 16 inches of band, and Curvy Kate's Everymove
 * multiway sending a 30M shopper to 42G and a 42H shopper to 30N, each with a
 * size one cup letter off on her own band in stock.
 *
 * One band step is the line this project already drew. fitEngine.js's
 * getSisterSizes() names exactly one sister size each way, one band away, and
 * sizeOverride.js rates a chosen sister size 'Good match' only one band away
 * and calls anything further "further from that than a sister size". This
 * module was the one place that did not. audits/band-step-cap-derivation.js
 * measured it: of 2,451 sister sizes picked two bands (4 inches) away, 1,735
 * had an in-stock size costing fewer inches, 1,528 of those one or two cup
 * letters off on her own band, or one band and one cup letter off.
 *
 * Within the cap nothing changes: a sister size one band away still ranks
 * first, ahead of a size on her own band one cup letter off, which is the
 * owner's decision recorded in Phase 337. Past it, see bandStepCost().
 */
const MAX_BAND_SUBSTITUTION_STEPS = _szK.MAX_BAND_SUBSTITUTION_STEPS;

/**
 * Phase 345: what a candidate costs past the cap, in inches of tape: 2 per
 * band step (one band size is 2 inches of ribcage) and 1 per cup letter of
 * volume error (bandDiff + cupDiff, zero for a sister size at any distance,
 * the coordinate Phase 337 split out).
 *
 * Not the `distance` field. That counts |bandDiff| + |cupDiff|, which charges
 * a sister size for the cup step that preserves its volume: ranked by it past
 * the cap, a sister size 2 bands away (4 inches, volume exact) lost to a size
 * the same 2 bands away and 2 cup letters of volume off, and the replayed pick
 * was beaten on both band and volume by another in-stock size 2,158 times,
 * against 65 ranked by this.
 */
function bandStepCost(bandDiff, cupDiff) {
  return 2 * Math.abs(bandDiff) + Math.abs(bandDiff + cupDiff);
}

/**
 * Phase 349: the most a substitute may cost, in bandStepCost() inches, and
 * still be offered at all. The owner's decision, from four candidates the
 * data was replayed at (audits/band-cup-outer-limit-derivation.js).
 *
 * Phase 345's cap decides which size is PREFERRED and set no outer limit:
 * whatever the cheapest in-stock size cost, it was headlined under "This size
 * is in stock". Over every brand store that publishes its catalogue that was
 * up to 26 inches: a 44I shopper offered 30D, 14 inches of band and 12 cup
 * letters of volume away. The letter path has refused past a line since Phase
 * 305 (alphaSizeAvailability.js MAX_ALPHA_SUBSTITUTION_DISTANCE), and in these
 * inches its line falls between 3 and 6: one letter step, which it offers, is
 * about one band step and one cup letter of volume (3); two, which it refuses,
 * are 6. Four is the smallest line that leaves Phase 345's ranking past its
 * cap anything to rank. Three refuses everything past one band step, which is
 * a band-step count again.
 *
 * At four, of 24,390 moved shoppers, 5,759 are refused (6.3% of all 90,751
 * shoppers; the letter path refuses 8.8% of its own). Refused: every size two
 * or more bands away with any volume error, and every size on her own band
 * five or more cup letters off. Still offered: a sister size exactly two bands
 * away, 716 of them, as the closest available size, rated "Uncertain".
 */
const MAX_SUBSTITUTE_INCHES = _szK.MAX_SUBSTITUTE_INCHES;

/**
 * Phase 366: on her own band, the most cup sizes a substitute may be from hers
 * and still be offered. The owner's decision, 2026-09-27.
 *
 * Phase 365's retailer readers made it visible: at Macy's, Goddess offered 34J
 * to a 34G shopper whose size isn't made in the colour shown, three cup sizes
 * up on her own band. That is 3 inches, inside the 4-inch limit, and Phase
 * 360's badge already rated it Limited Data. Shoppers buy the big number and
 * don't read the badge, so a size the badge calls a poor fit on her own band is
 * no longer offered. Past one cup size she is shown her own size, not available
 * here, and the closest size is named, Phase 349's refusal. Nothing else is
 * offered in its place (the owner's answer to the measurement; see the block in
 * findAvailableReadableSize()).
 *
 * Only her own band. A true sister size and every rule about other bands
 * (Phase 345's cap, Phase 349's limit) are unchanged, per the decision.
 */
const MAX_SAME_BAND_CUP_STEPS = _szK.MAX_SAME_BAND_CUP_STEPS;

function substituteCost(candidate) {
  return bandStepCost(candidate.bandDiff, candidate.cupDiff);
}

/**
 * Phase 380, Stage 3: the one "closest size in stock" search, which Phase 345's
 * band cap, Phase 349's outer limit and every refusal's named size all use.
 * The in-stock size costing the fewest inches of tape (substituteCost()); a tie
 * keeps `lead` (the category-first pick), then the size spending less band,
 * then the first found. The tie rule stays as it is (scope section 6, item 4,
 * Dan's: keep).
 *
 * @param {object[]} inStock - the in-stock candidates, with bandDiff and cupDiff
 * @param {object} lead - the pick a tie keeps
 * @returns {object}
 */
function cheapestInStock(inStock, lead) {
  return inStock.reduce((keep, c) => {
    if (substituteCost(c) !== substituteCost(keep)) return substituteCost(c) < substituteCost(keep) ? c : keep;
    if (keep === lead) return keep;
    return Math.abs(c.bandDiff) < Math.abs(keep.bandDiff) ? c : keep;
  }, lead);
}

function isSisterRelation(relation) {
  return relation === 'sister-size-up' || relation === 'sister-size-down';
}

/**
 * Phase 453: a candidate too far from her size to lead (more than MAX_LEAD_STEPS
 * steps, sizingConstants.js sizeSteps()). Steps count her cups' volume, so her
 * sister size one band away is one step, the same cup letter a band away two.
 *
 * @param {{bandDiff:number, cupDiff:number}} candidate
 * @returns {boolean}
 */
function tooFarToLead(candidate) {
  return _szK.sizeSteps(candidate.bandDiff, candidate.bandDiff + candidate.cupDiff) > _szK.MAX_LEAD_STEPS;
}

// Phase 345: a sister size past the cap is not presented as one. It keeps its
// place in the list but reads as the closest available size, with that
// relation's note and rating, the same as any other size that is not a clean
// trade.
function pastBandCap(candidate) {
  if (!isSisterRelation(candidate.relation) || Math.abs(candidate.bandDiff) <= MAX_BAND_SUBSTITUTION_STEPS) return candidate;
  const relation = 'nearest-available';
  return { ...candidate, relation, note: noteForRelation(relation, candidate.cupDiff), confidence: rateCandidateConfidence(relation) };
}

// The result's candidate shape is unchanged: the two diffs are working fields.
function withoutDiffs({ bandDiff, cupDiff, ...candidate }) {
  return candidate;
}

function categoryOf(relation) {
  if (relation === 'sister-size-up' || relation === 'sister-size-down') return 'sister';
  if (relation === 'same-band-larger-cup' || relation === 'same-band-smaller-cup') return 'same-band';
  if (relation === 'band-up-same-cup' || relation === 'band-down-same-cup') return 'band-only';
  return 'nearest';
}

/**
 * Classifies how a candidate size relates to the true (style-adjusted)
 * size, using the same band/cup-index invariant fitEngine.getSisterSizes
 * and styleAdjustment.normalizeCupToBand already rely on.
 */
function classifyRelation(bandDiff, cupDiff) {
  if (bandDiff === 0 && cupDiff === 0) return 'exact';
  if (bandDiff !== 0 && cupDiff === -bandDiff) return bandDiff > 0 ? 'sister-size-up' : 'sister-size-down';
  if (bandDiff === 0 && cupDiff !== 0) return cupDiff > 0 ? 'same-band-larger-cup' : 'same-band-smaller-cup';
  if (cupDiff === 0 && bandDiff !== 0) return bandDiff > 0 ? 'band-up-same-cup' : 'band-down-same-cup';
  return 'nearest-available'; // not a clean trade in either axis alone
}

/**
 * Qualitative-only confidence for a candidate substitution — reuses
 * styleAdjustment.js's existing three-label vocabulary rather than
 * inventing new tiers. A sister-size trade preserves actual cup
 * volume exactly, so it's rated as confidently as an exact match. A
 * same-band cup swap keeps the primary "does it wrap my ribcage
 * correctly" dimension exact while only cup volume shifts — a real
 * but bounded compromise. A band-only shift (same cup LETTER,
 * different band) actually changes real volume AND band tightness at
 * once, which is a bigger, less predictable compromise than either of
 * the above — hence it's rated lowest, alongside the generic
 * catch-all "nearest available" relation.
 */
function rateCandidateConfidence(relation) {
  if (relation === 'exact' || relation === 'sister-size-up' || relation === 'sister-size-down') return 'Good match';
  if (relation === 'same-band-larger-cup' || relation === 'same-band-smaller-cup') return 'Likely fits';
  return 'Uncertain, check size chart';
}

/**
 * Phase 360: the fit ratings, strongest first, the same four sizeOverride.js
 * rates a chosen size on.
 */
const RATING_LADDER = _szK.RATING_LADDER;

/**
 * Phase 360: how well a substitute fits her, as a ceiling on the badge.
 *
 * The owner's decision, 2026-09-26, from the replay in
 * audits/substitute-badge-derivation.js (mapping B):
 *   - a true sister size one band away holds her cup volume and keeps her own
 *     size's badge: no ceiling. Past one band (Phase 345) it is already
 *     relabelled 'nearest-available' and reaches the last line;
 *   - her own band, ONE cup letter off: at most 'Likely fits' (Possible Match);
 *   - her own band, two or more cup letters off: 'Uncertain, check size chart'
 *     (Limited Data). Phase 366: two or more is no longer offered at all
 *     (MAX_SAME_BAND_CUP_STEPS), so only a caller ranking outside
 *     findAvailableSize() can reach this;
 *   - a letter size one step away (the letter path's reach, Phase 305): at most
 *     'Likely fits';
 *   - anything else, a band-only trade or a size moved on both axes:
 *     'Uncertain, check size chart'. Phase 367: no longer offered at all on
 *     another band either; only a one-band sister size is.
 * That is sizeOverride.js resolveSizeOverride()'s rule for a size the shopper
 * picks, except for the sister size, which that layer caps at 'Good match'.
 * rateCandidateConfidence() above is not changed: it rates any same-band size
 * 'Likely fits', which is the ranking's business, not the badge's.
 *
 * @param {{relation:string, band?:number, cup?:string}} candidate - the size shown
 * @param {{band?:number, cup?:string}|null} trueSize - her own size, this project's letters
 * @returns {string|null} a rating, or null for no ceiling
 */
function substituteRatingCeiling(candidate, trueSize) {
  if (!candidate || candidate.relation === 'exact') return null;
  const sameBand = candidate.relation === 'same-band-larger-cup' || candidate.relation === 'same-band-smaller-cup';
  const steps = (sameBand && trueSize && _szCupLetters.includes(trueSize.cup) && _szCupLetters.includes(candidate.cup))
    ? Math.abs(_szCupLetters.indexOf(candidate.cup) - _szCupLetters.indexOf(trueSize.cup))
    : null;
  // Phase 430 (the rating rework, Dan's decision 3): a size that isn't exactly
  // hers is Good Match at most, her true sister size included (until now it kept
  // her own badge, which was itself Possible Match where her size wasn't in stock).
  return ratingCeiling(candidate.relation, steps, { sisterCeiling: SISTER_SIZE_CEILING });
}

/** Phase 430: the most a size that isn't exactly hers is rated (Good Match). */
const SISTER_SIZE_CEILING = 'Likely fits';

/**
 * Phase 380, Stage 3: the one rule for how a size other than hers is rated
 * against her own: the ceiling on its badge, by how it relates to her size.
 * A substitute (substituteRatingCeiling()) and a size she picks herself
 * (sizeOverride.js) are both rated by it; the two differences between them
 * are options, not second copies of the rule.
 *   - her own size: no ceiling;
 *   - a true sister size: `sisterCeiling` (Phase 430: 'Likely fits', Good Match,
 *     for a substitute and a size she picks alike; until then a substitute kept
 *     her own badge; at most 'Good match' for a size she picks, B32, Dan's);
 *   - her own band, one cup letter off, or a letter size one step away: at
 *     most 'Likely fits';
 *   - anything else: 'Uncertain, check size chart'.
 * `distanceCounts`: a sister size past one band, or a letter size past one
 * letter, is 'Uncertain' too. A size she picks can be any distance from hers;
 * a substitute is never offered past one step (MAX_BAND_SUBSTITUTION_STEPS,
 * MAX_ALPHA_SUBSTITUTION_DISTANCE), so its rule need not count.
 *
 * @param {string} relation - classifyRelation()'s, or 'size-up'/'size-down'/'unordered' for a letter
 * @param {number|null} steps - how far: bands for a sister size, cup letters on her band, letters for a letter size; null when unknown
 * @param {{sisterCeiling?:string|null, distanceCounts?:boolean}} [options]
 * @returns {string|null} a rating, or null for no ceiling
 */
function ratingCeiling(relation, steps, options) {
  const { sisterCeiling = null, distanceCounts = false } = options || {};
  if (relation === 'exact') return null;
  const withinOne = steps === 1;
  if (isSisterRelation(relation)) return (!distanceCounts || withinOne) ? sisterCeiling : 'Uncertain, check size chart';
  if (relation === 'same-band-larger-cup' || relation === 'same-band-smaller-cup') return withinOne ? 'Likely fits' : 'Uncertain, check size chart';
  if (relation === 'size-up' || relation === 'size-down') return (!distanceCounts || withinOne) ? 'Likely fits' : 'Uncertain, check size chart';
  return 'Uncertain, check size chart';
}

/**
 * Phase 380, Stage 3: the weaker of a rating and a ceiling, the one place a
 * badge is capped against the ladder. What happens to a badge that is not a
 * fit rating is the one other difference between the two callers:
 *   - 'keep' (the size shown, Phase 360): "Not carried here" and the other
 *     non-ratings state a fact, not a fit, and are returned as they are;
 *   - 'lowest' (a size she picks): nothing about another size carries over to
 *     it, so it gets the lowest rating, 'Uncertain, check size chart'.
 *
 * @param {string|null} rating
 * @param {string|null} ceiling - ratingCeiling()'s
 * @param {{nonRating?:'keep'|'lowest'}} [options]
 * @returns {string|null}
 */
function capRating(rating, ceiling, options) {
  if (!ceiling) return rating;
  const lowest = options && options.nonRating === 'lowest';
  const rung = RATING_LADDER.indexOf(rating);
  if (rung === -1) return lowest ? 'Uncertain, check size chart' : rating;
  return RATING_LADDER.indexOf(ceiling) > rung ? ceiling : rating;
}

/**
 * Phase 360: the badge for the size actually shown. Where her own size leads,
 * her own size's badge, unchanged. Where a substitute leads, the weaker of that
 * badge and substituteRatingCeiling(), so a substitute never reads stronger
 * than her own size. A badge that is not a fit rating ("Not carried here",
 * "Beyond our range" and the rest) states a fact, not a fit, and is returned
 * as it is.
 *
 * @param {string|null} ownRating - the badge her own size earns on this listing
 * @param {object|null} candidate - the size in the headline (gridResult.candidates[0])
 * @param {{band?:number, cup?:string}|null} trueSize - her own size
 * @returns {string|null}
 */
function ratingForSizeShown(ownRating, candidate, trueSize) {
  return capRating(ownRating, substituteRatingCeiling(candidate, trueSize));
}

/**
 * Phase 360: how far the size shown is from hers, for the "Why" sentence
 * (badgeCopy.js substituteGapSentence()), the owner's request of 2026-09-26.
 * Band steps are counted from the band numbers, two inches each, so a band
 * below this project's ladder (Phase 360's 26) counts like any other.
 *
 * @param {object|null} candidate - the size in the headline
 * @param {{band?:number, cup?:string}|null} trueSize - her own size
 * @returns {{bandDiff:number, cupDiff:number, volumeDiff:number}|{letterSteps:number}|null}
 */
function substituteGap(candidate, trueSize) {
  if (!candidate || candidate.relation === 'exact') return null;
  if (candidate.relation === 'size-up' || candidate.relation === 'size-down') {
    return (typeof candidate.distance === 'number' && candidate.distance > 0)
      ? { letterSteps: candidate.relation === 'size-up' ? candidate.distance : -candidate.distance }
      : null;
  }
  if (!trueSize || typeof candidate.band !== 'number' || typeof trueSize.band !== 'number') return null;
  const cupDiff = _szCupLetters.indexOf(candidate.cup) - _szCupLetters.indexOf(trueSize.cup);
  if (!_szCupLetters.includes(candidate.cup) || !_szCupLetters.includes(trueSize.cup)) return null;
  const bandDiff = (candidate.band - trueSize.band) / 2;
  return { bandDiff, cupDiff, volumeDiff: bandDiff + cupDiff };
}

/**
 * The reason carried on each candidate as `note`.
 *
 * Phase 250 (scope item 3g): each sentence now says why the trade is a
 * reasonable one, with the same reasoning badgeCopy.js's
 * substitutionReasonPhrase() gives. Found while doing it: this note is not
 * rendered anywhere. The popup's "Why" sentence uses that phrase, and the
 * nearby-sizes list uses popup.js's shortReasonForRelation(). This is kept
 * in step with them because it is the result's own record of the reason.
 *
 * Nothing here says whether the shopper's size is never made or sold out.
 * The grid this module is given cannot say: the page reader drops a
 * sold-out size, so both are simply absent. The popup says it, from a
 * Shopify store's own variant list, where one was read.
 */
function noteForRelation(relation, cupDiff) {
  const steps = Math.abs(cupDiff);
  const word = steps === 1 ? 'letter' : 'letters';
  switch (relation) {
    case 'exact':
      return '';
    case 'sister-size-up':
      return 'True sister size: same cup volume, bigger band. Cup letters are sized relative to the band, so the cup holds the same.';
    case 'sister-size-down':
      return 'True sister size: same cup volume, smaller band. Cup letters are sized relative to the band, so the cup holds the same.';
    case 'same-band-larger-cup':
      return `Same band as your size, ${steps} cup ${word} up. The band does most of the supporting, and it stays as calculated.`;
    case 'same-band-smaller-cup':
      return `Same band as your size, ${steps} cup ${word} down. The band does most of the supporting, and it stays as calculated.`;
    case 'band-up-same-cup':
      return 'Same cup letter, bigger band, the closest this item comes to your size. Will run looser around the ribcage.';
    case 'band-down-same-cup':
      return 'Same cup letter, smaller band, the closest this item comes to your size. Will run tighter around the ribcage.';
    default:
      return 'Closest available size, not a true sister size. Expect a different fit.';
  }
}

// Phase 442: the true sister sizes one band from hers among `found` (looser band first).
function sistersOneBandAway(found) {
  return found.filter((c) => isSisterRelation(c.relation) && Math.abs(c.bandDiff) === MAX_BAND_SUBSTITUTION_STEPS)
    .sort((x, y) => y.bandDiff - x.bandDiff).map((c) => withoutDiffs(c));
}

/**
 * Phase 466 (Dan's brief, item 2): of her two sister sizes the same distance
 * away, both in stock, whether `a` is hers to lead over `b`: the one whose band
 * is nearer her underbust measurement, in inches; at the same distance, the
 * looser band (as 442's lists put it first). Was the first found, which on a
 * page listing its bands from the smallest was always the firmer. With no
 * measurement (a caller sizing no body), the first found, as before.
 *
 * @param {{band:number}} a
 * @param {{band:number}} b
 * @param {number} [underbust]
 * @returns {boolean}
 */
function nearerSister(a, b, underbust) {
  if (typeof underbust === 'number' && Number.isFinite(underbust)) {
    const da = Math.abs(a.band - underbust);
    const db = Math.abs(b.band - underbust);
    if (da !== db) return da < db;
    return a.band > b.band;
  }
  return false;
}

function withLabel(node) {
  return { ...node, label: `${node.band}${node.cup}` };
}

/**
 * @param {{band:number, cup:string}} styleAdjustedSize
 * @param {{availableBands:number[], availableCups:string[], availablePairs?:string[]}} grid - scraped from the live DOM
 * @returns {{
 *   status: 'exact'|'substituted'|'approximate'|'out-of-range',
 *   trueSize: {band:number, cup:string, label:string},
 *   candidates: Array<{band:number, cup:string, label:string, relation:string, distance:number, note:string, confidence:string}>,
 *   note: string
 * }}
 */
function findAvailableSize(styleAdjustedSize, grid) {
  const result = findAvailableReadableSize(styleAdjustedSize, grid);
  // Phase 360: nor when the store's own answer has nothing in stock at all:
  // an unread letter cannot be in stock where nothing is.
  if (result.status === 'exact' || result.nothingInStock) return result;
  // Phase 353: the listing may offer, in stock, a cup letter the reader
  // could not read, which may be this size. Recorded on the
  // result so the popup can say so, and nothing about the pick changes.
  // Phase 427: labels the store printed wrong (Livy's "34B" among its French
  // sizes, sizeDataExtractor.js unreadSizeLabels) may be any of the sizes the
  // listing sells: in stock, where her size sits inside the bands and cups the
  // listing's own read sizes span, her size is not called absent. Past that
  // span they say nothing about her, as Phase 353's unread letters don't.
  const strays = grid && Array.isArray(grid.unreadSizeLabels)
    ? [...new Set(grid.unreadSizeLabels.filter((entry) => entry && entry.inStock && entry.printed).map((entry) => entry.printed))] : [];
  const readPairs = (grid && Array.isArray(grid.readPairs) ? grid.readPairs : []).map((p) => /^(\d+)([A-Z]+)$/.exec(String(p))).filter(Boolean);
  const herCupAt = _szCupLetters.indexOf(styleAdjustedSize && styleAdjustedSize.cup);
  const inSpan = readPairs.length && herCupAt !== -1
    && styleAdjustedSize.band >= Math.min(...readPairs.map((m) => Number(m[1]))) && styleAdjustedSize.band <= Math.max(...readPairs.map((m) => Number(m[1])))
    && herCupAt >= Math.min(...readPairs.map((m) => _szCupLetters.indexOf(m[2]))) && herCupAt <= Math.max(...readPairs.map((m) => _szCupLetters.indexOf(m[2])));
  if (strays.length && inSpan) return { ...result, unreadNearSize: strays, unreadAreSizes: true };
  const unread = unreadCupsNearSize(styleAdjustedSize, grid && grid.cupRow);
  return unread ? { ...result, unreadNearSize: unread } : result;
}

/**
 * Phase 353: the in-stock cup letters this listing prints and this project
 * could not read, when one of them may be the shopper's size. Null otherwise.
 *
 * Phase 350 found the case live on Brooks: its cups are B C D DD E F, the
 * reader keeps B C D DD, and a 32G shopper was told her size "isn't available
 * here" and sent to 32DD while Brooks's F, which one of the two readings
 * Brooks's own record leaves open makes her size, was in stock. What an
 * unread letter means is exactly what this project cannot say, so this never
 * guesses one. It answers only when an unread letter could be hers:
 *
 * - If her own cup letter is read anywhere on the listing, the unread letters
 *   are other cups, and her size's absence is the ordinary kind: null.
 * - If no letter read here is smaller than hers, she is below everything the
 *   listing sells in letters this project knows, and the letters it cannot
 *   read are not smaller ones: every letter off this ladder (E, F, FF, GG and
 *   on, "DD/E") names a cup of at least DD's size in every system that prints
 *   it. Null.
 * - Otherwise every unread letter offered in stock is returned.
 *
 * NOT by where the page prints them. The first version placed her cup between
 * the read letters of the row in the page's own order, and the live check
 * found Brooks's buttons in the DOM as B C D E F DD, DD last, so her 32G fell
 * after DD with nothing unread there, and the message never showed. The page's
 * order is not evidence of which cup a letter names.
 *
 * @param {{band:number, cup:string}} size - the shopper's size, this project's letters
 * @param {Array<{ours?:string, printed?:string, inStock:boolean}>|null|undefined} cupRow - src/sizeDataExtractor.js's grid.cupRow
 * @returns {string[]|null} the printed letters, in page order
 */
function unreadCupsNearSize(size, cupRow) {
  if (!size || !Array.isArray(cupRow) || !cupRow.length) return null;
  const herIndex = _szCupLetters.indexOf(size.cup);
  if (herIndex === -1) return null;
  const read = cupRow.filter((entry) => entry && entry.ours).map((entry) => _szCupLetters.indexOf(entry.ours));
  if (read.includes(herIndex)) return null;
  if (!read.some((index) => index !== -1 && index < herIndex)) return null;
  const found = cupRow.filter((entry) => entry && entry.printed && entry.inStock).map((entry) => entry.printed);
  return found.length ? found : null;
}

function findAvailableReadableSize(styleAdjustedSize, grid) {
  // Phase 466: her underbust, which of two sister sizes leads by (nearerSister()); not part of her size.
  const { underbust, ...herSize } = styleAdjustedSize || {};
  const trueSize = withLabel(herSize);

  // Phase 360: the store's own answer was read and has no size in stock
  // (src/shopifyVariantFeed.js applyVariantFeedStockPairs(), `emptyIsAnswer`:
  // Brooks's answer to choosing each band, CUUP's product data). That is an
  // answer, and the popup says it plainly, not that the list couldn't be read.
  if (grid && grid.nothingInStock === true && Array.isArray(grid.availablePairs) && !grid.availablePairs.length) {
    return {
      status: 'out-of-range',
      trueSize,
      candidates: [],
      note: "Nothing on this listing is in stock right now, in the color shown.",
      nothingInStock: true,
    };
  }

  // Defensive: drop any scraped values that aren't real bands/cups
  // (garbage DOM text, an unexpected page) rather than let them
  // silently make the search always fail.
  const _pairList = (grid && Array.isArray(grid.availablePairs)) ? grid.availablePairs.map((p) => /^(\d+)([A-Z]+)$/.exec(String(p))).filter(Boolean) : [];
  const cleanGrid = {
    availableBands: [...new Set([...((grid && grid.availableBands) || []), ..._pairList.map((m) => Number(m[1]))])].filter((b) => _szBandIndex(b) !== null),
    availableCups: [...new Set([...((grid && grid.availableCups) || []), ..._pairList.map((m) => m[2])])].filter((c) => _szCupLetters.includes(c)),
  };

  // An empty/unusable grid is one path to 'out-of-range'. A non-empty
  // grid always has SOME point, even if only via the generic "nearest"
  // catch-all category. Phase 349: it is offered only when it is within
  // MAX_SUBSTITUTE_INCHES; see the outer limit below.
  const pageOffers = !!grid && ((Array.isArray(grid.offeredPairs) && grid.offeredPairs.length > 0) || (Array.isArray(grid.offeredBands) && grid.offeredBands.length > 0) || (Array.isArray(grid.soldOutPairs) && grid.soldOutPairs.length > 0));
  const nothingShownInStock = { status: 'out-of-range', trueSize, candidates: [], note: 'No size on this listing is shown in stock in the color shown.', nothingInStock: true, nothingInStockFrom: 'page' };
  if (cleanGrid.availableBands.length === 0 || cleanGrid.availableCups.length === 0) {
    if (pageOffers) return nothingShownInStock;
    return {
      status: 'out-of-range',
      trueSize,
      candidates: [],
      note: "This retailer's available sizes for this item couldn't be read.",
    };
  }

  // Fix 1 (generic size-selector extraction): a flat, enumerated list
  // of live size options (e.g. Old Navy's individual "32A"/"32B"/...
  // buttons) doesn't guarantee every band-cup combination actually
  // exists just because both the band and the cup independently appear
  // somewhere in the list — unlike Victoria's Secret's own adapter,
  // which scrapes two genuinely separate Band/Cup control groups where
  // that cartesian assumption is accurate. When the caller can supply
  // the real, exact set of enabled combinations, restrict candidates
  // to real pairs only rather than assuming every combination of the
  // observed bands and cups exists. Backward-compatible: absent
  // (every existing caller today), behavior is unchanged.
  //
  // Phase 238: read from an array, which is what content.js now sends. Only
  // an array survives the message to the popup; the Set this used to require
  // arrived there as {}, was read as absent, and turned a flat list back into
  // the cartesian assumption it exists to prevent. A pairs field that is
  // present but unreadable now throws rather than being read as absent.
  if (!sizeGridPairsReadable(grid)) {
    throw new TypeError(grid.availablePairs == null
      // Phase 283: this grid's host says its rows cannot state combinations and
      // the list that can did not answer. The popup checks the same predicate
      // first and reports "Availability not tracked", so reaching here is a
      // caller that skipped the check, not a live shopper's page.
      ? "findAvailableSize: this grid's host requires its in-stock pairs and none were read, so which band and cup combinations are in stock is unknown"
      : "findAvailableSize: grid.availablePairs is present but is not a list of pairs, so which band and cup combinations are in stock is unknown");
  }
  const availablePairs = (grid && grid.availablePairs != null) ? new Set(grid.availablePairs) : null;
  // Phase 366, Part 6: combinations the page's own chips mark sold out on a
  // split grid whose marks name a pair (Target), never offered.
  const soldOutPairs = new Set((grid && Array.isArray(grid.soldOutPairs)) ? grid.soldOutPairs : []);

  const trueBandIndex = _szBandIndex(trueSize.band) === null ? -1 : _szBandIndex(trueSize.band);
  const trueCupIndex = _szCupLetters.indexOf(trueSize.cup);

  // An exact match is tracked separately from the category buckets
  // below, not folded into the 'nearest' catch-all — classifyRelation
  // returns 'exact' for a zero-distance point, but categoryOf() has no
  // dedicated bucket for it (it would otherwise fall into 'nearest',
  // which CATEGORY_ORDER checks AFTER 'sister' — so a grid containing
  // both the true size itself AND an unrelated sister-size point
  // elsewhere would wrongly let the sister-size point win). A distance
  // of zero always wins outright, independent of category priority.
  let exactMatch = null;
  const bestByCategory = {};
  const inStock = [];

  for (const band of cleanGrid.availableBands) {
    const bandDiff = _szBandIndex(band) - trueBandIndex;
    for (const cup of cleanGrid.availableCups) {
      if (availablePairs && !availablePairs.has(`${band}${cup}`)) continue; // this exact combo isn't really offered
      if (soldOutPairs.has(`${band}${cup}`)) continue; // Phase 366: marked sold out on the page
      const cupDiff = _szCupLetters.indexOf(cup) - trueCupIndex;
      const distance = Math.abs(bandDiff) + Math.abs(cupDiff);

      if (distance === 0) {
        exactMatch = { band, cup, label: `${band}${cup}`, relation: 'exact', distance: 0, note: '', confidence: 'Good match' };
        continue;
      }

      const relation = classifyRelation(bandDiff, cupDiff);
      const category = categoryOf(relation);
      const candidate = {
        band,
        cup,
        label: `${band}${cup}`,
        relation,
        distance,
        note: noteForRelation(relation, cupDiff),
        confidence: rateCandidateConfidence(relation),
        bandDiff,
        cupDiff,
      };
      inStock.push(candidate);
      if (!bestByCategory[category] || distance < bestByCategory[category].distance
        || (category === 'sister' && distance === bestByCategory[category].distance && nearerSister(candidate, bestByCategory[category], underbust))) {
        bestByCategory[category] = candidate;
      }
    }
  }

  if (exactMatch) {
    // A later phase's Fix 5 ("Considering another size?"): real sister-
    // size/same-band alternatives are ALREADY computed by the loop
    // above regardless of whether an exact match was also found — they
    // used to be discarded here even though the real data existed,
    // meaning a product page that carries the user's exact size (the
    // most common, happiest case) could never offer a real preference-
    // based alternative at all. Now included alongside the exact match
    // — callers that only ever read candidates[0] (the headline pick)
    // are unaffected, since the exact match still leads.
    const alternates = CATEGORY_ORDER
      .map((cat) => bestByCategory[cat])
      .filter(Boolean)
      // Phase 349: an alternate past the outer limit is not offered either.
      .filter((c) => substituteCost(c) <= MAX_SUBSTITUTE_INCHES)
      .slice(0, MAX_CANDIDATES - 1)
      .map((c) => withoutDiffs(pastBandCap(c)));
    // Phase 442: both one-band sister sizes in stock, looser band first, for her
    // sister line (RULEBOOK 418.2), which names each; `candidates` is unchanged.
    const sisterSizes = sistersOneBandAway(inStock);
    return { status: 'exact', trueSize, candidates: [exactMatch, ...alternates], note: '', ...(sisterSizes.length ? { sisterSizes } : {}) };
  }

  const ranked = CATEGORY_ORDER.map((cat) => bestByCategory[cat]).filter(Boolean);

  // Defensive: with availablePairs filtering, a non-empty grid no
  // longer structurally guarantees at least one candidate (the doc
  // comment's "always yields a point" guarantee assumed every
  // band x cup combination was fair game) — if a real pairs set
  // happened to exclude every combination entirely, degrade honestly
  // instead of crashing on `best.relation` below.
  if (!ranked.length) {
    if (pageOffers || (availablePairs && availablePairs.size === 0)) return nothingShownInStock;
    return {
      status: 'out-of-range',
      trueSize,
      candidates: [],
      note: "This retailer's available sizes for this item couldn't be matched to a specific size.",
    };
  }

  // Phase 345: past the cap, category stops deciding. When the category-first
  // pick spends more than MAX_BAND_SUBSTITUTION_STEPS band steps, whatever its
  // relation, the in-stock size that costs the fewest inches of tape
  // (bandStepCost()) leads instead. A tie keeps the category-first pick, then
  // the size spending less band, then the first found. The rest of the list
  // keeps its category order. Within the cap this block never runs.
  if (Math.abs(ranked[0].bandDiff) > MAX_BAND_SUBSTITUTION_STEPS) {
    const lead = ranked[0];
    const closest = cheapestInStock(inStock, lead);
    if (closest !== lead) {
      const at = ranked.indexOf(closest);
      if (at !== -1) ranked.splice(at, 1);
      ranked.unshift(closest);
    }
  }

  // Phase 349: the outer limit. A lead costing more than MAX_SUBSTITUTE_INCHES
  // gives way to the cheapest in-stock size, by the tie rule above, when that
  // one is within the limit. Past the band cap the lead already is the
  // cheapest; within it, the category order can still pick a size on her own
  // band many cup letters off with something cheaper in stock (136 shoppers
  // in the derivation), and a refusal must not hide that size. When nothing
  // in stock is within the limit, nothing is offered: the result is
  // 'out-of-range', which the popup shows as her own size, not available
  // here, and the nearest size is named with how far it is, the same answer
  // the letter path gives past its own line.
  const refusal = (closest) => ({
    status: 'out-of-range',
    trueSize,
    candidates: [],
    note: "Your size isn't in stock here, and no size close enough to recommend is.",
    nearestBeyondReach: {
      targetLabel: trueSize.label,
      band: closest.band,
      cup: closest.cup,
      label: closest.label,
      bandDiff: closest.bandDiff,
      volumeDiff: closest.bandDiff + closest.cupDiff,
      inches: substituteCost(closest),
    },
  });
  if (substituteCost(ranked[0]) > MAX_SUBSTITUTE_INCHES) {
    const closest = cheapestInStock(inStock, ranked[0]);
    if (substituteCost(closest) > MAX_SUBSTITUTE_INCHES) return refusal(closest);
    const at = ranked.indexOf(closest);
    if (at !== -1) ranked.splice(at, 1);
    ranked.unshift(closest);
  }

  // Phase 366, Dan's decision of 2026-09-27: a lead on her own band more than
  // MAX_SAME_BAND_CUP_STEPS cup sizes from hers is not offered, and nothing is
  // offered in its place. Measured first (audits/same-band-cup-reach-
  // derivation.js): letting the rules above pick again would have moved 2,755
  // of the 4,793 catalogue shoppers this reaches to a size on another band,
  // every one rated Limited Data, 1,095 of them 4 inches away. So all of them
  // get the refusal above: her own size, not available here, with the closest
  // in-stock size named.
  // Phase 367, Dan's decision at the Phase 366 merge (2026-09-27): on another
  // band, only a true sister size one band away is offered. Everything else
  // there is a size the badge rates Limited Data (substituteRatingCeiling()):
  // the same cup letter a band up or down, a size moved on both axes, and a
  // sister size two bands away (past Phase 345's cap). Phase 366 counted 4,082
  // catalogue shoppers still shown one, 785 of them two-band sister sizes. Each
  // now gets the same refusal: her own size, not available here, with the
  // closest in-stock size named and how far it is. Any size this function
  // would offer instead is always the lead already (a one-band sister size
  // ranks first by category, and one cup size on her own band is the cheapest
  // size in inches), so nothing acceptable is hidden by this.
  //
  // Phase 453 (Dan, 2026-10-20): both are one rule, the card's everywhere: a
  // size more than MAX_LEAD_STEPS steps from hers (sizingConstants.js sizeSteps():
  // a band, her sister size, or a cup of volume, one step each) never leads. On
  // her own band that is two cup sizes or more (Phase 366); on another band,
  // anything but her sister size one band away (Phase 367).
  if (tooFarToLead(ranked[0])) {
    return refusal(cheapestInStock(inStock, ranked[0]));
  }

  // Phase 380, Stage 2: the sizes after a substitute are held to the outer limit
  // too, as the sizes after her own are (Phase 349, above). With her 34G sold
  // out, 34M, six cup sizes up, was offered as a nearby size "with a little extra
  // room through the cup". The lead is within the limit by here.
  const candidates = [ranked[0], ...ranked.slice(1).filter((c) => substituteCost(c) <= MAX_SUBSTITUTE_INCHES)]
    .slice(0, MAX_CANDIDATES).map((c) => withoutDiffs(pastBandCap(c)));
  const best = candidates[0];

  const status = isSisterRelation(best.relation) ? 'substituted' : 'approximate';

  const note = status === 'approximate'
    // Phase 250: "available", not "carry". A sold-out size is absent from the
    // grid too, so "doesn't carry" could be false. Not rendered either.
    ? "This item doesn't have your calculated size or a true sister size available. Closest available option shown, but fit will differ more than a sister-size substitution would."
    : '';

  return { status, trueSize, candidates, note };
}

/**
 * Phase 367, Part 4: on a grid whose page shows stock for only some of the
 * combinations it makes (Target, src/shopifyVariantFeed.js
 * pairsFromVariationTree(): `stockShownPairs`), the result says so wherever its
 * claim would reach past them. A size shown that the page shows no stock for
 * is marked `stockUnconfirmed`, and the popup claims no stock for it
 * (badgeCopy.js availabilityInfo()). A refusal names as the closest size in
 * stock only a size the page shows in stock; with none, it names none. Every
 * other grid is returned as it is.
 *
 * @param {object} gridResult - findAvailableSize()'s answer on `grid`
 * @param {object|null} grid
 * @returns {object}
 */
function withStockShown(gridResult, grid) {
  if (!gridResult || !grid || !Array.isArray(grid.stockShownPairs)) return gridResult;
  const shown = new Set(grid.stockShownPairs);
  const top = gridResult.candidates && gridResult.candidates[0];
  const unreadMarked = (list) => list.map((c, i) => (i === 0 || shown.has(`${c.band}${c.cup}`) ? c : { ...c, stockUnread: true }));
  if (top && !shown.has(`${top.band}${top.cup}`) && top.relation !== 'exact' && gridResult.trueSize) {
    // A substitute whose stock the page doesn't show gives way to another size
    // within reach (a one-band sister size, or one cup size on her own band)
    // that the page does show in stock: target-93007262 at 40"/48" (40H), 42G
    // unconfirmed (and sold out) against 40G, whose chip shows it in stock. Her
    // own size, where it is the answer, is never displaced.
    const t = gridResult.trueSize;
    const within = (c) => {
      const bandDiff = (c.band - t.band) / 2;
      const cupDiff = _szCupLetters.indexOf(c.cup) - _szCupLetters.indexOf(t.cup);
      // Phase 453: within the one line every substitute is held to (tooFarToLead()).
      return !(bandDiff === 0 && cupDiff === 0) && !tooFarToLead({ bandDiff, cupDiff });
    };
    let confirmed = gridResult.candidates.find((c) => c !== top && shown.has(`${c.band}${c.cup}`) && within(c));
    // Phase 381 (K5): or a size just as close that lost the category tie, so
    // it never reached the candidates: 34C with 32D and 36B both one-band
    // sisters, only 36B's chip showing stock, had kept 32D, "Availability not
    // tracked". Any pair the listing offers and shows in stock, within the
    // same reach, in the category order the candidates were ranked in.
    if (!confirmed && Array.isArray(grid.availablePairs)) {
      const offered = new Set(grid.availablePairs);
      const found = grid.stockShownPairs
        .map((pair) => /^(\d+)([A-Z]+)$/.exec(pair))
        .filter((m) => m && offered.has(m[0]) && _szCupLetters.indexOf(m[2]) !== -1)
        .map((m) => ({ band: Number(m[1]), cup: m[2] }))
        .filter((c) => !(c.band === top.band && c.cup === top.cup) && within(c))
        .map((c) => {
          const bandDiff = (c.band - t.band) / 2;
          const cupDiff = _szCupLetters.indexOf(c.cup) - _szCupLetters.indexOf(t.cup);
          const relation = classifyRelation(bandDiff, cupDiff);
          return { band: c.band, cup: c.cup, label: `${c.band}${c.cup}`, relation, distance: Math.abs(bandDiff) + Math.abs(cupDiff), note: noteForRelation(relation, cupDiff), confidence: rateCandidateConfidence(relation) };
        })
        .sort((a, b) => CATEGORY_ORDER.indexOf(categoryOf(a.relation)) - CATEGORY_ORDER.indexOf(categoryOf(b.relation)) || a.distance - b.distance || a.band - b.band);
      if (found.length) confirmed = found[0];
    }
    if (confirmed) {
      const candidates = unreadMarked([confirmed, ...gridResult.candidates.filter((c) => c !== confirmed)]);
      return { ...gridResult, status: isSisterRelation(confirmed.relation) ? 'substituted' : 'approximate', candidates };
    }
  }
  // Phase 442: each size after the first says whether the page shows its own
  // stock (`stockUnread`), for her sister size's line (RULEBOOK 418.2), which
  // claims stock only from that size's own, never from the size above it.
  if (top) {
    const marked = { ...gridResult, candidates: unreadMarked(gridResult.candidates),
      ...(Array.isArray(gridResult.sisterSizes) ? { sisterSizes: gridResult.sisterSizes.map((c) => (shown.has(`${c.band}${c.cup}`) ? c : { ...c, stockUnread: true })) } : {}) };
    return shown.has(`${top.band}${top.cup}`) ? marked : { ...marked, stockUnconfirmed: `${top.band}${top.cup}` };
  }
  const near = gridResult.nearestBeyondReach;
  if (!near || typeof near.band !== 'number' || shown.has(near.label)) return gridResult;
  const { nearestBeyondReach, ...rest } = gridResult;
  const pairs = grid.stockShownPairs.filter((pair) => /^\d+[A-Z]+$/.test(pair));
  if (!pairs.length || !gridResult.trueSize) return rest;
  const split = (pair) => /^(\d+)([A-Z]+)$/.exec(pair);
  const again = findAvailableReadableSize({ band: gridResult.trueSize.band, cup: gridResult.trueSize.cup }, {
    availableBands: [...new Set(pairs.map((p) => Number(split(p)[1])))],
    availableCups: [...new Set(pairs.map((p) => split(p)[2]))],
    availablePairs: pairs,
  });
  return again.nearestBeyondReach ? { ...rest, nearestBeyondReach: again.nearestBeyondReach } : rest;
}

/**
 * Phase 366, Part 2: her size, or the size Measured would offer, in stock in
 * the listing's other colours, from data the page already holds
 * (content.js payload.otherColours). Walmart, Macy's and Nordstrom carry every
 * colour in their product data; a Shopify store's own variant list does too,
 * where the page confirms which colour is on screen.
 *
 * Asked only where her own size is not in stock in the colour shown. First her
 * own size: the colours it is in stock in, in the data's order. If no other
 * colour has it either and nothing could be offered in the colour shown, the
 * size the usual rules (findAvailableSize(), the letter path's own) would offer
 * from every other colour's stock together, and the colours it is in stock in.
 * Nothing is guessed: no colour data, no answer.
 *
 * @param {{colours:Array<{colour:string, pairs:(string[]|null), labels:(string[]|null)}>}|null} otherColours
 * @param {{band?:(number|null), cup?:(string|null), label:string}} size - her size, this project's letters
 * @param {boolean} offeredHere - whether a size is offered in the colour shown
 * @returns {{own:boolean, band:(number|null), cup:(string|null), label:string, colours:string[]}|null}
 */
function otherColourAvailability(otherColours, size, offeredHere) {
  if (!otherColours || !Array.isArray(otherColours.colours) || !size || !size.label) return null;
  const bandCup = typeof size.band === 'number' && !!size.cup;
  const stockOf = (c) => (bandCup ? c.pairs : c.labels);
  const colours = otherColours.colours.filter((c) => Array.isArray(stockOf(c)) && stockOf(c).length);
  if (!colours.length) return null;
  const key = bandCup ? `${size.band}${size.cup}` : size.label;
  const own = colours.filter((c) => stockOf(c).includes(key)).map((c) => c.colour);
  if (own.length) return { own: true, band: bandCup ? size.band : null, cup: bandCup ? size.cup : null, label: key, colours: own };
  if (offeredHere) return null;
  const all = [...new Set(colours.flatMap(stockOf))];
  let top = null;
  if (bandCup) {
    const pairs = all.map((p) => /^(\d+)([A-Z]+)$/.exec(p)).filter(Boolean);
    if (!pairs.length) return null;
    const result = findAvailableSize({ band: size.band, cup: size.cup }, {
      availableBands: [...new Set(pairs.map((m) => Number(m[1])))],
      availableCups: [...new Set(pairs.map((m) => m[2]))],
      availablePairs: pairs.map((m) => m[0]),
    });
    top = result.candidates && result.candidates[0];
  } else {
    const alpha = (typeof module !== 'undefined' && module.exports) ? _szAlphaLazyModule().findAvailableAlphaSize : findAvailableAlphaSize;
    const result = alpha(size.label, { availableLabels: all });
    top = result.candidates && result.candidates[0];
  }
  if (!top || top.relation === 'exact') return null;
  const label = bandCup ? `${top.band}${top.cup}` : top.label;
  return { own: false, band: bandCup ? top.band : null, cup: bandCup ? top.cup : null, label, colours: colours.filter((c) => stockOf(c).includes(label)).map((c) => c.colour) };
}

/**
 * This phase's Fix 1 (real bug, live-confirmed): when style
 * adjustments (styleAdjustment.js) shifted the cup, never the band,
 * the "same-band cup swap" candidate this module computes resolved,
 * for any style-adjusted product, to exactly the user's PRE-adjustment
 * base size: not a real, product-specific alternative, and identical
 * across every styled product she looked at. Every cupShift is 0 today,
 * so no style moves a cup, but this function, the single place that
 * decides what's worth surfacing as "Considering another size?", still
 * never re-offers the base size or the headline.
 *
 * Also gates on genuine usefulness rather than always forcing a fixed
 * pair into view: only when `isNearBoundary` is true (the caller
 * decides this — see styleAdjustment.js's isNearSizeBoundary(), which
 * reuses a real per-listing chart's own position data when one exists,
 * or this app's existing confidence-tier signal otherwise) does an
 * alternate earn a spot at all. A solidly-centered, in-stock match has
 * no real reason to second-guess itself with alternates it doesn't
 * need — see this module's own doc comment history for why "always
 * show up to 2" was the actual bug.
 *
 * Deliberately does NOT handle the "recommended size is itself
 * unavailable" case — when a real substitute is already being shown as
 * the PRIMARY headline (gridResult.candidates[0].relation !== 'exact'),
 * that fact is the complete story on its own; showing the SAME
 * substitute again in a secondary "you might also consider" list would
 * compete with, not complement, the primary answer. Callers should
 * skip calling this function at all in that case (see popup.js's own
 * isSubstituted gate) rather than have it return something to hide.
 *
 * @param {{candidates:Array<{label:string, relation:string}>}|null} gridResult
 * @param {boolean} isNearBoundary
 * @param {string} headlineLabel - the size actually shown as the headline
 * @param {string|null} [baseLabel] - the PRE-adjustment base size label (fitEngine's/brandFormula's raw calculation, before any style or band adjustment) — never re-shown as if it were a new alternative
 * @returns {Array<{label:string, relation:string}>} at most 2 real, non-generic alternates; empty when nothing genuinely qualifies
 */
function selectAlternateCandidates(gridResult, isNearBoundary, headlineLabel, baseLabel) {
  if (!isNearBoundary) return [];
  if (!gridResult || !gridResult.candidates || !gridResult.candidates.length) return [];

  const sister = gridResult.candidates.find((c) => c.relation === 'sister-size-up' || c.relation === 'sister-size-down');
  const sameBand = gridResult.candidates.find((c) => c.relation === 'same-band-larger-cup' || c.relation === 'same-band-smaller-cup');

  return [sister, sameBand]
    .filter(Boolean)
    .filter((c) => c.label !== headlineLabel && c.label !== baseLabel);
}

/**
 * This phase's Fix 1 (real bug, live-confirmed on a real Old Navy
 * balconette bra with a genuine, readable 32A-46C band/cup selector):
 * when style detection comes back with nothing (styleAdjustment.js's
 * getConfidence() has no real signal to score at all), the primary
 * confidence badge used to just show a placeholder ("Base size, no
 * adjustment") in that slot — even on a listing where a real,
 * verified band/cup grid WAS successfully read, several sizes
 * correctly struck out as unavailable. That grid match is itself a
 * genuine confidence signal — the exact same one rateCandidateConfidence()
 * already computes for every candidate this module returns — just
 * never previously reused for the PRIMARY badge when style adjustment
 * itself had nothing to say. Returns null when there's truly no
 * usable candidate to derive a confidence from (no grid data at all,
 * or the grid was empty/unreadable), so a caller knows to hide the
 * badge entirely rather than fabricate a tier.
 *
 * @param {{candidates:Array<{confidence:string}>}|null} gridResult
 * @returns {string|null}
 */
function gridMatchConfidence(gridResult) {
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  return top ? top.confidence : null;
}

/**
 * Phase 238: whether a grid's in-stock pairs, if it has any, can be read.
 *
 * True when there is no pairs field (a split selector or an adapter grid,
 * where band and cup really are independent), or when it is an array of
 * strings. A Set is accepted too, for a caller in the same script. Anything
 * else is false: most likely a Set that went through a Chrome message and
 * arrived as {}, which says nothing about which combinations are in stock.
 *
 * PHASE 283: and false for a grid marked `pairsRequired` with no pairs. That
 * mark is set by src/shopifyVariantFeed.js's applyVariantFeedStockPairs() on a
 * host whose siteAdapters.js entry declares `stockPairsRequired` -- ThirdLove,
 * whose split band and cup rows state which bands and which cups a listing
 * sells and nothing about which combinations, and where reading them as
 * independent produced two false "This size is in stock" answers live on
 * 2026-09-20 (scope item 3f). The premise the missing-pairs case rests on, that
 * a split selector means band and cup really are independent, is simply untrue
 * there, and this is the same answer Phase 238 already gives for a pairs list
 * that arrived unreadable: which combinations are in stock is unknown, so the
 * popup says nothing about stock rather than guessing either way.
 *
 * @param {object|null} grid
 * @returns {boolean}
 */
function sizeGridPairsReadable(grid) {
  if (!grid) return true;
  if (grid.availablePairs == null) return grid.pairsRequired !== true;
  const pairs = grid.availablePairs;
  if (pairs instanceof Set) return true;
  return Array.isArray(pairs) && pairs.every((pair) => typeof pair === 'string');
}

/**
 * Phase 333: the calculated size, where the listing's own product data lists
 * every size it is made in and this one is not among them.
 *
 * Found live 2026-09-22 on SKIMS's Ultimate Teardrop Push-Up Bra in Clay: 32DDD
 * headlined as a Strong Match on a listing whose cups are A, B, C, D, DD and F.
 * SKIMS's grid reaches the popup marked `pairsRequired` with no pairs, so the
 * popup rightly checks no stock, and until this phase that also meant it
 * checked nothing else: a size the listing is never made in was shown exactly
 * like one it is. The page's own band and cup rows cannot settle it. On SKIMS,
 * and on ThirdLove, clicking a band rewrites the cup row to that band's cups
 * alone (read live the same day: SKIMS band 30 left A to D, ThirdLove band 44
 * left D and DD), so a cup missing from the row may still be made in her band.
 * The listing's one schema.org ProductGroup lists every size made, sold out or
 * not, whatever has been clicked (content.js readListingMadeSizes()).
 *
 * Only said where that list and this project's letters are known to agree:
 * a recognised brand declaring no cup ladder of its own, her cup inside the
 * brand's cup_range, and at least one listed size readable as a band and cup in
 * this project's letters. SKIMS's range stops at DDD for exactly this reason
 * (brands.json `_cup_range_note`: its letters agree with ours through DDD, and
 * its F sits after DDD). A brand whose sizes are shown in its own letters is
 * left out by popup.js before calling this, since only the display layer's
 * caller reads that key (Phase 134's rule, pinned in its own test). Outside those
 * conditions this answers null and nothing changes.
 *
 * @param {{band:number, cup:string}} styleAdjustedSize
 * @param {string[]|null} listedSizes - content.js's `listingMadeSizes`, e.g. ["30A", "32DD", "32F"]
 * @param {object|null} brandEntry
 * @returns {{status:'out-of-range', trueSize:object, candidates:Array, note:string, notMade:true}|null}
 */
function findUnmadeListingSize(styleAdjustedSize, listedSizes, brandEntry) {
  if (!styleAdjustedSize || !_szValidBands.includes(styleAdjustedSize.band) || !_szCupLetters.includes(styleAdjustedSize.cup)) return null;
  if (!Array.isArray(listedSizes) || !listedSizes.length) return null;
  if (!brandEntry || brandEntry.cup_ladder) return null;
  const range = Array.isArray(brandEntry.cup_range) ? brandEntry.cup_range.map((cup) => _szCupLetters.indexOf(cup)) : [];
  const cupIndex = _szCupLetters.indexOf(styleAdjustedSize.cup);
  if (range.length !== 2 || range[0] < 0 || range[1] < 0 || cupIndex < range[0] || cupIndex > range[1]) return null;

  const listed = listedSizes.filter((size) => typeof size === 'string').map((size) => size.replace(/\s+/g, '').toUpperCase());
  const readable = listed.filter((size) => {
    const match = /^(\d{2})([A-Z]+)$/.exec(size);
    return !!match && _szValidBands.includes(Number(match[1])) && _szCupLetters.includes(match[2]);
  });
  if (!readable.length) return null;

  const trueSize = withLabel(styleAdjustedSize);
  if (listed.includes(trueSize.label)) return null;
  return {
    status: 'out-of-range',
    trueSize,
    candidates: [],
    note: "This listing's own product data lists every size it is made in, and this size isn't one of them.",
    notMade: true,
  };
}

/**
 * Phase 363, Part 3: the half cup that is truest for her, on a listing that
 * makes half cups, or null.
 *
 * CUP_LETTERS has no half steps, so this project's own size is always a whole
 * cup: Phase 357's rule counts the cup from half-way between the underbust and
 * the band and rounds it, a tie to the larger. On a listing that also sells the
 * half between two whole cups (ThirdLove's A½ to E½), the same count is rounded
 * to the nearest HALF step instead, by the same rule, a tie to the larger. A
 * body 6.4" over that point is a 6, DDD, on the whole-cup ladder and a 6.5,
 * DDD½, on the half-cup one, which is 0.1" from her where DDD is 0.4".
 *
 * Only where that truest step is a half (a whole one is her whole cup,
 * unchanged), the listing makes it, and the size handed in is one of the two
 * whole cups it sits between at the same band (so a style's or a clamp's moved
 * size is never re-read). Stock is what the list says, by the rule whole cups
 * take (applyVariantFeedStockPairs()): sold out in every colour is false; in
 * stock is true only where each size is one variant; otherwise null, not known.
 *
 * @param {{underbust:number, bust:number}|null} measurements
 * @param {{band:number, cup:string}|null} size - her size, a whole cup
 * @param {{madeHalfPairs?:string[], soldOutHalfPairs?:string[], halfVariantsPerSize?:number}|null} variantFeed
 * @returns {{label:string, band:number, cup:string, upperCup:string, inStock:(boolean|null)}|null}
 */
function halfCupSizeFor(measurements, size, variantFeed) {
  const made = variantFeed && Array.isArray(variantFeed.madeHalfPairs) ? variantFeed.madeHalfPairs : null;
  if (!made || !made.length || !size || typeof size.band !== 'number' || typeof size.cup !== 'string') return null;
  const underbust = Number(measurements && measurements.underbust);
  const bust = Number(measurements && measurements.bust);
  if (!Number.isFinite(underbust) || !Number.isFinite(bust)) return null;
  // fitEngine.measuredCupStep()'s count, doubled so a half step is a whole one,
  // rounded as it rounds (fitEngine.js roundHalfUp()).
  const halves = (_szFitEngine ? _szFitEngine.roundHalfUp : roundHalfUp)((bust - (underbust + size.band) / 2) * 2);
  if (halves % 2 === 0) return null;
  const lower = (halves - 1) / 2;
  if (lower < 0 || lower + 1 >= _szCupLetters.length) return null;
  const whole = _szCupLetters.indexOf(size.cup);
  if (whole !== lower && whole !== lower + 1) return null;
  const label = `${size.band}${_szCupLetters[lower]}½`;
  if (!made.includes(label)) return null;
  const soldOut = Array.isArray(variantFeed.soldOutHalfPairs) && variantFeed.soldOutHalfPairs.includes(label);
  const inStock = soldOut ? false : (variantFeed.halfVariantsPerSize === 1 ? true : null);
  return { label, band: size.band, cup: _szCupLetters[lower], upperCup: _szCupLetters[lower + 1], inStock };
}

/**
 * Phase 364, Part 1 (Dan's decision on Phase 363's half cups): a closer half
 * cup replaces her whole cup ONLY where the half cup is in stock. Sold out, or
 * with its stock unknown (several colours per size), her whole cup stands and
 * is checked for stock as every whole cup is. popup.js shows what this returns.
 */
function halfCupShown(measurements, size, variantFeed) {
  const half = halfCupSizeFor(measurements, size, variantFeed);
  return (half && half.inStock === true) ? half : null;
}

/**
 * Phase 383 (Dan's decision at the merge of Phases 381 and 382, item 1): the
 * stock step on a listing sold by band alone ("34, 36, 38"). Her band, if the
 * listing sells it in stock, is her size there; otherwise the usual one-band
 * sister rules and refusal apply. Run as the band/cup stock step runs
 * (findAvailableSize()), on the listing's bands each read as the size of her
 * cup volume at that band (her 36C is 36C at 36, 38B at 38, 34D at 34), so a
 * band one size away is her true sister size and anything further is refused
 * with the closest band in stock named, by exactly the rules every band/cup
 * listing gets. The cup is never read off the listing: `printedLabels` names
 * each size by the band the listing prints, and `bandOnly` marks the result, so
 * the card says the cup fit isn't checked.
 *
 * @param {{band:number, cup:string}} size - her size, this project's letters
 * @param {{offeredBands:number[], availableBands:number[], printedLabels?:Object<string,string>}} bandOnly - content.js's response.bandOnly
 * @returns {object|null} findAvailableSize()'s shape, plus bandOnly and printedLabels; null for a size off the ladder
 */
function bandOnlyStock(size, bandOnly) {
  if (!size || !bandOnly) return null;
  const at = _szBandIndex(size.band);
  const cup = _szCupLetters.indexOf(size.cup);
  if (at === null || cup === -1) return null;
  const pairFor = (band) => {
    const b = _szBandIndex(band);
    if (b === null) return null;
    const i = cup - (b - at);
    return (i >= 0 && i < _szCupLetters.length) ? `${band}${_szCupLetters[i]}` : null;
  };
  const pairsOf = (bands) => [...new Set((bands || []).map(pairFor).filter(Boolean))];
  const availablePairs = pairsOf(bandOnly.availableBands);
  const grid = {
    availableBands: [...new Set(availablePairs.map((p) => Number(/^\d+/.exec(p)[0])))],
    availableCups: [...new Set(availablePairs.map((p) => p.replace(/^\d+/, '')))],
    availablePairs,
    offeredPairs: pairsOf(bandOnly.offeredBands),
  };
  const printedLabels = {};
  grid.offeredPairs.forEach((pair) => {
    const band = /^\d+/.exec(pair)[0];
    printedLabels[pair] = (bandOnly.printedLabels && bandOnly.printedLabels[band]) || band;
  });
  const result = findAvailableReadableSize({ band: size.band, cup: size.cup }, grid);
  const near = result.nearestBeyondReach ? { nearestBeyondReach: { ...result.nearestBeyondReach, bandOnly: true } } : {};
  return { ...result, ...near, bandOnly: true, printedLabels, soldHere: grid.offeredPairs.includes(`${size.band}${size.cup}`) };
}

/**
 * Phase 383 (item 1): the cup range a listing's own words give ("for A to DD
 * cups", "cup sizes B-D"), in this project's letters, or null. Read only where
 * the words say cups and both letters are this project's own, one range
 * alone: E and F, whose meaning depends on the lettering, are never guessed,
 * and two different ranges in one text read as none.
 *
 * Phase 427: with `listingWide` (a letter listing's every option, decideAnswer.js),
 * a range is read only where it is for the whole listing: never a maximum
 * ("fits up to D-DD cups", Natori's tank: up to DD, not D to DD) and never one
 * size's own ("Size XS/S will fit A-C cups", Fleur du Mal's, beside "M/L will
 * fit cups D+").
 *
 * @param {string|null|undefined} text - the listing's title and description
 * @param {{listingWide?:boolean}} [options]
 * @returns {{from:string, to:string, cups:string[]}|null}
 */
const _szRangeLetter = '(AA|A|B|C|DDD|DD|D|G|H|I|J|K)';
const _szRangeJoin = '\\s*(?:-|\\u2013|to|through|thru)\\s*';
const _szCupRangeRes = [
  new RegExp(`(?:[Cc]up [Ss]izes?|[Cc]ups?)\\s*(?:from\\s*)?${_szRangeLetter}${_szRangeJoin}${_szRangeLetter}(?![A-Za-z])`, 'g'),
  new RegExp(`(?<![A-Za-z0-9])${_szRangeLetter}${_szRangeJoin}${_szRangeLetter}\\s*[Cc]ups?\\b`, 'g'),
];
// A letter size, or two, just before the range: "Size XS/S will fit", "M fits".
const _szOneSizeBefore = /\b(?:XXS|XS|S|M|L|XL|XXL|[1-6]XL?|SMALL|MEDIUM|LARGE)(?:\s*\/\s*(?:XXS|XS|S|M|L|XL|XXL|[1-6]XL?))?\s+(?:will\s+|should\s+)?(?:fits?|is\s+for|for)\s*(?:cups?\s*)?(?:from\s*)?$/i;
function readListingCupRange(text, options) {
  if (typeof text !== 'string' || !text) return null;
  const listingWide = !!(options && options.listingWide);
  const found = new Set();
  let partial = false;
  _szCupRangeRes.forEach((re) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const from = _szCupLetters.indexOf(m[1]);
      const to = _szCupLetters.indexOf(m[2]);
      if (from === -1 || to === -1 || from >= to) continue;
      const before = text.slice(Math.max(0, m.index - 30), m.index);
      if (listingWide && (/\bup\s+to\s*$/i.test(before) || _szOneSizeBefore.test(before))) { partial = true; continue; }
      found.add(`${m[1]}-${m[2]}`);
    }
  });
  if (partial) return null;
  if (found.size !== 1) return null;
  const [from, to] = [...found][0].split('-');
  return { from, to, cups: _szCupLetters.slice(_szCupLetters.indexOf(from), _szCupLetters.indexOf(to) + 1) };
}

/**
 * Phase 436 (Dan's brief, item 2, from his iPhone on 2026-10-14): a split band
 * and cup selector with no list of its pairs. Lane Bryant's Cacique "Unlined
 * Full Coverage No-Wire Bra With Lace" in Black showed 38DDD at Best Match,
 * "This size is in stock", where every band but 46 and every cup but C was
 * crossed out: two rows say which bands and which cups exist, never which
 * combinations are in stock, and findAvailableSize() reads such a grid as every
 * band with every cup. The engine claims no stock from it (decideAnswer.js).
 * Not a grid with a row marked sold out right through, which says nothing is in
 * stock, whatever is chosen in the other row (Phase 382, B3), as before.
 *
 * @param {object|null} grid
 * @returns {boolean}
 */
function splitRowsWithoutPairs(grid) {
  return !!grid && grid.splitSelector === true && grid.availablePairs == null
    && Array.isArray(grid.availableBands) && grid.availableBands.length > 0 && Array.isArray(grid.availableCups) && grid.availableCups.length > 0;
}

/**
 * Phase 436 (Dan's brief, item 1; Phase 433's question 8): where a listing's
 * own band and cup rows leave her size out, which row and where. La Senza's cup
 * row ends at DDD and a 32G body was shown 32G, "Check stock when you pick your
 * size". A band is read as Phase 380 read it (every band the band row prints,
 * sold out or not); a cup by every cup the cup row prints (sizeDataExtractor.js
 * offeredCups), or, where the page shows her band selected on a host whose cup
 * row follows the band, by that band's own cups. Never by a cup row a host
 * rewrites to the selected band's cups (siteAdapters.js `cupRowFollowsBand`),
 * and, where the row prints a letter this project cannot read, only below its
 * smallest letter read (every such letter names a cup of at least DD's size,
 * Phase 353).
 *
 * @param {object|null} grid - a split grid (sizeDataExtractor.js selectSplitBandCupSelectorGrid())
 * @param {{band:number, cup:string}|null} size
 * @returns {{axis:'band'|'cup', from:(number|string), to:(number|string), past:('above'|'below'|null), printed:Array}|null}
 */
function rowsLeaveOut(grid, size) {
  if (!grid || grid.splitSelector !== true || !size || size.band == null || !size.cup) return null;
  const bands = Array.isArray(grid.offeredBands) ? grid.offeredBands.map(Number).filter((b) => !Number.isNaN(b)) : [];
  if (bands.length && !bands.includes(size.band)) {
    const from = Math.min(...bands);
    const to = Math.max(...bands);
    return { axis: 'band', from, to, past: size.band > to ? 'above' : (size.band < from ? 'below' : null), printed: [...bands].sort((a, b) => a - b) };
  }
  const at = _szCupLetters.indexOf(size.cup);
  if (at === -1) return null;
  const ofCups = (cups) => {
    const places = cups.map((cup) => _szCupLetters.indexOf(cup)).filter((i) => i !== -1).sort((a, b) => a - b);
    if (!places.length || places.includes(at)) return null;
    const from = places[0];
    const to = places[places.length - 1];
    return { axis: 'cup', from: _szCupLetters[from], to: _szCupLetters[to], past: at > to ? 'above' : (at < from ? 'below' : null), printed: places.map((i) => _szCupLetters[i]) };
  };
  if (grid.cupRowBand === size.band && Array.isArray(grid.cupRowCups) && grid.cupRowCups.length) return ofCups(grid.cupRowCups);
  if (grid.cupRowFollowsBand === true) return null;
  const left = Array.isArray(grid.offeredCups) && grid.offeredCups.length ? ofCups(grid.offeredCups) : null;
  if (left && grid.offeredCupsUnread === true && left.past !== 'below') return null;
  return left;
}

/**
 * Phase 450 (Dan's brief, item 3): the pairs a split grid's own rows confirm are
 * made, where the cup row is rewritten to the selected band's cups
 * (`cupRowFollowsBand`) and no list says which pairs are made: the selected
 * band's own cups, every one the row prints, sold out or not. Nothing about
 * any other band: a band on the band row may make cups the selected band's row
 * lacks, or lack cups it has. Empty where no band is shown selected.
 *
 * @param {object|null} grid
 * @returns {string[]}
 */
function rowsConfirmed(grid) {
  if (!grid || grid.splitSelector !== true || grid.cupRowBand == null || !Array.isArray(grid.cupRowCups)) return [];
  return grid.cupRowCups.filter(Boolean).map((cup) => `${grid.cupRowBand}${cup}`);
}

/**
 * Phase 436: the closest size a split grid's own rows sell to a size they leave
 * out, ranked as every closest is (findAvailableSize(): her true sister size one
 * band away first, then one cup on her band, then the cheapest in inches), among
 * the combinations the listing's own product data lists where it lists them
 * (content.js listingMadeSizes), else every band of the band row with every cup
 * of the cup row. Its stock is not known, and it says so (`stockNotShown`): the
 * card names it "Closest size here", never "in stock".
 *
 * @param {{band:number, cup:string}} size
 * @param {object} grid
 * @param {string[]|null} madeSizes - content.js's listingMadeSizes
 * @returns {{targetLabel:string, band:number, cup:string, label:string, bandDiff:number, volumeDiff:number, inches:number, stockNotShown:true}|null}
 */
/**
 * Phase 463: the bands and cups a split grid's rows draw open. Where a mark names
 * the pair with the chip selected in the other row on a cup row that isn't the
 * band's own (Lane Bryant, Soma, Huit, Macy's tiles), a crossed cup stays on
 * availableCups (it is sold out with the selected band only, so it says nothing
 * of her size at another band); but a size named for her to try (a closest, a
 * sister) is never one on a cup the page draws crossed. A cup row that is the
 * selected band's own (`cupRowFollowsBand`) is read as before, and so is the band
 * row: a band tile greyed with a cup selected is that one pair (Phase 380, Macy's
 * macys-430718, whose band 32 greys with cup C while its own data has 32D in stock).
 *
 * @param {object} grid
 * @returns {{bands:number[], cups:string[]}}
 */
function openOnRows(grid) {
  const sold = new Set(Array.isArray(grid.soldOutPairs) ? grid.soldOutPairs : []);
  const asBefore = grid.cupRowFollowsBand === true || grid.cupRowBand == null;
  return {
    bands: grid.availableBands || [],
    cups: (grid.availableCups || []).filter((cup) => asBefore || !sold.has(`${grid.cupRowBand}${cup}`)),
  };
}

function closestOnRows(size, grid, madeSizes) {
  if (!size || !grid) return null;
  // Phase 456 (Phase 455's triage, T2): a band or cup the row crosses out has
  // nothing in stock in it (Lane Bryant's and Soma's whole-row marks), so the
  // closest is named only from the rows left open (availableBands and
  // availableCups: the marks already set aside where a host's marks state
  // nothing). Not where the cup row is the selected band's own (`cupRowFollowsBand`),
  // whose marks speak for that band alone.
  // Phase 463: open as the rows draw them (openOnRows()).
  const drawn = openOnRows(grid);
  const openRows = grid.cupRowFollowsBand !== true && drawn.bands.length && drawn.cups.length;
  const bands = openRows ? drawn.bands
    : (Array.isArray(grid.offeredBands) && grid.offeredBands.length ? grid.offeredBands : (grid.availableBands || []));
  const cups = openRows ? drawn.cups
    : (Array.isArray(grid.offeredCups) && grid.offeredCups.length ? grid.offeredCups : (grid.availableCups || []));
  let made = (Array.isArray(madeSizes) ? madeSizes : []).map((s) => String(s).replace(/\s+/g, '').toUpperCase()).filter((s) => /^\d{2}[A-Z]+$/.test(s));
  // Phase 450 (Dan's brief, item 3; his Maidenform SE6990 in the Shop tab, 36C
  // selected: "Closest suggestion 34DD", where band 34's own row showed A, C and
  // D): where the cup row is the selected band's own cups (`cupRowFollowsBand`)
  // and nothing lists which pairs are made, a cup row speaks only for that band.
  // The closest is named among its pairs alone (rowsConfirmed()), or not at all.
  if (!made.length && grid.cupRowFollowsBand === true) {
    made = rowsConfirmed(grid);
    if (!made.length) return null;
  }
  const rows = { availableBands: bands, availableCups: cups, ...(made.length ? { availablePairs: made } : {}),
    // A combination the page's own chips mark sold out (Macy's tiles) is never the one named.
    ...(Array.isArray(grid.soldOutPairs) ? { soldOutPairs: grid.soldOutPairs } : {}) };
  const found = findAvailableReadableSize({ band: size.band, cup: size.cup }, rows);
  const pick = found.nearestBeyondReach ? { band: found.nearestBeyondReach.band, cup: found.nearestBeyondReach.cup }
    : (found.candidates && found.candidates[0] && found.candidates[0].relation !== 'exact' ? found.candidates[0] : null);
  if (!pick) return null;
  const bandDiff = _szBandIndex(pick.band) - _szBandIndex(size.band);
  const cupDiff = _szCupLetters.indexOf(pick.cup) - _szCupLetters.indexOf(size.cup);
  return {
    targetLabel: `${size.band}${size.cup}`, band: pick.band, cup: pick.cup, label: `${pick.band}${pick.cup}`,
    bandDiff, volumeDiff: bandDiff + cupDiff, inches: bandStepCost(bandDiff, cupDiff), stockNotShown: true,
  };
}

/**
 * Phase 442 (Dan's brief, item 2; his Lane Bryant Cacique card, 2026-10-18): her
 * sister size on a split grid's rows, where her own size is on them. Phase 436
 * shows her size there with its stock unread and kept it as the only candidate,
 * so RULEBOOK 418.2's line ("Sister size: 40DD.") had nothing to name: bands 38
 * and 40 and cups DD and DDD open on the rows, 40DD on the listing, no line. A
 * sister is one whose band and cup are both open on the rows (not crossed out,
 * as Dan read the page), among the combinations the listing's own product data
 * lists where it lists them, never a pair its chips mark sold out; ranked as
 * findAvailableReadableSize() finds them, both returned, the looser band first. Not
 * where the cup row is the selected band's own cups (siteAdapters.js
 * `cupRowFollowsBand`) and no list says which pairs are made: that row says
 * nothing about another band. Its stock is unread (`stockUnread`). Where the
 * chips' marks name a pair with the chip selected in the other row (Macy's tiles:
 * `statedInStockPairs`, `cupRowBand`), the open chips are not a cross product
 * (with band 34 and cup C selected, an open H says 34H, not 32H), so only a sister
 * the rows state in stock is named: macys-430718's 34G was told "32H", which the
 * listing doesn't make.
 *
 * @param {{band:number, cup:string}} size - her size, on the rows
 * @param {object} grid - a split grid (splitRowsWithoutPairs())
 * @param {string[]|null} madeSizes - the sizes the listing's own data says are made
 * @returns {Array<{band:number, cup:string, label:string, relation:string, distance:number, note:string, confidence:string, stockUnread?:true}>}
 */
function sistersOnRows(size, grid, madeSizes) {
  if (!size || !grid || grid.splitSelector !== true) return [];
  const made = (Array.isArray(madeSizes) ? madeSizes : []).map((s) => String(s).replace(/\s+/g, '').toUpperCase()).filter((s) => /^\d{2}[A-Z]+$/.test(s));
  if (!made.length && grid.cupRowFollowsBand === true) return [];
  // Phase 463: open as the rows draw them (openOnRows()).
  const drawn = openOnRows(grid);
  const rows = { availableBands: [...new Set([...drawn.bands, size.band])], availableCups: [...new Set([...drawn.cups, size.cup])],
    ...(made.length ? { availablePairs: [...new Set([...made, `${size.band}${size.cup}`])] } : {}),
    // Her own size is the card's either way (decideAnswer.js); only the sister is looked for.
    ...(Array.isArray(grid.soldOutPairs) ? { soldOutPairs: grid.soldOutPairs.filter((p) => p !== `${size.band}${size.cup}`) } : {}) };
  const found = findAvailableReadableSize({ band: size.band, cup: size.cup }, rows);
  if (found.status !== 'exact') return [];
  const stated = new Set(Array.isArray(grid.statedInStockPairs) ? grid.statedInStockPairs : []);
  // Phase 463 (Dan's batch 4): where only a band is selected and the cup row is
  // not that band's own (Lane Bryant, Soma, Huit: every cup printed, crossed for
  // the selected band only), the band row's marks are the whole band's, as with
  // nothing selected: a sister is named as on rows with nothing selected, open
  // on both rows as the page draws them (openOnRows(): never on a crossed chip),
  // in stock only where the selected band's row states it.
  // And where the marks state no pair at all (Huit, `stockPairsRequired`: a mark only takes the checked
  // band's pair out), the rows are read as before.
  const bandOnlySelected = grid.cupRowFollowsBand !== true && grid.cupRowBand != null && grid.bandRowCup == null;
  const statesNoPair = grid.cupRowFollowsBand !== true && !Array.isArray(grid.statedInStockPairs);
  const marksNamePairs = !bandOnlySelected && !statesNoPair && (Array.isArray(grid.statedInStockPairs) || grid.cupRowBand != null);
  return (found.sisterSizes || []).filter((c) => !marksNamePairs || stated.has(c.label))
    .map((c) => (stated.has(c.label) ? c : { ...c, stockUnread: true }));
}

// Phase 380, Stage 3: required once, on first use (a top-level require would be
// circular); resolving it on every call made a catalogue replay much slower.
let _szAlphaLazy = null;
const _szAlphaLazyModule = () => (_szAlphaLazy || (_szAlphaLazy = require('./alphaSizeAvailability')));

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { splitRowsWithoutPairs, rowsLeaveOut, rowsConfirmed, closestOnRows, sistersOnRows, bandOnlyStock, readListingCupRange, withStockShown, halfCupSizeFor, halfCupShown, findAvailableSize, findUnmadeListingSize, unreadCupsNearSize, MAX_BAND_SUBSTITUTION_STEPS, MAX_SUBSTITUTE_INCHES, MAX_SAME_BAND_CUP_STEPS, bandStepCost, cheapestInStock, sizeGridPairsReadable, classifyRelation, rateCandidateConfidence, substituteRatingCeiling, ratingCeiling, capRating, ratingForSizeShown, substituteGap, otherColourAvailability, RATING_LADDER, noteForRelation, selectAlternateCandidates, gridMatchConfidence };
}
