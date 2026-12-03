/**
 * Measured — naming a different retailer, when the shopper started on Amazon
 *
 * Phase 286 (scope item 5b). Phase 250 taught the substitute sentence to say
 * WHY a different size is being shown. This adds one dimension to that same
 * answer and nothing else: when the size the shopper actually needs cannot be
 * bought on the Amazon listing she is looking at, and a brand already in
 * brands.json makes that size, say so.
 *
 * WHY THIS IS AMAZON-ONLY, AND WHY THAT IS NOT A STUB.
 * Scope item 5a established that the extension may READ Amazon and route the
 * shopper elsewhere, because the commission comes from the destination
 * retailer's own affiliate program and Amazon's client-side-software ban
 * therefore never applies. The reverse — recommending an Amazon listing as the
 * DESTINATION — depends on Amazon's Approved Mobile Application review, which
 * is unresearched and out of scope. So this module gates on the source host,
 * and additionally refuses any candidate whose own host is Amazon. The second
 * check is redundant today (every candidate is a brand's own store) and is
 * kept as the place the reverse direction would have to be opened
 * deliberately, rather than by a brand entry quietly gaining an amazon.com
 * host one day.
 *
 * WHAT IS CLAIMED, AND WHAT IS NOT.
 * brands.json's `band_range` and `cup_range` are the researched record of the
 * sizes a brand MAKES. styleAdjustment.js already speaks in exactly those
 * terms on screen ("Your band is larger than anything Bali makes. Their
 * largest band is 44"), and this module says nothing stronger. It does NOT
 * claim the destination has anything in stock, and it does not claim a
 * particular product exists there: Measured has no catalogue for any brand,
 * which is the same data gap that shelved scope item 3j, and nothing here
 * pretends to have closed it. The copy says so in as many words.
 *
 * WHAT IT SAYS ABOUT GARMENT TYPE, AND WHY IT STILL DOES NOT FILTER.
 * Phase 286 said nothing at all here, because `garment_types_sold` was on 60
 * of 129 entries and the top-ranked destination for a large size, Bravado
 * Designs, was one of the 69 without it. Phase 287 backfilled that field to
 * 114 of 129, Bravado among them, so this now passes the destination's own
 * declared types up to badgeCopy.js, which names what that brand sells in
 * place of the blanket "not whether it makes this kind of bra".
 *
 * It still does not FILTER on the field, and the reason has moved: it is no
 * longer that the roster is missing the data, it is that nothing reaching this
 * module knows the SOURCE listing's garment type. popup.js has a shopper's
 * measurements and a size, not a classification of the product she is looking
 * at, so there is no left-hand side to compare a destination's types against.
 * Filtering would therefore have to guess which type she wants, and a guessed
 * filter that silently drops good destinations is worse than a sentence that
 * states what each one sells. An entry that declares the field and lists
 * nothing (an empty array, which means "surveyed, and nothing it sells fits a
 * taxonomy type") is treated as no claim, not as a claim of nothing.
 *
 * CUP LETTERS GO THROUGH THE BRAND'S OWN LADDER, ALWAYS.
 * A `cup_range` is printed in the brand's own letters. Curvy Kate's ceiling of
 * "K" is a UK K, which is not this project's K, and Torrid's "H" is this
 * project's I. Indexing either against CUP_LETTERS directly produces a
 * plausible wrong answer with nothing failing, which is a failure this project
 * has already had twice. So every bound is converted with cupLadder.js's
 * toStandardCup() before it is compared, exactly as
 * audits/3a-chart-wiring-audit.js's inRange() does, and a brand whose ladder
 * cannot express the shopper's cup is dropped rather than approximated.
 *
 * A SECOND TRIGGER, AND WHICH "CONFIDENCE" IT READS (Phase 316).
 * Phase 286 fired only when her size could not be bought here. It now also
 * fires when her size CAN be bought here but the rating on the badge is a
 * hedged one, and a brand whose tier is STRICTLY higher than this listing's
 * makes her size. Two different confidences meet in that rule, and they are
 * kept apart on purpose:
 *
 *   the badge      the per-answer fit rating the shopper sees. It decides
 *                  only WHETHER the second trigger is armed, using the set
 *                  badgeCopy.js already calls "a real but hedged fit rating"
 *                  (FIT_CHECK_LOWER_TIERS: Possible Match and Limited Data).
 *   the brand tier brands.json's flat `confidence_tier`, on both sides. It
 *                  decides WHICH brand, exactly as it already did for the
 *                  first trigger, with the floor raised by one.
 *
 * The badge cannot be the comparison, because there is nothing to compare it
 * with: a destination's badge depends on a product, a style read from that
 * product's own listing and a chart or calculator reading of this body, and a
 * destination here is a brand with no product in view. Phase 305's per-answer
 * top tier (a brand calculator verified on every reachable body, Pepper today)
 * is granted only behind those same listing guards, so it is not counted here
 * either, and Pepper's own `low` brand tier, which Phase 305 kept low on
 * purpose, is what this module reads for it, as it always has.
 *
 * A LETTER-SIZED RESULT ROUTES FROM HER BASE SIZE (Phase 321).
 * On a listing sold in S/M/L the answer on the badge is a letter, and the
 * style-adjusted result carries no band and cup at all, so Phase 316's
 * trigger had nothing to compare and stayed silent. Every letter answer is
 * still built from her own band/cup base size, the "Your base size" line in
 * the calculation panel, so routingSizeFor() hands that size in instead. Only
 * the confidence trigger may fire from it. "34B isn't available here" is a
 * claim about a band/cup size on a listing that sells none, and what is really
 * missing there is a letter, so the unavailable trigger stays silent on a base
 * size, as it was.
 *
 * UP TO TWO BRANDS, NOT ONLY AN EQUAL SECOND (Phase 321).
 * Phase 316 named a second brand only when it tied the first on every quality
 * key. On the confidence trigger the second is now simply the runner-up in
 * rankedDestinations()'s own order, whenever one exists: every brand in that
 * list has cleared the strictly-higher floor, so each one is an improvement
 * on this listing, and the order is the one the shipped code already used.
 * One brand clearing the bar is still shown alone, never padded.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as every other
 * module in src/.
 */

