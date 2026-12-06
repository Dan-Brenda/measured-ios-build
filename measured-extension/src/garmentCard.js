/**
 * Measured: the swim and underwear card (Phase 512, SU-8 and SU-9), behind the swimUnderwear flag.
 *
 * One pure function, garmentCardAnswer(): what the page read (src/sizeLabelReader.js garmentSizeRead(), with the
 * garment gate's answer, src/pageGate.js pageGateAnswer()), the brand the listing reaches (garmentBrandFor()), the swim
 * and underwear charts on file, and her measurements go in; the card comes out: the size in the listing's own label,
 * the badge, the reason, the stock line, the "Why", and the buttons to offer, or a refusal, or what to ask her for. No
 * DOM, no storage, no request. Every line is Dan's, word for word (RULEBOOK 497.10, 509.4, 510.4, 512.3 to 512.6).
 *
 * The steps, in order:
 *   1. A listing the gate refuses: girls' (510.4), juniors' (497.10), any other kind (512.3, "Not sized here").
 *   2. The brand's chart for the garment (chooseGarmentChart()), else the usual conversion over every chart on file.
 *   3. src/bodySizing.js sizeForBody(): her size in the chart's own label, the measurement that decided, the rating.
 *   4. The matching rule (512.6): the chart's size in the listing's own label, rules 1 to 8 with their badges.
 *   5. Stock (511.4, the plan's stock rule): her size in stock; sold out, one size away at most, Good Match at most;
 *      else "Not available here" with the closest named. Never "in stock" without the page saying so.
 *   6. A set with a picker for each piece (512.4): each piece on its own.
 *
 * Node-testable with the guarded module.exports pattern (src/garmentCard.test.js).
 */

const _gcNode = typeof module !== 'undefined' && module.exports;
const _gcEngine = _gcNode ? require('./bodySizing') : { sizeForBody, labelRank };
const _gcLabels = _gcNode ? require('./sizeLabelReader') : { readGarmentSizeLabel };
const _gcCups = _gcNode ? require('./fitEngine').CUP_LETTERS : CUP_LETTERS;

const GARMENT_CARD_RATINGS = ['Best Match', 'Strong Match', 'Good Match', 'Fair Match'];
const GARMENT_CARD_BADGE_CLASS = { 'Best Match': 'confidenceGreat', 'Strong Match': 'confidenceGood', 'Good Match': 'confidenceLikely', 'Fair Match': 'confidenceUncertain' };
const _gcLower = (...ratings) => ratings.filter(Boolean).reduce((a, b) => (GARMENT_CARD_RATINGS.indexOf(b) > GARMENT_CARD_RATINGS.indexOf(a) ? b : a), 'Best Match');

// The garment, as the card's lines name it (512.3's not-made line; 510.4's girls' lines).
const GARMENT_WORDS = { swim_top: 'swim top', swim_bottom: 'swim bottom', one_piece: 'one-piece', swim_set: 'swim set', underwear: 'underwear' };

// Every line the card shows, word for word (RULEBOOK 497.10, 509.4, 510.4, 512.3 to 512.5). {Brand} is the brand's
// name, possessive ("Calypsa's"); a reason past six words takes "The brand's" (509.4's rule).
const GARMENT_CARD_WORDS = Object.freeze({
  // Reasons.
  reasonChart: '{Brand} chart, by your {measurement}',
  reasonChartPlain: "The brand's chart, by your {measurement}",
  reasonNearer: 'Between {a} and {b}, nearer {x}',
  reasonLarger: 'Between {a} and {b}, the larger',
  reasonSmaller: 'Between {a} and {b}, the smaller',
  reasonNearMiss: 'Just past {Brand} chart',
  reasonNearMissPlain: "Just past the brand's chart",
  reasonSister: 'Your sister size, a close fit',
  reasonUsual: 'Standard sizing for your measurements',
  reasonOneSize: 'Sold in one size only',
  reasonSetOneSize: 'Sized for the top and bottom',
  reasonSetPieces: 'Sized piece by piece',
  reasonOneLarger: 'One size larger, nearest available',
  reasonOneSmaller: 'One size smaller, nearest available',
  // Phase 523 (UX-7, A): her size on the listing's own chart, the bra card's approved line (badgeCopy.js
  // RATING_REASON_PHRASES 'listing-chart'), reused as Dan's brief of 2026-11-26 asks.
  reasonListingChart: "Matches this listing's size chart",
  // "Why".
  whyRowHips: '{Brand} chart sizes this by your hips. Your {n} hips are its {size}.',
  whyRowBust: '{Brand} chart sizes this by your bust. Your {n} bust is its {size}.',
  whyRowWaist: '{Brand} chart sizes this by your waist. Your {n} waist is its {size}.',
  whyBraListed: '{Brand} chart puts your {bra} in {size}.',
  whySister: "{Brand} chart doesn't list your {bra}. It lists your sister size, {sister}, under {size}. The band may feel a little loose.",
  whyNearerHips: 'Your hips, {n}, fall between {Brand} {a} and {b} on its chart. {x} is the nearer one.',
  whyNearer: 'Your {measurement}, {n}, falls between {Brand} {a} and {b} on its chart. {x} is the nearer one.',
  whyBothHips: 'Your hips, {n}, are in both {Brand} {a} and {b} on its chart. {b} is the larger one.',
  whyBoth: 'Your {measurement}, {n}, is in both {Brand} {a} and {b} on its chart. {b} is the larger one.',
  whyHalfwayHips: 'Your hips, {n}, are halfway between {Brand} {a} and {b} on its chart. {b} is the larger one.',
  whyHalfway: 'Your {measurement}, {n}, is halfway between {Brand} {a} and {b} on its chart. {b} is the larger one.',
  whyBetweenHips: 'Your hips, {n}, fall between {Brand} {a} and {b} on its chart.',
  whyBetween: 'Your {measurement}, {n}, falls between {Brand} {a} and {b} on its chart.',
  whyAdviceLarger: "{BrandName} says to pick the larger when you're between sizes, so {x}.",
  whyAdviceSmaller: "{BrandName} says to pick the smaller when you're between sizes, so {x}.",
  whyNearMissAboveHips: 'Your hips, {n}, are {d} past {Brand} {size}, the largest size on its chart.',
  whyNearMissAbove: 'Your {measurement}, {n}, is {d} past {Brand} {size}, the largest size on its chart.',
  whyNearMissBelowHips: 'Your hips, {n}, are {d} under {Brand} {size}, the smallest size on its chart.',
  whyNearMissBelow: 'Your {measurement}, {n}, is {d} under {Brand} {size}, the smallest size on its chart.',
  whyPastChartHips: '{Brand} size chart has no size for hips of {n}: its sizes run from {lo} to {hi}, so no {BrandName} size is recommended here.',
  whyPastChart: '{Brand} size chart has no size for a {measurement} of {n}: its sizes run from {lo} to {hi}, so no {BrandName} size is recommended here.',
  whyOnePiece: 'A one-piece fits your bust, waist and hips at once, so it takes the largest size any of them needs. Your {measurement} needs {size}.',
  // The 1.1.0 audit's words (N1, F5.1, Dan 2026-11-23): "Your hips need [M]." (bust, waist and bra size keep "needs").
  whyOnePieceHips: 'A one-piece fits your bust, waist and hips at once, so it takes the largest size any of them needs. Your hips need {size}.',
  whySetOneSize: 'This set comes in one size for both pieces. Your top is {top} and your bottom is {bottom}, so the set is {size}.',
  whySetPieces: 'Your top is {top} by your {topBy} and your bottom is {bottom} by your {bottomBy} on {Brand} chart.',
  // Phase 518 (the 1.1.0 audit, F9.3; N16, "1.1.0 audit fixes: words"): a set from the brand's chart and from standard sizing.
  whySetTopStandard: 'Your top is {top} by your {topBy}, from standard sizing, and your bottom is {bottom} by your {bottomBy}, on {Brand} chart.',
  whySetBottomStandard: 'Your top is {top} by your {topBy}, on {Brand} chart, and your bottom is {bottom} by your {bottomBy}, from standard sizing.',
  whyOneSize: "This comes in one size, so there's nothing to pick. Measured Size can't say how it will fit you.",
  whyUsual: 'No chart from {BrandName} on file, so this is your Measured Size.',
  whySoldAs: 'This listing sells {chart} as {label}.',
  whyTwoHold: 'This listing sells {chart} in both {a} and {b}, so the larger, {x}.',
  whyChartCombined: '{Brand} chart sizes {a} and {b} as one. This listing sells them apart, so the larger, {x}.',
  whyNotMade: "This {garment} comes in {from} to {to}, so your {size} isn't made here.",
  whyCupLine: 'Your cup, {cup}, takes its D+ fit.',
  // Phase 535: a swim top sold in a band picker and a cup picker, sized by her bra size at the brand. Dan's line, approved
  // word for word 2026-11-30 (docs/archive/PHASE_NEXT_FREYA_TOPS.md): "Freya sells this top in a band and a cup, like its
  // bras. Pick {band} and {cup}, your Freya bra size."
  whyBandCupPickers: '{BrandName} sells this top in a band and a cup, like its bras. Pick {band} and {cup}, your {BrandName} bra size.',
  whyLongToo: 'It also comes in a long torso. This is the regular {size}.',
  whyLongOnly: 'This one-piece comes only in a long torso, so the length may fit differently.',
  whyNotConfirmed: "{Brand} chart doesn't use this listing's sizes, so Measured Size can't match them.",
  // Stock (the bra card's approved lines). Where stock is unknown the card says nothing about stock: "Check stock when you
  // pick your size" retired (Dan, 2026-11-20, ANSWERS_512_SCREENS_1.md item 2).
  stockIn: 'This size is in stock',
  stockNotHere: 'Not available here',
  stockNotConfirmed: 'Not confirmed here',
  closestInStock: 'Closest in stock: {size}.',
  closestHere: 'Closest size here: {size}.',
  // Refusals.
  badgeGirls: "Girls' sizes",
  girls: "This {garment} is sold in girls' sizes. Measured Size sizes women's {what}, so it doesn't name a size here.",
  badgeJuniors: "Juniors' sizes",
  juniors: "Juniors' sizes run on their own system. Measured Size sizes women's swim and underwear only.",
  badgeNotSized: 'Not sized here',
  notSized: "{This} {kind}. Measured Size doesn't size {kinds}, so it doesn't name a size here.",
  kindUnknown: "Measured Size couldn't tell what kind of swimwear this is, so it doesn't name a size here.",
  badgeNotOnChart: 'Not on their chart',
  // Dan's, 2026-12-01 (RULEBOOK 538.4): a listing whose sizes couldn't be read, her size past the brand's chart; no size
  // under it. {Brand} is the brand's possessive ("Hanes's").
  noteUnreadPastChart: "Couldn't read this listing's sizes. Your measurements are past {Brand} chart.",
  // The set and the buttons.
  recommendedSizes: 'Recommended sizes',
  top: 'Top',
  bottom: 'Bottom',
  whyLabelSet: 'Why these sizes?',
  showMeOther: 'Show me {size} on the page',
});

// Phase 523 (UX-7, A): on the listing's own chart, the approved lines name it where they name the brand's ("[Brand]'s
// chart sizes this by your hips" reads "This listing's chart sizes this by your hips"), each sentence begun with a capital.
// For Dan, word for word, in the phase's report (PHASE523_UX7_TESTFLIGHT_FIXES_FINDINGS.md).
const GARMENT_CARD_LISTING_POSSESSIVE = "this listing's";

