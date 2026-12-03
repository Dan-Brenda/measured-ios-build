/**
 * Measured — cup ladder declaration and conversion
 *
 * Roadmap item 5d. Seven brands were deferred over several sessions for the
 * same reason: they sell in a cup ladder that is not this project's, so their
 * labels cannot be compared with a size this project computes. Each deferral
 * was correct and each was convertible; what was missing was anywhere for a
 * brand entry to SAY which ladder its labels sit on.
 *
 * This project's own ladder is the standard settled in CUP-LADDER-RESOLUTION.md
 * against (now) eight independent sources: one inch of bust-minus-band per
 * letter, starting at AA for zero and A for one inch.
 *
 * THE TWO SHAPES ARE DELIBERATELY SEPARATE AND MUST STAY SEPARATE. They are
 * different problems with different failure modes, and collapsing them into
 * one "cup adjustment" field would hide the second one:
 *
 *   1. VOCABULARY. A different set of letters entirely, resolved by LOOKUP.
 *      UK sizing runs D, DD, E, F, FF, G, GG, H, HH, J, JJ, K. A label like
 *      "32FF" is visibly not ours, so this shape announces itself.
 *
 *   2. ZERO OFFSET. The SAME letters, in the same order, one inch apart, but
 *      starting from a different difference, resolved by an OFFSET. A brand
 *      whose A sat at a six inch difference where ours is one would be ours
 *      shifted five letters: its 32C would be our 32H. NOTHING ABOUT THE
 *      LABEL LOOKS FOREIGN. This is the dangerous one, and it is the reason a
 *      letter-vocabulary check alone is not enough.
 *
 *      No brand declares this shape today. It was built for Prima Donna
 *      (Phase 87), whose chart puts A at six inches. Phase 196 found that
 *      chart subtracts the measured under-bust, not the band size, and that
 *      its US letters are ours, so the declaration was retired
 *      (`_cup_ladder_retired_phase_196` in brands.json). Before declaring an
 *      offset, check which measurement a brand's chart subtracts.
 *
 * A brand with no `cup_ladder` is on the standard ladder. That is the honest
 * default rather than a convenient one: every brand already researched had its
 * zero point checked, and the ones that failed are exactly the ones this module
 * exists for.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as the rest of
 * src/*.js.
 */

const _clFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
const _clCupLetters = _clFitEngine ? _clFitEngine.CUP_LETTERS : CUP_LETTERS;

const LADDER_STANDARD = 'standard';
const LADDER_VOCABULARY = 'vocabulary';
const LADDER_ZERO_OFFSET = 'zero_offset';

/**
 * Named letter vocabularies, paired POSITIONALLY with this project's own
 * letters. The operative copy lives here, in code; `brands.json`'s
 * `international_cup_conversion` holds the same pairing as the sourced
 * provenance record naming where it came from. `cupLadder.test.js` asserts the
 * two are identical, so the code and the evidence cannot drift apart.
 *
 * Confirmed FOUR times independently: Freya and Elomi publish identical
 * tables, Parfait prints the pairs in every Shopify variant name, and
 * Bravissimo prints them inside its own size selector.
 */
