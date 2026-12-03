/**
 * Measured — core fit-math engine
 *
 * This is the deterministic layer: given a user's two measurements
 * (underbust and bust, in inches), it computes a band/cup size using
 * the "new method" widely recommended by bra-fitting communities
 * (round underbust to the nearest even number, rather than the older
 * "add 4-5 inches" method, which tends to overestimate band size).
 *
 * No AI, no network calls, no external dependencies. This module
 * should stay pure and fully testable on its own — it's the ground
 * truth that everything else (style modifiers, brand corrections,
 * page-reading) sits on top of later.
 */

// Cup letter progression, in order. Index = number of inches over band
// (rounded to nearest whole inch), roughly one cup letter per inch.
//
// WIDENED PAST K IN ITEM 5b. L, M, N and O are not new research: they are
// lifted from `brands.json`'s `international_cup_conversion`, the UK-to-US
// table published identically by Freya and Elomi and printed pair-by-pair
// on every Parfait variant label. Three sources, agreeing letter for
// letter, and `brandAlphaTables.test.js` pins the array against that table
// on every run so the two cannot drift.
//
// IT STOPS AT O BECAUSE THE SOURCES DO. The conversion's last pair is
// UK K = US O, and Elomi's own size guide sells exactly that far. Earlier
// prose in this repo said the extension was "L, M, N, O, P"; there is no P
// in the table, in any of the three sources, or anywhere in brands.json.
// That fifth letter was an accretion in the write-ups, and item 5b's rule
// was to source this from the table rather than re-derive it, so the array
// takes the four letters that exist and not the five that were claimed.
// A P needs a published source first, the same as any other letter here.
// Phase 380: the values are in src/sizingConstants.js, loaded before this file.
var _feK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
var CUP_LETTERS = _feK.CUP_LETTERS;

// Valid US band sizes run in even numbers.
//
// WIDENED PAST 50 IN PHASE 117, and the old ceiling was never sourced. The
// one-line comment above is all this constant has ever carried, and it
// justifies the STEP (even numbers) while saying nothing about either
// ENDPOINT. Checked in git rather than assumed: the array arrived at [28..50]
// in the initial commit (the Phase 29/30 snapshot) and was never edited
// again, while brands with larger ranges were added around it. So this was an
// arbitrary cutoff that never got revisited, not a deliberate scoping to a
// known set of manufactured sizes — the two possibilities this phase was
// asked to separate before touching anything.
//
// 52 AND 54 ARE SOURCED, not extrapolated by continuing the +2 pattern.
// Torrid's own "TORRID BRA SIZE CHART" publishes both as real bands with
// explicit underbust buckets (50-52 -> 52, 52-54 -> 54); it was read live
// from the page DOM and all 80 of its cells were replayed through Torrid's
// own calculator, 80 of 80 agreeing. Cacique / Lane Bryant independently
// declares `band_range` [34, 54] against two of its own size-guide pages.
// Both entries are in `brands.json` and `brandFormula.test.js` now pins this
// array against them on every run, so the two cannot drift.
//
// IT STOPS AT 54 BECAUSE THE SOURCES DO, the same discipline CUP_LETTERS
// states above. No entry on file reaches a 56, so no 56 is claimed here.
//
// THIS CONSTANT STAYS, and that was the real question — a brand's own
// `band_range` cannot replace it, for three reasons each checked against the
// data rather than reasoned about. (1) `calculateBandSize()` below is the
// brand-agnostic base formula; on that path there is no brand in scope to
// read a range off. (2) Four entries (blush, nike, hm, sewn) declare no
// `band_range` at all, and `clampBandToRange()` deliberately falls back to
// this array for them. (3) Naturana's `band_range` is [70, 110] in
// CENTIMETRES, and this project has `cup_ladder` for cup vocabulary but no
// band equivalent, so a range carries no unit to check — deriving valid bands
// from `band_range` would mint bands 70 through 110 for that one entry.
// The two lists answer different questions: this one is which band numbers
// exist in the US system, `band_range` is which of them a brand carries.
// That is a two-level design and not the two-rival-sources-of-truth shape
// Calvin Klein's entry warns about, where both claim the SAME fact.
var VALID_BANDS = _feK.VALID_BANDS;