/** A line filled with GARMENT_CARD_LISTING_POSSESSIVE, each sentence begun with a capital. */
function _gcSentenceStarts(text) {
  return typeof text === 'string' ? text.replace(/(^|[.!?]\s+)(this listing's)/g, (m, lead, w) => `${lead}T${w.slice(1)}`) : text;
}

// Phase 512's lines the build needed that Stage 1 didn't cover, asked of Dan with these exact words
// (docs/archive/phase512-su8-su9/QUESTION_512_WORDS.md, W1 to W7) and approved by him as written, 2026-11-19
// (docs/archive/ANSWERS_512_WORDS.md; RULEBOOK 512.22). The name is kept, as RULEBOOK and the tests cite it.
const GARMENT_CARD_PENDING_WORDS = Object.freeze({
  whyNotMadeBra: "{BrandName} doesn't make this {garment} in your {bra}.",                       // W1
  whyBraNotListed: "{Brand} chart doesn't list your {bra}.",                                     // W2
  whyUsualNoBrand: 'No chart from this brand on file, so this is your Measured Size.',           // W5
  whyUsualNoItemChart: 'No chart from {BrandName} for this item on file, so this is your Measured Size.', // W6
  girlsSwimwear: "This swimwear is sold in girls' sizes. Measured Size sizes women's swimwear, so it doesn't name a size here.", // W4
  pieceTop: 'The top: ',                                                                         // W7
  pieceBottom: 'The bottom: ',                                                                   // W7
});

// The kinds the gate refuses, as 512.3's "Not sized here" line names them: [this, kind, kinds]. Board shorts are
// plural, so "These are" (the only grammatical form of the approved line for them).
const NOT_SIZED_KINDS = {
  shapewear: ['This is', 'shapewear', 'shapewear'],
  sleepwear: ['This is', 'sleepwear', 'sleepwear'],
  loungewear: ['This is', 'sleepwear', 'sleepwear'],
  rash_guard: ['This is', 'a rash guard', 'rash guards'],
  board_shorts: ['These are', 'board shorts', 'board shorts'],
  cover_up: ['This is', 'a cover-up', 'cover-ups'],
  competition: ['This is', 'competition swimwear', 'competition swimwear'],
};
// Kinds named by who they're for: swimwear or underwear, by the garment the page names.
// Phase 521 (Fix E, F4.11): children's, Dan's words (ANSWERS_521_WORDS.md line 3): "This is children's swimwear. Measured
// Size doesn't size children's swimwear, so it doesn't name a size here." (and "underwear"), badge "Not sized here".
const NOT_SIZED_FOR = { maternity: 'maternity', mastectomy: 'mastectomy', mens: "men's", boys: "boys'", children: "children's" };

function _gcFill(template, values) {
  return template.replace(/\{(\w+)\}/g, (m, key) => (values[key] == null ? m : String(values[key])));
}

/**
 * Phase 543: a bundle's own brand list (the fit API's, My sizes'), each brand's record possessive ("SKIMS'") registered
 * for _gcPossessive(), as garmentBrandFor() registers the card's. Once per list.
 *
 * @param {{display_name?:string, name?:string, possessive?:string}[]} brands
 */
const _gcPossessiveLists = typeof WeakSet === 'function' ? new WeakSet() : null;
function _gcRegisterPossessives(brands) {
  if (!Array.isArray(brands) || (_gcPossessiveLists && _gcPossessiveLists.has(brands))) return;
  if (_gcPossessiveLists) _gcPossessiveLists.add(brands);
  const K = _gcNode ? require('./sizingConstants') : (typeof SIZING_CONSTANTS !== 'undefined' ? SIZING_CONSTANTS : null);
  if (!K || typeof K.registerBrandPossessives !== 'function') return;
  K.registerBrandPossessives(brands.filter((b) => b && b.possessive).map((b) => ({ display_name: b.display_name || b.name, possessive: b.possessive })));
}

function _gcPossessive(name) {
  const n = String(name || '').trim();
  if (!n) return "The brand's";
  // Phase 543: a brand whose record gives its possessive ("No Boundaries'").
  const K = _gcNode ? require('./sizingConstants') : (typeof SIZING_CONSTANTS !== 'undefined' ? SIZING_CONSTANTS : null);
  const own = K && typeof K.brandPossessiveOf === 'function' ? K.brandPossessiveOf(n) : null;
  if (own) return own;
  return /['’]s$/i.test(n) ? n : `${n}'s`;
}

const _gcWords = (s) => s.split(/\s+/).filter(Boolean).length;

/**
 * Phase 518 (the 1.1.0 audit, F2.9): a number the engine read on a chart in the chart's unit (`from`), in hers (`to`):
 * a centimeter shopper on an inch-only chart (110 of the charts on file) is told centimeters, never inches labelled "cm".
 */
function _gcInHerUnit(value, from, to) {
  if (value == null || !from || from === to) return value;
  const perInch = _gcCmPerInch();
  return to === 'cm' ? Math.round(value * perInch * 10) / 10 : Math.round((value / perInch) * 100) / 100;
}

/** Centimetres per inch, from src/sizingConstants.js (typed in no other production file). */
function _gcCmPerInch() {
  return (_gcNode ? require('./sizingConstants') : SIZING_CONSTANTS).CM_PER_INCH;
}

/** A measurement as she reads it: inches with ", or centimetres as she typed them. */
function _gcAmount(value, unit) {
  if (value == null) return '';
  const v = Math.round(value * 100) / 100;
  return unit === 'cm' ? `${v} cm` : `${v}"`;
}

/* ---------- the listing's labels, and the matching rule (RULEBOOK 512.6) ---------- */

// Phase 532: a run of zeros is its own size (src/sizeLabelReader.js _sgrSizeNumber(): 00 is -1, 000 -2), keyed as printed.
const _gcNumberKey = (n) => (n < 0 && Number.isInteger(n) ? '0'.repeat(1 - n) : String(n));

/** The canonical keys a label holds: one for a single size, two or more for a combined one. */
function sizeKeys(read) {
  if (!read) return [];
  const letter = (l) => `L:${String(l).replace(/^XXXL$/, '3XL').replace(/^XXL$/, '2XL')}`;
  switch (read.kind) {
    case 'letter': return read.letter ? [letter(read.letter)] : [];
    case 'numeric':
    case 'dress': return read.number != null ? [`N:${_gcNumberKey(read.number)}`] : [];
    case 'plus': return read.letter ? [`P:${read.letter}`] : (read.number != null ? [`W:${read.number}`] : []);
    case 'combined': {
      const keys = [];
      (read.letters || []).forEach((l) => keys.push(letter(l)));
      if (read.letter) keys.push(letter(read.letter));
      (read.numbers || []).forEach((n) => keys.push(`N:${_gcNumberKey(n)}`));
      if (read.number != null) keys.push(`N:${_gcNumberKey(read.number)}`);
      return [...new Set(keys)];
    }
    case 'letter_cup': return read.letter ? [letter(read.letter)] : [];
    case 'dress_cup': return read.number != null ? [`N:${_gcNumberKey(read.number)}`] : [];
    // A bare cup line (Beach Bunny's "DD"): its own size, never a letter's (the 1.1.0 audit, F2.3).
    case 'cup': return read.cup ? [`C:${read.cup}`] : [];
    case 'one_size': return ['O'];
    default: return [];
  }
}

/** A label exactly as one size: its keys, and a cup line ("S-D+") apart from its plain letter. For choosing a chart. */
function exactSizeKey(read) {
  const keys = sizeKeys(read).slice().sort().join('+');
  if (!keys) return '';
  if (read && read.kind === 'letter_cup') return `${keys}#${(read.cups || [read.cup]).filter(Boolean).join('')}${read.cupsOpen ? '+' : ''}`;
  // Phase 518 (the 1.1.0 audit, F3.1 and F3.2): a dress size with its cup line ("10DD", Swimsuits For All's
  // "16 G/H") is that line's size, not the plain 10 or 16: it names the cup line's own record.
  if (read && read.kind === 'dress_cup' && read.cup) return `${keys}#${String(read.cup).toUpperCase()}`;
  return keys;
}

/**
 * Phase 518 (F3.1 and F3.2): the cup line a chart row belongs to, as its first cup in the row's own letters: its
 * `cups` ("DD"), else the start of its cup group's label ("DD-Cup" DD, "G/H" G, "D/DD" D, "6D" D). Null for a
 * row of no cup line.
 */
function _gcRowCupLine(row) {
  if (row && Array.isArray(row.cups) && row.cups.length) return String(row.cups[0]).toUpperCase();
  const group = row && row.labels && row.labels.cup_group;
  const m = group ? /^([A-Z]+)/.exec(String(group).toUpperCase().replace(/^\d+\s*/, '')) : null;
  return m ? m[1] : null;
}

/** A key's place in its run, for "the larger". */
function _gcKeyRank(key) {
  const [kind, value] = key.split(':');
  if (kind === 'L') return _gcEngine.labelRank(value === '2XL' ? 'XXL' : (value === '3XL' ? 'XXXL' : value), 'letter');
  if (kind === 'P') return _gcEngine.labelRank(value, 'letter');
  if (kind === 'N' && /^0{2,}$/.test(value)) return 1 - value.length;
  if (kind === 'N' || kind === 'W') return Number(value) + (kind === 'W' ? 0.5 : 0);
  return null;
}

function _gcRank(keys) {
  const ranks = keys.map(_gcKeyRank).filter((r) => r != null);
  return ranks.length ? Math.max(...ranks) : null;
}

/** The label system a listing's sizes are in, as the charts name them (the gate's replay's rule). */
function listingLabelSystem(sizes) {
  const kinds = new Set(sizes.map((s) => s.kind));
  if (kinds.has('letter') || kinds.has('combined') || kinds.has('letter_cup') || kinds.has('cup')) return 'letter';
  if (kinds.has('numeric')) return 'numeric';
  if (kinds.has('dress') || kinds.has('dress_cup')) return 'dress';
  if (kinds.has('plus')) return 'plus';
  if (kinds.has('one_size')) return 'one_size';
  return null;
}

// Two labels are the same size only where each holds a size: two labels nobody can read are never "the same" (the 1.1.0
// audit, F2.3: Beach Bunny's chart's "DDD" was matched to the listing's "DD", the first unreadable label).
function _gcSame(a, b) {
  return a.length > 0 && a.length === b.length && a.every((k) => b.includes(k));
}

// A cup line's cups: "S-D+" from D up (`cups`, open), "S-DD" its one cup (`cup`).
function _gcLineCups(s) {
  return ((s.cups && s.cups.length) ? s.cups : [s.cup]).map(_gcCupIndex).filter((i) => i != null);
}

// Whether a cup line takes this cup: a line of `cups` from its first cup up (512.6 rule 5's D+), a one-cup line that cup.
function _gcLineTakes(s, cupIndex) {
  if (cupIndex == null) return false;
  const cups = _gcLineCups(s);
  if (!cups.length) return false;
  return (s.cups && s.cups.length) ? cupIndex >= cups[0] : cupIndex === cups[0];
}

// The line a size is sold in, for keeping a substitute or a closest size in her line: '' for a plain size.
function _gcLineOf(s) {
  if (s.kind === 'letter_cup') return `${((s.cups && s.cups.length) ? s.cups : [s.cup]).filter(Boolean).join('')}${s.cupsOpen ? '+' : ''}`;
  if (s.kind === 'cup') return 'cup';
  return '';
}

function _gcCupIndex(cup) {
  const i = _gcCups.indexOf(String(cup || '').toUpperCase());
  return i === -1 ? null : i;
}

/**
 * The matching rule: the chart's answer in the listing's own label. `answer` is sizeForBody()'s; `sizes` the piece's
 * read sizes. Returns { size (the listing's size object), rule, cap, why: [lines], other (a second label held) } or
 * { refusal: 'not_made' | 'not_confirmed', ... }.
 */
function matchToListing(answer, sizes, garment, opts = {}) {
  const read = (label) => _gcLabels.readGarmentSizeLabel(label, garment);
  const regular = sizes.filter((s) => !s.length);
  const longOnly = !regular.length && sizes.some((s) => s.length === 'long');
  const pool = regular.length ? regular : sizes.filter((s) => s.length === 'long');
  const withLong = regular.length && sizes.some((s) => s.length === 'long');
  const chartRead = read(answer.size);
  const chartKeys = sizeKeys(chartRead);
  // The chart row's other labels (rule 2), each as keys.
  const rowKeys = Object.values(answer.labels || {}).map((l) => sizeKeys(read(l))).filter((k) => k.length);
  const finish = (size, rule, cap, why = [], extra = {}) => {
    const lines = [...why];
    if (withLong && rule !== 'long_only') lines.push(_gcFill(GARMENT_CARD_WORDS.whyLongToo, { size: size.label }));
    if (longOnly) lines.push(GARMENT_CARD_WORDS.whyLongOnly);
    return { size, rule, cap: longOnly ? _gcLower(cap, 'Good Match') : cap, why: lines, ...extra };
  };
  const keysOf = (s) => sizeKeys(s.kind ? s : read(s.label));
  const cupLines = pool.filter((s) => s.kind === 'letter_cup');
  const herCup = opts.braCup ? _gcCupIndex(opts.braCup) : null;
  // The 1.1.0 audit (F2.2): the chart's size is itself a cup line ("M-DD", "L-D+"). Her size is that line in her letter, never
  // the plain letter: the listing's own spelling of it (rule 1), else the line of her letter that takes her cup (rule 5,
  // Good Match at most); not sold in her letter and line, "Not available here", the closest named in her line only.
  if (chartRead.kind === 'letter_cup' && chartKeys.length === 1) {
    const sameLetter = cupLines.filter((s) => keysOf(s)[0] === chartKeys[0]);
    const exact = sameLetter.find((s) => exactSizeKey(s) === exactSizeKey(chartRead));
    if (exact) return finish(exact, 'same_size', null);
    const cup = herCup != null ? herCup : (_gcLineCups(chartRead)[0] != null ? _gcLineCups(chartRead)[0] : null);
    const line = sameLetter.find((s) => _gcLineTakes(s, cup));
    if (line) return finish(line, 'cup_line', 'Good Match', line.cups && line.cups.length && line.cupsOpen && opts.braCup ? [_gcFill(GARMENT_CARD_WORDS.whyCupLine, { cup: opts.braCup })] : []);
    const herLine = cupLines.filter((s) => _gcLineTakes(s, cup)).map((s) => ({ s, r: _gcRank(keysOf(s)) })).filter((x) => x.r != null).sort((a, b) => a.r - b.r);
    return { refusal: 'not_made', outside: false, from: null, to: null, herRank: _gcRank(chartKeys), ranked: herLine.map((x) => x.s) };
  }
  // Rule 5 first where the listing sells cup lines: her cup picks the line of her letter ("S-D+" from D up; "S-DD" her
  // cup exactly, the 1.1.0 audit, F2.2).
  if (cupLines.length && chartKeys.length === 1 && (garment === 'swim_top' || garment === 'one_piece')) {
    const lineFor = cupLines.find((s) => keysOf(s)[0] === chartKeys[0] && _gcLineTakes(s, herCup));
    if (lineFor) return finish(lineFor, 'cup_line', 'Good Match', lineFor.cups && lineFor.cups.length ? [_gcFill(GARMENT_CARD_WORDS.whyCupLine, { cup: opts.braCup })] : []);
  }
  // Phase 518 (F3.1 and F3.2): on a cup line's chart, her size is the label of that line ("10DD", "16 G/H"), never
  // another line's label of the same number.
  const chartLine = _gcRowCupLine({ labels: answer.labels || {} });
  if (chartLine) {
    const inLine = pool.find((s) => s.kind === 'dress_cup' && String(s.cup || '').toUpperCase() === chartLine && _gcSame(keysOf(s), chartKeys));
    if (inLine) return finish(inLine, 'same_size', null);
  }
  const singles = pool.filter((s) => s.kind !== 'letter_cup' && keysOf(s).length === 1);
  const combined = pool.filter((s) => keysOf(s).length > 1);
  // Rule 1: the same size in another spelling; rule 2: the chart row's own name for it in the listing's system.
  const same = pool.find((s) => s.kind !== 'letter_cup' && _gcSame(keysOf(s), chartKeys));
  if (same) return finish(same, 'same_size', null);
  const byRow = pool.find((s) => s.kind !== 'letter_cup' && rowKeys.some((k) => _gcSame(keysOf(s), k)));
  if (byRow) return finish(byRow, 'chart_row', null);
  // Rule 3: a combined size holding hers.
  if (chartKeys.length === 1 || rowKeys.some((k) => k.length === 1)) {
    const mine = [chartKeys, ...rowKeys].filter((k) => k.length === 1).map((k) => k[0]);
    const holders = combined.filter((s) => keysOf(s).some((k) => mine.includes(k)));
    if (holders.length === 1) {
      return finish(holders[0], 'held_by_one', null, [_gcFill(GARMENT_CARD_WORDS.whySoldAs, { chart: answer.size, label: holders[0].label })]);
    }
    if (holders.length > 1) {
      const ordered = [...holders].sort((a, b) => _gcRank(keysOf(a)) - _gcRank(keysOf(b)));
      const [a, b] = ordered.slice(-2);
      return finish(b, 'held_by_two', 'Good Match', [_gcFill(GARMENT_CARD_WORDS.whyTwoHold, { chart: answer.size, a: a.label, b: b.label, x: b.label })], { between: [a.label, b.label] });
    }
  }
  // Rule 4: the chart's combined size against single labels.
  if (chartKeys.length > 1) {
    const inside = singles.filter((s) => chartKeys.includes(keysOf(s)[0]));
    if (inside.length) {
      const ordered = [...inside].sort((a, b) => _gcRank(keysOf(a)) - _gcRank(keysOf(b)));
      const x = ordered[ordered.length - 1];
      const a = ordered.length > 1 ? ordered[ordered.length - 2] : x;
      return finish(x, 'chart_combined', 'Good Match',
        ordered.length > 1 ? [_gcFill(GARMENT_CARD_WORDS.whyChartCombined, { Brand: opts.brandPossessive, a: a.label, b: x.label, x: x.label })] : [],
        ordered.length > 1 ? { between: [a.label, x.label] } : {});
    }
  }
  // Rule 7: her size in the listing's own system, not made here; rule 8: a system the chart doesn't print.
  const family = (k) => { const f = k.split(':')[0]; return f === 'P' ? 'L' : f; };
  const chartFamilies = new Set([chartKeys, ...rowKeys].flat().map(family));
  const listingFamilies = new Set(pool.flatMap(keysOf).map(family));
  const shared = [...chartFamilies].some((f) => listingFamilies.has(f));
  if (!shared) return { refusal: 'not_confirmed' };
  const ranked = pool.map((s) => ({ s, r: _gcRank(keysOf(s)) })).filter((x) => x.r != null).sort((a, b) => a.r - b.r);
  const herRank = _gcRank(chartKeys);
  // Past the listing's own run, her size isn't made here; inside it (a size the page doesn't list, perhaps sold out and
  // dropped from the page), it is only not available here: "isn't made" is never said of a size that may be.
  const outside = ranked.length && herRank != null && (herRank < ranked[0].r || herRank > ranked[ranked.length - 1].r);
  return { refusal: 'not_made', outside: !!outside, from: ranked.length ? ranked[0].s.label : null, to: ranked.length ? ranked[ranked.length - 1].s.label : null, herRank, ranked: ranked.map((x) => x.s) };
}

/* ---------- no brand, a body past the standard sizes ---------- */

// Phase 518 (the 1.1.0 audit, N13; RULEBOOK "1.1.0 audit fixes: words"): with no brand, where too few charts on file reach
// her measurements, the bra badge and the measurement they are past. The site, the fit API and My sizes say it.
const GARMENT_PAST_STANDARD = Object.freeze({
  badge: 'Outside standard sizes',
  why: 'Your {n} {measurement} {verb} past standard {garment} sizes.',
  garments: Object.freeze({ swim_top: 'swim top', swim_bottom: 'swim bottom', one_piece: 'one-piece', underwear: 'underwear' }),
});

/** N13's Why: her measurement the charts on file are past (the engine's `past`), in her unit, of the garment; or null. */
function garmentPastStandardWhy(answer, ctx, garment) {
  const k = answer && answer.past;
  const m = (ctx && ctx.measurements) || {};
  const unit = ctx && ctx.unit === 'cm' ? 'cm' : 'in';
  const value = k ? (unit === 'cm' && m[`${k}Cm`] != null ? m[`${k}Cm`] : m[k]) : null;
  if (!k || value == null || !GARMENT_PAST_STANDARD.garments[garment]) return null;
  return _gcFill(GARMENT_PAST_STANDARD.why, { n: _gcAmount(value, unit), measurement: k, verb: k === 'hips' ? 'are' : 'is', garment: GARMENT_PAST_STANDARD.garments[garment] });
}

/* ---------- which of the brand's charts ---------- */

// The chart choices that leave her with the usual conversion though the brand has charts for the garment: two product
// charts that would size her differently (512.18), and (Phase 518, F2.5) charts recorded as their named products' only.
// Their Why is W6, "No chart from [Brand] for this item on file".
const GARMENT_ITEM_CHART_WHYS = ['tied_product_charts', 'product_charts_only'];

/**
 * The brand's chart for this garment and these labels. Charts printing the listing's system (or naming its labels on
 * their rows) are scored by how many of the listing's labels they print; the most wins. Two or more tied: one without
 * `applies_to` (the brand's general chart) wins; else, where they would give her different sizes, none is chosen: a
 * chart one product prints is never applied to another (Dan's answer 3 at MERGE_488), and the usual conversion answers.
 */
function chooseGarmentChart(charts, brandId, garment, sizes, answerFor, braCup = null, pageNames = null) {
  const all = (charts || []).filter((c) => c && c.brand_id === brandId && (c.garment === garment || (c.garments || []).includes(garment)));
  if (!all.length) return { chart: null, why: 'no_chart' };
  // Phase 518 (the 1.1.0 audit, F2.5; Dan's answer 3 at MERGE_488): a chart recorded as its named products' only
  // (`product_chart`: Finetoo's 10-pack, Champion's 3-packs), the brand's other products' charts unread, is never chosen
  // for a listing or a brand asked with no listing; where it is all the brand has for the garment, the usual
  // conversion answers, with W6 ("No chart from [Brand] for this item on file").
  const list = all.filter((c) => c.product_chart !== true);
  if (!list.length) return { chart: null, why: 'product_charts_only' };
  const keysOfListing = sizes.flatMap((s) => sizeKeys(s));
  const exactOfListing = sizes.map(exactSizeKey).filter(Boolean);
  // Each chart: how many of the listing's labels it prints as they are (a row's label holding exactly that size), then
  // how many of their parts it prints at all; exact first. Phase 518 (F3.1): a cup line's row prints its sizes in its
  // line (the DD-Cup chart's 8 is an 8DD), so a listing's "8DD" names the DD-Cup record, not the Misses one.
  const scored = list.map((c) => {
    const rowReads = (c.rows || []).flatMap((row) => {
      const line = _gcRowCupLine(row);
      return Object.values(row.labels || {}).map((l) => ({ read: _gcLabels.readGarmentSizeLabel(l, garment), line }));
    });
    const rowKeys = rowReads.map((x) => sizeKeys(x.read));
    const inLine = (x) => x.line && x.read && x.read.kind !== 'letter_cup' && x.read.kind !== 'dress_cup' && sizeKeys(x.read).length;
    const exact = new Set(rowReads.map((x) => (inLine(x) ? `${sizeKeys(x.read).slice().sort().join('+')}#${x.line}` : exactSizeKey(x.read))));
    const printed = new Set(rowKeys.flat());
    const exactCount = exactOfListing.filter((k) => exact.has(k)).length;
    return { c, line: (c.rows || []).some((r) => _gcRowCupLine(r)), exact: exactCount, score: exactCount * 1000 + keysOfListing.filter((k) => printed.has(k)).length };
  });
  // Phase 518 (F3.2): a listing selling several cup lines in one picker (a "10D" beside a "10DD"): her cup picks the
  // line, where one line's record holds her cup in its `cups` (SWIM_UNDERWEAR_PLAN.md: her bra size picks the cup
  // line, her bust the size). A line with no `cups` (Swimsuits For All's, no ladder: Dan, 2026-11-13) is never read
  // as holding her cup; its record refuses honestly.
  const lineCharts = scored.filter((x) => x.line && x.exact > 0);
  if (lineCharts.length > 1 && braCup) {
    const cup = String(braCup).toUpperCase();
    const hers = lineCharts.filter((x) => (x.c.rows || []).some((r) => Array.isArray(r.cups) && r.cups.map((k) => String(k).toUpperCase()).includes(cup)));
    if (hers.length === 1) return { chart: hers[0].c, why: 'her_cup_line' };
  }
  const best = Math.max(...scored.map((x) => x.score));
  if (best === 0) return { chart: list.length === 1 ? list[0] : (list.find((c) => !c.applies_to) || null), why: 'no_label_printed' };
  const top = scored.filter((x) => x.score === best).map((x) => x.c);
  if (top.length === 1) return { chart: top[0], why: 'most_labels' };
  // The 1.1.0 audit (F3.3): two of a brand's charts tied, one printing the name the page gives (PINK's own tab beside the
  // Victoria's Secret tab, both general): that one.
  const named = (pageNames || []).length ? top.filter((c) => _gcNamesPrint(c.names, pageNames)) : [];
  if (named.length === 1 && named.length < top.length) return { chart: named[0], why: 'page_name' };
  const general = top.filter((c) => !c.applies_to);
  if (general.length >= 1) return { chart: general[0], why: 'general' };
  if (typeof answerFor === 'function') {
    const answers = top.map((c) => answerFor(c));
    const first = answers[0];
    if (answers.every((a) => a && first && a.ok === first.ok && a.size === first.size)) return { chart: top[0], why: 'tied_same_answer' };
  }
  return { chart: null, why: 'tied_product_charts' };
}

/* ---------- the listing's own chart (Phase 523, UX-7, A) ---------- */

// The measurements a listing's own chart must print to size each garment (SWIM_UNDERWEAR_PLAN.md, "How each garment is
// sized": what decides each one): a top by bust; a one-piece by bust, waist and hips. Phase 530 (the coordinator's brief
// PHASE_NEXT_SU_CHART_READER.md, form 1): a swim bottom and underwear by hips, which decide them (the plan's rows: "else
// hips decide"), with waist read where the chart prints it; a chart of hips alone (Knix's, Huit's, La Senza's) is read, a
// chart of waist alone is not.
const LISTING_CHART_NEEDS = Object.freeze({ swim_top: ['bust'], swim_bottom: ['hips'], underwear: ['hips'], one_piece: ['bust', 'waist', 'hips'] });

// The tab a size guide names for each garment (the coordinator's answer on A, 2026-11-26): panties or underwear for
// underwear; swim, bikini or one-piece for swim. A chart in a guide of tabs (its section names a garment) is read only
// from the tab named for this garment, never a bras or bralettes tab; where no tab names it, not at all.
const LISTING_CHART_SWIM_TAB = /\b(swim\w*|bikinis?|one ?pieces?)\b/;
const LISTING_CHART_GARMENT_WORDS = Object.freeze({
  underwear: /\b(pant(y|ies)|underwear|undies)\b/,
  swim_bottom: LISTING_CHART_SWIM_TAB,
  swim_top: LISTING_CHART_SWIM_TAB,
  one_piece: LISTING_CHART_SWIM_TAB,
});
const LISTING_CHART_OTHER_GARMENTS = /\b(bras?|bralettes?|bodysuits?|teddy|teddies|camis?|camisoles?|slips?|chemises?|corsets?|bustiers?|garters?|sleep\w*|pajamas?|loungewear|lounge|robes?|dress(es)?|leggings?|jeans|pants|trousers|shapewear|men'?s?)\b/;
const _gcNamesAGarment = (section) => LISTING_CHART_OTHER_GARMENTS.test(section) || LISTING_CHART_SWIM_TAB.test(section) || LISTING_CHART_GARMENT_WORDS.underwear.test(section);

// A section's words with its unit's taken out: a guide's inch tab and its centimeter tab ("sc-in", "sc-cm") are one section.
function _gcSectionText(entry) {
  return [].concat(entry && entry.section ? entry.section : []).join(' ').toLowerCase().replace(/[_-]+/g, ' ')
    .replace(/\b(in|inch|inches|cm|centimet(er|re)s?|imperial|metric)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * One chart grid read off the listing's page (src/listingSizeChart.js readGarmentChartGrid(), content.js
 * readGarmentPageCharts()) as a chart record the engine reads as it reads a recorded one: the size column naming the
 * listing's own labels (each read as the listing's are), the measurements the garment is sized by. Null, with why, where
 * it can't be this listing's chart: its sizes aren't the listing's own labels (the coordinator's answer on A, 2026-11-26:
 * every size the listing sells printed on it, every size it prints read in the listing's own system, 512.6's matching), or
 * it doesn't print what the garment is sized by.
 */
function listingGarmentChart(entry, garment, sizes, brandId = null) {
  const read = entry && entry.chart;
  if (!read || read.ok !== true || !Array.isArray(read.rows)) return { chart: null, why: 'not_read' };
  const needs = LISTING_CHART_NEEDS[garment];
  if (!needs) return { chart: null, why: 'garment_not_sized_by_a_chart' };
  if (!needs.every((m) => (read.measurements || []).includes(m))) return { chart: null, why: 'not_the_garments_measurements' };
  // Phase 540 (the coordinator's brief SU_STAGE2C_AND_WORDS.md, C1): a listing whose every label is a number with its letter
  // in brackets ("2 (SM)", "3 (M)": Simone Perele's) is matched to a chart column by the number each label prints (the
  // chart's own number column, Simone Perele's "Equivalent"), else by its letter; the column that holds them is read.
  const combined = sizes.length > 0 && sizes.every((s) => s && s.kind === 'combined' && s.letter && s.number != null && !(s.letters || []).length);
  const keyers = combined
    ? [(s) => exactSizeKey({ kind: 'numeric', number: s.number }), (s) => exactSizeKey({ kind: 'letter', letter: s.letter })]
    : [exactSizeKey];
  const system = listingLabelSystem(sizes);
  if (!system || system === 'one_size') return { chart: null, why: 'no_labels_to_match' };
  let best = null;
  let bestFull = false;
  let keyOf = exactSizeKey;
  let listingExact = new Set();
  for (const keyer of keyers) {
    const exact = new Set(sizes.map(keyer).filter(Boolean));
    const columns = (read.rows[0].labels || []).map((_, c) => {
      const reads = read.rows.map((row) => _gcLabels.readGarmentSizeLabel(row.labels[c] || '', garment));
      const keys = reads.map(exactSizeKey);
      const matched = new Set(keys.filter((k) => k && exact.has(k)));
      return { c, reads, keys, matched: matched.size, allRead: keys.every(Boolean) };
    });
    const top = columns.filter((x) => x.allRead).sort((a, b) => b.matched - a.matched)[0];
    const topFull = !!top && top.matched >= exact.size;
    if (top && (!best || (topFull && !bestFull) || (topFull === bestFull && top.matched > best.matched))) {
      best = top; bestFull = topFull; keyOf = keyer; listingExact = exact;
    }
  }
  if (!best || best.matched < 2) return { chart: null, why: 'not_the_listings_sizes' };
  // Phase 540 (C2; the coordinator's rule, 2026-12-02): a short chart, printing at least two of the listing's sizes and no
  // size the listing doesn't sell, though not every size it sells (La Senza's XS to XL on a listing of XXS to XXL; Lane
  // Bryant's swim top to 32, sold to 36), is read: inside its range it answers, Good Match at most; past its last row the
  // card refuses as it does today; a size it doesn't reach is never named (_gcPiece()).
  const short = best.matched < listingExact.size;
  if (short && !best.keys.every((k) => listingExact.has(k))) return { chart: null, why: 'not_the_listings_sizes' };
  if (!combined && listingLabelSystem(best.reads) !== system) return { chart: null, why: 'another_size_system' };
  const unit = read.unit === 'cm' ? 'cm' : 'in';
  // Phase 540 (C1): a row matched to a number-and-letter label by its number or letter carries the listing's own label ("4
  // (L)"), so the answer is in the listing's own spelling; a row the listing doesn't sell keeps the chart's own.
  const ownLabel = (r) => {
    if (!combined) return null;
    const hit = sizes.find((s) => keyOf(s) && keyOf(s) === best.keys[r]);
    return hit ? hit.label : null;
  };
  const rows = read.rows.map((row, r) => {
    const out = { labels: { [system]: ownLabel(r) || row.labels[best.c] } };
    ['waist', 'hips', 'bust', 'underbust'].forEach((m) => { if (row[`${m}_${unit}`]) out[`${m}_${unit}`] = row[`${m}_${unit}`].slice(); });
    out.point = ['waist', 'hips', 'bust'].every((m) => !out[`${m}_${unit}`] || out[`${m}_${unit}`][0] === out[`${m}_${unit}`][1]);
    return out;
  });
  return {
    chart: {
      chart_id: 'listing', brand_id: brandId, names: [], garment, garments: [garment], line: 'listing',
      measurements: read.measurements.slice(), units_printed: [unit], label_systems: [system], rows,
      listing_chart: true, sources: [{ kind: 'listing_page' }], answer_keys: [], state: 'listing',
      // Phase 530 (form 4): a chart printing no unit, read in the only unit its numbers can be: Good Match at most.
      ...(read.unitInferred === true ? { unit_inferred: true } : {}),
      // Phase 540 (B1 and D2): a multi-brand store's own size guide (content.js marks it, storeGuide): Good Match at most.
      ...(entry.storeGuide === true ? { store_guide: true } : {}),
      // Phase 540 (C2): a short chart, and the listing's sizes it reaches (as the listing spells them): Good Match at most.
      ...(short ? { short_chart: true, reach: sizes.filter((s) => best.keys.includes(keyOf(s))).map((s) => s.label) } : {}),
    },
    why: 'read',
  };
}

/**
 * Phase 538 (the store sweep's Stage 2b, fix 2): a chart read off the page printing a letter run, then a plus run (1X
 * up) in one table, as two entries, one per run. Amazon Essentials' one-piece prints X-Small to 3X-Large, then 1X to 6X,
 * each by bust, waist and hips: read as one chart its rows fall at 1X and the engine refused every body
 * ("chart_does_not_rise"). The records keep a plus run as a chart of its own (`line: 'plus'`). Split only where every
 * row before the break is not a plus size, every row from it is, each run has two rows or more, and the table falls at
 * the break; any other table is one entry, as before.
 */
const _GC_PLUS_LABEL = /^\s*[0-9]\s*X\s*$/i;
function _gcSplitPlusRun(entry) {
  const read = entry && entry.chart;
  if (!read || read.ok !== true || !Array.isArray(read.rows) || read.rows.length < 4) return [entry];
  const isPlus = (row) => (row.labels || []).some((l) => _GC_PLUS_LABEL.test(String(l || '')));
  const k = read.rows.findIndex(isPlus);
  if (k < 2 || read.rows.length - k < 2) return [entry];
  if (read.rows.slice(0, k).some(isPlus) || !read.rows.slice(k).every(isPlus)) return [entry];
  const before = read.rows[k - 1];
  const at = read.rows[k];
  const falls = Object.keys(at).some((key) => /_(in|cm)$/.test(key) && Array.isArray(at[key]) && Array.isArray(before[key])
    && (at[key][0] < before[key][0] || at[key][1] < before[key][1]));
  if (!falls) return [entry];
  return [{ ...entry, chart: { ...read, rows: read.rows.slice(0, k) } }, { ...entry, chart: { ...read, rows: read.rows.slice(k) } }];
}

/**
 * Phase 540 (the coordinator's brief SU_STAGE2C_AND_WORDS.md, C4: Calvin Klein's swim, its sizes drawn only after her tap):
 * on a listing whose sizes couldn't be read, whether the charts read off its page place her past their rows for a piece.
 * A multi-brand store's own guide (`storeGuide`) never counts; in a guide of tabs only a tab named for the piece does; a
 * chart counts for a piece where it prints what sizes it (LISTING_CHART_NEEDS), read by its own size column (its labels all
 * read, each row its own). True where every such chart puts her past its rows (above or below) for a piece; false where any
 * sizes her, or none counts.
 */
function _gcPastListingChart({ garment, listingCharts, measurements, braSize }) {
  const usable = (listingCharts || []).filter((e) => e && e.storeGuide !== true && e.chart && e.chart.ok === true
    && Array.isArray(e.chart.rows) && e.chart.rows.length >= 2);
  if (!usable.length) return false;
  const tabbed = usable.some((e) => _gcNamesAGarment(_gcSectionText(e)));
  const pieces = garment === 'swim_set' ? ['swim_top', 'swim_bottom'] : [garment];
  for (const piece of pieces) {
    const own = LISTING_CHART_GARMENT_WORDS[piece];
    const needs = LISTING_CHART_NEEDS[piece] || [];
    const answers = usable.filter((e) => (!tabbed || (own && own.test(_gcSectionText(e)))) && needs.length
      && needs.every((m) => (e.chart.measurements || []).includes(m))).map((e) => {
      const read = e.chart;
      let col = null;
      for (let c = 0; c < (read.rows[0].labels || []).length && !col; c += 1) {
        const reads = read.rows.map((row) => _gcLabels.readGarmentSizeLabel(row.labels[c] || '', piece));
        const keys = reads.map(exactSizeKey);
        if (keys.every(Boolean) && new Set(keys).size === keys.length) col = { c, system: listingLabelSystem(reads) };
      }
      if (!col || !col.system || col.system === 'one_size') return null;
      const unit = read.unit === 'cm' ? 'cm' : 'in';
      const rows = read.rows.map((row) => {
        const out = { labels: { [col.system]: row.labels[col.c] } };
        ['waist', 'hips', 'bust', 'underbust'].forEach((m) => { if (row[`${m}_${unit}`]) out[`${m}_${unit}`] = row[`${m}_${unit}`].slice(); });
        out.point = ['waist', 'hips', 'bust'].every((m) => !out[`${m}_${unit}`] || out[`${m}_${unit}`][0] === out[`${m}_${unit}`][1]);
        return out;
      });
      const chart = { chart_id: 'listing', brand_id: null, names: [], garment: piece, garments: [piece], line: 'listing',
        measurements: read.measurements.slice(), units_printed: [unit], label_systems: [col.system], rows,
        listing_chart: true, sources: [{ kind: 'listing_page' }], answer_keys: [], state: 'listing' };
      return _gcEngine.sizeForBody({ garment: piece, measurements, braSize, chart, labelSystem: col.system });
    }).filter(Boolean);
    if (answers.length && answers.every((a) => !a.ok && a.refusal === 'outside_chart' && a.reason === 'past_the_chart')) return true;
  }
  return false;
}

/** Two charts of one size guide's section printing the same sizes (its inch tab and its centimeter tab): one chart. */
function _gcMergeUnits(a, b) {
  const la = a.rows.map((r) => Object.values(r.labels)[0]).join('|');
  const lb = b.rows.map((r) => Object.values(r.labels)[0]).join('|');
  if (la !== lb || a.units_printed[0] === b.units_printed[0]) return null;
  const rows = a.rows.map((r, i) => ({ ...b.rows[i], ...r, point: r.point && b.rows[i].point }));
  const merged = { ...a, units_printed: [...a.units_printed, ...b.units_printed], measurements: a.measurements.filter((m) => b.measurements.includes(m)), rows };
  // Phase 530: one tab printing its unit makes the chart's unit printed.
  if (!(a.unit_inferred === true && b.unit_inferred === true)) delete merged.unit_inferred;
  // Phase 540: either tab a store's own guide, the chart is.
  if (a.store_guide === true || b.store_guide === true) merged.store_guide = true;
  return merged;
}

/**
 * The listing's own chart for this piece, of the charts read off its page, or none (with why). A chart in a guide of tabs
 * is read only from the tab named for this garment (never a bras or bralettes tab); the charts left that agree are one;
 * where they disagree, the one the store marks as this listing's (its tab open, `active`) or the one whose tab names this
 * garment; else none: two charts that disagree are never guessed between (the bra reader's rule, listingSizeChart.js
 * chooseListingChart()).
 */
function chooseListingGarmentChart(entries, garment, sizes, opts = {}) {
  const considered = [];
  const own = LISTING_CHART_GARMENT_WORDS[garment];
  const kept = [];
  // A page whose charts are a guide of tabs (any of them named for a garment): only a tab named for this one is read.
  const tabbed = (entries || []).some((entry) => _gcNamesAGarment(_gcSectionText(entry)));
  (entries || []).forEach((entry, i) => {
    const section = _gcSectionText(entry);
    const namesThis = !!(own && own.test(section));
    if (tabbed && !namesThis) { considered.push({ index: i, why: 'tab_not_this_garment' }); return; }
    // Phase 538 (fix 2): a table printing a letter run, then a plus run (1X up), is two charts, as the records keep them.
    const runs = _gcSplitPlusRun(entry);
    runs.forEach((part, r) => {
      // Each run is held to the listing's sizes in that run (its letters; its plus sizes), so between them every size
      // the listing sells is still printed (the coordinator's answer on A).
      const own = runs.length > 1 ? sizes.filter((s) => (s.kind === 'plus') === (r === 1)) : sizes;
      const built = own.length ? listingGarmentChart(part, garment, own, opts.brandId || null) : { chart: null, why: 'not_the_listings_sizes' };
      considered.push({ index: i, why: built.why, ...(runs.length > 1 ? { run: r === 0 ? 'letter' : 'plus' } : {}) });
      if (built.chart) kept.push({ chart: built.chart, section, namesThis, active: entry.active === true, index: i, ...(runs.length > 1 ? { runOf: i } : {}) });
    });
  });
  // One section's charts in two units are one chart.
  const merging = [];
  kept.forEach((k) => {
    const same = merging.find((x) => x.section === k.section && x.section);
    const merged = same ? _gcMergeUnits(same.chart, k.chart) : null;
    if (merged) { same.chart = merged; same.active = same.active || k.active; return; }
    merging.push({ ...k });
  });
  // Phase 540 (C2): a short chart is read only where no chart on the page prints every size the listing sells (Amazon's
  // iPhone one-piece: a three-row excerpt beside the full table, whose letter and plus runs answer, Phase 538).
  const full = merging.filter((x) => x.chart.short_chart !== true);
  const charts = full.length ? full : merging;
  if (full.length && full.length < merging.length) merging.filter((x) => x.chart.short_chart === true).forEach((x) => considered.push({ index: x.index, why: 'short_beside_a_full_chart' }));
  if (!charts.length) return { chart: null, why: kept.length ? 'none' : 'no_chart_for_this_listing', considered };
  if (charts.length === 1) return { chart: charts[0].chart, why: 'one', considered };
  const answerFor = opts.answerFor;
  if (typeof answerFor === 'function') {
    const answers = charts.map((x) => answerFor(x.chart));
    if (answers.every((a) => a && answers[0] && a.ok === answers[0].ok && a.size === answers[0].size)) return { chart: charts[0].chart, why: 'agree', considered };
    // Phase 538 (fix 2): the two runs of one table: the run she is on answers where the other puts her past its end (the
    // misses run for a body below the plus run's first size). Two runs giving two sizes are never guessed between.
    if (charts.length === 2 && charts[0].runOf != null && charts[0].runOf === charts[1].runOf) {
      const on = answers.map((a, k) => (a && a.ok ? k : -1)).filter((k) => k !== -1);
      const off = answers.filter((a) => a && !a.ok && a.reason === 'past_the_chart').length;
      if (on.length === 1 && off === 1) return { chart: charts[on[0]].chart, why: 'run_she_is_on', considered };
    }
  }
  const active = charts.filter((x) => x.active);
  if (active.length === 1) return { chart: active[0].chart, why: 'active', considered };
  const named = charts.filter((x) => x.namesThis);
  if (named.length === 1) return { chart: named[0].chart, why: 'names_this_garment', considered };
  return { chart: null, why: 'listing_charts_differ', considered };
}

// A name as the page and the charts print it, compared loosely ("b.tempt'd", "B Tempt'd").
const _gcNameKey = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The first of a chart's own names that one of these names prints, as the chart prints it. */
function _gcNamesPrint(chartNames, names) {
  const wanted = new Set((names || []).map(_gcNameKey).filter(Boolean));
  return (chartNames || []).find((n) => wanted.has(_gcNameKey(n))) || null;
}

/* ---------- the brand the listing reaches (SU-9) ---------- */

/**
 * The listing's brand for the swim and underwear card: the store's own declared brand, then each name the page gives (its brand field, its
 * title's start) on the bra records and the apparel-only ones (src/brandMatcher.js apparelBrandEntries()); a record
 * with no chart for swim or underwear gives way to a chart whose own names print the name (b.tempt'd on Wacoal's);
 * else a chart's own names (Jezebel, No Boundaries); then its host; then its title. Matching functions are passed in,
 * so this stays pure.
 *
 * @returns {{id:string, name:string, via:string}|null}
 */
function garmentBrandFor({ brands, charts, host, storeBrandId = null, names = [], title = null, match, chartless = [] }) {
  // Phase 543: the brands' own possessives (brands.json `possessive`), for the card's lines.
  const K = _gcNode ? require('./sizingConstants') : (typeof SIZING_CONSTANTS !== 'undefined' ? SIZING_CONSTANTS : null);
  if (K && typeof K.registerBrandPossessives === 'function') K.registerBrandPossessives(brands);
  // Phase 535: a brand in `chartless` joins with no chart on file, marked so (garmentCardBrandFor()).
  const charted = (id) => (charts || []).some((c) => c.brand_id === id);
  const hasChart = (id) => charted(id) || chartless.includes(id);
  const named = (entry, via) => ({ id: entry.id, name: entry.display_name, via, ...(charted(entry.id) ? {} : { chartless: true }) });
  // The store's own declared brand first (its adapter's or its per-host config's), as on the bra card.
  if (storeBrandId) {
    const own = (brands || []).find((b) => b.id === storeBrandId);
    if (own && hasChart(own.id)) return named(own, 'store');
  }
  // The page's own brand names before its host (found live, 2026-11-20): a store that sells several labels
  // (lablanca.com sells Sunshine 79) names each product's own; on a store of one label they name the same brand.
  for (const n of names.filter(Boolean)) {
    const hit = match.byName(brands, n);
    if (hit && hasChart(hit.brand.id)) return named(hit.brand, 'name');
    const chartHit = match.chartByName(charts, n);
    if (chartHit) {
      const entry = (brands || []).find((b) => b.id === chartHit.brandId);
      // The 1.1.0 audit (F3.4): the card names the label she is shopping (No Boundaries, Jezebel, b.tempt'd, PINK) as the
      // chart prints it, not the record that owns the chart.
      const chart = (charts || []).find((c) => c.chart_id === chartHit.chartId);
      const printedName = (chart && _gcNamesPrint(chart.names, [n])) || null;
      if (entry) return { id: entry.id, name: printedName || entry.display_name, via: 'chart name' };
    }
  }
  if (host) {
    const byHost = (brands || []).find((b) => Array.isArray(b.hosts) && b.hosts.includes(host));
    if (byHost && hasChart(byHost.id)) return named(byHost, 'host');
  }
  if (title) {
    const hit = match.byTitle(brands, title);
    if (hit && hasChart(hit.brand.id)) return named(hit.brand, 'title');
  }
  return null;
}

/**
 * Phase 535: the card's brand. garmentBrandFor() first, as before (a brand with a swim or underwear chart on file); where it
 * finds none, a brand that sells its swim tops in its bra sizes (GARMENT_BAND_CUP_PICKER_BRANDS: Freya, on freyalingerie.com,
 * has no swim chart) by the same steps, marked `chartless`. The card reads a chartless brand only for a swim top sold in a
 * band picker and a cup picker; everywhere else it is no brand, as before.
 */
function garmentCardBrandFor(args) {
  return garmentBrandFor(args) || garmentBrandFor({ ...args, chartless: GARMENT_BAND_CUP_PICKER_BRANDS });
}

/* ---------- the card ---------- */

function _gcRefusal(gate, garment) {
  const refused = gate && gate.refused;
  const reason = refused ? refused.reason : null;
  const g = (refused && refused.garment) || garment;
  const swim = g ? g !== 'underwear' : !(gate && gate.domain === 'underwear');
  if (reason === 'girls' && GARMENT_WORDS[g]) {
    return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeGirls,
      line: _gcFill(GARMENT_CARD_WORDS.girls, { garment: GARMENT_WORDS[g], what: g === 'underwear' ? 'underwear' : 'swimwear' }) };
  }
  if (reason === 'girls' && swim) return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeGirls, line: GARMENT_CARD_PENDING_WORDS.girlsSwimwear };
  if (reason === 'juniors') return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeJuniors, line: GARMENT_CARD_WORDS.juniors };
  if (reason === 'kind_unknown') return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeNotSized, line: GARMENT_CARD_WORDS.kindUnknown };
  if (NOT_SIZED_KINDS[reason]) {
    const [This, kind, kinds] = NOT_SIZED_KINDS[reason];
    return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeNotSized, line: _gcFill(GARMENT_CARD_WORDS.notSized, { This, kind, kinds }) };
  }
  if (reason === 'girls') return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeGirls, line: _gcFill(GARMENT_CARD_WORDS.girls, { garment: 'underwear', what: 'underwear' }) };
  if (NOT_SIZED_FOR[reason]) {
    const what = `${NOT_SIZED_FOR[reason]} ${swim ? 'swimwear' : 'underwear'}`;
    return { kind: 'refused', reason, badge: GARMENT_CARD_WORDS.badgeNotSized, line: _gcFill(GARMENT_CARD_WORDS.notSized, { This: 'This is', kind: what, kinds: what }) };
  }
  return { kind: 'refused', reason: reason || 'refused', badge: GARMENT_CARD_WORDS.badgeNotSized, line: GARMENT_CARD_WORDS.kindUnknown };
}

