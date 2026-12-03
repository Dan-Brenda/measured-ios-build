/**
 * Measured — a size the shopper picks, layered over the calculated one
 *
 * Phase 237, scope item 3c. "Edit measurements" re-runs the calculation from
 * new numbers. This is a different thing: a shopper who already knows their size,
 * or disagrees with ours, picks one and sees what this listing says about THAT
 * size, while the size Measured calculated stays on screen, labelled as the
 * calculation.
 *
 * A layer, never a replacement. Nothing here computes a size from measurements,
 * and nothing in the measurements -> base size -> style adjustment -> grid
 * projection pipeline reads it. The popup renders the calculated result exactly
 * as before and then, only when a choice is active, lays this on top.
 *
 * What is recomputed for the chosen size, rather than relabelled:
 *   - stock: the chosen size looked up in this listing's own grid, the same
 *     readers the calculated size uses. A chosen size is never substituted
 *     away: if the listing does not offer it, that is the answer.
 *   - confidence: how far the choice is from the calculated size, on the same
 *     relation vocabulary sizeAvailability.js already rates substitutes with,
 *     and never higher than the calculated size's own rating. A sister size of
 *     a "Possible Match" is not a "Strong Match".
 *   - nearby sizes: stepped from the chosen size, against the same grid.
 *
 * Persistence, decided rather than left implicit: per product page (the URL
 * without its #fragment), in chrome.storage.session, until the shopper goes
 * back to the calculated size, saves new measurements, or the browser closes.
 * Never chrome.storage.local, so a choice is never written to disk and never
 * outlives the browsing session it was made in.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as
 * sizeAvailability.js. No em or en dashes in any composed copy.
 */

const _soNode = typeof module !== 'undefined' && module.exports;
const _soFitEngine = _soNode ? require('./fitEngine') : null;
const _soSizeAvailability = _soNode ? require('./sizeAvailability') : null;
const _soAlphaAvailability = _soNode ? require('./alphaSizeAvailability') : null;
const _soK = _soNode ? require('./sizingConstants') : SIZING_CONSTANTS;
// Phase 408: src/badgeCopy.js storeLabelFor(), the card's one wording for her size in
// the store's label. Looked up when called: in the popup badgeCopy.js loads after this file.
const _soStoreLabelFor = (own, store) => {
  const fn = _soNode ? require('./badgeCopy').storeLabelFor : (typeof storeLabelFor === 'function' ? storeLabelFor : null);
  return fn ? fn(own, store) : null;
};
const _soValidBands = _soFitEngine ? _soFitEngine.VALID_BANDS : VALID_BANDS;
// Phase 364, Part 4: the bands below the ladder a body can be named at (Phase
// 360), so a shopper sized there can choose around her own band.
const _soSubLadderBands = _soFitEngine ? _soFitEngine.SUB_LADDER_BANDS : SUB_LADDER_BANDS;
const _soAllBands = [..._soSubLadderBands, ..._soValidBands];
const _soCupLetters = _soFitEngine ? _soFitEngine.CUP_LETTERS : CUP_LETTERS;
const _soFindAvailableSize = _soSizeAvailability ? _soSizeAvailability.findAvailableSize : findAvailableSize;
const _soClassifyRelation = _soSizeAvailability ? _soSizeAvailability.classifyRelation : classifyRelation;
const _soSelectAlternates = _soSizeAvailability ? _soSizeAvailability.selectAlternateCandidates : selectAlternateCandidates;
const _soGridPairsReadable = _soSizeAvailability ? _soSizeAvailability.sizeGridPairsReadable : sizeGridPairsReadable;
const _soSplitRowsWithoutPairs = _soSizeAvailability ? _soSizeAvailability.splitRowsWithoutPairs : splitRowsWithoutPairs;
const _soRowsLeaveOut = _soSizeAvailability ? _soSizeAvailability.rowsLeaveOut : rowsLeaveOut;
const _soAdjacentAlpha = _soAlphaAvailability ? _soAlphaAvailability.adjacentAlphaSizes : adjacentAlphaSizes;
// Phase 382 (B4, B5, C4): a letter option read as the stock step reads it
// (src/alphaSizeAvailability.js letterPlace()), and looked up in the listing
// the same way (findAvailableAlphaSize(), pairedLabelHolding()).
const _soLetterPlace = _soAlphaAvailability ? _soAlphaAvailability.letterPlace : letterPlace;
const _soCanonLetter = _soAlphaAvailability ? _soAlphaAvailability.canonicalLetter : _asaCanonLetter;
const _soOfferedLetters = _soAlphaAvailability ? _soAlphaAvailability.offeredAlphaLabels : offeredAlphaLabels;
const _soPairedLabelHolding = _soAlphaAvailability ? _soAlphaAvailability.pairedLabelHolding : pairedLabelHolding;
const _soFindAvailableAlpha = _soAlphaAvailability ? _soAlphaAvailability.findAvailableAlphaSize : findAvailableAlphaSize;
const _soNearbyOnPairs = _soAlphaAvailability ? _soAlphaAvailability.nearbyRowsOnPairedGrid : nearbyRowsOnPairedGrid;

