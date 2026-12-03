/**
 * Phase 386: the fit API's answers (release/api/http.js serves them over HTTP
 * and as MCP tools).
 *
 * Nothing here sizes anyone. release/api-build.js bundles the engine files the
 * calculator page bundles (Phase 385, release/calculator-build.js), then the
 * calculator's own answers (release/calculator/answers.js), then this file, so
 * the names below are the engine's globals and the calculator's calc*()
 * functions. This file only asks them and arranges what they say, adding to
 * every size the engine's own rating, the badge the card shows for it
 * (src/badgeCopy.js styleFitBadgeText()) and the card's own "Why" sentence
 * (styleFitExplanation(), as popup.js composes it).
 *
 * One table is built ahead of time, from the engine: each brand's band and cup
 * label for every one of Measured's base sizes (MEASURED_API_DATA.labels,
 * release/api-build.js labelTable()). It is what reads a size label back to a
 * base size for apiTranslate(), and release/api.test.js proves it equals the
 * engine, size by size, and that a brand's label is the same for every body
 * Measured sizes the same.
 *
 * Internal names carry `api` because the bundle shares one scope.
 */

// Phase 477: 1.1.0. Translate answers gain to.closest_made, and their reasons are in a
// size's words (apiReasonFromASize()); nothing was renamed or removed.
// Phase 493: 1.2.0. Translate also starts from her size in standard US or UK letters
// (from_system, beside from_brand; from.system in the answer); nothing renamed or removed.
const API_VERSION = '1.2.0';

// The engine's non-ratings that give no size: the calculator's three brand
// refusals, and a body past the ends of the ladders or a garment not sized like
// a bra (src/badgeCopy.js styleFitBadgeText()).
const API_REFUSALS = [...CALC_REFUSALS, 'Beyond supported sizes', 'Not sized like a bra'];

// A size read from another brand's label tells Measured her size bucket, not
// her body, so a translated size is rated no higher than this, the engine's own
// cap (src/sizeAvailability.js capRating()). Recorded for Dan in scope section 6.
const API_TRANSLATION_CEILING = 'Likely fits';

/**
 * Measurements as an API caller sends them: numbers, or text that is a number,
 * in inches or centimetres. The conversion and the limits are the popup's own
 * (calcMeasurementsFromEntry(): centimetres to inches to the hundredth, then
 * src/measurementValidation.js), so the API refuses what the popup refuses, in
 * its words.
 *
 * @returns {{ok:true, m:object}|{ok:false, status:number, error:string, message:string}}
 */
function apiMeasurements(underbust, bust, unit) {
  const u = unit == null || unit === '' ? 'in' : String(unit).trim().toLowerCase();
  if (u !== 'in' && u !== 'cm') return { ok: false, status: 400, error: 'bad_unit', message: 'unit must be "in" or "cm".' };
  const number = (v) => (typeof v === 'number' ? v : (typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : NaN));
  const nu = number(underbust);
  const nb = number(bust);
  if (!Number.isFinite(nu) || !Number.isFinite(nb)) {
    return { ok: false, status: 400, error: 'bad_measurements', message: 'underbust and bust are both required, as numbers (decimals allowed), in the unit given.' };
  }
  const entry = calcMeasurementsFromEntry(String(nu), String(nb), u);
  if (!entry.valid) return { ok: false, status: 422, error: 'measurements_refused', message: entry.message };
  return { ok: true, m: { underbust: entry.underbust, bust: entry.bust, unit: u, entered: { underbust: nu, bust: nb, unit: u } } };
}

/**
 * One engine answer as the card shows it: the size on the big number, the
 * engine's rating, the badge, and the "Why" sentence (popup.js
 * showProductMatch(): styleFitExplanation() with her own size, then, below band
 * 28, belowBandFloorSentence()). A refusal shows no size.
 */