/** The reason under the badge and the "Why", for one engine answer on one chart (or the usual conversion). */
function _gcExplain(a, ctx) {
  const W = GARMENT_CARD_WORDS;
  const { brandName, brandPossessive, measurements, unit, label, betweenLabels } = ctx;
  const m = a.decidedBy;
  const value = m && measurements ? (unit === 'cm' && measurements[`${m}Cm`] != null ? measurements[`${m}Cm`] : measurements[m]) : null;
  const n = _gcAmount(value, unit);
  const hips = m === 'hips';
  const chartReason = (measurement) => {
    if (ctx.listingChart) return W.reasonListingChart;
    const full = _gcFill(W.reasonChart, { Brand: brandPossessive, measurement });
    return _gcWords(full) <= 6 ? full : _gcFill(W.reasonChartPlain, { measurement });
  };
  const measurementWord = m === 'bra_size' ? 'bra size' : m;
  const [a1, b1] = betweenLabels || (a.between ? a.between.sizes : []);
  const why = [];
  let reason;
  // Phase 532: a set sized by the usual conversion is ruled 'set_larger' (its pieces' larger size), its evidence the usual
  // conversion: its reason is the usual conversion's, never the brand's chart (it said "Relleciga's chart, by your bust").
  if (a.rule === 'usual_conversion' || a.evidence === 'usual_conversion') {
    if (!brandName) return { reason: W.reasonUsual, why: [GARMENT_CARD_PENDING_WORDS.whyUsualNoBrand] };
    if (ctx.itemChartTied) return { reason: W.reasonUsual, why: [_gcFill(GARMENT_CARD_PENDING_WORDS.whyUsualNoItemChart, { BrandName: brandName })] };
    return { reason: W.reasonUsual, why: [_gcFill(W.whyUsual, { BrandName: brandName })] };
  }
  if (a.rule === 'one_size') return { reason: W.reasonOneSize, why: [W.whyOneSize] };
  if (a.rule === 'sister_size') {
    return { reason: W.reasonSister, why: [_gcFill(W.whySister, { Brand: brandPossessive, bra: ctx.braSize, sister: a.sister, size: label })] };
  }
  if (a.nearMiss) {
    const full = _gcFill(W.reasonNearMiss, { Brand: brandPossessive });
    reason = _gcWords(full) <= 6 ? full : W.reasonNearMissPlain;
    const above = a.nearMiss.side === 'above';
    const t = hips ? (above ? W.whyNearMissAboveHips : W.whyNearMissBelowHips) : (above ? W.whyNearMissAbove : W.whyNearMissBelow);
    why.push(_gcFill(t, { Brand: brandPossessive, measurement: m, n, d: _gcAmount(_gcInHerUnit(a.nearMiss.distance, a.unit || unit, unit), unit), size: label }));
    return { reason, why };
  }
  if (a.rule === 'largest') why.push(_gcFill(hips ? W.whyOnePieceHips : W.whyOnePiece, { measurement: measurementWord, size: label }));
  if (a.between && a1 && b1) {
    const picked = a.between.pickedBy;
    const advice = picked === 'brand_advice' ? (ctx.adviceSmaller ? 'smaller' : 'larger') : null;
    if (advice) {
      reason = _gcFill(advice === 'smaller' ? W.reasonSmaller : W.reasonLarger, { a: a1, b: b1 });
      why.push(_gcFill(hips ? W.whyBetweenHips : W.whyBetween, { Brand: brandPossessive, measurement: m, n, a: a1, b: b1 }));
      why.push(_gcFill(advice === 'smaller' ? W.whyAdviceSmaller : W.whyAdviceLarger, { BrandName: brandName, x: label }));
    } else if (picked === 'nearer') {
      reason = _gcFill(W.reasonNearer, { a: a1, b: b1, x: label });
      why.push(_gcFill(hips ? W.whyNearerHips : W.whyNearer, { Brand: brandPossessive, measurement: m, n, a: a1, b: b1, x: label }));
    } else {
      reason = _gcFill(W.reasonLarger, { a: a1, b: b1 });
      const halfway = /half/.test(a.between.why || '') || (picked === 'larger' && /^(gap|between_points)$/.test(a.between.why || ''));
      const t = halfway ? (hips ? W.whyHalfwayHips : W.whyHalfway) : (hips ? W.whyBothHips : W.whyBoth);
      why.push(_gcFill(t, { Brand: brandPossessive, measurement: m, n, a: a1, b: b1 }));
    }
    return { reason, why };
  }
  reason = chartReason(measurementWord);
  if (a.rule !== 'largest') {
    if (m === 'bra_size') why.push(_gcFill(W.whyBraListed, { Brand: brandPossessive, bra: ctx.braSize, size: label }));
    else if (m === 'hips') why.push(_gcFill(W.whyRowHips, { Brand: brandPossessive, n, size: label }));
    else if (m === 'bust') why.push(_gcFill(W.whyRowBust, { Brand: brandPossessive, n, size: label }));
    else if (m === 'waist') why.push(_gcFill(W.whyRowWaist, { Brand: brandPossessive, n, size: label }));
  }
  return { reason, why };
}