const _crFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
const _crCupLetters = _crFitEngine ? _crFitEngine.CUP_LETTERS : CUP_LETTERS;
const _crLadderModule = (typeof module !== 'undefined' && module.exports) ? require('./cupLadder') : null;
const _crResolveCupLadder = _crLadderModule ? _crLadderModule.resolveCupLadder : resolveCupLadder;
const _crToStandardCup = _crLadderModule ? _crLadderModule.toStandardCup : toStandardCup;
const _crToBrandCup = _crLadderModule ? _crLadderModule.toBrandCup : toBrandCup;
const _crBadgeCopy = (typeof module !== 'undefined' && module.exports) ? require('./badgeCopy') : null;
const _crBrandFormula = (typeof module !== 'undefined' && module.exports) ? require('./brandFormula') : null;
const _crHasVerifiedBandFormula = _crBrandFormula ? _crBrandFormula.hasVerifiedBandFormula : hasVerifiedBandFormula;
const _crHasRecordOnlyBandRule = _crBrandFormula ? _crBrandFormula.hasRecordOnlyBandRule : hasRecordOnlyBandRule;
const _crHasRecordOnlyMethod = _crBrandFormula ? _crBrandFormula.hasRecordOnlyMethod : hasRecordOnlyMethod;

/**
 * Phase 364, Part 4 (Phase 360's and 361's found-not-fixed): does this
 * brand's verified rule still set the size it sells her? A band rule kept on
 * record only (Phase 357's five: ThirdLove, Auden, Vanity Fair, Jockey, Honey
 * Birdette) or a method kept on record only (Phase 361's nineteen, Hanro and
 * Montelle among them) sizes nobody: the size is Measured's own. Its
 * verification is a fact about a rule that no longer answers, so the ranking
 * below does not count it. A zero offset still counts (Simone Perele,
 * Victoria's Secret): that rule is Measured's own band, verified.
 *
 * @param {object} brandEntry
 * @returns {boolean}
 */
function verifiedRuleStillSizes(brandEntry) {
  return !_crHasRecordOnlyBandRule(brandEntry) && !_crHasRecordOnlyMethod(brandEntry);
}

/**
 * Phase 316: the badge ratings that arm the second trigger.
 *
 * badgeCopy.js's own list, read rather than restated, so the line between a
 * confident rating and a hedged one is drawn in one place. Read at call time:
 * in the popup this file loads before badgeCopy.js, so the global does not
 * exist yet when this file is first evaluated.
 *
 * @returns {string[]}
 */
function hedgedRatings() {
  return _crBadgeCopy ? _crBadgeCopy.FIT_CHECK_LOWER_TIERS : FIT_CHECK_LOWER_TIERS;
}

/**
 * The Amazon hosts this extension actually reads today, and only those.
 *
 * Deliberately the same two siteAdapters.js registers, not a pattern like
 * /amazon\./. amazon.co.uk prices in GBP and sells a different catalogue under
 * UK cup lettering; nothing in this project has been verified against it, so
 * it is not a source this feature may fire on merely because its domain looks
 * familiar.
 */
const AMAZON_SOURCE_HOSTS = ['amazon.com', 'www.amazon.com'];

/**
 * @param {string|null|undefined} host - a hostname, not a URL
 * @returns {boolean}
 */
