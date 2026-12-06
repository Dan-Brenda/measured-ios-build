/**
 * Measured — deterministic cup-instruction parser (appearance/cup/conditional/vague)
 *
 * The cup-side mirror of fitInstructionParser.js, with one discriminator
 * the band side never needed.
 *
 * WHY IT NEEDED ONE. Phase 57's audit removed `magnitudeOverride`
 * because it read "adds up to 2 cup sizes" out of a listing's own copy
 * and applied it as a sizing instruction, moving a real 34D shopper to
 * 34DDD. magnitudeParser.js was not wrong to find that phrase; it was
 * wrong to assume a specific number is a trustworthy one. Specificity
 * and trustworthiness are different properties, and "adds up to 2 cup
 * sizes" is maximally specific while not being a sizing claim at all.
 * It says what the garment does to your APPEARANCE, which is the entire
 * selling point of a push-up.
 *
 * Worth stating plainly, because it decides this module's shape: every
 * pattern in magnitudeParser.js is an appearance claim. All four begin
 * with an "add" verb, and the garment is the actor in every one. That
 * module is an appearance-claim reader that was being consumed as a
 * sizing parser.
 *
 * THE DISCRIMINATOR, which runs before any tiering:
 *
 *   - The GARMENT is the actor, doing something to appearance: "adds",
 *     "creates", "gives you", "transforms", "enhances". Categorically
 *     excluded from the auto-apply tier no matter how specific the
 *     number is. Surfaced as a plain descriptive note instead.
 *   - The SHOPPER'S PURCHASE is the subject: "size up", "go up",
 *     "order", "we recommend", "runs small". Eligible for tiering,
 *     exactly as the band side already works.
 *
 * Excluded appearance spans are REMOVED from the text before the three
 * tiers scan it, so the exclusion is structural rather than a matter of
 * the tier patterns happening not to overlap. That distinction is the
 * whole point: a future pattern written slightly more loosely must not
 * be able to reach inside an appearance claim.
 *
 * THE THREE TIERS, mirroring fitInstructionParser.js exactly:
 *   - Cup adjustment: names the cup dimension and gives a real
 *     direction. Trusted enough to auto-apply, scoped to the listing it
 *     was read from and never a style-wide default.
 *   - Conditional: real cup guidance gated on something only the
 *     shopper can judge. Note only.
 *   - Vague: real, cup-specific, but with no direction to act on. Note
 *     only.
 *
 * HONEST GAP, recorded rather than papered over. The appearance traps
 * below are all real captured text. The cup-adjustment patterns are
 * not: 17 real listings were sampled for a behaviour-framed cup
 * instruction (5 used throughout this project's history, plus 12 found
 * by searches designed to surface exactly that phrasing) and not one
 * carried one. Every "cup" mention in them was fabric composition or
 * design description. So that tier is built from the grammatical forms
 * the band side has already proven on real copy, and it is waiting for
 * a real example rather than resting on one. If it never fires in the
 * wild, that is a true answer about retailer copy, not a broken parser.
 *
 * Fully deterministic regex matching, same as its two siblings. Pure
 * and Node-testable: no DOM, no dependency on any other module.
 */

var _cipNumberWords = { one: 1, two: 2, three: 3, four: 4 };

function _cipWordToNumber(token) {
  const n = parseInt(token, 10);
  return Number.isNaN(n) ? (_cipNumberWords[(token || '').toLowerCase()] || null) : n;
}