/** The rating the card shows: the ceiling, Best Match only with her size in stock (Strong Match without), and caps. */
function _gcBadge(ceiling, inStock, ...caps) {
  let r = _gcLower(ceiling, ...caps);
  if (r === 'Best Match' && inStock !== true) r = 'Strong Match';
  return { text: r, cls: GARMENT_CARD_BADGE_CLASS[r] };
}

/** One piece: its chart, its engine answer, its label on the listing, its stock. */
/**
 * Phase 538 (the store sweep's Stage 2b, fix 2; the coordinator's rule, 2026-12-01): a brand that sizes its swim tops by
 * bra size, whose charts on file for the swim top print a bra size on their rows and her bra size on none, is never
 * answered at Strong Match or above: her size comes from her measurements, Good Match at most. Cupshe's bikini top at
 * Amazon: its listing's chart printed letters by bust, Cupshe's own charts a bra size on every row and 32DDD on none, and
 * the card said Medium, Strong Match. True only where at least one such chart is on file and none lists her size (read in
 * each chart's own cup ladder).
 */
const _gcLadder = _gcNode ? require('./cupLadder') : (typeof resolveCupLadder === 'function' ? { resolveCupLadder, toBrandCup } : null);
function _gcBraSizeUnlisted(charts, brandId, garment, braSize) {
  if (garment !== 'swim_top' || !brandId || typeof braSize !== 'string') return false;
  const her = /^(\d{2})([A-Z]+)$/i.exec(braSize.replace(/\s+/g, ''));
  if (!her) return false;
  const printing = (charts || []).filter((c) => c && c.brand_id === brandId
    && ([].concat(c.garments || c.garment || [])).includes(garment)
    && (c.rows || []).some((row) => Array.isArray(row.bra_sizes) && row.bra_sizes.length));
  if (!printing.length) return false;
  const norm = (s) => String(s).toUpperCase().replace(/[\s()]/g, '');
  return !printing.some((c) => {
    let theirs = her[2].toUpperCase();
    if (_gcLadder && c.cup_ladder) {
      try { theirs = _gcLadder.toBrandCup(theirs, _gcLadder.resolveCupLadder({ cup_ladder: c.cup_ladder })).cup || theirs; } catch (err) { /* as printed */ }
    }
    const label = `${her[1]}${theirs}`;
    return c.rows.some((row) => (row.bra_sizes || []).some((s) => norm(s) === label));
  });
}

