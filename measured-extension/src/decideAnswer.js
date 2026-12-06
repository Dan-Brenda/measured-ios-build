/**
 * Measured — the decision pipeline (Phase 380, Stage 3, step 5).
 *
 * Every decision between her two measurements and the card, in order, in one
 * pure function: the brand's entry and the listing's lettering, the size (the
 * brand's own method where one is live, else Measured's), the style step, a
 * body below band 28 at her own band, the listing's cup letters, the letter
 * options that list the sizes they are made for, the stock step (band/cup,
 * letter, listed, projected, unmade), the letters-only refusal, and the half
 * cup. popup.js renderProductResponse() hands it the page's payload and paints
 * what it returns (showProductMatch()); nothing here reads the page.
 *
 * The separability rule (ENGINE_SEPARABILITY_CHECK.md): this file and what it
 * calls never touch the DOM, chrome.*, the network or storage. Its inputs are
 * the content script's payload, brands.json and styleModifiers.json, already
 * loaded, so the same engine can answer for a Shopify app or an API.
 * decideAnswer.test.js loads it in bare Node, with no DOM globals.
 *
 * Loaded in popup.html after every engine file and before popup.js; required
 * in Node.
 */

const _daNode = typeof module !== 'undefined' && module.exports;

/**
 * The engine's functions: required in Node, the loaded scripts' globals in the
 * popup. Built once: resolving the requires on every answer made a catalogue
 * replay thirty times slower.
 */
let _daEngineCache = null;
function _daEngine() {
  if (_daEngineCache) return _daEngineCache;
  _daEngineCache = _daBuildEngine();
  return _daEngineCache;
}

function _daBuildEngine() {
  if (_daNode) {
    const engine = {};
    const _fitEngine = require('./fitEngine');
    engine.calculateSize = _fitEngine.calculateSize;
    engine.belowFloorClaimSize = _fitEngine.belowFloorClaimSize;
    engine.belowFloorSize = _fitEngine.belowFloorSize;
    const _brandFormula = require('./brandFormula');
    engine.hasVerifiedBandFormula = _brandFormula.hasVerifiedBandFormula;
    engine.hasRecordOnlyBandRule = _brandFormula.hasRecordOnlyBandRule;
    engine.hasWholeInchOnlyVerification = _brandFormula.hasWholeInchOnlyVerification;
    engine.calculateBrandSize = _brandFormula.calculateBrandSize;
    const _styleAdjustment = require('./styleAdjustment');
    engine.cupGroupSizesForListing = _styleAdjustment.cupGroupSizesForListing;
    engine.cupGroupSizesForBra = _styleAdjustment.cupGroupSizesForBra;
    engine.cupGroupAnswersBandCupNamedBras = _styleAdjustment.cupGroupAnswersBandCupNamedBras;
    engine.getAdjustedSize = _styleAdjustment.getAdjustedSize;
    engine.withListingCupLetters = _styleAdjustment.withListingCupLetters;
    engine.listedSizeResult = _styleAdjustment.listedSizeResult;
    engine.hasNoResolvableAlphaSize = _styleAdjustment.hasNoResolvableAlphaSize;
    engine.cupGroupListedSizes = _styleAdjustment.cupGroupListedSizes;
    engine.projectVerifiedAlphaLabel = _styleAdjustment.projectVerifiedAlphaLabel;
    engine.closestLetterBeyondSources = _styleAdjustment.closestLetterBeyondSources;
    const _sizeAvailability = require('./sizeAvailability');
    engine.sizeGridPairsReadable = _sizeAvailability.sizeGridPairsReadable;
    engine.splitRowsWithoutPairs = _sizeAvailability.splitRowsWithoutPairs;
    engine.rowsLeaveOut = _sizeAvailability.rowsLeaveOut;
    engine.rowsConfirmed = _sizeAvailability.rowsConfirmed;
    engine.closestOnRows = _sizeAvailability.closestOnRows;
    engine.bandStepCost = _sizeAvailability.bandStepCost;
    engine.sistersOnRows = _sizeAvailability.sistersOnRows;
    engine.findUnmadeListingSize = _sizeAvailability.findUnmadeListingSize;
    engine.findAvailableSize = _sizeAvailability.findAvailableSize;
    engine.withStockShown = _sizeAvailability.withStockShown;
    engine.halfCupShown = _sizeAvailability.halfCupShown;
    engine.bandOnlyStock = _sizeAvailability.bandOnlyStock;
    engine.readListingCupRange = _sizeAvailability.readListingCupRange;
    engine.readTitleCupRange = require('./sizeLabelReader').readTitleCupRange;
    const _alphaSizeAvailability = require('./alphaSizeAvailability');
    engine.listedSizeFor = _alphaSizeAvailability.listedSizeFor;
    engine.findAvailableListedSize = _alphaSizeAvailability.findAvailableListedSize;
    engine.listedSizesLeaveOut = _alphaSizeAvailability.listedSizesLeaveOut;
    engine.listedAnswerLetters = _alphaSizeAvailability.listedAnswerLetters;
    engine.listedSizeAgreedFor = _alphaSizeAvailability.listedSizeAgreedFor;
    engine.listedSizesUnread = _alphaSizeAvailability.listedSizesUnread;
    engine.closestListedInStock = _alphaSizeAvailability.closestListedInStock;
    engine.closestInStockPlaced = _alphaSizeAvailability.closestInStockPlaced;
    engine.letterPlace = _alphaSizeAvailability.letterPlace;
    engine.findAvailableAlphaSize = _alphaSizeAvailability.findAvailableAlphaSize;
    const _cupDisplay = require('./cupDisplay');
    engine.entryForHostCupLetters = _cupDisplay.entryForHostCupLetters;
    engine.entryForListingCupLetters = _cupDisplay.entryForListingCupLetters;
    engine.listedCupLetters = _cupDisplay.listedCupLetters;
    engine.listedCupLetterReadings = _cupDisplay.listedCupLetterReadings;
    engine.displayCup = _cupDisplay.displayCup;
    engine.displaySizeLabel = _cupDisplay.displaySizeLabel;
    const _letterConsensus = require('./letterConsensus');
    engine.brandRecordsLetterSizing = _letterConsensus.brandRecordsLetterSizing;
    engine.usualLetterAllowedFor = _letterConsensus.usualLetterAllowedFor;
    engine.letterTableInUse = _letterConsensus.letterTableInUse;
    engine.brandLetterRecordFor = _letterConsensus.brandLetterRecordFor;
    engine.letterConsensusFor = _letterConsensus.letterConsensusFor;
    engine.letterFamilyOf = _letterConsensus.letterFamilyOf;
    engine.usableListingChart = require('./chartMatcher').usableListingChart;
    engine.matchMeasurementsToChart = require('./chartMatcher').matchMeasurementsToChart;
    engine.chartMeasurementsFor = _styleAdjustment.chartMeasurementsFor;
    engine.readSizeLabel = require('./sizeLabelReader').readSizeLabel;
    // Phase 458: a brand's band and cup range read through its own letters, for an
    // answer asked with no listing (brandLevelRange()).
    const _cupLadder = require('./cupLadder');
    engine.resolveCupLadder = _cupLadder.resolveCupLadder;
    engine.toStandardCup = _cupLadder.toStandardCup;
    // Phase 518 (the 1.1.0 audit, F1.1 and F1.3): a range end read through the brand's display
    // letters, or on every ladder this project records.
    engine.CUP_VOCABULARIES = _cupLadder.CUP_VOCABULARIES;
    engine.resolveCupDisplay = _cupDisplay.resolveCupDisplay;
    engine.brandOwnEuropeanLabel = require('./europeanBandLabels').brandOwnEuropeanLabel;
    engine.brandBandRangeInUs = require('./europeanBandLabels').brandBandRangeInUs;
    engine.brandLabelFromOwnChart = require('./europeanBandLabels').brandLabelFromOwnChart;
    return engine;
  }
  return {
    calculateSize, belowFloorClaimSize, belowFloorSize,
    hasVerifiedBandFormula, hasRecordOnlyBandRule, hasWholeInchOnlyVerification, calculateBrandSize,
    cupGroupSizesForListing, cupGroupSizesForBra, cupGroupAnswersBandCupNamedBras, getAdjustedSize, withListingCupLetters, listedSizeResult, hasNoResolvableAlphaSize, cupGroupListedSizes, projectVerifiedAlphaLabel, closestLetterBeyondSources,
    sizeGridPairsReadable, splitRowsWithoutPairs, rowsLeaveOut, rowsConfirmed, closestOnRows, bandStepCost, sistersOnRows, findUnmadeListingSize, findAvailableSize, withStockShown, halfCupShown, bandOnlyStock, readListingCupRange, readTitleCupRange,
    listedSizeFor, findAvailableListedSize, listedSizesLeaveOut, listedAnswerLetters, listedSizeAgreedFor, listedSizesUnread, closestListedInStock, closestInStockPlaced, letterPlace, findAvailableAlphaSize,
    entryForHostCupLetters, entryForListingCupLetters, listedCupLetters, listedCupLetterReadings, displayCup, displaySizeLabel,
    brandRecordsLetterSizing, usualLetterAllowedFor, letterTableInUse, brandLetterRecordFor, usableListingChart,
    letterConsensusFor: typeof letterConsensusFor === 'function' ? letterConsensusFor : null,
    letterFamilyOf: typeof letterFamilyOf === 'function' ? letterFamilyOf : null,
    matchMeasurementsToChart, chartMeasurementsFor, readSizeLabel,
    resolveCupLadder, toStandardCup,
    CUP_VOCABULARIES: typeof CUP_VOCABULARIES !== 'undefined' ? CUP_VOCABULARIES : null,
    resolveCupDisplay: typeof resolveCupDisplay === 'function' ? resolveCupDisplay : null,
    brandOwnEuropeanLabel: typeof brandOwnEuropeanLabel === 'function' ? brandOwnEuropeanLabel : null,
    brandBandRangeInUs: typeof brandBandRangeInUs === 'function' ? brandBandRangeInUs : null,
    brandLabelFromOwnChart: typeof brandLabelFromOwnChart === 'function' ? brandLabelFromOwnChart : null,
  };
}

/**
 * Phase 360: a size worked out at 28 for a body whose own band is below the
 * ladder, moved to her own band by the same sister-size step (fitEngine.js
 * belowFloorSize()), carrying the 28 it was sized at. Anything that is not a
 * band and cup size at 28 (a letter answer, a band a listing claim moved, a
 * brand's range clamp) comes back unchanged.
 *
 * @param {object} size - calculateBrandSize()'s or getAdjustedSize()'s result
 * @param {number} steps - band steps from her band up to 28
 * @returns {object}
 */
function sizeAtOwnBandBelowFloor(size, steps) {
  if (!size || size.bandClamped || size.band == null) return size;
  const own = _daEngine().belowFloorSize(size, steps);
  if (!own) return size;
  return {
    ...size,
    band: own.band,
    cup: own.cup,
    label: own.label,
    belowBandFloor: { band: own.band, cup: own.cup, label: own.label, steps, sister: { band: size.band, cup: size.cup, label: size.label } },
  };
}

/**
 * Her answer on one listing: everything showProductMatch() paints.
 *
 * @param {object} response - the content script's payload
 * @param {{underbust:number, bust:number}} measurements - in inches
 * @param {object} brandData - brands.json
 * @param {object} styleModifiers - src/styleModifiers.json
 * @returns {{product:object, adjusted:object, gridResult:(object|null), gridSkippedReason:(string|null),
 *   productUnavailable:boolean, measurements:object, provenance:object, baseSize:object, stockStatus:*,
 *   alphaProjection:(object|null), displayEntry:(object|null), grids:object, brandEntry:(object|null), detectionMeta:object}}
 */
/**
 * Phase 380, Stage 4 (Dan's Target bug, Maidenform SE6990 at 32"/38"): what a
 * listing's own band and cup rows say is not made, whatever else is unknown.
 * Split rows: her band on no chip of the band row, which lists every band sold
 * out or not (sizeDataExtractor.js offeredBands), or, where the page shows her
 * band selected, her cup on no chip of the cup row (then her band's own cups).
 * One row of whole sizes: her size on no option of it (offeredPairs), or,
 * where some printed cup letters did not read (cupRow), her band on none.
 * Phase 436 (Dan's brief, item 1): and on split rows, her cup on no chip of the
 * cup row, which lists every cup sold out or not (sizeAvailability.js
 * rowsLeaveOut(), never on a host whose cup row follows the selected band).
 *
 * @param {object|null} grid - response.grid
 * @param {{band:number, cup:string}|null} size
 * @returns {boolean}
 */
function gridSaysNotMade(grid, size) {
  if (!grid || !size || size.band == null || !size.cup) return false;
  // Phase 480: a store that lists only the sizes it still has (TJ Maxx, Marshalls, Sierra) says nothing of
  // what the bra is made in: a size missing from its list may be made, and sold out there.
  if (grid.listsOnlySizesLeft === true) return false;
  if (grid.splitSelector !== true) {
    const offered = Array.isArray(grid.offeredPairs) ? grid.offeredPairs : [];
    if (!offered.length) return false;
    if (Array.isArray(grid.cupRow)) return !offered.some((pair) => Number(/^\d+/.exec(pair)[0]) === size.band);
    return !offered.includes(`${size.band}${size.cup}`);
  }
  return !!_daEngine().rowsLeaveOut(grid, size);
}

/**
 * Phase 239's "never made" result (findUnmadeListingSize()'s shape), from the rows.
 * Phase 436 (Dan's brief, item 1): with which row leaves her out and where
 * (`rowsLeaveOut`, so the card can say the listing's sizes stop before hers),
 * and the closest size the rows sell, her true sister size first, named with
 * its stock unread (sizeAvailability.js closestOnRows(): "Closest size here").
 */
function notMadeByRows(size, grid, madeSizes) {
  const engine = _daEngine();
  const left = grid ? engine.rowsLeaveOut(grid, size) : null;
  let closest = left ? engine.closestOnRows(size, grid, madeSizes) : null;
  // Where the rows state that combination in stock (Macy's tiles, the pair with
  // the chip selected), it is named as in stock.
  if (closest && Array.isArray(grid.statedInStockPairs) && grid.statedInStockPairs.includes(closest.label)) {
    const { stockNotShown, ...inStock } = closest;
    closest = inStock;
  }
  return {
    status: 'out-of-range',
    trueSize: { band: size.band, cup: size.cup, label: `${size.band}${size.cup}` },
    candidates: [],
    note: "This listing's own size rows don't include this size.",
    notMade: true,
    notOfferedByRows: true,
    ...(left ? { rowsLeaveOut: left } : {}),
    ...(closest ? { nearestBeyondReach: closest } : {}),
  };
}

/**
 * Phase 450 (Dan's brief, item 3): her size on split rows whose cup row is the
 * selected band's own cups (`cupRowFollowsBand`, Target) where nothing lists
 * which pairs are made, once the rows have not left her out (gridSaysNotMade()).
 *
 *   - Her band selected: its chips state her size's stock in the colour on
 *     screen, as the page says. Crossed ("Cup Size, DDD - Out of Stock"): sold
 *     out in this colour (`soldOutOnRows`), the closest in stock named only
 *     among the pairs this row states in stock (never another band's, which
 *     the row can't confirm). Unmarked: in stock. Where unmarked chips state
 *     nothing (a partner's listing before its stock answer): her size, made,
 *     its stock unread.
 *   - Another band selected: her size, its stock unread, rated as not confirmed
 *     made (`rowsOnOtherBand`, Good Match, "Pick your band size to confirm"). Her
 *     sister sizes aren't named: no row shows their band's cups.
 *   - No band selected: nothing here (null), the card as before.
 *
 * @param {{band:number, cup:string}} size
 * @param {object} grid - response.grid
 * @returns {object|null} a grid result, or null
 */
function onSelectedBandRows(size, grid) {
  if (!size || size.band == null || !size.cup || !grid || grid.cupRowBand == null) return null;
  const bands = (Array.isArray(grid.offeredBands) ? grid.offeredBands : []).map(Number);
  if (!bands.includes(size.band)) return null;
  const label = `${size.band}${size.cup}`;
  const trueSize = { band: size.band, cup: size.cup, label };
  const exact = { band: size.band, cup: size.cup, label, relation: 'exact', distance: 0, note: '', confidence: 'Good match' };
  if (grid.cupRowBand !== size.band) {
    return { status: 'exact', trueSize, candidates: [exact], note: '', stockUnconfirmed: label, stockUnreadOnRows: true, rowsOnOtherBand: { selected: grid.cupRowBand } };
  }
  const confirmed = _daEngine().rowsConfirmed(grid);
  if (!confirmed.includes(label)) return null;
  const stated = Array.isArray(grid.statedInStockPairs) ? grid.statedInStockPairs.filter((pair) => confirmed.includes(pair)) : [];
  const soldOut = Array.isArray(grid.soldOutPairs) && grid.soldOutPairs.includes(label);
  if (!soldOut && !stated.includes(label)) {
    return { status: 'exact', trueSize, candidates: [exact], note: '', stockUnconfirmed: label, stockUnreadOnRows: true };
  }
  const cupOf = (pair) => pair.slice(String(size.band).length);
  const result = _daEngine().findAvailableSize({ band: size.band, cup: size.cup },
    { availableBands: stated.length ? [size.band] : [], availableCups: stated.map(cupOf), availablePairs: stated });
  // Phase 451 (Dan, item 1e: one headline at every selection): her size sold out on her
  // band's row leads struck, as everywhere on these rows; a size beside it on the row in
  // stock is named on the line ("Closest in stock: ..."), never shown in her size's place.
  const top = soldOut && result.candidates && result.candidates[0];
  if (top && top.relation !== 'exact' && top.band === size.band) {
    const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
    const cupDiff = K.CUP_LETTERS.indexOf(top.cup) - K.CUP_LETTERS.indexOf(size.cup);
    return {
      status: 'out-of-range', trueSize, candidates: [], note: result.note || '', soldOutOnRows: label,
      nearestBeyondReach: { targetLabel: label, band: top.band, cup: top.cup, label: top.label, bandDiff: 0, volumeDiff: cupDiff, inches: _daEngine().bandStepCost(0, cupDiff) },
    };
  }
  return soldOut ? { ...result, soldOutOnRows: label } : result;
}

/**
 * Phase 466 (Dan, 2026-10-26: "a letter style always gets a letter"; RULEBOOK 458.1,
 * 458.2 and Phase 459's item 6): a letter style the style step left at her band and
 * cup size ("Letter-sized styles are sold in S/M/L, and no letter clearly matches your
 * size here, so this is your band and cup size, 32F.", Fair Match: ThirdLove's
 * letter-sized style at 32/38 on the live fit API) gets the usual letter instead, the
 * size most brands give her, at Fair Match, with one line ("ThirdLove's letters vary by
 * style; M is the size most brands give your 32DDD."). Where the brand charts the usual
 * letter is drawn from have no cell for her (28D, 38H, 40H, 44H: no band 28, no H cup),
 * the letter they give the nearest size they list (her sister size first, then one cup),
 * within two of Phase 453's steps. Reached where nothing stronger gave a letter: no
 * letter chart to use, the brand's own chart not listing her size, its reverse
 * projection not verified for her cup, her band past its rows. Not where the listing's
 * own chart or words speak (a listing's chart that doesn't reach her, a compound cell,
 * a fit or cup group that leaves her out: Phase 427's refusals naming the closest),
 * not a brand's charts on record disagreeing (424.2, 458.1's pick), not a listing sold
 * in the brand's own numbered sizes, and not where Phase 459's brand-level refusal
 * stands ("Not carried here", "Not on their chart": a flat letter chart's own range).
 *
 * @param {object} adjusted - getAdjustedSize()'s result
 * @param {{measurements:object, brandEntry:object|null, detectionMeta:object, brandBaseSize:object, noListing:boolean, pageSizesRead:boolean, bandCupRows:boolean}} ctx
 * @returns {object} adjusted, or the usual letter
 */
const LETTER_STYLE_FALLBACK_KINDS = ['no verified conversion', 'size not listed', 'cup not verified for band/cup bras', 'band outside chart'];
function letterForLetterStyle(adjusted, ctx) {
  if (!adjusted || adjusted.unresolvedAlphaSize !== true) return adjusted;
  const factors = adjusted.confidenceFactors || {};
  const detail = factors.matchDetail || {};
  if (detail.type !== 'unresolvedAlpha' || detail.listingBrandSizeChart || !LETTER_STYLE_FALLBACK_KINDS.includes(detail.failureKind)) return adjusted;
  if (detail.failedTable === "this listing's own chart") return adjusted;
  // A listing whose own sizes were read decides on them: its letters refuse her size naming the closest it sells
  // (7.1.9, Phase 427; Jockey's Seamfree at 32/38, Dan's answer 3 at Phase 459), its band and cup rows check her
  // size (Phase 380). Only where nothing on the page speaks does the usual letter answer.
  if (!ctx.noListing && ctx.pageSizesRead) {
    // A style read as letter-sized on a listing sold in band and cup sizes (Honeylove's SoftForm pullover, its rows
    // 8 bands by 7 cups): her band and cup size is the answer, and the line says how the listing is sold.
    return ctx.bandCupRows ? { ...adjusted, confidenceFactors: { ...factors, matchDetail: { ...detail, soldInBandCup: true } } } : adjusted;
  }
  if (ctx.noListing && brandLevelLetterRange(adjusted, ctx.brandEntry, ctx.detectionMeta, ctx.brandBaseSize, null) !== adjusted) return adjusted;
  const m = ctx.measurements || {};
  const own = _daEngine().calculateSize(Number(m.underbust), Number(m.bust));
  if (!own || own.beyondLadder || own.beyondBandLadder || own.band == null || !own.cup) return adjusted;
  const lc = _daNode ? require('./letterConsensus') : { letterConsensusFor, LETTER_CONSENSUS, LETTER_CONSENSUS_FAMILIES };
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const meta = ctx.detectionMeta || {};
  const ask = (band, cup) => lc.letterConsensusFor(band, cup, meta.listingLetters || null, meta.listingLettersInStock || null);
  let hit = ask(own.band, own.cup);
  let nearest = null;
  if (!hit) {
    const at = K.CUP_LETTERS.indexOf(own.cup);
    const cells = Object.keys(lc.LETTER_CONSENSUS).map((key) => /^(\d+)([A-Z]+)$/.exec(key)).filter(Boolean).map((x) => {
      const bandDiff = (Number(x[1]) - own.band) / 2;
      const volumeDiff = (K.CUP_LETTERS.indexOf(x[2]) - at) + bandDiff;
      return { band: Number(x[1]), cup: x[2], label: `${x[1]}${x[2]}`, bandDiff, volumeDiff, steps: K.sizeSteps(bandDiff, volumeDiff) };
    }).filter((c) => K.CUP_LETTERS.indexOf(c.cup) !== -1 && c.steps <= 2 * K.MAX_LEAD_STEPS)
      // Fewest steps; then her cups' volume kept (her sister size); then the nearer band; then the larger.
      .sort((a, b) => a.steps - b.steps || Math.abs(a.volumeDiff) - Math.abs(b.volumeDiff) || Math.abs(a.bandDiff) - Math.abs(b.bandDiff) || b.band - a.band);
    for (const c of cells) {
      const h = ask(c.band, c.cup);
      if (h) { hit = h; nearest = c; break; }
    }
  }
  // Phase 521 (Fix E, the 1.1.0 audit's F1.9; Dan's words, ANSWERS_521_WORDS.md line 4): asked with no
  // listing, a letter style with no usual-letter cell within two steps names no band and cup size (459, 466:
  // a letter style is never shown as her band and cup size). The fit API gives no size and no badge, as My
  // sizes' "Read on each listing" does; its Why says Measured Size reads it on each listing.
  if (!hit) {
    if (!ctx.noListing) return adjusted;
    return { ...adjusted, readOnListing: true, confidenceFactors: { ...factors, matchDetail: { ...detail, readOnListing: true } } };
  }
  const family = (lc.LETTER_CONSENSUS_FAMILIES || {})[hit.family] || [];
  const offered = (meta.listingLetters || []).map((l) => String(l).trim().toUpperCase());
  const listed = family.filter((letter) => offered.includes(letter));
  const brand = (ctx.brandEntry && ctx.brandEntry.display_name) || null;
  return {
    label: hit.label,
    band: null,
    cup: null,
    confidence: 'Uncertain, check size chart',
    detailQuality: adjusted.detailQuality,
    confidenceFactors: {
      ...factors,
      usesOwnSizingTable: true,
      matchDetail: {
        type: 'letterConsensus',
        styleKey: detail.styleKey || factors.styleKey || null,
        bucketLabel: hit.label,
        baseLabel: own.label,
        cell: hit.cell,
        family: hit.family,
        agree: hit.agree,
        total: hit.total,
        spread: hit.spread,
        ...(hit.split ? { split: hit.split, splitPick: hit.splitPick } : {}),
        ...(hit.equivalentOf ? { equivalentOf: hit.equivalentOf } : {}),
        // Phase 466: the style step's own answer was her band and cup size; this is the usual letter in its place.
        letterStyleFallback: { from: detail.failureKind, brand },
        // A brand with letter sizing of its own that didn't reach her says its letters vary by style (Nike's line,
        // Phase 459's item 6); a brand with none is the usual letter as anywhere it has no chart (its usual line).
        ...(nearest ? { nearestCell: { label: nearest.label, sister: nearest.volumeDiff === 0 && nearest.bandDiff !== 0 } }
          : (brand && detail.failureKind !== 'no verified conversion' ? { overBrandRecord: brand } : {})),
        ...(meta.brandChartOnRecord ? { brandChartOnRecord: true } : {}),
      },
    },
    alphaSequence: listed.length ? listed : family.slice(),
    fitInstructionNote: adjusted.fitInstructionNote || null,
    styleAttributeNote: adjusted.styleAttributeNote || null,
  };
}