/**
 * PHASE 360: the bands below the ladder a body is sized in, the owner's
 * decision of 2026-09-26 ("show a real size").
 *
 * Phase 357's nearest even band put underbusts of 25" to 26.99" at band 26 and
 * 23" to 24.99" at band 24, below VALID_BANDS, so they were shown "≤28" with no
 * size. Their own size is now named at that band, honestly, and sized
 * everywhere else as its sister size at 28: the same cup volume (the cup
 * counted from half-way between underbust and band, `measuredCupStep()`, moves
 * exactly one letter per band step), which is what every size rule, brand
 * range and chart below reads. A listing that sells her band is read as selling
 * it (src/sizeAvailability.js), and one that does not is offered the 28 by the
 * substitution rules: one band step from 26, a sister size; two from 24, the
 * closest available size at 4 inches, the outer limit (MAX_SUBSTITUTE_INCHES).
 * Band 22 and below is 6 inches or more from any 28, past that limit, so those
 * bodies keep Phase 131's "≤28".
 *
 * Not added to VALID_BANDS. No brand on file declares a band below 28, the
 * ladder's rungs are what every range, chart and picker is built on, and a
 * catalogue survey this phase found no store that sells a 24 or 26 bra band
 * (the only 24s and 26s on file were knicker and dress sizes). Readers accept
 * these two only where a cup is attached to them ("26DD", or a variant list
 * whose other option is cups), never as a bare number.
 */
var SUB_LADDER_BANDS = _feK.SUB_LADDER_BANDS;

/**
 * The band this underbust asks for, BEFORE the ladder is applied.
 *
 * ITEM 5g. This is the band-axis twin of `cupDifference()` below, and it
 * exists for the identical reason: `calculateBandSize()` answers "which
 * band" and CANNOT answer "is that band real", because it snaps to
 * VALID_BANDS and returns a bare number. Every caller then treats a
 * ladder-clamped 54 exactly like a measured 54.
 *
 * That is not hypothetical. `measurementValidation.js` accepts an
 * underbust up to 60 as realistic, and this ladder stops at 54, so
 * underbusts 55-60 are values this project explicitly calls plausible and
 * then silently moves. Phase 117 recorded the ordering that hid Torrid's
 * case and noted nothing on file could reach it any more — true of
 * `brands.json`, which is what its guard reads, and not true of the
 * measurement domain, which no guard was watching.
 *
 * PHASE 357: THE NEAREST EVEN INCH. This used to round to a whole inch
 * first and then move an odd result up, so band B took every underbust
 * from B - 1.5 to B + 0.49, and 32.5" was band 34. Phase 354 checked five
 * sources that state a band rule (A Bra That Fits, Triumph UK, Brastop,
 * Victoria's Secret UK, Le Mystère): every one takes the nearest even
 * band, so 32.5" is band 32. Band B now takes B - 1 up to B + 0.99. An
 * exact odd inch is still a tie and still goes up (31" is band 32), as it
 * always has; the cup below settles which volume that body gets. Even
 * whole inches are unchanged. This is Cacique's own calculator's rounding
 * too, `2 * Math.round(band / 2)`, read in its source in Phase 139.
 *
 * @param {number} underbustInches
 * @returns {number} the pre-ladder band, which may sit outside VALID_BANDS
 */
function rawBandSize(underbustInches) {
  // Phase 380, Stage 2: NaN and Infinity are numbers above nothing, and slipped
  // past this check: an unreadable underbust sized as "28undefined".
  if (typeof underbustInches !== 'number' || !Number.isFinite(underbustInches) || underbustInches <= 0) {
    throw new Error('underbustInches must be a positive number');
  }
  // Math.round takes an exact half up, so an exact odd inch goes to the
  // even band above it.
  return 2 * Math.round(underbustInches / 2);
}