function _gcPiece(args) {
  const out = _gcPieceSized(args);
  if (out && out.answer && out.answer.ok && _gcBraSizeUnlisted(args.charts, args.brand && args.brand.id, args.garment, args.braSize)) {
    return { ...out, cap: _gcLower(out.cap || 'Best Match', 'Good Match'), braSizeUnlisted: true };
  }
  return out;
}

function _gcPieceSized({ piece, garment, brand, charts, measurements, braSize, pageNames, listingCharts = null }) {
  const sizes = piece.sizes || [];
  const system = listingLabelSystem(sizes);
  const engineOpts = { garment, measurements, braSize, labelSystem: system === 'one_size' ? undefined : (system || 'letter') };
  const systemFor = (c) => {
    // Plus letters (1X to 6X) are printed in a letter chart's own run; a chart that doesn't print the plus system is asked in letters.
    if (c && system === 'plus' && !(c.label_systems || []).includes('plus') && (c.label_systems || []).includes('letter')
      && sizes.every((s) => s.kind !== 'plus' || s.letter)) return 'letter';
    return engineOpts.labelSystem;
  };
  if (system === 'one_size') {
    const a = _gcEngine.sizeForBody({ ...engineOpts, chart: null, oneSize: sizes[0].label });
    return { answer: a, label: sizes[0], rule: 'one_size', cap: null, matchWhy: [], chart: null };
  }
  let chart = null;
  let chose = { why: 'no_brand' };
  if (brand) {
    const herCup = typeof braSize === 'string' ? (/^\d{2}([A-Z]+)$/i.exec(braSize) || [])[1] : null;
    chose = chooseGarmentChart(charts, brand.id, garment, sizes, (c) => _gcEngine.sizeForBody({ ...engineOpts, chart: c, labelSystem: systemFor(c) }), herCup, pageNames);
    chart = chose.chart;
  }
  const braCup = typeof braSize === 'string' ? (/^\d{2}([A-Z]+)$/i.exec(braSize) || [])[1] : null;
  const itemChartTied = GARMENT_ITEM_CHART_WHYS.includes(chose.why);
  const finish = (c, a, possessive, extra = {}, pool = sizes) => {
    if (!a.ok) return { answer: a, chart: c, chose, itemChartTied, ...extra };
    const matched = matchToListing(a, pool, garment, { braCup, brandPossessive: possessive });
    return { answer: a, chart: c, chose, itemChartTied, ...matched, label: matched.size || null, ...extra };
  };
  // The 1.1.0 audit (F4.1): with no chart of the brand, a listing sold in bare numbers is in numbers nobody on file says
  // are US ones (Agent Provocateur's own 1 to 6, a UK 8 to 18): the usual conversion's US numbers are never matched to
  // them digit for digit. Only labels that say so themselves ("US4") are read as US sizes.
  // Phase 534 (the review of PRE_FINAL_BUILD.md, Part 5, C2): and a chart recorded in the brand's own numbers
  // (own_numbers: Aubade's French 1 to 7, Naturana's EU 34 to 60, Nike's training 26 to 42, Maison Lejaby's 1 to 6) is
  // never matched to a listing's US numbers ("US 2" is not Aubade's French 2): no size, the same refusal and Why.
  const numbered = sizes.filter((s) => s.kind === 'numeric' || s.kind === 'dress' || s.kind === 'dress_cup');
  const numbersNotOurs = (system === 'numeric' || system === 'dress') && numbered.length > 0
    && (chart ? (chart.own_numbers === true && numbered.some((s) => s.us === true)) : !numbered.every((s) => s.us === true));
  const recorded = numbersNotOurs
    ? { answer: { ok: false, refusal: 'cannot_answer', reason: 'numbers_not_confirmed' }, chart: null, chose, itemChartTied: chose.why === 'tied_product_charts' }
    : finish(chart, chart ? _gcEngine.sizeForBody({ ...engineOpts, chart, labelSystem: systemFor(chart) })
      : _gcEngine.sizeForBody({ ...engineOpts, chart: null, consensusCharts: charts }), _gcPossessive(brand && brand.name));
  // Phase 523 (UX-7, A; Dan's decision of 2026-11-26): the listing's own chart, read off its page with no click, sizes
  // this piece through the same engine as a recorded chart, her size on it Strong Match whether or not the brand is
  // recorded (the coordinator's answer on A, 2026-11-26, "as bras do"). Where a recorded chart of the brand gives her
  // another size, the listing's wins and the disagreement is kept (`listingChart.disagrees`); where they agree, it is noted.
  if (!listingCharts || !listingCharts.length) return recorded;
  // Phase 538 (fix 2): a listing chart that is a table's plus run alone is asked in plus letters, the listing's own.
  const listingSystemFor = (c) => (c && (c.label_systems || []).length === 1 && c.label_systems[0] === 'plus'
    && sizes.some((s) => s.kind === 'plus') ? 'plus' : systemFor(c));
  const fromListing = chooseListingGarmentChart(listingCharts, garment, sizes, { brandId: brand ? brand.id : null,
    answerFor: (c) => _gcEngine.sizeForBody({ ...engineOpts, chart: c, labelSystem: listingSystemFor(c) }) });
  if (!fromListing.chart) return { ...recorded, listingChart: { read: false, why: fromListing.why } };
  // Phase 540 (the review's B2): the brand's recorded chart capped at Good Match by a conflict (`conflict_pending`) or by an
  // answer key that disagreed (528.6, the keys' `wrong`, as bodySizing.js ratingGateFor() counts them) caps the listing's
  // chart too (SKIMS's underwear, Sea Level's one-piece). A recorded chart capped only by its inferred unit doesn't: a
  // listing's chart printing its unit stands at Strong Match.
  const recordCapped = chart && (chart.state === 'conflict_pending'
    || (chart.answer_keys || []).some((k) => k && k.source && Number(k.bodies) > 0 && Number(k.wrong) > 0));
  const lc = recordCapped ? { ...fromListing.chart, record_capped: chart.chart_id } : fromListing.chart;
  const la = _gcEngine.sizeForBody({ ...engineOpts, chart: lc, labelSystem: listingSystemFor(lc) });
  // Phase 540 (C2; the coordinator's rule, 2026-12-02): a short chart never names a size it doesn't reach: the card's size,
  // its stock substitute and the closest size it names come from the listing's sizes the chart prints (`sizes` replaces the
  // listing's own for this piece, garmentCardAnswer()).
  const reached = lc.short_chart === true ? sizes.filter((s) => (lc.reach || []).includes(s.label)) : null;
  const inReach = (x) => (reached ? { ...x, sizes: reached } : x);
  // Past the listing's chart with no brand to name, its Why has no words (512.3's line names the brand): not used. A short
  // chart's card is then today's, from the sizes the chart reaches.
  if (!la.ok && la.reason === 'past_the_chart' && !(brand && brand.name)) {
    const fallback = reached && recorded.answer && recorded.answer.ok
      ? finish(recorded.chart, recorded.answer, _gcPossessive(brand && brand.name), {}, reached) : recorded;
    return inReach({ ...fallback, listingChart: { read: false, why: 'past_chart_no_brand' } });
  }
  const viaListing = finish(lc, la, GARMENT_CARD_LISTING_POSSESSIVE, { fromListing: true }, reached || sizes);
  if (!chart) return inReach({ ...viaListing, listingChart: { read: true, why: fromListing.why } });
  const sizeOf = (x) => (x.answer.ok ? (x.refusal || (x.label ? x.label.label : x.answer.size)) : `refused:${x.answer.reason || x.answer.refusal}`);
  if (sizeOf(recorded) === sizeOf(viaListing)) return inReach({ ...viaListing, listingChart: { read: true, agrees: chart.chart_id, why: fromListing.why } });
  return inReach({ ...viaListing, listingChart: { read: true, why: fromListing.why, disagrees: { chartId: chart.chart_id, recorded: sizeOf(recorded), listing: sizeOf(viaListing) } } });
}