/**
 * Phase 466: her underbust measurement for the stock step, which of her two
 * sister sizes in stock leads by it (sizeAvailability.js nearerSister()).
 *
 * @param {object} measurements
 * @returns {{underbust?:number}}
 */
function underbustOf(measurements) {
  const u = measurements && Number(measurements.underbust);
  return Number.isFinite(u) && u > 0 ? { underbust: u } : {};
}

function decideAnswer(response, measurements, brandData, styleModifiers) {
  // Phase 543: the brands' own possessives (brands.json `possessive`), for every line said from this answer.
  _daRegisterPossessives(brandData);
  const {
    calculateSize,
    belowFloorClaimSize,
    belowFloorSize,
    hasVerifiedBandFormula,
    hasRecordOnlyBandRule,
    hasWholeInchOnlyVerification,
    calculateBrandSize,
    cupGroupSizesForListing,
    cupGroupSizesForBra,
    cupGroupAnswersBandCupNamedBras,
    getAdjustedSize,
    withListingCupLetters,
    listedSizeResult,
    hasNoResolvableAlphaSize,
    cupGroupListedSizes,
    projectVerifiedAlphaLabel,
    closestLetterBeyondSources,
    sizeGridPairsReadable,
    splitRowsWithoutPairs,
    findUnmadeListingSize,
    findAvailableSize,
    withStockShown,
    halfCupShown,
    bandOnlyStock,
    readListingCupRange,
    listedSizeFor,
    findAvailableListedSize,
    listedSizesLeaveOut,
    listedAnswerLetters,
    listedSizeAgreedFor,
    listedSizesUnread,
    closestListedInStock,
    closestInStockPlaced,
    findAvailableAlphaSize,
    entryForHostCupLetters,
    entryForListingCupLetters,
    listedCupLetters,
    listedCupLetterReadings,
    displayCup,
    displaySizeLabel,
    brandRecordsLetterSizing,
    usualLetterAllowedFor,
    letterTableInUse,
    brandLetterRecordFor,
    usableListingChart,
    letterConsensusFor,
    letterFamilyOf,
  } = _daEngine();
  // Phase 350: without its own cup letters on a host that relabels every
  // brand into this project's (src/cupDisplay.js entryForHostCupLetters()).
  const brandEntry = entryForHostCupLetters(brandData.brands.find((b) => b.id === response.brandId),
    { printsThisProjectsCupLetters: response.hostPrintsThisProjectsCupLetters === true });
  // Phase 363, Part 2: the entry sizes are SHOWN through, in the lettering
  // this listing's own cup letters chose for a brand declaring none
  // (content.js listingCupLetters), so she reads her size, and any
  // substitute, in the letters the listing sells. Sizing reads brandEntry.
  const displayEntry = entryForListingCupLetters(brandEntry, response.listingCupLetters || null);
  const detectionMeta = {
    source: response.product.source,
    ambiguous: response.product.ambiguous,
    // This phase's Fix 1: the non-competing attributes (lining,
    // construction, straps) resolved alongside the primary style,
    // so the explanation can report that a bra is unlined AND a
    // balconette instead of one silently overwriting the other.
    styleAttributes: response.product.styleAttributes,
    fullText: response.product.fullText,
    sizeChart: response.sizeChart,
    // Phase 382 (C10, C16): only a chart that can place anyone (chartMatcher.js
    // usableListingChart()); a refused or one-size chart is no chart.
    // Phase 382 (C26): an adapter's chart the check refuses gives way to the
    // page's own chart, which it had blocked (content.js choosePageSizeChart()).
    listingChart: usableListingChart(response.listingChart) || usableListingChart(response.pageListingChartFallback || null),
    // Phase 260: a listing sold in the brand's own numbered sizes, and
    // its own "Brand Size" chart. Read only by the listingBrandSized rule.
    listingBrandSizing: response.listingBrandSizing || null,
    // Phase 40: THIS retailer's own verified band/cup-to-alpha table,
    // if brands.json has one. It replaces the single shared table in
    // styleModifiers.json that used to be handed to every retailer,
    // which was Victoria's Secret's own chart. Null is a real answer
    // here: it means nobody has verified a conversion for this
    // retailer yet, and styleAdjustment.js says exactly that rather
    // than answering out of someone else's chart.
    // Phase 261: `record_only` on the table withholds it from the
    // sizing path while leaving it in brands.json as the record of a
    // chart that was really read. Fruit of the Loom's is the only one:
    // its values are the brand's own numbered sizes for lines Phase 260
    // now answers from each listing's own chart, so handing it to the
    // letter path gave a letter-sized bralette a number ("36"), and a
    // band/cup listing a number instead of the size it sells. There is
    // no listing of that brand it answers correctly.
    // Phase 425 (Dan's rule, as he applied it at the 424 merge): and only a
    // table the brand's own letter listings open, or one saying which cups
    // it answers (ThirdLove's and Blush's, held). A table its letter
    // listings don't open is not this listing's chart: it is checked as a
    // chart on record (brandLetterRecord below), and the usual letter answers.
    brandAlphaTable: letterTableInUse(brandEntry) ? brandEntry.alpha_size_table : null,
    // Phase 355: the brand's letter sizes that each cover a band and cup
    // range (brands.json cup_group_sizes), only on a listing that sells
    // them, and never while the record is `held`: a held record is read
    // for the listing's sizes and stock (content.js) and sizes nobody.
    // ThirdLove's is held, pending the owner's truest-size decision.
    // Phase 435 (Dan's decision, 2026-10-17, option A): and, for a brand whose
    // record declares it its conversion for band/cup-named bras sold in
    // letters (ThirdLove's), on any of its letter listings, plain or Precise
    // Size, for such a bra (styleAdjustment.js cupGroupSizesForBra()).
    brandCupGroupSizes: (() => {
      const rule = response.product && response.product.styleKey ? styleModifiers[response.product.styleKey] : null;
      const listing = cupGroupSizesForBra(brandEntry, response.alphaGrid || null, rule || null);
      return (listing && !listing.held) ? listing : null;
    })(),
    // Phase 363: the letter options this listing sells, sold-out ones
    // included, so the usual letter (src/letterConsensus.js) is taken from
    // the run of letters the listing prints (S to XXXL, or 1X to 4X).
    listingLetters: (response.alphaGrid && (response.alphaGrid.offeredLabels || response.alphaGrid.availableLabels)) || null,
    // Phase 373: those of them in stock, where the listing marks its
    // sold-out options (a grid read with no offered list marks none), so
    // a cell the brands split on is decided by what is in stock here.
    listingLettersInStock: (response.alphaGrid && response.alphaGrid.offeredLabels && response.alphaGrid.availableLabels) || null,
    // Phase 363: the usual letter is only for a brand whose record says
    // nothing about its letter sizes: a seller Measured does not
    // recognise, or an entry with no letter chart on record, wired or not.
    // And only on a listing that sells letter sizes: not where its band
    // and cup options were read and no letter option was (a bralette
    // Kohl's sells in band/cup sizes, Felina's and Vanity Fair's).
    // Phase 424 (Dan's decision, 2026-10-12: no refusal just because the
    // brand is known): every brand but one whose letter chart the sizing
    // path uses (a wired letter table or a cup-group record), which answers
    // her itself. A brand whose chart is only on record gets the usual
    // letter, checked against that record (styleAdjustment.js
    // recordedLetterAnswer()).
    usualLetterAllowed: usualLetterAllowedFor(brandEntry) && !(response.grid && !response.alphaGrid),
    // Phase 424: the brand's letter charts on record that couldn't be wired
    // (brands.json letter_chart_on_record), for a brand with no usable chart.
    // Phase 425: with a wired table its letter listings don't open among them.
    brandLetterRecord: brandLetterRecordFor(brandEntry),
    // Phase 424: whether the brand's entry records a letter chart at all, so
    // the usual letter's "Why" never says it has none.
    brandChartOnRecord: !!(brandEntry && brandRecordsLetterSizing(brandEntry)),
    // Phase 68, path 2: whether THIS brand's band formula has been
    // live-verified against a primary source, not merely researched.
    // Read strictly as `=== true` downstream, so a brand entry that
    // omits the field, or carries a researched-but-unconfirmed
    // formula, can never be mistaken for a verified one. Sent as its
    // own boolean rather than the whole brand entry on purpose: this
    // is the only fact the confidence decision is allowed to use, and
    // handing over the entry would invite reading more from it.
    // Phase 69: this asked only whether a band_formula object existed
    // alongside formula_verified_live, which six real brands satisfy
    // while having no formula at all. hasVerifiedBandFormula()
    // (src/brandFormula.js) owns the real question now, so the answer
    // cannot drift between here and the audit that produced the data.
    brandFormulaVerified: hasVerifiedBandFormula(brandEntry),
    // Phase 357: the five brands whose band rule is kept on record only
    // are sized with this project's own size. Phase 360: and no longer
    // earn the tier above from it (styleAdjustment.js
    // verifiedFormulaConfidence() reads this and returns null).
    brandBandRuleRecordOnly: hasRecordOnlyBandRule(brandEntry),
    // Phase 364: a verified rule that vouches for whole-inch bodies only
    // (Cacique's calculator), read with rawMeasurements below.
    brandFormulaWholeInchOnly: hasWholeInchOnlyVerification(brandEntry),
    brandDisplayName: (brandEntry && brandEntry.display_name) || null,
    // Phase 478 (Dan's brief, item 1: one system on the card): the European labels the
    // brand's own stores print, where its record says so (Naturana, House of Silk, Livy,
    // Maison Lejaby), so "your band is smaller than anything it makes" names its bands
    // in them. Its pairing only, not the entry.
    brandOwnLabels: (brandEntry && brandEntry.band_labels && brandEntry.band_labels.printed_on_own_stores === true)
      ? { system: brandEntry.band_labels.system, bands: brandEntry.band_labels.bands || null, cups: brandEntry.band_labels.cups || null }
      : null,
    // Phase 458 (Dan's standing rule: the card always picks a size): the brand's own
    // published advice for a shopper between two of its sizes, quoted and dated in
    // its record, which decides a split first; and the cups it makes, past which a
    // letter chart with no cell for her isn't between two sizes
    // (styleAdjustment.js pickBetweenSizes(), _saBetweenOnTable()).
    brandBetweenSizesAdvice: (brandEntry && brandEntry.between_sizes_advice) || null,
    brandCupRange: (brandEntry && Array.isArray(brandEntry.cup_range) && brandEntry.cup_range.length === 2) ? brandEntry.cup_range : null,
    // Phase 509: the brand's own chart by bust (brands.json bust_chart), which the bust reader reads for a letter
    // listing with no chart of its own (styleAdjustment.js _saReadBustChart(), src/bustReader.js).
    brandBustChart: (brandEntry && brandEntry.bust_chart && Array.isArray(brandEntry.bust_chart.rows)) ? brandEntry.bust_chart : null,
    // Phase 36: which retailer this is, so the alpha fallback can
    // tell 'this retailer's own chart' apart from 'another
    // retailer's chart borrowed as a last resort'.
    brandId: response.brandId,
    rawMeasurements: measurements,
    // Phase 459 (Dan's brief, item 3: "true to size" is a fit claim): the brand's own
    // evidence that its sizes run true to size, where its record carries it
    // (brands.json true_to_size_evidence, Phase 361's verdict (a)); without it, the
    // "Why" says what's true of the labels, not of the fit.
    brandTrueToSize: (brandEntry && brandEntry.true_to_size_evidence && brandEntry.true_to_size_evidence.verdict === 'a') ? { says: brandEntry.true_to_size_evidence.says || 'reviews' } : null,
  };
  // Phase 459 (Dan's answer 1 at the merge of Phase 458: no refusal where a letter can be
  // picked): a brand whose only letter record is a cup-group conversion (Nike's) that isn't
  // handed over for this listing (it sells plain letters) gives the usual letter, as a
  // brand with no letter record does, said as the letter most brands give her. Phase 424
  // kept it out, and Nike's plain-letter listings were refused at every body.
  const cupGroupOnly = !!(brandEntry && brandEntry.cup_group_sizes && !letterTableInUse(brandEntry) && !usualLetterAllowedFor(brandEntry));
  if (cupGroupOnly && !detectionMeta.brandCupGroupSizes && !(response.grid && !response.alphaGrid)) {
    detectionMeta.usualLetterAllowed = true;
    detectionMeta.usualLetterOverBrandRecord = true;
  }

  // calculateBrandSize() comes from src/brandFormula.js: Measured's own size,
  // held inside the brand's band range (every brand's own method is kept on
  // record only; Phase 380 removed the code that would have used one).
  // Phase 40: a brands.json entry no longer implies a band formula.
  // Blush is recognized by hostname so its verified alpha table can be
  // used, but it publishes no formula this project is willing to claim
  // (see its _no_band_formula_comment), and calculateBrandSize reads
  // band_formula unconditionally. Without this guard, recognizing a
  // brand at all would throw on the entry that needed recognizing.
  let brandBaseSize = (brandEntry && brandEntry.band_formula)
    ? calculateBrandSize(measurements.underbust, measurements.bust, brandEntry)
    : calculateSize(measurements.underbust, measurements.bust);

  // getAdjustedSize() comes from src/styleAdjustment.js — same
  // function as before, now fed the brand-specific base size.
  // Phase 470 (Dan's answer): rows of one picked size type say nothing of a size outside them, so
  // for that body they are set aside: her size, stock unread, never "Not made here".
  if (response.grid && response.grid.rowsOfType && _daEngine().rowsLeaveOut(response.grid, brandBaseSize)) {
    response = { ...response, grid: null };
  }
  let adjusted = getAdjustedSize(brandBaseSize, response.product.styleKey, styleModifiers, detectionMeta);
  // Phase 466 (Dan, 2026-10-26, item 7): a letter style always gets a letter.
  adjusted = letterForLetterStyle(adjusted, {
    measurements, brandEntry, detectionMeta, brandBaseSize, noListing: response.noListing === true,
    pageSizesRead: !!(response.grid || response.bandOnly || (response.alphaGrid && ((response.alphaGrid.offeredLabels || response.alphaGrid.availableLabels) || []).length)),
    bandCupRows: !!(response.grid || response.bandOnly),
  });
  // Phase 423: the size the style step was given (below band 28, the 28 she
  // is sized at), for the letter path asked again below.
  const styleStepBase = brandBaseSize;
  // Phase 360: a body below the band ladder (fitEngine.js SUB_LADDER_BANDS)
  // was sized above at its sister size at 28, which is what every brand
  // range, chart and style rule reads. Her own size is shown, at her own
  // band, and the stock check below looks for it first, so a listing
  // without her band offers the 28 as a sister size (or, from 24, as the
  // closest available size) and one that sells her band shows it.
  if (brandBaseSize.belowBandFloor) {
    // Phase 364, Part 4: a listing's own band claim moves HER band, not the
    // 28's (fitEngine.js belowFloorClaimSize()). Phase 360 moved the 28, so
    // "size up" put a 26G at 30DDD, two bands from her, and "size down" was
    // lost at the floor.
    const matchDetail = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail;
    const claimSteps = (matchDetail && matchDetail.bandAdjustmentSteps) || 0;
    const claimed = (claimSteps && adjusted.band != null && !adjusted.bandClamped)
      ? belowFloorClaimSize(adjusted, brandBaseSize, brandBaseSize.belowBandFloor.steps, claimSteps)
      : null;
    adjusted = claimed ? { ...adjusted, ...claimed } : sizeAtOwnBandBelowFloor(adjusted, brandBaseSize.belowBandFloor.steps);
    brandBaseSize = sizeAtOwnBandBelowFloor(brandBaseSize, brandBaseSize.belowBandFloor.steps);
  }
  // Phase 383 (Dan's decision at the merge of Phases 381 and 382, item 5):
  // Measured's own brand data failed to load (content.js's read or the popup's
  // own), so no brand could be looked up and nothing about this store's sizes is
  // known. Her base size, at Limited Data, said as that ("Measured couldn't load
  // its brand data, so this is your base size, not this store's size."), and no
  // stock claimed. Until now she got it with nothing said.
  if (response.brandDataUnavailable === true) {
    const base = brandBaseSize;
    return {
      product: response.product,
      adjusted: {
        label: base.label,
        band: base.band,
        cup: base.cup,
        ...(base.belowBandFloor ? { belowBandFloor: base.belowBandFloor } : {}),
        ...(base.beyondLadder ? { beyondLadder: base.beyondLadder } : {}),
        ...(base.beyondBandLadder ? { beyondBandLadder: base.beyondBandLadder } : {}),
        confidence: 'Uncertain, check size chart',
        confidenceFactors: {
          source: response.product.source,
          ambiguous: response.product.ambiguous,
          styleKey: response.product.styleKey,
          matchDetail: { type: 'brandDataUnavailable', styleKey: response.product.styleKey, baseLabel: base.label },
        },
      },
      gridResult: null,
      gridSkippedReason: 'brand-data-unavailable',
      productUnavailable: response.productUnavailable,
      measurements,
      provenance: response.provenance,
      baseSize: base,
      stockStatus: response.stockStatus,
      alphaProjection: null,
      displayEntry: null,
      grids: { grid: response.grid || null, alphaGrid: response.alphaGrid || null, variantFeed: response.variantFeed || null, otherColours: response.otherColours || null },
      brandEntry: null,
      detectionMeta,
    };
  }

  // Phase 363, Part 2: what the listing's letters were read as, for the
  // "why" line, and Limited Data where the evidence, not the letters, chose.
  adjusted = withListingCupLetters(adjusted, response.listingCupLetters || null);

  // Phase 364, Part 3: letter options that list the band/cup sizes they are
  // made for ("L (32DD, 34D, 36C)", "(X-Small) 30-32DD/DDD") are the
  // listing's own chart, the strongest source. Where one lists her own
  // size, or a true sister size of it within the substitution rules, that
  // option is the answer (src/alphaSizeAvailability.js listedSizeFor()).
  // Her size is Measured's own, below band 28 the 28 she is sized at.
  const listedFromSize = brandBaseSize.belowBandFloor ? brandBaseSize.belowBandFloor.sister
    : ((brandBaseSize.bandClamped && brandBaseSize.honestBand != null)
      ? { band: brandBaseSize.honestBand, cup: brandBaseSize.honestCup, label: brandBaseSize.honestLabel }
      : { band: brandBaseSize.band, cup: brandBaseSize.cup, label: brandBaseSize.label });
  // Phase 426 (Dan's answer to Phase 425's question 1): in the one lettering
  // that reads every printed cup where the listing's own letters leave it
  // undecided (Kat the Label's UK letters), chosen by evidence: Limited Data.
  const listedReadings = (response.alphaGrid && response.alphaGrid.listedSizes) ? listedCupLetterReadings(displayEntry, response.alphaGrid) : null;
  let listedLetters = listedReadings ? listedAnswerLetters(response.alphaGrid, listedReadings) : null;
  const listedAsked = !!(response.alphaGrid && response.alphaGrid.listedSizes && !response.grid && !adjusted.outOfScope
    && !adjusted.brandChartGap && !brandBaseSize.beyondLadder && !brandBaseSize.beyondBandLadder);
  let listedSize = listedAsked ? listedSizeFor(listedFromSize, response.alphaGrid, listedLetters) : null;
  // Phase 433 (the final audit's S-6): several letterings read every printed cup
  // and the first doesn't, but all of them put her in the same option
  // ("(X-Small) 32D/F" for a 32DDD at LUCKMEEY): that option, chosen by the
  // listing's evidence (alphaSizeAvailability.js listedSizeAgreedFor()).
  if (listedAsked && !listedSize && typeof listedSizeAgreedFor === 'function') {
    const agreed = listedSizeAgreedFor(listedFromSize, response.alphaGrid, listedReadings);
    if (agreed) { listedSize = agreed.answer; listedLetters = agreed.letters; }
  }
  // Phase 433 (S-6): listed options whose printed cups no reading reads say
  // nothing about her cup, so the title's cup group (LUCKMEEY's "A-C Cup") is
  // the listing's word on its cups (listingWideCupRange()).
  const listedUnread = !!(listedReadings && typeof listedSizesUnread === 'function' && listedSizesUnread(response.alphaGrid, listedReadings));
  if (listedSize) {
    adjusted = listedSizeResult(adjusted, listedSize, listedFromSize, response.product.styleKey, response.product.source, response.product.ambiguous);
  }

  // Phase 425 (Dan's answer at the 424 merge, 2026-10-12): where every option
  // lists the sizes it is made for and none lists hers, or a true sister size
  // of hers (Kat the Label's "M (30D, 32C-D, 34B-C)" for a 32DDD), the
  // listing's own words leave her out. She is refused, for every seller,
  // recognised or not, and the closest listed option in stock is named
  // (src/alphaSizeAvailability.js listedSizesLeaveOut()). Before, the usual
  // letter or the brand's table answered past the listing's own chart.
  const listedOut = (!listedSize && response.alphaGrid && response.alphaGrid.listedSizes && !response.grid && !adjusted.outOfScope
    && !adjusted.brandChartGap && !response.productUnavailable && !brandBaseSize.beyondLadder && !brandBaseSize.beyondBandLadder)
    ? listedSizesLeaveOut(listedFromSize, response.alphaGrid, listedCupLetterReadings(displayEntry, response.alphaGrid))
    : null;
  const listedOutOwn = (brandBaseSize.bandClamped && brandBaseSize.honestBand != null)
    ? { band: brandBaseSize.honestBand, cup: brandBaseSize.honestCup, label: brandBaseSize.honestLabel }
    : { band: brandBaseSize.band, cup: brandBaseSize.cup, label: brandBaseSize.label };
  if (listedOut) {
    adjusted = {
      label: listedOutOwn.label,
      band: listedOutOwn.band,
      cup: listedOutOwn.cup,
      ...(brandBaseSize.belowBandFloor ? { belowBandFloor: brandBaseSize.belowBandFloor } : {}),
      confidence: 'Uncertain, check size chart',
      confidenceFactors: {
        source: response.product.source,
        ambiguous: response.product.ambiguous,
        styleKey: response.product.styleKey,
        matchDetail: { type: 'listedSizesLeaveOut', styleKey: response.product.styleKey, baseLabel: listedOutOwn.label, closestListed: listedOut.token, closestCell: listedOut.cell },
      },
    };
  }

  // Phase 423 (Dan's Vuori report, 2026-10-11): a bra sold only in letter
  // sizes is answered in letters, however its style was read. The page reader
  // turns a band/cup style into `listingLetterSized` where the listing's own
  // sizes are letters (content.js, styleClassifier.js readListingSizeScope());
  // where that read failed (Vuori's phone page read its reviews' size filter,
  // 14 to 23, beside XXS to XXL), the style step answered her band/cup size,
  // and the stock step below refused it as a size the listing doesn't sell,
  // without ever asking a letter source. Here the letter path is asked as that
  // style would have asked it: the listing's own chart, the brand's letter
  // table or cup-group sizes, else the usual conversion (Limited Data); where
  // none gives her size a letter, the refusal below stands, as before. Only
  // where the words named a style (the evidence it is a bra, as
  // applyListingSizeScope() requires), the style isn't one sized in letters
  // already, no band/cup option was read, and the brand's verified letter
  // table doesn't answer the band/cup size first (7.1.4's projection). Nor
  // where the letters list the band/cup sizes they are made for ("(Medium)
  // 36A/C", 7.4): those are the listing's own chart, its Medium a band-36
  // size, and a usual letter there would be other charts' word for hers (the
  // benchmark's amazon-B0H6XCZRXM). Nor where the brand's letter table says
  // which cups it answers a band/cup-named bra for
  // (`reverseProjectionVerifiedCups`: ThirdLove's A to C, Blush's): there
  // 7.1.4's projection decides alone, and a cup it isn't verified for is
  // refused (Phases 61 and 222; ThirdLove's 24/7 wireless bra, 418.6).
  const styleRule = response.product.styleKey ? styleModifiers[response.product.styleKey] : null;
  // Phase 435: not where the brand's cup-group record answers such a bra
  // (ThirdLove's, option A): the projection still answers the cups it is
  // verified for first, and the letter path, the record, every other cup.
  const projectionDecides = !!(detectionMeta.brandAlphaTable && Array.isArray(detectionMeta.brandAlphaTable.reverseProjectionVerifiedCups))
    && !(brandEntry && cupGroupAnswersBandCupNamedBras(brandEntry.cup_group_sizes));
  const lettersOnly = response.alphaGrid && !response.grid && !response.bandOnly && !listedSize && !response.alphaGrid.listedSizes
    && ((response.alphaGrid.offeredLabels || response.alphaGrid.availableLabels) || []).length > 0;
  if (lettersOnly && !projectionDecides && adjusted.band != null && !adjusted.outOfScope && !adjusted.brandChartGap && !response.productUnavailable
    && styleRule && !styleRule.usesOwnSizingTable && !styleRule.outOfScope
    && !brandBaseSize.beyondLadder && !brandBaseSize.beyondBandLadder) {
    const projectFrom = adjusted.belowBandFloor ? adjusted.belowBandFloor.sister : adjusted;
    const projected = projectVerifiedAlphaLabel(projectFrom.band, projectFrom.cup, detectionMeta.brandAlphaTable, measurements);
    const asLetters = projected ? null
      : getAdjustedSize(styleStepBase, 'listingLetterSized', styleModifiers, { ...detectionMeta, ambiguous: false });
    if (asLetters && asLetters.band == null && !hasNoResolvableAlphaSize(asLetters)) {
      const factors = asLetters.confidenceFactors || {};
      adjusted = {
        ...asLetters,
        confidenceFactors: { ...factors, matchDetail: { ...(factors.matchDetail || {}), readAsLetters: { styleKey: response.product.styleKey } } },
      };
    }
  }


  // findAvailableSize()/findAvailableAlphaSize() come from
  // src/sizeAvailability.js / src/alphaSizeAvailability.js.
  // Projection starts from the STYLE-ADJUSTED size, not the
  // pre-style brand base — this is what makes style actually
  // shift which sister size gets picked, not a footnote applied
  // after the fact.
  //
  // Fix 2 (real bug): an alpha-sized style (adjusted.band==null)
  // used to ALWAYS skip any grid check at all, even when the page
  // has a real, live, readable alpha size selector (Old Navy's
  // own S/M/L/XL/XXL cluster, live-confirmed 2026-09-08). Now it
  // only falls back to 'alpha-sized' (no real selector found for
  // this alpha-sized style) when there's genuinely no live
  // selector data to check against — badgeCopy.js's visible
  // label treats this the same as any other "not checked" case;
  // the reason is kept only so its tooltip can still be specific.
  let gridResult = null;
  let gridSkippedReason = null;
  // Phase 61: set only when this listing's real availability check
  // (and, downstream, its "see nearby sizes" suggestions) had to go
  // through projectVerifiedAlphaLabel() below rather than a direct
  // band/cup grid — carries the translated label plus the exact
  // alpha options this page offers, since adjusted.label/adjusted.cup
  // stay the calculated band/cup value throughout (correct: the
  // "Calculated need" step should still show what was actually
  // calculated, not what the page happens to sell it as).
  let alphaProjection = null;
  // Phase 21 Part 1: when no S/M/L conversion could be resolved,
  // `adjusted.label` is the person's own calculated BAND/CUP size
  // (e.g. "34DD"), not one of this retailer's letter sizes — see
  // styleAdjustment.js's unresolvedAlphaSizeResult(). Checking a
  // band/cup string against a live S/M/L selector would silently
  // report "Not available here," implying a real size was looked
  // up and genuinely isn't carried, when nothing real was ever
  // determined in the first place.
  // Phase 32: these two used to share the reason 'alpha-sized',
  // and therefore shared a tooltip blaming the retailer's letter
  // sizing for the skipped check. They are different situations
  // and neither is caused by letter sizing:
  //
  //   no-size-resolved - no confident size was determined at all,
  //     so there is no size to look up. This is the real cause on
  //     a product whose alpha conversion fell back to a raw
  //     band/cup label.
  //   no-grid-data - a size WAS determined, but this page
  //     publishes no readable selector. Identical in kind to the
  //     band/cup branch below, so it shares that reason.
  //
  // Phase 31 established that alpha-sized listings can have
  // availability read generically, so the sizing system was never
  // the blocker for either one.
  // Phase 308: a body the listing's chart gives no single size: nothing to
  // look up and nothing to step from (Phase 373's "Not on their chart").
  if (listedOut) {
    // Phase 425: refused on the listing's own words, the closest listed option
    // in stock named (none named where no option is in stock).
    gridResult = {
      status: 'out-of-range',
      trueSize: listedOutOwn,
      candidates: [],
      note: "This listing's own size options each list the band and cup sizes they are made for, and none lists yours.",
      listedLeftOut: true,
      ...(listedOut.inStock ? { closestInStockLabel: listedOut.token, closestInStockNamed: { label: listedOut.token } } : {}),
    };
  } else if (adjusted.brandChartGap) {
    gridSkippedReason = 'brand-chart-gap';
    // Phase 433 (the final audit's S-9): the listing's chart's closest size, named
    // past its edge, said to be sold out where it is, with the closest in stock.
    adjusted = withChartClosestStock(adjusted, response.alphaGrid || null, closestInStockPlaced);
  } else if (adjusted.band == null) {
    if (hasNoResolvableAlphaSize(adjusted)) {
      gridSkippedReason = 'no-size-resolved';
      // Phase 380, Stage 4 (Dan's Target bug, the promise ownSizeOffered): no
      // letter resolved, her band/cup size stands in, and the listing's own
      // band and cup rows were read and don't include it (kohls-1731513, a
      // full-figure bra read as a bralette, bands 36 to 46, at 32DDD): a size
      // the listing isn't made in, refused, never her size "not tracked".
      // Where the grid's pairs are known, her size goes through the band/cup
      // check (her sister size if sold, else a refusal naming the closest in
      // stock, Dan's decision 1); where not, Phase 239's "never made".
      if (gridSaysNotMade(response.grid, brandBaseSize)) {
        gridResult = sizeGridPairsReadable(response.grid) && Array.isArray(response.grid.availablePairs)
          ? findAvailableSize({ band: brandBaseSize.band, cup: brandBaseSize.cup, ...underbustOf(measurements) }, response.grid)
          : notMadeByRows(brandBaseSize, response.grid, response.listingMadeSizes);
        if (typeof withStockShown === 'function' && gridResult.status !== 'out-of-range') gridResult = withStockShown(gridResult, response.grid);
        gridSkippedReason = null;
      }
    } else if (adjusted.listedSize && response.alphaGrid) {
      // Phase 364, Part 3: the listed option's stock; sold out, the listed
      // option holding the nearest size in stock.
      gridResult = findAvailableListedSize(listedFromSize, adjusted.listedSize, response.alphaGrid, listedLetters);
    } else if (response.alphaGrid) {
      gridResult = findAvailableAlphaSize(adjusted.label, response.alphaGrid);
      // Phase 381 (K33): letters read from chips whose stock the page's own
      // answer had not given yet (Target, content.js `stockUnread`): the size
      // stands, its stock is not claimed (badgeCopy.js reads stockUnconfirmed).
      const unreadTop = response.alphaGrid.stockUnread === true && gridResult && gridResult.candidates && gridResult.candidates[0];
      if (unreadTop && !gridResult.stockUnconfirmed) gridResult = { ...gridResult, stockUnconfirmed: unreadTop.label };
      // Phase 364, Part 4: a cup-group size (Nike's "M (C-E)") the listing
      // sells but not in stock. The letter ladder cannot rank "M (C-E)", so
      // it said the listing does not carry her size; the brand's own record
      // says which band/cup sizes each option covers, and the option in stock
      // holding her nearest size is offered, in the listing's own labels.
      const cupGroupHit = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail && adjusted.confidenceFactors.matchDetail.cupGroupSize;
      const cupGroupCell = cupGroupHit && /^(\d+)([A-Z]+)$/.exec(cupGroupHit.cell);
      if (gridResult.status === 'out-of-range' && !gridResult.soldAsPair && cupGroupCell && detectionMeta.brandCupGroupSizes) {
        gridResult = findAvailableListedSize({ band: Number(cupGroupCell[1]), cup: cupGroupCell[2] }, { token: adjusted.label, cell: cupGroupHit.cell },
          { ...response.alphaGrid, listedSizes: cupGroupListedSizes(detectionMeta.brandCupGroupSizes) }, null);
      }
      // Phase 414 (Phase 409's fix 7): her letter, where the listing prints each
      // letter with the cups it is made for ("Medium B/C"; content.js
      // letterCupRanges). Her own cup inside the letter's range, the letter
      // stands as its source rated it, and the "Why" says the range holds her
      // cup; outside it, the listing's own words disagree with the letter, so it
      // is Limited Data, said so.
      // Phase 427 (Dan's rule, 2026-10-12, as Phase 426 applied it to fits):
      // never a size the listing's own words exclude. Outside her letter's
      // printed cups she is refused, never given the letter: the option one
      // letter from hers at most (the reach a letter substitute has) whose cups
      // hold hers is named with its stock; else, or where it is sold out, the
      // option in stock nearest her cup within that reach, then nearest her
      // letter. A range whose cups no ladder reads keeps 414's Limited Data.
      const cupRanges = response.alphaGrid.letterCupRanges;
      const herCup = ownCupForLetterRange(brandBaseSize);
      if (cupRanges && herCup && Object.prototype.hasOwnProperty.call(cupRanges, adjusted.label)) {
        const [from, to] = cupRanges[adjusted.label];
        const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).CUP_LETTERS;
        const at = (cup) => ladder.indexOf(String(cup || '').toUpperCase());
        const fits = at(from) !== -1 && at(to) !== -1 && at(herCup.cup) >= at(from) && at(herCup.cup) <= at(to);
        const factors = adjusted.confidenceFactors || {};
        const choice = letterCupRangeOptions(cupRanges, herCup.cup, adjusted.label, response.alphaGrid);
        if (choice && choice.excludes) {
          const letterBefore = adjusted.label;
          const { holder, closest, direction } = choice;
          const stockKnown = !response.alphaGrid.stockUnread;
          adjusted = {
            label: herCup.label,
            band: brandBaseSize.bandClamped && brandBaseSize.honestBand != null ? brandBaseSize.honestBand : brandBaseSize.band,
            cup: herCup.cup,
            ...(brandBaseSize.belowBandFloor ? { belowBandFloor: brandBaseSize.belowBandFloor } : {}),
            confidence: 'Uncertain, check size chart',
            confidenceFactors: {
              source: response.product.source,
              ambiguous: response.product.ambiguous,
              styleKey: response.product.styleKey,
              matchDetail: {
                type: 'letterCupsLeaveOut',
                styleKey: response.product.styleKey,
                baseLabel: herCup.label,
                letter: letterBefore,
                from,
                to,
                ...(holder ? { holder: { label: holder.label, from: holder.cups[0], to: holder.cups[1], direction, inStock: stockKnown ? holder.inStock : null } } : {}),
                ...(closest && stockKnown ? { closest: closest.label } : {}),
                sourceType: (factors.matchDetail && factors.matchDetail.type) || null,
              },
            },
          };
          gridResult = {
            status: 'out-of-range',
            trueSize: { band: adjusted.band, cup: adjusted.cup, label: adjusted.label },
            candidates: [],
            note: `This listing's ${letterBefore} is made for ${from} to ${to} cups, not yours.`,
            letterCupsLeftOut: true,
            ownLetter: letterBefore,
            ownLetterCups: [from, to],
            ...(holder ? { holderLetter: holder.label, holderDirection: direction, holderInStock: stockKnown ? holder.inStock : null } : {}),
            ...(closest && stockKnown ? { closestInStockLabel: closest.label, closestInStockNamed: { label: closest.label } } : {}),
          };
        } else {
          adjusted = {
            ...adjusted,
            ...(fits ? {} : { confidence: 'Uncertain, check size chart' }),
            confidenceFactors: { ...factors, matchDetail: { ...(factors.matchDetail || {}), letterCupRange: { letter: adjusted.label, from, to, own: herCup.label, fits } } },
          };
        }
      }
      // Phase 426: a listing sold in fits, each naming the cups it is made for
      // (content.js, its cups in this project's letters where the brand's or
      // the listing's lettering names them): a fit row beside the letters,
      // Kindred Bravely's "Regular (B-D)", "Busty (E-H)", "Super Busty (I-K)"
      // (alphaGrid.fitRow), or one fit on every letter, Hotmilk's "M Regular"
      // beside its "Regular (A–DD Cup)" button and a link to its "Busty (DDD–I
      // Cup)" listing (alphaGrid.listingFit). The letter is chosen as before.
      // Dan's rule (2026-10-12, Phase 425's for listed sizes): never a size the
      // listing's own words exclude. A fit holding her cup: the letter in that
      // fit, with that fit's stock (the page's buttons show one fit's stock at a
      // time, and none at load). No fit here holding it, every fit's cups read:
      // she is refused, naming the fit that holds her cup where another listing
      // of the same bra is it (Hotmilk's link), else the closest this listing
      // sells. Where her fit can't be told (a cup letter no lettering names),
      // the letter stands and no stock is claimed.
      const fitRow = Array.isArray(response.alphaGrid.fitRow) ? response.alphaGrid.fitRow : null;
      const listingFit = response.alphaGrid.listingFit && Array.isArray(response.alphaGrid.listingFit.cups) ? response.alphaGrid.listingFit : null;
      if ((fitRow && fitRow.length) || listingFit) {
        const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).CUP_LETTERS;
        const at = (cup) => ladder.indexOf(String(cup || '').toUpperCase());
        const readCups = (f) => Array.isArray(f.cups) && f.cups.length === 2 && at(f.cups[0]) !== -1 && at(f.cups[1]) !== -1;
        const holds = (f) => !!herCup && readCups(f) && at(herCup.cup) >= at(f.cups[0]) && at(herCup.cup) <= at(f.cups[1]);
        const here = listingFit ? [listingFit] : fitRow;
        const elsewhere = listingFit ? (listingFit.otherFits || []) : [];
        const fit = here.filter(holds).length === 1 ? here.find(holds) : null;
        const other = !fit && elsewhere.filter(holds).length === 1 ? elsewhere.find(holds) : null;
        const leftOut = !fit && !!herCup && here.every(readCups) && adjusted.band == null;
        const factors = adjusted.confidenceFactors || {};
        if (fit) {
          adjusted = {
            ...adjusted,
            confidenceFactors: { ...factors, matchDetail: { ...(factors.matchDetail || {}), fitOption: { letter: adjusted.label, label: fit.label, from: fit.cups[0], to: fit.cups[1], own: herCup.label, fits: true, inLabel: !!listingFit } } },
          };
          if (fitRow && Array.isArray(fit.availableLabels) && Array.isArray(fit.offeredLabels) && fit.offeredLabels.length) {
            gridResult = findAvailableAlphaSize(adjusted.label, { ...response.alphaGrid, availableLabels: fit.availableLabels, offeredLabels: fit.offeredLabels });
            // Nothing near enough in stock in her fit: refused, and (every refusal
            // names the closest in stock, Phase 380) the closest named, for naming
            // only: her letter, or the one nearest it, in the fit nearest hers.
            if (gridResult && gridResult.status === 'out-of-range' && !gridResult.closestInStockLabel) {
              const cupGap = (f) => (readCups(f) ? Math.min(Math.abs(at(herCup.cup) - at(f.cups[0])), Math.abs(at(herCup.cup) - at(f.cups[1]))) : 99);
              const others = fitRow.filter((f) => f !== fit && Array.isArray(f.availableLabels) && f.availableLabels.length && Array.isArray(f.offeredLabels))
                .sort((a, b) => cupGap(a) - cupGap(b));
              for (const f of others) {
                const there = findAvailableAlphaSize(adjusted.label, { ...response.alphaGrid, availableLabels: f.availableLabels, offeredLabels: f.offeredLabels });
                const placedThere = closestInStockPlaced(f.offeredLabels, f.availableLabels, adjusted.label);
                const top = there && there.status !== 'out-of-range' && there.candidates && there.candidates[0] ? there.candidates[0].label : (placedThere ? placedThere.label : null);
                if (top) { const { nothingInStock, nothingInStockFrom, ...rest } = gridResult; gridResult = { ...rest, closestInStockLabel: top, closestInStockNamed: { label: `${top}, ${f.label}` }, closestInOtherFit: f.label, ownFit: fit.label }; break; }
              }
            }
          } else if (fitRow && gridResult && !gridResult.stockUnconfirmed && gridResult.status !== 'out-of-range') {
            gridResult = { ...gridResult, stockUnconfirmed: adjusted.label };
          }
        } else if (leftOut) {
          // The closest this listing sells: the fit nearest her cup, and in it
          // her letter or the one nearest it in stock.
          const gap = (f) => Math.min(Math.abs(at(herCup.cup) - at(f.cups[0])), Math.abs(at(herCup.cup) - at(f.cups[1])));
          const nearestFit = here.slice().sort((a, b) => gap(a) - gap(b))[0];
          const stockOf = (f) => (fitRow && Array.isArray(f.availableLabels) && Array.isArray(f.offeredLabels) && f.offeredLabels.length)
            ? { ...response.alphaGrid, availableLabels: f.availableLabels, offeredLabels: f.offeredLabels } : response.alphaGrid;
          const inFit = findAvailableAlphaSize(adjusted.label, stockOf(nearestFit));
          const stockKnown = !response.alphaGrid.stockUnread && !(fitRow && !Array.isArray(nearestFit.availableLabels));
          const fitStock = stockOf(nearestFit);
          const placed = closestInStockPlaced(fitStock.offeredLabels, fitStock.availableLabels, adjusted.label);
          const top = inFit && inFit.status !== 'out-of-range' && inFit.candidates && inFit.candidates[0] ? inFit.candidates[0].label : (placed ? placed.label : null);
          const closest = other ? null : (top && stockKnown ? top : null);
          const closestShown = closest ? (fitRow ? `${closest}, ${nearestFit.label}` : closest) : null;
          const letterBefore = adjusted.label;
          adjusted = {
            label: herCup.label,
            band: brandBaseSize.bandClamped && brandBaseSize.honestBand != null ? brandBaseSize.honestBand : brandBaseSize.band,
            cup: herCup.cup,
            ...(brandBaseSize.belowBandFloor ? { belowBandFloor: brandBaseSize.belowBandFloor } : {}),
            confidence: 'Uncertain, check size chart',
            confidenceFactors: {
              source: response.product.source,
              ambiguous: response.product.ambiguous,
              styleKey: response.product.styleKey,
              matchDetail: {
                type: 'fitLeavesOut',
                styleKey: response.product.styleKey,
                baseLabel: herCup.label,
                letter: letterBefore,
                fits: here.map((f) => ({ label: f.label || f.fit, from: f.cups[0], to: f.cups[1] })),
                ...(other ? { otherFit: { label: other.label, from: other.cups[0], to: other.cups[1] } } : {}),
                ...(closestShown ? { closest: closestShown } : {}),
              },
            },
          };
          gridResult = {
            status: 'out-of-range',
            trueSize: { band: adjusted.band, cup: adjusted.cup, label: adjusted.label },
            candidates: [],
            note: other
              ? `This listing's own fit is made for ${here[0].cups[0]} to ${here[0].cups[1]} cups; its ${other.label} fit, sold as a separate listing, is made for yours.`
              : `This listing's own fits are made for ${here.map((f) => `${f.cups[0]} to ${f.cups[1]}`).join(', ')} cups, and none for yours.`,
            fitLeftOut: true,
            ...(other ? { otherFit: other.label, otherFitLetter: letterBefore } : {}),
            ...(closest ? { closestInStockLabel: closest, closestInStockNamed: { label: closestShown } } : {}),
          };
        } else if (fitRow && gridResult && !gridResult.stockUnconfirmed && gridResult.status !== 'out-of-range') {
          // Her fit can't be told: the letter stands, its stock not claimed.
          adjusted = {
            ...adjusted,
            confidenceFactors: { ...factors, matchDetail: { ...(factors.matchDetail || {}), fitOption: { letter: adjusted.label, label: null, own: herCup ? herCup.label : null, fits: null } } },
          };
          gridResult = { ...gridResult, stockUnconfirmed: adjusted.label };
        }
      }
      // Phase 427 (Dan's rule, 2026-10-12, and his additions of the same day): a
      // letter listing whose own title or words give one cup group for every
      // size ("Invisiwear Uplift Bra *B/C Cup", lululemon; "Vital Sports Bra
      // D-DD", Athleta; "Fits A-C cups", Skarlett Blue; listingWideCupRange()):
      // her cup outside it, every option leaves her out, so she is refused, as
      // for a listing whose fits leave her out (426.7). Named: the same bra in a
      // cup group holding hers, where the page links it (content.js
      // titleCupSiblings: its title with only the cup group changed, as Hotmilk
      // links its Busty listing); and the closest this listing sells, from the
      // brand's chart in the listing's own cups where one is used ("in a D-DD
      // bra, L also covers 38DD", Dan), else her letter or the one nearest it.
      // Not where the options name their own cups, which answer above.
      // Not where the listing's own size chart placed her by her measurements (CRZ YOGA's at
      // Amazon puts 30"/35" in M beside its "A-D Cups"): that chart answers for her body
      // itself, and its cups may be in the store's own letters (the findings' question for Dan).
      const fromListingChart = !!(adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail && adjusted.confidenceFactors.matchDetail.type === 'chartMatch');
      const wideCups = herCup && adjusted.band == null && adjusted.label && gridResult && !gridResult.letterCupsLeftOut && !gridResult.fitLeftOut && !fromListingChart
        ? listingWideCupRange(response, listedUnread) : null;
      if (wideCups && !wideCups.cups.includes(herCup.cup) && (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).CUP_LETTERS.includes(herCup.cup)) {
        const letterBefore = adjusted.label;
        const stockKnown = !response.alphaGrid.stockUnread && (response.alphaGrid.availableLabels || []).length > 0;
        const sibling = (Array.isArray(response.alphaGrid.titleCupSiblings) ? response.alphaGrid.titleCupSiblings : [])
          .find((other) => Array.isArray(other.cups) && other.cups.includes(herCup.cup)) || null;
        const rankFrom = brandBaseSize.belowBandFloor ? brandBaseSize.belowBandFloor.sister : { band: adjusted.band != null ? adjusted.band : brandBaseSize.band, cup: herCup.cup };
        const viaChart = closestLetterBeyondSources({ band: rankFrom.band != null ? rankFrom.band : brandBaseSize.band, cup: rankFrom.cup || herCup.cup }, detectionMeta,
          { ...response.alphaGrid, listingCupRange: [wideCups.from, wideCups.to] });
        const chartNamed = viaChart && viaChart.source === 'brand-table' && viaChart.closestInStock && viaChart.closestInStock.label ? viaChart.closestInStock : null;
        const placed = closestInStockPlaced(response.alphaGrid.offeredLabels, response.alphaGrid.availableLabels, letterBefore);
        const top = gridResult.status !== 'out-of-range' && gridResult.candidates && gridResult.candidates[0] ? gridResult.candidates[0].label
          : (gridResult.closestInStockLabel || (placed ? placed.label : null));
        const hereNamed = !stockKnown && response.alphaGrid.stockNotShown === true ? (gridResult.closestInStockNamed && gridResult.closestInStockNamed.label ? gridResult.closestInStockNamed : (top ? { label: top } : null)) : null;
        const closest = hereNamed ? hereNamed.label : (!stockKnown ? null : (chartNamed ? chartNamed.label : top));
        const closestNamed = !closest ? null : hereNamed || (chartNamed
          ? { label: chartNamed.label, cell: chartNamed.cell, bandDiff: chartNamed.bandDiff, volumeDiff: chartNamed.volumeDiff, inches: chartNamed.inches }
          : { label: closest });
        adjusted = {
          label: herCup.label,
          band: brandBaseSize.bandClamped && brandBaseSize.honestBand != null ? brandBaseSize.honestBand : brandBaseSize.band,
          cup: herCup.cup,
          ...(brandBaseSize.belowBandFloor ? { belowBandFloor: brandBaseSize.belowBandFloor } : {}),
          confidence: 'Uncertain, check size chart',
          confidenceFactors: {
            source: response.product.source,
            ambiguous: response.product.ambiguous,
            styleKey: response.product.styleKey,
            matchDetail: {
              type: 'listingCupsLeaveOut',
              styleKey: response.product.styleKey,
              baseLabel: herCup.label,
              letter: letterBefore,
              from: wideCups.from,
              to: wideCups.to,
              fromTitle: wideCups.source === 'title',
              ...(sibling ? { sibling: { title: sibling.title, from: sibling.from, to: sibling.to } } : {}),
              ...(closest ? { closest } : {}),
            },
          },
        };
        gridResult = {
          status: 'out-of-range',
          trueSize: { band: adjusted.band, cup: adjusted.cup, label: adjusted.label },
          candidates: [],
          note: `This listing says it is made for ${wideCups.from} to ${wideCups.to} cups, not yours.`,
          listingCupsLeftOut: true,
          listingCups: [wideCups.from, wideCups.to],
          listingCupsFromTitle: wideCups.source === 'title',
          ...(sibling ? { siblingListing: sibling.title } : {}),
          ...(closestNamed ? { closestInStockLabel: closest, closestInStockNamed: closestNamed } : {}),
          // The chart's closest, in the listing's own cups, for the card's closest line and,
          // where it is her true sister size, its suggestion (as for a body no source gives a letter).
          ...(chartNamed && stockKnown ? { noLetterSource: true, closestLetter: { ...viaChart, own: herCup.label, sourceName: (brandEntry && brandEntry.display_name) || null,
            ownLettersShown: !(displayEntry && displayEntry.cup_display), closestInStock: { ...chartNamed, listingCups: [wideCups.from, wideCups.to] } } } : {}),
        };
      }
      // Phase 424: a letter this listing can't place among its own options
      // (the usual conversion's 4X on a run that stops at XL, which Phase 424
      // reaches at more brands) was refused naming nothing. Every refusal names
      // the closest in stock (Phase 380, Stage 4, item 1, Dan's decision): the
      // letter this listing sells nearest her size (closestLetterBeyondSources()).
      if (gridResult && gridResult.status === 'out-of-range' && !gridResult.closestInStockLabel && !gridResult.nearestBeyondReach
        && !gridResult.soldOutHere && !gridResult.soldAsPair && !gridResult.listedSoldOut && !gridResult.listedNotOffered && !gridResult.soldInPairs && !gridResult.notMade && !gridResult.fitLeftOut && !gridResult.letterCupsLeftOut && !gridResult.listingCupsLeftOut
        && response.alphaGrid.offeredLabels && (response.alphaGrid.availableLabels || []).length && brandBaseSize.band != null) {
        const rankFrom = brandBaseSize.belowBandFloor ? brandBaseSize.belowBandFloor.sister : brandBaseSize;
        // Phase 427 (Dan, 2026-10-12): named in the cups the listing's own title or
        // words give, where they give one group for every size (listingWideCupRange()).
        const wide = listingWideCupRange(response, listedUnread);
        const closest = closestLetterBeyondSources(rankFrom, detectionMeta, wide ? { ...response.alphaGrid, listingCupRange: [wide.from, wide.to] } : response.alphaGrid);
        const label = closest ? (closest.inStock ? closest.label : closest.closestInStockLabel) : null;
        if (label) {
          gridResult = { ...gridResult, closestInStockLabel: label, closestInStockNamed: (closest.inStock ? closest.closestInStockNamed : closest.closestInStockNamed) || { label } };
        }
      }
    } else {
      gridSkippedReason = 'no-grid-data';
    }
  } else if (!response.grid) {
    // Phase 61 (real gap, live-confirmed on ThirdLove's real 24/7
    // wireless bras): a band/cup formula result can land on a
    // listing whose live selector genuinely only offers this
    // retailer's OWN alpha sizes — response.grid is really absent
    // here, but response.alphaGrid isn't. projectVerifiedAlphaLabel()
    // (src/styleAdjustment.js) only ever answers for a cup letter
    // this retailer's OWN alpha table has been live-verified to
    // translate correctly (brands.json's reverseProjectionVerifiedCups)
    // — for any other cup, or a brand with no such field at all,
    // this is a no-op and the reason stays exactly what it always
    // was: no-grid-data.
    // Phase 301: the measurements too, read only by a table keyed by the
    // brand's own calculator (Pepper's), which band/cup cannot index.
    // Phase 360: from the 28 a body below the ladder is sized at, which is
    // the size the retailer's letter table has a row for.
    const projectFrom = adjusted.belowBandFloor ? adjusted.belowBandFloor.sister : adjusted;
    const projectedLabel = projectVerifiedAlphaLabel(projectFrom.band, projectFrom.cup, detectionMeta.brandAlphaTable, measurements);
    if (response.alphaGrid && projectedLabel) {
      alphaProjection = { label: projectedLabel, availableLabels: response.alphaGrid.availableLabels };
      gridResult = findAvailableAlphaSize(projectedLabel, response.alphaGrid);
    } else {
      gridSkippedReason = 'no-grid-data';
    }
  } else if (!sizeGridPairsReadable(response.grid)) {
    // Phase 238: a grid whose in-stock pairs did not survive the
    // message from content.js. Checking it anyway would treat every
    // band and cup as combinable, which is how a sold-out size read
    // "in stock"; reporting "not available here" would be as false.
    // So it is no grid data: nothing about stock is claimed.
    //
    // PHASE 292: EXCEPT WHERE THE RETAILER REALLY DOES PUBLISH ITS
    // STOCK. Phase 283's `stockPairsRequired` refusal arrives here too,
    // and on ThirdLove and Montelle the generic sentence this reason
    // carries ("This retailer doesn't publish which sizes are in stock
    // in a way Measured can read") is simply untrue: both publish a
    // variant list this project reads, and Phase 258 built the reader
    // for it. The list did not arrive this time, which is a different
    // thing to say and is now said. src/shopifyVariantFeed.js marks
    // `pairsListDeclared` only where that is the real situation, so
    // SKIMS, which declares the refusal and has no list to lose, keeps
    // the generic sentence, which is accurate for it.
    const grid = response.grid;
    gridSkippedReason = (grid.pairsRequired === true && grid.pairsListDeclared === true)
      ? 'stock-list-unread'
      : 'no-grid-data';
    // Phase 333: no stock is claimed here, but a size the listing's own
    // product data says it is never made in is not shown as a confident
    // match either (src/sizeAvailability.js findUnmadeListingSize()). Not
    // on 'stock-list-unread': ThirdLove, the host that reaches it most,
    // prints its own cup letters, and its product data lists no sizes.
    // Nor for a brand shown in its own letters (`cup_display`, Knix), whose
    // list may spell her size in them.
    const unmade = (gridSkippedReason === 'no-grid-data' && !(brandEntry && brandEntry.cup_display))
      ? findUnmadeListingSize({ band: adjusted.band, cup: adjusted.cup }, response.listingMadeSizes, brandEntry)
      : null;
    if (unmade) {
      gridResult = unmade;
      gridSkippedReason = null;
    }
    // Phase 380, Stage 4 (Dan's Target bug): where which pairs exist is
    // unknown, the page's own rows still say what is not made. Her band missing
    // from the band row, which lists every band sold out or not, or her cup
    // missing from the cup row while the page shows her band selected (that
    // row is then her band's own cups), is a size the listing isn't made in:
    // never shown as her size with "Availability not tracked". Phase 239's
    // sentence for a size never made (findUnmadeListingSize()'s shape).
    if (!gridResult && gridSaysNotMade(grid, adjusted)) {
      gridResult = notMadeByRows(adjusted, grid, response.listingMadeSizes);
      gridSkippedReason = null;
    }
    // Phase 450 (Dan's brief, item 3): the rows' safety net where the listing's
    // combinations aren't read (Target reached by a link inside the site, its
    // stock answer not copied: Dan's Auden in the Shop tab, "32DDD, Strong
    // Match, Your size, from your measurements" on every colour, the page
    // showing band 32 selected and "Cup Size, DDD - Out of Stock"). The cup row
    // is the selected band's own cups (rowsConfirmed()), so where her band is
    // the one selected, its chips state her size's stock in the colour on
    // screen, as the page says; where it isn't, the rows can't confirm her
    // size is made, and the card says so (decideAnswer.js rowsOnOtherBand).
    if (!gridResult && grid.splitSelector === true && grid.cupRowFollowsBand === true && !(Array.isArray(response.listingMadeSizes) && response.listingMadeSizes.length)) {
      const onRows = onSelectedBandRows(adjusted, grid);
      if (onRows) {
        gridResult = onRows;
        gridSkippedReason = null;
      }
    }
  } else if (splitRowsWithoutPairs(response.grid)) {
    // Phase 436 (Dan's brief, item 2; his iPhone, 2026-10-14): two rows, bands
    // and cups, and no list of which combinations are in stock. Lane Bryant's
    // Cacique bra in Black said 38DDD "This size is in stock" at Best Match with
    // only 46C in stock: findAvailableSize() reads such a grid as every band
    // with every cup. Stock comes only from the combination, as the page's own
    // data gives it (a pairs list, Target's variation tree), so none is claimed
    // here, either way. Her size, where the rows include it, is shown with its
    // stock unread ("Check stock when you pick your size", rated as stock
    // unread, Phase 430); where they leave it out, refused as not made, naming
    // the closest size they sell, its stock unread (item 1). Where the listing's
    // own product data lists every size made and hers isn't there, Phase 333.
    const grid = response.grid;
    const own = { band: adjusted.band, cup: adjusted.cup };
    const unmade = !(brandEntry && brandEntry.cup_display) ? findUnmadeListingSize(own, response.listingMadeSizes, brandEntry) : null;
    // Phase 437 (the live sweep): or where the store's own variant list (a
    // Shopify store's, content.js readShopifyVariantFeedForPage(), read in this
    // project's letters through the listing's own lettering) names every size
    // the listing is made in and hers isn't there. Bare Necessities' Freya
    // Fascinate (read live 2026-10-17): bands 28 to 38 on one row, cups D to GG
    // on the other, and its 30s made from DD up, so a 30D on both rows was
    // shown at Strong Match. The closest size the list makes is named, its
    // stock unread, as on the rows.
    const feedMade = (response.variantFeed && Array.isArray(response.variantFeed.madePairs) && response.variantFeed.madePairs.length)
      ? response.variantFeed.madePairs : null;
    const unmadeByList = !!(feedMade && !feedMade.includes(`${adjusted.band}${adjusted.cup}`));
    // Phase 463: her own pair crossed on her band's row (below).
    const soldOutOnHerBand = (grid.cupRowFollowsBand !== true && grid.cupRowBand === adjusted.band && Array.isArray(grid.soldOutPairs) && grid.soldOutPairs.includes(`${adjusted.band}${adjusted.cup}`))
      ? onSelectedBandRows(adjusted, grid) : null;
    if (gridSaysNotMade(grid, adjusted)) {
      gridResult = notMadeByRows(adjusted, grid, response.listingMadeSizes);
    } else if (unmade) {
      gridResult = unmade;
    } else if (unmadeByList) {
      const closest = _daEngine().closestOnRows(adjusted, grid, feedMade);
      gridResult = {
        status: 'out-of-range',
        trueSize: { band: adjusted.band, cup: adjusted.cup, label: `${adjusted.band}${adjusted.cup}` },
        candidates: [],
        note: "This listing's own list of sizes doesn't include this size.",
        notMade: true,
        notOfferedByRows: true,
        notMadeByList: true,
        ...(closest ? { nearestBeyondReach: closest } : {}),
      };
    } else if (grid.cupRowFollowsBand !== true && !adjusted.bandClamped && (!grid.availableBands.includes(adjusted.band) || !grid.availableCups.includes(adjusted.cup))) {
      // Phase 456 (Phase 455's triage, T2; Dan's Lane Bryant and Soma pages): her
      // band or cup crossed out on its row, as the page marks a band or cup with
      // nothing left in the colour on screen (Lane Bryant's `unselectable`, Soma's
      // struck options; sizeDataExtractor.js leaves it off availableBands or
      // availableCups). That is stock for every size in the row: hers is sold out
      // in this colour, never "Check stock when you pick your size". The closest is
      // named only within one step and open on both rows (closestOnRows()), its
      // stock unread as on rows alone; else nothing is named. Not where the cup
      // row is the selected band's own (`cupRowFollowsBand`, Target): its marks
      // speak for that band alone (onSelectedBandRows() reads them).
      const closest = _daEngine().closestOnRows(adjusted, grid, feedMade || response.listingMadeSizes);
      const steps = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS);
      const within = closest && steps.sizeSteps(closest.bandDiff, closest.volumeDiff) <= steps.MAX_LEAD_STEPS ? closest : null;
      gridResult = {
        status: 'out-of-range',
        trueSize: { band: adjusted.band, cup: adjusted.cup, label: `${adjusted.band}${adjusted.cup}` },
        candidates: [],
        note: "This listing's own rows cross out this size's band or cup.",
        crossedOnRows: { band: !grid.availableBands.includes(adjusted.band), cup: !grid.availableCups.includes(adjusted.cup) },
        // The card's line, as Phase 450's rows say it: "36DDD is sold out in this color."
        soldOutOnRows: `${adjusted.band}${adjusted.cup}`,
        ...(within ? { nearestBeyondReach: within } : {}),
      };
    } else if (soldOutOnHerBand) {
      // Phase 463 (Dan's batch 4): her band selected and her cup crossed, on a
      // host whose marks name the pair with the selected band (Lane Bryant, Soma,
      // Huit: a crossed cup there is crossed for that band only, so 456.1 no longer
      // reads it as a whole cup). Her size is sold out in this colour, as Target's
      // rows say it (450's onSelectedBandRows()): the closest in stock named only
      // among the pairs her band's row states in stock, never another band's. With
      // another band selected, the marks say nothing of her size: the branch below.
      gridResult = soldOutOnHerBand;
    } else {
      const label = `${adjusted.band}${adjusted.cup}`;
      // Where the rows' marks name a pair with the chip selected in the other row
      // (Macy's tiles), an unmarked chip states that combination in stock.
      const stated = Array.isArray(grid.statedInStockPairs) && grid.statedInStockPairs.includes(label);
      // Phase 442: and her sister sizes where the rows make them, their stock unread
      // unless stated, for RULEBOOK 418.2's line (sizeAvailability.js sistersOnRows()).
      const sisters = _daEngine().sistersOnRows(own, grid, feedMade || response.listingMadeSizes);
      gridResult = {
        status: 'exact',
        trueSize: { band: adjusted.band, cup: adjusted.cup, label },
        candidates: [{ band: adjusted.band, cup: adjusted.cup, label, relation: 'exact', distance: 0, note: '', confidence: 'Good match' }, ...sisters.slice(0, 1)],
        note: '',
        ...(sisters.length ? { sisterSizes: sisters } : {}),
        ...(stated ? {} : { stockUnconfirmed: label, stockUnreadOnRows: true }),
      };
    }
  } else {
    // Phase 367, Part 4: and no stock claimed for a size whose stock the
    // page does not show (Target's chips, src/sizeAvailability.js
    // withStockShown()).
    gridResult = findAvailableSize({ band: adjusted.band, cup: adjusted.cup, ...underbustOf(measurements) }, response.grid);
    if (typeof withStockShown === 'function') gridResult = withStockShown(gridResult, response.grid);
  }

  // Phase 364, Part 7: the page shows a size control whose sizes had not
  // loaded when the content script read it (content.js
  // waitForSizeOptions()). Said so, not "this retailer doesn't publish".
  if (response.sizeListUnread === true && gridSkippedReason === 'no-grid-data' && !response.grid && !response.alphaGrid) {
    gridSkippedReason = 'size-list-unread';
  }

  // Phase 384 (Dan's decision at the review of PR #301, item 1): a store
  // Measured does not know (content.js storeIsKnown()) whose sizes it could not
  // read (Negative Underwear sells 0 to 3). Her base size under "Your size", at
  // Limited Data, with "Measured can't read this store's sizes, so this is your
  // base size, not one from this listing.", and no stock claimed. It was her
  // size under "Recommended size" at Possible Match.
  // Phase 450 (Phase 449's known issue 7a, Dan's brief, item 3): and a known
  // store's listing whose sizes haven't shown on the page yet, with nothing else
  // to read them from (content.js `sizesNotDrawnYet`, Target): the same card,
  // saying the sizes haven't shown yet, never her calculated size badged as if
  // the listing's own ("32DDD, Good Match" on a bra made in bands 34 to 40).
  const sizesNotDrawnYet = response.sizesNotDrawnYet === true;
  if ((response.storeUnknown === true || sizesNotDrawnYet) && (gridSkippedReason === 'no-grid-data' || gridSkippedReason === 'size-list-unread')
    && !response.grid && !response.alphaGrid && !response.bandOnly && !response.oneSizeOnly && !adjusted.outOfScope) {
    const base = brandBaseSize;
    // Phase 433 (the final audit's S-8, Dan's decision 2026-10-13): a style sold in
    // letter sizes (the style step gave her a letter: the usual conversion, Fair
    // Match) keeps that letter beside her band/cup size, so she has something she
    // can buy: "28D, or XXS in letter sizes". Her band/cup size alone was useless
    // on a listing sold in letters.
    // Phase 466 (Dan's batch 6, Aerie's bralette at 38/46): not 466.9's letter for the nearest size the charts list,
    // which isn't "the size most brands give your measurements".
    const nearestCellLetter = !!(adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail && adjusted.confidenceFactors.matchDetail.nearestCell);
    const usualLetter = (adjusted.band == null && adjusted.label && !adjusted.outOfScope && !hasNoResolvableAlphaSize(adjusted)
      && !/^\d/.test(String(adjusted.label)) && !nearestCellLetter) ? adjusted.label : null;
    // Phase 466 (Dan's answer 8, 2026-10-27): and leads with that letter, under item 7's rule; her band/cup size is
    // in the line (since Phase 521, E8b: "M is your Measured Size in letter sizes, 32DDD in band and cup. ..."), from baseLabel.
    adjusted = {
      ...(usualLetter ? { label: usualLetter, band: null, cup: null } : {
        label: base.label,
        band: base.band,
        cup: base.cup,
        ...(base.belowBandFloor ? { belowBandFloor: base.belowBandFloor } : {}),
        ...(base.beyondLadder ? { beyondLadder: base.beyondLadder } : {}),
        ...(base.beyondBandLadder ? { beyondBandLadder: base.beyondBandLadder } : {}),
      }),
      confidence: 'Uncertain, check size chart',
      confidenceFactors: {
        source: response.product.source,
        ambiguous: response.product.ambiguous,
        styleKey: response.product.styleKey,
        matchDetail: { type: 'storeSizesUnread', styleKey: response.product.styleKey, baseLabel: base.label, ...(usualLetter ? { letter: usualLetter } : {}), ...(sizesNotDrawnYet && response.storeUnknown !== true ? { notShownYet: true } : {}) },
      },
    };
    gridResult = null;
    gridSkippedReason = 'store-sizes-unread';
  }

  // Phase 364, Part 1 (Dan's decision): a listing that sells only letter
  // sizes never headlines a band/cup size. Where no source gives her size
  // a letter (no listing chart reaching her, no brand letter table or
  // cup-group record with her cell, no usual letter: Calvin Klein past
  // DDD, the usual conversion at band 28 and at cups G and up), she is
  // shown her own size, "Not available here", and the closest size the
  // listing sells (styleAdjustment.js closestLetterBeyondSources()), the
  // letter path's existing out-of-range state. Before, her band/cup size
  // headlined "Availability not tracked", which the listing does not sell.
  // Only where the letters were read: a listing whose sizes were not
  // read is not known to sell letters only.
  const listingLetterOptions = (response.alphaGrid && (response.alphaGrid.offeredLabels || response.alphaGrid.availableLabels)) || [];
  if (response.alphaGrid && !response.grid && listingLetterOptions.length && !response.productUnavailable && !adjusted.outOfScope
    && (gridSkippedReason === 'no-size-resolved' || (adjusted.band != null && gridSkippedReason === 'no-grid-data'))) {
    const shownSize = adjusted.band != null ? adjusted : brandBaseSize;
    // A clamped brand size carries her own as honestBand/honestCup; a
    // clamp result from the style step is already her own band and cup.
    const own = (shownSize.bandClamped && shownSize.honestBand != null)
      ? { band: shownSize.honestBand, cup: shownSize.honestCup, label: shownSize.honestLabel }
      : { band: shownSize.band, cup: shownSize.cup, label: shownSize.label };
    // Below band 28 the cells are ranked from the 28 she is sized at (Phase 360).
    const rankFrom = brandBaseSize.belowBandFloor ? brandBaseSize.belowBandFloor.sister : own;
    // Phase 427 (Dan, 2026-10-12): named in the cups the listing's own title or
    // words give, where they give one group for every size (listingWideCupRange()).
    const wide = listingWideCupRange(response, listedUnread);
    const closestFound = closestLetterBeyondSources(rankFrom, detectionMeta, wide ? { ...response.alphaGrid, listingCupRange: [wide.from, wide.to] } : response.alphaGrid);
    // Phase 435: on a listing sold in fits that name their cups (Kindred
    // Bravely's, whose own chart answers since 435), the closest is named with
    // the fit holding its cell's cup and judged on that fit's own stock, Dan's
    // rule of Phase 426 (refused, the closest named with its fit).
    const closest = (() => {
      const rows = Array.isArray(response.alphaGrid.fitRow) ? response.alphaGrid.fitRow : null;
      const m = closestFound && closestFound.cell ? /^(\d+)([A-Z]+)$/.exec(closestFound.cell) : null;
      if (!rows || !m) return closestFound;
      const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).CUP_LETTERS;
      const at = (cup) => ladder.indexOf(String(cup || '').toUpperCase());
      const holding = rows.filter((r) => Array.isArray(r.cups) && r.cups.length === 2 && at(r.cups[0]) !== -1
        && at(m[2]) >= at(r.cups[0]) && at(m[2]) <= at(r.cups[1]));
      const fit = holding.length === 1 ? holding[0] : null;
      if (!fit || !Array.isArray(fit.offeredLabels) || !fit.offeredLabels.includes(closestFound.label)) return closestFound;
      const stockKnown = Array.isArray(fit.availableLabels) && !response.alphaGrid.stockUnread;
      const inStock = stockKnown && fit.availableLabels.includes(closestFound.label);
      const placed = stockKnown && !inStock ? closestInStockPlaced(fit.offeredLabels, fit.availableLabels, closestFound.label) : null;
      const { closestInStockLabel, closestInStockNamed, ...rest } = closestFound;
      return {
        ...rest,
        label: `${closestFound.label}, ${fit.label}`,
        inStock,
        fit: fit.label,
        ...(placed ? { closestInStockLabel: `${placed.label}, ${fit.label}`, closestInStockNamed: { ...placed, label: `${placed.label}, ${fit.label}` } } : {}),
      };
    })();
    // Phase 371, Part 1.3 (Dan's decision): the range a brand's letter chart
    // is made for, in the brand's own cup letters, so the "Why" can name it
    // for a brand whose letters are not this project's (Aubade's A to E is
    // our A to DD). Null where the brand's letters do not reach an end of it.
    const coverageCups = closest && closest.coverage ? closest.coverage.cups : null;
    const coverageCupsShown = coverageCups && displayEntry && displayEntry.cup_display && typeof displayCup === 'function'
      ? coverageCups.map((cup) => displayCup(cup, displayEntry))
      : null;
    gridResult = {
      status: 'out-of-range',
      trueSize: own,
      candidates: [],
      note: 'No size chart Measured Size can use gives this size a letter size.',
      noLetterSource: true,
      // Phase 366: whether the brand prints this project's cup letters, so a
      // range named from its table's cells reads as the shopper sees it.
      closestLetter: closest ? {
        ...closest,
        own: own.label,
        usualAllowed: detectionMeta.usualLetterAllowed === true,
        sourceName: (brandEntry && brandEntry.display_name) || null,
        ownLettersShown: !(displayEntry && displayEntry.cup_display),
        ...(coverageCupsShown && coverageCupsShown.every(Boolean) ? { coverageCupsShown } : {}),
      } : null,
      // Phase 459 (Dan's answer 1 at the merge of Phase 458: no "no letter is recommended"
      // left): what the refusal's words rest on. Whether this listing's own chart spoke and
      // left her out, whether the brand's own letter chart is the one in use, and the letter
      // most brands give her size (none past the usual conversion's sizes: 28D, 40H).
      refusalFacts: {
        listingChart: !!(detectionMeta.listingChart && detectionMeta.listingChart.length),
        brandChart: !!detectionMeta.brandAlphaTable,
        ...(() => {
          const hit = rankFrom && rankFrom.band != null && rankFrom.cup && letterConsensusFor ? letterConsensusFor(rankFrom.band, rankFrom.cup, null, null) : null;
          if (!hit) return { usual: null };
          const read = (label) => (letterFamilyOf ? letterFamilyOf(String(label)) : null);
          const usualSold = listingLetterOptions.some((label) => { const r = read(label); return !!r && r.letter === hit.label; });
          return { usual: hit.label, usualSold };
        })(),
      },
    };
    gridSkippedReason = null;
    // Phase 458 (Dan's answer 1 at the merge of Phase 457): where the brand's own guide
    // for this bra (its cup-group record, Araks's Bralette Sizing Guide) names her size
    // nowhere, her size isn't made here ("Not made here"), not sold out ("Not available
    // here" reads as sold out); the closest is named as before.
    const guide = detectionMeta.brandCupGroupSizes && detectionMeta.brandCupGroupSizes.table;
    if (guide && guide.sizes && own.band != null && own.cup) {
      const named = Object.keys(guide.sizes).some((label) => !label.startsWith('_')
        && (guide.sizes[label] || []).some((row) => Number(row.band) === Number(own.band) && (row.cups || []).includes(own.cup)));
      if (!named) gridResult = { ...gridResult, outsideBrandGuide: { brand: (brandEntry && brandEntry.display_name) || null } };
    }
    // Phase 433 (S-6): no letter source, on a listing whose options list their
    // band/cup sizes: the option in stock holding the size nearest hers is named,
    // as every refusal names the closest in stock (closestListedInStock()).
    const listedClosest = (!closest || !(closest.inStock || closest.closestInStockLabel)) && listedReadings && typeof closestListedInStock === 'function'
      ? closestListedInStock(rankFrom, response.alphaGrid, listedReadings) : null;
    if (listedClosest) gridResult = { ...gridResult, closestInStockLabel: listedClosest.token, closestInStockNamed: { label: listedClosest.token } };
    // Phase 427 (Dan, 2026-10-12): where the listing's own title or words give
    // its cups for every size and hers is outside them ("Invisiwear Uplift Bra
    // *B/C Cup" for a 32DDD), that is the reason she is refused, said first, as
    // where a letter was found (listingCupsLeaveOut above); the closest named in
    // the listing's own cups, and the same bra in her cup group where linked.
    const ladderCups = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).CUP_LETTERS;
    if (wide && own.cup && ladderCups.includes(own.cup) && !wide.cups.includes(own.cup)) {
      const before = gridResult;
      const stockKnown = !response.alphaGrid.stockUnread && (response.alphaGrid.availableLabels || []).length > 0;
      const sibling = (Array.isArray(response.alphaGrid.titleCupSiblings) ? response.alphaGrid.titleCupSiblings : [])
        .find((other) => Array.isArray(other.cups) && other.cups.includes(own.cup)) || null;
      const cell = closest && closest.source === 'brand-table' && closest.closestInStock && closest.closestInStock.label ? closest.closestInStock : null;
      // Where the page shows no stock, the closest it sells is still named, claiming none (Phase 426, "Closest size here").
      const hereNamed = !stockKnown && response.alphaGrid.stockNotShown === true && closest && closest.closestInStockNamed && closest.closestInStockNamed.label ? closest.closestInStockNamed : null;
      const name = hereNamed ? hereNamed.label : (!stockKnown || !closest ? null : (cell ? cell.label : (closest.inStock ? closest.label : (closest.closestInStockLabel || null))));
      const named = !name ? null : hereNamed || (cell
        ? { label: cell.label, cell: cell.cell, bandDiff: cell.bandDiff, volumeDiff: cell.volumeDiff, inches: cell.inches }
        : ((closest.closestInStockNamed && closest.closestInStockNamed.label === name) ? closest.closestInStockNamed : { label: name }));
      const factors = adjusted.confidenceFactors || {};
      adjusted = {
        ...adjusted,
        confidenceFactors: {
          ...factors,
          matchDetail: {
            type: 'listingCupsLeaveOut',
            styleKey: response.product.styleKey,
            baseLabel: own.label,
            letter: null,
            from: wide.from,
            to: wide.to,
            fromTitle: wide.source === 'title',
            ...(sibling ? { sibling: { title: sibling.title, from: sibling.from, to: sibling.to } } : {}),
            ...(name ? { closest: name } : {}),
          },
        },
      };
      gridResult = {
        status: 'out-of-range',
        trueSize: own,
        candidates: [],
        note: `This listing says it is made for ${wide.from} to ${wide.to} cups, not yours.`,
        listingCupsLeftOut: true,
        listingCups: [wide.from, wide.to],
        listingCupsFromTitle: wide.source === 'title',
        ...(sibling ? { siblingListing: sibling.title } : {}),
        ...(named ? { closestInStockLabel: name, closestInStockNamed: named } : {}),
        // The chart's closest, chosen in the listing's own cups (closestLetterBeyondSources() above).
        ...(before.closestLetter ? { noLetterSource: true, closestLetter: { ...before.closestLetter,
          ...(before.closestLetter.closestInStock ? { closestInStock: { ...before.closestLetter.closestInStock, listingCups: [wide.from, wide.to] } } : {}) } } : {}),
      };
    }
  }

  // Phase 383: her own size as the base math gave it, not a size a brand's range
  // clamped (the honest band and cup), for the two listing shapes below.
  const ownBaseSize = (brandBaseSize.bandClamped && brandBaseSize.honestBand != null)
    ? { band: brandBaseSize.honestBand, cup: brandBaseSize.honestCup, label: brandBaseSize.honestLabel }
    : { band: brandBaseSize.band, cup: brandBaseSize.cup, label: brandBaseSize.label };
  const styleFacts = { source: response.product.source, ambiguous: response.product.ambiguous, styleKey: response.product.styleKey };

  // Phase 383 (Dan's decision at the merge of Phases 381 and 382, item 2): a
  // listing sold in one size only ("One Size"). There is nothing to translate
  // her size into and nothing of hers to check stock for: her own size is shown
  // greyed under "Your size", with "This bra comes in one size only, so
  // Measured can't check it against yours.", and no closest size. A garment not
  // sized like a bra keeps its own card ("Not a bra size").
  if (response.oneSizeOnly && !response.grid && !response.alphaGrid && !response.bandOnly && !adjusted.outOfScope) {
    adjusted = {
      label: ownBaseSize.label,
      band: ownBaseSize.band,
      cup: ownBaseSize.cup,
      ...(brandBaseSize.belowBandFloor ? { belowBandFloor: brandBaseSize.belowBandFloor } : {}),
      confidence: adjusted.confidence,
      confidenceFactors: { ...styleFacts, matchDetail: { type: 'oneSizeOnly', styleKey: response.product.styleKey, baseLabel: ownBaseSize.label, option: response.oneSizeOnly.label || null } },
    };
    gridResult = null;
    gridSkippedReason = 'one-size-only';
  }

  // Phase 383 (Dan's decision, item 1): a listing sold by band alone ("34, 36,
  // 38": JCPenney's Bestform tank bra, Fruit of the Loom's at Walmart and
  // Amazon). Her band, where the listing sells it, at Limited Data, with "This
  // bra is sold by band only, so the cup fit isn't checked."; where it doesn't
  // sell it in stock, the usual one-band sister rules and refusal
  // (sizeAvailability.js bandOnlyStock()). Where the listing's own words give a
  // cup range that leaves out her cup, refused instead. Fruit of the Loom's own
  // brand-size chart (Phase 260, listingBrandSized) stays first: only where it
  // gives no size does this answer.
  const detailNow = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail;
  const brandSizeChartAnswered = adjusted.band == null && !!(detailNow && detailNow.type === 'staticTable' && detailNow.listingBrandSizeChart);
  const bandOnly = response.bandOnly;
  if (bandOnly && Array.isArray(bandOnly.offeredBands) && bandOnly.offeredBands.length && !response.grid && !response.alphaGrid
    && !adjusted.outOfScope && !adjusted.brandChartGap && !brandBaseSize.beyondLadder && !brandBaseSize.beyondBandLadder && !brandSizeChartAnswered) {
    // Her size: the style step's where it gave a band and cup of her own (a
    // listing's own band claim moves it), else the base math's.
    const ownSize = (adjusted.band != null && !adjusted.bandClamped && !adjusted.belowBandFloor)
      ? { band: adjusted.band, cup: adjusted.cup, label: adjusted.label }
      : ownBaseSize;
    // Below band 28, looked up at the 28 she is sized at (Phase 360).
    const lookup = brandBaseSize.belowBandFloor ? brandBaseSize.belowBandFloor.sister : ownSize;
    const cupRange = typeof readListingCupRange === 'function' ? readListingCupRange(response.product.fullText || '') : null;
    const result = (cupRange && !cupRange.cups.includes(lookup.cup))
      ? {
        status: 'out-of-range',
        trueSize: { band: lookup.band, cup: lookup.cup, label: `${lookup.band}${lookup.cup}` },
        candidates: [],
        note: `This listing's own description says it is made for ${cupRange.from} to ${cupRange.to} cups, which leaves out yours.`,
        bandOnly: true,
        cupRangeExcluded: cupRange,
      }
      : bandOnlyStock(lookup, bandOnly);
    if (result) {
      adjusted = {
        label: ownSize.label,
        band: ownSize.band,
        cup: ownSize.cup,
        ...(brandBaseSize.belowBandFloor ? { belowBandFloor: brandBaseSize.belowBandFloor } : {}),
        confidence: 'Uncertain, check size chart',
        confidenceFactors: {
          ...styleFacts,
          matchDetail: {
            type: 'bandOnly', styleKey: response.product.styleKey, baseLabel: ownSize.label, band: lookup.band, soldHere: result.soldHere === true,
            ...(cupRange ? { cupRange } : {}),
          },
        },
      };
      gridResult = result;
      gridSkippedReason = null;
    }
  }

  // Phase 363, Part 3: on a listing that makes half cups (ThirdLove's A½
  // to E½), the half cup truest to her measurements, where the truest step
  // is a half and the listing makes it (src/sizeAvailability.js
  // halfCupSizeFor()). Only her own size at its own band, as the base math
  // gave it: never a size a style, a clamp or the ladder's floor moved.
  // Sold out, her whole cup stands as it was. Nothing changes on a listing
  // that makes no half cup. Phase 364 (Dan's decision): only where the half
  // cup is in stock; with its stock unknown, her whole cup stands too
  // (halfCupShown()).
  const halfCup = (!listedOut && adjusted.band != null && !adjusted.bandClamped && !adjusted.beyondLadder && !adjusted.beyondBandLadder && !(gridResult && gridResult.bandOnly)
    && !brandBaseSize.belowBandFloor && adjusted.band === brandBaseSize.band && adjusted.cup === brandBaseSize.cup)
    ? halfCupShown(measurements, adjusted, response.variantFeed || null)
    : null;
  if (halfCup) {
    const shownHalf = (cup, label) => displaySizeLabel({ band: halfCup.band, cup, label }, displayEntry || null);
    adjusted = {
      ...adjusted,
      label: halfCup.label,
      cup: halfCup.cup,
      confidenceFactors: {
        ...(adjusted.confidenceFactors || {}),
        halfCup: {
          shown: shownHalf(halfCup.cup, halfCup.label),
          lower: shownHalf(halfCup.cup, `${halfCup.band}${halfCup.cup}`),
          upper: shownHalf(halfCup.upperCup, `${halfCup.band}${halfCup.upperCup}`),
        },
      },
    };
    gridResult = { status: 'exact', candidates: [{ label: halfCup.label, band: halfCup.band, cup: halfCup.cup, relation: 'exact', distance: 0, confidence: adjusted.confidence, note: '' }], note: '' };
  }

  // Phase 447 (Dan's brief, item 2): her own size, sold out in the colour on
  // screen and in stock in another colour, leads the card, never a size beside it.
  gridResult = herSizeInAnotherColour(adjusted, gridResult, response) || gridResult;
  // Phase 447 (Dan's brief, items 3 and 4): a refusal says whether her size is one
  // the listing makes at all, and her sister size made in this colour and sold out.
  gridResult = withWhatTheListingMakes(adjusted, gridResult, response) || gridResult;
  // Phase 451 (Dan, 2026-10-20, release 1.0.4 rebuilt: "the card's headline must not
  // change as I tap different bands and cups on the same bra and color"): read off
  // Phase 450's safety net (split rows, the cup row the selected band's own cups, no
  // list of which pairs are made), the card leads with her own size at every
  // selection, struck where the rows leave it out, "Pick your band size to confirm"
  // where her band isn't the one selected. A closest size from the selected band's row
  // is named on the line only (popup.js never leads with it, `rowsSafetyNet`).
  // Only where no list of the combinations was read (no pairs on the grid, Phase 436's
  // splitRowsWithoutPairs(), nor the listing's own made sizes): with Target's tree and
  // stock read, the card is the one it was, her sister size leading where it did.
  if (gridResult && response.grid && response.grid.splitSelector === true && response.grid.cupRowFollowsBand === true
    && response.grid.availablePairs == null && !(Array.isArray(response.listingMadeSizes) && response.listingMadeSizes.length)) {
    gridResult = { ...gridResult, rowsSafetyNet: true };
  }
  // Phase 451 (Dan, item 1e, the same rule where the listing's combinations are read
  // and its stock answer isn't): her size sold out only by the selected band's chip
  // ("Cup Size, DDD - Out of Stock", the page's answer not arrived) leads struck, sold
  // out in this colour, at every band she taps; the size that would have led is named
  // on the line, its stock unread ("Closest size here"). Was her sister size leading
  // with her band selected and her size leading with any other.
  const chipSoldOut = gridResult && response.pageStockUnread === true && response.grid && response.grid.cupRowFollowsBand === true
    && gridResult.trueSize && Array.isArray(response.grid.soldOutPairs) && response.grid.soldOutPairs.includes(gridResult.trueSize.label);
  const ledInstead = chipSoldOut && gridResult.candidates && gridResult.candidates[0] && gridResult.candidates[0].relation !== 'exact' ? gridResult.candidates[0] : null;
  if (ledInstead && typeof ledInstead.band === 'number' && typeof gridResult.trueSize.band === 'number') {
    const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
    const bandDiff = (ledInstead.band - gridResult.trueSize.band) / 2;
    const cupDiff = K.CUP_LETTERS.indexOf(ledInstead.cup) - K.CUP_LETTERS.indexOf(gridResult.trueSize.cup);
    gridResult = {
      status: 'out-of-range', trueSize: gridResult.trueSize, candidates: [], note: gridResult.note || '', soldOutOnRows: gridResult.trueSize.label, rowsSafetyNet: true,
      nearestBeyondReach: { targetLabel: gridResult.trueSize.label, band: ledInstead.band, cup: ledInstead.cup, label: ledInstead.label, bandDiff, volumeDiff: bandDiff + cupDiff, inches: _daEngine().bandStepCost(bandDiff, cupDiff), stockNotShown: true },
    };
  }

  adjusted = ratedByWhatWasConfirmed(adjusted, gridResult, {
    labelRead: herLabelRead(adjusted, gridResult, response.grid || null, gridSkippedReason),
    // Phase 433 (S-3): her band and her cup on the listing's own size rows, read.
    onListingRows: herBandAndCupOnRows(adjusted, response.grid || null),
    combinedCup: herPairFromCombinedCup(adjusted, response.grid || null),
    // The brand's band rule verified live, whatever rule it is, its own in use or
    // kept on record only (hasVerifiedBandFormula(), Phase 69: never the
    // formula_verified_live flag alone, which brands publishing no rule carry too).
    brandSizingConfirmed: detectionMeta.brandFormulaVerified === true,
    brandDisplayName: (brandEntry && brandEntry.display_name) || null,
    cupLettersUnresolved: (brandEntry && brandEntry.cup_letters_unresolved) || null,
    disputed: !!(response.product.styleKey && styleModifiers && (styleModifiers.styles || styleModifiers)[response.product.styleKey]
      && (styleModifiers.styles || styleModifiers)[response.product.styleKey].disputedFactor),
    ambiguous: response.product.ambiguous === true,
    // Phase 433 (S-3): asked with no listing at all (My sizes, the fit API and the
    // calculator: release/calculator/answers.js calcListingPayload()).
    noListing: response.noListing === true,
  });
  // Phase 431: a passed brand chart's letter in stock first, so two overlapping options both in stock still rate one rung below it.
  adjusted = ratedByAPassedLetterChart(adjusted, gridResult, response);
  adjusted = ratedByOverlappingPairs(adjusted, gridResult);
  // Phase 430 (the rating rework): the last word on the rating, which only lowers it.
  adjusted = ratedByTheFullPackage(adjusted, gridResult, response, { baseSize: brandBaseSize, measurements });
  // Phase 482: and a size shown in a label the brand's own chart doesn't pair is Good Match at most.
  adjusted = ratedByTheBrandsOwnChart(adjusted, gridResult, response, brandEntry);
  // Phase 496: and a size shown in a cup letter the brand's own chart doesn't pair, the same.
  adjusted = ratedByTheBrandsOwnCups(adjusted, gridResult, response, brandEntry);
  // Phase 543 (the coordinator, 2026-12-06): and a brand record's own ceiling (No Boundaries', Avia's, Secret Treasures'),
  // on every path: last, so nothing after it raises the rating.
  adjusted = ratedByTheRecordsCeiling(adjusted, brandEntry);
  // Phase 426: a listing whose size options show no stock (content.js
  // `stockNotShown`, Cake Maternity): the closest size a refusal names is
  // the closest it sells, never said to be in stock.
  if (response.alphaGrid && response.alphaGrid.stockNotShown === true && gridResult) {
    if (gridResult.nearestBeyondReach) gridResult = { ...gridResult, nearestBeyondReach: { ...gridResult.nearestBeyondReach, stockNotShown: true } };
    if (gridResult.closestInStockNamed) gridResult = { ...gridResult, closestInStockNamed: { ...gridResult.closestInStockNamed, stockNotShown: true } };
    const cl = gridResult.closestLetter;
    if (cl) gridResult = { ...gridResult, closestLetter: { ...cl, ...(cl.closestInStock ? { closestInStock: { ...cl.closestInStock, stockNotShown: true } } : {}), ...(cl.closestInStockNamed ? { closestInStockNamed: { ...cl.closestInStockNamed, stockNotShown: true } } : {}) } };
  }

  // Phase 458 (Phase 456's answer 4, and the brief's "anywhere else a closest size is
  // named"): a closest size is named only within two steps of hers (Phase 453's steps),
  // never past them (Lane Bryant's Cacique named 46C, seven bands from her 32DDD).
  gridResult = closestWithinTwoSteps(gridResult, response.grid || null);

  // Phase 458 (Phase 454's answer 4, Dan: "a Strong Match on a cup the brand doesn't
  // make isn't honest"): asked with no listing (the fit API, the MCP server, the
  // site's calculator, the app's My sizes), a size past the brand's own band or cup
  // range is "Not carried here", with the range and the closest size it makes.
  if (response.noListing === true && !(styleRule && styleRule.usesOwnSizingTable)) adjusted = brandLevelRange(adjusted, brandEntry, displayEntry);
  // Phase 521 (Fix E, F1.7): and a cup past the letters of a brand whose own letters differ, with
  // no ladder and no range on record (Marlies Dekkers), is "Not on their chart", never US letters.
  if (response.noListing === true) adjusted = brandLevelPastOwnLetters(adjusted, brandEntry, displayEntry);
  // Phase 521 (Fix E, F1.8): her own band below 28 at a brand whose range doesn't hold it.
  if (response.noListing === true) adjusted = brandLevelBelowFloor(adjusted, brandEntry);
  // Phase 459 (Dan's brief, item 1): and a letter style the brand's own letter chart doesn't
  // reach her in is said so, never shown as her band and cup size.
  if (response.noListing === true) adjusted = brandLevelLetterRange(adjusted, brandEntry, detectionMeta, brandBaseSize, displayEntry);

  return {
    product: response.product,
    adjusted,
    gridResult,
    gridSkippedReason,
    productUnavailable: response.productUnavailable,
    measurements,
    provenance: response.provenance,
    baseSize: brandBaseSize,
    stockStatus: response.stockStatus,
    alphaProjection,
    displayEntry,
    grids: { grid: response.grid || null, alphaGrid: response.alphaGrid || null, variantFeed: response.variantFeed || null, otherColours: response.otherColours || null },
    brandEntry,
    detectionMeta,
  };
}