function apiEngineAnswer(decided) {
  const a = decided.adjusted;
  const show = (size) => calcShownLabel(decided, size);
  const refused = API_REFUSALS.includes(a.confidence);
  const whyBase = a.ownLetterBase || decided.baseSize;
  let why = styleFitExplanation(a.confidence, a.confidenceFactors, null, whyBase ? show(whyBase) : null, show(a));
  const noSizeToShow = !!a.outOfScope || !!(a.brandChartGap && !a.brandChartBetween);
  if (a.belowBandFloor && !noSizeToShow) why += ` ${belowBandFloorSentence(show(a), show(a.belowBandFloor.sister), a.belowBandFloor.steps)}`;
  // Phase 458 (Phase 454's answer 4): a size the brand doesn't make names the closest
  // it does (decideAnswer.js brandLevelRange()): one step from hers leads, as the card
  // leads with it; two steps are named with the warning the reason gives.
  const range = (a.confidenceFactors && a.confidenceFactors.matchDetail && a.confidenceFactors.matchDetail.brandRange) || null;
  const closest = refused && range && range.closest ? { size: range.closest.shown || range.closest.label, leads: range.closest.leads === true } : null;
  // Phase 521 (Fix E, F1.9): a letter style with no letter for her names no band and cup size: no size, no
  // badge, as My sizes' "Read on each listing" (decideAnswer.js letterForLetterStyle(), `readOnListing`).
  if (a.readOnListing) return { size: null, rating: null, badge: null, refused: false, why, band_edge: null };
  return {
    size: refused ? null : show(),
    rating: a.confidence,
    badge: styleFitBadgeText(a.confidence),
    refused,
    why,
    band_edge: (a.bandClamped && a.brandBandLimit != null) ? { side: a.bandClamped, band: a.brandBandLimit } : null,
    ...(closest ? { closest_made: closest } : {}),
  };
}

/** A size object's label, or null. */
function apiLabel(size) {
  return size ? size.label : null;
}

/**
 * Her base size from her measurements: the calculator page's answers, and the
 * engine's own rating of that size where no brand data applies (a band and cup
 * listing at a store Measured has no record of, as the replay asks it).
 */
function apiBaseSize(m, data) {
  const your = calcYourSize(m);
  const sisters = calcSisterSizes(your);
  const intl = calcInternationalSizes(your);
  const usual = calcUsualLetter(your);
  const unknownStore = apiEngineAnswer(decideAnswer(calcListingPayload(null, CALC_BAND_CUP_STYLE), m, data.brandData, data.styleModifiers));
  // The usual letter is what a letter listing of a store with no letter chart
  // of its own is shown (src/letterConsensus.js); its rating is that answer's.
  const unknownLetter = apiEngineAnswer(decideAnswer(calcListingPayload(null, CALC_LETTER_STYLES[0]), m, data.brandData, data.styleModifiers));
  const letterRated = usual && usual.label && unknownLetter.size === usual.label;
  const named = calcNamesASize(your);
  return {
    size: your.label,
    band: named ? (your.kind === 'belowFloor' ? your.size.belowBandFloor.band : your.size.band) : null,
    cup: named ? (your.kind === 'belowFloor' ? your.size.belowBandFloor.cup : your.size.cup) : null,
    kind: your.kind,
    note: your.note,
    confidence: {
      of: 'this size on a band and cup listing at a store Measured Size has no brand data for',
      rating: unknownStore.rating,
      badge: unknownStore.badge,
      refused: unknownStore.refused,
      why: unknownStore.why,
    },
    sister_sizes: sisters ? { band_down: apiLabel(sisters.down), band_up: apiLabel(sisters.up), at_band_28: apiLabel(sisters.at28) } : null,
    international: intl,
    usual_letter: letterRated ? { size: usual.label, plus_size: usual.plus, rating: unknownLetter.rating, badge: unknownLetter.badge, why: usual.sentence } : null,
  };
}