/** The stock line for a size, and a substitute one size away where it is sold out (the plan's stock rule). */
function _gcStock(pieceResult, sizes) {
  const W = GARMENT_CARD_WORDS;
  const s = pieceResult.label;
  if (s.inStock === true) return { line: W.stockIn, cls: 'availGood', icon: '✓', size: s };
  if (s.inStock !== false) return { line: null, cls: null, icon: '', size: s };
  // Sold out: one size away at most, in stock: the other of two sizes she was between first, else the next larger, else smaller.
  // The same line as hers: a plain size's substitute is a plain size, a cup line's the same cup line (the 1.1.0 audit, F2.2).
  const pool = sizes.filter((x) => !x.length === !s.length && _gcLineOf(x) === _gcLineOf(s));
  const rank = (x) => _gcRank(sizeKeys(x));
  const ordered = pool.filter((x) => rank(x) != null).sort((a, b) => rank(a) - rank(b));
  const i = ordered.findIndex((x) => x.label === s.label);
  const larger = i >= 0 ? ordered[i + 1] : null;
  const smaller = i > 0 ? ordered[i - 1] : null;
  const other = pieceResult.otherLabel ? ordered.find((x) => x.label === pieceResult.otherLabel) : null;
  const pick = [other, larger, smaller].find((x) => x && x.inStock === true);
  if (pick) {
    return { line: W.stockIn, cls: 'availGood', icon: '✓', size: pick, substitute: rank(pick) > rank(s) ? 'larger' : 'smaller' };
  }
  const inStock = ordered.filter((x) => x.inStock === true);
  const closest = inStock.sort((a, b) => Math.abs(rank(a) - rank(s)) - Math.abs(rank(b) - rank(s)))[0];
  return { line: W.stockNotHere, cls: 'availBad', icon: '✕', size: s, struck: true,
    note: closest ? _gcFill(W.closestInStock, { size: closest.label }) : null, closest: closest ? closest.label : null };
}

/**
 * The card for a swim or underwear listing.
 *
 * @param {object} input
 * @param {object} input.gate - pageGateAnswer() with the flag on
 * @param {object} input.read - garmentSizeRead()
 * @param {{id:string, name:string}|null} input.brand - garmentBrandFor()
 * @param {object[]} input.charts - the swim and underwear charts on file
 * @param {object} input.measurements - her saved measurements
 * @param {string|null} input.braSize - her bra size (src/fitEngine.js calculateSize().label)
 * @param {function(string):object|null} [input.braAtBrand] - Phase 535: her bra size at a brand (garmentBrandBraSize()),
 *   asked only for a swim top sold in a band picker and a cup picker
 * @returns {object} the card's model (see the README of RULEBOOK 512.3): kind 'refused' | 'unread' | 'ask' | 'size' |
 *   'set' | 'notOnChart' | 'notConfirmed' | 'notMade', with what each shows
 */
/**
 * Phase 531 (the store sweep's Stage 2a, its cause 9; the coordinator's answer 4 at ANSWERS_526_STAGE1.md): the card's
 * answer as one key, so a chart that appears after the card read the page redraws the card only where it gives a
 * different answer (popup.js renderGarmentCard()): the answer is what it sizes her (the kind of card, each size and its
 * badge, a size it says isn't made or the closest it names, what it asks for), not the words of its Why or the chart it
 * names: Calvin Klein's guide brings the listing's own chart, which agrees with Calvin Klein's on file, and only the
 * Why's source moves ("Calvin Klein's L and XL" to "this listing's L and XL"); Pact's and SKIMS's bring another
 * garment's chart (`listingChart.read` false). Neither card is redrawn (the coordinator's answer 4: the card changes
 * only if the chart gives a different answer).
 *
 * @param {object} model - garmentCardAnswer()'s answer
 * @returns {string}
 */
function garmentAnswerKey(model) {
  const face = (m) => (m == null ? null : {
    kind: m.kind || null,
    size: m.size == null ? null : m.size,
    badge: m.badge && m.badge.text ? m.badge.text : null,
    struck: !!m.struck,
    refusal: m.refusal || (m.kind === 'refused' ? m.reason || null : null),
    closest: m.closest == null ? null : m.closest,
    missing: Array.isArray(m.missing) ? m.missing.slice() : null,
    pieces: Array.isArray(m.pieces) ? m.pieces.map((p) => ({ piece: p.piece, size: p.size == null ? null : p.size, badge: p.badge && p.badge.text ? p.badge.text : null })) : null,
    measured: m.measured ? face(m.measured) : null,
  });
  return JSON.stringify(face(model));
}

function garmentCardAnswer({ gate, read, brand, charts, measurements, braSize, pageNames, listingCharts = null, braAtBrand = null }) {
  const W = GARMENT_CARD_WORDS;
  // Phase 535: a brand joined with no chart on file (garmentCardBrandFor()) is read only for a swim top sold in a band
  // picker and a cup picker; everywhere else the card has no brand, as before.
  const pickerBrand = brand && brand.chartless ? brand : null;
  if (pickerBrand) brand = null;
  if (gate && gate.refused) return _gcRefusal(gate, gate.garment);
  if (!read || read.read !== true) {
    // The 1.1.0 audit's words (N8, F7.4, Dan 2026-11-23): under "Couldn't read this listing's sizes. Here is your Measured
    // Size.", her size for that piece at that brand as the site and the API give it with no listing (Strong Match at most,
    // 515.2), or with no brand her Measured Size for the piece (Fair Match); where the piece needs her hips, the ask.
    const g = (read && read.garment) || (gate && gate.garment);
    // Phase 528 (Dan's decision 1 of 2026-11-28, RULEBOOK 528.2): on a listing whose sizes couldn't be read, her size at the
    // brand stays Good Match at most, though the brand's own chart gives Strong Match with no listing (the site, the API,
    // My sizes): the same size, the same words.
    const measured = GARMENT_WORDS[g] ? _gcCapGood(_gcNoListing({ garment: g, brand, charts, measurements, braSize, keepBrandRefusal: true })) : null;
    // Phase 538 (fix 4): past the brand's chart, Dan's line in place of N8's note, and no size under it.
    if (measured && measured.kind === 'pastBrandChart') return { kind: 'unread', reason: read && read.reason, note: measured.note };
    // Phase 540 (C4, Calvin Klein's swim): the brand's own chart read off this listing's page, on the brand's own store (not
    // a multi-brand store's guide), placing her past its rows: the same line, no size (538.4; the coordinator's rule, a card
    // never names a size the listing's chart doesn't reach).
    if (measured && brand && brand.name && GARMENT_WORDS[g] && _gcPastListingChart({ garment: g, listingCharts, measurements, braSize })) {
      return { kind: 'unread', reason: read && read.reason, note: _gcFill(W.noteUnreadPastChart, { Brand: _gcPossessive(brand.name) }) };
    }
    return { kind: 'unread', reason: read && read.reason, ...(measured ? { measured } : {}) };
  }
  const garment = read.garment;
  const unit = measurements && measurements.unit === 'cm' ? 'cm' : 'in';
  const brandName = brand ? brand.name : null;
  const brandPossessive = _gcPossessive(brandName);
  const ctxBase = { brandName, brandPossessive, measurements, unit, braSize };
  const pieces = read.pieces || [];

  // A set with a picker for each piece (or linked separates): each piece on its own (512.4).
  const named = ['top', 'bottom'].map((k) => pieces.find((p) => p.piece === k)).filter(Boolean);
  if (pieces.length > 1 && named.length === 2) {
    const results = named.map((p) => ({ piece: p.piece, sizes: p.sizes, ..._gcPiece({ piece: p, garment: p.piece === 'top' ? 'swim_top' : 'swim_bottom', brand, charts, measurements, braSize, pageNames }) }));
    const missing = [...new Set(results.filter((r) => r.answer && r.answer.refusal === 'missing_measurement').flatMap((r) => r.answer.missing))];
    if (missing.length) return { kind: 'ask', missing };
    const bad = results.find((r) => !r.answer.ok || r.refusal);
    if (bad) {
      const card = _gcSinglePieceCard(bad, { ...ctxBase, garment: bad.piece === 'top' ? 'swim_top' : 'swim_bottom' });
      const prefix = bad.piece === 'top' ? GARMENT_CARD_PENDING_WORDS.pieceTop : GARMENT_CARD_PENDING_WORDS.pieceBottom;
      // The 1.1.0 audit's words (N24, F4.13, Dan 2026-11-23): 512.4's "Top: " and "Bottom: " before each of the piece's lines.
      const lineName = bad.piece === 'top' ? `${W.top}: ` : `${W.bottom}: `;
      return { ...card, piece: bad.piece, why: (card.why || []).map((l, i) => (i === 0 ? `${prefix}${l}` : l)),
        ...(card.stock && card.stock.line ? { stock: { ...card.stock, line: `${lineName}${card.stock.line}` } } : {}),
        ...(card.note ? { note: `${lineName}${card.note}` } : {}) };
    }
    const shown = results.map((r) => {
      const stock = _gcStock(r, r.sizes);
      const badge = _gcBadge(r.answer.ratingCeiling, stock.size.inStock, r.cap, stock.substitute ? 'Good Match' : null);
      return { piece: r.piece, label: stock.size.label, chartSize: r.answer.size, stock, badge, decidedBy: r.answer.decidedBy, explain: _gcExplain(r.answer, { ...ctxBase, label: r.label.label, adviceSmaller: _gcAdviceSmaller(r.chart) }) };
    });
    const lowest = _gcLower(...shown.map((s) => s.badge.text));
    const [top, bottom] = shown;
    const usual = results.every((x) => x.answer.rule === 'usual_conversion');
    const fromCharts = results.every((x) => x.answer.rule !== 'usual_conversion');
    // Phase 518 (the 1.1.0 audit, F9.3): a set with one piece on the brand's chart and one from the usual conversion credits
    // neither to the other (N16, "1.1.0 audit fixes: words": which piece is from standard sizing).
    const setLine = fromCharts ? W.whySetPieces : (results[0].answer.rule === 'usual_conversion' ? W.whySetTopStandard : W.whySetBottomStandard);
    const why = usual ? [brandName ? _gcFill(W.whyUsual, { BrandName: brandName }) : GARMENT_CARD_PENDING_WORDS.whyUsualNoBrand]
      : [_gcFill(setLine, { top: top.label, topBy: top.decidedBy === 'bra_size' ? 'bra size' : top.decidedBy, bottom: bottom.label, bottomBy: bottom.decidedBy === 'bra_size' ? 'bra size' : bottom.decidedBy, Brand: brandPossessive })];
    shown.forEach((s) => { if (s.explain.why.some((l) => /says to pick/.test(l))) why.push(...s.explain.why); });
    const reasonSet = usual ? W.reasonUsual : W.reasonSetPieces;
    return {
      kind: 'set', garment: 'swim_set', subLabel: W.recommendedSizes, whyLabel: W.whyLabelSet,
      pieces: shown.map((s, i) => ({ piece: s.piece, name: s.piece === 'top' ? W.top : W.bottom, size: s.label, chartSize: s.chartSize, chartId: results[i].chart ? results[i].chart.chart_id : null, badge: s.badge,
        stockLine: s.stock.line ? `${s.piece === 'top' ? W.top : W.bottom}: ${s.stock.line}` : null, stock: s.stock })),
      badge: { text: lowest, cls: GARMENT_CARD_BADGE_CLASS[lowest] }, reason: reasonSet, why,
    };
  }

  // One picker: the whole listing (a set sold in one size is sized as a set: the larger of its top and bottom).
  const piece = pieces[0] || { sizes: [] };
  if (garment === 'swim_set') return _gcSetOneSize({ piece, brand, charts, measurements, braSize, ctx: ctxBase });
  // Phase 535: a swim top sold in a band picker and a cup picker, at a brand that sizes its tops by bra size (Freya's).
  const forPickers = brand || pickerBrand;
  const twoPickers = _gcBandCupPickers({ piece, garment, brand: forPickers, braAtBrand,
    ctx: { ...ctxBase, brandName: forPickers ? forPickers.name : null, brandPossessive: _gcPossessive(forPickers ? forPickers.name : null) } });
  if (twoPickers) return twoPickers;
  const r = { piece: 'whole', sizes: piece.sizes || [], ..._gcPiece({ piece, garment, brand, charts, measurements, braSize, pageNames, listingCharts }) };
  // Phase 523 (UX-7, A): sized on the listing's own chart, its lines name that chart, and the card keeps what the chart
  // read decided (`listingChart`: read or not, and a recorded chart it disagreed with).
  if (r.fromListing) {
    // Stage 2 (the coordinator's answer of 2026-11-27): a refusal keeps its own reason, by the brand's own name
    // (`refusalPossessive`), never the listing's line.
    const card = _gcSinglePieceCard(r, { ...ctxBase, garment, brandPossessive: GARMENT_CARD_LISTING_POSSESSIVE, listingChart: true, refusalPossessive: ctxBase.brandPossessive || null });
    return { ...card, ...(card.reason ? { reason: _gcSentenceStarts(card.reason) } : {}), ...(card.why ? { why: card.why.map(_gcSentenceStarts) } : {}), listingChart: r.listingChart };
  }
  // The 1.1.0 audit (F3.3, F3.4): the chart chosen prints the page's own name and not the record's (PINK's tab): that name.
  const printed = r.chart && brandName && !_gcNamesPrint(r.chart.names, [brandName]) ? _gcNamesPrint(r.chart.names, pageNames) : null;
  const ctx = printed ? { ...ctxBase, brandName: printed, brandPossessive: _gcPossessive(printed) } : ctxBase;
  const card = _gcSinglePieceCard(r, { ...ctx, garment });
  return r.listingChart ? { ...card, listingChart: r.listingChart } : card;
}