/**
 * Phase 447 (Dan's brief, items 3 and 4): on a band/cup refusal ("Not available
 * here"), what the listing's own sizes say about her size and her sister sizes.
 *
 * `herNotMade` {from, to}: her size isn't among the sizes the listing makes, in
 * the colour on screen (its size list, sold-out sizes included, or the colour's
 * made pairs, Target's tree) or any other colour the page names stock for, so
 * the card says it isn't made here, never "isn't in stock" (which suggests it
 * may come back). Warner's Blissful Benefits at Amazon (B076GZ7L4W) comes in
 * 34B to 40D: a 32DDD isn't made there. Only where the page lists the sizes it
 * makes (a size list or a made list); a list of in-stock sizes alone can't say.
 *
 * `sisterSoldOut` {label, band, cup, relation, inThisColour}: her true sister
 * size one band away, made here (in this colour, where the made list is per
 * colour) and sold out, which the card says ("34DD, your sister size, is sold
 * out in this colour.") rather than a bare refusal.
 *
 * @returns {object|null} the grid result with either added, or null
 */
/**
 * Phase 458 (PHASE_NEXT_READERS_2.md item 2; Phase 454's answer 4): a brand-level
 * answer (no listing) for a size the brand doesn't make. Her band past the brand's
 * band_range is refused already (the style step's "Outside this brand's range");
 * her cup past its cup_range (in the brand's own letters, cupLadder.js; narrowed at
 * her band by cup_range_by_band) is refused the same way here. Each refusal carries
 * the brand's range and the closest size it makes, by Phase 453's steps (a band, its
 * cup moved the other way, is one; each cup of volume is one): one step, named to
 * lead, as the card leads with it; two, named with the warning; farther, none.
 * Only a band and cup answer is checked for her cup; letter answers are the letter
 * charts' (styleAdjustment.js).
 *
 * @returns {object} adjusted, unchanged or refused with matchDetail.brandRange
 */
