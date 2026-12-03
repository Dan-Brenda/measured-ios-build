/**
 * Measured: the body sizing engine for swim and underwear charts (SU-3)
 *
 * One pure function, sizeForBody(): her measurements, her bra size (where a
 * chart lists bra sizes) and one chart record in the format of
 * SWIM_UNDERWEAR_RESEARCH_PROTOCOL.md section 10 go in; one answer comes out:
 * the size in the chart's own label, the measurement that decided it, the
 * evidence behind it and the highest rating it can carry, or a refusal with
 * its reason. No DOM, no storage, no request. Since Phase 509 it ships for one
 * reader only, src/bustReader.js (a letter-sized bra at a brand whose own chart
 * sizes by bust); swim and underwear call it from SU-8, behind the swimUnderwear
 * flag.
 *
 * The rules, in the order SWIM_UNDERWEAR_PLAN.md ("How each garment is
 * sized", as corrected by SU-1 and approved by Dan on 2026-11-12) gives them:
 *
 *   1. Letter swim tops whose chart lists bra sizes per letter: her bra size
 *      picks the letter. Else the brand's rule, else her bust.
 *   2. Letter plus cup group ("M D/DD"): her bra size picks the group, her
 *      bust the letter.
 *   3. Bottoms and underwear: the brand's rule, else her hips. Numeric
 *      underwear sizes are read through the brand's own chart.
 *   4. One-pieces: the brand's rule, else the largest size any measurement
 *      lands in.
 *   5. Charts that print one value per size (most dress-size swim): see
 *      "Between two sizes" below (proposed, for Dan).
 *   6. A set sold in one size: the larger of the top's and the bottom's
 *      answer. Linked separates are asked piece by piece.
 *   7. One-size items: proposed, for Dan (oneSizeAnswer()).
 *   8. No chart for the brand: the usual conversion, the size most of the
 *      charts on file for that garment give her, Fair Match.
 *   9. Best Match needs the brand's own chart (its site, its package, its
 *      licensee) and the answer-key gate (RATING_GATE_MIN_KEYS independent
 *      keys, none wrong); the card adds stock later.
 *  10. Juniors' sizes are refused, with the reason (Dan's answer 6).
 *
 * Between two sizes (Dan's answer 1 to Phase 486, as changed by his answers to
 * Phase 509): where her deciding measurement falls between two printed values
 * or ranges, or on two rows at once, the brand's own advice picks (Good Match at
 * most, as 458.1); else the nearer size: between two printed values, at the
 * chart's own rating (P4: RULEBOOK 6.3.2 splits printed values halfway, so the
 * nearer is hers), in a gap between ranges Good Match at most; exactly halfway,
 * or held by two rows, the larger, Good Match at most (P1; Fair before 509). A
 * bra size listed under two letters is Good Match at most (P2), and a chart with
 * a pending conflict answers at Good Match at most (P3). Two printed values
 * that carry the same label (Aerie's S is 4 and 6) are one size, not two.
 *
 * Measurements follow the saved format (README, "Saved measurements, the
 * format"): the plain fields are inches; `<field>Cm` holds centimeters as she
 * typed them. A chart is read in her own unit where it prints it, else in the
 * unit it prints.
 */

const _bsK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
// A brand's cup ladder, read with the bra engine's own code (Dan's answer 6 at the merge: no new ladder table).
const _bsLadder = (typeof module !== 'undefined' && module.exports) ? require('./cupLadder')
  : { resolveCupLadder, toBrandCup, toStandardCup };

const BODY_SIZING_GARMENTS = ['swim_top', 'swim_bottom', 'one_piece', 'swim_set', 'underwear'];
// Out of scope for 1.1.0 (the plan's "In scope and out"; Dan's answer 6).
const BODY_SIZING_REFUSED_KINDS = ['juniors', 'shapewear', 'sleepwear', 'loungewear', 'maternity', 'mastectomy',
  'rash_guard', 'board_shorts', 'cover_up', 'competition', 'mens', 'boys', 'girls'];
const BODY_SIZING_MEASUREMENTS = ['underbust', 'bust', 'waist', 'hips'];
// A brand's own source (the protocol, section 2: ranks 1 and 2; Dan's answer 9 for packages).
const BODY_SIZING_OWN_SOURCES = ['brand_site', 'package', 'licensee'];
const BODY_SIZING_RATINGS = ['Best Match', 'Strong Match', 'Good Match', 'Fair Match'];

const _bsRank = (rating) => BODY_SIZING_RATINGS.indexOf(rating);
const _bsLower = (...ratings) => ratings.filter(Boolean).reduce((a, b) => (_bsRank(b) > _bsRank(a) ? b : a), 'Best Match');
const _bsRound = (v) => Math.round(v * 100) / 100;

function _bsRefuse(refusal, reason, extra = {}) {
  return { ok: false, refusal, reason, ...extra };
}

/** The rating's internal value (RULEBOOK 8.1), for the code that will carry it. */
function ratingValueFor(rating) {
  const i = _bsRank(rating);
  return i === -1 ? null : _bsK.RATING_LADDER[i];
}

/* ---------- her measurements ---------- */

function _bsNumber(v) {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
}

/** Her measurements as { in: {...}, cm: {...}, unit }; a missing or unusable value is null in both. */
function readMeasurements(measurements) {
  const m = measurements || {};
  const unit = m.unit === 'cm' ? 'cm' : 'in';
  const inches = {};
  const cm = {};
  BODY_SIZING_MEASUREMENTS.forEach((key) => {
    const i = _bsNumber(m[key]);
    const c = _bsNumber(m[`${key}Cm`]);
    inches[key] = i != null ? i : (c != null ? _bsRound(c / _bsK.CM_PER_INCH) : null);
    cm[key] = c != null ? c : (i != null ? _bsRound(i * _bsK.CM_PER_INCH) : null);
  });
  return { in: inches, cm, unit };
}

/** Her bra size as { band, cup, label } from "34DD", "34 DD" or { band, cup }; null if unreadable. */
function readBraSize(braSize) {
  if (!braSize) return null;
  let band;
  let cup;
  if (typeof braSize === 'string') {
    const m = braSize.toUpperCase().replace(/\s+/g, '').match(/^(\d{2})([A-Z]{1,4})$/);
    if (!m) return null;
    band = Number(m[1]);
    cup = m[2];
  } else {
    band = Number(braSize.band);
    cup = String(braSize.cup || '').toUpperCase().replace(/\s+/g, '');
  }
  if (!Number.isFinite(band) || !cup) return null;
  return { band, cup, label: `${band}${cup}` };
}

const _bsBraLabel = (s) => String(s).toUpperCase().replace(/[\s()]/g, '');

/* ---------- labels ---------- */