const SIZE_OVERRIDE_STORAGE_KEY = 'measuredSizeOverrides';
/** A choice per page, and a cap so a long session cannot grow the map without bound. */
const SIZE_OVERRIDE_MAX_PAGES = 50;

// Phase 380, Stage 3: a chosen size is rated by the engine's one rule
// (src/sizeAvailability.js ratingCeiling() and capRating()), with the two
// differences a chosen size has as its options.
const _soRatingCeiling = _soSizeAvailability ? _soSizeAvailability.ratingCeiling : ratingCeiling;
const _soCapRating = _soSizeAvailability ? _soSizeAvailability.capRating : capRating;

/**
 * The key a choice is stored under: the page URL without its #fragment.
 *
 * The query string is kept on purpose. Some retailers name the product itself
 * in it, and a choice applied to a different product would be a false answer.
 * The cost is that a colour change which rewrites the query drops the choice,
 * which is a visible, harmless reset rather than a silent wrong one.
 *
 * @param {string} url
 * @returns {string|null}
 */
function sizeOverridePageKey(url) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  const hashAt = url.indexOf('#');
  return hashAt === -1 ? url : url.slice(0, hashAt);
}

function _soNormalizeAlpha(label) {
  return typeof label === 'string' ? label.trim().toUpperCase() : '';
}

/**
 * Phase 382 (B4, B5, C4): the letters she may pick from, each named the way
 * this listing sells it, each once. A letter the listing sells under another
 * spelling ("2XL" for its XXL) or inside a pair ("S" in its "XS/S") is offered
 * as the listing's option; a two-letter row of a chart ("M/L") the listing
 * doesn't sell as one option is not a size and is not offered (C4), nor a
 * label no run places that the listing doesn't sell. Ordered by run (the
 * misses, or a run joined at XL, then the plus run), then by place.
 *
 * @param {string} calculated - her letter
 * @param {string[]} sourceLabels - the letters the source of her answer lists
 * @param {object|null} alphaGrid - response.alphaGrid
 * @returns {{labels:string[], calculated:{label:string, letter:string}}}
 */
function _soLetterChoices(calculated, sourceLabels, alphaGrid) {
  const offered = _soOfferedLetters(alphaGrid);
  const keyOf = (label) => _soCanonLetter(label);
  const nameOf = (raw) => {
    const label = _soNormalizeAlpha(raw);
    if (!label) return null;
    const same = offered.find((o) => keyOf(o) === keyOf(label));
    if (same) return same;
    return (alphaGrid && _soPairedLabelHolding(label, alphaGrid)) || label;
  };
  const named = [];
  [calculated, ...sourceLabels, ...offered].forEach((raw) => {
    const name = nameOf(raw);
    if (!name || named.some((n) => keyOf(n) === keyOf(name))) return;
    const soldHere = offered.some((o) => keyOf(o) === keyOf(name));
    if (!soldHere && (name.includes('/') || !_soLetterPlace(name, alphaGrid))) return;
    named.push(name);
  });
  const rank = (name) => {
    const place = _soLetterPlace(name, alphaGrid);
    if (!place) return [2, named.indexOf(name)];
    return [place.order === _soK.PLUS_SIZE_ORDER ? 1 : 0, place.at];
  };
  const labels = named.slice().sort((a, b) => { const x = rank(a); const y = rank(b); return x[0] - y[0] || x[1] - y[1]; });
  const letter = _soNormalizeAlpha(calculated);
  return { labels, calculated: { label: nameOf(letter), letter } };
}