/**
 * Phase 458: what a brand makes, as its record says, read through its own letters
 * (cupLadder.js): its band_range (every band where none is recorded), its cup_range
 * narrowed at a band by cup_range_by_band, and, for a brand whose own stores print
 * European sizes (457.7), only sizes those labels name. Null where its letters
 * can't be read.
 *
 * @returns {{holds:function, cupsAt:function, bands:number[], cupRange:(string[]|null), bandRange:(number[]|null), labelled:boolean, ownLabel:(function|null)}|null}
 */
/**
 * Phase 458: the cups a brand sells at one band, where its record narrows its cup_range
 * there (brands.json cup_range_by_band, Phase 394; crossRetailerRouting.js reads the same
 * field for routing), or null.
 */
function _daCupRangeAtBand(brandEntry, band) {
  const byBand = brandEntry && brandEntry.cup_range_by_band;
  if (!byBand || typeof byBand !== 'object' || Array.isArray(byBand)) return null;
  const key = String(band);
  return Object.prototype.hasOwnProperty.call(byBand, key) ? byBand[key] : null;
}

function _daBrandRange(brandEntry) {
  if (!brandEntry) return null;
  const { resolveCupLadder, toStandardCup, brandOwnEuropeanLabel: ownLabel, brandBandRangeInUs } = _daEngine();
  const cupRangeAtBand = _daCupRangeAtBand;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const ladder = resolveCupLadder(brandEntry);
  if (ladder.malformed) return null;
  // Phase 518 (the 1.1.0 audit, F1.1): a brand that declares its letters only in a display
  // vocabulary (`cup_display`, no `cup_ladder`: Knix) records its range in those letters, so its
  // "A" is read through them (Knix's A is our AA), as 458.3 says ("in its own letters").
  const { resolveCupDisplay, CUP_VOCABULARIES } = _daEngine();
  const display = !brandEntry.cup_ladder && typeof resolveCupDisplay === 'function' ? resolveCupDisplay(brandEntry) : null;
  const read = (letter) => {
    if (display) {
      const at = display.theirs.indexOf(letter);
      if (at !== -1 && K.CUP_LETTERS.includes(display.ours[at])) return K.CUP_LETTERS.indexOf(display.ours[at]);
    }
    const converted = toStandardCup(letter, ladder);
    if (converted.cup) return K.CUP_LETTERS.indexOf(converted.cup);
    if (converted.outOfRange === 'beyond') return K.CUP_LETTERS.length - 1;
    if (converted.outOfRange === 'below') return 0;
    // F1.3: a store whose ladder prints this project's letters with its slash labels
    // (`dual_label`) prints a plain letter its pairing doesn't reach as ours (Pour Moi's
    // US store: "I to M are this project's own letters on this store", its record).
    if (ladder.system === 'dual_label' && K.CUP_LETTERS.includes(letter)) return K.CUP_LETTERS.indexOf(letter);
    return null;
  };
  // F1.3: an end no ladder of the brand's reads (la Vie en Rose's "E", left unread on
  // purpose: open_question_e_cup) is read on every ladder this project records. No reading
  // is chosen: a cup past every reading is past the range whatever the letter means, so the
  // range a refusal reads ('wide') reaches the farthest reading; a size is said to be made
  // ('sure': My sizes' sister sizes, the closest size a refusal names) only inside every
  // reading. Read on none, the end is open both ways (every cup there is answered, as before).
  const unreadEnds = new Set();
  const bound = (letter, end, mode) => {
    const own = read(letter);
    if (own != null) return own;
    unreadEnds.add(letter);
    const readings = Object.values(CUP_VOCABULARIES || {})
      .map((v) => { const at = v.theirs.indexOf(letter); return at === -1 ? -1 : K.CUP_LETTERS.indexOf(v.ours[at]); })
      .filter((i) => i !== -1);
    if (!readings.length) return end === 'lo' ? 0 : K.CUP_LETTERS.length - 1;
    const outer = (end === 'lo') === (mode === 'wide');
    return outer ? Math.min(...readings) : Math.max(...readings);
  };
  const cupRange = Array.isArray(brandEntry.cup_range) && brandEntry.cup_range.length === 2 ? brandEntry.cup_range : null;
  // Phase 478 (Dan's brief, item 1): in US bands, a range in the brand's own numbers
  // (Naturana's 70 to 110) read through its own pairing (europeanBandLabels.js
  // brandBandRangeInUs()); it was skipped, so every band was sized as made there.
  const recordedRange = typeof brandBandRangeInUs === 'function' ? brandBandRangeInUs(brandEntry) : Array.isArray(brandEntry.band_range) && brandEntry.band_range.length === 2 && brandEntry.band_range.every((b) => typeof b === 'number' && b >= 24 && b <= 56) ? brandEntry.band_range : null;
  // Phase 478 (Dan's merge prompt: the sizes a brand sells decide its range): the bands its store
  // sells band/cup sizes on, where narrower than its band_range (Calvin Klein's 32 to 38, its
  // band_range 30 to 38 kept for its letter charts). Only band/cup sizes read this.
  const sold = Array.isArray(brandEntry.band_cup_sold_range) && brandEntry.band_cup_sold_range.length === 2 ? brandEntry.band_cup_sold_range : null;
  const bandRange = sold ? [Math.max(sold[0], recordedRange ? recordedRange[0] : sold[0]), Math.min(sold[1], recordedRange ? recordedRange[1] : sold[1])] : recordedRange;
  // The cups it makes at a band, as indexes on this project's ladder, or null where unread.
  const cupsAt = (band, mode = 'sure') => {
    if (!cupRange) return [0, K.CUP_LETTERS.length - 1];
    let lo = bound(cupRange[0], 'lo', mode);
    let hi = bound(cupRange[1], 'hi', mode);
    if (lo == null || hi == null) return null;
    const atBand = typeof cupRangeAtBand === 'function' ? cupRangeAtBand(brandEntry, band) : null;
    if (Array.isArray(atBand) && atBand.length === 2) {
      const blo = bound(atBand[0], 'lo', mode);
      const bhi = bound(atBand[1], 'hi', mode);
      if (blo == null || bhi == null) return null;
      lo = Math.max(lo, blo);
      hi = Math.min(hi, bhi);
    }
    return lo <= hi ? [lo, hi] : null;
  };
  const labelled = !!(brandEntry.band_labels && brandEntry.band_labels.printed_on_own_stores === true && typeof ownLabel === 'function');
  const bands = [];
  K.VALID_BANDS.forEach((b) => { if (!bandRange || (b >= bandRange[0] && b <= bandRange[1])) bands.push(b); });
  // Phase 521 (Fix E, the 1.1.0 audit's F3.6): cups a band doesn't sell inside its range
  // (`cup_gaps_by_band`, in the brand's own letters, read as the range's ends are: Cosabella's
  // band 30 sells no G), as indexes on this project's ladder.
  const gapsAt = (band) => {
    const gaps = brandEntry.cup_gaps_by_band && brandEntry.cup_gaps_by_band[String(band)];
    return Array.isArray(gaps) ? gaps.map((letter) => read(letter)).filter((i) => typeof i === 'number' && i >= 0) : [];
  };
  const holds = (size) => {
    if (!size || typeof size.band !== 'number' || !bands.includes(size.band)) return false;
    const at = K.CUP_LETTERS.indexOf(size.cup);
    const cups = cupsAt(size.band);
    if (at === -1 || !cups || at < cups[0] || at > cups[1]) return false;
    if (gapsAt(size.band).includes(at)) return false;
    return !labelled || !!ownLabel({ band: size.band, cup: size.cup }, brandEntry);
  };
  return { holds, cupsAt, gapsAt, bands, cupRange, bandRange, labelled, ownLabel: labelled ? ownLabel : null, unreadEnds };
}