/** A letter as one spelling: "2xl" is XXL, "xs" is XS. Anything else comes back trimmed and upper-cased. */
function normalizeLetter(label) {
  const up = String(label).trim().toUpperCase().replace(/\s+/g, '');
  return _bsK.LETTER_SPELLINGS[up] || up;
}

/**
 * Phase 518 (the 1.1.0 audit, F2.15 / F9.4): a letter as the one size it names, for counting the usual conversion's
 * votes: the long spellings ("X-LARGE", "SMALL") as their letters. The plus run (1X to 4X) stays its own: whether it
 * counts with the misses letters it is printed beside is for Dan (the findings).
 */
const _BS_WORD_LETTERS = { 'XX-SMALL': 'XXS', 'X-SMALL': 'XS', XSMALL: 'XS', SMALL: 'S', MEDIUM: 'M', LARGE: 'L', 'X-LARGE': 'XL', XLARGE: 'XL', 'XX-LARGE': 'XXL', XXLARGE: 'XXL' };
function _bsOneSize(letter) {
  return normalizeLetter(_BS_WORD_LETTERS[String(letter).trim().toUpperCase()] || letter);
}

/** A size's place in its own run, for "the larger" between two charts; null where it can't be ordered. */
function labelRank(label, system) {
  if (label == null) return null;
  if (system === 'letter') {
    const up = normalizeLetter(label);
    const misses = ['XXXS', ..._bsK.ALPHA_SIZE_ORDER, '4XL', '5XL'];
    if (misses.includes(up)) return misses.indexOf(up) - 1;
    const plus = _bsK.PLUS_SIZE_ORDER.indexOf(up);
    // 1X sits between XL and XXL (RULEBOOK 5.3.7: XXL is 1X), so it ranks half a step under XXL.
    return plus === -1 ? null : _bsK.ALPHA_SIZE_ORDER.indexOf('XXL') + plus - 0.5;
  }
  const m = String(label).match(/^\s*(\d+(?:\.\d+)?)\s*(W)?/i);
  if (!m) return null;
  return Number(m[1]) + (m[2] ? 0.5 : 0);
}

function _bsSystemsOf(chart) {
  if (Array.isArray(chart.label_systems) && chart.label_systems.length) return chart.label_systems;
  const first = (chart.rows || [])[0];
  return first && first.labels ? Object.keys(first.labels) : [];
}

/* ---------- the chart's evidence and the answer-key gate ---------- */

/**
 * The answer-key gate, computed from the record's keys, never from a typed
 * result (the protocol, section 10): passed with at least
 * RATING_GATE_MIN_KEYS independent keys and none wrong. Two keys from one
 * source are one key.
 */
function ratingGateFor(chart) {
  const keys = ((chart && chart.answer_keys) || []).filter((k) => k && k.source && Number(k.bodies) > 0);
  const sources = new Set(keys.map((k) => String(k.source).trim().toLowerCase()));
  const wrong = keys.reduce((n, k) => n + (Number(k.wrong) || 0), 0);
  const result = !keys.length ? 'not_run' : (wrong === 0 && sources.size >= _bsK.RATING_GATE_MIN_KEYS ? 'passed' : 'failed');
  return { result, keys: sources.size, wrong, min: _bsK.RATING_GATE_MIN_KEYS };
}

/** What the chart is worth: its evidence level and the highest rating it can give. */
function chartEvidence(chart) {
  const kinds = ((chart && chart.sources) || []).map((s) => s && s.kind).filter(Boolean);
  const gate = ratingGateFor(chart);
  // Phase 523 (UX-7, A; Dan's decision of 2026-11-26): a swim or underwear listing's own chart, read off its page
  // (src/garmentCard.js listingGarmentChart()), rated as a recorded brand chart is with her size on it: Strong Match. It
  // carries no answer keys, so never Best Match; between two rows, Good Match (P1), as every chart.
  // Phase 530 (the coordinator's brief PHASE_NEXT_SU_CHART_READER.md, form 4): one printing no unit, read in the only unit
  // its numbers can be (`unit_inferred`), is Good Match at most, as a recorded chart's (Fix E's rule, 521's F2.18).
  if (chart.listing_chart === true && chart.unit_inferred === true) return { evidence: 'listing_chart', ratingCeiling: 'Good Match', gate, bestNeedsStock: false, unitInferred: true };
  // Phase 540 (the coordinator's brief SU_STAGE2C_AND_WORDS.md, Part B; the review's B1, D2 and B2), Good Match at most:
  // a chart read off a multi-brand store's own size guide (`store_guide`, src/listingSizeChart.js isStoreSizeGuideHost()),
  // as a recorded retailer's copy is; and a listing's chart for a brand whose recorded chart is capped by a conflict or a
  // disagreeing answer key (`record_capped`, src/garmentCard.js _gcPiece()). The listing's own chart, and the brand's own
  // chart on its own site, keep Strong Match. And (C2, the coordinator's rule of 2026-12-02) a short chart, one that doesn't
  // print every size the listing sells (`short_chart`).
  if (chart.listing_chart === true && (chart.store_guide === true || chart.record_capped || chart.short_chart === true)) return { evidence: 'listing_chart', ratingCeiling: 'Good Match', gate, bestNeedsStock: false };
  if (chart.listing_chart === true) return { evidence: 'listing_chart', ratingCeiling: 'Strong Match', gate, bestNeedsStock: false };
  if (!chart.brand_id || chart.store_chart === true || (kinds.length && kinds.every((k) => k === 'store_generic'))) {
    // A store's generic chart is never a brand's (the protocol, section 2): no better than the usual conversion.
    return { evidence: 'store_chart', ratingCeiling: 'Fair Match', gate, bestNeedsStock: false };
  }
  if (!kinds.some((k) => BODY_SIZING_OWN_SOURCES.includes(k))) {
    return { evidence: 'retailer_brand_chart', ratingCeiling: 'Good Match', gate, bestNeedsStock: false };
  }
  // Phase 521 (Fix E, the 1.1.0 audit's F2.18): a chart that prints no unit, recorded in the only unit its
  // numbers can be (`unit_inferred: true`, "centimeters impossible"), is Good Match at most until a source
  // states the unit (Dan's answer 3 at MERGE_491), from the field, whatever keys it gains.
  if (chart.unit_inferred === true) {
    return { evidence: gate.result === 'passed' ? 'brand_chart_keyed' : 'brand_chart', ratingCeiling: 'Good Match', gate, bestNeedsStock: false, unitInferred: true };
  }
  if (gate.result === 'passed') {
    // Phase 509, P3 (Dan's answer 1, ANSWERS_509.md): a pending conflict answers at Good Match at most, as a listing
    // whose own sources disagree (RULEBOOK 430.9); it still answers, never a refusal.
    if (chart.state === 'conflict_pending') return { evidence: 'brand_chart_keyed', ratingCeiling: 'Good Match', gate, bestNeedsStock: false };
    // Best Match only with her size confirmed in stock (430.4, 431.5); Strong Match without.
    return { evidence: 'brand_chart_keyed', ratingCeiling: 'Best Match', gate, bestNeedsStock: true };
  }
  // Phase 528 (Dan's decision 1 of 2026-11-28, RULEBOOK 528.1): the brand's own swim or underwear chart (its site, its
  // package or its licensee, as checked above), recorded with no pending conflict and printing its unit, is Strong Match
  // where her measurements land in one row: "Your size, from this listing's or brand's own chart" (his legend of
  // 2026-11-26). The placement's own caps keep Good Match between two rows (P1), in a gap between ranges, for a one-piece's
  // largest size and under the chart (F2.16). A bra brand's bust chart read by the bust reader (`bust_reader: true`, Phase
  // 509) is a bra's, and keeps its rating. Dan's answer 3 at MERGE_528 (2026-11-28, RULEBOOK 528.6): a chart one of whose
  // answer keys disagreed (a wrong answer) stays Good Match.
  if (chart.state === 'recorded' && chart.bust_reader !== true && _bsSwimOrUnderwearChart(chart) && gate.wrong === 0) {
    return { evidence: 'brand_chart', ratingCeiling: 'Strong Match', gate, bestNeedsStock: false };
  }
  return { evidence: 'brand_chart', ratingCeiling: 'Good Match', gate, bestNeedsStock: false };
}

