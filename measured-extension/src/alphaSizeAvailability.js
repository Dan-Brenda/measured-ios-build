/**
 * Measured — alpha size grid-availability projection
 *
 * Fix 2: the alpha-sized (S/M/L) sibling of sizeAvailability.js's
 * findAvailableSize() — a real, live selector for an alpha-sized style
 * (e.g. Old Navy's bralette S/M/L/XL/XXL/2X cluster, live-confirmed
 * 2026-09-08) deserves the same honest, ranked "closest available"
 * answer a band/cup product gets, not a silent "not sized by band and
 * cup" dead end just because there's no 2D band×cup grid to project
 * onto.
 *
 * A 1D ordinal size line has no sister-size concept (that's a
 * band/cup-specific idea — trading band for cup to preserve volume) —
 * "closest available" here just means "fewest steps away in the S/M/L
 * ordering," one size up or down ranked before two, etc.
 *
 * Only the standard S/M/L family (XXS through XXXL) plus the "NX"
 * plus-size extension are given a real order; a real chart can mix in
 * sizes outside this — those are still recognized as valid options
 * (can still be an exact match) but are never guessed to be "close to"
 * anything, since there's no verified ordering to place them in.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as
 * sizeAvailability.js.
 */

// Phase 380: the values are in src/sizingConstants.js, loaded before this file.
const _asaK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
const ALPHA_SIZE_ORDER = _asaK.ALPHA_SIZE_ORDER;
// Phase 363, Part 4: the plus run, an ordering of its own. The brands' own
// charts disagree on where 1X sits among XL and XXL (src/letterConsensus.js), so
// it is never placed against the run above; but within itself it is as ordered
// as S, M, L, and a sold-out 2X on a listing selling 1X and 3X has a size either
// side, as a sold-out M does.
const PLUS_SIZE_ORDER = _asaK.PLUS_SIZE_ORDER;
// Phase 362: a paired option ("XS/S") is read by src/sizeLabelReader.js, which
// the popup loads before this file.
const _asaLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
const _asaReadSizeLabel = _asaLabelReader ? _asaLabelReader.readSizeLabel : readSizeLabel;

/**
 * Phase 305: how many sizes away the nearest in-stock size may be and still be
 * recommended in place of the shopper's own.
 *
 * This step had no limit. Phase 304 found it live: Pepper's Supima Cotton Cami
 * Bra in heather grey stocks only XL, so a shopper Pepper's own calculator
 * calls S was recommended XL, three sizes up, under "This size is in stock",
 * with her own S named only behind the collapsed "Why XL?". Phase 305 measured
 * it across every brand store that publishes its catalogue (audits/
 * substitution-distance-survey.js: 49 stores, 1,412 letter-sized listings, one
 * shopper per size made): 1,292 of 6,961 shoppers are moved, and 612 of those,
 * 8.8% of all of them, 2 to 5 sizes, at 26 brands. Read live, the popup says
 * exactly the same thing at 5 sizes as at 1.
 *
 * One size is the line this module already drew: a candidate one size away is
 * rated 'Likely fits', anything further 'Uncertain, check size chart'. A
 * letter step is a whole body size (at Pepper, 2 inches of band), so two of
 * them is a garment made for a different body. Past the line, no size is
 * recommended: the result is 'out-of-range', which the popup shows as her own
 * size, not available here, and the nearest size in stock is named in why.
 */
const MAX_ALPHA_SUBSTITUTION_DISTANCE = _asaK.MAX_ALPHA_SUBSTITUTION_DISTANCE;

/**
 * @param {string} label
 * @returns {number} an ordinal index for a recognized S/M/L-family
 *   size, or -1 for anything outside that known ordering (including
 *   the separate "NX" plus-size line, which doesn't nest against the
 *   S/M/L family in any single verified way)
 */
function alphaSizeIndex(label) {
  return ALPHA_SIZE_ORDER.indexOf((label || '').trim().toUpperCase());
}

/**
 * Phase 332: the one option on this listing that is a pair of two adjacent
 * letters ("XS/S") holding her letter, or null. Only where the listing does
 * not sell her letter on its own, and only where exactly one pair holds it.
 *
 * @param {string} targetLabel - a single letter, "S"
 * @param {{availableLabels:string[], offeredLabels?:string[]}} grid
 * @returns {string|null} the pair as the listing prints it, uppercased
 */
function pairedLabelHolding(targetLabel, grid) {
  const target = (targetLabel || '').trim().toUpperCase();
  const targetIndex = alphaSizeIndex(target);
  if (targetIndex === -1) return null;
  const offered = offeredAlphaLabels(grid);
  if (offered.includes(target)) return null;
  const holding = offered.filter((label) => {
    const pair = adjacentLetterPair(label);
    return !!pair && (pair[0] === targetIndex || pair[1] === targetIndex);
  });
  return holding.length === 1 ? holding[0] : null;
}

/**
 * Phase 339: the letters this listing offers, as it prints them. Split out of
 * pairedLabelHolding() unchanged, so everything that asks what a listing sells
 * asks the same question of the same field.
 *
 * @param {{availableLabels?:string[], offeredLabels?:string[]}|null} grid
 * @returns {string[]} uppercased, sold-out options included
 */
function offeredAlphaLabels(grid) {
  return ((grid && (grid.offeredLabels || grid.availableLabels)) || []).map((l) => String(l).trim().toUpperCase());
}

/**
 * Phase 339: the two ordinals behind a paired option label ("XS/S"), or null
 * for anything that is not two ADJACENT letters of the known ordering. Split
 * out of pairedLabelHolding() unchanged.
 *
 * @param {string} label
 * @returns {[number, number]|null}
 */
