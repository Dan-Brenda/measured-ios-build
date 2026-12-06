/**
 * Measured — every sizing threshold, in one place (Phase 380, Stage 3).
 *
 * Each value here was defined in one file and typed again in others
 * (RULEBOOK.md section 10 lists where). They are defined once now, each with
 * the decision it comes from; the files that used them read them from here.
 * The reasons in full stay beside the code that applies each one.
 *
 * Loaded first: a plain <script> in popup.html and the first content script in
 * manifest.json, so its one global, SIZING_CONSTANTS, is in scope for every
 * file after it; required in Node. It declares nothing else at the top level,
 * so no other file's names can collide with it.
 *
 * Kept apart on purpose: benchmark/lib/scoring.js and letterSanity.js keep
 * their own ladders and rules. The benchmark scores the extension without
 * running its code, so it must not read the extension's values.
 */

var SIZING_CONSTANTS = (() => {
  const freeze = (value) => Object.freeze(value);

  // --- The ladders --------------------------------------------------------

  // The US cup ladder, to O because the published UK-to-US conversion stops
  // there (item 5b; fitEngine.js says why each end is where it is).
  const CUP_LETTERS = freeze(['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O']);
  // US bands, 28 to 54 (Phase 117: 52 and 54 from Torrid's and Cacique's charts).
  const VALID_BANDS = freeze([28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54]);
  // Phase 360: the bands below the ladder a body is sized in.
  const SUB_LADDER_BANDS = freeze([24, 26]);
  // The letter run and the plus run (Phase 363, Part 4: each ordered within itself).
  const ALPHA_SIZE_ORDER = freeze(['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']);
  const PLUS_SIZE_ORDER = freeze(['1X', '2X', '3X', '4X', '5X']);
  // Phase 378: the straight and plus letters printed as one size (brands.json
  // `plus_letter_conversion`; letterConsensus.test.js keeps the two equal).
  const PLUS_LETTER_EQUIVALENTS = freeze({ XXL: '1X', XXXL: '2X' });
  // One letter, other spellings (Phases 363 and 380): "2XL" is XXL, and so on.
  const LETTER_SPELLINGS = freeze({ '2XS': 'XXS', '2XL': 'XXL', '3XL': 'XXXL', XXXXL: '4XL' });

  // --- Substitution -------------------------------------------------------

  // Her size and two others are kept as candidates.
  const MAX_CANDIDATES = 3;
  // The spec's order: true sister sizes, then her own band, then anything else.
  const CATEGORY_ORDER = freeze(['sister', 'same-band', 'band-only', 'nearest']);
  // Phase 453 (Dan, 2026-10-20): how far a size may be from hers and still lead
  // the card, in steps (sizeSteps()). One step leads: her sister size one band
  // away, one cup size on her own band, or one letter. Two or more never leads
  // and never carries a badge: her size stays the headline and the size is named
  // as the closest, "too far from your size to recommend". The three limits below
  // are this one line, each where it was first drawn.
  const MAX_LEAD_STEPS = 1;
  // Phase 453: steps from her size. A band size, its cup letter moved the other
  // way to keep her cups' volume (her sister size), is one step; each cup size of
  // volume is one. 36D from 32DDD is two (two bands); 34D from 32DDD is two (one
  // band, one cup of volume); 32DD from 32DDD is one.
  const sizeSteps = (bandDiff, volumeDiff) => Math.abs(bandDiff) + Math.abs(volumeDiff);
  // Phase 345: a substitute moves at most one band.
  const MAX_BAND_SUBSTITUTION_STEPS = MAX_LEAD_STEPS;
  // Phase 349: the outer limit, in inches from her size.
  const MAX_SUBSTITUTE_INCHES = 4;
  // Phase 366: at most one cup size on her own band.
  const MAX_SAME_BAND_CUP_STEPS = MAX_LEAD_STEPS;
  // Phase 305: at most one letter.
  const MAX_ALPHA_SUBSTITUTION_DISTANCE = MAX_LEAD_STEPS;

  // --- The ratings --------------------------------------------------------

  // Phase 360: strongest first (Best, Strong, Possible, Limited Data).
  const RATING_LADDER = freeze(['Great match', 'Good match', 'Likely fits', 'Uncertain, check size chart']);
  // Phase 431 (Dan, 2026-10-13): a brand letter table passes the answer-key
  // gate (Phase 430) only on at least this many independent answer keys.
  const RATING_GATE_MIN_KEYS = 5;

  // --- Charts -------------------------------------------------------------

  // A printed range this wide or wider is a coarse chart (chartMatcher.js).
  const WIDE_RANGE_INCHES = 4;
  const WIDE_RANGE_PENALTY = 0.3;
  // A match two sizes could claim is itself uncertain.
  const AMBIGUITY_PENALTY = 0.25;
  // Phase 373: how far outside a range a body may be and still be placed.
  const NEAR_MISS_TOLERANCE_INCHES = 1.5;
  // The near-miss position: 0.5 at the range's edge, less 0.15 at the tolerance.
  const NEAR_MISS_EDGE_POSITION = 0.5;
  const NEAR_MISS_DECAY = 0.15;
  // Phase 373, Part 1: a body outside every range is at most Limited Data.
  const NEAR_MISS_SCORE_CEILING = NEAR_MISS_EDGE_POSITION - NEAR_MISS_DECAY;
  // A list chart: her pair listed places her at 0.8 to 1; her sister pair at 0.4.
  const EXACT_MATCH_FLOOR = 0.8;
  const LIST_SISTER_POSITION = 0.4;
  // Phase 371: single printed values widened at most this far past the outermost.
  const SINGLE_VALUE_REACH_INCHES = 2;
  // Phase 376: body measurements a chart's rows must mostly fall in to be used.
  const PLAUSIBLE_INCHES = freeze({ bust: freeze([26, 65]), underbust: freeze([20, 60]) });
  // ...and the measurements a chart may print at all.
  const POSSIBLE_INCHES = freeze({ bust: freeze([22, 75]), underbust: freeze([18, 65]) });
  // The page chart reader drops a printed row outside these, a narrower rule
  // than POSSIBLE_INCHES on purpose: it judges one printed row (a dress size, a
  // strap length, a misread cell), not a whole chart's plausibility.
  const CHART_ROW_LIMITS_INCHES = freeze({ underbust: freeze([20, 62]), bust: freeze([24, 72]) });
  // A printed range wider than this is not one size's range.
  const CHART_ROW_WIDEST_RANGE_INCHES = 10;
  // Phase 322: a position this near a chart size's edge names the neighbour.
  const NEAR_EDGE_POSITION = 0.6;
  // Phase 448: within this much of the point where her band or cup rounds to the
  // next, she is on the edge between two band/cup sizes (badgeCopy.js bandCupEdge()).
  const EDGE_OF_SIZE_INCHES = 0.25;
  // The chart tiers: Best, Strong and Possible Match (Phases 335 and 344).
  const TIER_SCORE_CENTRED = 0.9;
  const TIER_SCORE_COMFORTABLE = 0.75;
  const TIER_SCORE_POSSIBLE = 0.4;
  // Every dimension at least this well placed makes a detailed chart match.
  const CHART_DETAIL_POSITION = 0.5;
  // Phase 382 (C18): two chart scores, or a score and a cut-off, this close are
  // equal. Floating point put 33.1" in a 32-34" range at 0.8999999999999986,
  // Strong Match where the position is 0.9, Best Match.
  const SCORE_TOLERANCE = 1e-9;

  // --- Reading ------------------------------------------------------------

  const CM_PER_INCH = 2.54;
  // Phase 369: a chart's measurement column is in centimetres from 58 up, in
  // inches to 60, and unreadable where it straddles both.
  const CHART_CM_FROM = 58;
  const CHART_INCHES_TO = 60;
  // Phase 369: most of a cell must be the band/cup list for it to be one.
  const CHART_LIST_SHARE = 0.7;
  // Phase 369: page charts read at most, and the rows a chart table may have.
  const PAGE_SIZE_CHART_LIMIT = 16;
  const PAGE_CHART_MIN_ROWS = 2;
  const PAGE_CHART_MAX_ROWS = 400;
  // A chart with fewer buckets than this answers nothing (content.js says why).
  const MIN_BUCKETS_FOR_A_USABLE_CHART = 2;

  // --- The card -----------------------------------------------------------

  // Phase 379 (Dan's rule 1): the card's one sentence, at most.
  const CARD_LINE_WORD_LIMIT = 20;
  // Numbers the card spells out ("two sizes larger"). Nothing spells a zero:
  // index 0 is empty, so a caller's `words[n] || n` falls back to the digit.
  const NUMBER_WORDS = freeze(['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']);
  // Phase 478 (Dan's brief, item 3: "your cup is at least a O"): "a" or "an" before a
  // size, letter or number, by how it is said. A number by its first spoken word:
  // "an" before 8, 11 and 18, 80 to 89 and 800 to 899 ("an 80B", "an 85"), "a" before
  // every other ("a 34DD", "a 110"). A letter said as a letter ("an O", "an XL", "an
  // H", "a DD", "a G"): "an" before A, E, F, H, I, L, M, N, O, R, S and X. A word
  // ("a Small", "a Medium", "an Extra Large", "a One Size") by its first sound.
  // Self-contained: release/translator-build.js ships its source to the translator page.
  const indefiniteArticle = (text) => {
    const AN_LETTERS = 'AEFHILMNORSX';
    const s = String(text == null ? '' : text).trim();
    const digits = /^\d+/.exec(s);
    if (digits) {
      const n = Number(digits[0]);
      return (n === 8 || n === 11 || n === 18 || (n >= 80 && n <= 89) || (n >= 800 && n <= 899)) ? 'an' : 'a';
    }
    const letters = /^[A-Za-z]+/.exec(s);
    if (!letters) return 'a';
    const run = letters[0];
    // Said letter by letter: one or two letters ("AA", "OS"), or a run with no vowel ("XXL",
    // "DDD", "xl"). Any other run is a word, in capitals or not ("a SMALL", "a LUXE").
    if (run.length <= 2 || !/[aeiouy]/i.test(run)) return AN_LETTERS.includes(run[0].toUpperCase()) ? 'an' : 'a';
    if (/^(?:one|once|uni|use|usu|eu)/i.test(run)) return 'a';
    if (/^(?:hour|honest|honou?r)/i.test(run)) return 'an';
    return /^[aeiou]/i.test(run) ? 'an' : 'a';
  };
  // The size with its article: withArticle('O') is "an O", withArticle(54) "a 54".
  const withArticle = (text) => `${indefiniteArticle(text)} ${text}`;

  // --- The usual letter conversion ----------------------------------------

  // Phase 363: brand charts needed for a cell to have a usual letter.
  const MIN_VOTES = 3;
  // Phase 380, Stage 4 (Dan's decision, Session 1's design): a cell whose two
  // most-given letters are within this share of the charts listing it is a
  // close vote, and both letters are hers (stock decides). Every cell at or
  // under it is a near-even vote among five or more charts; every one-vote
  // margin over it a vote among three to six (PHASE380_PRELAUNCH_SWEEP_FINDINGS.md,
  // Stage 4, item 5: 55% fewer letter flips when a chart is added or removed).
  const CLOSE_VOTE_SHARE = 0.15;

  // --- A brand's possessive -------------------------------------------------

  // Phase 543 (Dan, 2026-12-05): a brand whose record gives its own possessive (brands.json
  // `possessive`: a plural name, "No Boundaries'", or the brand's own spelling, "ASICS'"), by its
  // display name, case aside. The engine registers each brand list it is handed (decideAnswer(),
  // the swim and underwear card's brand join), each one adding to the last. Every helper
  // that puts a brand's name in the possessive asks here first; a name not on it keeps that
  // helper's rule ("Hanes's").
  const brandPossessives = new Map();
  const brandPossessivesSeen = typeof WeakSet === 'function' ? new WeakSet() : null;
  const registerBrandPossessives = (brands) => {
    if (!Array.isArray(brands) || (brandPossessivesSeen && brandPossessivesSeen.has(brands))) return;
    if (brandPossessivesSeen) brandPossessivesSeen.add(brands);
    brands.forEach((b) => {
      if (b && typeof b.possessive === 'string' && b.possessive.trim() && typeof b.display_name === 'string' && b.display_name.trim()) {
        brandPossessives.set(b.display_name.trim().toLowerCase(), b.possessive.trim());
      }
    });
  };
  const brandPossessiveOf = (name) => brandPossessives.get(String(name || '').trim().toLowerCase()) || null;

  return freeze({
    CUP_LETTERS, VALID_BANDS, SUB_LADDER_BANDS, ALPHA_SIZE_ORDER, PLUS_SIZE_ORDER, PLUS_LETTER_EQUIVALENTS, LETTER_SPELLINGS,
    MAX_CANDIDATES, CATEGORY_ORDER, MAX_LEAD_STEPS, sizeSteps, MAX_BAND_SUBSTITUTION_STEPS, MAX_SUBSTITUTE_INCHES, MAX_SAME_BAND_CUP_STEPS, MAX_ALPHA_SUBSTITUTION_DISTANCE,
    RATING_LADDER, RATING_GATE_MIN_KEYS,
    WIDE_RANGE_INCHES, WIDE_RANGE_PENALTY, AMBIGUITY_PENALTY, NEAR_MISS_TOLERANCE_INCHES, NEAR_MISS_EDGE_POSITION, NEAR_MISS_DECAY,
    NEAR_MISS_SCORE_CEILING, EXACT_MATCH_FLOOR, LIST_SISTER_POSITION, SINGLE_VALUE_REACH_INCHES, PLAUSIBLE_INCHES, POSSIBLE_INCHES,
    CHART_ROW_LIMITS_INCHES, CHART_ROW_WIDEST_RANGE_INCHES, NEAR_EDGE_POSITION, EDGE_OF_SIZE_INCHES, TIER_SCORE_CENTRED, TIER_SCORE_COMFORTABLE,
    TIER_SCORE_POSSIBLE, CHART_DETAIL_POSITION, SCORE_TOLERANCE,
    CM_PER_INCH, CHART_CM_FROM, CHART_INCHES_TO, CHART_LIST_SHARE, PAGE_SIZE_CHART_LIMIT, PAGE_CHART_MIN_ROWS, PAGE_CHART_MAX_ROWS,
    MIN_BUCKETS_FOR_A_USABLE_CHART,
    CARD_LINE_WORD_LIMIT, NUMBER_WORDS, indefiniteArticle, withArticle,
    MIN_VOTES, CLOSE_VOTE_SHARE,
    registerBrandPossessives, brandPossessiveOf,
  });
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SIZING_CONSTANTS;
}