/** Phase 528: a chart of swim or underwear garments only (its `garments`, else its `garment`). */
function _bsSwimOrUnderwearChart(chart) {
  const listed = Array.isArray(chart.garments) && chart.garments.length ? chart.garments : [chart.garment];
  return listed.every((g) => BODY_SIZING_GARMENTS.includes(g));
}

/* ---------- placing one measurement on the rows ---------- */

/**
 * Which unit to read the chart in: hers where the chart prints it, else the one it prints. Phase 518 (the 1.1.0 audit,
 * F2.10): where it prints hers on some rows only (Aerie's 000, in inches alone; Swimsuits For All's one-pieces, cm on 12
 * of 23 rows), the unit every row prints, so no row is left out for the unit she typed in (a centimeter shopper was
 * refused the XXS an inch shopper got).
 */
function _bsUnitFor(chart, rows, key, her) {
  const printing = rows.filter((r) => Array.isArray(r[`${key}_in`]) || Array.isArray(r[`${key}_cm`]));
  const every = (u) => printing.length && printing.every((r) => Array.isArray(r[`${key}_${u}`]));
  const has = (u) => rows.some((r) => Array.isArray(r[`${key}_${u}`]));
  if (every(her.unit)) return her.unit;
  if (every('in')) return 'in';
  if (every('cm')) return 'cm';
  if (has(her.unit)) return her.unit;
  if (has('in')) return 'in';
  if (has('cm')) return 'cm';
  return null;
}

/**
 * Where one value lands among the rows that print that measurement:
 *   { kind: 'in', index }                       on one row (a range, or exactly on a printed value);
 *   { kind: 'two', indexes, why, nearer }       between two rows ('gap', 'between_points') or on two
 *                                               ('boundary', 'overlap'); nearer is the nearer row, or
 *                                               null at exactly halfway or on two rows;
 *   { kind: 'reach', index }                    past the end of a chart of printed values, within
 *                                               half a step and SINGLE_VALUE_REACH_INCHES (371's rule);
 *   { kind: 'near', index, distance, side }     past a range's end by NEAR_MISS_TOLERANCE_INCHES or less
 *                                               (Dan's answer 4 at the merge; RULEBOOK 6.3.6);
 *   { kind: 'outside', closest, distance, side } past the chart.
 * Indexes are into `rows`. Assumes the rows rise (checked by _bsRises()).
 */
function placeValue(value, rows, field, unit) {
  // Phase 518 (the 1.1.0 audit, F3.5): a printed range is a range, whatever the row's `point` says of its other cells (Lands' End's
  // rows print bust and hips as values and waist as a range): the point rule is for a value printed as one number.
  const printed = rows.map((r, i) => ({ i, lo: r[field][0], hi: r[field][1], point: r[field][0] === r[field][1] }));
  const holders = printed.filter((p) => value >= p.lo && value <= p.hi);
  if (holders.length === 1) return { kind: 'in', index: holders[0].i, onPoint: holders[0].point };
  if (holders.length > 1) {
    const a = holders[0];
    const b = holders[holders.length - 1];
    return { kind: 'two', indexes: [a.i, b.i], why: a.hi === b.lo ? 'boundary' : 'overlap', nearer: null };
  }
  const below = printed.filter((p) => p.hi < value).pop();
  const above = printed.find((p) => p.lo > value);
  if (below && above) {
    const dBelow = value - below.hi;
    const dAbove = above.lo - value;
    const nearer = Math.abs(dBelow - dAbove) < 1e-9 ? null : (dBelow < dAbove ? below.i : above.i);
    return { kind: 'two', indexes: [below.i, above.i], why: below.point && above.point ? 'between_points' : 'gap', nearer };
  }
  const end = below || above;
  const distance = _bsRound(below ? value - below.hi : above.lo - value);
  const side = below ? 'above' : 'below';
  const inUnit = (inches) => (unit === 'cm' ? inches * _bsK.CM_PER_INCH : inches);
  if (end.point) {
    // Dan's rule for printed values (RULEBOOK 6.3.2, Phase 371): the end size reaches half a step past
    // its value, never more than SINGLE_VALUE_REACH_INCHES.
    const next = below ? printed[printed.indexOf(below) - 1] : printed[printed.indexOf(above) + 1];
    const half = next ? Math.abs(end.lo - (below ? next.hi : next.lo)) / 2 : 0;
    if (distance <= Math.min(half, inUnit(_bsK.SINGLE_VALUE_REACH_INCHES))) return { kind: 'reach', index: end.i };
  } else if (distance <= inUnit(_bsK.NEAR_MISS_TOLERANCE_INCHES) + 1e-9) {
    // Dan's answer 4 at the merge: past a range's end by NEAR_MISS_TOLERANCE_INCHES or less, the end size at
    // Fair Match with the distance, as the bra card's near miss (RULEBOOK 6.3.6).
    return { kind: 'near', index: end.i, distance, side };
  }
  return { kind: 'outside', closest: end.i, distance, side };
}

/** Each printed measurement rises (or holds) row to row, the protocol's plausibility check (section 6). */
function _bsRises(rows, field) {
  for (let i = 1; i < rows.length; i++) {
    const [lo0, hi0] = rows[i - 1][field];
    const [lo1, hi1] = rows[i][field];
    if (lo1 < lo0 || hi1 < hi0) return false;
  }
  return true;
}