/**
 * What the shopper may pick from, or null when no honest choice can be offered.
 *
 * Band/cup: the whole band and cup ladder, not only the grid. content.js drops
 * sold-out options from the grid, so offering only the grid would hide exactly
 * the sizes a shopper most wants to ask about ("is my 34DD really gone?").
 *
 * Letter sizes: the calculated letter, the letters its own source lists, and
 * the letters the listing offers, in S/M/L order.
 *
 * Null for the results that have no real size to step away from: past the cup
 * or band ladder (the calculated letter is a clamp, so every relation to it
 * would be measured from a size this person is not), an S/M/L style with no
 * conversion, and a garment that is not sized like a bra.
 *
 * @param {object} adjusted - getAdjustedSize()'s result
 * @param {{availableLabels:string[]}|null} alphaGrid - response.alphaGrid
 * @param {{label:string, availableLabels:string[]}|null} alphaProjection - popup.js's Phase 61 projection
 * @returns {{kind:'bandCup', bands:number[], cups:string[], calculated:{band:number, cup:string, label:string}}|{kind:'alpha', labels:string[], calculated:{label:string}}|null}
 */
function sizeOverrideChoices(adjusted, alphaGrid, alphaProjection) {
  // Phase 308: nor a body the chart gives no single size, whose label is this
  // project's size and not the chart's.
  if (!adjusted || adjusted.beyondLadder || adjusted.beyondBandLadder || adjusted.unresolvedAlphaSize || adjusted.brandChartGap) return null;
  const matchDetail = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail;
  if (matchDetail && matchDetail.type === 'outOfScope') return null;

  if (alphaProjection && alphaProjection.label) {
    return { kind: 'alpha', ..._soLetterChoices(alphaProjection.label, alphaProjection.availableLabels || [], alphaGrid) };
  }

  if (adjusted.band == null) {
    if (!_soNormalizeAlpha(adjusted.label)) return null;
    return { kind: 'alpha', ..._soLetterChoices(adjusted.label, adjusted.alphaSequence || [], alphaGrid) };
  }

  // Phase 364, Part 4: below the ladder, her own band and any between it and
  // 28 come first, so "Choose a different size" works for her (Phase 360 left
  // it hidden there). Everyone else is offered the ladder, as before.
  const bands = (adjusted.belowBandFloor && _soSubLadderBands.includes(adjusted.band))
    ? [..._soSubLadderBands.filter((b) => b >= adjusted.band), ..._soValidBands]
    : _soValidBands.slice();
  if (!bands.includes(adjusted.band) || !_soCupLetters.includes(adjusted.cup)) return null;
  return {
    kind: 'bandCup',
    bands,
    cups: _soCupLetters.slice(),
    // Phase 382 (B16): a half cup shown (34DD½, decideAnswer.js) is her size,
    // half a cup above its whole cup, so choosing the whole cup is a choice.
    calculated: (adjusted.confidenceFactors && adjusted.confidenceFactors.halfCup)
      ? { band: adjusted.band, cup: adjusted.cup, label: adjusted.label, half: true }
      : { band: adjusted.band, cup: adjusted.cup, label: `${adjusted.band}${adjusted.cup}` },
  };
}

/**
 * A stored or freshly picked choice, checked against what this result offers.
 *
 * Null means "no override": nothing stored, a choice of the wrong kind for this
 * listing (a letter left over from an S/M/L page on a band/cup one), a size not
 * on offer, or the calculated size itself, which is not an override at all.
 *
 * @param {object|null} stored
 * @param {object|null} choices - sizeOverrideChoices()'s result
 * @returns {{kind:'bandCup', band:number, cup:string, label:string}|{kind:'alpha', label:string}|null}
 */