// ---------------------------------------------------------------------
// The discriminator. Every pattern here is real captured text from this
// project's own history, not an invented example:
//   "Push-Up technology adds up to 1 cup size"      (VS, Envy Low-Cut)
//   "Push-up padding adds up to 2 cup sizes"        (VS, Bombshell)
//   "Bombshell Add-2-Cups Push-Up Bra"              (VS product naming)
//   "Hidden Push-Up technology creates natural-looking lift"
//
// The garment is the subject of every one. That is the test, not the
// presence of a number.
// ---------------------------------------------------------------------
var _cipAppearancePatterns = [
  {
    re: /\b(?:adds?|adding)\s+up\s+to\s+(\d+|one|two|three|four)\s+cup\s*sizes?/i,
    group: 1,
  },
  {
    // Hyphenated OR spaced, with "sizes" optional. Victoria's Secret
    // writes "Add-2-Cups"; a real Amazon listing found live during this
    // phase writes "Add 2 Cup Plus Size Bombshell Bra" in its product
    // NAME, which reaches the classifier through product.name. The
    // hyphenated-only pattern missed that one, which is why this phase
    // went looking at live listings rather than trusting the fixtures.
    re: /\badds?[\s-]*(\d+|one|two|three|four)[\s-]*cups?\b/i,
    group: 1,
  },
  {
    re: /\b(?:adds?|adding)\s+(\d+|one|two|three|four)\s+cup\s*sizes?/i,
    group: 1,
  },
  {
    re: /\b(?:adds?|adding)\s+a\s+full\s+cup(?:\s*size)?/i,
    fixed: 1,
  },
  // Same grammar, no cup count: the garment acting on appearance. These
  // carry no number to mistake for a size, but they are the same class
  // of claim and are reported the same way.
  {
    re: /\b(?:creates?|gives?\s+you|transforms?|enhances?)\s+[^.;]{0,40}\b(?:lift|cleavage|shape|silhouette|volume|fullness)\b/i,
    fixed: null,
  },
];

/**
 * Is this listing's cup-related claim about how the garment LOOKS?
 *
 * Exported so a test can prove the discriminator does the rejecting,
 * rather than inferring it from a null further downstream. The known
 * traps are pinned against this directly.
 *
 * @param {string} fullText
 * @returns {{cupSizes:number|null, matchedText:string, note:string}|null}
 */
function parseAppearanceClaim(fullText) {
  const text = fullText || '';
  for (const pattern of _cipAppearancePatterns) {
    const match = text.match(pattern.re);
    if (!match) continue;
    const cupSizes = pattern.fixed !== undefined && pattern.fixed !== null
      ? pattern.fixed
      : (pattern.group ? _cipWordToNumber(match[pattern.group]) : null);
    return {
      cupSizes: cupSizes || null,
      matchedText: match[0].trim(),
      note: cupSizes
        ? `This listing says its padding adds up to ${cupSizes === 1 ? 'a cup size' : `${cupSizes} cup sizes`} of lift. That describes how it looks, not what size to buy.`
        : 'This listing describes the shape and lift its padding creates. That describes how it looks, not what size to buy.',
    };
  }
  return null;
}

/**
 * Every appearance span removed, so the tiers below cannot read inside
 * one. Structural, not incidental.
 *
 * @param {string} fullText
 * @returns {string}
 */
function stripAppearanceClaims(fullText) {
  let text = fullText || '';
  _cipAppearancePatterns.forEach((pattern) => {
    text = text.replace(new RegExp(pattern.re.source, 'gi'), ' ');
  });
  return text;
}