/* ---------- one measurement, one size ---------- */

/**
 * Her size by one measurement on these rows: { ok, index, measurement, between, ceiling } or a refusal.
 * `advice` is the brand's between-sizes advice (pick 'larger' or 'smaller'); other advice is not a pick.
 */
function _bsByMeasurement(key, rows, chart, her, system, advice) {
  const unit = _bsUnitFor(chart, rows, key, her);
  if (!unit) return _bsRefuse('cannot_answer', 'measurement_not_on_chart', { measurement: key });
  const field = `${key}_${unit}`;
  const printing = rows.filter((r) => Array.isArray(r[field]));
  if (printing.some((r) => r[field].length !== 2 || !r[field].every((v) => typeof v === 'number' && Number.isFinite(v)))) {
    return _bsRefuse('cannot_answer', 'chart_not_numeric', { measurement: key });
  }
  const usable = rows.map((r, i) => ({ r, i })).filter(({ r }) => Array.isArray(r[field]));
  if (!usable.length) return _bsRefuse('cannot_answer', 'measurement_not_on_chart', { measurement: key });
  const value = unit === 'cm' ? her.cm[key] : her.in[key];
  if (value == null) return _bsRefuse('missing_measurement', 'missing', { missing: [key] });
  const sub = usable.map((u) => u.r);
  if (!_bsRises(sub, field)) return _bsRefuse('cannot_answer', 'chart_does_not_rise', { measurement: key });
  const place = placeValue(value, sub, field, unit);
  const at = (j) => usable[j].i;
  const labelOf = (j) => (usable[j].r.labels || {})[system];
  if (place.kind === 'in') {
    return { ok: true, index: at(place.index), measurement: key, unit, between: null, ceiling: null, onPoint: place.onPoint };
  }
  if (place.kind === 'reach') {
    return { ok: true, index: at(place.index), measurement: key, unit, between: null, ceiling: 'Good Match', offPoint: true };
  }
  if (place.kind === 'near') {
    return { ok: true, index: at(place.index), measurement: key, unit, between: null, ceiling: 'Fair Match',
      nearMiss: { distance: place.distance, side: place.side } };
  }
  if (place.kind === 'outside') {
    return _bsRefuse('outside_chart', 'past_the_chart', {
      measurement: key, closest: labelOf(place.closest), distance: place.distance, side: place.side, unit,
    });
  }
  const [a, b] = place.indexes;
  // Two printed values with one label (Aerie's S is printed at 4 and at 6) are one size: she is inside it.
  if (labelOf(a) != null && normalizeLetter(labelOf(a)) === normalizeLetter(labelOf(b))) {
    return { ok: true, index: at(b), measurement: key, unit, between: null, ceiling: null };
  }
  const sizes = [labelOf(a), labelOf(b)];
  if (advice === 'larger' || advice === 'smaller') {
    return { ok: true, index: at(advice === 'larger' ? b : a), measurement: key, unit, ceiling: 'Good Match',
      between: { sizes, why: place.why, pickedBy: 'brand_advice' } };
  }
  if (place.nearer != null) {
    // Phase 509, P4: between two printed values, the nearer is hers (RULEBOOK 6.3.2 splits printed values halfway), at
    // the chart's own rating (Best Match keyed, with stock); replaces that part of Dan's answer 1 to Phase 486. In a gap
    // between ranges the nearer stays Good Match at most (Dan's answer 2 to Phase 509).
    return { ok: true, index: at(place.nearer), measurement: key, unit, ceiling: place.why === 'between_points' ? null : 'Good Match',
      between: { sizes, why: place.why, pickedBy: 'nearer' } };
  }
  // Phase 509, P1 (Dan's answer 1, ANSWERS_509.md): the larger at Good Match (was Fair), never above, as 458.1.
  return { ok: true, index: at(b), measurement: key, unit, ceiling: 'Good Match',
    between: { sizes, why: place.why, pickedBy: 'larger' } };
}

/* ---------- swim tops by her bra size ---------- */

/**
 * Her bra size in the ladder the brand prints (the record's `cup_ladder`, read by src/cupLadder.js), with her
 * sister sizes one band away: { ok, cup, label, sisters: [{ ours, theirs }] }. Dan's answer 6 at the merge: a
 * ladder not recorded, not readable, or with no letter for her cup refuses as `cup_ladder_unknown`, never as
 * a size the brand doesn't list.
 */
function _bsHerInLadder(chart, bra) {
  if (!chart.cup_ladder) return _bsRefuse('cannot_answer', 'cup_ladder_unknown', { why: 'not_recorded' });
  const spec = _bsLadder.resolveCupLadder({ cup_ladder: chart.cup_ladder });
  if (spec.malformed) return _bsRefuse('cannot_answer', 'cup_ladder_unknown', { why: 'not_readable' });
  const theirs = (cup) => _bsLadder.toBrandCup(cup, spec).cup;
  const own = theirs(bra.cup);
  if (!own) return _bsRefuse('cannot_answer', 'cup_ladder_unknown', { why: 'no_letter_for_her_cup', cup: bra.cup });
  const cups = _bsK.CUP_LETTERS;
  const c = cups.indexOf(bra.cup);
  const sisters = (c === -1 ? [] : [[bra.band + 2, cups[c - 1]], [bra.band - 2, cups[c + 1]]])
    .filter(([, cup]) => cup && theirs(cup))
    .map(([band, cup]) => ({ ours: `${band}${cup}`, theirs: `${band}${theirs(cup)}` }));
  return { ok: true, cup: own, label: `${bra.band}${own}`, sisters };
}

/**
 * The bra sizes a chart lists at one band whose cup the brand's ladder can't read (`listed`, as printed), and the
 * highest place on our ladder of the cups it lists there that it can read (`top`, -1 for none).
 */
function _bsUnreadAtBand(rows, chart, band) {
  const spec = _bsLadder.resolveCupLadder({ cup_ladder: chart.cup_ladder });
  const listed = [];
  let top = -1;
  for (const r of rows) {
    for (const s of r.bra_sizes || []) {
      const m = _bsBraLabel(s).match(/^(\d{2})([A-Z]+)$/);
      if (!m || Number(m[1]) !== band) continue;
      const ours = _bsLadder.toStandardCup(m[2], spec).cup;
      if (ours) top = Math.max(top, _bsK.CUP_LETTERS.indexOf(ours));
      else if (!listed.includes(String(s))) listed.push(String(s));
    }
  }
  return { listed, top };
}