/**
 * Is this body past either end of the band ladder?
 *
 * ITEM 5g, and deliberately the same shape as `exceedsCupLadder()`: a
 * finite array has a top, widening it removes nobody from the far side,
 * and the defect was never where the top sat — it was that crossing it
 * produced silence. The answer is derived from the array, so moving
 * VALID_BANDS moves this and cannot leave a stale constant behind.
 *
 * WIDENING VALID_BANDS IS NOT THE FIX HERE and should not be read as one.
 * Phase 117 pinned this ladder's top to the largest band any brand
 * actually declares, precisely so it cannot run ahead of the sources into
 * bands nobody publishes — the accretion item 5b removed from
 * CUP_LETTERS. No source on file publishes a 56, so no 56 is claimed.
 *
 * @param {number} underbustInches
 * @returns {boolean}
 */
function exceedsBandLadder(underbustInches) {
  const raw = rawBandSize(underbustInches);
  return raw > VALID_BANDS[VALID_BANDS.length - 1] || raw < VALID_BANDS[0];
}

/**
 * Calculate band size from an underbust measurement (inches).
 * Rounds to the nearest even number, per the "new method."
 *
 * LOSSY BY DESIGN, on the same terms `calculateCupSize()` states below:
 * it returns a number and nothing else, so a clamped band is
 * indistinguishable from a measured one at every call site. Ask
 * `exceedsBandLadder()` alongside it whenever the answer will be shown to
 * someone. `calculateSize()` below now does.
 *
 * @param {number} underbustInches
 * @returns {number} band size, e.g. 34
 */
function calculateBandSize(underbustInches) {
  const band = rawBandSize(underbustInches);
  // clamp to the closest valid band size in range
  return VALID_BANDS.reduce((closest, candidate) =>
    Math.abs(candidate - band) < Math.abs(closest - band) ? candidate : closest
  );
}

// The largest bust-minus-band difference this ladder can express. Derived
// from the array rather than written down, so widening CUP_LETTERS moves
// this automatically and cannot leave a stale constant behind.
var CUP_LADDER_MAX_DIFFERENCE = CUP_LETTERS.length - 1;

/**
 * The rounded bust-minus-band difference, before any clamping. This is
 * the number calculateCupSize() throws away, and the reason it is
 * exported separately: a caller that needs to know whether an answer is
 * real must be able to ask.
 *
 * @param {number} bustInches
 * @param {number} bandSize
 * @returns {number}
 */
function cupDifference(bustInches, bandSize) {
  return Math.round(bustInches - bandSize);
}

/**
 * The cup step this project's OWN size takes at a band: the cup the body's
 * own volume asks for there. Phase 357, the fix Phase 354 proposed (Part 0.4).
 *
 * `cupDifference()` counts the cup from the band, so every inch the band sits
 * away from the body comes straight off (or onto) the cup. By sister-size
 * logic an inch of band is worth only half a cup, so a 31" underbust, rounded
 * up to band 32, sat exactly half-way between two cup volumes and was always
 * given the smaller (31"/37" was 32DD). Counting the cup from half-way between
 * the underbust and the band, `bust - (underbust + band) / 2`, is A Bra That
 * Fits' manual rule, and it gives the cup the body's own volume asks for at the
 * band chosen.
 *
 * A body exactly half-way between two cups takes the LARGER, as Brastop and
 * Victoria's Secret UK both break that tie (the only two sources Phase 354
 * found that address it). Math.round takes a half up; the difference is first
 * rounded to a millionth of an inch, because measurements arrive in 0.01"
 * steps and half of one is not always exact in binary (31.3" and 37.15" is a
 * true 5.5, which floating point can read as 5.4999...).
 *
 * On an even whole-inch underbust the band IS the underbust, so this is
 * `cupDifference()` exactly: 32"/38" is 32DDD, as before.
 *
 * Unclamped, like `cupDifference()`: the caller clamps and asks whether the
 * ladder ran out.
 *
 * @param {number} underbustInches
 * @param {number} bustInches
 * @param {number} bandSize - the band this project's size uses
 * @returns {number} an index into CUP_LETTERS, possibly below 0 or past the top
 */
function measuredCupStep(underbustInches, bustInches, bandSize) {
  const difference = bustInches - (underbustInches + bandSize) / 2;
  return roundHalfUp(difference);
}