function normalizeSizeOverride(stored, choices) {
  if (!stored || !choices || stored.kind !== choices.kind) return null;
  if (choices.kind === 'bandCup') {
    const band = Number(stored.band);
    const cup = stored.cup;
    if (!choices.bands.includes(band) || !choices.cups.includes(cup)) return null;
    if (band === choices.calculated.band && cup === choices.calculated.cup && !choices.calculated.half) return null;
    return { kind: 'bandCup', band, cup, label: `${band}${cup}` };
  }
  // Phase 382 (B4): compared as the listing names them, so her M on a listing
  // selling it as M/L is her own size, not a choice.
  const label = _soNormalizeAlpha(stored.label);
  const key = _soCanonLetter(label);
  const offeredAs = choices.labels.find((l) => _soCanonLetter(l) === key);
  if (!offeredAs || key === _soCanonLetter(choices.calculated.label) || key === _soCanonLetter(choices.calculated.letter || '')) return null;
  return { kind: 'alpha', label: offeredAs };
}

/**
 * The calculated rating, never lifted, lowered to at most the engine's ceiling
 * for a size this far from hers. A chosen size can be any distance away, so
 * distance counts, and a true sister size one band away is at most 'Likely fits',
 * Good Match (Phase 430, Dan's decision 3: a size not exactly hers; 'Good match'
 * until then, B32, Dan's). A calculated result carrying a non-rating ("Not carried here")
 * has nothing that carries over to a different size, so the chosen size gets
 * the lowest rating rather than borrowing a statement about another size.
 */
function _soRate(calculatedConfidence, relation, steps) {
  const ceiling = _soRatingCeiling(relation, steps, { sisterCeiling: 'Likely fits', distanceCounts: true });
  return _soCapRating(calculatedConfidence, ceiling, { nonRating: 'lowest' });
}

/**
 * Everything the popup shows differently for a chosen size, recomputed.
 *
 * Ratings, by how far the choice is from the calculated size:
 *   - a sister size one band away: at most 'Good match' (the same cup volume,
 *     which is the substitution this project trusts everywhere else)
 *   - one cup letter away on the same band, or one letter size away: at most
 *     'Likely fits'
 *   - anything further: 'Uncertain, check size chart'
 * sizeAvailability.js's rateCandidateConfidence() rates any sister size alike,
 * however many bands away, because a substitute is picked nearest first. A
 * shopper can pick anything, so distance is part of the rating here.
 *
 * @param {object} override - normalizeSizeOverride()'s result
 * @param {{choices:object, calculatedConfidence:string|null, grid:object|null, alphaGrid:object|null, alphaSequence?:string[]|null}} ctx
 *   calculatedConfidence is the rating the calculated size's badge showed, or
 *   null when that badge was hidden, in which case the chosen size gets none either
 * @returns {{kind:string, size:{label:string, band?:number, cup?:string}, relation:string, oneStep:boolean, confidence:string|null, stock:'in-stock'|'not-offered'|'stock-unconfirmed'|'rows-stock-unread'|null, alternates:Array<{label:string, relation:string}>}|null}
 */