/**
 * The cups a chart's cup groups print that the brand's ladder can't read (`listed`, as printed), and the highest place
 * on our ladder of the cups they print that it can read (`top`, -1 for none).
 */
function _bsUnreadCups(rows, chart) {
  const spec = _bsLadder.resolveCupLadder({ cup_ladder: chart.cup_ladder });
  const listed = [];
  let top = -1;
  for (const r of rows) {
    for (const c of r.cups || []) {
      const ours = _bsLadder.toStandardCup(_bsBraLabel(c), spec).cup;
      if (ours) top = Math.max(top, _bsK.CUP_LETTERS.indexOf(ours));
      else if (!listed.includes(String(c))) listed.push(String(c));
    }
  }
  return { listed, top };
}

/** Her cup in no group: cup_ladder_unknown where she could be a cup the groups print unread (Phase 500), else cup_not_made. */
function _bsNoGroup(rows, chart, bra) {
  const u = _bsUnreadCups(rows, chart);
  if (u.listed.length && (u.top === -1 || _bsK.CUP_LETTERS.indexOf(bra.cup) > u.top)) {
    return _bsRefuse('cannot_answer', 'cup_ladder_unknown', { why: 'unread_letter_on_chart', cup: bra.cup, listed: u.listed });
  }
  return _bsRefuse('outside_chart', 'cup_not_made', { cup: bra.cup });
}

/** Rule 1: a letter top whose chart lists bra sizes per letter. Rule 2: rows with a cup group. */
function _bsByBraSize(rows, chart, her, bra, system, advice) {
  if (!bra) {
    const missing = ['underbust', 'bust'].filter((k) => her.in[k] == null);
    return missing.length ? _bsRefuse('missing_measurement', 'missing', { missing })
      : _bsRefuse('cannot_answer', 'bra_size_not_given');
  }
  const mine = _bsHerInLadder(chart, bra);
  if (!mine.ok) return mine;
  // A size the brand prints as not made (Victoria's Secret's "Not Applicable", Phase 489): refused, never a sister size.
  if ((chart.bra_sizes_not_made || []).map(_bsBraLabel).includes(mine.label)) return _bsRefuse('outside_chart', 'bra_size_not_made', { braSize: bra.label });
  if (rows.some((r) => Array.isArray(r.cups))) {
    // Rule 2: her bra size picks the cup group, her bust the letter.
    const inGroup = rows.map((r, i) => ({ r, i })).filter(({ r }) => Array.isArray(r.cups) && r.cups.map(_bsBraLabel).includes(mine.cup));
    if (!inGroup.length) return _bsNoGroup(rows, chart, bra);
    const byBust = _bsByMeasurement('bust', inGroup.map((x) => x.r), chart, her, system, advice);
    if (!byBust.ok) return byBust;
    return { ...byBust, index: inGroup[byBust.index].i, decidedBy: 'bust', rule: 'cup_group' };
  }
  const listing = (label) => rows.map((r, i) => ({ r, i })).filter(({ r }) => (r.bra_sizes || []).map(_bsBraLabel).includes(label));
  const holders = listing(mine.label);
  if (holders.length === 1) return { ok: true, index: holders[0].i, decidedBy: 'bra_size', rule: 'bra_size', between: null, ceiling: null };
  if (holders.length > 1) {
    // Her size listed under two letters (Aerie's 32B in XS and S): the brand's rule, else her bust, else the larger.
    const first = holders[0];
    const last = holders[holders.length - 1];
    const sizes = [(first.r.labels || {})[system], (last.r.labels || {})[system]];
    if (advice === 'larger' || advice === 'smaller') {
      return { ok: true, index: (advice === 'larger' ? last : first).i, decidedBy: 'bra_size', rule: 'bra_size',
        ceiling: 'Good Match', between: { sizes, why: 'two_letters', pickedBy: 'brand_advice' } };
    }
    const bust = _bsByMeasurement('bust', holders.map((h) => h.r), chart, her, system, null);
    if (bust.ok && !bust.between) {
      return { ok: true, index: holders[bust.index].i, decidedBy: 'bust', rule: 'bra_size',
        ceiling: 'Good Match', between: { sizes, why: 'two_letters', pickedBy: 'bust' } };
    }
    return { ok: true, index: last.i, decidedBy: 'bra_size', rule: 'bra_size',
      ceiling: 'Good Match', between: { sizes, why: 'two_letters', pickedBy: 'larger' } };
  }
  // Not listed, at a band where the chart prints a letter the ladder can't read, past every cup it lists readably at
  // that band (Beach Bunny's "34E" beside "34DDD", its E stated nowhere; Phase 500, Dan's answer 1 at MERGE_500): her
  // size could be that one, so cup_ladder_unknown, naming it, never a sister size picked around it.
  const unread = _bsUnreadAtBand(rows, chart, bra.band);
  if (unread.listed.length && (unread.top === -1 || _bsK.CUP_LETTERS.indexOf(bra.cup) > unread.top)) {
    return _bsRefuse('cannot_answer', 'cup_ladder_unknown', { why: 'unread_letter_on_chart', cup: bra.cup, listed: unread.listed });
  }
  // Not listed: her sister sizes one step away (one band, the same cup volume), where they agree on one row.
  const rowsForSisters = [...new Set(mine.sisters.flatMap((x) => listing(x.theirs).map((h) => h.i)))];
  if (rowsForSisters.length === 1) {
    return { ok: true, index: rowsForSisters[0], decidedBy: 'bra_size', rule: 'sister_size', between: null,
      ceiling: 'Good Match', sister: mine.sisters.find((x) => listing(x.theirs).length).ours };
  }
  return _bsRefuse('outside_chart', 'bra_size_not_listed', { braSize: bra.label });
}

/**
 * Phase 538 (the coordinator's call, 2026-12-02): her band within one band (2") of the bands a chart's rows list, from
 * its smallest less one band to its largest plus one. A chart listing no readable band: false.
 */
function _bsWithinOneBand(rows, bra) {
  const bands = rows.flatMap((r) => (r.bra_sizes || []).map((x) => parseInt(String(x), 10))).filter(Number.isFinite);
  if (!bands.length || !bra || !Number.isFinite(bra.band)) return false;
  return bra.band >= Math.min(...bands) - 2 && bra.band <= Math.max(...bands) + 2;
}

/* ---------- one chart, one garment ---------- */

const _bsPrints = (rows, key) => rows.some((r) => Array.isArray(r[`${key}_in`]) || Array.isArray(r[`${key}_cm`]));

function _bsAdvice(chart) {
  const a = chart.between_sizes_advice;
  if (!a) return { pick: null, measurement: null };
  return { pick: a.pick === 'larger' || a.pick === 'smaller' ? a.pick : null,
    measurement: a.pick === 'by_measurement' && BODY_SIZING_MEASUREMENTS.includes(a.measurement) ? a.measurement : null };
}