function isAmazonSourceHost(host) {
  if (typeof host !== 'string' || !host) return false;
  return AMAZON_SOURCE_HOSTS.indexOf(host.toLowerCase()) !== -1;
}

/**
 * The hostname of a page URL, or null when there is nothing readable.
 *
 * @param {string|null|undefined} url
 * @returns {string|null}
 */
function hostFromUrl(url) {
  if (typeof url !== 'string' || !url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch (e) {
    return null;
  }
}

/**
 * brands.json's three confidence tiers, ranked. An unrecognised value is not
 * ranked at all — this decides whether one brand's sizing is as trustworthy as
 * another's, and a tier nobody has defined cannot answer that question.
 */
const TIER_RANK = { high: 3, medium: 2, low: 1 };

/**
 * @param {string|null|undefined} tier
 * @returns {number|null} null when the tier is not one of the three
 */
function tierRank(tier) {
  if (typeof tier !== 'string') return null;
  const rank = TIER_RANK[tier];
  return typeof rank === 'number' ? rank : null;
}

/**
 * The tier the Amazon listing itself is offering.
 *
 * Two real cases. A listing whose brand brandMatcher.js recognised is offering
 * that brand's own researched tier, because Amazon displays the manufacturer's
 * own chart (brands.json's `syndicated_retailers` says so in as many words).
 * A listing whose brand nothing recognised is offering whatever
 * `amazon_generic_sellers` records, which is the marketplace's own floor.
 *
 * Read from brands.json rather than hardcoded, so the number this compares
 * against cannot drift away from the file that states it.
 *
 * @param {object|null} sourceBrandEntry - the listing's brand entry, or null
 * @param {object|null} brandData - the whole parsed brands.json
 * @returns {string|null}
 */
function sourceTier(sourceBrandEntry, brandData) {
  if (sourceBrandEntry && typeof sourceBrandEntry.confidence_tier === 'string') {
    return sourceBrandEntry.confidence_tier;
  }
  const generic = brandData && brandData.amazon_generic_sellers;
  return (generic && typeof generic.confidence_tier === 'string') ? generic.confidence_tier : null;
}

/**
 * The store to send someone to, out of a brand entry's `hosts`.
 *
 * Prefers the bare apex (thirdlove.com over www.thirdlove.com) because that is
 * the shorter thing to read in a sentence and both resolve to the same store;
 * falls back to the first host declared. Deterministic either way, so the
 * same brand always reads the same.
 *
 * @param {object} brandEntry
 * @returns {string|null}
 */
function storeHostFor(brandEntry) {
  const hosts = brandEntry && brandEntry.hosts;
  if (!Array.isArray(hosts) || !hosts.length) return null;
  const bare = hosts.filter((h) => typeof h === 'string' && h && h.indexOf('www.') !== 0);
  if (bare.length) return bare.slice().sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  const first = hosts.find((h) => typeof h === 'string' && h);
  return first || null;
}

/**
 * Whether the sizes a brand makes include this band and cup.
 *
 * The cup bounds are the brand's own letters and are converted onto this
 * project's ladder before anything is compared. Three answers come back from
 * that conversion and they are NOT the same:
 *
 *   a real letter   the bound sits on our ladder; compare indexes.
 *   'beyond'        the bound is past the end of our ladder (a UK K is one).
 *                   The brand goes higher than we can name, so every cup we
 *                   CAN name is under its ceiling. Treated as the top.
 *   unknown         the letter is not in the declared vocabulary at all. That
 *                   is an unread bound, not a wide one, so the brand is
 *                   dropped rather than given the benefit of the doubt.
 *
 * `outOfRange: 'below'` on a low bound is handled the same way in the other
 * direction: a floor below our ladder cannot exclude anybody, so it is the
 * bottom.
 *
 * Phase 394: a band the brand sells in fewer cups than its `cup_range` says is
 * narrowed by `cup_range_by_band` (cupRangeAtBand()), and her cup must be
 * inside both.
 *
 * @param {object} brandEntry
 * @param {number} band
 * @param {string} cup - this project's own letter
 * @returns {{covers:boolean, brandCup?:string|null, reason?:string}}
 */
// Phase 478: the bands a brand sells band/cup sizes on, where its record narrows its band_range
// (band_cup_sold_range: Calvin Klein's 32 to 38), as the routing line names them.
function soldBandRange(brandEntry) {
  const sold = brandEntry.band_cup_sold_range;
  return Array.isArray(sold) && sold.length === 2 ? sold.slice() : brandEntry.band_range.slice();
}

function brandMakesSize(brandEntry, band, cup) {
  if (!brandEntry) return { covers: false, reason: 'no-entry' };
  const bandRange = brandEntry.band_range;
  const cupRange = brandEntry.cup_range;
  if (!Array.isArray(bandRange) || bandRange.length !== 2) return { covers: false, reason: 'no-band-range' };
  if (!Array.isArray(cupRange) || cupRange.length !== 2) return { covers: false, reason: 'no-cup-range' };
  if (typeof band !== 'number' || !cup) return { covers: false, reason: 'no-size' };
  if (band < bandRange[0] || band > bandRange[1]) return { covers: false, reason: 'band-outside' };
  // Phase 478 (Dan's merge prompt): nor a band its store sells no band/cup size on (Calvin Klein's 30).
  const sold = brandEntry.band_cup_sold_range;
  if (Array.isArray(sold) && sold.length === 2 && (band < sold[0] || band > sold[1])) return { covers: false, reason: 'band-not-sold' };
  const atBand = cupRangeAtBand(brandEntry, band);
  if (atBand !== null && (!Array.isArray(atBand) || atBand.length !== 2)) return { covers: false, reason: 'unreadable-cup-range' };

  const ladder = _crResolveCupLadder(brandEntry);
  // A declaration cupLadder.js could not parse comes back marked malformed. It
  // means the brand tried to say its letters are not ours and the statement
  // did not survive; reading its cup_range as our letters anyway is precisely
  // the false cognate this module exists to avoid.
  if (ladder.malformed) return { covers: false, reason: 'malformed-ladder' };

  const bound = (letter) => {
    const converted = _crToStandardCup(letter, ladder);
    if (converted.cup) return _crCupLetters.indexOf(converted.cup);
    if (converted.outOfRange === 'beyond') return _crCupLetters.length - 1;
    if (converted.outOfRange === 'below') return 0;
    return null;
  };
  const lo = bound(cupRange[0]);
  const hi = bound(cupRange[1]);
  if (lo === null || hi === null) return { covers: false, reason: 'unreadable-cup-range' };

  const at = _crCupLetters.indexOf(cup);
  if (at === -1) return { covers: false, reason: 'unknown-cup' };
  if (at < lo || at > hi) return { covers: false, reason: 'cup-outside' };
  if (atBand !== null) {
    const bandLo = bound(atBand[0]);
    const bandHi = bound(atBand[1]);
    if (bandLo === null || bandHi === null) return { covers: false, reason: 'unreadable-cup-range' };
    if (at < bandLo || at > bandHi) return { covers: false, reason: 'cup-outside-at-band' };
  }

  // Inside the range and still worth one more check: the shopper's cup has to
  // be expressible in the letters this brand actually prints, or the sentence
  // cannot tell her what to look for on its site. Curvy Kate's own label for
  // our 34I is 34G, and sending her to look for "34I" there would be a wrong
  // instruction wearing a right answer's clothes.
  const asBrandPrints = _crToBrandCup(cup, ladder);
  if (!asBrandPrints.cup) return { covers: false, reason: 'cup-not-in-brand-vocabulary' };

  return { covers: true, brandCup: asBrandPrints.cup };
}

/**
 * Phase 394 (Dan's decision, 2026-10-08): the cups a brand sells at one band,
 * where that is fewer than its `cup_range`.
 *
 * `band_range` x `cup_range` is a rectangle, and a brand's line need not be
 * one. Jockey's is 32 to 44 x A to DDD, but its only band-32 bra (clearance
 * style 4490, read live 2026-10-08) is sold in 32C, 32D and 32DD, so the
 * rectangle told routing Jockey makes 32A, 32B and 32DDD. Narrowing band_range
 * to 34 would have fixed that and told a 32D shopper on style 4490 her size is
 * "Outside this brand's range" while it is sold (Phase 391, 3.2), because
 * band_range sizes everybody. This field sizes nobody: routing reads it, and
 * only routing.
 *
 * `cup_range_by_band` maps a band, as a string key, to a [lo, hi] pair in the
 * brand's own letters, exactly as `cup_range` is written, and read through the
 * same ladder. It only narrows: her cup must also be inside `cup_range`. A
 * band it does not name keeps `cup_range`.
 *
 * @param {object} brandEntry
 * @param {number} band
 * @returns {*} the band's pair as recorded, or null when nothing narrows it
 */
function cupRangeAtBand(brandEntry, band) {
  const byBand = brandEntry && brandEntry.cup_range_by_band;
  if (!byBand || typeof byBand !== 'object' || Array.isArray(byBand)) return null;
  const key = String(band);
  return Object.prototype.hasOwnProperty.call(byBand, key) ? byBand[key] : null;
}

/**
 * The garment types a brand entry actually declares, or null.
 *
 * Deliberately strict about what counts as a declaration. Only a real array of
 * non-empty strings does; an absent field, a non-array, and an empty array all
 * come back null, because none of them lets the copy say "it sells X" without
 * inventing the X. The strings are NOT validated against garment-types.json
 * here: badgeCopy.js words the ones it has words for and drops the rest, so an
 * id this build does not know produces a shorter sentence rather than a
 * crash or a raw key on screen.
 *
 * @param {object|null} brandEntry
 * @returns {string[]|null}
 */
function declaredGarmentTypes(brandEntry) {
  const declared = brandEntry && brandEntry.garment_types_sold;
  if (!Array.isArray(declared)) return null;
  const clean = declared.filter((t) => typeof t === 'string' && t);
  return clean.length ? clean.slice() : null;
}

/**
 * Phase 380, Stage 4 (Dan's decision, item 9): the other-brands line names only
 * brands that sell the same kind of bra as the listing, by the lines each brand
 * has on record (`garment_types_sold`, garment-types.json), and a nursing brand
 * only on a nursing listing. Read live, the line put Bravado Designs, a nursing
 * brand, on strapless push-up listings: it ranked destinations by research
 * depth and her size alone, since nothing here knew the listing's kind (this
 * file's header). The popup now hands the listing's own style reading over.
 *
 * The listing's kind, from the style the classifier read, where it read one
 * unambiguously and it maps to one recorded kind: everyday (underwire, plunge,
 * balconette, demi, full coverage, push-up, T-shirt, lined or unlined,
 * minimizer, side support), sports (any sports style), bralette or wireless,
 * bandeau, and nursing where the product's name says nursing, maternity,
 * breastfeeding or pumping. A style no brand records a line for (strapless),
 * or one that could be more than one kind (racerback, longline, a size format
 * with no style), is not known, and then no line is shown at all.
 */
const KIND_OF_STYLE = Object.freeze({
  underwire: 'everyday', plunge: 'everyday', balconette: 'everyday', demi: 'everyday', fullCoverage: 'everyday',
  pushUp: 'everyday', tShirt: 'everyday', lightlyLined: 'everyday', unlined: 'everyday', minimizer: 'everyday', sideSupport: 'everyday',
  sportsBra: 'sports', sportsCompression: 'sports', sportsEncapsulation: 'sports',
  bralette: 'bralette_wireless', wireless: 'bralette_wireless',
  bandeau: 'bandeau',
});
const KIND_GARMENT_TYPES = Object.freeze({
  everyday: ['everyday'],
  sports: ['sports_compression', 'sports_encapsulation'],
  bralette_wireless: ['bralette_wireless'],
  bandeau: ['bandeau'],
  nursing: ['nursing'],
});
// Styles no brand's recorded lines say anything about: a listing of one is not
// matched to brands at all.
const UNRECORDED_KIND_STYLES = new Set(['strapless']);

/**
 * @param {{styleKey?:string, ambiguous?:boolean, name?:string, styleAttributes?:Array<{styleKey:string}>}|null} listing
 * @returns {'everyday'|'sports'|'bralette_wireless'|'bandeau'|'nursing'|null}
 */
function listingKind(listing) {
  if (!listing || listing.ambiguous === true) return null;
  if (/\b(nursing|maternity|breastfeeding|pumping)\b/i.test(listing.name || '')) return 'nursing';
  const attributes = (Array.isArray(listing.styleAttributes) ? listing.styleAttributes : []).map((a) => a && a.styleKey).filter(Boolean);
  if ([listing.styleKey, ...attributes].some((key) => UNRECORDED_KIND_STYLES.has(key))) return null;
  // A listing sized in letters or in the brand's own sizes carries its size
  // format in the primary slot and its style as an attribute (Phase 222): the
  // attributes name its kind, where they name exactly one.
  if (/^listing/.test(listing.styleKey || '')) {
    const named = [...new Set(attributes.map((key) => KIND_OF_STYLE[key]).filter(Boolean))];
    return named.length === 1 ? named[0] : null;
  }
  const kind = KIND_OF_STYLE[listing.styleKey] || null;
  if (!kind) return null;
  // An attribute of another category of bra (a sports or bandeau attribute on a
  // push-up) leaves it unknown. How a bra is built (unlined, lightly lined,
  // T-shirt, wireless) doesn't change its kind: Calvin Klein's "Modern Cotton
  // Unlined Wireless Bralette" is a bralette.
  const other = attributes.map((key) => KIND_OF_STYLE[key]).filter((k) => k && k !== kind && (k === 'sports' || k === 'bandeau'));
  return other.length ? null : kind;
}

/**
 * A brand whose own record says it is a maternity and nursing brand: it
 * declares nursing, and its fit note opens by saying so ("Maternity and
 * nursing.", "Nursing, pumping and maternity bras ..."): Bravado Designs, Cake
 * Maternity, Kindred Bravely, Momcozy, Medela, Ingrid & Isabel and HATCH. A
 * brand that also sells a nursing line (Panache, Freya, ThirdLove) is not one.
 *
 * @param {object} brandEntry
 * @returns {boolean}
 */
function isNursingBrand(brandEntry) {
  return (declaredGarmentTypes(brandEntry) || []).includes('nursing')
    && /^(Maternity and nursing|Nursing)\b/i.test((brandEntry && brandEntry.fit_note) || '');
}

/** Does this brand's recorded line match the listing's kind? */
function sellsKind(brandEntry, kind) {
  if (kind !== 'nursing' && isNursingBrand(brandEntry)) return false;
  const declared = declaredGarmentTypes(brandEntry) || [];
  return (KIND_GARMENT_TYPES[kind] || []).some((type) => declared.includes(type));
}

/**
 * Every brand that could take this shopper, best first.
 *
 * Phase 316: with `measurements` supplied (the second trigger only), key 2
 * below is replaced. Key 1 and the last key stay as they are:
 *   1. confidence tier, descending, as below.
 *   2. hasVerifiedBandFormula(), path 2, the Phase 69 gate, and NOT the bare
 *      `formula_verified_live` flag, which Hanro and Montelle carry with no
 *      formula behind it.
 *   3. brand id, alphabetically. Stable, not meaningful, as below.
 * Phase 380: a key before the formula, "the brand's own printed chart names
 * her exact size", was removed with the brands' own methods (every brand's
 * chart is kept on record only, so it named no size for anyone since Phase
 * 361). Without `measurements` the order is Phase 286's, unchanged, so the
 * first trigger names the brand it always named.
 *
 * ORDER, AND WHAT EACH KEY IS WORTH.
 *   1. confidence tier, descending. The only key that is a quality claim, and
 *      it is brands.json's own.
 *   2. `formula_verified_live === true`. A brand whose band rule was confirmed
 *      against a primary source rather than researched from prose. Phase 68
 *      already treats this as the one extra fact a confidence decision may
 *      read, so it is the same distinction, not a new one.
 *   3. brand id, alphabetically. STABLE, NOT MEANINGFUL. Two brands on the
 *      same tier with the same verification status are not ranked by anything
 *      this project can check, and inventing a third quality key (a narrower
 *      range reading as "specialist", say) would be the qualitative judgment
 *      without a checkable right answer that shelved scope item 3j. So the
 *      tie is broken by something admittedly arbitrary and stated as such,
 *      and the copy names how many equally good others there are rather than
 *      implying the one shown won something.
 *
 * @param {{band:number, cup:string, sourceBrandId:string|null, minTierRank:number, brands:object[], measurements?:{underbust:number, bust:number}|null}} input
 * @returns {object[]} brand entries, ordered
 */
function rankedDestinations(input) {
  const { band, cup, sourceBrandId, minTierRank, brands, measurements, kind } = input;
  if (!Array.isArray(brands)) return [];
  const matched = [];
  for (const entry of brands) {
    if (!entry || !entry.id) continue;
    // Same brand is not cross-brand. It is also the doorway to scope item 3j
    // (another style from the brand you are already looking at), which is
    // shelved for want of catalogue data, so this module stays out of it.
    if (sourceBrandId && entry.id === sourceBrandId) continue;
    const rank = tierRank(entry.confidence_tier);
    if (rank === null || rank < minTierRank) continue;
    const host = storeHostFor(entry);
    if (!host) continue;
    // The reverse direction, refused explicitly. See this file's header.
    if (isAmazonSourceHost(host)) continue;
    // Phase 380: the same kind of bra as the listing, by the brand's own record.
    if (kind && !sellsKind(entry, kind)) continue;
    const made = brandMakesSize(entry, band, cup);
    if (!made.covers) continue;
    matched.push({ entry, host, rank, brandCup: made.brandCup });
  }
  if (measurements) {
    matched.forEach((m) => {
      // Phase 364: only a verified rule that still sets the size counts.
      m.formulaVerified = _crHasVerifiedBandFormula(m.entry) && verifiedRuleStillSizes(m.entry);
    });
    matched.sort((a, b) => {
      if (b.rank !== a.rank) return b.rank - a.rank;
      if (b.formulaVerified !== a.formulaVerified) return b.formulaVerified ? 1 : -1;
      return a.entry.id < b.entry.id ? -1 : (a.entry.id > b.entry.id ? 1 : 0);
    });
    return matched;
  }
  matched.sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    // Phase 364: and here too, the flag counts only where the rule it verified
    // still sets the size.
    const av = (a.entry.formula_verified_live === true && verifiedRuleStillSizes(a.entry)) ? 1 : 0;
    const bv = (b.entry.formula_verified_live === true && verifiedRuleStillSizes(b.entry)) ? 1 : 0;
    if (bv !== av) return bv - av;
    return a.entry.id < b.entry.id ? -1 : (a.entry.id > b.entry.id ? 1 : 0);
  });
  return matched;
}