/**
 * Her size for a garment at a brand with no listing read (N8): as the site and the fit API give it (RULEBOOK 515.2, 515.3):
 * the brand's chart for the garment, else its other general charts, Strong Match at most; with no chart of the brand, the
 * usual conversion (Fair Match). A set, its top and its bottom. Its kind is 'size', 'set' or 'ask', with no stock line.
 */
function _gcNoListing({ garment, brand, charts, measurements, braSize, keepBrandRefusal = false }) {
  const W = GARMENT_CARD_WORDS;
  const unit = measurements && measurements.unit === 'cm' ? 'cm' : 'in';
  const brandName = brand ? brand.name : null;
  const ctx = { brandName, brandPossessive: _gcPossessive(brandName), measurements, unit, braSize };
  const one = (g) => {
    const own = brand ? (charts || []).filter((c) => c && c.brand_id === brand.id && (c.garment === g || (c.garments || []).includes(g))) : [];
    const first = brand ? chooseGarmentChart(charts, brand.id, g, []).chart : null;
    const tries = [first, ...own.filter((c) => c !== first && !c.applies_to)].filter(Boolean);
    let a = null;
    let chart = null;
    for (const c of tries) {
      const b = _gcEngine.sizeForBody({ garment: g, measurements, braSize, chart: c, labelSystem: 'letter' });
      if (!a || b.ok) { a = b; chart = c; }
      if (b.ok || b.refusal === 'missing_measurement') break;
    }
    // Phase 538 (the store sweep's Stage 2b, fix 4; the coordinator's rule, 2026-12-01): on a listing (`keepBrandRefusal`,
    // the card's unread path only), her size past the brand's chart, or her bra size on none of its rows, is that chart's
    // refusal, never the usual conversion's size past it. The site and the fit API keep the usual conversion (515.2).
    const refusedPast = a && !a.ok && ((a.refusal === 'outside_chart' && a.reason === 'past_the_chart')
      || ['bra_size_not_listed', 'bra_size_not_made', 'cup_not_made'].includes(a.reason));
    if (keepBrandRefusal && refusedPast && chart) return { a, chart, refused: true };
    if (!a || (!a.ok && a.refusal !== 'missing_measurement')) {
      a = _gcEngine.sizeForBody({ garment: g, measurements, braSize, chart: null, labelSystem: 'letter', consensusCharts: charts });
      chart = null;
    }
    return { a, chart };
  };
  const pieces = garment === 'swim_set' ? ['swim_top', 'swim_bottom'] : [garment];
  const results = pieces.map((g) => ({ g, ...one(g) }));
  const missing = [...new Set(results.flatMap((r) => (!r.a.ok && r.a.refusal === 'missing_measurement' ? r.a.missing : [])))];
  if (missing.length) return { kind: 'ask', missing };
  // Phase 538 (fix 4): a piece past the brand's chart: no size, and Dan's line for it (2026-12-01, RULEBOOK 538.4).
  if (results.some((r) => r.refused)) return { kind: 'pastBrandChart', note: _gcFill(W.noteUnreadPastChart, { Brand: ctx.brandPossessive }) };
  if (results.some((r) => !r.a.ok)) return null;
  const shown = results.map((r) => ({ ...r, badge: _gcBadge(_gcLower(r.a.ratingCeiling, 'Strong Match'), null), explain: _gcExplain(r.a, { ...ctx, label: r.a.size, adviceSmaller: _gcAdviceSmaller(r.chart) }) }));
  if (shown.length === 2) {
    const lowest = _gcLower(...shown.map((x) => x.badge.text));
    return { kind: 'set', garment: 'swim_set', subLabel: W.recommendedSizes, whyLabel: W.whyLabelSet, fromMeasurements: true,
      pieces: shown.map((x) => ({ piece: x.g === 'swim_top' ? 'top' : 'bottom', name: x.g === 'swim_top' ? W.top : W.bottom, size: x.a.size, chartSize: x.a.size, chartId: x.chart ? x.chart.chart_id : null, badge: x.badge, stockLine: null, stock: { line: null } })),
      badge: { text: lowest, cls: GARMENT_CARD_BADGE_CLASS[lowest] }, reason: W.reasonSetPieces, why: [] };
  }
  const [x] = shown;
  return { kind: 'size', garment, chartId: x.chart ? x.chart.chart_id : null, size: x.a.size, chartSize: x.a.size, rule: x.a.rule, match: null, fromMeasurements: true,
    badge: x.badge, reason: x.explain.reason, stock: { line: null, cls: null, icon: '' }, note: null, struck: false, why: x.explain.why, showMe: [], otherSize: null };
}

/** Phase 528 (528.2): an answer with no listing read, its badges (a set's and each piece's) Good Match at most. */
function _gcCapGood(m) {
  if (!m || !m.badge) return m;
  const cap = (b) => (b && b.text ? _gcBadge(b.text, null, 'Good Match') : b);
  return { ...m, badge: cap(m.badge), ...(Array.isArray(m.pieces) ? { pieces: m.pieces.map((p) => ({ ...p, badge: cap(p.badge) })) } : {}) };
}

function _gcAdviceSmaller(chart) {
  return !!(chart && chart.between_sizes_advice && chart.between_sizes_advice.pick === 'smaller');
}

function _gcSetOneSize({ piece, brand, charts, measurements, braSize, ctx }) {
  const W = GARMENT_CARD_WORDS;
  const sizes = piece.sizes || [];
  const system = listingLabelSystem(sizes) || 'letter';
  const pick = (g) => (brand ? chooseGarmentChart(charts, brand.id, g, sizes).chart : null);
  const topChart = pick('swim_top') || pick('swim_set');
  const bottomChart = pick('swim_bottom') || pick('swim_set');
  const a = _gcEngine.sizeForBody({ garment: 'swim_set', chart: topChart || bottomChart, topChart, bottomChart, measurements, braSize, labelSystem: system, consensusCharts: charts });
  // Phase 518 (the 1.1.0 audit, F2.13): a refusal reads the chart of the piece that refused (her hips past the bottom's
  // chart were read on the top's, which prints no hips: "its sizes run from  to ,").
  const refusedChart = a.piece === 'bottom' ? (bottomChart || topChart) : (topChart || bottomChart);
  if (!a.ok) return _gcSinglePieceCard({ answer: a, sizes, chart: refusedChart }, { ...ctx, garment: 'swim_set' });
  const matched = matchToListing(a, sizes, 'swim_set', { brandPossessive: ctx.brandPossessive });
  const r = { answer: a, sizes, chart: topChart, ...matched, label: matched.size || null };
  if (r.refusal) return _gcSinglePieceCard(r, { ...ctx, garment: 'swim_set' });
  const stock = _gcStock(r, sizes);
  const badge = _gcBadge(a.ratingCeiling, stock.size.inStock, r.cap, stock.substitute ? 'Good Match' : null);
  const label = r.label.label;
  const top = a.pieces && a.pieces.top ? a.pieces.top.size : label;
  const bottom = a.pieces && a.pieces.bottom ? a.pieces.bottom.size : label;
  return { kind: 'size', garment: 'swim_set', chartId: topChart ? topChart.chart_id : null, size: stock.size.label, chartSize: a.size, rule: 'set_larger', match: r.rule,
    badge, reason: stock.substitute ? (stock.substitute === 'larger' ? W.reasonOneLarger : W.reasonOneSmaller) : W.reasonSetOneSize,
    stock, why: [_gcFill(W.whySetOneSize, { top, bottom, size: label }), ...(r.why || [])], showMe: [] };
}

/* ---------- Phase 535: a swim top sold in a band picker and a cup picker ---------- */

// The brands whose band-and-cup swim tops the card sizes by her bra size (the coordinator's brief of 2026-11-30, Dan's
// answer: Freya's). Other bra-sized swim brands with the same two pickers are listed in the phase's findings, not built.
const GARMENT_BAND_CUP_PICKER_BRANDS = Object.freeze(['freya']);

// This project's cup letters (src/fitEngine.js CUP_LETTERS) and their UK names (src/cupLadder.js CUP_VOCABULARIES.uk:
// "ours" and "theirs", letter for letter from B); AA and A are the same in both.
function _gcCupSpellings() {
  const vocab = (_gcNode ? require('./cupLadder').CUP_VOCABULARIES : CUP_VOCABULARIES).uk;
  const uk = new Map([['AA', 'AA'], ['A', 'A']]);
  vocab.ours.forEach((ours, i) => uk.set(ours, vocab.theirs[i]));
  return { us: _gcCups.slice(), uk: _gcCups.map((c) => uk.get(c) || null) };
}

/**
 * Which letters a cup picker prints: this project's ("us": C, D, DD, DDD, G, H, I, Freya's own US store) or UK ones
 * ("uk": E, F, FF, G), read from the letters themselves. Letters both read the same way (AA to DD) are "us". Letters
 * that could be either past DD ("D DD G H": a US G or a UK G) are not guessed: null.
 */
function _gcPickerLettering(cups) {
  const { us, uk } = _gcCupSpellings();
  const letters = cups.map((c) => String(c.label).toUpperCase());
  const inUs = letters.every((l) => us.includes(l));
  const inUk = letters.every((l) => uk.includes(l));
  if (inUs && inUk) return letters.every((l) => us.indexOf(l) <= us.indexOf('DD')) ? 'us' : null;
  if (inUs) return 'us';
  if (inUk) return 'uk';
  return null;
}

/**
 * Her bra size at a brand, from the bra engine (src/decideAnswer.js), asked as the calculator and the fit API ask it for
 * a brand known only by its name (an underwire, no listing): her band and cup in this project's letters, the badge the
 * bra card gives it, and whether the brand refuses it. Past the engine's ladders (no band and cup to name), `past`.
 *
 * @param {{brandId:string, measurements:{underbust:number, bust:number}, brandData:object, styleModifiers:object}} input
 * @returns {{band:number, cup:string, badge:string, refused:boolean}|{past:'underbust'|'bust'}|null}
 */
function garmentBrandBraSize({ brandId, measurements, brandData, styleModifiers }) {
  if (!brandId || !measurements || !brandData) return null;
  const decide = _gcNode ? require('./decideAnswer').decideAnswer : decideAnswer;
  const badgeOf = _gcNode ? require('./badgeCopy').styleFitBadgeText : styleFitBadgeText;
  // The brand records as the bra card reads them (popup.js renderProductResponse(): src/brandMatcher.js publishedBrandData()).
  const published = (_gcNode ? require('./brandMatcher').publishedBrandData : publishedBrandData)(brandData);
  const decided = decide({ product: { styleKey: 'underwire', source: 'jsonld', ambiguous: false, styleAttributes: [], fullText: '' },
    brandId, grid: null, alphaGrid: null, productUnavailable: false, noListing: true },
  { underbust: measurements.underbust, bust: measurements.bust }, published, styleModifiers);
  const a = decided && decided.adjusted;
  if (!a || a.outOfScope) return null;
  if (a.beyondBandLadder) return { past: 'underbust' };
  if (a.beyondLadder) return { past: 'bust' };
  if (typeof a.band !== 'number' || !_gcCups.includes(a.cup)) return null;
  const badge = badgeOf(a.confidence);
  return { band: a.band, cup: a.cup, badge, refused: !GARMENT_CARD_RATINGS.includes(badge) };
}

/**
 * Phase 535 (the coordinator's brief of 2026-11-30, Dan's answer (a)): a swim top whose listing sells a band picker and a
 * cup picker (src/sizeLabelReader.js `cups`), at a brand that sells its tops in its bra sizes. Her bra size at the brand,
 * from the bra engine, read across both pickers in their own letters: on the listing, that size (Good Match at most,
 * "Freya's chart, by your bra size", and Dan's Why); a band or a cup the pickers don't offer, the not-made refusal with
 * the closest size the pickers offer (the bra engine's own distance, src/sizeAvailability.js bandStepCost()). Never a
 * size the pickers don't offer. Null where this doesn't apply, and the card reads the listing as before.
 */