function _bsCompatible(chart, garment) {
  // One chart for every swim garment (Phase 489, Dan's answer 2 at MERGE_489): the record's `garments` lists each one.
  const listed = Array.isArray(chart.garments) ? chart.garments : [chart.garment];
  if (!chart.garment || listed.includes(garment)) return true;
  // A set's chart sizes its top and its bottom.
  return listed.includes('swim_set') && (garment === 'swim_top' || garment === 'swim_bottom');
}

/** One answer per placement: the placement's row, label and rating cap folded in. */
function _bsFinish(place, rows, system, chartWorth) {
  const row = rows[place.index];
  const size = (row.labels || {})[system];
  if (size == null) return _bsRefuse('cannot_answer', 'row_has_no_label_in_system', { labelSystem: system });
  return {
    ok: true,
    size,
    labelSystem: system,
    labels: row.labels,
    row: place.index,
    decidedBy: place.decidedBy || place.measurement || null,
    rule: place.rule || 'measurement',
    between: place.between || null,
    evidence: chartWorth.evidence,
    ratingCeiling: _bsLower(chartWorth.ratingCeiling, place.ceiling),
    bestNeedsStock: chartWorth.bestNeedsStock && _bsLower(chartWorth.ratingCeiling, place.ceiling) === 'Best Match',
    gate: chartWorth.gate,
    unit: place.unit || null,
    ...(place.sister ? { sister: place.sister } : {}),
    ...(place.nearMiss ? { nearMiss: place.nearMiss } : {}),
  };
}

/** The rule for one garment on one chart: tops, bottoms and underwear, one-pieces. */
function _bsAnswerChart(chart, garment, her, bra, system) {
  const rows = chart.rows || [];
  const advice = _bsAdvice(chart);
  const worth = chartEvidence(chart);
  if (!rows.length) return _bsRefuse('cannot_answer', 'no_rows');
  if (garment === 'swim_top') {
    if (rows.some((r) => Array.isArray(r.bra_sizes) || Array.isArray(r.cups))) {
      const p = _bsByBraSize(rows, chart, her, bra, system, advice.pick);
      return p.ok ? _bsFinish(p, rows, system, worth) : p;
    }
    const key = advice.measurement || (_bsPrints(rows, 'bust') ? 'bust' : null);
    if (!key) return _bsRefuse('cannot_answer', 'no_measurement_for_garment', { garment });
    const p = _bsByMeasurement(key, rows, chart, her, system, advice.pick);
    return p.ok ? _bsFinish({ ...p, rule: advice.measurement ? 'brand_rule' : 'measurement' }, rows, system, worth) : p;
  }
  if (garment === 'swim_bottom' || garment === 'underwear') {
    const key = advice.measurement || (_bsPrints(rows, 'hips') ? 'hips' : (_bsPrints(rows, 'waist') ? 'waist' : null));
    if (!key) return _bsRefuse('cannot_answer', 'no_measurement_for_garment', { garment });
    const p = _bsByMeasurement(key, rows, chart, her, system, advice.pick);
    return p.ok ? _bsFinish({ ...p, rule: advice.measurement ? 'brand_rule' : 'measurement' }, rows, system, worth) : p;
  }
  if (garment === 'one_piece') {
    if (advice.measurement) {
      const p = _bsByMeasurement(advice.measurement, rows, chart, her, system, advice.pick);
      return p.ok ? _bsFinish({ ...p, rule: 'brand_rule' }, rows, system, worth) : p;
    }
    const keys = ['bust', 'waist', 'hips'].filter((k) => _bsPrints(rows, k));
    const listsBra = rows.some((r) => Array.isArray(r.bra_sizes));
    // Phase 518 (the 1.1.0 audit, F3.2): a row naming its cup group with no cups read from it (Swimsuits For All's
    // cup-sized one-pieces, "D/DD", "G/H": kept as labels with no ladder, Dan, 2026-11-13) is a cup group too, so the
    // strict ladder rule refuses it honestly (486) rather than sizing every cup on one group's rows.
    const cupGroups = rows.some((r) => Array.isArray(r.cups) || !!(r.labels && r.labels.cup_group));
    if (!keys.length && !listsBra) return _bsRefuse('cannot_answer', 'no_measurement_for_garment', { garment });
    const missing = keys.filter((k) => her.in[k] == null);
    if ((listsBra || cupGroups) && !bra) ['underbust', 'bust'].forEach((k) => { if (her.in[k] == null && !missing.includes(k)) missing.push(k); });
    if (missing.length) return _bsRefuse('missing_measurement', 'missing', { missing });
    if ((listsBra || cupGroups) && !bra) return _bsRefuse('cannot_answer', 'bra_size_not_given');
    const mine = listsBra || cupGroups ? _bsHerInLadder(chart, bra) : null;
    if (mine && !mine.ok) return mine;
    // A one-piece sold in cup groups (Swimsuits For All's cup-sized one-pieces): her cup picks the rows first.
    const pool = rows.map((r, i) => ({ r, i })).filter(({ r }) => !cupGroups || (Array.isArray(r.cups) && r.cups.map(_bsBraLabel).includes(mine.cup)));
    if (!pool.length) return _bsNoGroup(rows, chart, bra);
    const poolRows = pool.map((x) => x.r);
    const placements = [];
    // Phase 538 (the store sweep's Stage 2b, fix 8; the case Phase 531's answer 4 left open): her bra size on none of the
    // chart's rows, on a chart that prints her measurements too: her measurements answer, Good Match at most. Where none of
    // them lands on the chart, the bra size's refusal stands, as before; a bra size the brand says it doesn't make refuses.
    // The coordinator's call (2026-12-02, at the merge, keeping the engine-feed test's pinned refusals): her band more than
    // one band (2") past the bands the chart lists, above or below, still refuses though her measurements land in a row;
    // within one band her measurements answer, Good Match at most.
    let braUnlisted = null;
    if (listsBra) {
      const p = _bsByBraSize(poolRows, chart, her, bra, system, advice.pick);
      if (!p.ok && p.reason === 'bra_size_not_listed' && keys.length && !cupGroups && _bsWithinOneBand(rows, bra)) braUnlisted = p;
      else if (!p.ok) return p;
      else placements.push({ ...p, measurement: 'bra_size', index: pool[p.index].i });
    }
    // Phase 521 (Fix E, the 1.1.0 audit's F2.16, the coordinator's decision under Dan's go-ahead of 2026-11-24): a
    // measurement under the chart's smallest size no longer refuses where another measurement lands on the chart; "the
    // largest size any measurement lands in" still decides, Good Match at most. Every measurement under: refused as before.
    const under = [];
    let landed = 0;
    for (const k of keys) {
      const p = _bsByMeasurement(k, poolRows, chart, her, system, advice.pick);
      if (!p.ok) {
        if (p.refusal === 'outside_chart' && p.reason === 'past_the_chart' && p.side === 'below') { under.push(p); continue; }
        return braUnlisted || p;
      }
      landed += 1;
      placements.push({ ...p, index: pool[p.index].i });
    }
    if (braUnlisted && !landed) return braUnlisted;
    if (under.length && !landed) return under[0];
    // The largest size any measurement lands in; the first measurement to reach it decides.
    // Phase 531 (the coordinator's answer 4 at MERGE_531, 2026-11-30): where the chart prints her measurements as well as
    // bra sizes (Adore Me's one-pieces), her measurements decide, as a size from her measurements beats one translated from
    // a bra size; the bra-size column pointing to another size makes it Good Match at most (`disagree` below). A chart
    // listing bra sizes alone (Aerie's) is still sized by her bra size.
    const byBody = placements.filter((p) => p.measurement !== 'bra_size');
    const top = (byBody.length ? byBody : placements).reduce((a, b) => (b.index > a.index ? b : a));
    const disagree = placements.some((p) => p.index !== top.index);
    // A one-piece sized by bra size alone (Aerie's: bra size and torso; Phase 500, Dan's answer 2 at MERGE_500): torso
    // isn't used in 1.1.0 and a long torso could need the next size, so Good Match at most.
    const capped = placements.map((p) => p.ceiling).concat(disagree || !keys.length || under.length || braUnlisted ? ['Good Match'] : []);
    const answer = _bsFinish({ ...top, rule: 'largest', ceiling: _bsLower(...capped) }, rows, system, worth);
    if (answer.ok) {
      answer.placements = placements.map((p) => ({ measurement: p.measurement, size: (rows[p.index].labels || {})[system], between: p.between || null }));
      if (under.length) answer.under = under.map((p) => ({ measurement: p.measurement, closest: p.closest, distance: p.distance }));
      if (braUnlisted) answer.braSizeUnlisted = braUnlisted.braSize || true;
    }
    return answer;
  }
  return _bsRefuse('out_of_scope', 'garment_not_sized_here', { garment });
}