/**
 * The one cross-retailer suggestion to show, or null.
 *
 * Phase 316: for one of two reasons, see this file's header. Her size cannot
 * be bought here (Phase 286, destination tier at least this listing's), or it
 * can but the badge is Possible Match or Limited Data (destination tier
 * strictly above this listing's).
 *
 * ADDITIVE BY CONSTRUCTION. Nothing here is consulted by candidate selection,
 * by any confidence rating, or by the headline size. It reads a finished
 * result and either has something to add to it or does not.
 *
 * @param {object} input
 * @param {string|null} input.sourceHost - the page's hostname
 * @param {object|null} input.sourceBrandEntry - the listing's brands.json entry, null when nothing was recognised
 * @param {object|null} input.brandData - the whole parsed brands.json
 * @param {number|null} input.band - the shopper's own calculated band, unclamped
 * @param {string|null} input.cup - her own calculated cup, this project's letters
 * @param {boolean} input.sizeUnobtainableHere - this listing cannot sell that size (a substitute leads, the grid came back out-of-range, or the band was clamped out of this brand's range)
 * @param {string|null} [input.displayedConfidence] - Phase 316: the rating on the badge as the shopper sees it (popup.js's displayConfidence), null when no badge shows. Absent, the second trigger never fires
 * @param {boolean} [input.sizeFromBase] - Phase 321: band and cup are her base size, because the result shown has none of its own (routingSizeFor()). Only the confidence trigger may fire
 * @returns {{trigger:string, brandId:string, displayName:string, host:string, tier:string, bandRange:number[], cupRange:string[], destinationLabel:string, alsoCount:number, garmentTypes:string[]|null}|null}
 */