/** What a brand's letter listings say, in one: the calculator row's letters, with the rating behind them. */
function apiLetterSummary(row, bralette) {
  const letters = row.letters;
  if (!letters) return null;
  // Phase 430 (Dan's decision 5): said in one short line.
  // Phase 458: it said "Each listing's own size chart gives the letter.", read as a pointer to a chart.
  // Phase 518 (E38, "1.1.0 audit fixes: words").
  if (letters.varies) return { varies_by_style: true, why: 'Depends on the style.' };
  if (letters.refused) return { refused: true, badge: letters.refused, band_edge: letters.edge ? { side: letters.edge.direction, band: letters.edge.band } : null };
  return { size: letters.label, styles: letters.bralettesOnly ? 'bralettes' : 'all letter styles', rating: bralette.rating, badge: bralette.badge };
}

// Phase 454: the stores a brand's record names as printing its sizes in UK
// letters (brands.json `cup_letters_at_stores`), by the names shoppers know.
const API_STORE_NAMES = { 'amazon.com': 'Amazon', 'barenecessities.com': 'Bare Necessities', 'macys.com': "Macy's", 'nordstrom.com': 'Nordstrom', 'walmart.com': 'Walmart' };

/**
 * Phase 454 (brand research 3): her band and cup size as the stores named on
 * the brand's record print it, where that differs from the brand's own label.
 * Freya's own US store prints 32DDD, and Nordstrom, Bare Necessities, Macy's,
 * Amazon and Walmart print the same bra as 32E: the shopper is told both. The
 * letters are the record's (UK, cupLadder.js's `uk` pairing, through the same
 * src/cupDisplay.js lettering the extension reads those listings in); the size
 * is the engine's own, unchanged.
 *
 * @returns {Array<{letters:string, size:string, stores:string[]}>|null}
 */
function apiStoreLabels(entry, decided) {
  const declared = entry && entry.cup_letters_at_stores;
  const stores = declared && Array.isArray(declared.uk) ? declared.uk : [];
  if (!stores.length) return null;
  const shown = calcShownLabel(decided);
  const uk = calcShownLabel({ ...decided, displayEntry: entryForListingCupLetters(decided.displayEntry || entry, { vocabulary: 'listing_uk' }) });
  if (!uk || uk === shown) return null;
  return [{ letters: 'UK', size: uk, stores: stores.map((s) => API_STORE_NAMES[s] || s) }];
}

/**
 * Phase 457 (the readers phase, item 5; Phase 454's rule, Dan's answer 1: the
 * brand's own label first): her band and cup size as the brand's own stores print
 * it, where its record says they print European labels (Maison Lejaby's and
 * Livy's own US stores print French ones, "85F"), first, with her US size beside
 * it (us_size). Null where the brand's own labels have none for her (Livy prints
 * no F) or its record doesn't say so; the size is the engine's own, unchanged.
 *
 * @returns {{size:string, us_size:string, label_system:string}|null}
 */