/* ---------- the usual conversion ---------- */

/**
 * No chart for the brand: the size most of the charts on file for that
 * garment give her (the same principle as letterConsensus.js), at least
 * MIN_VOTES charts answering, a tie to the larger. Identical charts vote
 * once; a store's generic chart and a juniors' chart don't vote. Fair Match.
 */
function usualConversion({ her, bra, measurements, braSize, garment, consensusCharts, labelSystem = 'letter' }) {
  if (!her) her = readMeasurements(measurements);
  if (bra === undefined) bra = readBraSize(braSize);
  const seen = new Set();
  const voters = (consensusCharts || []).filter((c) => {
    if (!c || !Array.isArray(c.rows) || !_bsCompatible(c, garment)) return false;
    if (chartEvidence(c).evidence === 'store_chart' || _bsIsJuniors(c, {})) return false;
    // Phase 525 (the coordinator's answer 1 to Phases 524 and 525, 2026-11-26): a record added after 1.1.0 says
    // usual_vote: false and doesn't vote, so 1.1.0's usual conversion stays as audited; which charts vote changes after
    // 1.1.0, with F2.15, in one pass. It still sizes its own brand.
    if (c.usual_vote === false) return false;
    if (!_bsSystemsOf(c).includes(labelSystem)) return false;
    const sig = JSON.stringify(c.rows.map((r) => { const { printed, ...rest } = r; return rest; }));
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
  const answers = voters.map((c) => ({ chart: c.chart_id, a: _bsAnswerChart(c, garment, her, bra, labelSystem) }));
  const given = answers.filter((x) => x.a.ok);
  // Phase 518 (the 1.1.0 audit, F9.1 and F9.11 b): where too few charts answer because the rest need a measurement she
  // hasn't given, she is asked for it (a one-piece with her bra measurements only had "Not on their chart", no reason).
  // What is asked is what most of those charts need (underwear: her hips; the union said "her hips and waist", though
  // hips alone sizes it).
  if (given.length < _bsK.MIN_VOTES) {
    const asking = answers.filter((x) => x.a.refusal === 'missing_measurement');
    if (asking.length) {
      const sets = new Map();
      asking.forEach((x) => { const k = [...new Set(x.a.missing)].sort().join(','); sets.set(k, (sets.get(k) || 0) + 1); });
      const most = [...sets.entries()].sort((x, y) => y[1] - x[1] || x[0].split(',').length - y[0].split(',').length)[0][0];
      const order = ['underbust', 'bust', 'waist', 'hips'];
      const missing = most.split(',').sort((x, y) => order.indexOf(x) - order.indexOf(y));
      return _bsRefuse('missing_measurement', 'missing', { missing, evidence: 'usual_conversion' });
    }
  }
  if (given.length < _bsK.MIN_VOTES) {
    // Phase 518 (the 1.1.0 audit, N13): the measurement most of the charts that refuse her are past the end of, for the
    // answer's "Your [63"] hips are past standard [underwear] sizes."
    const pastBy = new Map();
    answers.forEach((x) => { if (x.a.refusal === 'outside_chart' && x.a.measurement) pastBy.set(x.a.measurement, (pastBy.get(x.a.measurement) || 0) + 1); });
    const past = [...pastBy.entries()].sort((x, y) => y[1] - x[1])[0];
    return _bsRefuse('cannot_answer', 'too_few_charts', { charts: voters.length, answered: given.length, min: _bsK.MIN_VOTES, evidence: 'usual_conversion', ...(past ? { past: past[0] } : {}) });
  }
  // Phase 518 (the 1.1.0 audit, F2.15 / F9.4): one size's spellings are one vote's size ("X-LARGE" is XL, "SMALL" is S),
  // counted apart they split the vote.
  const tally = new Map();
  given.forEach(({ a }) => {
    const key = labelSystem === 'letter' ? _bsOneSize(a.size) : String(a.size).trim().toUpperCase();
    const t = tally.get(key) || { size: key, count: 0, decidedBy: {} };
    t.count += 1;
    t.decidedBy[a.decidedBy] = (t.decidedBy[a.decidedBy] || 0) + 1;
    tally.set(key, t);
  });
  const votes = [...tally.values()].sort((x, y) => y.count - x.count || (labelRank(y.size, labelSystem) || 0) - (labelRank(x.size, labelSystem) || 0));
  const win = votes[0];
  const decidedBy = Object.entries(win.decidedBy).sort((x, y) => y[1] - x[1])[0][0];
  return {
    ok: true,
    size: win.size,
    labelSystem,
    decidedBy,
    rule: 'usual_conversion',
    between: null,
    evidence: 'usual_conversion',
    ratingCeiling: 'Fair Match',
    bestNeedsStock: false,
    votes: votes.map((v) => ({ size: v.size, count: v.count })),
    charts: given.length,
  };
}

/* ---------- one size ---------- */

/**
 * Proposed, for Dan (SU-3's findings): a one-size item with no chart for its
 * one size is answered with that size and no fit claim, Fair Match, asking
 * her for nothing; where the brand prints what its one size fits, she is
 * checked against it like any chart.
 */
function oneSizeAnswer(label) {
  return {
    ok: true,
    size: label || 'One Size',
    labelSystem: 'one_size',
    decidedBy: null,
    rule: 'one_size',
    between: null,
    evidence: 'one_size',
    ratingCeiling: 'Fair Match',
    bestNeedsStock: false,
    fitClaim: false,
  };
}

/* ---------- the entry point ---------- */

function _bsIsJuniors(chart, opts) {
  return opts.juniors === true || opts.kind === 'juniors' || (chart && (chart.line === 'juniors' || _bsSystemsOf(chart).includes('juniors')));
}

/**
 * sizeForBody({ measurements, braSize, chart, garment, kind, labelSystem,
 *               consensusCharts, juniors, oneSize, topChart, bottomChart })
 *
 *   measurements   { underbust, bust, waist, hips, unit, underbustCm, bustCm, waistCm, hipsCm }, any missing
 *   braSize        her size from the bra engine ("34DD" or { band, cup }), where a chart lists bra sizes
 *   chart          one record in the protocol's format, or null for the usual conversion; its `garments`, where
 *                  recorded, lists every garment its one chart sizes (Phase 489)
 *   garment        swim_top | swim_bottom | one_piece | swim_set | underwear
 *   kind           the listing's kind where the page gate gives one ("thong", "rash_guard"): refused kinds refuse
 *   labelSystem    the size system the listing sells (letter, numeric, dress...); default the chart's first
 *   consensusCharts the charts on file for the garment, for the usual conversion
 *   juniors        true where the listing is sold in juniors' sizes
 *   oneSize        the listing's one-size label ("ONE SIZE", "OS") where it sells only that
 *   topChart, bottomChart  a set sold in one size, each piece's chart (or `chart` for both)
 *
 * Returns { ok: true, size, labelSystem, decidedBy, rule, between, evidence, ratingCeiling, bestNeedsStock, ... }
 * or { ok: false, refusal: 'missing_measurement' | 'outside_chart' | 'cannot_answer' | 'out_of_scope', reason, ... }.
 */
function sizeForBody(opts = {}) {
  const { garment, chart = null, kind = null } = opts;
  if (_bsIsJuniors(chart, opts)) return _bsRefuse('out_of_scope', 'juniors');
  if (kind && BODY_SIZING_REFUSED_KINDS.includes(kind)) return _bsRefuse('out_of_scope', kind);
  if (!BODY_SIZING_GARMENTS.includes(garment)) return _bsRefuse('out_of_scope', 'garment_not_sized_here', { garment: garment || null });
  const her = readMeasurements(opts.measurements);
  const bra = readBraSize(opts.braSize);

  if (opts.oneSize && !chart) return oneSizeAnswer(opts.oneSize);

  if (garment === 'swim_set') {
    // A set sold in one size: the larger of its top's and its bottom's answers.
    const topChart = opts.topChart || chart;
    const bottomChart = opts.bottomChart || chart;
    const piece = (c, g) => (c ? sizeForBody({ ...opts, garment: g, chart: c, oneSize: null })
      : sizeForBody({ ...opts, garment: g, chart: null, oneSize: null }));
    const top = piece(topChart, 'swim_top');
    const bottom = piece(bottomChart, 'swim_bottom');
    const missing = [...new Set([top, bottom].filter((a) => a.refusal === 'missing_measurement').flatMap((a) => a.missing))];
    if (missing.length) return _bsRefuse('missing_measurement', 'missing', { missing });
    if (!top.ok) return { ...top, piece: 'top' };
    if (!bottom.ok) return { ...bottom, piece: 'bottom' };
    if (top.labelSystem !== bottom.labelSystem) return _bsRefuse('cannot_answer', 'pieces_in_two_size_systems');
    const sameChart = topChart && topChart === bottomChart;
    const rankTop = sameChart ? top.row : labelRank(top.size, top.labelSystem);
    const rankBottom = sameChart ? bottom.row : labelRank(bottom.size, bottom.labelSystem);
    if (rankTop == null || rankBottom == null) return _bsRefuse('cannot_answer', 'pieces_cannot_be_ordered');
    const larger = rankBottom > rankTop ? bottom : top;
    const disagree = rankTop !== rankBottom;
    return {
      ...larger,
      rule: 'set_larger',
      piece: larger === bottom ? 'bottom' : 'top',
      pieces: { top: { size: top.size, decidedBy: top.decidedBy }, bottom: { size: bottom.size, decidedBy: bottom.decidedBy } },
      ratingCeiling: _bsLower(top.ratingCeiling, bottom.ratingCeiling, disagree ? 'Good Match' : null),
      bestNeedsStock: _bsLower(top.ratingCeiling, bottom.ratingCeiling, disagree ? 'Good Match' : null) === 'Best Match',
    };
  }

  if (!chart) {
    return usualConversion({ her, bra, garment, consensusCharts: opts.consensusCharts, labelSystem: opts.labelSystem || 'letter' });
  }
  const systems = _bsSystemsOf(chart);
  if (systems.includes('band_cup') || opts.labelSystem === 'band_cup') {
    // Band and cup swim stays on the bra engine (Dan's answer 8).
    return _bsRefuse('out_of_scope', 'band_cup_on_bra_engine');
  }
  if (!_bsCompatible(chart, garment)) {
    return _bsRefuse('cannot_answer', 'chart_for_another_garment', { chartGarment: chart.garment, garment });
  }
  const system = opts.labelSystem || systems[0];
  if (!system || !systems.includes(system)) return _bsRefuse('cannot_answer', 'label_system_not_on_chart', { labelSystem: system || null });
  const answer = _bsAnswerChart(chart, garment, her, bra, system);
  if (answer.ok && opts.oneSize) answer.fitClaim = true;
  return answer;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    sizeForBody, usualConversion, oneSizeAnswer, chartEvidence, ratingGateFor, placeValue, readMeasurements, readBraSize,
    normalizeLetter, labelRank, ratingValueFor,
    BODY_SIZING_GARMENTS, BODY_SIZING_REFUSED_KINDS, BODY_SIZING_MEASUREMENTS, BODY_SIZING_OWN_SOURCES, BODY_SIZING_RATINGS,
  };
}