function _gcBandCupPickers({ piece, garment, brand, braAtBrand, ctx }) {
  const W = GARMENT_CARD_WORDS;
  if (garment !== 'swim_top' || !piece || !Array.isArray(piece.cups) || !piece.cups.length || typeof braAtBrand !== 'function') return null;
  if (!brand || !GARMENT_BAND_CUP_PICKER_BRANDS.includes(brand.id)) return null;
  const bands = (piece.sizes || []).map((s) => (/^\d\d$/.test(String(s.label).trim()) ? Number(s.label) : null));
  if (!bands.length || bands.some((b) => b == null)) return null;
  const lettering = _gcPickerLettering(piece.cups);
  if (!lettering) return null;
  const bra = braAtBrand(brand.id);
  if (!bra) return null;
  const reason = _gcFill(W.reasonChart, { Brand: ctx.brandPossessive, measurement: 'bra size' });
  if (bra.past) {
    // Past every band or cup the engine sizes: the bra card's "Outside standard sizes", with N13's Why.
    const past = garmentPastStandardWhy({ past: bra.past }, ctx, 'swim_top');
    return { kind: 'notOnChart', badge: GARMENT_PAST_STANDARD.badge, reason: 'past_standard_sizes', why: past ? [past] : [] };
  }
  const spell = _gcCupSpellings()[lettering];
  const at = (letter) => spell.indexOf(String(letter).toUpperCase());
  const cupSpelled = spell[_gcCups.indexOf(bra.cup)];
  const herLabel = `${bra.band}${cupSpelled || bra.cup}`;
  const bandAt = piece.sizes.findIndex((s, i) => bands[i] === bra.band);
  const cupAt = piece.cups.findIndex((c) => cupSpelled && String(c.label).toUpperCase() === cupSpelled);
  const ceiling = _gcLower(bra.refused ? 'Good Match' : bra.badge, 'Good Match');
  // A size the listing sells that the bra engine says the brand doesn't make: not guessed either way.
  if (bandAt !== -1 && cupAt !== -1 && bra.refused) return null;
  if (bandAt !== -1 && cupAt !== -1) {
    const band = piece.sizes[bandAt].label;
    const cup = piece.cups[cupAt].label;
    // Phase 534 (the review of PRE_FINAL_BUILD.md, D1): a mark names the pair with the other picker's choice (535.1, as
    // 463.1 and 463.2 on split rows): her size is sold out only where the page marks her cup with her band chosen, or her
    // band with her cup chosen. Another band's mark, or a mark with no choice read, says nothing of her size.
    const chosen = (list) => list.findIndex((o) => o && o.selected === true);
    const soldOut = (piece.cups[cupAt].inStock === false && chosen(piece.sizes) === bandAt)
      || (piece.sizes[bandAt].inStock === false && chosen(piece.cups) === cupAt);
    return { kind: 'size', garment, chartId: null, size: `${band}${cup}`, chartSize: herLabel, rule: 'bra_size_two_pickers', match: 'band_and_cup',
      badge: _gcBadge(ceiling, soldOut ? false : null), reason,
      stock: soldOut ? { line: W.stockNotHere, cls: 'availBad', icon: '✕' } : { line: null, cls: null, icon: '' },
      note: null, struck: soldOut, why: [_gcFill(W.whyBandCupPickers, { BrandName: ctx.brandName, band, cup })], showMe: [], otherSize: null };
  }
  // Not offered here: the closest the two pickers offer, by the bra engine's distance (band steps of two inches, cups).
  const sa = _gcNode ? require('./sizeAvailability') : { bandStepCost };
  const herCup = _gcCups.indexOf(bra.cup);
  let closest = null;
  // Phase 543 (RULEBOOK 543.3): never a pair the page marks sold out (535.1's rule: its cup marked with its band chosen,
  // or its band marked with its cup chosen).
  const chosenOf = (list) => list.findIndex((o) => o && o.selected === true);
  const bandChosen = chosenOf(piece.sizes);
  const cupChosen = chosenOf(piece.cups);
  piece.sizes.forEach((s, i) => piece.cups.forEach((c, j) => {
    const cupIndex = at(c.label);
    if (cupIndex === -1) return;
    if ((c.inStock === false && bandChosen === i) || (s.inStock === false && cupChosen === j)) return;
    const bandDiff = (bands[i] - bra.band) / 2;
    const cupDiff = cupIndex - herCup;
    const cost = sa.bandStepCost(bandDiff, cupDiff);
    if (!closest || cost < closest.cost || (cost === closest.cost && Math.abs(bandDiff) < Math.abs(closest.bandDiff))) {
      closest = { cost, bandDiff, label: `${s.label}${c.label}` };
    }
  }));
  return { kind: 'notMade', size: herLabel, chartSize: herLabel, struck: true, rule: 'bra_size_two_pickers',
    badge: _gcBadge(ceiling, false), reason,
    stock: { line: W.stockNotHere, cls: 'availBad', icon: '✕' },
    note: closest ? _gcFill(W.closestHere, { size: closest.label }) : null, closest: closest ? closest.label : null,
    why: [_gcFill(GARMENT_CARD_PENDING_WORDS.whyNotMadeBra, { BrandName: ctx.brandName, garment: GARMENT_WORDS.swim_top, bra: herLabel })] };
}

/**
 * Phase 543 (the coordinator, 2026-12-05: Phase 543's rule for swim and underwear; RULEBOOK 543.3): the size a refusal
 * past the chart names. The chart's end size (`named`, the engine's), as before, where the page shows no stock or doesn't
 * mark it sold out; where the page marks it sold out, or doesn't sell it, the nearest size the page shows in stock, in the
 * same line, by the listing's own order, however far (a tie goes to `side`, hers: she is past the chart's end); none in
 * stock, none named. Never a size the page marks sold out.
 * @param {string|null} named - sizeForBody()'s `closest`
 * @param {object[]} sizes - the listing's read sizes, each with `inStock` (true, false or null)
 * @param {'above'|'below'|undefined} side - which side of the chart she is
 * @param {string} garment
 * @returns {string|null}
 */
function _gcPastChartClosest(named, sizes, side, garment) {
  if (named == null) return null;
  const pool = Array.isArray(sizes) ? sizes.filter(Boolean) : [];
  if (!pool.some((x) => x.inStock === true || x.inStock === false)) return named;
  const read = _gcLabels.readGarmentSizeLabel(named, garment);
  const at = _gcRank(sizeKeys(read));
  const line = _gcLineOf(read);
  const same = pool.filter((x) => !x.length === !read.length && _gcLineOf(x) === line);
  const own = at == null ? null : same.find((x) => _gcRank(sizeKeys(x)) === at);
  if (own && own.inStock !== false) return named;
  if (at == null) return null;
  const toward = side === 'above' ? 1 : (side === 'below' ? -1 : 0);
  const inStock = same.filter((x) => x.inStock === true).map((x) => ({ x, r: _gcRank(sizeKeys(x)) })).filter((y) => y.r != null)
    .sort((p, q) => Math.abs(p.r - at) - Math.abs(q.r - at) || (q.r - p.r) * toward);
  return inStock.length ? inStock[0].x.label : null;
}

function _gcSinglePieceCard(r, ctx) {
  const W = GARMENT_CARD_WORDS;
  const a = r.answer;
  if (!a.ok) {
    if (a.refusal === 'missing_measurement') return { kind: 'ask', missing: a.missing };
    if (a.refusal === 'out_of_scope') return _gcRefusal({ refused: { reason: a.reason, garment: ctx.garment } }, ctx.garment);
    if (a.refusal === 'outside_chart' && a.reason === 'past_the_chart' && a.measurement) {
      const chart = r.chart;
      const unit = ctx.unit;
      // Phase 518 (F2.9): the ends in the unit the engine read the chart in, then in hers.
      const read = a.unit || (unit === 'cm' ? 'cm' : 'in');
      const field = `${a.measurement}_${read}`;
      const ends = (chart && chart.rows || []).map((row) => row[field]).filter(Array.isArray);
      const lo = ends.length ? _gcInHerUnit(Math.min(...ends.map((e) => e[0])), read, unit) : null;
      const hi = ends.length ? _gcInHerUnit(Math.max(...ends.map((e) => e[1])), read, unit) : null;
      const value = ctx.measurements ? (unit === 'cm' && ctx.measurements[`${a.measurement}Cm`] != null ? ctx.measurements[`${a.measurement}Cm`] : ctx.measurements[a.measurement]) : null;
      const t = a.measurement === 'hips' ? W.whyPastChartHips : W.whyPastChart;
      return { kind: 'notOnChart', badge: W.badgeNotOnChart, closest: _gcPastChartClosest(a.closest, r.sizes, a.side, ctx.garment),
        why: [_gcFill(t, { Brand: ctx.brandPossessive, BrandName: ctx.brandName, measurement: a.measurement, n: _gcAmount(value, unit), lo: _gcAmount(lo, unit), hi: _gcAmount(hi, unit) })] };
    }
    // The 1.1.0 audit (F4.1): numbers no chart of the brand reads. "Not confirmed here" (approved). Phase 521 (Fix E, the
    // coordinator's decision under Dan's go-ahead of 2026-11-24): its Why is 512.3's approved line, as N17 uses it.
    if (a.refusal === 'cannot_answer' && a.reason === 'numbers_not_confirmed') {
      return { kind: 'notConfirmed', reason: a.reason, stock: { line: W.stockNotConfirmed, cls: 'availBad', icon: '✕' },
        why: [_gcFill(W.whyNotConfirmed, { Brand: ctx.brandPossessive })] };
    }
    if (a.refusal === 'cannot_answer' && a.reason === 'label_system_not_on_chart') {
      return { kind: 'notConfirmed', stock: { line: W.stockNotConfirmed, cls: 'availBad', icon: '✕' },
        why: [_gcFill(W.whyNotConfirmed, { Brand: ctx.brandPossessive })] };
    }
    // A bra size the brand prints as not made (W1), or one its chart doesn't list, or a cup letter it can't read (W2).
    // Phase 518 (F3.1): a cup line her cup isn't in (a 34B on a DD-Cup one-piece) is a size the brand doesn't make in
    // her bra size, W1's words (it gave the badge and no line).
    if (a.reason === 'bra_size_not_made' || a.reason === 'cup_not_made') {
      return { kind: 'notOnChart', badge: W.badgeNotOnChart, refusal: a.refusal, reason: a.reason,
        why: [_gcFill(GARMENT_CARD_PENDING_WORDS.whyNotMadeBra, { BrandName: ctx.brandName, garment: GARMENT_WORDS[ctx.garment] || 'item', bra: ctx.braSize })] };
    }
    if (a.reason === 'bra_size_not_listed' || a.reason === 'cup_ladder_unknown') {
      return { kind: 'notOnChart', badge: W.badgeNotOnChart, refusal: a.refusal, reason: a.reason,
        why: [_gcFill(GARMENT_CARD_PENDING_WORDS.whyBraNotListed, { Brand: ctx.brandPossessive, bra: ctx.braSize })] };
    }
    // Anything else the chart can't answer: no size, no guess. Phase 518 (the 1.1.0 audit, F2.17; N17, "1.1.0 audit fixes:
    // words"): with 512.3's line, where it gave the badge and no line (a row with no label in the listing's system, a set's
    // bottom chart used for its top, a one-size set's pieces that can't be ordered).
    return { kind: 'notOnChart', badge: W.badgeNotOnChart, refusal: a.refusal, reason: a.reason,
      why: ['row_has_no_label_in_system', 'chart_for_another_garment', 'pieces_cannot_be_ordered'].includes(a.reason) ? [_gcFill(W.whyNotConfirmed, { Brand: ctx.brandPossessive })] : [] };
  }
  if (r.refusal === 'not_confirmed') {
    return { kind: 'notConfirmed', stock: { line: W.stockNotConfirmed, cls: 'availBad', icon: '✕' }, chartSize: a.size,
      why: [_gcFill(W.whyNotConfirmed, { Brand: ctx.brandPossessive })] };
  }
  if (r.refusal === 'not_made') {
    const inStock = (r.ranked || []).filter((x) => x.inStock === true);
    const stockShown = (r.ranked || []).some((x) => x.inStock != null);
    const rank = (x) => _gcRank(sizeKeys(x));
    // Her size with no place in the run (a bare cup line, "DDD"): no size is nearer than another (the 1.1.0 audit, F2.3).
    const closest = r.herRank == null ? null : (stockShown ? inStock : (r.ranked || [])).sort((x, y) => Math.abs(rank(x) - r.herRank) - Math.abs(rank(y) - r.herRank))[0];
    // Stage 2 (the coordinator's answer of 2026-11-27, item 4): a refusal never shows "Matches this listing's size chart".
    // Sized on the listing's own chart, the reason under the struck size is the refusal's own, as before A: the brand's
    // chart by its name (Lands' End's one-piece: "Lands' End's chart, by your bust"), or the plain line with no brand.
    const refusalCtx = ctx.listingChart ? { ...ctx, label: a.size, listingChart: false, brandPossessive: ctx.refusalPossessive || null } : { ...ctx, label: a.size };
    const refusalReason = ctx.listingChart && !ctx.refusalPossessive && a.decidedBy
      ? _gcFill(W.reasonChartPlain, { measurement: a.decidedBy === 'bra_size' ? 'bra size' : a.decidedBy })
      : _gcExplain(a, refusalCtx).reason;
    return { kind: 'notMade', size: a.size, chartSize: a.size, struck: true,
      badge: _gcBadge(a.ratingCeiling, false), reason: refusalReason,
      stock: { line: W.stockNotHere, cls: 'availBad', icon: '✕' },
      note: closest ? _gcFill(stockShown ? W.closestInStock : W.closestHere, { size: closest.label }) : null, closest: closest ? closest.label : null,
      why: r.outside ? [_gcFill(W.whyNotMade, { garment: GARMENT_WORDS[ctx.garment] || 'item', from: r.from, to: r.to, size: a.size })]
        : _gcExplain(a, { ...ctx, label: a.size }).why };
  }
  // A size on the listing.
  const label = r.label.label;
  // The two sizes she was between, in the listing's own labels where the listing prints them.
  let betweenLabels = r.between || null;
  if (!betweenLabels && a.between && a.between.sizes) {
    betweenLabels = a.between.sizes.map((s) => {
      const m = matchToListing({ ...a, size: s, labels: null }, r.sizes, ctx.garment, { brandPossessive: ctx.brandPossessive });
      return m.size ? m.size.label : s;
    });
  }
  // Sold out: the other of the two she was between is the first substitute looked at.
  const otherLabel = betweenLabels ? betweenLabels.find((l) => l !== label) : null;
  const stock = _gcStock({ ...r, otherLabel }, r.sizes);
  const explain = _gcExplain(a, { ...ctx, label, betweenLabels, adviceSmaller: _gcAdviceSmaller(r.chart), itemChartTied: r.itemChartTied });
  let reason = explain.reason;
  if (r.rule === 'held_by_two' || (r.rule === 'chart_combined' && r.between)) reason = _gcFill(W.reasonLarger, { a: r.between[0], b: r.between[1] });
  if (stock.substitute) reason = stock.substitute === 'larger' ? W.reasonOneLarger : W.reasonOneSmaller;
  const badge = _gcBadge(a.ratingCeiling, stock.size.inStock, r.cap, stock.substitute ? 'Good Match' : null);
  const otherFound = betweenLabels ? betweenLabels.find((l) => l !== stock.size.label) : null;
  // The 1.1.0 audit (F4.14): never "Show me [size] on the page" for a size the page marks sold out.
  const other = otherFound && !(r.sizes || []).some((x) => x.label === otherFound && x.inStock === false) ? otherFound : null;
  const showMe = stock.struck ? [] : ['Show me on the page', ...(other && !stock.substitute ? [_gcFill(W.showMeOther, { size: other })] : [])];
  return { kind: 'size', garment: ctx.garment, chartId: r.chart ? r.chart.chart_id : null, size: stock.struck ? label : stock.size.label, chartSize: a.size, rule: a.rule, match: r.rule,
    badge, reason, stock, note: stock.note || null, struck: !!stock.struck, why: [...explain.why, ...(r.why || [])],
    showMe, otherSize: other && !stock.substitute ? other : null };
}

if (_gcNode) {
  module.exports = { garmentCardAnswer, garmentAnswerKey, garmentBrandFor, chooseGarmentChart, matchToListing, sizeKeys, exactSizeKey, listingLabelSystem, GARMENT_ITEM_CHART_WHYS, GARMENT_PAST_STANDARD, garmentPastStandardWhy,
    GARMENT_CARD_WORDS, GARMENT_CARD_PENDING_WORDS, GARMENT_CARD_BADGE_CLASS, NOT_SIZED_KINDS, GARMENT_WORDS,
    listingGarmentChart, chooseListingGarmentChart, LISTING_CHART_NEEDS, GARMENT_CARD_LISTING_POSSESSIVE,
    garmentBrandBraSize, garmentCardBrandFor, GARMENT_BAND_CUP_PICKER_BRANDS };
}