function apiBrandOwnLabel(entry, decided, answer) {
  const a = decided && decided.adjusted;
  // Phase 458: not past the ends of the ladders ("54+"), which name no size to label.
  if (!a || a.band == null || !a.cup || answer.refused || !answer.size || a.beyondBandLadder || a.beyondLadder || /[+≤]/.test(answer.size)) return null;
  const own = brandOwnEuropeanLabel({ band: a.band, cup: a.cup }, entry);
  if (!own || own.label === answer.size) return null;
  // The reason's last words name the size shown in the brand's own sizes ("Your 32DDD is 85F in Maison Lejaby's own sizes.").
  // Phase 458: her US size in US letters, never a brand's own cup letters (Naturana prints its E
  // for our DD, so its 28DD is "28E" in its letters and "60E" on its store; she is a US 28DD).
  const us = displaySizeLabel({ band: a.band, cup: a.cup, label: `${a.band}${a.cup}` }, null);
  // Phase 459: "in standard US sizes" (badgeCopy.js composeCupShiftExplanation()) isn't true of
  // a brand whose own stores print European sizes, so that sentence goes whole.
  const ownSaid = `Your ${us} is ${own.label} in ${possessiveName(entry.display_name)} own sizes.`;
  const said = [`Your size here is ${answer.size}, in standard US sizes.`, `Your size here is ${answer.size}.`].find((s) => typeof answer.why === 'string' && answer.why.includes(s));
  const relabelled = said ? answer.why.split(said).join(ownSaid) : answer.why;
  // Phase 482 (Dan's brief, item 2): a label its own chart doesn't pair (Maison Lejaby's
  // 75D, src/decideAnswer.js ratedByTheBrandsOwnChart()) says where it comes from, as the card does.
  const conversion = a.ratedBy === "the usual conversion, not the brand's own chart"
    ? ratingStockWhy({ ratedBy: a.ratedBy, sizeLabel: own.label, brandName: entry.display_name, labelSystem: a.ratedBySystem || own.system, shown: a.confidence })
    : null;
  const why = conversion ? `${relabelled} ${conversion}` : relabelled;
  return { size: own.label, us_size: us, label_system: own.system.toUpperCase(), why };
}

/**
 * Phase 496 (Dan's brief, docs/archive/FIX_RECORDS_1_0_9.md, section 2): a cup letter the brand's own
 * chart doesn't pair (decideAnswer.js ratedByTheBrandsOwnCups(): Boux Avenue's 34F) says where it comes
 * from, as the card does; Phase 482's band cap says it in apiBrandOwnLabel(). For the brand's own answer
 * only (apiBrandSize(), and My sizes, ios/mysizes/answers.js myBrand()): a translated size has its own
 * words, and /v1/translate never points to a chart.
 *
 * @param {object} decided - decideAnswer()'s result for the brand's band and cup listing
 * @param {object} answer - apiEngineAnswer(decided)
 * @returns {object} the answer, its reason ending with the sentence where the cap applied
 */
function apiBrandCupConversion(decided, answer) {
  const a = decided && decided.adjusted;
  if (!a || a.ratedByCup !== true || answer.refused) return answer;
  return { ...answer, why: `${answer.why} ${ratingStockWhy({ ratedBy: a.ratedBy, sizeLabel: answer.size, brandName: a.ratedByBrand, labelSystem: a.ratedBySystem, shown: a.confidence })}` };
}

/**
 * Her size at one brand: as the calculator asks it (calcBrandAnswer(): a band
 * and cup listing as an underwire with no style note, letter listings as a
 * bralette and as a letter-sized style, nothing read from a page), each answer
 * with its rating, badge and reason.
 */
function apiBrandSize(entry, m, data) {
  const decide = (styleKey) => decideAnswer(calcListingPayload(entry.id, styleKey), { underbust: m.underbust, bust: m.bust }, data.brandData, data.styleModifiers);
  const ask = (styleKey) => apiEngineAnswer(decide(styleKey));
  const sold = (entry.sizing_systems && Array.isArray(entry.sizing_systems.sold)) ? entry.sizing_systems.sold : [];
  const row = calcBrandAnswer(entry, m, data);
  const result = { band_and_cup: null, letter_sizes: null };
  if (sold.includes('band_cup')) {
    const decided = decide(CALC_BAND_CUP_STYLE);
    const answer = apiBrandCupConversion(decided, apiEngineAnswer(decided));
    const storeLabels = answer.refused ? null : apiStoreLabels(entry, decided);
    const ownLabel = apiBrandOwnLabel(entry, decided, answer);
    const labelled = ownLabel ? { ...answer, ...ownLabel } : answer;
    result.band_and_cup = storeLabels ? { ...labelled, store_labels: storeLabels } : labelled;
  }
  if (sold.includes('alpha_range_bucket')) {
    const [bralette, letterSized] = CALC_LETTER_STYLES.map(ask);
    result.letter_sizes = { overall: apiLetterSummary(row, bralette), bralette, letter_sized: letterSized };
  }
  return result;
}