const CUP_VOCABULARIES = {
  uk: {
    theirs: ['B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
  },
  // Ours in every position but one: an F where this project says DDD. Sourced
  // from Fleur du Mal's own published cross-reference table, which lines its
  // labels up against UK, Europe, Australia, France, Italy and Japan in one
  // grid. Its F sits in the UK-E column and its G in the UK-F column, and UK E
  // is our DDD. A single-letter vocabulary difference is still a vocabulary
  // difference: read as our own, a "32F" would be a cup this project never
  // produces and would simply fail to match, which is a quieter failure than
  // a zero offset's (a label that matches wrongly) but a failure all the same.
  us_f_for_ddd: {
    theirs: ['B', 'C', 'D', 'DD', 'F', 'G'],
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G'],
  },
  // The same single substitution as us_f_for_ddd above, carried out to both
  // ends of what one brand really sells: an AA and an A below it, an H above
  // it. Every letter but F is ours meaning ours.
  //
  // Sourced from SKIMS, Phase 338, closing the flag Phase 106 recorded and
  // Phase 334 found backwards. The entry it replaces reached its mapping by
  // CHAINING SKIMS's own US-to-UK column with this project's UK-to-US table,
  // which put SKIMS's F at our G, its G at our I and its H at our K. Three of
  // SKIMS's own artifacts say otherwise, and each was read first-hand:
  //
  //   - ITS SKUS, which are what the shopper actually buys through. Across
  //     every bra listing in SKIMS's own sitemap (548 fetched, 215 SKIMS-own
  //     band/cup listings, read 2026-09-22), the size printed "32 F" ships
  //     under a SKU ending -32DDD and "32 G" under -32DDDD: 1,285 F cells and
  //     832 G cells, with no exception on any SKIMS-own listing. (The 51 F
  //     cells on the eight NikeSKIMS co-branded listings carry Nike's own
  //     article numbers, IR5029-233-32F, which encode the printed label rather
  //     than SKIMS's cup code. They neither confirm nor contradict.)
  //   - TWO LABEL VINTAGES THAT NEVER MEET. 213 of those 215 listings print
  //     A..DD, F, G, H. The other two print A..DD, DDD, DDDD, H and no F or G
  //     at all, under identical SKU suffixes. NOT ONE LISTING PRINTS BOTH DDD
  //     AND F. Eight letters either way, same SKUs: one ladder, relabelled.
  //   - ITS OWN BUST GRID (skims.com/pages/size-guides-bras), one inch per
  //     step, which puts F exactly one step above DD -- the slot this project
  //     calls DDD.
  //
  // The single source that says otherwise is the size guide's own US/UK/EU/AUS
  // cup conversion table, which lists DDD and F as separate US rows. It is a
  // generic reference chart pasted onto the page: its UK column repeats the US
  // letter at F, G and H (a real UK F is our G), and it omits DDDD, which the
  // SKUs show is a size SKIMS sells. Brand artifact against brand artifact,
  // and the one the garments ship under wins -- the same resolution
  // `soma.published_chart_cup_column_conflict` already records.
  //
  // WHY ITS OWN KEY AND NOT A WIDENING OF us_f_for_ddd. The two agree on every
  // letter both declare, and cupLadder.test.js pins that. But Fleur du Mal, the
  // brand us_f_for_ddd is sourced from, prints no AA, no A and no H, and
  // widening its key would state a pairing no Fleur du Mal source evidences.
  // That is the same reason f_between_ddd_and_g_through_k is separate from
  // f_between_ddd_and_g rather than an extension of it.
  us_f_for_ddd_aa_through_h: {
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H'],
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
  },
  // The same single substitution again, from A up to K: every letter but F is
  // ours meaning ours. Sourced from Glamorise, Phase 364 (Dan's decision on
  // Phase 363's open item), all read on 2026-09-26 on glamorise.com:
  //
  //   - ITS SIZE CHART, served in every product page before any click
  //     (MagicLift Original Support Bra): the US cup column prints A, B, C, D,
  //     DD, "F (or DDD)", G, H, I, J, K. "F (or DDD)" is the only alias.
  //   - ITS FIT GUIDE AND CALCULATOR FAQ: "1 = A 2 = B 3 = C 4 = D 5 = DD
  //     6 = DDD, or F 7 = G 8 = H 9 = I 10 = J 11 = K 12 = L", one inch per
  //     letter, which is this project's ladder letter for letter.
  //   - ITS CALCULATOR'S DATA (size-calculator.json, 335 cells): every letter
  //     is the bust minus the entered band on A B C D DD F G H I J K, and it
  //     never answers DDD or L.
  //   - ITS CATALOGUE (products.json, 151 products): B C D DD F G H I J K,
  //     with no DDD and no A sold; its SKUs encode the printed letter
  //     (1265BLU36F).
  //
  // WHY ITS OWN KEY AND NOT A WIDENING. It agrees with us_f_for_ddd and
  // us_f_for_ddd_aa_through_h on every letter they declare (cupLadder.test.js
  // pins that), but neither reaches I, J or K, which Glamorise sells widely, and
  // toStandardCup() calls a letter past a key unknown. Widening either would
  // state a pairing for letters Fleur du Mal or SKIMS never print. It stops at
  // K, the last letter Glamorise sells: L is printed in the FAQ, never answered
  // by the calculator and never sold.
  //
  // WHAT THIS DOES NOT SETTLE: Glamorise's BAND is measured over the bust
  // (brands.json glamorise.band_formula), so its letters line up with ours
  // while the body behind a label may not. This key names each printed letter
  // on our ladder; it says nothing about which size a body gets.
  us_f_for_ddd_a_through_k: {
    theirs: ['A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H', 'I', 'J', 'K'],
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'],
  },
  // Ours in every position but two: a bare E where this project says DD, and
  // a bare F where it says DDD. Everything else (A, B, C, D, G, H) is
  // character-for-character identical AND means the same size, which is what
  // makes the two that differ dangerous: nothing about a "32E" announces
  // itself as foreign, and this project has no plain E at all, so an
  // unconverted one fails to match rather than matching wrongly.
  //
  // CONSOLIDATED Phase 94 from three separately-named keys, 'fr' (Simone
  // Perele, Phase 90), 'eu_sequential' (Hanro, Phase 92) and
  // 'e_f_for_dd_ddd' (Montelle, Phase 93), which were verified byte-identical
  // in their operative mapping before being merged: zero conflicts on any
  // letter all three declared. Named for the SUBSTITUTION rather than a
  // country, the same convention 'us_f_for_ddd' above already uses, because
  // the three confirming brands are French, Swiss and Canadian respectively
  // and that spread is itself the evidence the shape is not regional.
  //
  // THREE INDEPENDENT SOURCES, EACH A DIFFERENT KIND OF EVIDENCE, and the
  // per-brand detail stays in each entry's own `cup_ladder.evidence` in
  // brands.json rather than being flattened into this shared table:
  //   - Simone Perele: its own product-page "Equivalences" tab, an explicit
  //     printed USA-to-FR cup table.
  //   - Hanro: its generic size-guide chart labels the row "DD/E" while the
  //     real product option is a bare "E", cross-checked against live
  //     Shopify variant data across its underwire and t-shirt-bra lines.
  //   - Montelle: a conversion table with a column literally labelled
  //     "Montelle" standing next to one labelled "US", diverging at exactly
  //     these two letters, plus a live fit-calculator cross-check.
  //
  // Consolidating the MAPPING is not the same as discarding the independent
  // evidence for it, and this table is deliberately not the place that
  // evidence lives. Note also that this key covers A-H while Hanro's own
  // catalogue only ever evidenced A-E; that narrower observed range is
  // recorded in Hanro's entry, not by truncating a pairing three brands
  // confirm. See the Phase 94 report for why that widening is inert for
  // Hanro in practice.
  //
  // Sharing this key still does NOT license assuming it for an
  // unresearched brand: every new brand checks band and cup independently
  // against its own real source, exactly as before. Consolidation removed
  // duplicate code, not future verification work.
  e_f_for_dd_ddd: {
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
  },
  // A different shape from every vocabulary above: the brand does not swap
  // in a foreign letter, it prints BOTH systems joined in one string, on the
  // actual selectable size option, not just in a reference chart. Sourced
  // from Honey Birdette's own live Shopify variant data (checked across
  // three real US PDPs): its CUP option runs A, B, C, D, DD/E, DDD/F, G, H.
  // Six of the eight are literally our own letters; the other two disclose
  // both readings up front rather than hiding one, which is the opposite of
  // a false cognate. It still needs a ladder entry, because the literal
  // string "DD/E" does not equal "DD" by exact match, so a computed DD
  // recommendation would otherwise find no matching option on this brand's
  // own page despite meaning exactly the same size.
  //
  // Named for the shape (a slash-joined dual label), not the brand or the
  // country, since another brand could plausibly do the same self-disclosing
  // thing. This project has ONE source for it regardless, and the standing
  // non-inheritance rule applies the same as every other vocabulary here.
  dual_label: {
    theirs: ['A', 'B', 'C', 'D', 'DD/E', 'DDD/F', 'G', 'H'],
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
  },
  // A different shape again: not a SUBSTITUTION but an INSERTION. The brand
  // prints DDD and F side by side, then G and H, where this project goes from
  // DDD straight to G. B to DDD are ours; from F upward every letter sits one
  // position further along than the same letter does on ours, so its F is our
  // G, its G is our H and its H is our I. Contrast us_f_for_ddd above, whose F
  // REPLACES DDD: pointed at this shape it would call an F our DDD, a size
  // small and wrong rather than merely unmatched.
  //
  // Sourced from Torrid, Phase 134, closing the deferral Phase 115 recorded.
  // Torrid publishes no cross-system table and no per-cup inch value, so this
  // pairing rests on the SHAPE of its own live-verified 80-cell grid rather
  // than on a printed equivalence, and that is said plainly:
  //   - Every row of the grid is a window onto one shared full-bust ladder,
  //     and each of Torrid's letters occupies exactly one step of it, F, G and
  //     H included. B to H are eight consecutive sizes: no gap, no half step.
  //   - Phase 115's two candidates both put F at our G (a UK F is our G too).
  //     They differ only on G and H. Read as UK letters those are our I and K,
  //     two-letter jumps the one-step grid contradicts; read as our own G and
  //     H, the grid's two steps from DDD to G would be one letter on ours.
  //     Only the positional pairing below fits Torrid's own data.
  //
  // WHAT THIS DOES NOT CLAIM: anything about inches. Torrid's cup columns are
  // about 1.5in wide and do not reduce to (full bust - band), which is why its
  // grid, in its own letters, stays authoritative for which size a body gets.
  // This table says only what each printed letter is CALLED on our ladder.
  //
  // Cacique / Lane Bryant's entry records the same eight letters, with a
  // per-inch calculator that agrees (7in = F = our G). Under the standing
  // non-inheritance rule that is corroboration, not Torrid's source, and it
  // does not declare Cacique: that entry's ladder runs on to I, J and K, which
  // this key does not reach because no brand on it evidences them yet.
  // Cacique now declares its own key, directly below (Phase 135).
  f_between_ddd_and_g: {
    theirs: ['B', 'C', 'D', 'DD', 'DDD', 'F', 'G', 'H'],
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
  },
  // The same inserted F, carried on past H to I, J and K. B to DDD are ours;
  // from F upward every letter is one further along than the same letter on
  // ours, so its F is our G and its K is our L.
  //
  // Sourced from Cacique / Lane Bryant, Phase 135, closing the flag Phase 124
  // recorded. Unlike Torrid, this pairing does not rest on a grid's shape: it
  // is read off an INCH VALUE per letter. Cacique's live Bra Size Calculator
  // derives the cup from (bust - band) in whole inches, and its own source
  // switches 2=B, 3=C, 4=D, 5=DD, 6=DDD, 7=F, 8=G, 9=H, 10=I, 11=J, 12=K. This
  // project's ladder is one inch per letter from AA at zero, so a letter's
  // CUP_LETTERS index IS its inch difference, and each pair below is the two
  // letters that mean the same number of inches. Eleven consecutive integers,
  // one letter each: no gap, no half step. Exhaustively checked in Phase 124
  // (805 calculator combinations, zero mismatches) and the source re-read live
  // in Phase 135.
  //
  // WHY ITS OWN KEY AND NOT A WIDENING OF THE ONE ABOVE. The two agree on
  // every letter both declare, and cupLadder.test.js pins that. But Torrid
  // prints no I, J or K, and widening its key would state a pairing for
  // letters no Torrid source evidences, which the non-inheritance rule
  // exists to stop. Phase 94 merged keys that were byte-identical; these are
  // not, and Hanro's widening under that merge is recorded as a real change
  // in behaviour rather than a free one.
  //
  // WHAT THIS DOES NOT FIX: Cacique takes the cup from the RAW band
  // measurement, the engine from the rounded band, so at odd measurements
  // the engine's cup is a letter small whatever the ladder says. That is
  // engine work recorded in the entry, not a vocabulary question. PHASE 139
  // did that work: Cacique declares band_formula.cup_from_raw_band, read by
  // brandFormula.js's rawBandCupStep. Nothing here changed for it.
  f_between_ddd_and_g_through_k: {
    theirs: ['B', 'C', 'D', 'DD', 'DDD', 'F', 'G', 'H', 'I', 'J', 'K'],
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L'],
  },
  // UK letters from A, and STOPPING AT F on purpose. B to F pair exactly as
  // 'uk' above pairs them; the differences are that this key starts at A,
  // which 'uk' does not carry, and that it names nothing past F.
  //
  // Sourced from Agent Provocateur, Phase 182, closing Phase 175's stop. Its
  // US store sells the UK store's garments under the UK store's labels (same
  // item codes, same selectors) and says so on the US page itself ("UK 32E").
  // Its own size guide converts them: AP 6 is UK 38DD / US 38DD/E and AP 7 is
  // UK 38E / US 38DDD/F, and two US product pages print "UK 32E / US
  // 32DDD/F". A to DD are the same letters in both systems. F is not converted
  // by anything the brand prints; it sits in the brand's UK column one step
  // after E, and every reading of the ladder on file puts it at UK F, our G.
  //
  // WHY G IS ABSENT. The brand sells G on 15 of 148 bras and no FF anywhere,
  // and nothing it prints converts its G. A UK G with FF simply not made is our
  // I; a G that is the size after F is our H. No source separates the two, so
  // an Agent Provocateur G resolves as unknown and fails to match rather than
  // matching one of two sizes wrongly. Add it only on evidence that does.
  //
  // The zero point is brand-asserted only: the brand publishes no bust or
  // underbust measure, so step 7 (b) cannot be run, as for CUUP.
  uk_through_f: {
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E', 'F'],
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
  },
};

/**
 * Normalise a brand entry's declaration into a descriptor this module's own
 * functions take. Absent or malformed means standard, never a guess.
 *
 * @param {object|null} brandEntry
 * @returns {{kind:string, system?:string, offsetLetters?:number}}
 */
function resolveCupLadder(brandEntry) {
  const declared = brandEntry && brandEntry.cup_ladder;
  if (!declared || !declared.kind || declared.kind === LADDER_STANDARD) {
    return { kind: LADDER_STANDARD };
  }
  if (declared.kind === LADDER_VOCABULARY && CUP_VOCABULARIES[declared.system]) {
    return { kind: LADDER_VOCABULARY, system: declared.system };
  }
  if (declared.kind === LADDER_ZERO_OFFSET && typeof declared.offset_letters === 'number') {
    return { kind: LADDER_ZERO_OFFSET, offsetLetters: declared.offset_letters };
  }
  // A declaration this module does not understand is NOT silently treated as
  // standard-and-fine: that would be the false-cognate failure all over again,
  // with the brand having tried to warn us. It is surfaced as unusable.
  return { kind: LADDER_STANDARD, malformed: true };
}

function _clResult(index) {
  // Shared with fitEngine's Phase 86 contract: an index past the end of the
  // ladder is reported, never clamped into a plausible-looking letter.
  if (index < 0) return { cup: null, outOfRange: 'below' };
  if (index > _clCupLetters.length - 1) {
    return { cup: null, outOfRange: 'beyond', standardIndex: index };
  }
  return { cup: _clCupLetters[index], standardIndex: index };
}

/**
 * A brand's own cup letter, expressed on this project's ladder.
 *
 * @param {string} brandCup - the letter as the BRAND prints it
 * @param {{kind:string, system?:string, offsetLetters?:number}} ladder
 * @returns {{cup:string|null, standardIndex?:number, outOfRange?:string, unknown?:boolean}}
 */
function toStandardCup(brandCup, ladder) {
  if (!brandCup) return { cup: null, unknown: true };
  const spec = ladder || { kind: LADDER_STANDARD };

  if (spec.kind === LADDER_VOCABULARY) {
    const vocab = CUP_VOCABULARIES[spec.system];
    const at = vocab.theirs.indexOf(brandCup);
    if (at === -1) return { cup: null, unknown: true };
    const ourLetter = vocab.ours[at];
    const index = _clCupLetters.indexOf(ourLetter);
    // UK HH and above convert to L, M, N, O, which this project's ladder does
    // not reach. Reported honestly rather than clamped; see roadmap 5b.
    if (index === -1) return { cup: null, outOfRange: 'beyond', beyondAs: ourLetter };
    return { cup: ourLetter, standardIndex: index };
  }

  if (spec.kind === LADDER_ZERO_OFFSET) {
    const at = _clCupLetters.indexOf(brandCup);
    if (at === -1) return { cup: null, unknown: true };
    return _clResult(at + spec.offsetLetters);
  }

  const at = _clCupLetters.indexOf(brandCup);
  if (at === -1) return { cup: null, unknown: true };
  return { cup: brandCup, standardIndex: at };
}

/**
 * The inverse: this project's cup letter, expressed as the BRAND would print
 * it. Needed to match a recommendation against a listing's own size options.
 *
 * @param {string} standardCup
 * @param {{kind:string, system?:string, offsetLetters?:number}} ladder
 * @returns {{cup:string|null, unknown?:boolean, outOfRange?:string}}
 */
function toBrandCup(standardCup, ladder) {
  if (!standardCup) return { cup: null, unknown: true };
  const spec = ladder || { kind: LADDER_STANDARD };

  if (spec.kind === LADDER_VOCABULARY) {
    const vocab = CUP_VOCABULARIES[spec.system];
    const at = vocab.ours.indexOf(standardCup);
    if (at === -1) return { cup: null, unknown: true };
    return { cup: vocab.theirs[at] };
  }

  if (spec.kind === LADDER_ZERO_OFFSET) {
    const at = _clCupLetters.indexOf(standardCup);
    if (at === -1) return { cup: null, unknown: true };
    const shifted = at - spec.offsetLetters;
    if (shifted < 0) return { cup: null, outOfRange: 'below' };
    if (shifted > _clCupLetters.length - 1) return { cup: null, outOfRange: 'beyond' };
    return { cup: _clCupLetters[shifted] };
  }

  const at = _clCupLetters.indexOf(standardCup);
  if (at === -1) return { cup: null, unknown: true };
  return { cup: standardCup };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LADDER_STANDARD,
    LADDER_VOCABULARY,
    LADDER_ZERO_OFFSET,
    CUP_VOCABULARIES,
    resolveCupLadder,
    toStandardCup,
    toBrandCup,
  };
}