function adjacentLetterPair(label) {
  // Phase 362: two abbreviated letters joined by a slash, as before.
  const read = _asaReadSizeLabel(label);
  if (read.system !== 'letter_pair' || read.letters.length !== 2 || read.letterSpelling !== 'abbreviation'
    || read.noise.length || read.also || !/\//.test(read.text)) return null;
  const low = alphaSizeIndex(read.letters[0]);
  const high = alphaSizeIndex(read.letters[1]);
  return low !== -1 && high === low + 1 ? [low, high] : null;
}

/**
 * Phase 339: nearby-size rows named the way THIS LISTING sells them, on a
 * listing sold in pairs of letters.
 *
 * Phase 332 built the paired reader for the headline (pairedLabelHolding()),
 * but the nearby rows are stepped through the BRAND's own chart letters
 * (popup.js, adjacentAlphaSizes() over `adjusted.alphaSequence`), so on
 * Bluebella's Ginkgo Shell Bra — which sells XS/S and M/L, and nothing else —
 * a shopper sized M was offered rows reading "L" and "S", two sizes that
 * listing does not sell under those names. Phase 332 recorded it as found and
 * not fixed; this is the fix.
 *
 * Three things happen to each row, and each is a fact about the listing rather
 * than a judgement:
 *
 *   1. A letter the listing sells inside a pair is renamed to that pair, so
 *      the row names the option she would actually click.
 *   2. A row that lands back on HER OWN option is dropped. On Ginkgo her M is
 *      M/L, and stepping up to L lands in M/L again: the same garment, not a
 *      nearby size. Two rows collapsing onto one option are deduplicated for
 *      the same reason.
 *   3. A letter the listing sells neither on its own nor in any pair is
 *      dropped. On Pearl (XS/S, M/L) a shopper sized XS steps down to XXS,
 *      which that listing does not sell at all; offering it would be
 *      inventing an option, which is what adjacentAlphaSizes()'s own
 *      "never free to invent a neighbour" rule exists to prevent.
 *
 * A no-op on every listing that sells no pair at all, which is every listing
 * outside Bluebella today: the rows are returned untouched, so nothing about
 * a plain letter grid changes. Stock is deliberately not consulted, because
 * these rows never have been — they come from the brand's table, not from
 * what is purchasable, and changing that is a separate question.
 *
 * @param {Array<{label:string, relation:string}>} rows - adjacentAlphaSizes()'s output
 * @param {{availableLabels?:string[], offeredLabels?:string[]}|null} grid - this listing's own options
 * @param {string} ownLabel - the letter the rows were stepped from (her calculated size)
 * @returns {Array<{label:string, relation:string}>}
 */
function nearbyRowsOnPairedGrid(rows, grid, ownLabel) {
  const offered = offeredAlphaLabels(grid);
  if (!offered.some((label) => adjacentLetterPair(label))) return rows || [];
  const own = (ownLabel || '').trim().toUpperCase();
  const seen = new Set([pairedLabelHolding(own, grid) || own]);
  const kept = [];
  (rows || []).forEach((row) => {
    const label = String(row.label || '').trim().toUpperCase();
    const soldAs = offered.includes(label) ? label : pairedLabelHolding(label, grid);
    if (!soldAs || seen.has(soldAs)) return;
    seen.add(soldAs);
    kept.push({ ...row, label: soldAs });
  });
  return kept;
}

/**
 * @param {string} targetLabel - the alpha size this project computed (e.g. from chartMatcher.js's bucket match)
 * @param {{availableLabels:string[]}} grid - scraped from the live DOM (src/sizeDataExtractor.js's selectAlphaSizeSelectorGrid())
 * @returns {{
 *   status: 'exact'|'approximate'|'out-of-range',
 *   candidates: Array<{label:string, relation:'exact'|'size-up'|'size-down', distance:number, confidence:string, note:string}>,
 *   note: string
 * }}
 */
// PHASE 365: a size a brand's chart names "3XL" is the listing's XXXL, the way
// src/sizeDataExtractor.js now reads a listing's own "3XL" option (as it has
// read "3X-Large" since Phase 248). Without this, the chart's 3XL would miss
// the very option it names. Calvin Klein's, Leonisa's, Bare's, Reveal's and Body
// Up's letter tables print 3XL.
// Phase 380, Stage 2: and "2XL" is the listing's XXL (and "2XS" its XXS). Only
// 3XL was here, so a chart answering 2XL (Calvin Klein's, Leonisa's, Bare's,
// Reveal's, Body Up's and Reebok's tables, at 40DD and around it) missed the XXL
// the listing sells and told her it "doesn't carry your size": 382 catalogue
// answers, her own size in stock. Both sides are read through the same table.
const _asaSameLetter = { '3XL': 'XXXL', '2XL': 'XXL', '2XS': 'XXS' };
const _asaCanonLetter = (label) => { const upper = String(label || '').trim().toUpperCase(); return _asaSameLetter[upper] || upper; };

/**
 * Phase 380, Stage 4 (Dan's decision, scope section 6, item 1): a refusal always
 * names the closest size in stock, for naming only, never as her size. The
 * listing's in-stock options are ranked by the listing's own order of options,
 * from the target's place in it, the nearer on a tie the larger: its own option;
 * else the option whose letters include it ("M" in a joined "M/L", "L" for
 * Blush's "L+"); else, on the letter ladder, the option nearest it (a joined
 * option at the middle of its letters). The listing's order places what the
 * ladders do not (1X after XL on ThirdLove's run). Null where the target has no
 * place or nothing is in stock.
 *
 * Said in the approved refusal format, "Closest in stock: XS, six sizes
 * smaller." (Dan, 2026-09-29; badgeCopy.js closestInStockSentence()), so
 * closestInStockPlaced() also says how far: the listing's options between the
 * two, counted in its own order. A "+" size placed at its letter (Blush's L+ at
 * L, on a listing that doesn't sell L+) sits half a step above it, as in the
 * brand's own run, so the count runs from where it would be.
 *
 * @param {string[]} offered - the listing's options, in its own order
 * @param {string[]} available - those in stock
 * @param {string} target - her size's letter, as a source gave it
 * @returns {string|null}
 */
function closestInStockByOrder(offered, available, target) {
  const placed = closestInStockPlaced(offered, available, target);
  return placed ? placed.label : null;
}

/**
 * @param {string[]} offered
 * @param {string[]} available
 * @param {string} target
 * @param {string} [named] - a size already chosen to name (only its distance is wanted)
 * @returns {{label:string, distance:number, relation:'size-up'|'size-down'}|null}
 */
function closestInStockPlaced(offered, available, target, named) {
  const list = (offered || []).map(String);
  const stock = (available || []).map(String);
  if (!list.length || !stock.length || !target) return null;
  const same = (a, b) => _asaCanonLetter(a) === _asaCanonLetter(b);
  // Each letter an option prints: "M/L" is M and L, "S-FC" is S, "L+" is L.
  const lettersOf = (label) => String(label).toUpperCase().split('/')
    .map((part) => _asaCanonLetter(part.trim().split(/[-\s(]/)[0].replace(/\+$/, '')))
    .filter(Boolean);
  // Phase 431: a letter past the ladder's top (the usual 4XL at 46C) is that
  // many steps above XXXL, so a run that stops at "XL/XXL" (Miel Seamless's)
  // still names its largest, not nothing (found by the store-catalogue replay).
  const pastTop = (l) => {
    const m = /^(\d)XL$/.exec(l) || /^(X{4,})L$/.exec(l);
    const n = m ? (/^\d$/.test(m[1]) ? Number(m[1]) : m[1].length) : 0;
    return n > 3 ? ALPHA_SIZE_ORDER.indexOf('XXXL') + (n - 3) : -1;
  };
  const ladderAt = (label) => {
    const at = lettersOf(label).map((l) => (ALPHA_SIZE_ORDER.indexOf(l) !== -1 ? ALPHA_SIZE_ORDER.indexOf(l) : pastTop(l))).filter((i) => i !== -1);
    return at.length ? at.reduce((a, b) => a + b, 0) / at.length : null;
  };
  // Phase 433 (the final audit's S-2): which way the listing prints its run,
  // by the ladder: +1 smallest first, -1 largest first (some stores print
  // XXXL down to S; Brooks prints DD after F). A step "above" a letter is a
  // step that way in the page's order.
  const placed = list.map((o) => ladderAt(o));
  const firstAt = placed.find((p) => p != null);
  const lastAt = [...placed].reverse().find((p) => p != null);
  const dir = firstAt != null && lastAt != null && lastAt < firstAt ? -1 : 1;
  let at = list.findIndex((o) => same(o, target));
  let half = 0;
  if (at === -1) {
    const wanted = lettersOf(target)[0];
    at = wanted ? list.findIndex((o) => lettersOf(o).includes(wanted)) : -1;
    // A "+" size placed at its plain letter sits half a step above it.
    if (at !== -1 && /\+$/.test(String(target).trim()) && !/\+$/.test(list[at])) half = 0.5 * dir;
  }
  // Phase 431: where the ladder placed the target at an option it is not (4XL
  // at "XL/XXL"), the side it falls on, so that option reads as smaller, not larger.
  let side = 0;
  if (at === -1) {
    const place = ladderAt(target);
    if (place != null) {
      let bestDistance = Infinity;
      list.forEach((o, i) => {
        const p = ladderAt(o);
        if (p == null) return;
        const d = Math.abs(p - place);
        if (d < bestDistance || (d === bestDistance && i > at)) { bestDistance = d; at = i; side = Math.sign(place - p); }
      });
    }
  }
  if (at === -1) return null;
  // Phase 433 (S-2, Dan's decision 2026-10-13): a letter the listing doesn't
  // print is placed between its neighbours by the ladder: the midpoint of the
  // option the ladder put it beside and the nearest option on its other side,
  // whichever way the page prints its run. Was at ± 0.5 in the page's order,
  // which on a list printed largest first moved away from the missing letter
  // (with XXXL, XXL, L, M, S and no XL, an XL body's refusal named M over L).
  let from = at + half;
  if (side !== 0) {
    const place = ladderAt(target);
    let other = -1;
    let otherDistance = Infinity;
    list.forEach((o, i) => {
      const p = placed[i];
      if (p == null || Math.sign(place - p) !== -side) return;
      if (Math.abs(p - place) < otherDistance) { otherDistance = Math.abs(p - place); other = i; }
    });
    from = other !== -1 ? (at + other) / 2 : at + side * 0.5 * dir;
  }
  const stocked = list.map((o, i) => ({ o, i })).filter(({ o }) => stock.some((a) => same(a, o)));
  if (!stocked.length) return null;
  // Of two equally close, the larger (Dan's decision, S-2): by the ladder, then
  // by the page's own order where the ladder can't place either.
  const larger = (x, y) => {
    const px = placed[x.i];
    const py = placed[y.i];
    return (px != null && py != null && px !== py) ? py - px : (y.i - x.i) * dir;
  };
  stocked.sort((x, y) => (Math.abs(x.i - from) - Math.abs(y.i - from)) || larger(x, y));
  const pick = named ? stocked.find(({ o }) => same(o, named)) : stocked[0];
  if (!pick) return null;
  const targetAt = ladderAt(target);
  const pickAt = placed[pick.i];
  const down = (targetAt != null && pickAt != null && pickAt !== targetAt) ? pickAt < targetAt : (pick.i - from) * dir < 0;
  return { label: pick.o, distance: Math.max(1, Math.ceil(Math.abs(pick.i - from))), relation: down ? 'size-down' : 'size-up' };
}

// Phase 373, Part 5.2: a listing's own run that goes from XL straight to 1X.
const JOINED_AT_XL_ORDER = ALPHA_SIZE_ORDER.slice(0, ALPHA_SIZE_ORDER.indexOf('XL') + 1).concat(PLUS_SIZE_ORDER);

/**
 * Phase 373, Part 5.2: does this listing sell XL and 1X, and nothing between or
 * past them in the misses run (XXL, XXXL, 4XL)? Then its own printed run is
 * ... L, XL, 1X, 2X ..., and 1X is the size after its XL.
 *
 * @param {{availableLabels?:string[], offeredLabels?:string[]}|null} grid
 * @returns {boolean}
 */
function listingRunJoinsAtXl(grid) {
  const offered = offeredAlphaLabels(grid);
  return offered.includes('XL') && offered.includes('1X') && !offered.some((l) => ['XXL', 'XXXL', '2XL', '3XL', '4XL'].includes(l));
}

/**
 * Phase 382 (B4, B5): where a letter option sits, read as the stock step reads
 * it: a pair of neighbouring letters ("XS/S") at the middle of the two it
 * holds, "2XL"/"3XL" as XXL/XXXL, the plus run (1X to 5X) as its own run, and
 * a listing joining its runs at XL (listingRunJoinsAtXl()) as one. Two options
 * are ordered against each other only in the same run. The size picker rates a
 * chosen size by it, where it knew XXS to XXXL only (a 3X for a 2X shopper was
 * "further than a sister size", "S" beside a listing's XS/S not offered).
 *
 * @param {string} label
 * @param {object|null} [grid] - the listing's letter grid, for a run joined at XL
 * @returns {{order:string[], at:number, holds:[number, number]}|null}
 */
function letterPlace(label, grid) {
  const joined = !!grid && listingRunJoinsAtXl(grid);
  const pair = adjacentLetterPair(label);
  if (pair) return { order: joined ? JOINED_AT_XL_ORDER : ALPHA_SIZE_ORDER, at: (pair[0] + pair[1]) / 2, holds: pair };
  const letter = _asaCanonLetter(label);
  const orders = [...(joined ? [JOINED_AT_XL_ORDER] : []), ALPHA_SIZE_ORDER, PLUS_SIZE_ORDER];
  for (const order of orders) {
    const at = order.indexOf(letter);
    if (at !== -1) return { order, at, holds: [at, at] };
  }
  return null;
}

function findAvailableAlphaSize(targetLabel, grid) {
  const printedTarget = (targetLabel || '').trim().toUpperCase();
  if (_asaSameLetter[printedTarget]) targetLabel = _asaSameLetter[printedTarget];
  const available = (grid && grid.availableLabels) || [];

  // Phase 332: a listing sold in PAIRS of letters (Bluebella's XS/S and M/L,
  // or XXS/XS, S/M and L/XL). Her letter is sold here as the one pair that
  // holds it, and that pair's stock is her size's stock. Which pair holds an S
  // depends on the listing (XS/S on one, S/M on another), so it is read off
  // the listing's own options, never assumed. No substitute is offered across
  // pairs: the next pair is two letters away, a garment for a different body.
  // Asked first, so a listing whose every pair is sold out says so, rather
  // than that its sizes could not be read.
  const pair = pairedLabelHolding(targetLabel, grid);
  if (pair) {
    if (available.includes(pair)) {
      return { status: 'exact', candidates: [{ label: pair, relation: 'exact', distance: 0, confidence: 'Good match', note: `Your ${targetLabel.trim().toUpperCase()} is sold here as ${pair}.` }], note: '', soldAsPair: pair, pairedFrom: targetLabel.trim().toUpperCase() };
    }
    // Phase 418 (Dan's answer 8 at the merge of Phase 417): the refusal names
    // the closest pair in stock, as every refusal does (Phase 380, Stage 4),
    // for naming only. A brand's own letter table (Fleur du Mal's) puts her in
    // a letter the listing sells inside a pair, sold out, and said nothing else.
    const placedPair = closestInStockPlaced(offeredAlphaLabels(grid), available, pair);
    return { status: 'out-of-range', candidates: [], note: `Your ${targetLabel.trim().toUpperCase()} is sold here as ${pair}, which isn't in stock.`, soldAsPair: pair, pairedFrom: targetLabel.trim().toUpperCase(), ...(placedPair ? { closestInStockLabel: placedPair.label, closestInStockNamed: placedPair } : {}) };
  }

  // Phase 371, Part 2.3: pairs that overlap (Montelle's and Commando's S/M,
  // M/L and L/XL), read as pairs by every listing since this phase, where her
  // letter is in two of them. It is sold here, so never "doesn't carry". With
  // one of the two in stock, that one. With both, the larger, the tie rule
  // this project uses wherever two answers are equally supported (a cup tie,
  // Phase 357; the usual letter conversion, Phase 363), rated one step lower
  // and the other named; nothing on the listing says which suits her better.
  // With neither in stock, said so.
  const upperTarget = (targetLabel || '').trim().toUpperCase();
  const targetAt = alphaSizeIndex(upperTarget);
  const offeredHere = offeredAlphaLabels(grid);
  const overlapping = (targetAt === -1 || offeredHere.includes(upperTarget)) ? [] : offeredHere.filter((label) => {
    const held = adjacentLetterPair(label);
    return !!held && (held[0] === targetAt || held[1] === targetAt);
  }).sort((a, b) => adjacentLetterPair(a)[0] - adjacentLetterPair(b)[0]);
  if (overlapping.length === 2) {
    const inStock = overlapping.filter((label) => available.map((l) => String(l).trim().toUpperCase()).includes(label));
    const both = `${overlapping[0]} and ${overlapping[1]}`;
    if (!inStock.length) {
      const placedOverlap = closestInStockPlaced(offeredHere, available, overlapping[1]);
      return { status: 'out-of-range', candidates: [], note: `Your ${upperTarget} is sold here as ${both}, and neither is in stock.`, soldAsPair: overlapping[1], soldInPairs: overlapping, pairedFrom: upperTarget, ...(placedOverlap ? { closestInStockLabel: placedOverlap.label, closestInStockNamed: placedOverlap } : {}) };
    }
    const pick = inStock[inStock.length - 1];
    const other = overlapping.find((label) => label !== pick);
    const note = inStock.length === 2
      ? `Your ${upperTarget} is sold here as both ${both}; ${pick}, the larger, is shown, and ${other} may suit you as well.`
      : `Your ${upperTarget} is sold here as ${both}; ${pick} is the one in stock.`;
    return {
      status: 'exact',
      candidates: [{ label: pick, relation: 'exact', distance: 0, confidence: inStock.length === 2 ? 'Likely fits' : 'Good match', note }],
      note: '',
      soldAsPair: pick,
      soldInPairs: overlapping,
      pairedFrom: upperTarget,
      bothInStock: inStock.length === 2,
    };
  }

  if (available.length === 0 && offeredAlphaLabels(grid).length) {
    return { status: 'out-of-range', candidates: [], note: 'No size on this listing is shown in stock.', nothingInStock: true, nothingInStockFrom: 'page' };
  }
  if (available.length === 0) {
    return { status: 'out-of-range', candidates: [], note: "This retailer's available sizes for this item couldn't be read." };
  }

  // Phase 369: a size read as printed ("Large Plus", src/sizeDataExtractor.js
  // _sdeModifiedLetter()) is matched whatever its case; every other token is
  // already upper case, so nothing else reads differently.
  const sameLabel = (a, b) => _asaCanonLetter(a) === _asaCanonLetter(b);
  if (available.some((label) => sameLabel(label, targetLabel))) {
    return { status: 'exact', candidates: [{ label: targetLabel, relation: 'exact', distance: 0, confidence: 'Good match', note: '' }], note: '' };
  }

  // Phase 363: the run the target is in, S to XXXL or 1X to 5X, and only
  // sizes of that same run are ranked against it.
  // Phase 373, Part 5.2: except on a listing that sells its letters up to XL
  // and then 1X, 2X and on, with no XXL or XXXL (Kindred Bravely's nursing
  // bras, S to XL then 1X to 3X). Its own run goes straight from XL to 1X, and
  // its own chart says so (XL is bands 38-40, 1X is 42-44), so there 1X is the
  // size after XL, and the one-size substitution steps between them. Nowhere
  // else is 1X placed against the run above.
  // A target the joined run does not hold (XXL, which such a listing does not
  // sell) is ranked in the misses run as before.
  const joined = listingRunJoinsAtXl(grid) && JOINED_AT_XL_ORDER.includes((_asaSameLetter[printedTarget] || printedTarget));
  const inRun = (label) => {
    const upper = _asaCanonLetter(label);
    if (joined && JOINED_AT_XL_ORDER.includes(upper)) return { order: JOINED_AT_XL_ORDER, index: JOINED_AT_XL_ORDER.indexOf(upper) };
    if (ALPHA_SIZE_ORDER.includes(upper)) return { order: ALPHA_SIZE_ORDER, index: ALPHA_SIZE_ORDER.indexOf(upper) };
    if (PLUS_SIZE_ORDER.includes(upper)) return { order: PLUS_SIZE_ORDER, index: PLUS_SIZE_ORDER.indexOf(upper) };
    return null;
  };
  // Phase 367, Part 2: her size is one of this listing's own options and not
  // in stock. Said as that, not as a size the listing doesn't carry: Curvy
  // Couture's "L+" and Blush's "S+" are real options, so a sold-out one was
  // told "doesn't carry your size" on the page selling it.
  const offered = offeredAlphaLabels(grid);
  const soldOutHere = (label) => offered.find((o) => sameLabel(o, label)) || null;
  // Phase 380, Stage 4 (Dan's decision, scope section 6, item 1): a refusal
  // always names the closest size in stock. For her own option, sold out and on
  // no ladder (SHEFIT's 1Luxe, Curvy Couture's L+), by the listing's own order
  // of options, the nearer on a tie the larger; for naming only.
  // `closestInStockNamed` carries how far it is, for "Closest in stock: S, one
  // size smaller." (Dan, 2026-09-29: every refusal in the approved format).
  const named = (placed) => (placed ? { closestInStockLabel: placed.label, closestInStockNamed: placed } : {});
  // A size the listing doesn't carry: the closest it has in stock, named.
  const notCarried = () => ({
    status: 'out-of-range', candidates: [], note: "This retailer doesn't carry your calculated size.",
    ...named(closestInStockPlaced(offered, available, printedTarget || targetLabel)),
  });
  const soldOutResult = (soldOut) => ({
    status: 'out-of-range', candidates: [], note: "Your size is sold here and isn't in stock.", soldOutHere: soldOut,
    ...named(closestInStockPlaced(offered, available, soldOut)),
  });
  const target = inRun(targetLabel);
  if (!target) {
    // The target size itself isn't in a known ordering — never guess at
    // "closest" here, only ever report a real exact match or an honest "not
    // offered."
    const soldOut = soldOutHere(printedTarget) || soldOutHere((targetLabel || '').trim().toUpperCase());
    if (soldOut) return soldOutResult(soldOut);
    return notCarried();
  }
  const targetIndex = target.index;

  const ranked = available
    .map((label) => ({ label, run: inRun(label) }))
    .filter((entry) => entry.run && entry.run.order === target.order) // only sizes of her own run, placed in it
    .map((entry) => ({ label: entry.label, index: entry.run.index, distance: Math.abs(entry.run.index - targetIndex) }))
    // Phase 433 (the final audit's S-2, Dan's decision 2026-10-13): of two sizes
    // equally close, the larger, as a refusal's named size already took it
    // (closestInStockPlaced()). Was the page's order, the smaller on a list that
    // counts up: Avidlove at 36"/42", L shown where XXL was as close.
    .sort((a, b) => (a.distance - b.distance) || (b.index - a.index));

  if (!ranked.length) {
    const soldOut = soldOutHere((targetLabel || '').trim().toUpperCase()) || soldOutHere(printedTarget);
    if (soldOut) return soldOutResult(soldOut);
    return notCarried();
  }

  // Phase 305: nothing in stock close enough to recommend. The nearest size
  // that IS in stock is kept, named, so the popup can say what is there and
  // why it is not recommended, rather than only that her size is not.
  const withinReach = ranked.filter((entry) => entry.distance <= MAX_ALPHA_SUBSTITUTION_DISTANCE);
  if (!withinReach.length) {
    const nearest = ranked[0];
    return {
      status: 'out-of-range',
      candidates: [],
      note: "Your size isn't in stock here, and no size close enough to recommend is.",
      nearestBeyondReach: {
        targetLabel,
        label: nearest.label,
        distance: nearest.distance,
        relation: nearest.index > targetIndex ? 'size-up' : 'size-down',
      },
    };
  }

  const candidates = withinReach.slice(0, _asaK.MAX_CANDIDATES).map((entry) => ({
    label: entry.label,
    relation: entry.index > targetIndex ? 'size-up' : 'size-down',
    distance: entry.distance,
    // Phase 305: every candidate is one size away now, so one rating.
    confidence: 'Likely fits',
    note: entry.index > targetIndex
      ? `One size up from your Measured Size, ${targetLabel}.`
      : `One size down from your Measured Size, ${targetLabel}.`,
  }));

  return {
    status: 'approximate',
    candidates,
    note: "Your exact size isn't offered here. Closest available size shown instead.",
  };
}

/**
 * Phase 23 Fix 2: the alpha-sized equivalent of sizeAvailability.js's
 * "nearby sizes" suggestions.
 *
 * A band/cup result has always been able to offer real alternatives (a
 * true sister size, a same-band cup swap). An alpha-sized result could
 * offer nothing at all, even though "if you want more room, the next
 * size up is L" is just as real and useful a thing to say.
 *
 * Deliberately NOT free to invent a neighbour: a suggestion is only
 * returned when that letter genuinely exists in the SAME source that
 * produced the recommendation (the retailer's own chart, or the
 * reference table's own values). Suggesting a size the source never
 * lists would be fabricating an option, which is the failure mode this
 * project keeps having to design against.
 *
 * Phase 382 (K19): stepped within her own run, the plus run (1X to 5X)
 * included, "2XL"/"3XL" read as XXL/XXXL, and on a listing joining its runs at
 * XL (`grid`, listingRunJoinsAtXl()) through that join, each row named as the
 * source spells it. It stepped XXS to XXXL only: a 2X shopper had no rows, XL
 * on a listing selling 1X next had only L, and "3XL" was dropped.
 *
 * @param {string} label - the recommended letter size
 * @param {string[]} availableLabels - the letters the producing source actually lists
 * @param {object|null} [grid] - Phase 382: the listing's letter grid, for a run joined at XL
 * @returns {Array<{label:string, relation:'size-up'|'size-down'}>}
 */
function adjacentAlphaSizes(label, availableLabels, grid) {
  const own = _asaCanonLetter(label);
  const joinedRun = !!grid && listingRunJoinsAtXl(grid) && JOINED_AT_XL_ORDER.includes(own);
  const order = joinedRun ? JOINED_AT_XL_ORDER : (ALPHA_SIZE_ORDER.includes(own) ? ALPHA_SIZE_ORDER : (PLUS_SIZE_ORDER.includes(own) ? PLUS_SIZE_ORDER : null));
  if (!order) return [];
  const at = order.indexOf(own);
  const byCanon = new Map();
  (availableLabels || []).forEach((l) => { const c = _asaCanonLetter(l); if (c && order.includes(c) && !byCanon.has(c)) byCanon.set(c, String(l).trim()); });
  const rows = [];
  if (order[at + 1] && byCanon.has(order[at + 1])) rows.push({ label: byCanon.get(order[at + 1]), relation: 'size-up' });
  if (at > 0 && byCanon.has(order[at - 1])) rows.push({ label: byCanon.get(order[at - 1]), relation: 'size-down' });
  return rows;
}

/**
 * Phase 364, Part 3: a listing's letter options that each list the band/cup
 * sizes they are made for ("L (32DD, 34D, 36C)", "XS (30A-E, 32A-C)",
 * "(X-Small) 30-32DD/DDD"; src/sizeDataExtractor.js listedSizesOfLabel()).
 * They are the listing's own chart, the strongest source, one option at a time.
 *
 * Each option's cells in this project's letters: its printed cups read
 * through the lettering popup.js hands in (the display layer's
 * listedCupLetters(): the brand's own display vocabulary where it declares
 * one, else the lettering the listing's letters chose, content.js, Phase 363's
 * rule), else as this project's own; a range expanded along that ladder. A cup
 * no ladder names is left out. This module never reads the display layer
 * itself (its display test, Phase 134).
 *
 * @param {object} alphaGrid
 * @param {{vocabulary:({ours:string[], theirs:string[]}|null), decidedBy:(string|null), reading:(string|null), pastDD:string[]}|null} letters
 * @returns {{cells:{[token:string]:string[]}, decidedBy:(string|null), reading:(string|null), pastDD:string[]}}
 */
function _asaListedCells(alphaGrid, letters) {
  const listed = (alphaGrid && alphaGrid.listedSizes) || {};
  const cupLetters = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine').CUP_LETTERS : CUP_LETTERS;
  const vocab = (letters && letters.vocabulary) || null;
  const lettering = letters && letters.decidedBy ? letters : null;
  const ladder = vocab ? vocab.theirs : cupLetters;
  const ours = (printed) => {
    const at = ladder.indexOf(String(printed || '').toUpperCase());
    if (at === -1) return null;
    return vocab ? vocab.ours[at] : ladder[at];
  };
  const cells = {};
  // Phase 425: printed sizes whose cup no ladder names (left out of the cells).
  let unread = 0;
  Object.keys(listed).forEach((token) => {
    const out = [];
    (listed[token] || []).forEach((size) => {
      let printed = [];
      if (size.cupRange) {
        const from = ladder.indexOf(String(size.cupRange[0]).toUpperCase());
        const to = ladder.indexOf(String(size.cupRange[1]).toUpperCase());
        if (from !== -1 && to >= from) printed = ladder.slice(from, to + 1);
        else unread += 1;
      } else {
        printed = [size.cup, size.cupAlso].filter(Boolean);
      }
      const read = printed.map(ours);
      unread += read.filter((cup) => !cup).length;
      read.filter(Boolean).forEach((cup) => out.push(`${size.band}${cup}`));
    });
    cells[token] = [...new Set(out)];
  });
  return { cells, unread, decidedBy: lettering ? lettering.decidedBy : null, reading: lettering ? lettering.reading : null, pastDD: lettering ? (lettering.pastDD || []) : [] };
}

/**
 * Phase 364, Part 3: the listed option that is her size: the one option
 * listing her own band and cup; else, within the band/cup substitution rules
 * (src/sizeAvailability.js findAvailableSize(), which caps band steps and
 * distance), the one option listing a true sister size of hers. Null when no
 * option lists either, or two options list the same one (the listing's chart
 * then names two sizes, and none is picked).
 *
 * @param {{band:number, cup:string, label?:string}} size - her own size, this project's letters
 * @param {object} alphaGrid - with listedSizes
 * @param {object|null} letters - the display layer's listedCupLetters() answer
 * @returns {{token:string, cell:string, relation:string, decidedBy:(string|null), reading:(string|null)}|null}
 */
function listedSizeFor(size, alphaGrid, letters) {
  if (!size || size.band == null || !size.cup || !alphaGrid || !alphaGrid.listedSizes) return null;
  const { cells, decidedBy, reading, pastDD } = _asaListedCells(alphaGrid, letters);
  const own = `${size.band}${size.cup}`;
  const holding = (cell) => Object.keys(cells).filter((token) => cells[token].includes(cell));
  const exact = holding(own);
  // Phase 426: a lettering only the listing's evidence chose among several is
  // Limited Data where the answer's cup is one the readings differ on (past DD,
  // which UK letters and this project's share).
  const limited = (cell) => (letters && letters.limited === true && !/^\d+(?:AA|A|B|C|D|DD)$/.test(cell) ? { limited: true } : {});
  if (exact.length === 1) return { token: exact[0], cell: own, relation: 'exact', decidedBy, reading, pastDD, ...limited(own) };
  if (exact.length > 1) return null;
  const all = [...new Set(Object.values(cells).flat())];
  if (!all.length) return null;
  const findAvailable = (typeof module !== 'undefined' && module.exports) ? _asaSizeAvailabilityLazyModule().findAvailableSize : findAvailableSize;
  const split = (cell) => { const m = /^(\d+)([A-Z]+)$/.exec(cell); return { band: Number(m[1]), cup: m[2] }; };
  const ranked = findAvailable({ band: size.band, cup: size.cup }, {
    availableBands: [...new Set(all.map((c) => split(c).band))],
    availableCups: [...new Set(all.map((c) => split(c).cup))],
    availablePairs: all,
  });
  const top = ranked.candidates && ranked.candidates[0];
  if (!top || !/^sister-size-/.test(top.relation)) return null;
  const sister = holding(top.label);
  return sister.length === 1 ? { token: sister[0], cell: top.label, relation: top.relation, decidedBy, reading, pastDD, ...limited(top.label) } : null;
}

/**
 * Phase 364, Part 3: the stock step for a listed option. In stock, it is the
 * answer. Sold out, the in-stock listed options are ranked by the cells they
 * list against her size, by the same band/cup rules, and the one holding the
 * nearest cell is offered; nothing within reach, "not available here". The
 * candidate names the option, and carries the cell it was picked by.
 *
 * @returns {{status:string, candidates:Array, note:string, trueSize:object}}
 */
function findAvailableListedSize(size, answer, alphaGrid, letters) {
  const available = (alphaGrid && alphaGrid.availableLabels) || [];
  const trueSize = { band: size.band, cup: size.cup, label: `${size.band}${size.cup}` };
  // Phase 435: a cup-group size the listing doesn't sell at all (ThirdLove's
  // SM++ on a plain XS-to-3X listing) is not "sold here, not in stock".
  const offered = alphaGrid && Array.isArray(alphaGrid.offeredLabels) ? alphaGrid.offeredLabels : null;
  const plain = (label) => String(label || '').replace(/\s+/g, ' ').trim().toUpperCase();
  const notOffered = !!offered && !offered.some((label) => plain(label) === plain(answer.token));
  if (available.includes(answer.token)) {
    return { status: 'exact', trueSize, candidates: [{ label: answer.token, relation: 'exact', distance: 0, confidence: 'Good match', note: '', listedCell: answer.cell }], note: '' };
  }
  const { cells } = _asaListedCells(alphaGrid, letters);
  const inStock = Object.keys(cells).filter((token) => available.includes(token) && token !== answer.token);
  const pool = [...new Set(inStock.flatMap((token) => cells[token]))];
  // Phase 425: the option in stock holding the size nearest hers, named beside
  // the refusal below, as every refusal names the closest in stock (7.2.11,
  // Phase 380, Stage 4, item 1); until Phase 425 none was named here (7.4.2).
  let closestInStock = null;
  if (pool.length) {
    const findAvailable = (typeof module !== 'undefined' && module.exports) ? _asaSizeAvailabilityLazyModule().findAvailableSize : findAvailableSize;
    const split = (cell) => { const m = /^(\d+)([A-Z]+)$/.exec(cell); return { band: Number(m[1]), cup: m[2] }; };
    const ranked = findAvailable({ band: size.band, cup: size.cup }, {
      availableBands: [...new Set(pool.map((c) => split(c).band))],
      availableCups: [...new Set(pool.map((c) => split(c).cup))],
      availablePairs: pool,
    });
    const top = ranked.candidates && ranked.candidates[0];
    const holders = top ? inStock.filter((token) => cells[token].includes(top.label)) : [];
    if (top && holders.length === 1) {
      return {
        status: /^sister-size-/.test(top.relation) ? 'substituted' : 'approximate',
        trueSize,
        candidates: [{ label: holders[0], relation: top.relation, distance: top.distance, confidence: top.confidence, note: top.note, listedCell: top.label, band: top.band, cup: top.cup }],
        note: notOffered ? `Your size, ${answer.token}, isn't sold on this listing.` : `Your size's option, ${answer.token}, isn't in stock.`,
      };
    }
    const nearest = top || ranked.nearestBeyondReach;
    closestInStock = nearest ? (inStock.find((token) => cells[token].includes(nearest.label)) || null) : null;
  }
  return {
    status: 'out-of-range', trueSize, candidates: [],
    note: notOffered
      ? `Your size, ${answer.token}, isn't sold on this listing, and no option it sells lists a size close enough to recommend.`
      : `Your size's option, ${answer.token}, isn't in stock, and no other option lists a size close enough to recommend.`,
    ...(notOffered ? { listedNotOffered: answer.token } : { listedSoldOut: answer.token }),
    ...(closestInStock ? { closestInStockLabel: closestInStock, closestInStockNamed: { label: closestInStock } } : {}),
  };
}

/**
 * Phase 425 (Dan's answer at the 424 merge, 2026-10-12): a listing whose every
 * option lists the band/cup sizes it is made for (Kat the Label's
 * "M (30D, 32C-D, 34B-C)"), where no option lists her own size or a true
 * sister size of it. The listing's own words leave her out, so she is refused,
 * for every seller, recognised or not, and the closest listed option is named:
 * the one holding the cell nearest her size by the band/cup rules
 * (findAvailableSize(), its nearest beyond reach where nothing is within it),
 * among the options in stock first. Null where any option lists no sizes, any
 * printed cup isn't read, her size is listed (by one option, or ambiguously by
 * two), or a sister size of hers is listed (listedSizeFor()'s case).
 *
 * The printed cups are read in every lettering the display layer offers
 * (listedCupLetterReadings(): the one the listing's letters choose, then the
 * listing letterings Phase 363's rule chooses among), and only a reading that
 * reads every printed cup counts: she is left out only where no such reading
 * lists her size or a sister size of it. Kat the Label prints DD, E and F
 * together, which Phase 363's rule leaves undecided; only UK letters read them
 * all. The closest is named in the first such reading.
 *
 * @param {{band:number, cup:string}} size - her own size, this project's letters
 * @param {object} alphaGrid - with listedSizes
 * @param {object|null|Array<object|null>} readings - listedCupLetterReadings(), or one listedCupLetters() answer
 * @returns {{token:string, cell:string, inStock:boolean}|null}
 */
function listedSizesLeaveOut(size, alphaGrid, readings) {
  if (!size || size.band == null || !size.cup || !alphaGrid || !alphaGrid.listedSizes) return null;
  const offered = alphaGrid.offeredLabels || alphaGrid.availableLabels || [];
  if (!offered.length) return null;
  const complete = (Array.isArray(readings) ? readings : [readings]).map((letters) => _asaListedCells(alphaGrid, letters))
    .filter(({ cells, unread }) => !unread && Object.keys(cells).length && offered.every((label) => Object.keys(cells).includes(label))
      && Object.keys(cells).every((token) => cells[token].length));
  if (!complete.length) return null;
  let named = null;
  for (const { cells } of complete) {
    const hit = _asaLeftOutIn(cells, size, alphaGrid);
    if (!hit) return null;
    named = named || hit;
  }
  return named;
}

/**
 * Phase 425: listedSizesLeaveOut() in one reading's cells: null where an option
 * lists her size or a true sister size of it, else the closest option (in
 * stock first).
 */
function _asaLeftOutIn(cells, size, alphaGrid) {
  const tokens = Object.keys(cells);
  const own = `${size.band}${size.cup}`;
  if (tokens.some((token) => cells[token].includes(own))) return null;
  const findAvailable = (typeof module !== 'undefined' && module.exports) ? _asaSizeAvailabilityLazyModule().findAvailableSize : findAvailableSize;
  const split = (cell) => { const m = /^(\d+)([A-Z]+)$/.exec(cell); return { band: Number(m[1]), cup: m[2] }; };
  const rank = (from) => {
    const pool = [...new Set(from.flatMap((token) => cells[token]))];
    return findAvailable({ band: size.band, cup: size.cup }, {
      availableBands: [...new Set(pool.map((c) => split(c).band))],
      availableCups: [...new Set(pool.map((c) => split(c).cup))],
      availablePairs: pool,
    });
  };
  if ((rank(tokens).candidates || []).some((c) => /^sister-size-/.test(c.relation))) return null;
  const available = alphaGrid.availableLabels || [];
  const closestAmong = (from) => {
    if (!from.length) return null;
    const ranked = rank(from);
    const top = (ranked.candidates && ranked.candidates[0]) || ranked.nearestBeyondReach;
    const holder = top ? from.find((token) => cells[token].includes(top.label)) : null;
    return holder ? { token: holder, cell: top.label } : null;
  };
  const inStock = closestAmong(tokens.filter((token) => available.includes(token)));
  if (inStock) return { ...inStock, inStock: true };
  const any = closestAmong(tokens);
  return any ? { ...any, inStock: false } : null;
}

/**
 * Phase 426 (Dan's answer to Phase 425's question 1): the lettering a listing's
 * listed answers are read in. The first reading (listedCupLetters(): a brand's
 * own letters, else the one the listing's letters choose, else this project's)
 * where it reads every cup the options print. Where it doesn't, and exactly one
 * of the listing letterings Phase 363's rule chooses among reads every printed
 * cup, that one, marked as chosen by the listing's own evidence (decidedBy
 * 'evidence', `limited`: rated Limited Data and said so, Dan's answer). Kat the Label prints
 * DD, E and F together ("XL (34DD-E, 36D-DD)", "3X (36G, 38E-F)"), which the
 * rule leaves undecided; only UK letters read them all, as Phase 425's refusal
 * already reads them (listedSizesLeaveOut()). Otherwise the first, as before.
 *
 * @param {object} alphaGrid - with listedSizes
 * @param {Array<object|null>|null} readings - listedCupLetterReadings()
 * @returns {object|null} a listedCupLetters()-shaped answer
 */
function listedAnswerLetters(alphaGrid, readings) {
  if (!Array.isArray(readings) || !readings.length) return null;
  const first = readings[0];
  if (!alphaGrid || !alphaGrid.listedSizes || readings.length === 1) return first;
  const readsAll = (letters) => _asaReadsEveryListedCup(alphaGrid, letters);
  if (readsAll(first)) return first;
  const full = readings.slice(1).filter(readsAll);
  return full.length === 1 ? { ...full[0], decidedBy: 'evidence', limited: true } : first;
}

/** Phase 426: a reading that reads every cup the listed options print, each option listing a size. */
function _asaReadsEveryListedCup(alphaGrid, letters) {
  const { cells, unread } = _asaListedCells(alphaGrid, letters);
  return !unread && Object.keys(cells).length > 0 && Object.keys(cells).every((token) => cells[token].length);
}

/**
 * Phase 433 (the final audit's S-6): where the first reading doesn't read every
 * printed cup and several of the listing letterings do (listedAnswerLetters()
 * then keeps the first, which can't read them), but every one of those readings
 * puts her in the same option, that option is her answer: no reading leaves a
 * doubt about which option holds her. LUCKMEEY's strapless bra at Amazon
 * (amazon-B0H6XCZRXM) prints "(X-Small) 32D/F" beside "(X-Small) 32A/C": UK
 * letters read D to F as D, DD, E, F (our D to G), the continental and DD-F-G
 * letterings as our D to DDD, and all three put a 32DDD in "(X-Small) 32D/F",
 * where before no reading was taken and she was refused naming nothing. The
 * answer is chosen by the listing's evidence (decidedBy 'evidence', `limited`),
 * read through the first of the agreeing readings. Null otherwise.
 *
 * @param {{band:number, cup:string}} size - her own size, this project's letters
 * @param {object} alphaGrid - with listedSizes
 * @param {Array<object|null>|null} readings - listedCupLetterReadings()
 * @returns {{answer:object, letters:object}|null}
 */
function listedSizeAgreedFor(size, alphaGrid, readings) {
  if (!size || !Array.isArray(readings) || readings.length < 3 || !alphaGrid || !alphaGrid.listedSizes) return null;
  if (_asaReadsEveryListedCup(alphaGrid, readings[0])) return null;
  const full = readings.slice(1).filter((letters) => _asaReadsEveryListedCup(alphaGrid, letters))
    .map((letters) => ({ ...letters, decidedBy: 'evidence', limited: true }));
  if (full.length < 2) return null;
  const answers = full.map((letters) => listedSizeFor(size, alphaGrid, letters));
  if (answers.some((a) => !a) || new Set(answers.map((a) => `${a.token}|${a.relation}|${a.cell}`)).size !== 1) return null;
  return { answer: answers[0], letters: full[0] };
}

/**
 * Phase 433 (the final audit's S-6): the listed option in stock holding the
 * size nearest hers, for a refusal that would otherwise name nothing (every
 * refusal names the closest in stock, Phase 380, Stage 4, item 1). Ranked by
 * the band/cup rules (findAvailableSize(), its nearest beyond reach where
 * nothing is within it) over the cells of the first reading that reads every
 * printed cup. LUCKMEEY's "(X-Small) 32A/C" for a 32G, whose readings disagree
 * on whether "(X-Small) 32D/F" holds her. Null where no option is in stock.
 *
 * @param {{band:number, cup:string}} size
 * @param {object} alphaGrid - with listedSizes
 * @param {Array<object|null>|null} readings - listedCupLetterReadings()
 * @returns {{token:string, cell:string}|null}
 */
function closestListedInStock(size, alphaGrid, readings) {
  if (!size || size.band == null || !size.cup || !alphaGrid || !alphaGrid.listedSizes || !Array.isArray(readings)) return null;
  const letters = readings.find((r) => _asaReadsEveryListedCup(alphaGrid, r));
  if (letters === undefined) return null;
  const { cells } = _asaListedCells(alphaGrid, letters);
  const available = alphaGrid.availableLabels || [];
  const inStock = Object.keys(cells).filter((token) => available.includes(token) && cells[token].length);
  if (!inStock.length) return null;
  const findAvailable = (typeof module !== 'undefined' && module.exports) ? _asaSizeAvailabilityLazyModule().findAvailableSize : findAvailableSize;
  const split = (cell) => { const m = /^(\d+)([A-Z]+)$/.exec(cell); return { band: Number(m[1]), cup: m[2] }; };
  const pool = [...new Set(inStock.flatMap((token) => cells[token]))];
  const ranked = findAvailable({ band: size.band, cup: size.cup }, {
    availableBands: [...new Set(pool.map((c) => split(c).band))],
    availableCups: [...new Set(pool.map((c) => split(c).cup))],
    availablePairs: pool,
  });
  const top = (ranked.candidates && ranked.candidates[0]) || ranked.nearestBeyondReach;
  const holder = top ? inStock.find((token) => cells[token].includes(top.label)) : null;
  return holder ? { token: holder, cell: top.label } : null;
}

/**
 * Phase 433 (the final audit's S-6): whether no reading reads any cup the
 * listed options print (every option's cells empty in every reading), so the
 * listing's own words about its cups (a title's "A-C Cup") are all it says.
 *
 * @param {object} alphaGrid - with listedSizes
 * @param {Array<object|null>|null} readings - listedCupLetterReadings()
 * @returns {boolean}
 */
function listedSizesUnread(alphaGrid, readings) {
  if (!alphaGrid || !alphaGrid.listedSizes || !Array.isArray(readings) || !readings.length) return false;
  return readings.every((letters) => {
    const { cells } = _asaListedCells(alphaGrid, letters);
    return Object.keys(cells).every((token) => !cells[token].length);
  });
}

// Phase 380, Stage 3: required once, on first use (a top-level require would be
// circular); resolving it on every call made a catalogue replay much slower.
let _asaSizeAvailabilityLazy = null;
const _asaSizeAvailabilityLazyModule = () => (_asaSizeAvailabilityLazy || (_asaSizeAvailabilityLazy = require('./sizeAvailability')));

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { letterPlace, canonicalLetter: _asaCanonLetter, offeredAlphaLabels, closestInStockByOrder, closestInStockPlaced, listedSizeFor, findAvailableListedSize, listedSizesLeaveOut, listedAnswerLetters, listedSizeAgreedFor, listedSizesUnread, closestListedInStock, findAvailableAlphaSize, pairedLabelHolding, nearbyRowsOnPairedGrid, alphaSizeIndex, listingRunJoinsAtXl, adjacentAlphaSizes, ALPHA_SIZE_ORDER, PLUS_SIZE_ORDER, MAX_ALPHA_SUBSTITUTION_DISTANCE };
}