/** A brand by any of its names, through the extension's own matcher (src/brandMatcher.js). */
function apiFindBrand(name, data) {
  if (typeof name !== 'string' || !name.trim()) return null;
  const brands = data.brandData.brands;
  const hit = matchBrandByName(brands, name);
  if (hit) return hit.brand;
  const plain = name.trim().toLowerCase();
  return brands.find((b) => b.id === plain) || null;
}

/** A size label compared as typed: letters in one case, spaces out. */
function apiLabelKey(text) {
  return String(text).replace(/\s+/g, '').toUpperCase();
}

/**
 * Phase 477 (Dan's brief; Phase 475's words on the translator page): the engine's
 * reason, written for someone who entered measurements, as said of a size read from
 * another brand's label. "your measurements put you at a 46" becomes "your size puts
 * you at a 46", since she gave no measurements; "...own published sizing, not an
 * estimate." goes, since a translated size is never more than Good Match. The rest is
 * the engine's, word for word ("so your 34G isn't one of its sizes" is kept). Said
 * here, in the API layer, so no card, app or extension changes.
 */
function apiReasonFromASize(why) {
  return why
    .split('your measurements put you').join('your size puts you')
    .replace(/ That comes from .+? own published sizing, not an estimate\./, '')
    // The 1.1.0 audit's words (E12, Dan 2026-11-23): the same sentence, now "That's from [Brand]'s own chart.", goes too.
    .replace(/ That's from .+? own chart\./, '')
    // Phase 521 (Fix E, F1.7): past Marlies Dekkers's letters the refusal's line is W2's, "[Brand]'s chart doesn't list your
    // [34H]."; a translated size's reason never says "chart" (477), so it says 478's approved line, "[Brand] doesn't make
    // your [34H].", true there (its record: it sells nothing past its F, our G).
    .replace(/^(.+?)'s chart doesn't list your (\S+?)\.$/, "$1 doesn't make your $2.");
}

/**
 * A size at one brand, translated to another, through Measured's base size.
 *
 * Brand A's label is read back to a base size through the label table (every
 * base size A's band and cup listings could show it as, from the engine). Only
 * a label exactly one base size gives is read; a letter size, or a label no
 * base size gives at A, or one several give, is refused with its reason. Then
 * brand B is asked for that base size as for measurements, and its rating is
 * capped (API_TRANSLATION_CEILING), since a label is not a measurement.
 */
function apiTranslate(fromEntry, sizeText, toEntry, data) {
  const table = data.labels;
  const fromName = data.names[fromEntry.id] || fromEntry.display_name;
  const toName = data.names[toEntry.id] || toEntry.display_name;
  const refuse = (reason, why) => ({ refused: true, reason, why });
  if (typeof sizeText !== 'string' || !sizeText.trim()) return refuse('no_size', 'Give the size she wears at the first brand, as that brand labels it (for example 34DD).');
  const key = apiLabelKey(sizeText);
  const fromRow = table.brands[fromEntry.id];
  if (!fromRow) return refuse('from_brand_sells_no_band_and_cup', `${fromName} sells letter sizes only on Measured Size's record, and a letter size covers several band and cup sizes, so it can't be read back to one. Ask with her measurements instead.`);
  if (!/\d/.test(key)) return refuse('letter_size', `A letter size covers several band and cup sizes, so ${sizeText.trim()} at ${fromName} can't be read back to one size. Ask with her measurements instead.`);
  // Phase 478: or the label the brand's own stores print for it (table.own, release/api-build.js
  // labelTable(): Livy's "85E"), read as that label.
  const ownLabels = (table.own && table.own[fromEntry.id]) || [];
  const matches = [];
  const typedAs = {};
  fromRow.forEach((label, i) => {
    const hit = [label, ownLabels[i]].find((l) => l != null && apiLabelKey(l) === key);
    if (hit != null) { matches.push(i); typedAs[i] = hit; }
  });
  if (!matches.length) return refuse('size_not_read', `No measurements Measured Size sizes give ${sizeText.trim()} at ${fromName}, so it can't be read back to a size. Check the label as ${fromName} prints it, or ask with her measurements.`);
  if (matches.length > 1) return refuse('size_ambiguous', `${sizeText.trim()} at ${fromName} is given for more than one of Measured Size's sizes (${matches.map((i) => table.sizes[i]).join(', ')}), so it can't be read back to one. Ask with her measurements instead.`);
  const i = matches[0];
  // The label read, as the brand prints it: its US label, or its own (Phase 478).
  return apiTranslateBaseSize(i, { size: typedAs[i] }, `${typedAs[i]} at ${fromName}`, toEntry, data);
}

// Phase 493: the letters a standard US or UK size is read in (release/translator/fromSize.js
// trStandardLetters()), from the engine's own tables: its ladder, cupLadder.js's `dual_label`
// and `uk` pairings, and the cups every system shares. Built when first asked, not as the
// file loads: the brand pages bundle this file without the reader (release/brand-pages.js).
let apiStandardLettersBuilt = null;
function apiStandardLetters() {
  if (!apiStandardLettersBuilt) apiStandardLettersBuilt = trStandardLetters(Array.from(CUP_LETTERS), CUP_VOCABULARIES, _EB_SHARED_CUPS);
  return apiStandardLettersBuilt;
}

/**
 * Phase 493 (Dan's brief, docs/archive/PHASE_NEXT_TRANSLATOR_FROM_SIZE.md): a size she knows
 * in standard US or UK letters, from a fitting or a calculator, at a brand. The size is read
 * by release/translator/fromSize.js, the reader the translator page runs too: US letters as
 * Measured Size's own (with the one-cup pairs "DD/E" and "DDD/F"), UK letters through
 * cupLadder.js's `uk` pairing. Then the base size's answer at to_brand, exactly as
 * apiTranslate() gives it for a brand's label, capped at Good Match the same way.
 *
 * @param {'us'|'uk'} system
 */
function apiTranslateFromSystem(system, sizeText, toEntry, data) {
  const table = data.labels;
  const letters = system.toUpperCase();
  const other = system === 'us' ? 'uk' : 'us';
  const refuse = (reason, why) => ({ refused: true, reason, why });
  const read = trReadStandardSize(sizeText, system, apiStandardLetters());
  const typed = typeof sizeText === 'string' ? sizeText.trim() : '';
  if (!read.ok) {
    const why = {
      no_size: () => `Give the size she wears, as a band and cup in ${letters} letters (for example ${system === 'us' ? '34DD' : '32FF'}).`,
      size_other_system: () => `${typed} is marked as a ${read.marked.toUpperCase()} size. Send it with from_system "${read.marked}".`,
      letter_size: () => `A letter size covers several band and cup sizes, so ${typed} can't be read as one size. Ask with her measurements instead.`,
      size_not_read: () => `${typed} isn't a band and cup size Measured Size can read. Send it as a band and a cup (for example ${system === 'us' ? '34DD' : '32FF'}), or ask with her measurements.`,
      cup_not_read: () => `Measured Size doesn't read ${read.cup} as a ${letters} cup.${read.otherSystem ? ` It is a ${other.toUpperCase()} cup: if the size is in ${other.toUpperCase()} letters, send from_system "${other}".` : ' Ask with her measurements instead.'}`,
      cup_ambiguous: () => `In US letters, ${read.cup} is ${read.means.join(' at some brands and ')} at others, so ${typed} can't be read as one size. Ask her which: each reading is in candidates, ready to send as it stands. Or ask with her measurements.`,
      cup_past_range: () => `Measured Size's ${letters} cups stop at ${read.last}, so ${typed} is past its sizes.`,
      size_two_cups: () => `${typed} is between ${letters} ${read.between.join(' and ')}, so it can't be read as one size. Ask her which: each cup is in candidates, ready to send as it stands. Or ask with her measurements.`,
    }[read.reason];
    const bandRefusal = () => {
      const bands = table.sizes.map((s) => parseInt(s, 10));
      return refuse('band_not_read', `Measured Size's sizes have even bands from ${Math.min(...bands)} to ${Math.max(...bands)}, so ${typed} isn't one of them. Ask with her measurements instead.`);
    };
    // Dan's answers 2 and 3 (MERGE_493.md, 2026-11-14): a bare US E or F, or a pair between two
    // cups, names each reading (candidates), so she is asked, never left at a dead end. A band
    // Measured Size doesn't have has no reading to offer: its band refusal.
    if (read.choices) {
      const choices = read.choices.filter((c) => table.sizes.includes(c.base));
      if (!choices.length) return bandRefusal();
      return { ...refuse(read.reason, why()), candidates: choices.map((c) => ({ size: c.size, from_system: c.system })) };
    }
    return refuse(read.reason, why());
  }
  const i = table.sizes.indexOf(read.base);
  if (i === -1) {
    const bands = table.sizes.map((s) => parseInt(s, 10));
    return refuse('band_not_read', `Measured Size's sizes have even bands from ${Math.min(...bands)} to ${Math.max(...bands)}, so ${typed} isn't one of them. Ask with her measurements instead.`);
  }
  return apiTranslateBaseSize(i, { size: read.label, system: letters }, `${read.label} in ${letters} letters`, toEntry, data);
}

/**
 * Base size `i` of the label table at to_brand, as a translated size: the engine's answer
 * for the label table's body for that size, its rating capped at Good Match. `from` is what
 * was read (its size as typed, and since Phase 493 its system), `said` how the reason names
 * it ("34DD at Wacoal", "32FF in UK letters").
 */
function apiTranslateBaseSize(i, from, said, toEntry, data) {
  const table = data.labels;
  const toName = data.names[toEntry.id] || toEntry.display_name;
  const base = table.sizes[i];
  const body = { underbust: table.bodies[i][0], bust: table.bodies[i][1] };
  const toSold = (toEntry.sizing_systems && Array.isArray(toEntry.sizing_systems.sold)) ? toEntry.sizing_systems.sold : [];
  if (!toSold.includes('band_cup')) return { refused: true, reason: 'to_brand_sells_no_band_and_cup', why: `${toName} sells letter sizes only on Measured Size's record. Its letter for a size label isn't something Measured Size can give honestly; ask with her measurements instead.` };
  const answer = apiEngineAnswer(decideAnswer(calcListingPayload(toEntry.id, CALC_BAND_CUP_STYLE), body, data.brandData, data.styleModifiers));
  const rating = answer.refused ? answer.rating : capRating(answer.rating, API_TRANSLATION_CEILING);
  return {
    refused: answer.refused,
    reason: answer.refused ? 'engine_refused' : null,
    from: { size: from.size, base_size: base, ...(from.system ? { system: from.system } : {}) },
    to: {
      size: answer.size,
      rating,
      badge: styleFitBadgeText(rating),
      rating_from_measurements: answer.rating,
      why: apiReasonFromASize(answer.why),
      band_edge: answer.band_edge,
      // Phase 477: the closest size the brand makes, as /v1/brand-size gives it, as its
      // own field; null where there is none (a size it makes, or none near enough to name).
      closest_made: answer.closest_made || null,
    },
    why: answer.refused
      ? `${said} is Measured Size's ${base}, and ${toName} gives no size for it: ${answer.badge}.`
      : `${said} is Measured Size's ${base}. A size label says less than her measurements do, so a translated size is rated no higher than ${styleFitBadgeText(API_TRANSLATION_CEILING)}.`,
  };
}