/**
 * Phase 380, Stage 3: the one halfway rule for her measurements. Rounded to a
 * millionth first, then a half up: measurements arrive in 0.01" steps, and
 * half of one is not always exact in binary (measuredCupStep() says why). The
 * cup count and the half-cup step (src/sizeAvailability.js halfCupSizeFor())
 * both round with it. A chart's printed values are split halfway in one place
 * too, src/chartMatcher.js singleValuesAsRanges(), a matching rule of its own.
 *
 * @param {number} value
 * @returns {number}
 */
function roundHalfUp(value) {
  return Math.round(Math.round(value * 1e6) / 1e6);
}

/**
 * Does this body need a cup larger than the ladder can name?
 *
 * Phase 86. This exists because `calculateCupSize()` below answers
 * "which letter" and CANNOT answer "is that letter real", and for eight
 * months it was the only thing anyone asked. A 12" difference came back
 * as "K" — a specific, plausible, wrong letter — and every consumer
 * downstream treated it exactly like a correct one, up to and including
 * awarding it Best Match.
 *
 * WIDENING CUP_LETTERS DID NOT RETIRE THIS, and item 5b has now been and
 * gone without touching it. That phase added L, M, N and O, which moved
 * the edge from 11" to 15" and removed nobody from the far side of it: a
 * ladder is a finite array and a finite array has a top. The bug was
 * never that the top was at K. It was that crossing the top produced
 * silence. If a later phase widens the array again and deletes this
 * check on the grounds that the range now "covers everyone", the
 * identical failure returns unchanged, just rarer and therefore harder
 * to find.
 *
 * The edge moved to 15" and not the 16" item 5b predicted, because the
 * prediction assumed a fifth letter P that no source publishes. See the
 * note on CUP_LETTERS above. Nothing here depends on which it was: this
 * function asks the array how long it is.
 *
 * @param {number} bustInches
 * @param {number} bandSize
 * @returns {boolean}
 */
function exceedsCupLadder(bustInches, bandSize) {
  return cupDifference(bustInches, bandSize) > CUP_LADDER_MAX_DIFFERENCE;
}

/**
 * Calculate cup size from a bust measurement and a band size.
 * The difference between bust and band, in whole inches, maps to a
 * cup letter (0-1" = AA, 1-2" = A, 2-3" = B, and so on).
 *
 * LOSSY BY DESIGN, AND THAT IS THE POINT TO KNOW. It returns a letter
 * and nothing else, so a clamped answer is indistinguishable from an
 * exact one at every call site. Ask `exceedsCupLadder()` alongside it
 * whenever the answer will be shown to someone. `calculateSize()` below
 * already does.
 *
 * @param {number} bustInches
 * @param {number} bandSize - the result of calculateBandSize()
 * @returns {string} cup letter, e.g. "D"
 */
function calculateCupSize(bustInches, bandSize) {
  if (typeof bustInches !== 'number' || !Number.isFinite(bustInches) || bustInches <= 0) {
    throw new Error('bustInches must be a positive number');
  }
  const diff = cupDifference(bustInches, bandSize);
  const index = Math.max(0, Math.min(diff, CUP_LADDER_MAX_DIFFERENCE));
  return CUP_LETTERS[index];
}

/**
 * Full size calculation from raw measurements.
 *
 * @param {number} underbustInches
 * @param {number} bustInches
 * @returns {{band: number, cup: string, label: string}}
 */