function crossRetailerSuggestion(input) {
  const opts = input || {};
  // Amazon as the SOURCE, and nothing else. A non-Amazon retailer's own
  // candidate logic is untouched by this feature, by this line.
  if (!isAmazonSourceHost(opts.sourceHost)) return null;
  // Phase 316: two triggers, and the first one wins. Her size not being
  // buyable here is the stronger fact, and its sentence and its floor are
  // Phase 286's, unchanged. Only a size that IS buyable here, under a hedged
  // rating, reaches the second.
  // Phase 321: never on a base size. See this file's header.
  const unavailable = !!opts.sizeUnobtainableHere && opts.sizeFromBase !== true;
  const hedged = !unavailable && typeof opts.displayedConfidence === 'string'
    && hedgedRatings().indexOf(opts.displayedConfidence) !== -1;
  if (!unavailable && !hedged) return null;
  if (typeof opts.band !== 'number' || !opts.cup) return null;
  // Phase 380, Stage 4 (Dan's decision): no line where the listing's kind of
  // bra is not known with confidence (listingKind()).
  const kind = listingKind(opts.listing || null);
  if (!kind) return null;

  const sourceRank = tierRank(sourceTier(opts.sourceBrandEntry || null, opts.brandData || null));
  // No readable tier on either side of the comparison means there is no
  // "at least as good as" to test, so nothing is offered.
  if (sourceRank === null) return null;
  // At least as good when her size is not here: any brand that makes it is
  // an improvement on nothing. STRICTLY better when it is here: a lateral
  // move away from a size she can buy is not an improvement, so a listing
  // already on the top tier is never routed away from on this trigger.
  const minTierRank = unavailable ? sourceRank : sourceRank + 1;

  const brands = (opts.brandData && opts.brandData.brands) || null;
  const matched = rankedDestinations({
    band: opts.band,
    cup: opts.cup,
    sourceBrandId: (opts.sourceBrandEntry && opts.sourceBrandEntry.id) || null,
    minTierRank,
    brands,
    kind,
    // Phase 316: the evidence order (see rankedDestinations()) on the second
    // trigger only. An empty object still selects it, with no chart able to
    // match, so a caller that has no measurements cannot fall back to the
    // first trigger's order by accident.
    measurements: unavailable ? null : (opts.measurements || {}),
  });
  if (!matched.length) return null;

  const best = matched[0];
  const second = unavailable ? null : secondDestination(matched);
  const answer = {
    // Which of the two triggers fired, so the copy can make the claim that
    // trigger supports: "not here, try X" and "also at X" are different claims.
    trigger: unavailable ? 'unavailable' : 'confidence',
    brandId: best.entry.id,
    displayName: best.entry.display_name || best.entry.id,
    host: best.host,
    tier: best.entry.confidence_tier,
    bandRange: soldBandRange(best.entry),
    cupRange: best.entry.cup_range.slice(),
    destinationLabel: `${opts.band}${best.brandCup}`,
    alsoCount: matched.length - 1,
    // Copied, not referenced, so a caller cannot mutate brands.json's own
    // array. null covers both "the entry does not declare the field" and "it
    // declares an empty one": neither supports a positive claim about what the
    // destination sells, and the copy has one branch for having nothing to say.
    garmentTypes: declaredGarmentTypes(best.entry),
    // Phase 316: at most one more brand, second trigger only. alsoCount still
    // counts it, so it means the same thing on both triggers.
    // Phase 321: its ranges too, now that the two are named as a short list.
    second: second ? {
      brandId: second.entry.id,
      displayName: second.entry.display_name || second.entry.id,
      host: second.host,
      tier: second.entry.confidence_tier,
      bandRange: soldBandRange(second.entry),
      cupRange: second.entry.cup_range.slice(),
      destinationLabel: `${opts.band}${second.brandCup}`,
      garmentTypes: declaredGarmentTypes(second.entry),
    } : null,
    // Phase 379: every other brand alsoCount counts, by name and store, in
    // rank order, so the popup's collapsed note can list them ("and 30 more").
    // Nothing is decided by it.
    others: matched.slice(1).filter((m) => !second || m !== second).map((m) => ({
      brandId: m.entry.id,
      displayName: m.entry.display_name || m.entry.id,
      host: m.host,
    })),
  };
  // Phase 321: set only when true, so a band/cup answer is field for field
  // what Phase 316 returned.
  if (opts.sizeFromBase === true) answer.sizeFromBase = true;
  return answer;
}