/**
 * Phase 458: whether a brand makes a band and cup size, by its record (_daBrandRange()),
 * for an answer asked with no listing (My sizes' sister sizes). Null where its
 * letters can't be read.
 *
 * @param {object} brandEntry
 * @param {{band:number, cup:string}} size - in this project's letters
 * @returns {boolean|null}
 */
function brandMakesAtBrandLevel(brandEntry, size) {
  const range = _daBrandRange(brandEntry);
  return range ? range.holds(size) : null;
}

/**
 * Phase 521 (Fix E, the 1.1.0 audit's F1.7, the coordinator's decision under Dan's go-ahead of
 * 2026-11-24): never US letters at a brand whose own letters differ. Asked with no listing, a cup
 * past the brand's display letters, at a brand that declares no ladder (whose letters would give
 * the cup a name of its own, Brooks's GG) and no cup range (whose end would refuse it, Boux
 * Avenue's H), and whose last letter is not this project's (so its letters past it are not US
 * letters, as Knix's are past its H, 9.4.2), is "Not on their chart" with W2's line, "[Brand]'s
 * chart doesn't list your [34H]." (512.22). Marlies Dekkers: its letters stop at its F (our G); its
 * next, a bare G, is unread on purpose (its two charts disagree, and it sells neither reading), so
 * no letter of its own names our H, and "34H, Standard US sizes" was a US letter its chart gives to
 * a cup one larger.
 *
 * @returns {object} adjusted, or the refusal
 */
