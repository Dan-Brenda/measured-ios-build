/**
 * Measured — explicit cup-magnitude claim parser
 *
 * NO LONGER WIRED INTO SIZING, and the reason is worth keeping. Its
 * output used to override styleModifiers.json's static cupShift, which
 * moved a real 34D shopper to 34DDD on the strength of "adds up to 2 cup
 * sizes". Phase 57 removed that override; Phase 58 explained why every
 * pattern below made it inevitable. All four are "add" verbs with the
 * GARMENT as the actor: this is, in its entirety, an appearance-claim
 * parser, and appearance is not a size. cupInstructionParser.js owns
 * that category now and reports it as a note.
 *
 * Kept, tested and correct at what it actually does: reading the claim
 * was never the error, acting on it as an instruction was.
 *
 * Push-up-family styles carry a generic static cupShift in
 * styleModifiers.json (e.g. "+1 cup letter"), but a specific product's
 * own copy sometimes states an explicit number ("adds up to 2 cup
 * sizes", "Add-2-Cups"). This module ONLY recognizes explicit
 * numeric claims — it deliberately does not interpret vague marketing
 * copy ("legendary lift", "maximum support") as a magnitude, and never
 * will; that's a different, much harder problem this project isn't
 * taking on.
 *
 * Pure and Node-testable — no DOM, no dependency on any other module.
 */

const _mpNumberWords = { one: 1, two: 2, three: 3, four: 4 };

function _mpWordToNumber(token) {
  const n = parseInt(token, 10);
  return Number.isNaN(n) ? (_mpNumberWords[token.toLowerCase()] || null) : n;
}

// Ordered most-specific-first; the first pattern to match wins.
const _mpPatterns = [
  { re: /adds?\s+up\s+to\s+(\d+|one|two|three|four)\s+cup\s*sizes?/i, group: 1 },
  { re: /add-(\d+)-cups?/i, group: 1 }, // e.g. VS's own "Add-2-Cups" product-name convention
  { re: /adds?\s+a\s+full\s+cup(?:\s*size)?/i, fixed: 1 },
  { re: /adds?\s+(\d+|one|two|three|four)\s+cup\s*sizes?/i, group: 1 }, // "adds 2 cup sizes" (no "up to")
];

/**
 * @param {string} fullText
 * @returns {{magnitude:number, matchedText:string}|null}
 */
function parseMagnitude(fullText) {
  const text = fullText || '';
  for (const pattern of _mpPatterns) {
    const match = text.match(pattern.re);
    if (!match) continue;
    const magnitude = pattern.fixed != null ? pattern.fixed : _mpWordToNumber(match[pattern.group]);
    if (magnitude) return { magnitude, matchedText: match[0].trim() };
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseMagnitude };
}