/**
 * Phase 321: the band and cup routing compares, for the result on screen.
 *
 * A band/cup result is routed from its own band and cup, exactly as Phase 316
 * did, so nothing about those listings changes. A result with no band (a
 * letter answer, or a letter conversion that did not resolve) is routed from
 * her base size, the size every letter answer is built from. Not from a base
 * size past the end of this project's ladder (there is no size to name), and
 * not for the states that say no size of this brand's applies (not a bra, the
 * brand's calculator refused her, her body is off the brand's chart): those
 * have no rating to be hedged, and routing is not how to answer them.
 *
 * @param {object|null} adjusted - styleAdjustment.js's result, as shown
 * @param {object|null} baseSize - her base size, popup.js's "Your base size"
 * @returns {{band:number|null, cup:string|null, fromBase:boolean}}
 */
function routingSizeFor(adjusted, baseSize) {
  const a = adjusted || {};
  const own = { band: a.band == null ? null : a.band, cup: a.cup == null ? null : a.cup, fromBase: false };
  if (typeof a.band === 'number') return own;
  if (a.outOfScope || a.brandChartGap) return own;
  if (!baseSize || typeof baseSize.band !== 'number' || !baseSize.cup) return own;
  if (baseSize.beyondLadder || baseSize.beyondBandLadder) return own;
  return { band: baseSize.band, cup: baseSize.cup, fromBase: true };
}