function brandLevelPastOwnLetters(adjusted, brandEntry, displayEntry) {
  if (!adjusted || !brandEntry || brandEntry.cup_ladder || Array.isArray(brandEntry.cup_range)) return adjusted;
  const answered = adjusted.band != null && !!adjusted.cup && !adjusted.outOfScope && !adjusted.brandChartGap
    && !['Outside this brand\'s range', 'Beyond supported sizes', 'Not sized like a bra', "Not on this brand's chart"].includes(adjusted.confidence);
  if (!answered) return adjusted;
  const { resolveCupDisplay } = _daEngine();
  const vocab = typeof resolveCupDisplay === 'function' ? resolveCupDisplay(displayEntry || brandEntry) : null;
  if (!vocab || !vocab.ours.length) return adjusted;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const last = vocab.ours.length - 1;
  if (vocab.theirs[last] === vocab.ours[last]) return adjusted;
  if (K.CUP_LETTERS.indexOf(adjusted.cup) <= K.CUP_LETTERS.indexOf(vocab.ours[last])) return adjusted;
  const brandName = brandEntry.display_name || 'This brand';
  const possessive = /['’]s$/i.test(brandName) ? brandName : `${brandName}'s`;
  const note = `${possessive} chart doesn't list your ${adjusted.label}.`;
  const factors = adjusted.confidenceFactors || {};
  return {
    label: adjusted.label,
    band: null,
    cup: null,
    brandChartGap: true,
    brandChartBetween: null,
    explanation: note,
    confidence: "Not on this brand's chart",
    confidenceFactors: {
      source: factors.source, ambiguous: factors.ambiguous, usesOwnSizingTable: false, styleKey: factors.styleKey, shiftMagnitude: 0,
      matchDetail: { type: 'brandChartGap', styleKey: factors.styleKey || null, baseLabel: adjusted.label, brandDisplayName: brandName, between: null, pastOwnLetters: { lastOwn: vocab.theirs[last], lastUs: vocab.ours[last] }, note },
    },
    fitInstructionNote: adjusted.fitInstructionNote || null,
  };
}

/**
 * Phase 521 (Fix E, the 1.1.0 audit's F1.8, the coordinator's decision under Dan's go-ahead of
 * 2026-11-24). Asked with no listing, below band 28 (3.2.6, Dan's decision 360) her own size is
 * still the one named, but at a brand whose own band range doesn't hold her band (no brand's on
 * record does; Victoria's Secret's starts at 28) it is answered as the card answers it on a listing:
 *   - band 26, whose 28 is her sister size one band up: Good Match at most (430.5, the sister rule);
 *     from band 24, whose 28 is two band sizes away, 453.1 as it stands (the card's rating);
 *   - not a size the brand makes (`belowFloorNotMade`: My sizes doesn't count it in "N of 184
 *     brands make your size");
 *   - its Why without "That's from [Brand]'s own chart." (Dan's answer, ANSWERS_521_WORDS.md line 5:
 *     "That comes from [Brand]'s own published sizing, not an estimate.", which E12 rewrote), and no
 *     reason beside the badge (badgeCopy.js ratingReasonKey()): the card's, "Your sister size, a close
 *     fit", is said of the 28 it shows, and none approved is true of her own size here.
 *
 * @returns {object} adjusted
 */
function brandLevelBelowFloor(adjusted, brandEntry) {
  const floor = adjusted && adjusted.belowBandFloor;
  if (!floor || !brandEntry || typeof floor.band !== 'number' || adjusted.band == null || !adjusted.cup) return adjusted;
  if (['Outside this brand\'s range', 'Beyond supported sizes', 'Not sized like a bra', "Not on this brand's chart"].includes(adjusted.confidence)) return adjusted;
  const range = _daBrandRange(brandEntry);
  const bandRange = range && range.bandRange;
  if (Array.isArray(bandRange) && floor.band >= bandRange[0] && floor.band <= bandRange[1]) return adjusted;
  const capped = floor.steps === 1 && ['Great match', 'Good match'].includes(adjusted.confidence);
  const factors = adjusted.confidenceFactors || {};
  return {
    ...adjusted,
    belowFloorNotMade: true,
    ...(capped ? { confidence: 'Likely fits', ratedBy: 'below band 28, the brand makes her sister size' } : {}),
    confidenceFactors: factors.matchDetail ? { ...factors, matchDetail: { ...factors.matchDetail, belowFloorNotMade: true } } : factors,
  };
}

function brandLevelRange(adjusted, brandEntry, displayEntry) {
  if (!adjusted || !brandEntry) return adjusted;
  const range0 = _daBrandRange(brandEntry);
  if (!range0) return adjusted;
  const { displaySizeLabel } = _daEngine();
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const { cupsAt, gapsAt, cupRange, bandRange, labelled, ownLabel, bands, unreadEnds } = range0;
  const cupRangeAtBand = _daCupRangeAtBand;
  const clamped = adjusted.confidence === "Outside this brand's range" && !!adjusted.bandClamped;
  const answered = adjusted.band != null && !!adjusted.cup && !adjusted.outOfScope && !adjusted.brandChartGap
    && adjusted.confidence !== "Outside this brand's range" && adjusted.confidence !== 'Beyond supported sizes' && adjusted.confidence !== 'Not sized like a bra';
  if (!clamped && !answered) return adjusted;
  // Below band 28 (Phase 360), the 28 she is sized at is the size a brand is asked for; her own
  // size is still the one named.
  const asked = adjusted.belowBandFloor && adjusted.belowBandFloor.sister ? adjusted.belowBandFloor.sister : adjusted;
  const own = { band: asked.band, cup: asked.cup, label: asked.label };
  const ownNamed = adjusted.label;
  if (typeof own.band !== 'number') return adjusted;
  const ownAt = K.CUP_LETTERS.indexOf(own.cup);
  if (ownAt === -1) return adjusted;
  // F1.3: past every reading of an unread end ('wide'); the sizes named as made, inside all of them.
  const herCups = cupsAt(own.band, 'wide');
  const cupPast = !clamped && !!cupRange && !!herCups && (ownAt < herCups[0] || ownAt > herCups[1]);
  // Phase 457.7's brands (Maison Lejaby, Livy), whose own stores print European sizes:
  // a size their own labels don't name (Livy prints no F, our DDD; neither pairs a 28
  // band) is not one the brand-level answer can name there.
  // Phase 478: a band inside its band_range that it sells no band/cup size on (Calvin Klein's 30).
  const bandPast = !clamped && !bands.includes(own.band);
  const labelPast = !clamped && !bandPast && !cupPast && labelled && !ownLabel({ band: own.band, cup: own.cup }, brandEntry);
  // Phase 521 (F3.6): a cup inside the range that her band doesn't sell.
  const cupGap = !clamped && !bandPast && !cupPast && !labelPast && gapsAt(own.band).includes(ownAt);
  if (!clamped && !bandPast && !cupPast && !labelPast && !cupGap) return adjusted;
  const ownVolume = ownAt + own.band / 2;
  // Fewest steps; then her cups' volume kept (a sister size); then the nearer band; then the larger.
  const better = (a, b) => {
    for (let i = 0; i < a.key.length; i += 1) if (a.key[i] !== b.key[i]) return a.key[i] < b.key[i];
    return false;
  };
  let best = null;
  for (const b of bands) {
    const cups = cupsAt(b);
    if (!cups) continue;
    for (let c = cups[0]; c <= cups[1]; c += 1) {
      if (labelled && !ownLabel({ band: b, cup: K.CUP_LETTERS[c] }, brandEntry)) continue;
      if (gapsAt(b).includes(c)) continue;
      const bandDiff = (b - own.band) / 2;
      const volumeDiff = (c + b / 2) - ownVolume;
      const steps = K.sizeSteps(bandDiff, volumeDiff);
      if (steps === 0) continue;
      const candidate = { key: [steps, volumeDiff === 0 ? 0 : 1, Math.abs(bandDiff), -bandDiff], band: b, cup: K.CUP_LETTERS[c], bandDiff, volumeDiff, steps };
      if (!best || better(candidate, best)) best = candidate;
    }
  }
  // A size as the brand prints it: its own European label (457.7), else its own cup letters.
  // Its own European label first, her US size beside it (457.7: "80D (US 36D)").
  const inLetters = (size) => (typeof displaySizeLabel === 'function' ? displaySizeLabel(size, displayEntry || null) : size.label);
  const shown = (size) => {
    const european = labelled ? ownLabel(size, brandEntry) : null;
    // Phase 478: her US size in US letters, never the brand's own (Naturana's E is our DD,
    // so its 70E is a US 32DD, not "US 32E"), as release/api/answers.js apiBrandOwnLabel() says it.
    return european ? `${european.label} (US ${size.label})` : inLetters(size);
  };
  const sisterAt = (band) => {
    const at = ownVolume - band / 2;
    return Number.isInteger(at) && K.CUP_LETTERS[at] ? { band, cup: K.CUP_LETTERS[at], label: `${band}${K.CUP_LETTERS[at]}` } : null;
  };
  const closest = best && best.steps <= 2 * K.MAX_LEAD_STEPS
    ? (() => {
      const size = { band: best.band, cup: best.cup, label: `${best.band}${best.cup}` };
      const sister = best.volumeDiff !== 0 && best.bandDiff !== 0 ? sisterAt(best.band) : null;
      return { ...size, shown: shown(size), bandDiff: best.bandDiff, volumeDiff: best.volumeDiff, steps: best.steps, leads: best.steps <= K.MAX_LEAD_STEPS, ...(sister ? { sisterShown: shown(sister) } : {}) };
    })()
    : null;
  const range = {
    bands: bandRange ? bandRange.slice() : null,
    cups: cupRange ? cupRange.slice() : null,
    cupsAtBand: (cupRange && typeof cupRangeAtBand === 'function' && Array.isArray(cupRangeAtBand(brandEntry, own.band))) ? cupRangeAtBand(brandEntry, own.band).slice() : null,
    // Phase 478: the band those cups were read at (her sister size's 28 below the ladder, not her 26).
    cupsBand: own.band,
    past: clamped ? 'band' : (bandPast ? 'bandSold' : (cupPast ? 'cup' : (cupGap ? 'cupGap' : 'label'))),
    // Phase 459 (Dan's answer 1 at the merge of Phase 458: ranges in her letters too): the end
    // of the cups she is past, and those cups in this project's (US) letters, so the "Why" says
    // both where the brand's own differ ("Hanro's cups stop at E, a US DD").
    // F1.3: an end no ladder of the brand's reads is given no US letter ("la Vie en Rose's cups
    // stop at E", never "a US DDD": what its E is stays open).
    ...(cupPast ? { cupSide: ownAt < herCups[0] ? 'below' : 'above', cupsUs: (() => {
      const ends = range0.cupRange && Array.isArray(cupRangeAtBand(brandEntry, own.band)) ? cupRangeAtBand(brandEntry, own.band) : cupRange;
      return [0, 1].map((i) => (ends && unreadEnds.has(ends[i]) ? ends[i] : K.CUP_LETTERS[herCups[i]]));
    })() } : {}),
    own: ownNamed,
    ownShown: inLetters(adjusted),
    system: labelled ? brandEntry.band_labels.system : null,
    closest,
  };
  const factors = adjusted.confidenceFactors || {};
  const matchDetail = factors.matchDetail || {};
  if (clamped) {
    return { ...adjusted, confidenceFactors: { ...factors, matchDetail: { ...matchDetail, brandRange: range } } };
  }
  return {
    label: adjusted.label,
    band: adjusted.band,
    cup: adjusted.cup,
    ...(adjusted.belowBandFloor ? { belowBandFloor: adjusted.belowBandFloor } : {}),
    confidence: "Outside this brand's range",
    confidenceFactors: {
      source: factors.source, ambiguous: factors.ambiguous, styleKey: factors.styleKey, usesOwnSizingTable: false, shiftMagnitude: 0,
      matchDetail: { type: 'brandCupRange', styleKey: factors.styleKey, baseLabel: ownNamed, brandDisplayName: (brandEntry && brandEntry.display_name) || null, brandRange: range },
    },
  };
}

/**
 * Phase 459 (Dan's brief, item 1: "a brand's letter styles give her letter ... where the
 * brand publishes no letter chart, say plainly that its letter is read on each listing"):
 * asked with no listing (the fit API, the MCP server, the site's calculator, My sizes), a
 * letter style whose brand letter chart (the one its letter listings use) has no letter for
 * her was shown as her band and cup size ("Bralette styles are sold in S/M/L, and no letter
 * clearly matches your size here, so this is your band and cup size, 32DDD."), a size those
 * styles aren't sold in. Past the chart's cups or bands it is a size the brand's letters
 * aren't made for, "Not carried here", as the card refuses it on a listing (Jockey's 32DDD,
 * Dan's answer 3 at the merge of Phase 458); inside them, with no cell for her and no pick
 * (458.1), "Not on their chart". A brand with no letter chart in use is left as it is: its
 * letter is read on each listing.
 *
 * @returns {object} adjusted, or the refusal
 */
function brandLevelLetterRange(adjusted, brandEntry, detectionMeta, baseSize, displayEntry) {
  if (!adjusted || adjusted.unresolvedAlphaSize !== true || !brandEntry) return adjusted;
  const factors = adjusted.confidenceFactors || {};
  const detail = factors.matchDetail || {};
  if (!['size not listed', 'band outside chart'].includes(detail.failureKind)) return adjusted;
  const table = detectionMeta && detectionMeta.brandAlphaTable;
  if (!table || !table.flat || Array.isArray(table.reverseProjectionVerifiedCups)) return adjusted;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const { displayCup } = _daEngine();
  const honest = (baseSize && baseSize.bandClamped && baseSize.honestBand != null)
    ? { band: baseSize.honestBand, cup: baseSize.honestCup, label: baseSize.honestLabel } : baseSize;
  const her = honest && honest.belowBandFloor && honest.belowBandFloor.sister ? honest.belowBandFloor.sister : honest;
  if (!her || typeof her.band !== 'number' || K.CUP_LETTERS.indexOf(her.cup) === -1) return adjusted;
  const cells = Object.keys(table.flat).map((key) => /^(\d+)([A-Z]+)$/.exec(key)).filter(Boolean)
    .map((m) => ({ band: Number(m[1]), cup: K.CUP_LETTERS.indexOf(m[2]) })).filter((c) => c.cup !== -1);
  if (!cells.length) return adjusted;
  const cupLo = Math.min(...cells.map((c) => c.cup));
  const cupHi = Math.max(...cells.map((c) => c.cup));
  const bandLo = Math.min(...cells.map((c) => c.band));
  const bandHi = Math.max(...cells.map((c) => c.band));
  const at = K.CUP_LETTERS.indexOf(her.cup);
  const cupPast = at < cupLo || at > cupHi;
  const bandPast = her.band < bandLo || her.band > bandHi;
  const cupsUs = [K.CUP_LETTERS[cupLo], K.CUP_LETTERS[cupHi]];
  const printed = displayEntry && displayEntry.cup_display && typeof displayCup === 'function' ? cupsUs.map((cup) => displayCup(cup, displayEntry)) : null;
  const letterRange = {
    past: cupPast && bandPast ? 'both' : (cupPast ? 'cup' : (bandPast ? 'band' : null)),
    cups: printed && printed.every(Boolean) ? printed : cupsUs.slice(),
    cupsUs,
    bands: [bandLo, bandHi],
    ...(cupPast ? { cupSide: at < cupLo ? 'below' : 'above' } : {}),
    ...(bandPast ? { bandSide: her.band < bandLo ? 'below' : 'above' } : {}),
  };
  return {
    ...adjusted,
    confidence: letterRange.past ? "Outside this brand's range" : "Not on this brand's chart",
    confidenceFactors: {
      ...factors,
      matchDetail: { type: 'brandLetterRange', styleKey: detail.styleKey || factors.styleKey || null, baseLabel: detail.baseLabel || adjusted.label, brandDisplayName: brandEntry.display_name || null, letterRange },
    },
  };
}

/**
 * Phase 543 (Dan, 2026-12-05): hands the brand list to sizingConstants.js registerBrandPossessives(), so a brand whose
 * record gives its own possessive ("No Boundaries'") is said so on every line built from this answer.
 *
 * @param {{brands?:object[]}|null} brandData
 */
function _daRegisterPossessives(brandData) {
  const brands = brandData && brandData.brands;
  if (!Array.isArray(brands)) return;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  if (K && typeof K.registerBrandPossessives === 'function') K.registerBrandPossessives(brands);
}

/**
 * Phase 458 (Dan's answer 4 at the merge of Phase 456, "a closest size on rows only within
 * two steps, else none", and PHASE_NEXT_READERS_2.md item 3, everywhere one is named): a
 * closest size more than two of Phase 453's steps from hers (a band, its cup moved the
 * other way, is one; each cup of volume is one; a letter is one) is not named. The
 * refusal stands, naming nothing.
 *
 * @param {object|null} gridResult
 * @returns {object|null}
 */
function closestWithinTwoSteps(gridResult, grid) {
  if (!gridResult || gridResult.status !== 'out-of-range') return gridResult;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const reach = 2 * K.MAX_LEAD_STEPS;
  const far = (n) => !!n && ((typeof n.bandDiff === 'number' && typeof n.volumeDiff === 'number' && K.sizeSteps(n.bandDiff, n.volumeDiff) > reach)
    || (typeof n.distance === 'number' && n.distance > reach));
  let g = gridResult;
  const drop = (label) => {
    if (g.closestInStockLabel && (label == null || g.closestInStockLabel === label)) {
      const { closestInStockLabel, closestInStockNamed, ...rest } = g;
      g = { ...rest, closestBeyondTwoSteps: closestInStockLabel };
    }
  };
  // Kept on the record, marked so nothing names it: the refusal's own reason ("This bra comes
  // in bands 34 to 50 ..., so your 30D isn't made here.") reads it.
  if (far(g.nearestBeyondReach) && !g.nearestBeyondReach.unnamed) {
    const near = g.nearestBeyondReach;
    // A size in stock within two steps, where the listing's own pairs say which are (the size
    // named was the cheapest by inches, Phase 349, which can be three cups off where a sister
    // two bands up is in stock): that one is named instead. Fewest steps, then her cups'
    // volume kept, then the nearer band, then the smaller.
    const within = withinTwoStepsInStock(near, grid);
    if (within) {
      g = { ...g, nearestBeyondReach: within, closestBeyondTwoSteps: near.label };
      if (g.closestInStockLabel === near.label) g = { ...g, closestInStockLabel: within.label, closestInStockNamed: { label: within.label, bandDiff: within.bandDiff, volumeDiff: within.volumeDiff, inches: within.inches } };
    } else {
      g = { ...g, nearestBeyondReach: { ...near, unnamed: true }, closestBeyondTwoSteps: near.label };
      drop(near.label);
    }
  }
  // Phase 543: past a letter chart's end, the chart's closest in stock is named however far (below).
  const chartClosestKept = (n) => !!(n && g.closestLetter && !g.closestLetter.fit && g.closestLetter.coverage && g.closestLetter.coverage.past
    && g.closestLetter.closestInStock && g.closestLetter.closestInStock.label === n.label);
  if (far(g.closestInStockNamed) && !chartClosestKept(g.closestInStockNamed)) drop(null);
  // Phase 543 (Dan's brief, 2026-12-05: "every refusal points her to the closest size in
  // stock"): past a letter chart's end (the brand's letter table, or the record answering this
  // bra, whose cells stop before her band or cup: `coverage.past`), the closest in stock is the
  // chart's cell nearest her by the engine's own distance among the letters in stock
  // (`closestInStock`, styleAdjustment.js, ranked by bandStepCost() as Phase 535 named Freya's
  // tops), named however far: Phase 458's two steps give way on this path alone. The letter in
  // stock that the refusal names is that one, so the tooltip and the visible line agree; one that
  // already names that size, within two steps, keeps its words. Where nothing is in stock there is
  // no such cell, and the refusal reads as before. A letter in one of the listing's fits (a fit
  // row: Kindred Bravely's "Regular (B-D)", Phase 426) is not this path: `closestInStock` reads
  // the listing's stock across its fits, and the fit's own naming ("S, Regular (B-D)", in stock
  // in that fit) already names a size in stock there (sizeReaders426.test.js, Dan's).
  const pastLetterChart = (l) => !!(l && !l.fit && l.coverage && l.coverage.past && l.closestInStock && l.closestInStock.label);
  if (pastLetterChart(g.closestLetter)) {
    const cl0 = g.closestLetter;
    const cis = cl0.closestInStock;
    const sameNamed = cl0.closestInStockNamed && cl0.closestInStockNamed.label === cis.label && !far(cl0.closestInStockNamed);
    if (!(cl0.inStock && cl0.label === cis.label) && !sameNamed) {
      const named = { label: cis.label, cell: cis.cell, bandDiff: cis.bandDiff, volumeDiff: cis.volumeDiff, inches: cis.inches, ...(cis.stockNotShown === true ? { stockNotShown: true } : {}) };
      g = { ...g, closestLetter: { ...cl0, closestInStockLabel: cis.label, closestInStockNamed: named } };
    }
  }
  const cl = g.closestLetter;
  if (cl && !pastLetterChart(cl) && (far(cl.closestInStockNamed) || far(cl.closestInStock))) {
    const { closestInStockNamed, closestInStock, closestInStockLabel, ...restLetter } = cl;
    // A letter named only as the closest in stock (Phase 380, Stage 4) is that size: none.
    g = { ...g, closestLetter: cl.namedOnly ? { ...restLetter, beyondTwoSteps: true } : restLetter };
    drop(null);
  }
  // The letter the listing sells nearest her, past two steps (the chart cell it comes from,
  // counted from her size, plus the letters between it and the one named): named nowhere
  // ("The closest size this listing sells is 2X" for a 38G three steps off). Its in-stock
  // neighbour goes with it.
  const letter = g.closestLetter;
  if (letter && letter.label && !letter.beyondTwoSteps) {
    const own = /^(\d{2})([A-Z]+)$/.exec(String(letter.own || (g.trueSize && g.trueSize.label) || ''));
    const cell = /^(\d{2})([A-Z]+)$/.exec(String(letter.cell || ''));
    const at = (cup) => K.CUP_LETTERS.indexOf(cup);
    if (own && cell && at(own[2]) !== -1 && at(cell[2]) !== -1) {
      const bandDiff = (Number(cell[1]) - Number(own[1])) / 2;
      const volumeDiff = bandDiff + (at(cell[2]) - at(own[2]));
      let steps = K.sizeSteps(bandDiff, volumeDiff) + (typeof letter.pickDistance === 'number' ? letter.pickDistance : 0);
      // Where the brand's chart gives the letter named a cell of its own nearer her (SO's SMALL
      // is its 32B, two steps from a 28D, where its XS cell 30B and one letter make three),
      // that cell's steps count.
      const own2 = letter.closestInStock;
      if (own2 && own2.label === letter.label && typeof own2.bandDiff === 'number' && typeof own2.volumeDiff === 'number') {
        steps = Math.min(steps, K.sizeSteps(own2.bandDiff, own2.volumeDiff));
      }
      if (steps > reach) {
        const { closestInStockNamed, closestInStock, closestInStockLabel, ...restLetter } = letter;
        // The size in stock nearest her on the brand's chart, within two steps, is named
        // alone ("Closest in stock: M, ..."), as a size named only for naming is.
        // Phase 543: past a letter chart's end, however far (pastLetterChart() above); the letter
        // named sold out past two steps is named nowhere, as before.
        const near = closestInStock && closestInStock.label && (pastLetterChart(letter) || !far(closestInStock)) ? closestInStock : null;
        g = near
          ? { ...g, closestLetter: { ...restLetter, label: near.label, inStock: true, namedOnly: true, closestInStockNamed: near }, closestBeyondTwoSteps: g.closestBeyondTwoSteps || letter.label }
          : { ...g, closestLetter: { ...restLetter, beyondTwoSteps: true }, closestBeyondTwoSteps: g.closestBeyondTwoSteps || letter.label };
        drop(null);
      }
    }
  }
  return g;
}

/**
 * Phase 458: the size in stock nearest hers within two steps, from a band and cup grid whose
 * in-stock pairs are read (availablePairs), or null. Its shape is nearestBeyondReach's.
 */
function withinTwoStepsInStock(near, grid) {
  if (!near || !near.targetLabel || !grid || !Array.isArray(grid.availablePairs) || !grid.availablePairs.length) return null;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const m = /^(\d{2})([A-Z]+)$/.exec(String(near.targetLabel));
  if (!m) return null;
  const band = Number(m[1]);
  const at = K.CUP_LETTERS.indexOf(m[2]);
  if (at === -1) return null;
  let best = null;
  for (const pair of grid.availablePairs) {
    const p = /^(\d{2})([A-Z]+)$/.exec(String(pair).replace(/\s+/g, '').toUpperCase());
    if (!p) continue;
    const pc = K.CUP_LETTERS.indexOf(p[2]);
    if (pc === -1) continue;
    const bandDiff = (Number(p[1]) - band) / 2;
    const cupDiff = pc - at;
    const volumeDiff = bandDiff + cupDiff;
    const steps = K.sizeSteps(bandDiff, volumeDiff);
    if (steps === 0 || steps > 2 * K.MAX_LEAD_STEPS) continue;
    const key = [steps, volumeDiff === 0 ? 0 : 1, Math.abs(bandDiff), Number(p[1]), pc];
    if (!best || key.some((v, i) => key.slice(0, i).every((w, j) => w === best.key[j]) && v < best.key[i])) {
      best = { key, label: `${p[1]}${p[2]}`, band: Number(p[1]), cup: p[2], bandDiff, volumeDiff, inches: _daEngine().bandStepCost(bandDiff, cupDiff) };
    }
  }
  if (!best) return null;
  const { key, ...size } = best;
  return { ...near, ...size, unnamed: undefined };
}

function withWhatTheListingMakes(adjusted, gridResult, response) {
  if (!adjusted || adjusted.band == null || !adjusted.cup || !gridResult || gridResult.status !== 'out-of-range') return null;
  if (gridResult.notMade || gridResult.notMadeByList || gridResult.rowsLeaveOut || gridResult.nothingInStock) return null;
  const grid = response && response.grid;
  if (!grid) return null;
  // Phase 480: a store that lists only the sizes it still has (TJ Maxx, Marshalls, Sierra) lists none of what
  // the bra is made in: her size missing from it is not here, never "isn't made".
  if (grid.listsOnlySizesLeft === true) return null;
  const her = (gridResult.trueSize && typeof gridResult.trueSize.band === 'number' && gridResult.trueSize.cup) ? gridResult.trueSize : adjusted;
  const key = `${her.band}${her.cup}`;
  const list = (l) => (Array.isArray(l) ? l : []);
  let fromRows = false;
  // The whole list of what the colour on screen is made in: the colour's made pairs
  // (Target's tree), else one size list naming every size, sold-out ones included.
  // Never split rows' pairs, which name only the cups drawn for the band chosen (the
  // states check found the range moving with the band: "36C to 44DD" in one state,
  // "36C to 44DDD" in the next).
  let madeList = list(grid.madeInColour).length ? list(grid.madeInColour)
    : (!grid.splitSelector && list(grid.offeredPairs).length ? list(grid.offeredPairs) : null);
  // Phase 456 (Phase 455's triage, T7): split rows whose band row (every band it
  // prints, sold out or not) or cup row (every cup, where it isn't the selected
  // band's own) leaves her size out say it isn't made, whatever its pairs' stock
  // (Bare Necessities' Glamorise 1255: bands 34 to 50, a 30D refused as "Not
  // available here", which says it may come back). Only that much: every band
  // the band row prints with every cup the cup row prints, for the sentence's
  // range and her sister sizes, and nothing where the rows include her.
  if (!madeList && grid.splitSelector === true && _daEngine().rowsLeaveOut(grid, her)) {
    const bands = list(grid.offeredBands).map(Number).filter((b) => !Number.isNaN(b));
    const cups = list(grid.offeredCups);
    // Dan's check at the merge (MERGE_456.md): only where the rows are the full list. Where the store's own list of
    // what it makes (its variant feed, or the listing's made sizes) names a band or cup the rows don't print, the
    // rows leave out what is sold out or made in another color (Montelle's: its band 28 and cups A to C, all sold
    // out), so a band missing from them says nothing of what is made, and her size stays "Not available here".
    const storeList = [...list(response.variantFeed && response.variantFeed.madePairs), ...list(response.listingMadeSizes)]
      .map((p) => /^(\d{2})([A-Z]+)$/.exec(String(p).replace(/\s+/g, '').toUpperCase())).filter(Boolean);
    const rowsDropSizes = storeList.some((m) => !bands.includes(Number(m[1])) || !cups.includes(m[2]));
    if (bands.length && cups.length && !rowsDropSizes && grid.cupRowFollowsBand !== true && grid.offeredCupsUnread !== true) {
      madeList = [];
      bands.forEach((b) => cups.forEach((c) => madeList.push(`${b}${c}`)));
      fromRows = true;
    }
  }
  if (!madeList) return null;
  const made = new Set(madeList);
  const otherColours = (response.otherColours && Array.isArray(response.otherColours.colours)) ? response.otherColours.colours : [];
  const elsewhere = otherColours.some((c) => c && list(c.pairs).includes(key));
  const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).CUP_LETTERS;
  const parse = (p) => { const m = /^(\d{2})([A-Z]+)$/.exec(String(p)); return m && ladder.includes(m[2]) ? { band: Number(m[1]), cup: m[2], label: m[0] } : null; };
  const out = { ...gridResult };
  let changed = false;
  if (!made.has(key) && !elsewhere) {
    const sizes = [...made].map(parse).filter(Boolean)
      .sort((a, b) => (a.band - b.band) || (ladder.indexOf(a.cup) - ladder.indexOf(b.cup)));
    if (sizes.length >= 2) {
      out.herNotMade = { from: sizes[0], to: sizes[sizes.length - 1] };
      // Phase 448 (Dan's answer 3 at the merge of Phase 447): what the range says in
      // words. Where every band is made in the same cups (a full grid), "34B to 40D"
      // is the listing; where its sizes skip around (Victoria's Secret's "36DDD to
      // 40C"), the range is its bands and its cups, each end as printed by the card.
      const bands = [...new Set(sizes.map((x) => x.band))];
      const cupsAt = (band) => sizes.filter((x) => x.band === band).map((x) => x.cup).join(',');
      const cupIdx = sizes.map((x) => ladder.indexOf(x.cup));
      out.herNotMade.bands = [Math.min(...bands), Math.max(...bands)];
      out.herNotMade.cups = [ladder[Math.min(...cupIdx)], ladder[Math.max(...cupIdx)]];
      // Rows (Phase 456) state no combination, so their range is said as bands and cups.
      out.herNotMade.fullGrid = !fromRows && bands.every((b) => cupsAt(b) === cupsAt(bands[0]));
      // Phase 448 (Dan's brief, item 5): where neither of her sister sizes one band away
      // is made either, the card says why her sister size doesn't help: the one inside
      // the listing's bands, the looser first ("Your sister size, 34DD, isn't made here
      // either."). Not where one is made (sold out, 447.7; in stock, it leads, 418.4).
      const atHer = ladder.indexOf(her.cup);
      const sisterPair = [{ band: her.band + 2, cup: ladder[atHer - 1] }, { band: her.band - 2, cup: ladder[atHer + 1] }]
        .filter((x) => x.cup && atHer > 0).map((x) => ({ ...x, label: `${x.band}${x.cup}` }));
      if (sisterPair.length && !sisterPair.some((x) => made.has(x.label))) {
        const inside = sisterPair.find((x) => x.band >= out.herNotMade.bands[0] && x.band <= out.herNotMade.bands[1]);
        out.herNotMade.sisterNotMade = inside || sisterPair[0];
      }
      changed = true;
    }
  }
  // Her true sister sizes one band away (the same cup volume): one band up and a
  // cup down, one band down and a cup up.
  const at = ladder.indexOf(her.cup);
  const sisters = [
    { band: her.band + 2, cup: ladder[at - 1], relation: 'sister-size-up' },
    { band: her.band - 2, cup: ladder[at + 1], relation: 'sister-size-down' },
  ].filter((s) => s.cup && at > 0);
  const soldHere = (k) => made.has(k) && !list(grid.availablePairs).includes(k) && !list(grid.backorderedPairs).includes(k);
  // Never from rows (Phase 456): they say which bands and cups exist, not which pairs are made.
  const sister = fromRows ? null : sisters.map((s) => ({ ...s, label: `${s.band}${s.cup}` })).find((s) => soldHere(s.label));
  if (sister) {
    const inStockIn = otherColours.filter((c) => c && typeof c.colour === 'string' && list(c.pairs).includes(sister.label)).map((c) => c.colour);
    out.sisterSoldOut = { ...sister, inThisColour: !!(grid.colourShown || (response.otherColours && response.otherColours.shown)), inStockIn };
    changed = true;
  }
  return changed ? out : null;
}

