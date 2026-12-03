/**
 * Measured — deterministic fit-instruction parser (band/conditional/vague)
 *
 * Required-first-step finding (confirmed by direct testing before this
 * module was written): magnitudeParser.js ONLY recognizes explicit
 * NUMERIC CUP claims ("adds up to 2 cup sizes") — it returns null for
 * every other real, common retailer fit-instruction phrasing:
 *   - "Size up one band size for the best fit."      -> null
 *   - "If you're between sizes, we recommend sizing up." -> null
 *   - "This bra runs small." / "True to size."        -> null
 * This module is additive, not a duplicate: it never touches cup
 * magnitude (still exclusively magnitudeParser.js's job) and instead
 * classifies exactly the phrasing that parser already explicitly
 * disclaims ("does not interpret vague marketing copy... and never
 * will" — true for MAGNITUDE; this module still classifies that copy,
 * just never turns it into a numeric shift).
 *
 * Three categories, three very different trust levels:
 *   - Band adjustment: explicit and specific (names the band
 *     dimension, or gives a real, actionable direction). Trusted
 *     enough to auto-apply, same as an explicit cup-magnitude claim.
 *   - Conditional instruction: a real recommendation, but gated on a
 *     condition ("if you're between sizes") this app can't evaluate on
 *     the user's behalf. Never auto-applied — surfaced as a note only.
 *   - Vague general signal: real but non-specific ("runs small", "true
 *     to size") — no direction/magnitude this app can act on
 *     responsibly. Never auto-applied — a low-weight note only.
 *
 * Fully deterministic regex/keyword matching, same pattern as
 * magnitudeParser.js — no LLM/AI call, per this phase's locked-in scope
 * decision. Pure and Node-testable — no DOM, no dependency on any
 * other module.
 */

var _fipNumberWords = { one: 1, two: 2, three: 3 };