/**
 * Phase 316: never more than this many brands named in one line. One pick,
 * plus at most one clearly secondary one, the shape sizeAvailability.js's
 * selectAlternateCandidates() gives same-brand alternates under its
 * MAX_CANDIDATES. A parallel rule with its own constant, not that one:
 * sizeAvailability.js is the shopper's own-size candidate logic and is not
 * read or changed by this module.
 */
const MAX_CROSS_RETAILER_SHOWN = 2;

/**
 * The one extra brand worth naming beside the pick, or null.
 *
 * Phase 316 named one only when it tied the pick on every quality key
 * rankedDestinations() uses, so that an alphabetical accident was never
 * dressed up as a recommendation. Phase 321 names the runner-up whenever
 * there is one. Both brands have cleared the strictly-higher floor, so each is
 * a real improvement on this listing, and the pair is listed in the shipped
 * order without the copy claiming that either one won anything.
 *
 * It still follows selectAlternateCandidates()'s other rule: the second is
 * never the pick shown again. And a sister size at the pick's brand is never
 * the second: every destination this module returns already makes her own
 * size (brandMakesSize()), so a sister size there would be a worse answer at
 * the same store. A lone brand stays alone.
 *
 * @param {object[]} matched - rankedDestinations()'s answer, evidence order
 * @returns {object|null}
 */
function secondDestination(matched) {
  if (!Array.isArray(matched) || matched.length < MAX_CROSS_RETAILER_SHOWN) return null;
  const [a, b] = matched;
  if (a.entry.id === b.entry.id) return null;
  return b;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    listingKind,
    isNursingBrand,
    sellsKind,
    AMAZON_SOURCE_HOSTS,
    TIER_RANK,
    hedgedRatings,
    MAX_CROSS_RETAILER_SHOWN,
    secondDestination,
    routingSizeFor,
    isAmazonSourceHost,
    hostFromUrl,
    tierRank,
    verifiedRuleStillSizes,
    sourceTier,
    storeHostFor,
    declaredGarmentTypes,
    brandMakesSize,
    cupRangeAtBand,
    rankedDestinations,
    crossRetailerSuggestion,
  };
}