/**
 * Phase 447 (Dan's brief, item 2; recommended to Dan, his question 2): her own
 * band/cup size, made in the colour on screen and sold out in it, and in stock
 * in another colour of the same listing (the page's own data for each colour,
 * content.js payload.otherColours), is the size the card leads with. A size
 * beside it in stock in this colour (one cup smaller, her sister size) never
 * outranks it just because of the colour on screen; it is carried as
 * `inThisColour`, for the card's one line ("In this colour, 32E, one cup
 * smaller, is in stock."). Nordstrom's Norah in Ros-Rg at 32/38 led with 32E,
 * one cup smaller, while her 32F was in stock in nine other colours.
 *
 * Only where the page says so for each colour: her size listed in the colour on
 * screen and not in stock there (the listing's own size list, or the colours'
 * made pairs, Target's tree), not backordered, and named in stock in another
 * colour's own pairs. Anything else is returned unchanged (null).
 *
 * @returns {object|null} the grid result with her own size leading, or null
 */
function herSizeInAnotherColour(adjusted, gridResult, response) {
  if (!adjusted || adjusted.band == null || !adjusted.cup || !gridResult || !Array.isArray(gridResult.candidates)) return null;
  if (adjusted.outOfScope || adjusted.bandClamped || adjusted.beyondLadder || adjusted.beyondBandLadder) return null;
  const top = gridResult.candidates[0] || null;
  if (top && top.relation === 'exact') return null;
  if (!top && gridResult.status !== 'out-of-range') return null;
  const her = (gridResult.trueSize && typeof gridResult.trueSize.band === 'number' && gridResult.trueSize.cup) ? gridResult.trueSize : adjusted;
  const key = `${her.band}${her.cup}`;
  const grid = response && response.grid;
  if (!grid) return null;
  const has = (list) => Array.isArray(list) && list.includes(key);
  if (has(grid.backorderedPairs)) return null;
  const listedSoldOut = (!grid.splitSelector && has(grid.offeredPairs) && Array.isArray(grid.availablePairs) && !has(grid.availablePairs))
    || (has(grid.madeInColour) && has(grid.soldOutPairs));
  if (!listedSoldOut) return null;
  const others = response.otherColours && Array.isArray(response.otherColours.colours) ? response.otherColours.colours : [];
  const colours = others.filter((c) => c && typeof c.colour === 'string' && c.colour.trim() && has(c.pairs)).map((c) => c.colour);
  if (!colours.length) return null;
  const inThisColour = (top && gridResult.status !== 'out-of-range' && !gridResult.stockUnconfirmed) ? top : null;
  const { nearestBeyondReach, closestInStockNamed, closestInStockLabel, nothingInStock, nothingInStockFrom, notMade, ...rest } = gridResult;
  return {
    ...rest,
    status: 'exact',
    candidates: [
      { label: key, band: her.band, cup: her.cup, relation: 'exact', distance: 0, confidence: adjusted.confidence, note: '', soldOutInColour: true },
      ...gridResult.candidates.filter((c) => c && `${c.band}${c.cup}` !== key),
    ],
    herInAnotherColour: { colours, colourShown: (response.otherColours && response.otherColours.shown) || null, inThisColour },
  };
}

/**
 * Phase 433 (the final audit's S-9): a refusal past the listing's own chart
 * (styleAdjustment.js listingChartOutsideResult(), "Not on their chart") names
 * the chart's closest size by inches alone. Where the listing sells that size
 * and it is sold out, the refusal says so ("2X, sold out here") and names the
 * closest size in stock, by the listing's own order (closestInStockPlaced()),
 * as every refusal names the closest in stock. Wild Fable at Target
 * (target-94266410) at 44"/52": its 2X was named while only XXS and XS were in
 * stock. Unchanged where the size is in stock, isn't sold here, or the page
 * shows no stock.
 *
 * @param {object} adjusted - a brandChartGap result
 * @param {object|null} alphaGrid
 * @param {Function} placeClosest - alphaSizeAvailability.js closestInStockPlaced()
 * @returns {object}
 */
function withChartClosestStock(adjusted, alphaGrid, placeClosest) {
  const detail = adjusted && adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail;
  const outside = detail && detail.listingChartOutside;
  if (!outside || !outside.closest || !alphaGrid || alphaGrid.stockUnread === true || alphaGrid.stockNotShown === true) return adjusted;
  const offered = (alphaGrid.offeredLabels || []).map(String);
  const available = (alphaGrid.availableLabels || []).map(String);
  const same = (a, b) => String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
  const soldHere = offered.find((label) => same(label, outside.closest));
  if (!soldHere || !available.length || available.some((label) => same(label, outside.closest))) return adjusted;
  const placed = typeof placeClosest === 'function' ? placeClosest(offered, available, soldHere) : null;
  const inStock = placed && placed.label ? placed.label : null;
  const named = `Its closest size is ${outside.closest}, too far to recommend:`;
  const said = `Its closest size is ${outside.closest}, sold out here, and too far to recommend anyway:`;
  const closing = inStock ? ` Closest in stock: ${inStock}.` : '';
  const reword = (text) => (typeof text === 'string' && text.includes(named) ? text.replace(named, said).replace(/\.(\s*)$/, `.${closing}$1`) : text);
  const note = reword(detail.note);
  return {
    ...adjusted,
    explanation: typeof adjusted.explanation === 'string' && typeof detail.note === 'string' && adjusted.explanation.startsWith(detail.note)
      ? `${note}${adjusted.explanation.slice(detail.note.length)}` : reword(adjusted.explanation),
    confidenceFactors: {
      ...adjusted.confidenceFactors,
      matchDetail: { ...detail, note, listingChartOutside: { ...outside, soldOut: true, ...(inStock ? { closestInStock: inStock } : {}) } },
    },
  };
}

/**
 * Phase 380, Stage 4 (Dan's decision on scope section 6, item 2, option B, in
 * full): her own band/cup size, unmoved, is rated by what was confirmed, not by
 * how its style was read. No style moves her size (every cup shift is 0 since
 * Phase 57), so the style no longer moves its badge: her size found on the
 * listing and in stock, Strong Match; anything else, Possible Match. Only her
 * own size as the base math gave it: not a size a listing's own claim moved,
 * a clamp, the ladder's ends or a body below band 28, and not a verified brand
 * formula's Best Match (path 2, a formula checked against the brand's own
 * guidance, not style detection). A substitute's badge is then capped from
 * this one, as before (ratingForSizeShown()).
 *
 * @param {object} adjusted - the style step's result, after the pipeline's steps
 * @param {object|null} gridResult - the stock step's
 * @returns {object}
 */
function ratedByWhatWasConfirmed(adjusted, gridResult, facts) {
  if (!adjusted || adjusted.band == null || adjusted.outOfScope || adjusted.bandClamped || adjusted.beyondLadder
    || adjusted.beyondBandLadder || adjusted.belowBandFloor) return adjusted;
  const detail = (adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail) || null;
  const styled = detail && detail.type === 'cupShift';
  const unstyled = adjusted.confidence === 'No style detected';
  if (!styled && !unstyled) return adjusted;
  if (detail && (detail.verifiedFormula || detail.usedProductClaim || detail.bandAdjustmentApplied || detail.cupAdjustmentApplied)) return adjusted;
  const f = facts || {};
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  const confirmed = !!(gridResult && gridResult.status === 'exact' && top && top.relation === 'exact' && !gridResult.stockUnconfirmed && !gridResult.herInAnotherColour);
  // Phase 430 (the rating rework, Dan's decision 3 of 2026-10-12): stock no
  // longer lowers the rating of her own size, which is her own size whatever
  // the listing's stock says. Best Match is the full package: her own size
  // confirmed in stock on this listing. Strong Match: her own size with its
  // stock not confirmed, its label read from the listing (Phase 414's "on the
  // listing, stock not read") or not (no size list read, or two separate band
  // and cup rows, whose pairs aren't stated), the stock line saying so on its
  // own ("Stock not checked on this listing"). Her size sold out with a
  // substitute shown keeps today's handling: Good Match here (the old Possible
  // Match), and the substitute's own cap (ratingForSizeShown()).
  // Was (Phase 414, Dan's answer 5 at the merge of Phase 409): Strong Match read
  // and in stock or read with its stock not readable; Possible Match not read.
  const labelRead = confirmed || f.labelRead === true;
  const substituteShown = !!(top && top.relation && top.relation !== 'exact');
  let rated;
  if (confirmed) rated = { confidence: 'Great match', ratedBy: 'on the listing, in stock' };
  // Phase 447 (Dan's brief, item 2): her own size, sold out in the colour on
  // screen and in stock in another (herSizeInAnotherColour()): Strong Match.
  // Best Match is her size in stock in the colour she is looking at.
  else if (gridResult && gridResult.herInAnotherColour) rated = { confidence: 'Good match', ratedBy: 'in stock in another colour' };
  else if (labelRead) rated = { confidence: 'Good match', ratedBy: 'on the listing, stock not read' };
  else if (substituteShown || (gridResult && gridResult.status === 'out-of-range')) rated = { confidence: 'Likely fits', ratedBy: 'not confirmed in stock here' };
  // Phase 450 (Dan's brief, item 3): her band on the band row, another band
  // selected, so the cup row shown is that band's and can't say her size is
  // made (onSelectedBandRows()): Good Match, its reason saying which band to
  // pick, never "Your size, from your measurements" on rows that show sizes.
  else if (gridResult && gridResult.rowsOnOtherBand) rated = { confidence: 'Likely fits', ratedBy: 'her band not picked on the rows' };
  // Phase 433 (the final audit's S-3, Dan's decision 2026-10-13): her own size
  // with nothing of the listing's sizes read is Good Match, with its present
  // reason ("Your size, from your measurements"); Strong Match stays where the
  // listing's sizes were read and only stock wasn't (above, and her band and cup
  // found on two separate rows, top exact here). With no listing at all (My
  // sizes, the fit API), Phase 430's Strong Match stands (430.8).
  else if ((top && top.relation === 'exact') || f.onListingRows === true || f.noListing === true) rated = { confidence: 'Good match', ratedBy: 'her own size, stock not checked' };
  else rated = { confidence: 'Likely fits', ratedBy: 'her own size, stock not checked' };
  // Phase 430 (Dan's decision 5): with none of the listing's own sizes read (My
  // sizes and the fit API ask with no listing at all), her size is shown in the
  // brand's letters as its record gives them; where research left its ladder
  // unresolved (brands.json `cup_letters_unresolved`), past DD the letter may not
  // be the brand's, so her size there is Good Match, not Strong Match.
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const past = f.cupLettersUnresolved && f.cupLettersUnresolved.past;
  // Phase 433: and where nothing of a listing was read (Good Match now, S-3), the same reason, which says more.
  if (!labelRead && past && K.CUP_LETTERS.indexOf(adjusted.cup) > K.CUP_LETTERS.indexOf(past) && rated.ratedBy === 'her own size, stock not checked') {
    rated = { confidence: 'Likely fits', ratedBy: "the brand's cup letters unresolved", brandDisplayName: f.brandDisplayName || null };
  }
  // Best Match also needs a style that raises no doubt (Phase 414's conditions
  // for its broader Best Match, kept): a disputed style (Phase 414's rule A, Dan's
  // answer 1 at the merge of Phase 409: "This style fits differently by brand"),
  // a style read between two (one may be disputed), or her size read through an
  // option made for two cups ("36 B/C") is Strong Match at most.
  // A disputed style on a Strong Match keeps its own reason (Phase 414's rule A,
  // Dan's answer 1: "This style fits differently by brand", his Victoria's Secret
  // push-up), whatever else would also have kept it from Best Match.
  if (rated.confidence === 'Great match' || (rated.confidence === 'Good match' && (f.disputed === true || (detail && detail.verifiedFormulaDisputed)))) {
    if (detail && detail.verifiedFormulaDisputed) {
      rated = { confidence: 'Good match', ratedBy: 'a disputed style, at a brand whose sizing is verified' };
    } else if (f.disputed === true) {
      rated = { confidence: 'Good match', ratedBy: 'a disputed style' };
    } else if (BEST_NEEDS_PLAIN_STYLE && f.ambiguous === true) {
      rated = { confidence: 'Good match', ratedBy: 'a style read between two' };
    } else if (f.combinedCup === true) {
      rated = { confidence: 'Good match', ratedBy: 'an option made for two cups' };
    }
  }
  // Phase 414 (rule B): a lettering chosen by evidence, not by the listing's own
  // letters, keeps its cap at Possible Match after this re-rating (Phase 409
  // found the re-rating had lifted 24 such cards past styleAdjustment.js
  // withListingCupLetters()'s cap).
  const lettering = adjusted.confidenceFactors && adjusted.confidenceFactors.listingCupLetters;
  const letteringGuessed = !!(lettering && (lettering.decidedBy === 'evidence' || lettering.readThroughAdded));
  if (letteringGuessed && (rated.confidence === 'Great match' || rated.confidence === 'Good match')) {
    rated = { confidence: 'Likely fits', ratedBy: 'a lettering the listing does not state' };
  }
  return { ...adjusted, confidence: rated.confidence, ratedBy: rated.ratedBy, ...(rated.brandDisplayName !== undefined ? { ratedByBrand: rated.brandDisplayName } : {}) };
}

/**
 * Phase 414 (Dan's answer 6 at the merge of Phase 409) built a broader Best
 * Match: the brand's sizing confirmed, her size's label read, no style dispute.
 * Phase 430 (Dan's decision 3) replaced it: Best Match is her own size confirmed
 * in stock, at any brand, with the style conditions kept. A style read
 * ambiguously is not taken as free of dispute (BEST_NEEDS_PLAIN_STYLE): one of
 * the styles it was torn between may be disputed.
 */
const BEST_NEEDS_PLAIN_STYLE = true;

/**
 * Phase 430: her answer's stock confirmed on this listing, as the card's stock
 * line says "This size is in stock" for it (src/badgeCopy.js availabilityInfo()):
 * her own size, exact, in stock, its stock read.
 *
 * @returns {boolean}
 */
function herStockConfirmed(gridResult, response) {
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  if (!gridResult || gridResult.status !== 'exact' || !top || top.relation !== 'exact' || gridResult.stockUnconfirmed) return false;
  // Phase 447: her size in stock in another colour only is not in stock here.
  if (gridResult.herInAnotherColour) return false;
  const alpha = response && response.alphaGrid;
  return !(alpha && (alpha.stockUnread === true || alpha.stockNotShown === true) && top.label && !/\d/.test(String(top.label)));
}

/**
 * Phase 431 (Dan, 2026-10-13, at the merge of Phase 430): a brand letter chart
 * that passed the answer-key gate (styleAdjustment.js letterChartPassedGate()),
 * its letter for her confirmed in stock on this listing, is Best Match: her own
 * size from a confirmed source, confirmed in stock (decision 3). Not a two-size
 * cell or a size past the chart's edge (their own lower ratings), not where her
 * letter's stock wasn't confirmed (Strong Match, as the gate gave it), and
 * ratedByTheFullPackage() still caps it after.
 *
 * @returns {object} adjusted
 */
function ratedByAPassedLetterChart(adjusted, gridResult, response) {
  const detail = (adjusted && adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail) || {};
  if (!adjusted || adjusted.band != null || adjusted.confidence !== 'Good match') return adjusted;
  if (detail.type !== 'staticTable' || !detail.fromPublishedTable || !detail.gatePassed || detail.twoSizes || detail.pastChartEdge) return adjusted;
  // The stock step found the chart's letter itself in stock (an exact candidate), not a size beside it.
  if (!herStockConfirmed(gridResult, response)) return adjusted;
  return { ...adjusted, confidence: 'Great match', ratedBy: 'a brand chart that passed the answer-key gate, in stock' };
}

/**
 * Phase 430 (the rating rework; Dan's decisions 3 and 6 of 2026-10-12 and
 * 2026-10-13): the last word on the rating her answer carries, after every step
 * that sets it. Each rule only lowers it:
 *   - a listing whose own words contradict each other about her cup or her size
 *     rates no higher than Good Match, and its "Why" says so
 *     (listingContradiction());
 *   - a size that isn't exactly hers, or hers from a thinner source, is Good
 *     Match at most: the listing's chart or its listed options naming her sister
 *     size, not hers; her size moved by the listing's own notes ("runs small");
 *   - Best Match is the full package: her own size, from a confirmed source,
 *     confirmed in stock here (herStockConfirmed()). A Best Match whose stock
 *     wasn't confirmed is Strong Match, its stock line saying so on its own.
 * A substitute's own ceiling is applied on the card (ratingForSizeShown()).
 *
 * @returns {object} adjusted
 */