function resolveSizeOverride(override, ctx) {
  const choices = ctx && ctx.choices;
  if (!override || !choices || override.kind !== choices.kind) return null;
  const rated = typeof ctx.calculatedConfidence === 'string' && ctx.calculatedConfidence.length > 0;

  if (override.kind === 'bandCup') {
    const calc = choices.calculated;
    const bandSteps = _soAllBands.indexOf(override.band) - _soAllBands.indexOf(calc.band);
    // Phase 382 (B16): from a half cup, every cup is half a step further or
    // nearer: 34DDD from 34DD½ is half a cup larger, and 36D is no sister of it.
    const cupSteps = _soCupLetters.indexOf(override.cup) - _soCupLetters.indexOf(calc.cup) - (calc.half ? 0.5 : 0);
    const relation = _soClassifyRelation(bandSteps, cupSteps);
    const isSister = relation === 'sister-size-up' || relation === 'sister-size-down';
    const isSameBand = relation === 'same-band-larger-cup' || relation === 'same-band-smaller-cup';
    const cupStepsWhole = Math.ceil(Math.abs(cupSteps));
    const oneStep = (isSister && Math.abs(bandSteps) === _soK.MAX_BAND_SUBSTITUTION_STEPS) || (isSameBand && cupStepsWhole === _soK.MAX_SAME_BAND_CUP_STEPS);
    const halfStep = isSameBand && Math.abs(cupSteps) === 0.5;
    const steps = isSister ? Math.abs(bandSteps) : (isSameBand ? cupStepsWhole : null);
    const confidence = rated ? _soRate(ctx.calculatedConfidence, relation, steps) : null;

    const size = { band: override.band, cup: override.cup, label: override.label };
    let stock = null;
    let alternates = [];
    // Phase 380, Stage 2: only a grid whose in-stock pairs arrived is looked in,
    // as popup.js's stock step asks (sizeGridPairsReadable(), Phase 238). A grid
    // declaring pairs it didn't get (SKIMS; ThirdLove or Montelle when their list
    // didn't load) made findAvailableSize() throw here, and the choice, saved
    // for the page, broke the popup on every reopen until her measurements were
    // saved again. Such a grid claims nothing about the size chosen.
    // Phase 436 (Dan's brief, item 2): two rows, bands and cups, with no list of
    // which combinations are in stock (Lane Bryant): no stock is claimed for the
    // size chosen; a size the rows leave out is not offered (decideAnswer.js).
    // Phase 456 (Phase 455's triage, T2): and a size whose band or cup the rows
    // cross out (nothing left in it in the colour shown) is not available, never
    // "Check it when you pick your size"; not where the cup row is the selected
    // band's own (`cupRowFollowsBand`), whose marks speak for that band alone.
    if (ctx.grid && _soGridPairsReadable(ctx.grid) && _soSplitRowsWithoutPairs(ctx.grid)) {
      const crossedOut = ctx.grid.cupRowFollowsBand !== true
        && (!ctx.grid.availableBands.includes(size.band) || !ctx.grid.availableCups.includes(size.cup));
      stock = (_soRowsLeaveOut(ctx.grid, size) || crossedOut) ? 'not-offered' : 'rows-stock-unread';
    } else if (ctx.grid && _soGridPairsReadable(ctx.grid)) {
      const found = _soFindAvailableSize(size, ctx.grid);
      // 'out-of-range' is the grid being unreadable, not the size being absent,
      // except (Phase 349) when it names the nearest size in stock: then the
      // grid was read, her size is not in it, and nothing close enough is.
      // Phase 382 (B3): a grid showing every size sold out says so for the
      // chosen size too, where it fell back to "doesn't publish which sizes are
      // in stock ... Nothing went wrong."
      if (found.nothingInStock) {
        stock = 'nothing-in-stock';
      } else if (found.status !== 'out-of-range' || found.nearestBeyondReach) {
        stock = found.status === 'exact' ? 'in-stock' : 'not-offered';
        alternates = _soSelectAlternates(found, true, size.label, null);
      }
      // Phase 367, Part 4: a chosen size the listing makes, on a page that
      // shows no stock for it (Target's chips, `stockShownPairs`): no claim.
      // Phase 382 (B3): said as the calculated card says it, not as "doesn't publish".
      if (stock === 'in-stock' && Array.isArray(ctx.grid.stockShownPairs) && !ctx.grid.stockShownPairs.includes(`${size.band}${size.cup}`)) stock = 'stock-unconfirmed';
    }
    return { kind: 'bandCup', size, relation, oneStep, halfStep, confidence, stock, alternates };
  }

  // Phase 382 (B4, B5): places read as the stock step reads them (pairs,
  // spellings, the plus run, a run joined at XL). A chosen option holding her
  // letter is her size too; within one run a pair is half a step from each of
  // its letters, so a pair two letters away is further than one step; two runs
  // are never ordered.
  const grid = ctx.alphaGrid || null;
  const from = _soLetterPlace(choices.calculated.letter || choices.calculated.label, grid);
  const to = _soLetterPlace(override.label, grid);
  let relation = 'unordered';
  let oneStep = false;
  let letterSteps = null;
  if (from && to && from.order === to.order) {
    const holdsHers = from.holds[0] === from.holds[1] && to.holds[0] <= from.at && from.at <= to.holds[1];
    const steps = to.at - from.at;
    relation = (holdsHers || steps === 0) ? 'exact' : (steps > 0 ? 'size-up' : 'size-down');
    letterSteps = relation === 'exact' ? 0 : Math.ceil(Math.abs(steps));
    oneStep = letterSteps === _soK.MAX_ALPHA_SUBSTITUTION_DISTANCE;
  }
  const confidence = rated ? _soRate(ctx.calculatedConfidence, relation, letterSteps) : null;

  // Phase 382 (B4): looked up as the stock step looks her letter up, so an
  // option sold under another spelling or in a pair is found.
  const offered = _soOfferedLetters(grid);
  let stock = null;
  if (offered.length) {
    const found = _soFindAvailableAlpha(override.label, grid);
    const top = found.candidates && found.candidates[0];
    stock = found.nothingInStock ? 'nothing-in-stock' : ((found.status === 'exact' && top && top.relation === 'exact') ? 'in-stock' : 'not-offered');
  }
  const available = ((grid && grid.availableLabels) || []).map(_soNormalizeAlpha).filter(Boolean);
  const letterOf = to ? to.order[Math.round(to.at)] : override.label;
  const alternates = (to && to.holds[0] !== to.holds[1]) ? [] : _soNearbyOnPairs(_soAdjacentAlpha(letterOf, available.length ? available : (ctx.alphaSequence || []), grid), grid, letterOf);
  return { kind: 'alpha', size: { label: override.label }, relation, oneStep, confidence, stock, alternates };
}