// Phase 418: a store's name in the possessive, once ("Macy's" stays "Macy's").
function _fipPossessive(name) {
  const n = String(name || '').trim();
  return /['’]s$/i.test(n) ? n : `${n}'s`;
}

function _fipWordToNumber(token) {
  const n = parseInt(token, 10);
  return Number.isNaN(n) ? (_fipNumberWords[(token || '').toLowerCase()] || null) : n;
}

// Ordered most-specific-first; the first pattern to match wins. Each
// names the band dimension explicitly (either the literal word "band",
// or "in the band") — that specificity is exactly what makes these
// trustworthy enough to auto-apply, unlike the vague patterns below.
var _fipBandPatterns = [
  { re: /size\s+up\s+(\d+|one|two|three)\s*band\s*sizes?/i, group: 1, direction: 1 },
  { re: /size\s+down\s+(\d+|one|two|three)\s*band\s*sizes?/i, group: 1, direction: -1 },
  { re: /(?:size|go|order)\s+up\s+(?:a|one)\s+band\s+size/i, fixed: 1, direction: 1 },
  { re: /(?:size|go|order)\s+down\s+(?:a|one)\s+band\s+size/i, fixed: 1, direction: -1 },
  { re: /runs?\s+small\s+in\s+the\s+band/i, fixed: 1, direction: 1 },
  { re: /runs?\s+(?:large|big)\s+in\s+the\s+band/i, fixed: 1, direction: -1 },
  { re: /\bband\s+runs?\s+small\b/i, fixed: 1, direction: 1 },
  { re: /\bband\s+runs?\s+(?:large|big)\b/i, fixed: 1, direction: -1 },
];

/**
 * @param {string} fullText
 * @returns {{direction:1|-1, magnitude:number, matchedText:string}|null}
 */
function parseBandAdjustment(fullText) {
  const text = fullText || '';
  for (const pattern of _fipBandPatterns) {
    const re = new RegExp(pattern.re.source, 'gi');
    let match;
    while ((match = re.exec(text))) {
      // Phase 374: a band step paired with the opposite cup step is a sister
      // size explained, not an instruction. Exquisite Form's own store prints
      // "Simply go up a band size and down a cup size, or you can also go down
      // a band size and up a cup size for a comparable fit" on every bra, and
      // was read as "go up a band" (38D shown as 40D).
      if (_fipSisterSizeFollows(text.slice(match.index + match[0].length), pattern.direction)) continue;
      // Phase 382 (S8): a claim the text itself says not to follow ("size
      // down one band size is not recommended", "don't size up a band") is
      // never applied, and a step past three sizes is not read as one.
      if (_fipClaimNegated(text, match)) continue;
      const magnitude = pattern.fixed != null ? pattern.fixed : _fipWordToNumber(match[pattern.group]);
      if (magnitude && magnitude <= _FIP_MAX_CLAIM_STEPS) return { direction: pattern.direction, magnitude, matchedText: match[0].trim() };
    }
  }
  return null;
}

// Phase 382 (S8): the most sizes a listing's own claim may move her, the
// largest its number words name. "Size up 6 band sizes" is not read at all.
var _FIP_MAX_CLAIM_STEPS = 3;

// Phase 382 (S8): the claim at `match`, negated within its own sentence:
// "don't", "do not", "never", "no need to", "not", "shouldn't" just before
// it, or "is not recommended", "isn't necessary" and the like just after.
// The same test as cupInstructionParser.js _cipClaimNegated().
var _FIP_NEGATED_BEFORE = /\b(?:do\s+not|don'?t|does\s+not|doesn'?t|did\s+not|didn'?t|never|no\s+need\s+to|not|nor|without|should\s+not|shouldn'?t|need\s+not|needn'?t|won'?t\s+need\s+to|will\s+not\s+need\s+to|avoid)\s+(?:[a-z'-]+\s+){0,2}$/i;
var _FIP_NEGATED_AFTER = /^[^.!?;]{0,24}?\b(?:is|are|was|were)?\s*(?:not|n't)\s+(?:recommended|necessary|needed|required|advised)\b/i;
function _fipClaimNegated(text, match) {
  const before = text.slice(Math.max(0, match.index - 60), match.index).split(/[.!?;]/).pop();
  const after = text.slice(match.index + match[0].length);
  return _FIP_NEGATED_BEFORE.test(before) || _FIP_NEGATED_AFTER.test(after);
}

// "... and down a cup size", "..., then go up one cup size": the cup step
// opposite a band step, right after it.
function _fipSisterSizeFollows(rest, bandDirection) {
  const m = /^\s*(?:,|and|then|,\s*and|,\s*then)\s+(?:(?:go|size|order)\s+)?(up|down)\s+(?:a|one|1)\s+cup(?:\s+size)?/i.exec(rest);
  if (!m) return false;
  return (m[1].toLowerCase() === 'up' ? 1 : -1) === -bandDirection;
}

// Real, common conditional phrasing — gated on "if"/"consider", i.e. a
// condition or suggestion the user (not this app) has to evaluate.
// Deliberately never produces a direction/magnitude the caller could
// mistake for something to auto-apply — only a ready-to-display note.
var _fipConditionalPatterns = [
  { re: /if\s+you'?re?\s+between\s+sizes,?\s+(?:we\s+recommend\s+)?siz(?:e|ing)\s+up/i, note: "This listing suggests sizing up if you're between sizes." },
  { re: /if\s+you'?re?\s+between\s+sizes,?\s+(?:we\s+recommend\s+)?siz(?:e|ing)\s+down/i, note: "This listing suggests sizing down if you're between sizes." },
  { re: /if\s+in\s+between\s+sizes,?\s+siz(?:e|ing)\s+up/i, note: "This listing suggests sizing up if you're between sizes." },
  { re: /if\s+in\s+between\s+sizes,?\s+siz(?:e|ing)\s+down/i, note: "This listing suggests sizing down if you're between sizes." },
  { re: /consider\s+sizing\s+up(?:\s+for\s+a\s+(?:looser|roomier)\s+fit)?/i, note: 'This listing suggests considering sizing up for a looser fit.' },
  { re: /consider\s+sizing\s+down(?:\s+for\s+a\s+(?:snugger|tighter)\s+fit)?/i, note: 'This listing suggests considering sizing down for a snugger fit.' },
  { re: /you\s+may\s+want\s+to\s+size\s+up/i, note: 'This listing suggests you may want to size up.' },
  { re: /you\s+may\s+want\s+to\s+size\s+down/i, note: 'This listing suggests you may want to size down.' },
];

/**
 * @param {string} fullText
 * @returns {{note:string, matchedText:string}|null}
 */
function parseConditionalInstruction(fullText) {
  const text = fullText || '';
  for (const pattern of _fipConditionalPatterns) {
    const match = text.match(pattern.re);
    if (match) return { note: pattern.note, matchedText: match[0].trim() };
  }
  return null;
}

// Real but non-specific retailer copy — no dimension, no direction
// magnitude, nothing this app can responsibly act on. Checked against
// text with any already-matched band-adjustment span removed (see
// parseFitInstructions below), so "the band runs small" surfaces ONLY
// as the specific band adjustment, not also as a redundant vague note
// about the same underlying claim.
var _fipVaguePatterns = [
  { re: /\bruns?\s+small\b/i, note: 'This listing mentions that it runs small.' },
  { re: /\bruns?\s+(?:large|big)\b/i, note: 'This listing mentions that it runs large.' },
  { re: /\btrue\s+to\s+size\b/i, note: 'This listing describes the fit as true to size.' },
];

/**
 * @param {string} fullText
 * @returns {{note:string, matchedText:string}|null}
 */
function parseVagueSignal(fullText) {
  const text = fullText || '';
  for (const pattern of _fipVaguePatterns) {
    const match = text.match(pattern.re);
    if (match) return { note: pattern.note, matchedText: match[0].trim() };
  }
  return null;
}

/**
 * Combines all three categories in one call — the shape callers (e.g.
 * styleAdjustment.js) actually want. Band adjustment is checked first;
 * its matched span is removed before the vague scan runs, so a single
 * underlying claim ("the band runs small") is never double-reported as
 * both a specific adjustment AND a generic vague note. Conditional and
 * vague are otherwise independent — a listing can genuinely carry both
 * ("This runs small. If you're between sizes, we recommend sizing
 * up.") and both notes are worth surfacing.
 *
 * Phase 382 (S7): the cup claim a caller applied is removed from the vague
 * scan too, so "runs small in the cup" is not shown again as "This listing
 * mentions that it runs small."
 *
 * @param {string} fullText
 * @param {string[]} [appliedElsewhere] - claims another reader applied (the cup claim's matched text)
 * @returns {{
 *   bandAdjustment: {direction:1|-1, magnitude:number, matchedText:string}|null,
 *   conditional: {note:string, matchedText:string}|null,
 *   vague: {note:string, matchedText:string}|null
 * }}
 */
function parseFitInstructions(fullText, appliedElsewhere) {
  const text = fullText || '';
  const bandAdjustment = parseBandAdjustment(text);
  const textForVagueScan = [bandAdjustment && bandAdjustment.matchedText, ...(appliedElsewhere || [])]
    .filter(Boolean).reduce((rest, claim) => rest.replace(claim, ''), text);

  return {
    bandAdjustment,
    conditional: parseConditionalInstruction(text),
    vague: parseVagueSignal(textForVagueScan),
  };
}

/**
 * Phase 414 (rule C, Dan's answer 3 at the merge of Phase 409): the store's own
 * fit field, as one line for the card. "As a line only, from the store's own
 * fit field, never from reviews, never moving her size." So this is apart
 * from everything above: nothing it returns reaches parseFitInstructions(),
 * the product's text, or any sizing step. content.js readStoreFitNote() hands
 * it the field's statements as the store printed them (Nordstrom's "Size info"
 * list, Macy's "Fit Tip:" bullet; siteAdapters.js `storeFitField`), and the
 * popup prints `line` under the card's own line.
 *
 * Only three things are said: true to size, runs small, runs large, of the cup,
 * the band, or the bra as a whole. The store's advice to order another size is
 * not repeated, so the line never reads as an instruction against her measured
 * size; "go up a size" with nothing else is said as the store's advice. A
 * statement saying none of these (a band that "fits snug", "if between sizes")
 * says nothing here.
 *
 * @param {string[]} statements - the field's items, as printed
 * @param {string} store - the store's name, as the card names it
 * @returns {{store:string, by:('store'|'fit experts'|'brand'), statements:Array<{says:string, part:(string|null), text:string}>, line:string}|null}
 */
function storeFitNoteFrom(statements, store) {
  if (!store || !Array.isArray(statements)) return null;
  const read = [];
  let by = 'store';
  statements.forEach((raw) => {
    const text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!text || text.length > 200) return;
    if (/\bfit experts? says?\b/i.test(text)) by = 'fit experts';
    else if (/\bthe brand says\b/i.test(text) && by === 'store') by = 'brand';
    text.split(/[;.]\s*/).forEach((clause) => {
      const c = clause.toLowerCase();
      const says = /\bruns? (slightly |a bit |a little )?small\b/.test(c) ? 'runs small'
        : /\bruns? (slightly |a bit |a little )?large\b/.test(c) ? 'runs large'
        : /\btrue to size\b/.test(c) ? 'true to size'
        : /^(fit tip: )?go up (a|one) size\b/.test(c) ? 'go up a size'
        : /^(fit tip: )?go down (a|one) size\b/.test(c) ? 'go down a size'
        : null;
      if (!says) return;
      const part = /\bcups?\b/.test(c) ? 'cup' : (/\bband\b/.test(c) ? 'band' : null);
      if (!read.some((r) => r.says === says && r.part === part)) read.push({ says, part, text });
    });
  });
  if (!read.length) return null;
  // One statement per part: a direction outranks "true to size" for the same part.
  const byPart = new Map();
  read.forEach((r) => {
    const had = byPart.get(r.part);
    if (!had || (had.says === 'true to size' && r.says !== 'true to size')) byPart.set(r.part, r);
  });
  const kept = [...byPart.values()];
  const subject = by === 'fit experts' ? `${_fipPossessive(store)} fit experts say` : `${store} says`;
  const brand = by === 'brand' ? 'the brand calls ' : '';
  const what = (r) => {
    const thing = r.part ? `the ${r.part}` : 'this';
    if (r.says === 'go up a size' || r.says === 'go down a size') return `to ${r.says}`;
    if (brand) return `${brand}${thing} ${r.says.replace(/^runs /, 'running ')}`;
    return r.says === 'true to size' ? `${thing} ${r.part ? 'is' : 'runs'} true to size` : `${thing} ${r.says}`;
  };
  let line;
  const parts = kept.filter((r) => r.part);
  if (parts.length === 2 && parts.every((r) => r.says === 'true to size') && kept.length === 2) {
    line = `${subject} the band and cup are true to size.`;
  } else {
    // A direction leads, the cup before the band.
    const order = kept.slice().sort((a, b) => (a.says === 'true to size') - (b.says === 'true to size') || (a.part === 'cup' ? -1 : 0) - (b.part === 'cup' ? -1 : 0));
    line = `${subject} ${order.slice(0, 2).map(what).join(' and ')}.`;
  }
  return { store, by, statements: kept, line };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseBandAdjustment, parseConditionalInstruction, parseVagueSignal, parseFitInstructions, storeFitNoteFrom };
}