function calculateSize(underbustInches, bustInches) {
  if (typeof bustInches !== 'number' || !Number.isFinite(bustInches) || bustInches <= 0) {
    throw new Error('bustInches must be a positive number');
  }
  const band = calculateBandSize(underbustInches);
  // Phase 357: the cup is `measuredCupStep()`, counted from half-way between
  // the underbust and the band, not `calculateCupSize()`'s bust minus band.
  // `calculateCupSize()` stays as it was: brand charts that count bust minus
  // band (src/brandFormula.js) still use it.
  const step = measuredCupStep(underbustInches, bustInches, band);
  const cup = CUP_LETTERS[Math.max(0, Math.min(step, CUP_LADDER_MAX_DIFFERENCE))];
  const size = { band, cup, label: `${band}${cup}` };
  // Phase 86: the clamp now SURVIVES. The extra fields appear only when
  // the ladder was actually exceeded, so an ordinary size keeps the exact
  // three-key shape every existing caller and test already expects, and
  // `if (size.beyondLadder)` is the whole consumer contract.
  if (step > CUP_LADDER_MAX_DIFFERENCE) {
    size.beyondLadder = true;
    size.trueDifference = step;
  }
  // ITEM 5g: and the BAND clamp survives too, on exactly the same terms.
  // Extra keys only when the ladder was really crossed, so an ordinary size
  // keeps its three-key shape and `if (size.beyondBandLadder)` is the whole
  // consumer contract, mirroring `if (size.beyondLadder)` directly above.
  //
  // `trueBand` is the honest number and `cup` above is NOT recomputed from
  // it, deliberately. The cup shown belongs to the band shown; swapping one
  // and not the other would produce a pair that never existed. What this
  // says is "the band you were given is the end of the ladder, not your
  // measurement" — the same thing `trueDifference` says one axis over.
  if (exceedsBandLadder(underbustInches)) {
    const trueBand = rawBandSize(underbustInches);
    // PHASE 360: below the floor, within reach of it. The size above is
    // already the sister size at the floor band (measuredCupStep() counts the
    // cup at that band from the body's own volume), so it stands as the size
    // used everywhere; her own size at her own band travels with it, and the
    // "beyond the ladder" flags are not set. SUB_LADDER_BANDS's comment.
    if (SUB_LADDER_BANDS.includes(trueBand) && band === VALID_BANDS[0]) {
      const steps = (band - trueBand) / 2;
      const ownStep = step + steps;
      // Both cups really on the ladder, so the 28 holds her volume exactly.
      if (step >= 0 && ownStep <= CUP_LADDER_MAX_DIFFERENCE) {
        const ownCup = CUP_LETTERS[ownStep];
        size.belowBandFloor = { band: trueBand, cup: ownCup, label: `${trueBand}${ownCup}`, steps };
        return size;
      }
    }
    size.beyondBandLadder = true;
    size.trueBand = trueBand;
    // Phase 518 (the 1.1.0 audit, F1.4): her underbust itself, for the "Why" that quotes it
    // ("Your underbust measures 55\"", where trueBand is the band it rounds to, 56).
    size.trueUnderbust = underbustInches;
  }
  return size;
}

/**
 * Phase 364, Part 4 (Phase 360's found-not-fixed): a listing's own band claim
 * ("size up one band", "runs small in the band") for a body below the ladder,
 * moved from HER band, not from the 28 she was sized at. Phase 360 applied the
 * claim to the 28 (26G sized as 28DDD, "size up" gave 30DDD, two bands from
 * her) and lost a "size down" at the floor. Here the claim moves her own band
 * by its own steps, and the cup keeps whatever shift the style gave the 28.
 *
 *   - at or above 28: that size, on the ladder (26G, size up: 28G);
 *   - still below 28: her new band, with its sister at 28 as Phase 360 carries
 *     it (26G, size down: 24G, sister 28DD);
 *   - past either end of the cup ladder, or below band 24: null, and the caller
 *     keeps Phase 360's answer.
 *
 * @param {{band:number, cup:string}} adjusted - the style step's size, at or claim-moved from 28
 * @param {{band:number, cup:string}} base28 - the 28 she was sized at
 * @param {number} steps - band steps from her own band up to 28
 * @param {number} claimSteps - the claim, in band steps (+1 up, -1 down)
 * @returns {{band:number, cup:string, label:string, belowBandFloor?:object}|null}
 */