/**
 * The "why" sentence for a chosen size. It says whose size is on screen first,
 * then how it relates to the calculation, in the same terms the substitution
 * sentence uses (badgeCopy.js's substitutionReasonPhrase()).
 *
 * @param {{relation:string, oneStep:boolean}} resolved
 * @param {string} chosenText - the chosen size as shown (brand letters where declared)
 * @param {string} calculatedText - the calculated size as shown
 * @returns {string}
 */
function sizeOverrideExplanation(resolved, chosenText, calculatedText) {
  const stem = `You chose ${chosenText}. Your Measured Size is ${calculatedText}`;
  // Phase 382 (B4): another option this listing sells her letter in (its
  // other overlapping pair), and (B16) half a cup from a half-cup size.
  if (resolved && resolved.relation === 'exact') return `${stem}, and ${chosenText} is sold as that size here too.`;
  if (resolved && resolved.halfStep) {
    if (resolved.relation === 'same-band-larger-cup') return `${stem}, and ${chosenText} is half a cup larger on the same band.`;
    if (resolved.relation === 'same-band-smaller-cup') return `${stem}, and ${chosenText} is half a cup smaller on the same band.`;
  }
  if (resolved && resolved.oneStep) {
    switch (resolved.relation) {
      case 'sister-size-up': return `${stem}, and ${chosenText} is its sister size: the same cup volume with a larger band.`;
      case 'sister-size-down': return `${stem}, and ${chosenText} is its sister size: the same cup volume with a smaller band.`;
      case 'same-band-larger-cup': return `${stem}, and ${chosenText} is one cup larger on the same band.`;
      case 'same-band-smaller-cup': return `${stem}, and ${chosenText} is one cup smaller on the same band.`;
      case 'size-up': return `${stem}, and ${chosenText} is one size up.`;
      case 'size-down': return `${stem}, and ${chosenText} is one size down.`;
      default: break;
    }
  }
  return `${stem}. ${chosenText} is further from that than a sister size or a single step, so Measured Size can't say how it will fit.`;
}

/**
 * The line that keeps the calculated answer on screen while a choice is shown.
 *
 * Names the recommendation and the calculation separately when they differ
 * (stock forced a substitute), for the reason Phase 57's nearby-sizes label
 * does: otherwise one of the two goes unmentioned.
 *
 * Phase 408 (Dan's decision, 2026-10-09): where the calculated size is in the
 * store's own label, the size she knows it by is named with it: "Measured Size
 * calculated 32F here (your 32DDD) for you."
 *
 * @param {string} recommendedText - the headline Measured showed before the choice
 * @param {string} calculatedText - the calculated size as shown
 * @param {boolean} [sameSize]
 * @param {string|null} [ownLabel] - Phase 408: the calculated size in Measured Size's letters
 * @returns {string}
 */