function ratedByTheFullPackage(adjusted, gridResult, response, ctx) {
  const RATING_LADDER_430 = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).RATING_LADDER;
  if (!adjusted || RATING_LADDER_430.indexOf(adjusted.confidence) === -1) return adjusted;
  const detail = (adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail) || {};
  let out = adjusted;
  const cap = (ceiling, ratedBy, extra) => {
    if (RATING_LADDER_430.indexOf(out.confidence) >= RATING_LADDER_430.indexOf(ceiling)) {
      out = extra ? { ...out, confidenceFactors: { ...(out.confidenceFactors || {}), ...extra } } : out;
      return;
    }
    out = { ...out, confidence: ceiling, ratedBy, ...(extra ? { confidenceFactors: { ...(out.confidenceFactors || {}), ...extra } } : {}) };
  };
  const contradiction = listingContradiction(adjusted, gridResult, response, ctx);
  if (contradiction) cap('Likely fits', 'the listing contradicts itself', { listingContradiction: contradiction });
  const sisterNamed = (detail.type === 'chartMatch' && detail.matchType === 'pair' && detail.pairMatchType === 'sister')
    || (detail.type === 'listedSize' && detail.relation && detail.relation !== 'exact');
  if (sisterNamed) cap('Likely fits', 'the listing names her sister size');
  if (detail.type === 'cupShift' && (detail.usedProductClaim || detail.bandAdjustmentApplied || detail.cupAdjustmentApplied)) {
    cap('Likely fits', "the listing's own notes moved her size");
  }
  if (out.confidence === 'Great match' && !herStockConfirmed(gridResult, response)) {
    out = { ...out, confidence: 'Good match', ratedBy: out.ratedBy || 'stock not confirmed' };
  }
  return out;
}

/**
 * Phase 482 (Dan's brief, docs/archive/PHASE_NEXT_BORROWED_PAIRINGS.md: confidence is
 * earned). Strong Match needs the brand's own sizing. Where a brand's record lists the
 * bands its own published chart pairs (brands.json band_labels.own_chart_bands: Maison
 * Lejaby's FR 80 to 100), her size shown in any other of its labels was paired from other
 * brands' charts or the project's own table (its FR 75 and 110 to 120, and 105): a
 * translation, so Good Match at most, as the fit API's translated sizes are. The label
 * shown is the one the listing prints for her size (the grid's printedLabels), or, asked
 * with no listing (My sizes, the fit API, the MCP server, the calculator), the brand's own
 * label, where its stores print one (europeanBandLabels.js brandOwnEuropeanLabel()). A
 * listing printing inch sizes for it (its Amazon listings) reads its own label: no cap. A
 * substitute leading has its own ceiling, Good Match at most, on the card
 * (sizeAvailability.js ratingForSizeShown()). Only lowers.
 *
 * @returns {object} adjusted
 */
const RATED_BY_THE_USUAL_CONVERSION = "the usual conversion, not the brand's own chart";

/**
 * Phase 543 (the coordinator's answer 1, 2026-12-06: "Its bra record was approved at Good Match at most, because there's
 * no second source yet, and that cap holds on every path, the band-and-cup tag rule included"): a brand record's own
 * ceiling (brands.json `rating_ceiling`, "Good Match": No Boundaries, Avia and Secret Treasures). Her size at that brand,
 * on a listing in band and cup or in letters, or asked with no listing (the calculator, My sizes, the fit API, the
 * scanner's tags), is Good Match at most. The answer's own reason stays (no new words); only the rating is lowered, and
 * `recordCeiling` marks why (ios/ratingCeiling543.test.js). Only lowers.
 *
 * @returns {object} adjusted
 */
function ratedByTheRecordsCeiling(adjusted, brandEntry) {
  if (!adjusted || !brandEntry || brandEntry.rating_ceiling !== 'Good Match') return adjusted;
  const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).RATING_LADDER;
  const rung = ladder.indexOf(adjusted.confidence);
  if (rung === -1 || rung >= ladder.indexOf('Likely fits')) return adjusted;
  return { ...adjusted, confidence: 'Likely fits', recordCeiling: 'Good Match' };
}
function ratedByTheBrandsOwnChart(adjusted, gridResult, response, brandEntry) {
  const declared = brandEntry && brandEntry.band_labels;
  if (!adjusted || !declared || !Array.isArray(declared.own_chart_bands) || adjusted.band == null || !adjusted.cup) return adjusted;
  const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).RATING_LADDER;
  const rung = ladder.indexOf(adjusted.confidence);
  if (rung === -1 || rung >= ladder.indexOf('Likely fits')) return adjusted;
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  if (top && top.relation && top.relation !== 'exact') return adjusted;
  const { brandOwnEuropeanLabel: ownLabel, brandLabelFromOwnChart: fromOwnChart } = _daEngine();
  if (typeof fromOwnChart !== 'function') return adjusted;
  const key = `${adjusted.band}${adjusted.cup}`;
  const printed = response && response.grid && response.grid.printedLabels;
  let label = printed && Object.prototype.hasOwnProperty.call(printed, key) ? printed[key] : null;
  if (!label && response && response.noListing === true && typeof ownLabel === 'function') {
    const own = ownLabel({ band: adjusted.band, cup: adjusted.cup }, brandEntry);
    label = own ? own.label : null;
  }
  if (!label || fromOwnChart(label, brandEntry) !== false) return adjusted;
  return { ...adjusted, confidence: 'Likely fits', ratedBy: RATED_BY_THE_USUAL_CONVERSION, ratedByBrand: brandEntry.display_name || null, ratedBySystem: declared.system || null };
}

/**
 * Phase 496 (Dan's brief, docs/archive/FIX_RECORDS_1_0_9.md, section 2; his answer 4 at the
 * Phase 482 merge): the cup side of ratedByTheBrandsOwnChart(). Where a brand's record lists
 * the cup letters its own published chart pairs (brands.json cup_display.own_chart_cups: Boux
 * Avenue's A to DD, Lise Charmel's A to G), her size shown in any other of its letters (Boux's
 * E to H, Lise Charmel's H) came from a shared chart, the usual UK conversion or a letter read
 * by position: a translation, so Good Match at most, with the same reason, naming the system
 * where the record does (cup_display.shared_chart_system). The letter is the one the card and
 * the fit API show (cupDisplay.js displayCup()). Her own size only (a substitute has its own
 * ceiling); only lowers.
 *
 * @returns {object} adjusted
 */
function ratedByTheBrandsOwnCups(adjusted, gridResult, response, brandEntry) {
  const declared = brandEntry && brandEntry.cup_display;
  if (!adjusted || !declared || !Array.isArray(declared.own_chart_cups) || adjusted.band == null || !adjusted.cup) return adjusted;
  const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).RATING_LADDER;
  const rung = ladder.indexOf(adjusted.confidence);
  if (rung === -1 || rung >= ladder.indexOf('Likely fits')) return adjusted;
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  if (top && top.relation && top.relation !== 'exact') return adjusted;
  const { displayCup } = _daEngine();
  if (typeof displayCup !== 'function') return adjusted;
  const shown = displayCup(adjusted.cup, brandEntry);
  // Phase 518 (the 1.1.0 audit, F1.2): a cup past the brand's display letters (shown in this
  // project's letters, 9.4.2: Boux Avenue's 30L, Lise Charmel's 34I, our AA where its letters start
  // at A) is no more its own chart's than the letters it does name: Good Match at most too.
  if (shown && declared.own_chart_cups.includes(shown)) return adjusted;
  return { ...adjusted, confidence: 'Likely fits', ratedBy: RATED_BY_THE_USUAL_CONVERSION, ratedByBrand: brandEntry.display_name || null, ratedBySystem: declared.shared_chart_system || null, ratedByCup: true };
}

/**
 * Phase 430 (Dan's decision 6, 2026-10-13, from the merge of Phase 427): where
 * one of the listing's own sources overrides another that disagrees with it
 * about her cup or her size, the answer rests on one and the listing's other
 * words contradict it, so the card is Good Match at most and its "Why" says so.
 * CRZ YOGA's bra at Amazon (amazon-B0B3CP6VY9) says "A-D Cups", and its own
 * chart, which Phase 427 lets win (the more specific source), places a 26G in
 * XS. Each path here is one where the code prefers a source without comparing
 * the two (PHASE430_RATING_REWORK_FINDINGS.md lists every one, and the ones not
 * capped, with the reason):
 *   1. the listing's chart placed her, its title or description leaving her cup
 *      out (Phase 427 skips the cup group for a chart's answer);
 *   2. her option prints cups holding hers ("Medium C/D", a fit, listed sizes),
 *      its title's cup group leaving her cup out (the options "say more");
 *   3. the title's cup group holds her cup, the description's range leaves it
 *      out (the title is read first and the description never);
 *   4. a brand's own size chart on a listing sold by band alone, its description
 *      leaving her cup out (Phase 383 skips the band-only check for it);
 *   5. her own band/cup size sold on the listing, its title or description
 *      leaving her cup out (no cup-group check on a band/cup listing);
 *   6. two of the listing's own charts (the store's and the page's), or its
 *      chart and its listed sizes, placing her in different sizes (the first
 *      one read wins, content.js choosePageSizeChart(); listed sizes replace
 *      the chart's answer).
 * Null where nothing contradicts, or where no size is shown.
 *
 * @returns {{kind:string, other:string, from?:string, to?:string, sizes?:string[]}|null}
 */
function listingContradiction(adjusted, gridResult, response, ctx) {
  if (!adjusted || !response || !response.product || (gridResult && gridResult.status === 'out-of-range')) return null;
  const c = ctx || {};
  const detail = (adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail) || {};
  const engine = _daEngine();
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const product = response.product;
  const alpha = response.alphaGrid || null;
  const letterAnswer = adjusted.band == null;
  const her = letterAnswer ? ownCupForLetterRange(c.baseSize) : (adjusted.cup ? { cup: adjusted.cup, label: adjusted.label } : null);
  if (!her || !K.CUP_LETTERS.includes(her.cup)) return null;
  const titleRange = typeof engine.readTitleCupRange === 'function'
    ? (engine.readTitleCupRange(product.name || '') || (alpha ? engine.readTitleCupRange(alpha.productHeading || '') : null)) : null;
  const textRange = typeof engine.readListingCupRange === 'function' ? engine.readListingCupRange(product.fullText || '', { listingWide: true }) : null;
  const leavesOut = (range) => !!(range && Array.isArray(range.cups) && !range.cups.includes(her.cup));
  const said = (kind, other, range) => ({ kind, other, ...(range ? { from: range.from, to: range.to } : {}) });
  // 1. The listing's chart placed her.
  if (detail.type === 'chartMatch') {
    if (leavesOut(titleRange)) return said('chart', 'title', titleRange);
    if (leavesOut(textRange)) return said('chart', 'description', textRange);
  }
  // 2. Her option names cups holding hers.
  const optionHoldsHer = (detail.letterCupRange && detail.letterCupRange.fits === true)
    || (detail.fitOption && detail.fitOption.fits === true)
    || (detail.type === 'listedSize' && detail.relation === 'exact');
  if (optionHoldsHer && leavesOut(titleRange)) return said('options', 'title', titleRange);
  // 3. The title's cup group holds her cup; the description's range doesn't.
  if (letterAnswer && titleRange && !leavesOut(titleRange) && leavesOut(textRange)) return said('title', 'description', textRange);
  // 4. A brand's own size chart on a listing sold by band alone.
  if (detail.type === 'staticTable' && detail.listingBrandSizeChart && typeof engine.readListingCupRange === 'function') {
    const range = engine.readListingCupRange(product.fullText || '');
    if (leavesOut(range)) return said('chart', 'description', range);
  }
  // 5. Her own band/cup size sold on the listing.
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  if (!letterAnswer && top && top.relation === 'exact' && detail.type !== 'bandOnly') {
    if (leavesOut(titleRange)) return said('sizes', 'title', titleRange);
    if (leavesOut(textRange)) return said('sizes', 'description', textRange);
  }
  // 6. Two of the listing's own sources placing her in different sizes.
  if (letterAnswer && c.measurements && typeof engine.matchMeasurementsToChart === 'function' && typeof engine.chartMeasurementsFor === 'function') {
    const letterOf = (label) => {
      const read = typeof engine.readSizeLabel === 'function' ? engine.readSizeLabel(String(label || '')) : null;
      return read && read.system === 'letter' && read.letter ? read.letter : String(label || '').trim().toUpperCase();
    };
    const placed = (buckets, ownSizeListed) => {
      const usable = typeof engine.usableListingChart === 'function' ? engine.usableListingChart(buckets || null) : null;
      if (!usable) return null;
      const m = engine.matchMeasurementsToChart(engine.chartMeasurementsFor(c.baseSize, { rawMeasurements: c.measurements }), usable);
      if (ownSizeListed && !(m && m.matchType === 'pair' && m.pairMatchType === 'exact')) return null;
      return m && m.matched && m.bucket && m.bucket.label && !m.ambiguous ? m.bucket.label : null;
    };
    if (detail.type === 'chartMatch' && response.listingChart && response.pageListingChartFallback) {
      const a = placed(response.listingChart);
      const b = placed(response.pageListingChartFallback);
      if (a && b && letterOf(a) !== letterOf(b)) return { kind: 'chart', other: 'chart', sizes: [a, b] };
    }
    if (detail.type === 'listedSize' && detail.relation === 'exact') {
      const chart = placed(response.listingChart || response.pageListingChartFallback || null);
      if (chart && adjusted.label && letterOf(chart) !== letterOf(adjusted.label)) return { kind: 'listed', other: 'chart', sizes: [adjusted.label, chart] };
    }
    // Phase 431: the four paths Phase 430 couldn't cap, the losing source now
    // carried to here (content.js choosePageSizeChart(), listingSizeChart.js
    // chooseListingChart()) so the disagreement is seen.
    //   7. the chart tied to this listing over another of its charts that
    //      disagrees (Amazon's popover over a page table, Target's fragment);
    //   8. a chart's measurement columns over the band/cup sizes the same chart
    //      lists for each size (Avidlove's "Bust | Cup");
    //   9. the page's configured band/cup-to-letter table over its translation
    //      chart (a Tier 1 or 2 table keeps priority, Phase 382);
    if (detail.type === 'chartMatch' && adjusted.label) {
      for (const other of (response.pageListingChartOverruled || [])) {
        const b = placed(other);
        if (b && letterOf(b) !== letterOf(adjusted.label)) return { kind: 'chart', other: 'chart', sizes: [adjusted.label, b] };
      }
      // Her own size listed (a sister size listed places nobody against a measurement).
      const byLists = placed(response.pageListingChartAlsoLists || null, true);
      if (byLists && letterOf(byLists) !== letterOf(adjusted.label)) return { kind: 'chart', other: 'lists', sizes: [adjusted.label, byLists] };
    }
    if (detail.type === 'staticTable' && !detail.fromPublishedTable && adjusted.label && response.pageListingChartSetAside) {
      const b = placed(response.pageListingChartSetAside);
      if (b && letterOf(b) !== letterOf(adjusted.label)) return { kind: 'chart', other: 'chart', sizes: [adjusted.label, b] };
    }
  }
  //   10. her letter's printed cups ("Medium B/C") hold her cup, and the
  //      listing's fit options, read beside them and not used, name cups none
  //      of which holds hers (content.js `fitOptionsBesideLetterCups`).
  const fits = alpha && alpha.fitOptionsBesideLetterCups;
  if (letterAnswer && detail.letterCupRange && detail.letterCupRange.fits === true && Array.isArray(fits) && fits.length) {
    const holds = (cups) => K.CUP_LETTERS.indexOf(her.cup) >= K.CUP_LETTERS.indexOf(cups[0]) && K.CUP_LETTERS.indexOf(her.cup) <= K.CUP_LETTERS.indexOf(cups[cups.length - 1]);
    if (!fits.some((o) => Array.isArray(o.cups) && o.cups.length && holds(o.cups))) {
      return { kind: 'options', other: 'fit', fits: fits.map((o) => o.label) };
    }
  }
  return null;
}

/**
 * Phase 414: her own band and cup as the base math gave them (a clamped
 * brand size's honest one; below band 28, her own band's), for checking her
 * cup against a letter option's cups.
 *
 * @returns {{cup:string, label:string}|null}
 */
function ownCupForLetterRange(baseSize) {
  if (!baseSize || baseSize.beyondLadder || baseSize.beyondBandLadder) return null;
  if (baseSize.bandClamped && baseSize.honestCup) return { cup: baseSize.honestCup, label: baseSize.honestLabel };
  return baseSize.cup ? { cup: baseSize.cup, label: baseSize.label } : null;
}

/**
 * Phase 427 (Dan, 2026-10-12): the cups a letter listing's own title or words
 * give for every size it sells, or null: the title's cup group first
 * ("Invisiwear Uplift Bra *B/C Cup"; sizeAvailability.js readTitleCupRange()),
 * else one range its description gives for the whole listing ("Fits A-C cups";
 * readListingCupRange(), listingWide). Never where its options name their own
 * cups (a letter's printed cups, a fit, listed sizes), which say more.
 *
 * @returns {{from:string, to:string, cups:string[], source:string}|null}
 */
function listingWideCupRange(response, listedUnread) {
  const grid = response && response.alphaGrid;
  // Phase 433 (S-6): listed sizes no reading reads say nothing about her cup (listedSizesUnread()).
  if (!grid || grid.letterCupRanges || grid.fitRow || grid.listingFit || (grid.listedSizes && listedUnread !== true)) return null;
  const { readTitleCupRange, readListingCupRange } = _daEngine();
  const product = response.product || {};
  // The product's name, else the heading the page prints it in (content.js productHeading: a page whose
  // name comes from its document title, Cake Maternity's phone page, prints its cups in that heading).
  const title = typeof readTitleCupRange === 'function' ? (readTitleCupRange(product.name || '') || readTitleCupRange(grid.productHeading || '')) : null;
  if (title) return { ...title, source: 'title' };
  const text = typeof readListingCupRange === 'function' ? readListingCupRange(product.fullText || '', { listingWide: true }) : null;
  return text ? { ...text, source: 'text' } : null;
}

/**
 * Phase 427 (Dan's rule, 2026-10-12): on a listing printing each letter with
 * the cups it is made for ("Medium B/C"; content.js letterCupRanges), the
 * options against a cup at a letter: the option one letter from it at most
 * (the reach a letter substitute has, MAX_ALPHA_SUBSTITUTION_DISTANCE) whose
 * cups hold that cup (`holder`, nearest first, a tie to the larger letter as
 * closestInStockPlaced() breaks one), and the option to name as the closest:
 * the holder where it is in stock, else the option in stock nearest the cup
 * within that reach, then nearest the letter, else the in-stock option nearest
 * the letter. `excludes`: the letter's own cups are read and leave the cup out.
 * Null where the letter has no readable cups.
 *
 * @param {Object<string, [string, string]>} cupRanges
 * @param {string} cup - this project's letter
 * @param {string} letter - the letter the cup is checked at
 * @param {object} alphaGrid
 * @returns {{excludes:boolean, from:string, to:string, holder:object|null, closest:object|null}|null}
 */
function letterCupRangeOptions(cupRanges, cup, letter, alphaGrid) {
  if (!cupRanges || !Object.prototype.hasOwnProperty.call(cupRanges, letter)) return null;
  const K = _daNode ? require('./sizingConstants') : SIZING_CONSTANTS;
  const { letterPlace } = _daEngine();
  const at = (c) => K.CUP_LETTERS.indexOf(String(c || '').toUpperCase());
  const readRange = (r) => Array.isArray(r) && r.length === 2 && at(r[0]) !== -1 && at(r[1]) !== -1;
  const [from, to] = cupRanges[letter];
  if (!readRange([from, to]) || at(cup) === -1) return null;
  const place = letterPlace(letter, alphaGrid);
  const available = (alphaGrid && alphaGrid.availableLabels) || [];
  const options = Object.keys(cupRanges).filter((label) => readRange(cupRanges[label])).map((label) => {
    const [lo, hi] = cupRanges[label];
    const there = letterPlace(label, alphaGrid);
    return {
      label,
      cups: [lo, hi],
      at: there ? there.at : 0,
      steps: place && there && there.order === place.order ? Math.abs(there.at - place.at) : Infinity,
      cupGap: at(cup) < at(lo) ? at(lo) - at(cup) : Math.max(0, at(cup) - at(hi)),
      inStock: available.includes(label),
    };
  });
  const reach = K.MAX_ALPHA_SUBSTITUTION_DISTANCE;
  const inReach = (o) => o.steps <= reach;
  const byLetter = (a, b) => (a.steps - b.steps) || (b.at - a.at);
  const holder = options.filter((o) => o.cupGap === 0 && o.label !== letter && inReach(o)).sort(byLetter)[0] || null;
  const closest = holder && holder.inStock ? holder
    : options.filter((o) => o.inStock).sort((a, b) => (Number(!inReach(a)) - Number(!inReach(b)))
      || (inReach(a) ? (a.cupGap - b.cupGap) || byLetter(a, b) : byLetter(a, b) || (a.cupGap - b.cupGap)))[0] || null;
  const own = options.find((o) => o.label === letter);
  return { excludes: !!own && own.cupGap > 0, from, to, holder, closest, direction: holder && place ? (holder.at > place.at ? 'larger' : 'smaller') : null };
}

/**
 * Phase 414 (Dan's answer 5): her own size's label read from the listing with
 * its stock not readable: her exact band and cup among the sizes the listing's
 * own whole-size options print (sizeDataExtractor.js offeredPairs), where their
 * stock didn't come through (no-grid-data on a grid of whole sizes), or a size
 * found on chips whose stock the page doesn't show (stockUnconfirmed, Target).
 * Never from two separate band and cup rows, whose combinations aren't stated.
 *
 * @returns {boolean}
 */
function herLabelRead(adjusted, gridResult, grid, gridSkippedReason) {
  if (!adjusted || adjusted.band == null || !adjusted.cup || !grid) return false;
  const pair = `${adjusted.band}${adjusted.cup}`;
  // The pair itself stated by the listing: among the pairs it has, or among the
  // ones it prints. A band row and a cup row alone (Victoria's Secret's rows
  // with no list read, Phase 389) state no pair, though the stock step finds
  // her band and her cup on them.
  const stated = (Array.isArray(grid.availablePairs) && grid.availablePairs.includes(pair))
    || (Array.isArray(grid.offeredPairs) && grid.offeredPairs.includes(pair));
  if (!stated || grid.splitSelector === true && !(Array.isArray(grid.availablePairs) && grid.availablePairs.includes(pair))) return false;
  const top = gridResult && gridResult.candidates && gridResult.candidates[0];
  if (gridResult && gridResult.status === 'exact' && top && top.relation === 'exact') return true;
  return gridSkippedReason === 'no-grid-data' && !gridResult;
}

/**
 * Phase 433 (the final audit's S-3): her band among the listing's band sizes and
 * her cup among its cups, as read from its own rows (two separate band and cup
 * rows, whose pairs aren't stated, or a list whose stock didn't come through):
 * the listing's sizes were read and only stock wasn't, so her own size stays
 * Strong Match.
 *
 * @returns {boolean}
 */
function herBandAndCupOnRows(adjusted, grid) {
  if (!adjusted || adjusted.band == null || !adjusted.cup || !grid) return false;
  const bands = [].concat(grid.offeredBands || [], grid.availableBands || []).map(Number);
  const cups = [].concat(grid.offeredCups || [], grid.availableCups || []).map(String);
  return bands.includes(Number(adjusted.band)) && cups.includes(String(adjusted.cup));
}

/**
 * Phase 414 (Phase 409's fix 7): her size read through an option made for two
 * cups ("36 B/C"; sizeDataExtractor.js combinedCupPairs). Strong Match at
 * most: the option is made for her cup and the one beside it.
 */
function herPairFromCombinedCup(adjusted, grid) {
  if (!adjusted || adjusted.band == null || !grid || !grid.combinedCupPairs) return false;
  return Object.prototype.hasOwnProperty.call(grid.combinedCupPairs, `${adjusted.band}${adjusted.cup}`);
}

/**
 * Phase 382 (K12): her letter sold in two overlapping options (S/M and M/L),
 * both in stock, the larger shown: rated one rung below her own rating (rule
 * 7.3.3, Phase 371 Part 2.3), which reached the badge only with no style
 * detected, and since Phase 380 never. Every other answer is unchanged.
 *
 * @param {object} adjusted
 * @param {object|null} gridResult
 * @returns {object}
 */
function ratedByOverlappingPairs(adjusted, gridResult) {
  if (!adjusted || !gridResult || gridResult.status !== 'exact' || !gridResult.bothInStock) return adjusted;
  const ladder = (_daNode ? require('./sizingConstants') : SIZING_CONSTANTS).RATING_LADDER;
  const rung = ladder.indexOf(adjusted.confidence);
  if (rung === -1) return adjusted;
  return { ...adjusted, confidence: ladder[Math.min(rung + 1, ladder.length - 1)], ratedBy: 'her letter is in two overlapping options, both in stock' };
}

if (_daNode) {
  module.exports = { decideAnswer, brandMakesAtBrandLevel, sizeAtOwnBandBelowFloor, ratedByWhatWasConfirmed, ratedByAPassedLetterChart, ratedByTheFullPackage, listingContradiction, herStockConfirmed, herSizeInAnotherColour, withWhatTheListingMakes, gridSaysNotMade };
}