function belowFloorClaimSize(adjusted, base28, steps, claimSteps) {
  if (!adjusted || !base28 || base28.band !== VALID_BANDS[0] || !(steps >= 1) || !claimSteps) return null;
  const baseIndex = CUP_LETTERS.indexOf(base28.cup);
  const shownIndex = CUP_LETTERS.indexOf(adjusted.cup);
  if (baseIndex === -1 || shownIndex === -1) return null;
  const cupIndex = baseIndex + steps + (shownIndex - baseIndex);
  const band = VALID_BANDS[0] - 2 * steps + 2 * claimSteps;
  if (cupIndex < 0 || cupIndex > CUP_LADDER_MAX_DIFFERENCE) return null;
  const cup = CUP_LETTERS[cupIndex];
  if (band >= VALID_BANDS[0]) {
    return VALID_BANDS.includes(band) ? { band, cup, label: `${band}${cup}` } : null;
  }
  if (!SUB_LADDER_BANDS.includes(band)) return null;
  const ownSteps = (VALID_BANDS[0] - band) / 2;
  const sisterIndex = cupIndex - ownSteps;
  if (sisterIndex < 0) return null;
  const sister = { band: VALID_BANDS[0], cup: CUP_LETTERS[sisterIndex], label: `${VALID_BANDS[0]}${CUP_LETTERS[sisterIndex]}` };
  return { band, cup, label: `${band}${cup}`, belowBandFloor: { band, cup, label: `${band}${cup}`, steps: ownSteps, sister } };
}

/**
 * PHASE 360: a size at the floor band, moved back to her own band below it by
 * the same sister-size step calculateSize() moved it up. For a size that has
 * been through the style and grid steps: a style shifts the cup at 28, and her
 * own size shifts with it. Null unless `size` is at the floor band and the step
 * stays on the cup ladder.
 *
 * @param {{band:number, cup:string}} size - at VALID_BANDS[0]
 * @param {number} steps - band steps down to her band (1 for 26, 2 for 24)
 * @returns {{band:number, cup:string, label:string}|null}
 */
function belowFloorSize(size, steps) {
  if (!size || size.band !== VALID_BANDS[0] || !(steps >= 1)) return null;
  const cupIndex = CUP_LETTERS.indexOf(size.cup);
  if (cupIndex === -1 || cupIndex + steps > CUP_LADDER_MAX_DIFFERENCE) return null;
  const band = VALID_BANDS[0] - 2 * steps;
  const cup = CUP_LETTERS[cupIndex + steps];
  return { band, cup, label: `${band}${cup}` };
}

/**
 * Sister sizes: bras with a different band/cup combo that hold
 * roughly the same cup volume. Used as a fallback when a brand
 * doesn't carry someone's exact size.
 *
 * Going up one band size = going down one cup letter (and vice versa)
 * to preserve the same cup volume.
 *
 * @param {number} band
 * @param {string} cup
 * @returns {{sizeUp: {band, cup, label}, sizeDown: {band, cup, label}}}
 */
function getSisterSizes(band, cup) {
  const cupIndex = CUP_LETTERS.indexOf(cup);
  if (cupIndex === -1) throw new Error(`Unknown cup letter: ${cup}`);

  const bandIndex = VALID_BANDS.indexOf(band);
  if (bandIndex === -1) throw new Error(`Unknown band size: ${band}`);

  const result = {};

  // Sister size up: bigger band, smaller cup letter
  if (bandIndex < VALID_BANDS.length - 1 && cupIndex > 0) {
    const upBand = VALID_BANDS[bandIndex + 1];
    const upCup = CUP_LETTERS[cupIndex - 1];
    result.sizeUp = { band: upBand, cup: upCup, label: `${upBand}${upCup}` };
  }

  // Sister size down: smaller band, bigger cup letter
  if (bandIndex > 0 && cupIndex < CUP_LETTERS.length - 1) {
    const downBand = VALID_BANDS[bandIndex - 1];
    const downCup = CUP_LETTERS[cupIndex + 1];
    result.sizeDown = { band: downBand, cup: downCup, label: `${downBand}${downCup}` };
  }

  return result;
}

// Guarded so this same file works two ways with zero rewrite: `require()`d
// by the Node test runner (where `module` exists) and loaded via a plain
// <script> tag in the extension popup (where `module` does not exist and
// referencing it would throw). In the browser case the functions above are
// already on `window` as ordinary global function declarations.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CUP_LETTERS,
    VALID_BANDS,
    SUB_LADDER_BANDS,
    belowFloorClaimSize,
    belowFloorSize,
    CUP_LADDER_MAX_DIFFERENCE,
    calculateBandSize,
    rawBandSize,
    exceedsBandLadder,
    calculateCupSize,
    cupDifference,
    measuredCupStep,
    roundHalfUp,
    exceedsCupLadder,
    calculateSize,
    getSisterSizes,
  };
}