function calculatedSizeLineText(recommendedText, calculatedText, sameSize, ownLabel) {
  const labelled = _soStoreLabelFor(ownLabel, calculatedText);
  const calculated = labelled ? labelled.named : calculatedText;
  // Phase 382 (B14): the headline printed as the listing's own option
  // ("Medium" for M) is the calculated size, not a different recommendation.
  if (!recommendedText || recommendedText === calculatedText || sameSize === true) {
    return `Your Measured Size is ${calculated}.`;
  }
  // Phase 379: one sentence, the card's one without a click while a choice shows.
  // Phase 414 (Phase 411's fresh-eyes point 2): with the chosen size above it,
  // naming her size's store label too made four sizes on one card; her own size
  // and the recommendation are enough here, and "Why" connects the label.
  return `Measured Size recommends ${recommendedText} here for your ${labelled ? labelled.own : calculatedText}.`;
}

/**
 * The availability badge for a chosen size, or null when this listing gives no
 * per-size stock answer (the popup then uses availabilityInfo()'s own no-grid
 * branch, unchanged, so a retailer's low-stock line still shows).
 *
 * Not availabilityInfo()'s 'Not available here' tooltip, which says the
 * listing carries nothing close to "your size". Here the listing may carry the
 * calculated size perfectly well; it is the chosen one it does not show.
 *
 * @param {'in-stock'|'not-offered'|null} stock
 * @returns {{label:string, icon:string, cls:string, tooltip:string}|null}
 */
function sizeOverrideAvailabilityInfo(stock) {
  if (stock === 'in-stock') {
    return { label: 'This size is in stock', icon: '✓', cls: 'availGood', tooltip: 'The size you chose is available on this listing.' };
  }
  if (stock === 'not-offered') {
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: "This listing doesn't show the size you chose as available to buy. It may be sold out, or not made in that size." };
  }
  // Phase 382 (B3): as the calculated card says them.
  if (stock === 'nothing-in-stock') {
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: 'Nothing on this listing is in stock right now, in the color shown.' };
  }
  // Phase 436: split rows with no list of their pairs (Lane Bryant).
  if (stock === 'rows-stock-unread') {
    return { label: 'Availability not tracked', icon: '○', cls: 'availNeutral', tooltip: "This listing shows its bands and cups in two rows, and they don't say which sizes are in stock, so no stock is claimed for the size you chose. Check it when you pick your size." };
  }
  if (stock === 'stock-unconfirmed') {
    return { label: 'Availability not tracked', icon: '○', cls: 'availNeutral', tooltip: "The size you chose is made in the color shown, but the page doesn't show whether it's in stock, so no stock is claimed." };
  }
  return null;
}

/**
 * The stored map with one page's choice set or cleared, newest SIZE_OVERRIDE_MAX_PAGES kept.
 *
 * @param {object|null} map - what chrome.storage.session holds under SIZE_OVERRIDE_STORAGE_KEY
 * @param {string|null} pageKey - sizeOverridePageKey()'s result
 * @param {object|null} override - normalizeSizeOverride()'s result, or null to clear
 * @param {number} now
 * @returns {object}
 */
function withSizeOverride(map, pageKey, override, now) {
  const next = { ...((map && typeof map === 'object') ? map : {}) };
  if (!pageKey) return next;
  if (override) {
    next[pageKey] = override.kind === 'bandCup'
      ? { kind: 'bandCup', band: override.band, cup: override.cup, at: now }
      : { kind: 'alpha', label: override.label, at: now };
  } else {
    delete next[pageKey];
  }
  Object.keys(next)
    .sort((a, b) => ((next[b] && next[b].at) || 0) - ((next[a] && next[a].at) || 0))
    .slice(SIZE_OVERRIDE_MAX_PAGES)
    .forEach((key) => { delete next[key]; });
  return next;
}

if (_soNode) {
  module.exports = {
    SIZE_OVERRIDE_STORAGE_KEY,
    SIZE_OVERRIDE_MAX_PAGES,
    sizeOverridePageKey,
    sizeOverrideChoices,
    normalizeSizeOverride,
    resolveSizeOverride,
    sizeOverrideExplanation,
    calculatedSizeLineText,
    sizeOverrideAvailabilityInfo,
    withSizeOverride,
  };
}