// ---------------------------------------------------------------------
// Tier 1, auto-apply. Ordered most-specific-first, first match wins,
// exactly like _fipBandPatterns. Each names the cup dimension
// explicitly, which is what makes it trustworthy enough to act on, and
// each is framed as a purchase decision rather than an effect.
// ---------------------------------------------------------------------
// Phase 382 (S8): as fitInstructionParser.js reads the band side. "Size up 4
// cup sizes" was read as 4, "four" not at all; neither is read now, and a
// claim its own sentence negates is never applied.
var _CIP_MAX_CLAIM_STEPS = 3;
var _CIP_NEGATED_BEFORE = /\b(?:do\s+not|don'?t|does\s+not|doesn'?t|did\s+not|didn'?t|never|no\s+need\s+to|not|nor|without|should\s+not|shouldn'?t|need\s+not|needn'?t|won'?t\s+need\s+to|will\s+not\s+need\s+to|avoid)\s+(?:[a-z'-]+\s+){0,2}$/i;
var _CIP_NEGATED_AFTER = /^[^.!?;]{0,24}?\b(?:is|are|was|were)?\s*(?:not|n't)\s+(?:recommended|necessary|needed|required|advised)\b/i;
function _cipClaimNegated(text, match) {
  const before = text.slice(Math.max(0, match.index - 60), match.index).split(/[.!?;]/).pop();
  const after = text.slice(match.index + match[0].length);
  return _CIP_NEGATED_BEFORE.test(before) || _CIP_NEGATED_AFTER.test(after);
}

var _cipCupPatterns = [
  { re: /size\s+up\s+(\d+|one|two|three)\s*cup\s*sizes?/i, group: 1, direction: 1 },
  { re: /size\s+down\s+(\d+|one|two|three)\s*cup\s*sizes?/i, group: 1, direction: -1 },
  { re: /(?:size|go|order)\s+up\s+(?:a|one)\s+cup\s+size/i, fixed: 1, direction: 1 },
  { re: /(?:size|go|order)\s+down\s+(?:a|one)\s+cup\s+size/i, fixed: 1, direction: -1 },
  { re: /recommend\s+(?:going|sizing)\s+up\s+(?:a|one)\s+cup(?:\s+size)?/i, fixed: 1, direction: 1 },
  { re: /recommend\s+(?:going|sizing)\s+down\s+(?:a|one)\s+cup(?:\s+size)?/i, fixed: 1, direction: -1 },
  { re: /runs?\s+small\s+in\s+the\s+cup/i, fixed: 1, direction: 1 },
  { re: /runs?\s+(?:large|big)\s+in\s+the\s+cup/i, fixed: 1, direction: -1 },
  { re: /\bcups?\s+runs?\s+small\b/i, fixed: 1, direction: 1 },
  { re: /\bcups?\s+runs?\s+(?:large|big)\b/i, fixed: 1, direction: -1 },
];

/**
 * @param {string} fullText - already stripped of appearance spans by
 *   parseCupInstructions; safe to call directly, which strips first.
 * @returns {{direction:1|-1, magnitude:number, matchedText:string}|null}
 */
function parseCupAdjustment(fullText) {
  const text = stripAppearanceClaims(fullText);
  for (const pattern of _cipCupPatterns) {
    const re = new RegExp(pattern.re.source, 'gi');
    let match;
    while ((match = re.exec(text))) {
      // Phase 380, Stage 2: a cup step paired with the opposite band step is a
      // sister size explained, not an instruction, as Phase 374 reads it on the
      // band side (fitInstructionParser.js _fipSisterSizeFollows()). The band
      // side skipped "go up a band size and go down a cup size", and this side
      // still took its second half: 38D shown as 38C.
      if (_cipSisterSizeAround(text, match, pattern.direction)) continue;
      // Phase 382 (S8): a claim the text says not to follow is never applied,
      // and a step past three cups is not read as one (the band side's rule).
      if (_cipClaimNegated(text, match)) continue;
      const magnitude = pattern.fixed != null ? pattern.fixed : _cipWordToNumber(match[pattern.group]);
      if (magnitude && magnitude <= _CIP_MAX_CLAIM_STEPS) return { direction: pattern.direction, magnitude, matchedText: match[0].trim() };
    }
  }
  return null;
}

// "go up a band size and down a cup size" (the band step just before), or "go
// down a cup size and up a band size" (just after), the band the other way.
function _cipSisterSizeAround(text, match, cupDirection) {
  const band = '(?:(?:go|size|order)\\s+)?(up|down)\\s+(?:a|one|1)\\s+band(?:\\s+size)?';
  const joiner = '\\s*(?:,|and|then|,\\s*and|,\\s*then)\\s+';
  const before = new RegExp(`${band}${joiner}(?:(?:go|size|order)\\s+)?$`, 'i').exec(text.slice(Math.max(0, match.index - 80), match.index));
  const after = new RegExp(`^${joiner}${band}`, 'i').exec(text.slice(match.index + match[0].length));
  const opposite = (m) => !!m && (m[1].toLowerCase() === 'up' ? 1 : -1) === -cupDirection;
  return opposite(before) || opposite(after);
}

// Tier 2: real cup guidance, gated on something this app cannot
// evaluate for the shopper. Never auto-applied.
var _cipConditionalPatterns = [
  { re: /if\s+you'?re?\s+between\s+cup\s+sizes,?\s+(?:we\s+recommend\s+)?siz(?:e|ing)\s+up/i, note: "This listing suggests the larger cup if you're between cup sizes." },
  { re: /if\s+you'?re?\s+between\s+cup\s+sizes,?\s+(?:we\s+recommend\s+)?siz(?:e|ing)\s+down/i, note: "This listing suggests the smaller cup if you're between cup sizes." },
  { re: /if\s+you'?re?\s+between\s+sizes,?\s+(?:we\s+recommend\s+)?(?:the\s+)?(?:larger|bigger)\s+cup/i, note: "This listing suggests the larger cup if you're between sizes." },
  { re: /if\s+you'?re?\s+between\s+sizes,?\s+(?:we\s+recommend\s+)?(?:the\s+)?smaller\s+cup/i, note: "This listing suggests the smaller cup if you're between sizes." },
  { re: /consider\s+(?:sizing|going)\s+up\s+a\s+cup(?:\s+size)?/i, note: 'This listing suggests considering a larger cup.' },
  { re: /consider\s+(?:sizing|going)\s+down\s+a\s+cup(?:\s+size)?/i, note: 'This listing suggests considering a smaller cup.' },
];

/**
 * @param {string} fullText
 * @returns {{note:string, matchedText:string}|null}
 */
function parseConditionalCupInstruction(fullText) {
  const text = stripAppearanceClaims(fullText);
  for (const pattern of _cipConditionalPatterns) {
    const match = text.match(pattern.re);
    if (match) return { note: pattern.note, matchedText: match[0].trim() };
  }
  return null;
}

// Tier 3: cup-specific, real, and with no direction this app can act on
// responsibly. The cup-side analogue of the band side's "runs small".
// Deliberately short: each entry has to be a fit signal rather than a
// design description, and "the floral details throughout the cup" is
// the latter.
var _cipVaguePatterns = [
  { re: /\b(?:generous|roomy)\s+cups?\b/i, note: 'This listing describes the cup as generous.' },
  { re: /\bcups?\s+(?:are\s+)?(?:cut\s+)?shallow\b/i, note: 'This listing describes the cup as shallow.' },
  { re: /\bshallow\s+cups?\b/i, note: 'This listing describes the cup as shallow.' },
  { re: /\bdeep(?:er)?\s+cups?\b/i, note: 'This listing describes the cup as deep.' },
];

/**
 * @param {string} fullText
 * @returns {{note:string, matchedText:string}|null}
 */
function parseVagueCupSignal(fullText) {
  const text = stripAppearanceClaims(fullText);
  for (const pattern of _cipVaguePatterns) {
    const match = text.match(pattern.re);
    if (match) return { note: pattern.note, matchedText: match[0].trim() };
  }
  return null;
}

/**
 * All four categories in one call, the shape styleAdjustment.js wants.
 *
 * The discriminator runs first and its spans are removed, so no tier can
 * read inside an appearance claim. The cup adjustment's own matched span
 * is then removed before the vague scan, for the same reason the band
 * side does it: one underlying claim must not be reported twice.
 *
 * `appearance` is returned rather than discarded. Phase 57 established
 * that the style layer describes the garment instead of moving the
 * shopper, and a bra advertising two cup sizes of lift is a real fact
 * about the product worth stating. Naming it as an appearance claim also
 * tells the shopper the thing the code itself got wrong.
 *
 * @param {string} fullText
 * @returns {{
 *   cupAdjustment: {direction:1|-1, magnitude:number, matchedText:string}|null,
 *   conditional: {note:string, matchedText:string}|null,
 *   vague: {note:string, matchedText:string}|null,
 *   appearance: {cupSizes:number|null, matchedText:string, note:string}|null
 * }}
 */
function parseCupInstructions(fullText) {
  const raw = fullText || '';
  const appearance = parseAppearanceClaim(raw);
  const text = stripAppearanceClaims(raw);

  const cupAdjustment = parseCupAdjustment(text);
  const textForVagueScan = cupAdjustment ? text.replace(cupAdjustment.matchedText, '') : text;

  return {
    cupAdjustment,
    conditional: parseConditionalCupInstruction(text),
    vague: parseVagueCupSignal(textForVagueScan),
    appearance,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseAppearanceClaim,
    stripAppearanceClaims,
    parseCupAdjustment,
    parseConditionalCupInstruction,
    parseVagueCupSignal,
    parseCupInstructions,
  };
}
