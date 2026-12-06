/**
 * Measured — display copy for the popup's two independent signals
 *
 * Fix 6 (layout rebuild — supersedes an earlier three-badge design):
 * two compact, in-place signals, plus an always-visible per-product
 * "why" line (styleFitExplanation() below, rendered inline by popup.js
 * rather than inside a popover):
 *
 *   1. Fit — how well do these measurements sit inside the size being
 *      recommended (styleAdjustment.js's/chartMatcher.js's
 *      `confidence`, a four-tier Great/Good/Likely/Uncertain scale —
 *      Fix 4), displayed as Best/Strong/Possible Match or Limited Data.
 *      Hover/tap shows a small, FIXED legend explaining all four tiers
 *      (chartMatcher.js's confidenceTierLegend()) — this badge's own
 *      popover is that legend, not a per-product sentence.
 *
 *      How much this listing published is a separate signal from that
 *      tier (they were one blended number until a later phase: a
 *      retailer publishing two measurement columns could reach a tier
 *      an equally well positioned single-column match could not, for a
 *      reason unrelated to the shopper's own fit). It is reported by
 *      qualityDetailText(), inside the "How Measured calculated this"
 *      panel rather than on the surface, alongside the attribute clause
 *      that was routed there for the same reason. Supporting detail,
 *      never a second rating, and the word "confidence" appears in
 *      neither.
 *   2. Availability — is this size actually purchasable on THIS
 *      listing (sizeAvailability.js's/alphaSizeAvailability.js's
 *      status). NOT a confidence level, a gate — its own visual
 *      language entirely, never sharing icons or color logic with the
 *      Confidence badge.
 *
 * Pure UI copy, kept in its own testable module (not popup.js, which
 * has top-level DOM/chrome API calls and can't be safely require()'d
 * in Node) following the same guarded-module.exports pattern as every
 * other pure module here.
 */

// Phase 333: Phase 239's "never made" sentence, reused for the availability
// tooltip rather than written a second time. popup.html loads it first.
const _bcVariantFeed = (typeof module !== 'undefined' && module.exports) ? require('./shopifyVariantFeed') : null;
const _bcVariantFeedFactText = _bcVariantFeed ? _bcVariantFeed.variantFeedFactText : (typeof variantFeedFactText === 'function' ? variantFeedFactText : null);

// Phase 335: the rating's own two cut-offs, so the "why" sentence and the
// badge above it are written to one definition rather than two. popup.html
// loads src/chartMatcher.js before this file; in Node it is required.
const _bcChartMatcher = (typeof module !== 'undefined' && module.exports) ? require('./chartMatcher') : null;
// Phase 380: the card's limits and number words are in src/sizingConstants.js.
const _bcK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
const CHART_TIER_CENTRED = _bcChartMatcher ? _bcChartMatcher.TIER_SCORE_CENTRED : TIER_SCORE_CENTRED;
const CHART_TIER_COMFORTABLE = _bcChartMatcher ? _bcChartMatcher.TIER_SCORE_COMFORTABLE : TIER_SCORE_COMFORTABLE;
// Phase 344: and the third, below which the badge reads Limited Data.
const CHART_TIER_POSSIBLE = _bcChartMatcher ? _bcChartMatcher.TIER_SCORE_POSSIBLE : TIER_SCORE_POSSIBLE;
// Phase 382 (C7): the position below which she is near a size's edge.
const CHART_NEAR_EDGE = _bcChartMatcher ? _bcChartMatcher.NEAR_EDGE_POSITION : NEAR_EDGE_POSITION;
// Phase 373: the distance a body outside every range sits from the closest
// size, in words, written once for the "why" line and the refusal.
const _bcChartMissPhrase = _bcChartMatcher ? _bcChartMatcher.chartMissPhrase : chartMissPhrase;

/**
 * A later copy review replaced the whole tier vocabulary: "Great" vs.
 * "Good" didn't read as clearly ranked. This is purely a display-copy
 * change on top of the SAME underlying confidence values
 * (chartMatcher.js's getChartConfidence() and styleAdjustment.js's
 * getConfidence() still return the same 'Great match' | 'Good match' |
 * 'Likely fits' | 'Uncertain, check size chart' strings — only what's
 * displayed for each changed).
 *
 * This phase revised two of the four. "Worth Trying" was advice rather
 * than a description of the result, and sat oddly beside three labels
 * that all describe a match; "Possible Match" answers the same question
 * the other three answer. "Low Confidence" was the last user-facing
 * string carrying the word "confidence", which this phase removes
 * everywhere: this badge now answers only "how well does this size fit
 * you", and the calculation panel (qualityDetailText()) separately
 * answers "how much did this listing tell us". One word implying a
 * single blended score is exactly what that split exists to undo.
 *
 * @param {string} confidence - styleAdjustment.js's/chartMatcher.js's
 *   'Great match' | 'Good match' | 'Likely fits' | 'No style detected' | 'Uncertain, check size chart'
 * @returns {string} the current copy of record — word-for-word, not paraphrased
 */
function styleFitBadgeText(confidence) {
  // Phase 430 (the rating rework, Dan's decision 1 of 2026-10-12): a plain ladder,
  // Best, Strong, Good and Fair Match, where the lowest still sounds like a real
  // answer, not an error. 'Likely fits' read "Possible Match" and the lowest
  // "Limited Data" until then; the internal values are unchanged.
  if (confidence === 'Great match') return 'Best Match';
  if (confidence === 'Good match') return 'Strong Match';
  if (confidence === 'Likely fits') return 'Good Match';
  if (confidence === 'No style detected') return 'Base size, no adjustment';
  // Phase 66: not a fit rating at all. "Limited Data" would say we
  // lacked information, when in fact the information was clear and the
  // answer is that bra sizing does not apply to this garment.
  if (confidence === 'Not sized like a bra') return 'Not a bra size';
  // Phase 507 (Dan's answers, ANSWERS_507_GIRLS.md): a girls' bra listing.
  // Not a fit rating either: the listing is sold in girls' sizes, and Measured
  // Size sizes women's bras (styleModifiers.json girlsSizes).
  if (confidence === 'Sold in girls sizes') return "Girls' sizes";
  // Phase 86 (item 3b): also not a fit rating. "Limited Data" would be
  // wrong in the same way it would be above: the data was fine, the
  // measurements were clear, and the answer is that this person's size
  // is past the end of the ladder this app can name. Falling through to
  // the default here would have been the quiet failure all over again,
  // because "Limited Data" reads as a hedge on a real answer rather than
  // as the absence of one.
  // Phase 433 (the final audit's S8): renamed from "Beyond our range", a note about us.
  if (confidence === 'Beyond supported sizes') return 'Outside standard sizes';
  // ITEM 3c: a THIRD non-rating, and it is deliberately not the one above.
  // "Beyond our range" says this app cannot name the size. That is false here
  // — the size is known and is being shown. What is true is that this brand's
  // band range stops short of it, which is a fact about the shop, not about
  // the shopper or about us. Reusing 3b's badge would have told her she is
  // unsizeable when she is simply in the wrong store, so this gets its own
  // words for the same reason Phase 66 and Phase 86 each did.
  if (confidence === "Outside this brand's range") return 'Not carried here';
  // Phase 308: two more non-ratings, and neither is "Not carried here". The
  // brand's printed chart has no cell for the body, which is a fact about the
  // chart: Calvin Klein and Savage X Fenty sell many of these sizes, they just
  // never say who they are for. The second is a bust between two rows the
  // chart prints, where both rows' sizes are shown and neither is picked.
  if (confidence === "Not on this brand's chart") return 'Not on their chart';
  if (confidence === "Between this brand's chart rows") return 'Between chart sizes';
  return 'Fair Match';
}

/**
 * Phase 430 (Dan's decision 1): the badge names before the rating rework, as a
 * saved answer, a report or a test page may still carry them, read as today's.
 * "Possible Match" is today's Good Match and "Limited Data" today's Fair Match;
 * Best and Strong Match kept their names.
 */
// Phase 433: and "Beyond our range", renamed "Outside standard sizes" (the final audit's S8).
const BADGE_NAMES_BEFORE_430 = Object.freeze({ 'Possible Match': 'Good Match', 'Limited Data': 'Fair Match', 'Beyond our range': 'Outside standard sizes' });

// Phase 430's stock line where stock wasn't read was retired (Dan, 2026-11-20, Phase 512: where stock is unknown the card
// says nothing about stock), and Phase 534 (the review of PRE_FINAL_BUILD.md, B4) took its unused constant out: no code holds the
// line as a string (the extension's comments still name it), so the site's and the fit API's bundles carry none of it.

/**
 * Phase 451 (Dan, release 1.0.4 rebuilt, item 1b): the stock line for a size the
 * listing doesn't make (its own range, rows or size list leave it out: Warner's at
 * Amazon), in place of "Not available here", which stays for a size sold out or not
 * found. Every reader of the stock line takes both as a refusal
 * (benchmark/lib/scoring.js, promises.js, audits/live-checklist.js).
 */
const NOT_MADE_HERE_LABEL = 'Not made here';

/**
 * Phase 453 (Dan, 2026-10-20): one definition of "too far". Every refusal that
 * names a closest size more than one step from hers (sizingConstants.js
 * MAX_LEAD_STEPS, sizeSteps()) says it in these words, her sister size one cup off
 * and two bands away included; a size within one step leads instead.
 */
const TOO_FAR_TO_RECOMMEND = 'too far from your size to recommend';

/**
 * A badge name as shown today: an old name (BADGE_NAMES_BEFORE_430) as its new
 * one, any other unchanged.
 *
 * @param {string|null} name
 * @returns {string|null}
 */
function currentBadgeName(name) {
  return (name && Object.prototype.hasOwnProperty.call(BADGE_NAMES_BEFORE_430, name)) ? BADGE_NAMES_BEFORE_430[name] : name;
}

/**
 * How much this listing actually gave us to work with, worded for the
 * "How Measured calculated this" panel.
 *
 * The signal itself is unchanged and still correct. Where it rendered
 * was not: it went out as an always-visible line directly under the
 * badge, which put "Basic chart" on the surface of an otherwise
 * confident result with nothing a shopper could do about it. This
 * project's rule is one clean primary line with the supporting detail
 * one click away, and the attribute clause was routed into that same
 * panel for exactly this reason. Same answer here.
 *
 * The copy changed with the placement, and had to. As a bare token
 * under the badge, "Limited data" sat directly beneath a badge reading
 * "Limited Data" and said the same thing twice in two registers. Inside
 * the panel it is one of a list of dt/dd steps whose values are already
 * short explanatory sentences ("+1 cup. Push-up styles typically need
 * this adjustment."), so it says what was consulted instead of naming a
 * category. That reads as a real answer, and it cannot collide with the
 * badge, because it no longer repeats it.
 *
 * Takes either chartMatcher.js's chartQuality (a real per-listing chart
 * was read) or styleAdjustment.js's detailQuality (no chart, so the
 * product's own details are what was read). The two vocabularies stay
 * separate on purpose: a cup-shift result must never be described with
 * chart wording, because no chart was consulted.
 *
 * The "Limited data" wording covers both ways that value is produced (a
 * chart that could not be read, and a chart that covered nothing), since
 * the value alone does not distinguish them and the copy must be true
 * for both.
 *
 * A whitelist rather than a pass-through. This string goes on screen, so
 * an unrecognised value renders NOTHING rather than leaking an internal
 * token into the popup, and a result with no quality signal at all (a
 * grid-only re-badge, an unidentified style) gets null and contributes
 * no step, rather than a guess about evidence that was never gathered.
 *
 * @param {string|null|undefined} quality
 * @returns {string|null} display text, or null when there is nothing honest to say
 */
const QUALITY_DETAIL_TEXT = {
  'Detailed chart': "This listing's own size chart, which gave two measurements that agreed.",
  // Phase 382 (Dan's decision at the merge of Phase 380, C17): the two cases
  // 'Basic chart' covered, each said plainly (chartMatcher.js chartQualityFor()).
  'Basic chart': "This listing's chart gives one measurement per size.",
  // Phase 383 (Dan's decision at the merge of Phases 381 and 382): a chart
  // listing bra sizes per letter ("S: 32C, 34B, 36A"), in his words.
  'Chart of bra sizes': "This listing's chart lists the bra sizes each letter fits.",
  'Chart, near a size edge': "Your measurements are near the edge of a size on this listing's chart.",
  'Limited data': "This listing's own size chart, which couldn't be used for your measurements.",
  'Confirmed product details': "The retailer's own product details, which named this style outright.",
  'Estimated from description': 'The product description, which this style was estimated from.',
};

function qualityDetailText(quality) {
  if (typeof quality !== 'string') return null;
  return QUALITY_DETAIL_TEXT[quality] || null;
}

/**
 * Phase 350: the calculation panel's "Your base size" value. For a brand
 * shown in its own cup letters (src/cupDisplay.js) the panel named her base
 * size as the brand prints it, "32F" on SKIMS, while the popup's own
 * "Your base size" caption below names the same size in this project's
 * letters, "32DDD". Two values under one label, with nothing joining them,
 * read as two different answers. So a converted label now says whose
 * letters it is in, and which of the caption's cup letters its own letter
 * is: "32F, in SKIMS's own cup letters. SKIMS's F is the standard US DDD."
 * It names the two CUP letters and never the caption's whole size, because
 * Phase 178 keeps any size in this project's letters off the card (a
 * shopper reading "32DDD" there could pick a different button on the page).
 * Every other brand's label is unchanged, because it is already the caption's.
 *
 * Phase 408 (Dan's decision, 2026-10-09): the whole size is named now, as the
 * rest of the card names it, always saying which label is this listing's:
 * "32F here (your 32DDD), in SKIMS's own cup letters. SKIMS's F is the standard
 * US DDD." (storeLabelFor()).
 *
 * @param {{label:string, band:number|null, cup:string|null}} baseSize - the base size in this project's letters, as the caption shows it
 * @param {string} shownLabel - the same size as the panel shows it (showLabel())
 * @param {string|null} brandDisplayName
 * @returns {string}
 */
function baseSizeStepText(baseSize, shownLabel, brandDisplayName) {
  const internalLabel = baseSize && baseSize.label;
  if (!internalLabel || !shownLabel || shownLabel === internalLabel) return shownLabel || internalLabel;
  const brand = (brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '');
  const whose = brand ? `${possessiveName(brand)}` : "this brand's";
  // Phase 408: her base size named with it, the way the rest of the card connects them.
  const labelled = (baseSize.band != null && baseSize.cup) ? storeLabelFor(internalLabel, shownLabel) : null;
  const lead = `${labelled ? labelled.named : shownLabel}, in ${whose} own cup letters.`;
  const band = baseSize.band == null ? '' : String(baseSize.band);
  if (!band || !baseSize.cup || !shownLabel.startsWith(band) || internalLabel !== band + baseSize.cup) return lead;
  const theirCup = shownLabel.slice(band.length);
  return `${lead} ${brand ? `${possessiveName(brand)}` : 'Its'} ${theirCup} is the standard US ${baseSize.cup}.`;
}

/**
 * Phase 308: the same step for a body the brand's own printed chart has no cell
 * for (styleAdjustment.js's brandChartGap result), at Calvin Klein, Savage X
 * Fenty and ShapellX. For a bust between two rows the chart prints, it names
 * both rows.
 *
 * @param {{matchDetail?: object}|null} factors - getAdjustedSize()'s confidenceFactors
 * @returns {string|null} null for every result that is not a chart gap
 */
function brandChartGapDetailText(factors) {
  const matchDetail = factors && factors.matchDetail;
  if (!matchDetail || matchDetail.type !== 'brandChartGap') return null;
  // Phase 373: this listing's own chart, which has no size within reach of her
  // measurements (styleAdjustment.js listingChartOutsideResult()).
  const outside = matchDetail.listingChartOutside;
  if (outside) {
    // Phase 433 (S-9): its closest sold out here, the closest in stock named (decideAnswer.js withChartClosestStock()).
    if (outside.closest && outside.soldOut) {
      return `This listing's own size chart has no size for your measurements; its closest is ${outside.closest}, sold out here.${outside.closestInStock ? ` Closest in stock: ${outside.closestInStock}.` : ''} The size above is yours from your measurements, not one of this listing's sizes.`;
    }
    return outside.closest
      ? `This listing's own size chart has no size for your measurements; its closest is ${outside.closest}. The size above is yours from your measurements, not one of this listing's sizes.`
      : "This listing's own size chart has no size for your measurements. The size above is yours from your measurements, not one of this listing's sizes.";
  }
  const brand = matchDetail.brandDisplayName || 'This brand';
  // Phase 332: an underbust-only letter chart whose two rows both hold her
  // underbust (Bluebella prints every shared endpoint in both rows).
  const underbustRows = matchDetail.underbustRows;
  if (underbustRows && underbustRows.refused === 'two-rows') {
    const [a, b] = underbustRows.rows;
    return `${possessiveName(brand)} size chart puts your underbust in two sizes at once, ${a.label} (${a.min}-${a.max}") and ${b.label} (${b.min}-${b.max}"). The size above is yours from your measurements, not ${_bcK.withArticle(brand)} size.`;
  }
  return `${possessiveName(brand)} size chart has no size for your measurements. The size above is yours from your measurements, not ${_bcK.withArticle(brand)} size.`;
}

/**
 * CSS class for the Style-fit badge — see popup.css's tier color-
 * mapping comment for the deliberate confident/neutral/low-confidence
 * reasoning behind each mapping.
 *
 * @param {string} confidence - same values styleFitBadgeText() takes
 * @returns {string} a .confidence* CSS class name
 */
function confidenceClass(confidence) {
  if (confidence === 'Great match') return 'confidenceGreat';
  if (confidence === 'Good match') return 'confidenceGood';
  if (confidence === 'Likely fits') return 'confidenceLikely';
  if (confidence === 'No style detected') return 'confidenceNeutral';
  // Phase 66: neutral rather than uncertain, for the same reason as the
  // label above. Reuses an existing class; no new CSS.
  if (confidence === 'Not sized like a bra') return 'confidenceNeutral';
  // Phase 507: neutral, the same reasoning: a girls' listing, not a fit judgement.
  if (confidence === 'Sold in girls sizes') return 'confidenceNeutral';
  // Phase 86: neutral, same reasoning. This is not a low-confidence fit
  // judgement; it is not a fit judgement. Reuses an existing class.
  if (confidence === 'Beyond supported sizes') return 'confidenceNeutral';
  // ITEM 3c: neutral, same reasoning again. Not a weak fit judgement; not a
  // fit judgement. Reuses an existing class; no new CSS.
  if (confidence === "Outside this brand's range") return 'confidenceNeutral';
  // Phase 308: neutral, same reasoning, for both chart-gap states.
  if (confidence === "Not on this brand's chart" || confidence === "Between this brand's chart rows") return 'confidenceNeutral';
  return 'confidenceUncertain';
}

/**
 * The two style keys whose real English spelling is hyphenated, which
 * the generic camelCase split below cannot know about: it produced
 * "t shirt" and "push up". Both appear inside user-facing sentences
 * ("Push up bras typically need extra room"), so this is rendered copy,
 * not an internal label. Deliberately only the exceptions rather than a
 * full per-style table, so a new style still needs no entry here.
 *
 * Phase 222: listingLetterSized too, which would otherwise read "listing
 * letter sized styles are sold in S/M/L".
 *
 * Phase 260: and listingBrandSized, whose sentences say "sold in the brand's
 * own numbered sizes" rather than "listing brand sized".
 */
const HYPHENATED_STYLE_NAMES = {
  tShirt: 't-shirt',
  pushUp: 'push-up',
  listingLetterSized: 'letter-sized',
  listingBrandSized: "brand's own numbered sizes",
};

/**
 * 'sportsCompression' -> 'sports compression', 'pushUp' -> 'push-up',
 * 'bralette' -> 'bralette' — turns a camelCase styleKey into readable
 * words for use inside a sentence.
 */
function humanizeStyleKey(styleKey) {
  if (HYPHENATED_STYLE_NAMES[styleKey]) return HYPHENATED_STYLE_NAMES[styleKey];
  return (styleKey || '').replace(/([A-Z])/g, ' $1').toLowerCase().trim();
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

// Phase 323: the subject a style sentence opens with, "Push-up bras" or
// "Plunge styles", capitalized as a whole. Capitalizing the style name alone
// left the sentence to start with the noun whenever there was no style to
// name: a band-clamped result carries no styleKey, and its "why" line read
// " bras run true to your calculated size", leading space and all.
function styleSubject(humanized, noun) {
  return capitalize(`${humanized} ${noun}`.trim());
}

/**
 * Fix 3 (real bug): the previous version of this function explained
 * the app's own DETECTION MECHANISM ("this was detected from the
 * retailer's own structured product data, but this style needs a full
 * cup-letter adjustment") — half of every sentence was about how the
 * system arrived at an answer, not anything a customer needs to make a
 * sizing decision. This composes toward a different, consumer-facing
 * question instead: where do YOUR measurements actually land relative
 * to THIS retailer's sizing, and what does that mean for fit. Still
 * composed from the real per-calculation signals (never fixed
 * boilerplate keyed to a label) — see matchDetail's three shapes below
 * for exactly what varies and why.
 */
function composeChartMatchPositionExplanation(matchDetail) {
  const { matchType, pairMatchType, dimensionPositions, ambiguousChart, bucketLabel, nearestMatch } = matchDetail;
  const positions = Object.values(dimensionPositions);
  const minPosition = Math.min(...positions);
  // Phase 322: the other letter this retailer's own chart puts her next to
  // (chartMatcher.js's boundaryAlternate()), present only where one of the
  // boundary sentences below applies. Each of them already said "a different
  // size may fit better"; with a letter on hand it says which, and why it is
  // worth a try, in the owner's approved letter-size voice.
  const alternate = matchDetail.boundaryAlternate || null;
  const nudge = alternate ? chartAlternateNudge(alternate) : null;
  // Phase 335: the number the badge above this sentence was rated on. See the
  // two strength sentences at the end for why it is read rather than the raw
  // position; the raw position is the fallback for a matchDetail without it.
  const ratedScore = typeof matchDetail.chartScore === 'number' ? matchDetail.chartScore : minPosition;
  // Phase 344: a match the badge calls Limited Data. Every sentence below
  // describes where she sits on this retailer's own chart, and read alone
  // each one sounded like a clear placement, under a badge whose legend says
  // the listing gave too little "for a reliable comparison". Phase 335 found
  // it live on 7 of 45 cases. Under that badge, each sentence keeps the fact
  // (the sizes named, which is closer, the letter worth trying) and says what
  // the badge says: the chart cannot reliably place her. Copy only. The cut
  // is getChartConfidence()'s own, so the sentence changes exactly where the
  // badge already reads Limited Data and nowhere else.
  const limited = ratedScore < CHART_TIER_POSSIBLE;
  // Phase 382 (C1): another size exactly as close (chartMatcher.js tiedWith).
  // The chart's print order picked between them, so neither is "the closer":
  // the sentences below say the two are equally close instead.
  const tiedWith = matchDetail.tiedWith && matchDetail.tiedWith !== bucketLabel ? matchDetail.tiedWith : null;
  const equally = tiedWith ? `${bucketLabel} and ${tiedWith} are equally close` : null;

  // Phase 23: no bucket on this chart actually contained these
  // measurements; they landed in a gap between two adjacent sizes.
  // Say that plainly rather than implying the chart confirmed this
  // size, and rather than the old "sits near the edge" wording, which
  // described a different situation entirely.
  //
  // Phase 373, Part 1 (Dan's decision): a body outside every range is rated
  // Limited Data at most (chartMatcher.js NEAR_MISS_SCORE_CEILING), and the
  // sentence names how far outside the closest size she is. A matchDetail
  // built without the distance keeps the sentences below.
  //
  // Phase 453 (Dan's brief, item 2b: Old Navy's "Why" for an edge between rows): which
  // size is the closer fit, in plain words, the distance in whole and half inches
  // (chartMissPlainPhrase()), never "can't reliably place you". Was "M is the closer
  // fit: your underbust, 32", is 0.3" above its underbust range, which ends at 31.8"".
  const missPhrase = nearestMatch ? chartMissPlainPhrase(matchDetail.nearestMisses) : null;
  if (nearestMatch && missPhrase) {
    return nudge
      ? `Your measurements fall between ${bucketLabel} and ${alternate.label} on this retailer's own chart, outside both. ${equally || `${bucketLabel} is the closer fit`}: ${missPhrase}. ${nudge}`
      : `Your measurements fall outside every size on this retailer's own chart. ${equally || `The closest is ${bucketLabel}`}: ${missPhrase}.`;
  }
  if (nearestMatch) {
    if (limited) {
      return nudge
        ? `Your measurements fall between ${bucketLabel} and ${alternate.label} on this retailer's own chart. ${equally || `${bucketLabel} is the closer fit`}. ${nudge}`
        // Phase 453: the edge forms say which size is closer, never "can't reliably place you".
        : `Your measurements fall between sizes on this retailer's own chart; ${equally || `${bucketLabel} is the closest`}.`;
    }
    return nudge
      ? `Your measurements fall between ${bucketLabel} and ${alternate.label} on this retailer's own chart, and ${equally || `${bucketLabel} is the closer`}. ${nudge}`
      : `Your measurements fall between sizes on this retailer's own chart, and ${equally || `${bucketLabel} is the closest`}.`;
  }

  if (matchType === 'pair' && pairMatchType === 'sister' && matchDetail.sisterListed) {
    // Phase 447 (Dan's brief, item 1.3): the chart the shopper can open lists
    // bra sizes, and the sentence names the sister size it lists for her, and
    // what it means for her band, never an unnamed "true sister size" nor
    // "isn't listed for" a letter.
    const sister = matchDetail.sisterListed;
    const sisterBand = parseInt(sister, 10);
    const diff = typeof matchDetail.baseBand === 'number' && Number.isFinite(sisterBand) ? (sisterBand - matchDetail.baseBand) / 2 : 0;
    const words = _bcK.NUMBER_WORDS;
    const bands = diff ? `, ${words[Math.abs(diff)] || Math.abs(diff)} band size${Math.abs(diff) === 1 ? '' : 's'} ${diff > 0 ? 'larger' : 'smaller'},` : '';
    const feel = diff ? `the cups should fit, but the band may feel ${Math.abs(diff) === 1 ? 'a little ' : ''}${diff > 0 ? 'loose' : 'tight'}` : 'the cups should fit';
    if (nudge) {
      const other = alternate.pair && alternate.pair !== sister ? `and ${alternate.pair}, your other sister size, under ${alternate.label}` : `and also under ${alternate.label}`;
      return `This listing's size chart doesn't list your size. It lists your sister size ${sister} under ${bucketLabel} ${other}${limited ? ", so it can't reliably place you in either" : ''}. ${nudge}`;
    }
    return limited
      ? `This listing's size chart doesn't list your size, only your sister size ${sister}${bands} under ${bucketLabel}, so it can't reliably place you. ${capitalize(feel)}.`
      : `This listing's size chart doesn't list your size. It lists your sister size ${sister}${bands} under ${bucketLabel}, so ${feel}.`;
  }
  if (matchType === 'pair' && pairMatchType === 'sister') {
    // Phase 322: her sister sizes are listed under two letters, so the chart
    // itself splits her between them; the code picked the first it lists.
    // Phase 447: a match detail saved before the sister size was carried
    // (sisterListed) still says it without "isn't listed for" a letter.
    if (limited) {
      return nudge
        ? `This listing's size chart doesn't list your size, and it lists a sister size of yours under both ${bucketLabel} and ${alternate.label}, so it can't reliably place you in either. ${nudge}`
        : `This listing's size chart doesn't list your size, only a sister size of yours under ${bucketLabel}, so it can't reliably place you.`;
    }
    return nudge
      ? `This listing's size chart doesn't list your size. It lists a sister size of yours under ${bucketLabel} and also under ${alternate.label}. ${nudge}`
      : `This listing's size chart doesn't list your size. It lists a sister size of yours under ${bucketLabel}, so the cups should fit.`;
  }

  if (ambiguousChart) {
    if (limited) {
      return nudge
        ? `Your measurements sit close to the boundary between ${bucketLabel} and ${alternate.label} on this retailer's own chart. ${equally || `${bucketLabel} is the closer fit`}, and ${nudge}`
        : `Your measurements sit close to the boundary between two sizes on this retailer's own chart. ${equally || `${bucketLabel} is the nearer of the two`}.`;
    }
    return nudge
      ? `Your measurements sit close to the boundary between ${bucketLabel} and ${alternate.label} on this retailer's own chart. ${equally || `${bucketLabel} is the closer fit`}, and ${nudge}`
      : `Your measurements sit close to the boundary between two sizes on this retailer's own chart. ${equally || `${bucketLabel} is the nearer of the two`}.`;
  }

  // Phase 335: these two sentences claim a strength, so they are decided by
  // the same number, and at the same two cut-offs, as the badge above them.
  //
  // They used to branch on the raw weakest position at 0.9 and 0.6, while
  // getChartConfidence() rated the badge on that position MINUS its penalties
  // (0.3 for a bucket 4+ inches wide, 0.25 for an ambiguous chart) at 0.9 and
  // 0.75. So the sentence could outrank its own badge in two ways, and did:
  // a weakest position of 0.667, no penalty, read "fall comfortably within"
  // under "Possible Match" (Old Navy, live, Phase 322's example), and any
  // penalised match could read the same or better under a lower tier still.
  // `chartScore` is styleAdjustment.js's copy of the rated score; the raw
  // position is the fallback for a matchDetail built without it, scored at
  // these same cut-offs so there is only ever one rule.
  //
  // No tier boundary moved. A match that no longer says "comfortably within"
  // is one the badge already called a Possible Match, whose own legend says
  // "near the edge of this size" — which is the sentence it falls to.
  if (ratedScore >= CHART_TIER_CENTRED) {
    return `Your measurements are right in the middle of this retailer's ${bucketLabel} size, making it a confident match.`;
  }
  if (ratedScore >= CHART_TIER_COMFORTABLE) {
    return `Your measurements fall comfortably within this retailer's ${bucketLabel} size.`;
  }
  // Phase 382 (C7): rated below Strong Match only because the size's range is
  // 4" or wider, with her nowhere near its edge. "Near the edge" was false
  // there: a body dead centre of a widened 4" range read it.
  if (matchDetail.wideRange && !ambiguousChart && minPosition >= CHART_NEAR_EDGE) {
    return limited
      ? `Your measurements fall within this retailer's ${bucketLabel} size, but its range is wide, so its own chart can't reliably place you in it.`
      : `Your measurements fall within this retailer's ${bucketLabel} size.`;
  }
  if (limited) {
    // Phase 373, Part 1 (Dan's decision): a body near the line between two
    // sizes keeps Limited Data, and the sentence names both sizes first.
    return nudge
      ? `You're between ${bucketLabel} and ${alternate.label} on this retailer's own chart: your measurements sit near the edge of its ${bucketLabel}, next to its ${alternate.label}. ${nudge}`
      : `Your measurements sit near the edge of this retailer's ${bucketLabel} size.`;
  }
  return nudge
    ? `Your measurements sit near the edge of this retailer's ${bucketLabel} size, next to its ${alternate.label}. ${nudge}`
    : `Your measurements sit near the edge of this retailer's ${bucketLabel} size.`;
}

/**
 * Phase 453 (Dan's brief, item 2b): how far outside a chart size her measurements
 * are, in plain words: whole and half inches ("half an inch", "an inch and a half"),
 * "about" where that rounds, "just" under a quarter inch, never tenths of an inch
 * (chartMatcher.js chartMissPhrase() keeps them for the refusals' sentences).
 * "your underbust is about half an inch above its range, and your bust is half an
 * inch above its range".
 *
 * @param {Array<{dimension:string, value:number, miss:number, side:string, printedValue?:number}>} misses
 * @returns {string|null}
 */
function chartMissPlainPhrase(misses) {
  if (!Array.isArray(misses) || !misses.length) return null;
  const words = _bcK.NUMBER_WORDS;
  const amount = (n) => {
    const half = Math.round(n * 2) / 2;
    if (half === 0) return 'just';
    const whole = Math.floor(half);
    const isHalf = half !== whole;
    const said = whole === 0 ? 'half an inch'
      : whole === 1 ? (isHalf ? 'an inch and a half' : 'an inch')
        : `${words[whole] || whole}${isHalf ? ' and a half' : ''} inches`;
    return `${Math.abs(half - n) > 0.01 ? 'about ' : ''}${said}`;
  };
  return misses.map((m) => {
    const miss = typeof m.printedValue === 'number' ? Math.abs(m.value - m.printedValue) : m.miss;
    const where = typeof m.printedValue === 'number' ? `the ${m.dimension} it prints` : 'its range';
    return `your ${m.dimension} is ${amount(miss)} ${m.side} ${where}`;
  }).join(', and ');
}

/**
 * Phase 322: why the other letter is worth a try, in the letter-size
 * sentences the owner approved for Nearby sizes
 * (PHASE_NEXT_DESCRIPTIVE_SISTER_SIZE_COPY.md, "Reference voice"): the next
 * size up gives more room, the next size down a closer fit. The "same style"
 * clause is dropped, since nothing here offers a different style.
 *
 * @param {{label:string, direction:'up'|'down'}} alternate
 * @returns {string|null}
 */
function chartAlternateNudge(alternate) {
  if (!alternate || !alternate.label) return null;
  if (alternate.direction === 'up') return `${alternate.label} is worth trying if you'd like a little more room to move.`;
  if (alternate.direction === 'down') return `${alternate.label} is worth trying if you'd like a closer, more fitted feel.`;
  return null;
}

/**
 * Phase 328: the Nearby sizes row for a letter the "why" line has already
 * given its reason for, as a plain size option. Read live on Old Navy's
 * boundary cards (Phase 318-326 merged-tree record): the "why" line ended "L is
 * worth trying if you'd like a little more room to move." and the first row
 * read "L: Worth trying if you'd like a little more room to move, in the next
 * size up." The owner kept the "why" line, as the more informative of the two.
 *
 * Phase 444 (Dan's brief, 2026-10-18): that made the card read backwards. A
 * Target bralette: "Between M and L on this chart; M is closer.", then under
 * "See nearby sizes" "L: The next size up." and "S: Worth trying if you'd like
 * a closer, more fitted feel." She is between M and L, so L, the other of the
 * two, keeps its "worth trying" sentence, in its own direction; a letter
 * further away is a plain size option, never the warmer one. These are now
 * the further letter's words.
 */
const NEARBY_PLAIN_REASON = Object.freeze({
  'size-up': 'One size up.',
  'size-down': 'One size down.',
});

/**
 * Which Nearby row the "why" line on screen already argues for: the chart's
 * other letter (matchDetail.boundaryAlternate), but only where the sentence
 * shown really carries chartAlternateNudge()'s reason. A size the shopper chose
 * replaces the "why" line, and some boundary cards show none, so the text on
 * screen decides rather than the match detail alone.
 *
 * @param {string|null} whyLineText - the "why" line as rendered
 * @param {object|null} matchDetail
 * @returns {{label:string, relation:'size-up'|'size-down'}|null}
 */
function whyLineArguedAlternate(whyLineText, matchDetail) {
  const alternate = matchDetail ? matchDetail.boundaryAlternate : null;
  const nudge = chartAlternateNudge(alternate);
  if (!nudge || !whyLineText || !whyLineText.includes(nudge)) return null;
  return { label: alternate.label, relation: alternate.direction === 'up' ? 'size-up' : 'size-down' };
}

/**
 * Phase 449 (Dan's answer 9 at the merge of Phase 448: each thing said once).
 * The card's edge line ("You're on the edge between M and L; L is worth trying
 * if you'd like more room.", chartBetweenCardLine()) argues for the chart's
 * other letter as the "why" line's nudge did, so where the card shows it, the
 * "why" line no longer says it (whyWithoutCardLineNudge()), and the Nearby rows
 * read the argued letter from the card's line instead.
 *
 * @param {string|null} cardLineText - the card's line as rendered
 * @param {object|null} matchDetail
 * @returns {ReturnType<typeof whyLineArguedAlternate>}
 */
function cardLineArguedAlternate(cardLineText, matchDetail) {
  const line = chartBetweenCardLine(matchDetail);
  if (!line || !cardLineText || !cardLineText.includes(line)) return null;
  const alternate = matchDetail.boundaryAlternate;
  if (!line.includes(`${alternate.label} is worth trying`) || !chartAlternateNudge(alternate)) return null;
  return { label: alternate.label, relation: alternate.direction === 'up' ? 'size-up' : 'size-down' };
}

/**
 * Phase 449: the "why" line without chartAlternateNudge()'s sentence where the
 * card's line already says it (cardLineArguedAlternate()). The rest stays: where
 * her measurements sit on the chart, and which size is the closer. "M is the
 * closer of the two, and L is worth trying ..." ends at "two.".
 *
 * @param {string} whyLineText
 * @param {string|null} cardLineText
 * @param {object|null} matchDetail
 * @returns {string}
 */
function whyWithoutCardLineNudge(whyLineText, cardLineText, matchDetail) {
  if (!whyLineText || !cardLineArguedAlternate(cardLineText, matchDetail)) return whyLineText;
  const nudge = chartAlternateNudge(matchDetail.boundaryAlternate);
  if (whyLineText.includes(`, and ${nudge}`)) return whyLineText.replace(`, and ${nudge}`, '.');
  if (whyLineText.includes(` ${nudge}`)) return whyLineText.replace(` ${nudge}`, '').trim();
  return whyLineText;
}

/**
 * A Nearby row's reason: `fullReason` (popup.js's shortReasonForRelation()).
 * Phase 444: where the card says she is between two letters (the "why" line
 * argues for the chart's other letter), that letter's row keeps its reason,
 * and every other letter row, one size the other way, is the plain option
 * (NEARBY_PLAIN_REASON), so the warmer sentence goes only to the second of
 * her two sizes. Band/cup rows are never changed: each of their sentences
 * names the trade its own size makes, and no card says she is between two of
 * them.
 *
 * @param {{label:string, relation:string}} row
 * @param {string} fullReason
 * @param {ReturnType<typeof whyLineArguedAlternate>} argued
 * @returns {string}
 */
function nearbyRowReason(row, fullReason, argued) {
  if (!argued || !row || !Object.prototype.hasOwnProperty.call(NEARBY_PLAIN_REASON, row.relation)) return fullReason;
  const same = String(row.label || '').trim().toUpperCase() === String(argued.label || '').trim().toUpperCase();
  if (same && row.relation === argued.relation) return fullReason;
  return NEARBY_PLAIN_REASON[row.relation];
}

/**
 * This phase's Fix 3 (real bug, live-confirmed): this used to compose
 * the SAME "X bras typically need extra room..." generic-convention
 * sentence regardless of whether a generic style default actually
 * produced the shift, or a specific, sourced claim in THIS product's
 * own description did (matchDetail.usedProductClaim — the magnitude-
 * parser override built in an earlier phase). Two genuinely different
 * levels of evidence ("this style usually needs this" vs. "this
 * specific listing says so") were reading identically, which the
 * earlier phase that built usedProductClaim explicitly intended to be
 * distinguishable. Now: a sourced claim gets its own, differently-
 * worded sentence naming the fact that it's product-specific, not a
 * style-family convention.
 */
/**
 * Phase 496 (Dan's brief, docs/archive/FIX_RECORDS_1_0_9.md, section 3): a label in a US
 * band (24 to 59), which "in standard US sizes" may be said of. Maison Lejaby's and Livy's
 * own stores print French labels (105D), Naturana and House of Silk European ones (70E),
 * and an Italian label is a single digit (3D): none is a standard US size.
 */
function inUsBands(label) {
  return /^(2[4-9]|[3-5][0-9])(?![0-9])/.test(String(label || '').trim());
}

function composeCupShiftExplanation(matchDetail, displayBaseLabel, displayLabel) {
  const { styleKey, shiftDirection, shiftMagnitude, label, usedProductClaim, styleNote, baseLabel } = matchDetail;
  const humanized = humanizeStyleKey(styleKey);
  // Phase 178: every size these sentences name is the one on screen, in the
  // brand's own cup letters where it declares cup_display (popup.js's
  // showLabel). Phase 172 did this for its own sentence only, and the rest
  // named the size in this project's letters: a Torrid shopper read "Your size
  // here is 38G." under a 38F headline, and Torrid's 38G is the next cup up.
  // Called without them, both are the internal labels, exactly as before.
  //
  // A shown label only ever replaces one the detail already carries. The
  // beyond-ladder and band-clamped results reach this function too, with no
  // baseLabel, and their sentence names no size; a shown label must not add
  // "Your size here is" to them, naming a clamped size as the answer.
  const shownBase = baseLabel ? (displayBaseLabel || baseLabel) : baseLabel;
  const shownLabel = label ? (displayLabel || label) : label;

  // Phase 382 (S4): a listing's own claim that moved her size says so, and
  // names both sizes, where a band claim's "Why" named only her old one ("Your
  // size here is 34C." under a 36C headline). The cup claim's sentence, with
  // the band step in it too; with no style detected there is no style to name.
  if ((usedProductClaim || matchDetail.bandAdjustmentApplied) && shownBase && shownLabel && shownBase !== shownLabel) {
    const bandSteps = matchDetail.bandAdjustmentApplied ? (matchDetail.bandAdjustmentSteps || 0) : 0;
    const cupSteps = usedProductClaim ? shiftDirection * Math.max(1, Math.round(Math.abs(shiftMagnitude))) : 0;
    const step = (n, one, many) => `${n > 0 ? 'up' : 'down'} ${Math.abs(n) === 1 ? one : `${Math.abs(n)} ${many}`}`;
    const moves = [
      bandSteps ? step(bandSteps, 'a band size', 'band sizes') : null,
      cupSteps ? step(cupSteps, 'a full cup size', 'cup sizes') : null,
    ].filter(Boolean).join(' and ');
    if (moves) return `This product's own description specifies sizing ${moves}, so your ${shownBase} is shown as ${shownLabel} here.`;
  }

  if (!shiftMagnitude) {
    // This phase's Fix 3 (real bug, from a live ThirdLove minimizer):
    // this branch asserted that every zero-shift style "runs true to
    // your calculated size." For several of the eleven styles that
    // reach it, that claim is stronger than this project's own data
    // supports and in some cases contradicts it. Minimizer's own note
    // says outright that there is no reliable general rule and that the
    // product's own fit notes should be checked; mastectomy's defers to
    // a certified fitter. Flattening those into "runs true to size" is
    // not a vaguer version of the truth, it is a different and more
    // confident claim than the research behind them.
    //
    // A zero cup shift means no NUMBER was applied. It never meant
    // there was nothing to say about the style.
    //
    // Phase 57: and it is now the branch nearly every classified
    // product reaches, because the audit zeroed every cup shift in the
    // table. So the style's own note is the real answer here, not a
    // fallback, and the shopper's own calculated size is named at the
    // end of it. That size IS the recommendation on this path, and
    // leaving the connection implicit was the reported gap: nearby
    // sizes were framed against the recommendation while the base size
    // sat unmentioned several lines away.
    //
    // Phase 459 (Dan's brief, items 2 and 3): "Runs true to size, so your size stays the
    // same. Your size here is 32DDD." said one thing twice, and "true to size" is a fit
    // claim, held to the rule that a brand runs small or large only on its own evidence.
    // The plain style (underwire, and every brand asked with no listing) says, in one
    // sentence, her reviewers' words where the brand's record carries Phase 361's
    // evidence for it, else what is true of the labels: standard US sizes, where her size
    // is shown in this project's own US letters.
    const plain = matchDetail.plainStyle === true || !styleNote;
    let sized;
    if (plain && shownBase) {
      sized = matchDetail.trueToSize
        ? `Most reviewers rate this brand true to size, so your size here is ${shownBase}.`
        : (shownBase === baseLabel && inUsBands(shownBase) ? `Your size here is ${shownBase}, in standard US sizes.` : `Your size here is ${shownBase}.`);
    } else if (plain) {
      sized = 'This is your Measured Size.';
    } else {
      sized = shownBase ? `${styleNote} Your size here is ${shownBase}.` : styleNote;
    }
    // Phase 68, path 2. Present only when a live-verified brand formula
    // actually earned the top tier, and it says so plainly rather than
    // hedging. For band/cup styles this is the real ceiling, not a
    // consolation: no retailer publishes a chart that could confirm a
    // band/cup size (BAND-CUP-CHART-READER-FINDINGS.md), so wording this
    // as though something better were pending would be describing an
    // upgrade that is never coming.
    // Phase 521 (Fix E, F1.8; Dan's answer, ANSWERS_521_WORDS.md line 5): not below band 28 at a
    // brand whose range doesn't hold her band (decideAnswer.js brandLevelBelowFloor()): its chart
    // has no band 26, so the sentence is false there.
    if (matchDetail.verifiedFormula && !matchDetail.belowFloorNotMade) {
      const brand = matchDetail.verifiedFormula.brandDisplayName;
      const whose = brand ? `${possessiveName(brand)}` : "this brand's";
      // Phase 357 had a sentence here for a band rule kept on record only.
      // Phase 360 took that rule's tier away (styleAdjustment.js
      // verifiedFormulaConfidence()), so no such result reaches this branch.
      return `${sized} That's from ${whose} own chart.`;
    }
    return sized;
  }

  // Phase 57: never a fractional cup count. The table used to carry
  // -0.5 for four styles, and applyCupShift() quantizes any fraction to
  // a whole letter step, so a shopper was told "we sized down 0.5 cup
  // sizes" directly above a size that had moved a full letter, DD to D.
  // The number was real in the data and false on the screen. Whatever a
  // future verified entry carries, this states the real, visible
  // movement in letters, and says where it moved FROM.
  const letters = Math.max(1, Math.round(Math.abs(shiftMagnitude)));
  const cupWord = letters === 1 ? 'a full cup size' : `${letters} cup sizes`;
  const direction = shiftDirection > 0 ? 'up' : 'down';
  const from = shownBase ? `from your ${shownBase} ` : '';

  if (usedProductClaim) {
    // Phase 433 (the final audit's N10): said as what changed, not what "we" did.
    return `This product's own description says to size ${direction} ${cupWord}, so your size here goes ${from}to ${shownLabel}.`;
  }

  // The mechanism, not just the rule. "Holds less volume, so we sized
  // down" reads backwards to anyone without prior fitting knowledge:
  // less room intuitively means size UP. The cut is what changed, and
  // saying so is what makes the direction follow.
  if (shiftDirection > 0) {
    return `${styleSubject(humanized, 'cups')} are built with padding and structure that take up room inside the cup, so the same label holds less of you. Your size here goes up ${cupWord} ${from}to ${shownLabel}.`;
  }
  return `${styleSubject(humanized, 'cups')} are cut shallower, so tissue that needs a fuller cup in a standard shape sits correctly in a smaller one here. Your size here goes down ${cupWord} ${from}to ${shownLabel}.`;
}

/**
 * Phase 379: who a substitute suits, in how a bra feels. Phase 317's closing
 * clause of the old one-sentence reason, kept as the second sentence of the
 * "Why" once the reason itself leads (substitutionWhy()). Always "if ... tend
 * to", never "this will fit you": the engine knows the size, not how this
 * shopper's bras usually feel. A size that moved in both band and cup has no
 * one feel to name, so any other relation gives null.
 *
 * Phase 379 dropped the clause each phrase used to carry on why the trade is
 * reasonable ("because cup letters are sized relative to the band"): the gap
 * phrase now says what the trade is, and README.md, "Sister sizes", says why.
 *
 * @param {string} relation - sizeAvailability.js's/alphaSizeAvailability.js's relation vocabulary
 * @returns {string|null}
 */
function substitutionFeelPhrase(relation) {
  switch (relation) {
    case 'sister-size-up': return 'bands tend to feel tight on you';
    case 'sister-size-down': return 'bands tend to feel loose on you';
    case 'same-band-larger-cup': return 'cups tend to feel snug or cut in at the top on you';
    case 'same-band-smaller-cup': return 'cups tend to gap or wrinkle on you';
    case 'band-up-same-cup': return 'the band and cups both tend to feel snug on you';
    case 'band-down-same-cup': return 'the band and cups both tend to feel loose on you';
    case 'size-up': return 'bras tend to feel snug on you';
    case 'size-down': return 'bras tend to feel loose on you';
    default: return null;
  }
}

/**
 * Phase 408 (Dan's decision, 2026-10-09): "Whenever the card names a size in
 * the store's own label and that label differs from her base size's label, the
 * first mention connects the two, in plain words, before anything else." Found
 * on his iPhone: a 32DDD shopper on a Glamorise listing (DD, F, G, H) read
 * "Your 32F isn't available here" first, and only the end of "Why 34DD?" said
 * where 32F came from.
 *
 * The one place that wording is written, so every card line, the "Why", the
 * calculation panel, "See nearby sizes" and "Choose a different size" say it
 * the same way. Null where the two labels are the same, so a card that names
 * her size as she knows it is unchanged.
 *
 *   sentence  "Your 32DDD is labelled 32F on this listing." (Dan's words)
 *   main      "Your 32DDD is 32F here." for the size in the headline (Phase 448, Dan's
 *             brief, item 4; Phase 408's was "32F here (your 32DDD).")
 *   named     "32F here (your 32DDD)", inside another sentence
 *   inBrandLetters  "Your 32DDD is 32F in SKIMS's own cup letters.", for a listing
 *             sold in letter sizes, where 32F is not one of its labels but the
 *             "Why" names her size in the brand's letters
 *
 * @param {string|null} ownLabel - her size in Measured Size's letters (the US letters she knows it by)
 * @param {string|null} storeLabel - the same size as the card names it
 * @param {string|null} [brandDisplayName] - for inBrandLetters
 * @returns {{own:string, store:string, sentence:string, main:string, named:string, inBrandLetters:string}|null}
 */
function storeLabelFor(ownLabel, storeLabel, brandDisplayName) {
  if (!ownLabel || !storeLabel) return null;
  const own = String(ownLabel).trim();
  const store = String(storeLabel).trim();
  const plain = (label) => label.replace(/\s+/g, '').toUpperCase();
  if (!own || !store || plain(own) === plain(store)) return null;
  return {
    own,
    store,
    sentence: `Your ${own} is labeled ${store} on this listing.`,
    main: `Your ${own} is ${store} here.`,
    named: `${store} here (your ${own})`,
    inBrandLetters: `Your ${own} is ${store} in ${brandOwn(brandDisplayName)} own cup letters.`,
  };
}

// "Glamorise's", or "this brand's" where no name is known.
function brandOwn(brandDisplayName) {
  const brand = (brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '');
  return brand ? `${possessiveName(brand)}` : "this brand's";
}

/**
 * Phase 408: what a brand's own cup letter is in the US letters she knows,
 * from the same pairing the label came from: "Glamorise's F is the standard US
 * DDD." Null where the two sizes differ in more than the cup letter.
 *
 * @param {{band?:number|null, cup?:string|null, label:string}} size - in Measured Size's letters
 * @param {string} shownLabel - the same size as the card names it
 * @param {string|null} brandDisplayName
 * @returns {string|null}
 */
function brandCupLetterSentence(size, shownLabel, brandDisplayName) {
  if (!size || size.band == null || !size.cup || !shownLabel || size.label !== `${size.band}${size.cup}`) return null;
  const band = String(size.band);
  if (!shownLabel.startsWith(band)) return null;
  const theirs = shownLabel.slice(band.length);
  if (!theirs || theirs === size.cup) return null;
  const brand = (brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '');
  return `${brand ? `${possessiveName(brand)}` : "This brand's"} ${theirs} is the standard US ${size.cup}.`;
}

/**
 * Phase 408: the start of "Why ...?" wherever the card uses the store's label
 * (Dan's decision: "the label explanation comes first, then the sister-size or
 * other reasoning"). Her size connected to the label, then why the label
 * differs: the listing's own lettering where that decided it (Phase 363's
 * sentence, until now the last in the "Why"), else the brand's own letters.
 * Where her size is named as she knows it but the listing's lettering was read,
 * that sentence alone leads.
 *
 * @param {{own:string, store:string, sentence:string}|null} herLabel - storeLabelFor()'s answer for her size
 * @param {object|null} listingCupLetters - confidenceFactors.listingCupLetters
 * @param {string|null} brandLetters - brandCupLetterSentence()'s answer
 * @returns {string|null}
 */
function storeLabelWhyLead(herLabel, listingCupLetters, brandLetters) {
  // The brand's own letter says why her label differs unless the listing's
  // lettering decided it: a listing that only adds letters to the brand's
  // (Phase 367) leaves hers to the brand's, unless hers is one it added.
  const added = (listingCupLetters && listingCupLetters.decidedBy === 'brand' && Array.isArray(listingCupLetters.added)) ? listingCupLetters.added : null;
  const herCup = herLabel ? String(herLabel.store).replace(/^\d+/, '') : '';
  const byBrand = herLabel && brandLetters && (!listingCupLetters || (added && !added.some((a) => a.printed === herCup)));
  return [herLabel ? herLabel.sentence : null, byBrand ? brandLetters : null, listingCupLetters ? listingCupLettersSentence(listingCupLetters) : null]
    .filter(Boolean).join(' ') || null;
}

/**
 * Phase 250 (scope item 3g): why the calculated size is not the one shown,
 * said only as far as real data says it. The page's own size list cannot tell
 * "never made" from "sold out"; only a Shopify store's own variant list
 * (Phase 239) says which. Without that fact the clause says only what is true
 * either way, that the size is not available here.
 *
 * Phase 303: on a letter listing reached by projection, the size that is not
 * available is the retailer's own letter she measures as, so that is named.
 * Phase 353: where cup letters on the listing could not be read, her size is
 * named as not among the sizes that could be.
 *
 * Phase 379: one clause, used twice, to open the visible line and the "Why".
 *
 * @param {{availability?:('notMade'|'soldOut'|null), calculatedLabel?:(string|null), projectedLabel?:(string|null), headlineLabel:string, unreadLetters?:string[]|null}} substitution
 * @param {boolean} [long] - the "Why" form, which says a projected letter is the retailer's own
 * @returns {string}
 */
function substitutionAvailabilityPhrase(substitution, long) {
  const calculated = substitution.calculatedLabel || null;
  const projected = substitution.projectedLabel && substitution.projectedLabel !== substitution.headlineLabel ? substitution.projectedLabel : null;
  if (projected) return long ? `In this retailer's own sizes you measure as ${projected}, which isn't available here` : `Your ${projected} isn't available here`;
  if (Array.isArray(substitution.unreadLetters) && substitution.unreadLetters.length && calculated) {
    return `${calculated} couldn't be found among this listing's sizes`;
  }
  if (substitution.availability === 'notMade' && calculated) return `This style isn't made in ${calculated}`;
  // Phase 380, Stage 4 (Dan's decision on item 9, B19): her band past the
  // brand's own range, so her size is not made here at all ("Your 40FF isn't
  // made here; 38G is its sister size.").
  if (substitution.availability === 'brandRange' && calculated) return long ? `${calculated} isn't made here` : `Your ${calculated} isn't made here`;
  if (substitution.availability === 'soldOut' && calculated) return long ? `${calculated} is sold out in this style right now` : `${calculated} is sold out in this style`;
  // Phase 414: listed on this listing and read sold out. Phase 444: in the colour
  // on screen, where the listing's stock is per colour (`inThisColour`).
  if (substitution.availability === 'soldOutListed' && calculated && substitution.inThisColour) return long ? `${calculated} is sold out in this color right now` : `Your ${calculated} is sold out in this color`;
  if (substitution.availability === 'soldOutListed' && calculated) return long ? `${calculated} is sold out on this listing right now` : `Your ${calculated} is sold out here`;
  // Phase 408: where the "Why" has already said "Your 32DDD is labelled 32F on
  // this listing", the label is named plainly after it.
  if (long && calculated && storeLabelFor(substitution.ownLabel, calculated)) return `${calculated} isn't available here`;
  return calculated ? `Your ${calculated} isn't available here` : "Your size isn't available here";
}

/**
 * Phase 408: the card line's second sentence where her size is in the store's
 * label, after storeLabelFor()'s sentence has named it ("That isn't available
 * here"). Dan's example: "Your 32DDD is labelled 32F on this listing. That isn't
 * available here, so 34DD, its sister size, is shown."
 *
 * @param {object} substitution
 * @returns {string}
 */
/**
 * Phase 429 (Dan's Montelle card, 2026-10-12): the Shop tab's size bar, under a
 * size that isn't hers, where the store labels her own size differently. The
 * bar read "38E (your 38DDD)", as if 38E were her size; it says instead what
 * her size is called there and why it isn't the one shown: "Your 38DDD is 38F
 * here, not made in this bra." The card's own line says the same at more
 * length (substituteCardLine()). Null where the store's label for her size is
 * the one she knows, and where her size's label isn't known.
 *
 * @param {object|null} substitution - popup.js's substitutionInfo
 * @returns {string|null}
 */
function herStoreSizeNote(substitution) {
  if (!substitution || !substitution.calculatedLabel) return null;
  if (substitution.projectedLabel && substitution.projectedLabel !== substitution.headlineLabel) return null;
  const labelled = storeLabelFor(substitution.ownLabel, substitution.calculatedLabel);
  if (!labelled) return null;
  const why = substitution.availability === 'notMade' ? 'not made in this bra'
    : substitution.availability === 'brandRange' ? "a size this brand doesn't make"
    : substitution.availability === 'soldOut' ? 'sold out in this bra'
    : substitution.availability === 'soldOutListed' ? (substitution.inThisColour ? 'sold out in this color' : 'sold out here')
    : 'not available here';
  return `Your ${labelled.own} is ${labelled.store} here, ${why}.`;
}

function labelledSizeUnavailablePhrase(substitution) {
  if (substitution.availability === 'notMade') return "That isn't made in this style";
  if (substitution.availability === 'brandRange') return "That isn't made here";
  if (substitution.availability === 'soldOut') return 'That is sold out in this style';
  if (substitution.availability === 'soldOutListed') return substitution.inThisColour ? 'That is sold out in this color' : 'That is sold out here';
  return "That isn't available here";
}

/**
 * Phase 353: letters as a reader lists them: "E", "E and F", "E, F and FF".
 *
 * @param {string[]} letters
 * @returns {string}
 */
function joinLetters(letters) {
  if (letters.length < 2) return letters[0] || '';
  return `${letters.slice(0, -1).join(', ')} and ${letters[letters.length - 1]}`;
}

/**
 * Phase 353: the one sentence that names the in-stock cup letters this
 * project could not read, when one may be the shopper's size. It says what
 * they are (the listing's own letters), what is not known (which of them, if
 * any, is her size) and what she can do (the brand's own size guide). It
 * never says which letter is hers: for Brooks, the case this was found on,
 * the brand's own record leaves that open between two readings on purpose.
 *
 * @param {string[]} letters - as the page prints them, in page order
 * @param {string|null} [shownLabel] - the size on screen, when one is
 * @returns {string}
 */
function unreadLettersSentence(letters, shownLabel, areSizes) {
  const cups = `${joinLetters(letters)} cups`;
  const closer = shownLabel ? `closer to your size than ${shownLabel}` : 'your size';
  // Phase 427: whole labels the store printed wrong (Livy's "34B" among its
  // French sizes, sizeAvailability.js unreadAreSizes), not cup letters.
  if (areSizes) return `This listing also has ${joinLetters(letters)} in stock under labels printed unlike its other sizes, and ${letters.length === 1 ? 'that' : 'one of those'} may be ${closer}.`;
  return `This listing also has ${cups} in stock, and ${letters.length === 1 ? 'that' : 'one of those'} may be ${closer}.`;
}

/**
 * Phase 353: the calculation panel's step for the same fact.
 *
 * @param {string[]} letters
 * @param {string} calculatedLabel - as shown on screen
 * @returns {string}
 */
function unreadLettersStepText(letters, calculatedLabel, areSizes) {
  if (areSizes) return `${calculatedLabel} couldn't be found among this listing's sizes. ${joinLetters(letters)} ${letters.length === 1 ? 'is' : 'are'} in stock under other labels.`;
  return `${calculatedLabel} couldn't be found among this listing's sizes. ${joinLetters(letters)} cups are in stock.`;
}

/**
 * Phase 379 (Dan's rule for the card, 2026-09-28: inside "Why", lead with the
 * reason in one sentence, then details): where a substitute leads, the reason
 * the size shown is not hers IS the reason, so it opens the "Why". Until this
 * phase it was a clause spliced onto the end of the style sentence ("... Your
 * size here is 32DDD: since that size isn't available here, 34DD offers ..."),
 * and a shopper read a paragraph about push-up padding before learning the size
 * on screen was not her own.
 *
 * Now: one sentence saying her size is not here and what the size shown is to
 * it ("Your 32DDD isn't available here, and 34DD is its sister size: the same
 * cup volume on a band one size larger."), which carries Phase 360's distance
 * (the owner's request of 2026-09-26); then who the trade suits (Phase 317);
 * then, where cup letters went unread, what may be closer (Phase 353); then
 * the style sentence as detail, without its "Your size here is ..." ending,
 * which the lead has already said.
 *
 * @param {string} baseSentence - the sentence styleFitExplanation() would otherwise return, unchanged
 * @param {{headlineLabel:string, relation:string, availability?:('notMade'|'soldOut'|null), calculatedLabel?:(string|null), projectedLabel?:(string|null), unreadLetters?:string[]|null, gap?:object|null}|null} [substitution]
 * @returns {string}
 */
function substitutionWhy(baseSentence, substitution) {
  if (!substitution) return baseSentence;
  const shown = substitution.headlineLabel;
  const unread = Array.isArray(substitution.unreadLetters) && substitution.unreadLetters.length && substitution.calculatedLabel;
  const trade = /^sister-size/.test(substitution.relation || '') ? `${shown} is its sister size`
    : (unread ? `${shown} is the closest of its sizes` : `${shown} is the closest size here`);
  const gap = substituteGapPhrase(substitution.gap, 'long');
  const parts = [`${substitutionAvailabilityPhrase(substitution, true)}, and ${trade}${gap ? `: ${gap}` : ''}.`];
  const feel = substitutionFeelPhrase(substitution.relation);
  if (feel) parts.push(`It's a good choice if ${feel}.`);
  if (unread) {
    parts.push(unreadLettersSentence(substitution.unreadLetters, shown, substitution.unreadAreSizes === true));
  }
  // Phase 459: and the plain style's one sentence (459.6), whole ("Your size here is 32DDD, in
  // standard US sizes."), or its reviewers' words without the size the lead has replaced.
  const detail = String(baseSentence || '')
    .replace(/ ?Your size here is [^\s.,]+(, in standard US sizes)?\./, '')
    .replace(/(Most reviewers rate this brand true to size), so your size here is [^\s.]+\./, '$1.')
    .trim();
  if (detail) parts.push(detail);
  return parts.join(' ');
}

/**
 * Phase 379: the one short sentence the card shows, without a click, when a
 * substitute leads (Dan's rule 1, whose own example is "Your 32DDD is sold out;
 * this is its sister size."). It names her size, and what the size shown is to
 * it in the words of "Closest in stock" (Phase 367): "Your 32DDD isn't available
 * here; 34DD is its sister size." Where cup letters on the listing could not be
 * read, what may be closer is what changes what she does, so that is said.
 *
 * @param {object|null} substitution - the same object substitutionWhy() takes
 * @returns {string|null}
 */
function substituteCardLine(substitution) {
  if (!substitution || !substitution.headlineLabel) return null;
  if (Array.isArray(substitution.unreadLetters) && substitution.unreadLetters.length && substitution.calculatedLabel) {
    const letters = substitution.unreadLetters;
    const one = letters.length === 1;
    // Phase 380, Stage 2: at most six letters keep the line within Dan's twenty
    // words (seven made 21); past six, the first five and "and more". The "Why"
    // names every one (unreadLettersSentence()).
    const named = letters.length > 6 ? `${letters.slice(0, 5).join(', ')} and more` : joinLetters(letters);
    if (substitution.unreadAreSizes === true) return `${named} here ${one ? 'is a label' : 'are labels'} that couldn't be read, and ${one ? 'that' : 'one of them'} may be your size.`;
    return `${named} cups here couldn't be read, and ${one ? 'that' : 'one of them'} may be your size.`;
  }
  // Phase 414 (Dan's decision at the merge of Phase 411): her size listed and
  // read sold out, her true sister size in stock on the same listing, read:
  // said plainly in his words, "32DDD is sold out. 34DD, your sister size, is
  // in stock." Anything not read (a sister whose stock the page doesn't show)
  // keeps the line below.
  if (substitution.availability === 'soldOutListed' && /^sister-size/.test(substitution.relation || '') && substitution.substituteInStock === true && substitution.calculatedLabel) {
    const named = storeLabelFor(substitution.ownLabel, substitution.calculatedLabel);
    // Phase 444 (Dan's brief, item 3): "32DDD is sold out in this colour." where the
    // listing's stock is per colour and the page marks hers sold out in the one on screen.
    const soldOut = substitution.inThisColour ? 'sold out in this color' : 'sold out';
    const plain = `${substitution.calculatedLabel} is ${soldOut}. ${substitution.headlineLabel}, your sister size, is in stock.`;
    // Phase 451 (Dan, item 1b): her size in the store's label said in a few words,
    // "32E (your 32DDD)"; "Why" says it in full ("Your 32DDD is labeled 32E ...").
    const labelledLine = named ? `${named.store} (your ${named.own}) is ${soldOut}. ${substitution.headlineLabel}, your sister size, is in stock.` : null;
    return (labelledLine && cardLineWords(labelledLine) <= CARD_LINE_WORD_LIMIT) ? labelledLine : plain;
  }
  const shown = substitution.headlineLabel;
  const gap = substituteGapPhrase(substitution.gap, 'short');
  // Phase 453 (item 2b, from Dan's coordinator): "34E is your sister size", not "its":
  // under "32F (your 32G)" the size it is a sister of is hers.
  const what = /^sister-size/.test(substitution.relation || '') ? 'your sister size' : (gap || 'the closest here');
  // Phase 408 (Dan's decision, 2026-10-09): her size in the store's label is
  // connected to the size she knows before anything else, in his words. Where
  // the distance would take it past the word limit, the size shown is named
  // without it; the "Why" says how far it is.
  const projected = substitution.projectedLabel && substitution.projectedLabel !== substitution.headlineLabel;
  const labelled = projected ? null : storeLabelFor(substitution.ownLabel, substitution.calculatedLabel);
  if (labelled) {
    // Phase 451 (Dan, item 1b): "32E (your 32DDD) isn't available here; 34DD is your
    // sister size." (Phase 453: "its" until then), as the plain line says it; "Why" says the label in full.
    const said = labelledSizeUnavailablePhrase(substitution).replace(/^That /, '');
    return `${labelled.store} (your ${labelled.own}) ${said}; ${shown} is ${what}.`;
  }
  return `${substitutionAvailabilityPhrase(substitution, false)}; ${shown} is ${what}.`;
}

/**
 * Phase 360: how far the size shown is from hers, in plain words, so the
 * distance is on screen without reading it off the badge (the owner's request,
 * 2026-09-26: "34D is three cup sizes smaller than your size, 34G").
 *
 * Cup sizes are counted in this project's ladder, the one her size was worked
 * out on, so a brand printing its own letters still gets the true distance.
 * Anything that moved on both axes says both, the cup as volume.
 *
 * Phase 379: a phrase, not a sentence, in two lengths. 'short' is the card
 * line's, in the words of "Closest in stock" (closestDistancePhrase(), Phase
 * 367): "two cup sizes smaller, same band". 'long' is the "Why" lead's: "two
 * cup sizes smaller on the same band", "the same cup volume on a band one
 * size larger".
 *
 * @param {{bandDiff:number, cupDiff:number, volumeDiff:number}|{letterSteps:number}|null|undefined} gap - src/sizeAvailability.js substituteGap()
 * @param {'short'|'long'} form
 * @returns {string|null}
 */
function substituteGapPhrase(gap, form) {
  if (!gap) return null;
  const words = _bcK.NUMBER_WORDS;
  const count = (n, noun) => `${words[Math.abs(n)] || Math.abs(n)} ${noun}${Math.abs(n) === 1 ? '' : 's'}`;
  const way = (n) => (n > 0 ? 'larger' : 'smaller');
  if (typeof gap.letterSteps === 'number') {
    return gap.letterSteps ? `${count(gap.letterSteps, 'size')} ${way(gap.letterSteps)}` : null;
  }
  if (typeof gap.bandDiff !== 'number' || typeof gap.cupDiff !== 'number') return null;
  if (form === 'short') {
    if (gap.bandDiff === 0 && !gap.cupDiff) return null;
    return closestDistancePhrase(gap.bandDiff, gap.bandDiff === 0 ? gap.cupDiff : (gap.volumeDiff || 0), null, { cupDiff: gap.cupDiff });
  }
  if (gap.bandDiff === 0) {
    return gap.cupDiff ? `${count(gap.cupDiff, 'cup size')} ${way(gap.cupDiff)} on the same band` : null;
  }
  // Phase 414 (Phase 411's fresh-eyes point 4): "cup volume" was jargon; the
  // cups' size, said plainly.
  if (!gap.volumeDiff) return `the same-size cups on a band ${count(gap.bandDiff, 'size')} ${way(gap.bandDiff)}`;
  // Phase 448 (Dan's brief, item 3): band and cup letters, never steps of cup volume.
  return bandAndCupLettersPhrase(gap.bandDiff, gap.volumeDiff, null, { cupDiff: gap.cupDiff });
}

/**
 * Phase 360: her own band is below the smallest band most stores make, and
 * nothing on the listing was checked in its place, so the sentence names the
 * size at 28 that holds her cup volume (fitEngine.js SUB_LADDER_BANDS).
 *
 * @param {string} ownLabel - her own size, as shown
 * @param {string} sisterLabel - the 28 it is sized at, as shown
 * @param {number} steps - band steps between them
 * @returns {string}
 */
function belowBandFloorSentence(ownLabel, sisterLabel, steps) {
  const band = String(ownLabel).match(/^\d+/);
  const lead = `Band ${band ? band[0] : ''} is below the smallest band most stores make.`;
  return steps === 1
    ? `${lead} Your sister size at band 28, ${sisterLabel}, holds the same cup volume.`
    : `${lead} At band 28, ${sisterLabel} holds the same cup volume, ${steps === 2 ? 'two' : steps} band sizes larger than ${ownLabel}.`;
}

/**
 * A shopper's words for the garment types a destination declares.
 *
 * ORDER IS FIXED HERE, not taken from the entry, so two brands that sell the
 * same lines read identically however their own arrays happen to be written.
 * The two sports ids share one phrase and are de-duplicated: garment-types.json
 * splits them because they size differently, which is the calculator's problem
 * and not a distinction to print. An id this map has no words for is dropped
 * rather than shown raw, so a taxonomy value added after this build produces a
 * shorter true sentence instead of a key on screen.
 *
 * @param {string[]|null|undefined} types - garment_types_sold, as the entry declares it
 * @returns {string|null} null when there is nothing sayable
 */
const GARMENT_TYPE_WORDS = [
  ['everyday', 'everyday bras'],
  ['bralette_wireless', 'bralettes and wireless bras'],
  ['bandeau', 'bandeaus'],
  ['sports_encapsulation', 'sports bras'],
  ['sports_compression', 'sports bras'],
  ['nursing', 'nursing bras'],
  ['shapewear', 'shapewear'],
];

function garmentTypesPhrase(types) {
  if (!Array.isArray(types) || !types.length) return null;
  const declared = new Set(types);
  const words = [];
  GARMENT_TYPE_WORDS.forEach(([id, phrase]) => {
    if (declared.has(id) && words.indexOf(phrase) === -1) words.push(phrase);
  });
  if (!words.length) return null;
  if (words.length === 1) return words[0];
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * Phase 379 (Dan's decision, 2026-09-28): the other-brands note, as the parts
 * the popup lays out. It was one paragraph shown open under "Why", about 110
 * words on Amazon listing B0DGFPBV3Y, and read as a warning under a size that
 * was right. Now the card shows one line, collapsed, and the rest opens from it.
 *
 * What each part is for:
 *   summaries  the line, longest first. popup.js shows the first that fits one
 *              line at the popup's width; the last is short enough always to
 *              fit (CROSS_RETAILER_SUMMARY_CHAR_LIMIT, pinned by
 *              copyAudit.test.js). "Surer fit: Bravado Designs and Jockey make
 *              32DDD" where her size is here under a hedged badge (Phase 316's
 *              trigger); "Bravado Designs makes your 34G" where it is not
 *              (Phase 286's).
 *   lead       one sentence, what the list is.
 *   brands     each brand named: its name, its store, its bands and cups, its
 *              own label for her size where it prints it differently, and the
 *              lines it sells where it declares them (Phase 287).
 *   more       every other brand counted, by name and store (Phase 379 adds
 *              them to crossRetailerSuggestion()'s answer as `others`).
 *   caveat     the one caveat: stock was not checked.
 *
 * Cut, and said in README.md ("Other brands that make your size") instead: that
 * the comparison is of how well Measured knows each brand's sizing and not of
 * how any one bra fits, and that nothing but sizes and lines was checked.
 *
 * @param {object|null} suggestion - src/crossRetailerRouting.js crossRetailerSuggestion()'s answer
 * @param {string|null} shownCalculatedLabel - the size routed, exactly as shown on screen
 * @returns {{summaries:string[], lead:string, brands:Array<{name:string, host:string, url:string, detail:string, sells:(string|null)}>, more:Array<{name:string, host:string, url:string}>, moreCount:number, caveat:string}|null}
 */
const CROSS_RETAILER_SUMMARY_CHAR_LIMIT = 34;

function crossRetailerNoteParts(suggestion, shownCalculatedLabel) {
  if (!suggestion || !shownCalculatedLabel) return null;
  const confidence = suggestion.trigger === 'confidence';
  const named = [suggestion, suggestion.second].filter(Boolean);
  const total = 1 + (typeof suggestion.alsoCount === 'number' ? suggestion.alsoCount : 0);
  const size = shownCalculatedLabel;
  // Phase 414 (Phase 411's fresh-eyes point 5): "Gap and 1 more make your 30DD"
  // didn't say these are other brands' shops; it opens "Elsewhere:" now, and its
  // shortest form names them as other brands.
  const line = (subject, plural) => `${confidence ? 'Surer fit: ' : 'Elsewhere: '}${subject} ${plural ? 'make' : 'makes'} ${confidence ? size : `your ${size}`}`;
  const first = named[0].displayName;
  // Names before counts, and a count before nothing: the first form that fits
  // one line is shown, so a pair of long names gives way to one name and a
  // count, and that to a count alone.
  const summaries = [];
  if (named.length === 2) {
    const pair = `${first} and ${named[1].displayName}`;
    if (total > 2) summaries.push(line(`${first}, ${named[1].displayName} and ${total - 2} more`, true));
    summaries.push(line(pair, true));
    if (confidence) summaries.push(`Surer fit: ${pair}`);
  }
  summaries.push(total === 1 ? line(first, false) : line(`${first} and ${total - 1} more`, true));
  if (total > 1) summaries.push(line(first, false));
  summaries.push(confidence ? (total === 1 ? line('one brand', false) : line(`${total} brands`, true)) : `${total === 1 ? 'Another brand makes' : 'Other brands make'} your ${size}`);

  // Phase 448 (Dan's brief, item 5: "Not available here" said once, on the stock
  // line): opened, the note goes straight to the brands; its summary already says
  // who makes her size. Was "32DDD isn't available here, and Soma makes it."
  const lead = confidence
    ? `${suggestion.sizeFromBase === true ? `Your size, ${size},` : size} is also made by these brands, where your size is a surer fit.`
    : '';
  const brands = named.map((b) => {
    const theirs = b.destinationLabel && b.destinationLabel !== size ? `, labeled ${b.destinationLabel} there` : '';
    const sells = garmentTypesPhrase(b.garmentTypes);
    return {
      name: b.displayName,
      host: b.host,
      url: `https://${b.host}/`,
      detail: `Bands ${b.bandRange[0]} to ${b.bandRange[1]}, cups ${b.cupRange[0]} to ${b.cupRange[1]}${theirs}.`,
      sells: sells ? `Sells ${sells}.` : null,
    };
  });
  const more = (Array.isArray(suggestion.others) ? suggestion.others : [])
    .filter((o) => o && o.displayName && o.host)
    .map((o) => ({ name: o.displayName, host: o.host, url: `https://${o.host}/` }));
  return {
    summaries: summaries.filter((t, i) => summaries.indexOf(t) === i),
    lead,
    brands,
    more,
    moreCount: Math.max(0, total - named.length),
    caveat: 'Check their stock on their page.',
  };
}

/**
 * The always-visible, one-to-two sentence "why this size" line.
 * Composed FROM this specific calculation's real matchDetail (a real
 * per-listing chart position, a real cup-shift direction/magnitude, or
 * a real static-table lookup) rather than fixed boilerplate keyed only
 * to the confidence tier or style name — two products landing on the
 * same tier for different underlying reasons must read differently.
 * Never mentions detection mechanism (source, ambiguity, "structured
 * data") — that's internal reasoning a customer has no use for; a
 * confidence tier by itself already says how sure this app is.
 *
 * @param {string} confidence - same values styleFitBadgeText() takes
 * @param {{matchDetail?: object}|null} [factors] - getAdjustedSize()'s confidenceFactors
 * @param {{headlineLabel:string, relation:string, availability?:string|null, calculatedLabel?:string|null}|null} [substitution] - Phase 20 Fix 3: present only when a real grid substitution occurred; folds that fact into this same sentence instead of a separate badge. Phase 250: availability and calculatedLabel say why. Phase 379: it leads the sentence, see substitutionWhy()
 * @param {string|null} [displayBaseLabel] - Phase 172: the base size as shown on screen, in the brand's own cup letters where it declares cup_display. Phase 178: read by every sentence that names the base size, not only the brand-chart one
 * @param {string|null} [displayLabel] - Phase 178: the adjusted size as shown on screen, the same way. Read by the sentences that say a cup moved, which name where it moved to
 * @param {{herLabel?:object|null, brandLetters?:string|null}|null} [storeLabel] - Phase 408: storeLabelFor()'s answer for her size, and brandCupLetterSentence()'s, which lead the sentence where the card names her size in the store's label
 * @returns {string}
 */
/**
 * Phase 383 (Dan's decision, item 1): the "Why" on a listing sold by band
 * alone. Her band where it is sold in stock; else the band shown, how far it is,
 * and her size's cup volume in that band, which is what the band stands for.
 *
 * @param {{band:number, baseLabel:string, soldHere:boolean}} matchDetail
 * @param {{headlineLabel:string, sisterLabel?:string, bandDiff?:number}|null} substitution - the band shown, where it isn't hers
 * @param {string|null} displayBaseLabel - her size as shown on screen
 * @returns {string}
 */
function bandOnlyWhy(matchDetail, substitution, displayBaseLabel) {
  const own = displayBaseLabel || matchDetail.baseLabel;
  if (!substitution || typeof substitution.bandDiff !== 'number' || !substitution.bandDiff) {
    return `${BAND_ONLY_LINE} Your size is ${own}, so its band, ${matchDetail.band}, is shown.`;
  }
  const where = matchDetail.soldHere ? "isn't in stock here" : "isn't sold here";
  const sister = substitution.sisterLabel
    ? (Math.abs(substitution.bandDiff) === 1 ? `: your sister size in that band is ${substitution.sisterLabel}` : `: your cup volume in that band is ${substitution.sisterLabel}`)
    : '';
  return `${BAND_ONLY_LINE} Your size is ${own}, and its band, ${matchDetail.band}, ${where}, so ${substitution.headlineLabel}, ${bandOnlyDistancePhrase(substitution.bandDiff)}, is shown${sister}.`;
}

function styleFitExplanation(confidence, factors, substitution, displayBaseLabel, displayLabel, storeLabel) {
  const matchDetail = factors && factors.matchDetail;
  let base;

  // Phase 383 (Dan's decisions at the merge of Phases 381 and 382): a listing
  // sold by band alone, one sold in one size only, and Measured's own brand data
  // failing to load each say what happened, and nothing else applies.
  if (matchDetail && matchDetail.type === 'bandOnly') return bandOnlyWhy(matchDetail, substitution, displayBaseLabel);
  if (matchDetail && matchDetail.type === 'oneSizeOnly') return ONE_SIZE_ONLY_LINE;
  // Phase 384 (item 1): a store Measured does not know, whose sizes it could not read.
  if (matchDetail && matchDetail.type === 'storeSizesUnread') {
    // Phase 450: a known store's listing whose sizes haven't shown on the page yet.
    if (matchDetail.notShownYet) {
      return `This listing's sizes haven't loaded yet, so this is your Measured Size, ${displayBaseLabel || matchDetail.baseLabel}. The card reads the page again when they load.`;
    }
    // Phase 433 (S-8): with the usual letter for a bra sold in letter sizes.
    if (matchDetail.letter) {
      return `This store's sizes couldn't be read, so this is your Measured Size, ${displayBaseLabel || matchDetail.baseLabel}, or ${matchDetail.letter} in letter sizes.`;
    }
    return `This store's sizes couldn't be read, so this is your Measured Size, ${displayBaseLabel || matchDetail.baseLabel}.`;
  }
  if (matchDetail && matchDetail.type === 'brandDataUnavailable') {
    return `Measured Size couldn't load its brand data, so this is your Measured Size, ${displayBaseLabel || matchDetail.baseLabel}. Close and reopen Measured Size to try again.`;
  }

  if (!matchDetail) {
    base = (confidence === 'No style detected')
      ? "This bra's cut isn't described, so this is your Measured Size."
      : 'This is your Measured Size.';
  } else if (matchDetail.type === 'outOfScope') {
    // Phase 66, and the reason this branch exists at all. Without it
    // the generic zero-shift sentence below fired and produced "Stick on
    // bras run true to your calculated size, so no adjustment was
    // needed" on the always-visible line — a confident band-and-cup
    // claim about a garment with no band, which is precisely the silent
    // wrong answer the out-of-scope classification was added to stop.
    // Deliberately NOT humanizing the style key into a sentence subject:
    // this branch is used by garments that are not bras, so "<style>
    // bras..." is the wrong sentence shape to begin with.
    base = matchDetail.note || 'This product is not sized by band and cup.';
  } else if (matchDetail.type === 'brandChartGap') {
    // Phase 308: the chart has no size for this body (a listing's own chart,
    // or a brand's underbust letter chart), or puts her underbust in two rows. The note is styleAdjustment.js's own
    // sentence; popup.js runs no stock check, so no substitution reaches it.
    base = matchDetail.note;
  } else if (matchDetail.type === 'chartMatch') {
    base = composeChartMatchPositionExplanation(matchDetail);
  } else if (matchDetail.type === 'unresolvedAlpha' && matchDetail.listingBrandSizeChart) {
    // Phase 260: a listing sold in the brand's own numbered sizes whose own
    // chart gave no one size it sells. Not "sold in S/M/L": it is sold in
    // numbers, and the reason says what the chart did or did not say.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    base = `This listing is sold in the brand's own numbered sizes, not band and cup. ${matchDetail.reason} So this is your band and cup size, ${shown}.`;
  } else if (matchDetail.type === 'unresolvedAlpha') {
    // Phase 21 Part 1: no S/M/L conversion could be resolved at all.
    // Never instructional ("go check the chart") — states what's known
    // and hands back the real, concrete calculated size.
    // Phase 178: named as shown, since this is the size the headline shows.
    // Phase 466 (Dan, item 7): never shown with her band and cup size as the answer where the usual letter answers
    // (decideAnswer.js letterForLetterStyle()); a listing whose letters were read refuses on it instead (7.1.9).
    const humanized = humanizeStyleKey(matchDetail.styleKey);
    const shown = displayBaseLabel || matchDetail.baseLabel;
    // Phase 466: on a listing sold in band and cup sizes, said so (never "sold in S/M/L" there).
    // Phase 521 (Fix E, F1.9; Dan's words, 2026-11-24): asked with no listing, no band and cup size is named
    // (decideAnswer.js letterForLetterStyle(), `readOnListing`).
    base = matchDetail.soldInBandCup
      ? `This listing is sold in band and cup sizes, so this is your band and cup size, ${shown}.`
      : matchDetail.readOnListing
      ? `${styleSubject(humanized, 'styles')} are sold in S/M/L, and no letter clearly matches your size here, so Measured Size reads it on each listing.`
      : `${styleSubject(humanized, 'styles')} are sold in S/M/L, and no letter clearly matches your size here, so this is your band and cup size, ${shown}.`;
  } else if (matchDetail.type === 'listedSizesLeaveOut') {
    // Phase 425 (Dan's answer at the 424 merge): every option lists the sizes
    // it is made for, and none lists hers or a sister size of it.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    base = `This listing's own size options each list the band and cup sizes they are made for, and none lists your size, ${shown}, or a sister size of it.`;
  } else if (matchDetail.type === 'fitLeavesOut') {
    // Phase 426 (Dan's rule, 2026-10-12): the listing is sold in fits that each
    // name their cups, and none sold here holds hers.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    const fits = (matchDetail.fits || []).map((f) => `${f.label} for ${f.from} to ${f.to} cups`);
    const made = fits.length === 1 ? `This listing is its ${fits[0]}` : `This listing's fits are ${fits.join(', ')}`;
    const other = matchDetail.otherFit
      ? ` Its ${matchDetail.otherFit.label} fit, sold as a separate listing, is made for your cup${matchDetail.letter ? `: ${matchDetail.letter} there` : ''}.`
      : '';
    base = `${made}; your size is ${shown}, so no size here is recommended.${other}`;
  } else if (matchDetail.type === 'letterCupsLeaveOut') {
    // Phase 427 (Dan's rule, 2026-10-12): the listing prints each letter with
    // the cups it is made for ("Medium B/C"), and her letter's cups leave hers out.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    const way = matchDetail.holder && matchDetail.holder.direction ? `one size ${matchDetail.holder.direction}` : 'one size from yours';
    const holder = matchDetail.holder
      ? ` Its ${matchDetail.holder.label}, ${way}, is made for ${matchDetail.holder.from} to ${matchDetail.holder.to} cups, which holds yours${matchDetail.holder.inStock === false ? ", but it isn't in stock" : ''}.`
      : '';
    base = `This listing's ${matchDetail.letter} is made for ${matchDetail.from} to ${matchDetail.to} cups; your size is ${shown}, so ${matchDetail.letter} isn't recommended.${holder}`;
  } else if (matchDetail.type === 'listingCupsLeaveOut') {
    // Phase 427 (Dan's rule, 2026-10-12): a letter listing whose own words give
    // one cup range for all its sizes, and hers is outside it.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    const says = matchDetail.fromTitle ? "This listing's title says it is made for" : 'This listing says it is made for';
    const sibling = matchDetail.sibling ? ` The same bra is sold for ${matchDetail.sibling.from} to ${matchDetail.sibling.to} cups as its own listing, "${matchDetail.sibling.title}".` : '';
    base = `${says} ${matchDetail.from} to ${matchDetail.to} cups; your size is ${shown}, so no size here is recommended.${sibling}`;
  } else if (matchDetail.type === 'listedSize') {
    // Phase 364, Part 3: the listing's own option lists the band/cup sizes it
    // is made for, and one of them is hers, or a true sister of hers.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    const holds = matchDetail.relation === 'exact'
      ? `lists your size, ${shown}`
      : `lists ${matchDetail.cell}, your sister size, which holds the same cup volume as your ${shown}`;
    base = `This listing's own size options each list the band and cup sizes they are made for, and ${matchDetail.bucketLabel} ${holds}.`;
    const lettering = matchDetail.lettering;
    if (lettering && lettering.limited === true) {
      // Phase 426 (Dan's answer to Phase 425's question 1): the one lettering
      // that reads every cup the listing prints, chosen by the listing's own evidence.
      // Phase 433 (the final audit's S8): in her words, no note on how it was rated.
      const meaning = lettering.reading === 'listing_uk' ? 'UK letters (its E is a US DDD, its F a US G)'
        : (lettering.reading === 'listing_e_f_for_dd_ddd' ? 'European letters (its E is a US DD, its F a US DDD)' : 'letters where F is a US DDD');
      base = `${base} This listing doesn't say which cup letters it uses; read as ${meaning}, every size it prints makes sense, so they're read that way.`;
    } else if (lettering && lettering.decidedBy === 'evidence') {
      const meaning = lettering.reading === 'continental' ? 'E is the US DD and F the US DDD'
        : (lettering.reading === 'listing_uk' ? 'as UK letters, which read every cup it prints' : 'F is the US DDD');
      base = `${base} Its cup letters were read the way listings printing them like this mean them (${meaning}); the listing doesn't say so itself.`;
    }
  } else if (matchDetail.type === 'letterConsensus') {
    // Phase 363, Part 1: the usual letter, from the brand letter charts on
    // file, where this listing's brand has none. It says what it is and how
    // far the charts agree, and points her to this listing's own chart.
    // Phase 379: the letter's reason leads (Dan's rule 3); that the brand has
    // no conversion of its own, and the chart to check, are the details.
    // Phase 424: a brand whose own letter chart is on record but couldn't be
    // used (unwired, or skipped as unclear) is said so, not "none on file".
    // Phase 459 (Dan's answer 1 at the merge of Phase 458): past a brand's own cup-group
    // record that this listing's plain letters don't use (Nike's), one honest line.
    // Phase 466 (Dan, item 7): in place of her band and cup size on a letter style, the same line; and where the
    // brands' charts have no cell for her, the letter they give the nearest size they list, said so.
    base = matchDetail.nearestCell
      ? `Your ${displayBaseLabel || matchDetail.baseLabel} is past the letter sizes; ${matchDetail.equivalentOf || matchDetail.bucketLabel} is the nearest.`
      : matchDetail.overBrandRecord
        ? `Your ${displayBaseLabel || matchDetail.baseLabel} is ${letterSizeArticle(matchDetail.equivalentOf || matchDetail.bucketLabel)} ${matchDetail.equivalentOf || matchDetail.bucketLabel} in letter sizes.`
        : usualLetterSentence(matchDetail, displayBaseLabel);
  } else if (matchDetail.type === 'betweenSizes') {
    // Phase 458 (Dan's standing rule, 2026-10-22): between two sizes, one is picked.
    base = betweenSizesWhy(matchDetail, displayBaseLabel || matchDetail.baseLabel);
  } else if (matchDetail.type === 'recordedLetterChart') {
    // Phase 424 (Dan's decision, 2026-10-12): the one letter the brand's own
    // charts on record give her size, where the usual conversion gives another.
    // Phase 458 (Dan's standing rule): no pointer to a size guide.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    const owner = matchDetail.brandDisplayName ? possessiveName(matchDetail.brandDisplayName) : "This brand's";
    base = `${owner} own size chart puts your ${shown} in ${letterSizeArticle(matchDetail.bucketLabel)} ${matchDetail.bucketLabel}.`;
  } else if (matchDetail.type === 'staticTable' && matchDetail.listingBrandSizeChart) {
    // Phase 260: the number this listing's own "Brand Size" chart gives. Said
    // plainly when it differs from the shopper's band (34DD orders a 36 on
    // most Fruit of the Loom lines), since that is the whole point.
    const shown = displayBaseLabel || matchDetail.baseLabel;
    const bandOfShown = shown ? String(shown).match(/^\d+/) : null;
    const differs = bandOfShown && bandOfShown[0] !== String(matchDetail.bucketLabel);
    base = differs
      ? `This listing is sold in the brand's own numbered sizes, and its own size chart puts your ${shown} in ${_bcK.withArticle(matchDetail.bucketLabel)}, not ${_bcK.withArticle(bandOfShown[0])}.`
      : `This listing is sold in the brand's own numbered sizes, and its own size chart puts your ${shown} in ${_bcK.withArticle(matchDetail.bucketLabel)}.`;
  } else if (matchDetail.type === 'staticTable') {
    // Phase 465 (Dan's answer 7 at the merge of Phase 464): the letter said once. The
    // "This bralette style is sold in letter sizes, and" (or "This style is sold in letter
    // sizes.") each line opened with is gone, as Phase 464 took it out of My sizes: the
    // card's size and its name already say the bra is sold in letter sizes.
    // Phase 21 Part 2 (real correctness bug): this used to claim the
    // mapping came from "this retailer's own" chart even when it came
    // from the borrowed general reference table — the one case where
    // that sentence is exactly backwards.
    // Phase 23 Fix 1: lead with the actual estimate. This is a real,
    // reasoned recommendation, and the previous wording buried the size
    // itself behind two clauses of caveat, which undersold it.
    //
    // A later phase's real correctness bug, confirmed live: this branched
    // on `matchDetail.isReferenceFallback`, a field styleAdjustment.js has
    // never produced since Phase 40 retired the borrowed-VS-chart concept
    // this text was written for — it renamed the field to
    // `fromPublishedTable` and never touched this reader. Every real
    // static-table result was silently taking the FALSE branch, no matter
    // which was true, because `undefined` (the field that never existed)
    // is falsy. A live brands.json-table match (e.g. Victoria's Secret's
    // own verified bralette chart, no live per-listing chart involved)
    // was told "matched your measurements to this retailer's own [X]
    // size" with no hint that "this retailer's own" meant their published
    // chart, not this specific listing's page.
    //
    // The old TRUE branch's copy is not reused either: it described a
    // mechanism ("general [style] sizing conventions," a shared table
    // borrowed across retailers) that Phase 40 also retired — the real
    // fromPublishedTable:true case is this retailer's OWN verified data,
    // just not read live off this listing, which is a different and much
    // more honest claim. Phrased to match styleAdjustment.js's own
    // (unused but correct) explanation field for the identical fact.
    // Phase 305: a letter a verified size calculator gave. It was never
    // "matched" to a size chart cell: the calculator gave a size in the brand's
    // own labels, and the brand's chart row sells that size as this letter.
    const calculator = matchDetail.brandCalculator;
    const calculatorBrand = calculator ? (calculator.brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '') : '';
    // Phase 332: a letter an underbust-only chart row gave (Bluebella's). Not
    // "a different cup sizing system": the chart reads no cup at all.
    const underbustRow = matchDetail.underbustRow;
    const rowBrand = underbustRow ? (underbustRow.brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '') : '';
    // Phase 370: a letter a grid chart gave, one underbust row and one bust
    // column (Gymshark's). A measurement in the gap between two printed ranges
    // is read as the nearer one, and the line says "nearest" there.
    const gridCell = matchDetail.gridCell;
    const gridBrand = gridCell ? (gridCell.brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '') : '';
    const gridUnit = gridCell && gridCell.unit === 'cm' ? ' cm' : '"';
    const gridPlace = (range) => `${range.inRange ? 'in' : 'nearest'} its ${range.min}-${range.max}${gridUnit}`;
    // Phase 509: a letter the brand's bust chart gave (src/bustReader.js).
    base = matchDetail.bustChart
      ? bustChartWhy(matchDetail.bustChart)
      : underbustRow
      ? `${rowBrand ? `${possessiveName(rowBrand)}` : "This brand's"} size chart for it goes by underbust alone, and puts your ${underbustRow.underbust}" underbust in its ${underbustRow.min}-${underbustRow.max}" row, which it sells as ${matchDetail.bucketLabel}.`
      : gridCell
      ? `${gridBrand ? `${possessiveName(gridBrand)}` : "This brand's"} size chart for it goes by underbust and bust together: your ${gridCell.underbust}" underbust is ${gridPlace(gridCell.underbustRange)} row, and your ${gridCell.bust}" bust ${gridPlace(gridCell.bustRange)} column, which it sells as ${matchDetail.bucketLabel}.`
      : calculator
      ? `${calculatorBrand ? `${possessiveName(calculatorBrand)}` : "This brand's"} own size calculator gives your measurements ${_bcK.withArticle(calculator.brandSize)}, which ${calculatorBrand ? `${possessiveName(calculatorBrand)}` : 'its'} size chart sells as ${matchDetail.bucketLabel}.`
      // Phase 357: a cup-group record read from a tool on the listing itself
      // (ThirdLove's Precise Size Conversion widget) says so; "rather than from
      // this listing's page" would be false there.
      : matchDetail.fromPublishedTable && matchDetail.cupGroupSize && matchDetail.cupGroupSize.onListingPage
      ? `The size tool on this listing's page puts your size in its ${matchDetail.bucketLabel}.`
      : matchDetail.fromPublishedTable
      ? `The brand's own size chart puts your size in its ${matchDetail.bucketLabel}.`
      : `Your measurements match its ${matchDetail.bucketLabel}.`;
  } else if (matchDetail && matchDetail.type === 'brandCupRange' && matchDetail.brandRange) {
    // Phase 458 (Phase 454's answer 4): asked with no listing, a cup the brand doesn't
    // make, its range and the closest size it makes (decideAnswer.js brandLevelRange()).
    base = brandRangeWhy(matchDetail.brandRange, matchDetail.brandDisplayName);
  } else if (matchDetail && matchDetail.type === 'brandLetterRange' && matchDetail.letterRange) {
    // Phase 459 (Dan's brief, item 1): asked with no listing, a letter style the brand's
    // own letter chart doesn't reach her in (decideAnswer.js brandLevelLetterRange()).
    // Her size in US letters, beside which the brand's own cup letters are said in US ones too.
    base = brandLetterRangeWhy(matchDetail.letterRange, matchDetail.brandDisplayName, matchDetail.baseLabel || displayBaseLabel);
  } else if (matchDetail && ['bandClamped', 'beyondLadder', 'beyondBandLadder'].includes(matchDetail.type) && matchDetail.why) {
    // Phase 380, Stage 2: "Not carried here" and "Beyond our range" say why, in
    // the style step's own words (styleAdjustment.js). These three types fell
    // through to the cup-shift sentence, "Bras run true to your calculated
    // size, so no adjustment was needed", under a size that wasn't one.
    // Phase 458: asked with no listing, the closest size the brand makes after it.
    const closest = matchDetail.brandRange ? brandRangeClosestSentence(matchDetail.brandRange.closest) : '';
    base = closest ? `${matchDetail.why} ${closest}` : matchDetail.why;
  } else {
    base = composeCupShiftExplanation(matchDetail, displayBaseLabel, displayLabel);
  }

  // Phase 223: a style whose guidance stays in this line when it is only an
  // attribute (mastectomy, on a bra sold in letter sizes) leads it. Its note
  // defers to a certified fitter for a medical reason, and Phase 222's letter
  // size beside it does not change that. The size sentence still follows.
  if (matchDetail && matchDetail.headlineStyleNote) {
    base = `${matchDetail.headlineStyleNote} ${base}`;
  }

  let sentence = substitutionWhy(base, substitution);

  // Phase 363, Part 2: the lettering this listing's own cup letters chose, on
  // every path a band/cup size reaches. Phase 408 (Dan's decision, 2026-10-09):
  // the label explanation comes first, with her size connected to the store's
  // label for it where the two differ (storeLabelWhyLead()); until then it was
  // the last sentence, after the reason (Phase 379).
  const listingCupLetters = (factors && factors.listingCupLetters) || null;
  const lead = storeLabelWhyLead((storeLabel && storeLabel.herLabel) || null, listingCupLetters, (storeLabel && storeLabel.brandLetters) || null);
  if (lead) sentence = `${lead} ${sentence}`;

  // Phase 363, Part 3: the half cup this listing sells between her two whole
  // cups, where it is the closest to her measurements. Named as shown.
  const halfCup = factors && factors.halfCup;
  if (halfCup) {
    sentence = `${sentence} Your measurements fall between ${halfCup.lower} and ${halfCup.upper}, and this listing sells the half cup between them, ${halfCup.shown}, which is the nearest size to your measurements.`;
  }

  return sentence;
}

/**
 * Phase 241 (scope item 3h): what to check once the bra arrives, shown under
 * the "why" sentence only when this result carries a real reason to check.
 *
 * Not a help panel, and not the same text every time. A shopper whose result
 * is a confident match to her own size has nothing specific to look for, so
 * she gets nothing. A substitute moves the band, the cup, or both, and each
 * move has its own way of going wrong once worn (a bigger band rides up, a
 * smaller cup spills), so each relation gets the check for that move. A lower
 * tier with no substitute gets the check for the part that is least certain:
 * the cups when this style moved the cup, otherwise both halves.
 *
 * Letter-sized results get their own wording. Those are mostly wire-free and
 * hookless, so a check about wires or hooks would be describing a different
 * garment.
 *
 * Written for this project from general fitting knowledge, not adapted from
 * any retailer's or brand's own guide.
 *
 * Phase 317: each substitute's tip now ends with which way to read what she
 * finds, too big, too small or right, in the same fit-feel words: a band that
 * rides up or a cup that gaps is too big, one that digs in or spills is too
 * small. A firmer band is right as long as she can breathe deeply, and one
 * that still digs in on the loosest hook is too tight. The two own-size checks ('cup-check', 'band-and-cup-check') are not
 * substitutes and are unchanged.
 */
const FIT_CHECK_TIP_TEXT = {
  'sister-size-up': 'When it arrives, check the band first, since that is the part that got bigger. It should feel snug and stay level around your back when you raise your arms. If it rides up, try a tighter hook, and if it still rides up, the band is too loose for you and a smaller band would fit better.',
  'sister-size-down': 'When it arrives, check the band first, since that is the part that got smaller. Firmer than you are used to is fine as long as you can breathe deeply and slide two fingers under it at the back. If it digs in or leaves deep marks even on the loosest hook, the band is too tight for you.',
  'same-band-larger-cup': 'When it arrives, check the cups, since the band is the same as your size. The top edge should lie flat against you and the fabric should be smooth. If there is still empty space or wrinkling in the cup after you lean forward and settle into it, the cup is too big for you and a smaller one would fit better.',
  'same-band-smaller-cup': "When it arrives, check the cups, since the band is the same as your size. Nothing should spill over the top edge or out at the sides, and the edge shouldn't cut into you. On an underwired bra, the wire should rest on your ribcage around your breast, not on it, and the center between the cups should touch your chest.",
  'band-up-same-cup': "When it arrives, check the band and the cups, since a bigger band with the same cup letter is both looser and roomier. The band should feel snug and stay level around your back when you raise your arms, and the cups shouldn't gap at the top edge. If either feels loose, it is too big for you.",
  'band-down-same-cup': 'When it arrives, check the band and the cups, since a smaller band with the same cup letter is both firmer and holds less. You should still breathe comfortably with the band fastened, and nothing should spill over the top edge or out at the sides of the cups. If either digs in, it is too small for you.',
  'different-size': 'When it arrives, check the band and the cups one at a time, since this size differs from yours in both. The band should feel snug and stay level when you raise your arms, and the cups should lie smooth. A band that rides up or a cup that gaps means too big, and one that digs in or spills means too small.',
  'cup-check': 'When it arrives, check the cups closely, since the cup was adjusted for this style. They should lie smooth with no gap at the top edge, nothing should spill over the top or out at the sides, and any wire should rest on your ribcage around your breast rather than on it.',
  'band-and-cup-check': 'When it arrives, check the band and the cups one at a time. The band should feel snug and stay level around your back when you raise your arms. The cups should lie smooth, with no gap at the top edge and nothing spilling over it.',
  'letter-size-up': 'When it arrives, check that the band stays in place when you raise your arms instead of riding up, and that the cups lie against you without gaping or wrinkling, since a size up gives more room in both. If it feels easy and stays put, it fits, and if it slides or gapes, it is too big for you.',
  'letter-size-down': "When it arrives, check that the band doesn't dig in or leave deep marks, and that nothing spills over the edges of the cups, since a size down gives less room in both. Firm but comfortable is right, and if it pinches or you spill over, it is too small for you.",
  'letter-size-check': 'When it arrives, check that the band lies flat and stays in place when you raise your arms, and that the cups cover you smoothly without gaping at the top or spilling over the edges. If it slides up or gapes, a size down may suit you, and if it digs in or you spill over, a size up may.',
};

// The badge values that are a real but hedged fit rating ("Possible Match",
// "Limited Data"). 'Great match' and 'Good match' are confident; the three
// non-ratings styleFitBadgeText() names get no tip, because there is no fit
// judgement for a check to follow up on.
const FIT_CHECK_LOWER_TIERS = _bcK.RATING_LADDER.slice(2);
const FIT_CHECK_NON_RATINGS = ['Not sized like a bra', 'Sold in girls sizes', 'Beyond supported sizes', "Outside this brand's range", "Not on this brand's chart", "Between this brand's chart rows"];

/**
 * Which tip, if any, applies. Returned as a key so the diagnostic recorder can
 * report what was shown by its shape, as it does for the size override.
 *
 * @param {{relation?:string|null, confidence?:string|null, matchDetail?:object|null, letterSized?:boolean}} ctx
 *   relation: how the shown size relates to the shopper's own (a substitute's,
 *   or a chosen size's), null or 'exact' when it is her own size.
 *   confidence: the rating actually on the badge, null when no badge shows.
 *   letterSized: the shown size is a letter (S/M/L), not a band and cup.
 * @returns {string|null} a FIT_CHECK_TIP_TEXT key, or null when nothing should show
 */
function fitCheckTipKey(ctx) {
  if (!ctx) return null;
  const { relation, confidence, matchDetail, letterSized } = ctx;
  // Not a bra, or a style whose own note sends the shopper to a certified
  // fitter (mastectomy, Phase 223): a generic check would contradict it.
  if (matchDetail && (matchDetail.type === 'outOfScope' || matchDetail.styleKey === 'mastectomy' || matchDetail.headlineStyleNote)) return null;
  if (FIT_CHECK_NON_RATINGS.includes(confidence)) return null;
  const moved = !!relation && relation !== 'exact';
  const lowerTier = FIT_CHECK_LOWER_TIERS.includes(confidence);

  if (letterSized) {
    if (relation === 'size-up') return 'letter-size-up';
    if (relation === 'size-down') return 'letter-size-down';
    return (moved || lowerTier) ? 'letter-size-check' : null;
  }
  if (moved) return Object.prototype.hasOwnProperty.call(FIT_CHECK_TIP_TEXT, relation) ? relation : 'different-size';
  if (!lowerTier) return null;
  if (matchDetail && matchDetail.type === 'cupShift' && matchDetail.shiftMagnitude) return 'cup-check';
  return 'band-and-cup-check';
}

/**
 * @param {string|null} key - fitCheckTipKey()'s answer
 * @returns {string|null}
 */
function fitCheckTipText(key) {
  return (key && FIT_CHECK_TIP_TEXT[key]) || null;
}

/**
 * Phase 318 (scope item 3c): the hint under "Choose a different size", which
 * says why a shopper would use it. Shown under the link whenever the link is
 * offered and no choice is active (popup.js's renderSizeOverrideLayer()).
 * The two reasons are the owner's own: feeling between sizes, and doubting
 * the calculated size. It promises only what the Phase 237 layer does, stock
 * and a re-rated badge for the picked size on this listing; it never says the
 * pick is right, and says nothing about measurements, which the choice never
 * touches.
 */
const CHOOSE_SIZE_HINT_TEXT = 'In between sizes, or think we got your size wrong? Try another to see its stock and match rating here.';

/**
 * This phase's Fix 2: the calculation panel's own compact "This
 * product's adjustment" step — deliberately different framing than
 * styleFitExplanation() above it. That one is the always-visible,
 * consumer-facing PROSE sentence explaining the fit reasoning; this is
 * the calculation narrative's own short, factual step (a plain "+N
 * cup(s)" fact plus one clause), living in the deeper "How Measured
 * calculated this" panel alongside "Your measurements" / "Your base
 * size" / "Recommended." Reuses the SAME generic-convention-vs-
 * specific-product-claim distinction composeCupShiftExplanation() now
 * makes (Fix 3) — both must independently read differently for the two
 * cases, not just one of them.
 *
 * @param {{matchDetail?: object}|null} factors - getAdjustedSize()'s confidenceFactors
 * @returns {string}
 */
// This phase's Fix 1: extracted to a named constant (not just a
// repeated string literal) so popup.js can detect "no adjustment was
// applied" by identity, to decide whether to show its own separate,
// always-visible "style adjustment" note — decoupled from the
// confidence badge, which now derives its value independently (see
// sizeAvailability.js's gridMatchConfidence()).
const NO_STYLE_ADJUSTMENT_NOTE = 'No style-specific adjustment for this cut.';


function composeAdjustmentSummary(factors) {
  const matchDetail = factors && factors.matchDetail;
  if (!matchDetail) return NO_STYLE_ADJUSTMENT_NOTE;

  // Phase 66: the garment is not sized by band and cup at all, so there
  // is no adjustment to describe and saying "no style-specific
  // adjustment" would imply one was considered and declined. What
  // actually happened is that the whole question does not apply.
  if (matchDetail.type === 'outOfScope') {
    return 'This product is not sized by band and cup, so no bra-size adjustment applies.';
  }

  // Phase 308: no single size was worked out, so there is nothing for a style
  // to adjust.
  if (matchDetail.type === 'brandChartGap') {
    return "No single size of this brand's was worked out, so no style adjustment applies.";
  }

  // Phase 383 (Dan's decisions, items 1, 2 and 5).
  if (matchDetail.type === 'bandOnly') {
    return "This listing is sold by band only: your band is read as its band, and the cup fit isn't checked.";
  }
  if (matchDetail.type === 'oneSizeOnly') {
    return 'This listing comes in one size only, so no bra-size adjustment applies.';
  }
  if (matchDetail.type === 'brandDataUnavailable') {
    return "Measured Size's brand data didn't load, so no brand or listing adjustment was made.";
  }
  if (matchDetail.type === 'storeSizesUnread') {
    return "This store's sizes couldn't be read, so no listing adjustment was made.";
  }

  if (matchDetail.type === 'cupShift') {
    if (!matchDetail.shiftMagnitude) {
      // This phase's Fix 3 (real bug, live-confirmed on a ThirdLove
      // minimizer). A zero cup shift returned the same fully generic
      // line as "we could not work out what this product is," so a
      // style that had been classified correctly, unambiguously, and
      // with its own researched entry in styleModifiers.json was
      // presented to the user as if nothing had been identified at all.
      //
      // Not an edge case: eleven of the eighteen styles in
      // styleModifiers.json carry cupShift 0, so the majority of
      // successful classifications were being reported as failures on
      // the popup's always-visible note. Naming the style is the
      // minimum honest output here; the style's full note appears in
      // the "why" sentence (see composeCupShiftExplanation), which is
      // the surface prose belongs on.
      // "style", not "cut": most of the styles that reach this branch
      // are deliberately NOT cuts. underwire and wireless are
      // construction, racerback and strapless are strap configuration,
      // and the lining keys describe padding. Calling those a "cut"
      // would contradict the axis separation the classifier was
      // restructured around, and their own notes say plainly that they
      // are not about cup shape.
      if (!matchDetail.styleKey) return NO_STYLE_ADJUSTMENT_NOTE;
      return `No cup adjustment for this ${humanizeStyleKey(matchDetail.styleKey)} style.`;
    }
    // Phase 57: whole letters only, matching the size actually shown.
    // This used to print "-0.5 cups." beside a size that had moved a
    // full letter, because applyCupShift() quantizes any fraction.
    const letters = Math.max(1, Math.round(Math.abs(matchDetail.shiftMagnitude)));
    const sign = matchDetail.shiftDirection > 0 ? '+' : '-';
    const cupWord = letters === 1 ? 'cup' : 'cups';
    const humanized = humanizeStyleKey(matchDetail.styleKey);
    const source = matchDetail.usedProductClaim
      ? "This product's own description specifies this adjustment."
      : `${styleSubject(humanized, 'styles')} typically need this adjustment.`;
    return `${sign}${letters} ${cupWord}. ${source}`;
  }

  // Phase 426: refused on the listing's own fits.
  if (matchDetail.type === 'fitLeavesOut') {
    return `Not matched: none of this listing's own fits is made for your cup${matchDetail.closest ? `, and the closest it sells is ${matchDetail.closest}` : ''}.`;
  }

  // Phase 427: refused on the cups the listing's own words give for every size.
  if (matchDetail.type === 'listingCupsLeaveOut') {
    return `Not matched: this listing says it is made for ${matchDetail.from} to ${matchDetail.to} cups, not yours${matchDetail.closest ? `, and the closest it sells is ${matchDetail.closest}` : ''}.`;
  }

  // Phase 427: refused on her letter's printed cups.
  if (matchDetail.type === 'letterCupsLeaveOut') {
    return `Not matched: this listing's ${matchDetail.letter} is made for ${matchDetail.from} to ${matchDetail.to} cups, not yours${matchDetail.closest ? `, and the closest it sells is ${matchDetail.closest}` : ''}.`;
  }

  // Phase 425: refused on the listing's own listed sizes.
  if (matchDetail.type === 'listedSizesLeaveOut') {
    return `Not matched: none of this listing's own size options lists your size, and the closest it lists is ${matchDetail.closestCell}, under ${matchDetail.closestListed}.`;
  }

  // Phase 21 Part 1: the deep panel is where the SPECIFIC reason for an
  // unresolved conversion belongs (the always-visible "why" sentence
  // above stays general, per its own one-sentence constraint).
  if (matchDetail.type === 'unresolvedAlpha') {
    // Phase 260: the numbered-size path's own wording; it is not an S/M/L one.
    // Phase 433: in her words.
    if (matchDetail.listingBrandSizeChart) return `No numbered size could be matched. ${matchDetail.reason}`;
    return `No letter size could be matched. ${matchDetail.reason}`;
  }

  if (matchDetail.type === 'chartMatch') {
    return `Matched directly to this retailer's own size chart as ${_bcK.withArticle(matchDetail.bucketLabel)}.`;
  }

  // Phase 363: the usual letter, with how far the brand charts agree. No size
  // is named, as in every step here: her size in this project's cup letters
  // would be the wrong letters on a brand that declares its own (Phase 178).
  // Phase 364: read off the listing's own option that lists her size.
  if (matchDetail.type === 'listedSize') {
    return `Read off this listing's own size option, ${matchDetail.bucketLabel}, which lists the band and cup sizes it is made for.`;
  }

  if (matchDetail.type === 'letterConsensus') {
    // Phase 424: a brand whose letter chart is on record but couldn't be used.
    return `The letter most brands give your size: ${matchDetail.agree} of ${matchDetail.total} brand size charts that list your size give that letter.`;
  }

  // Phase 424: the brand's own chart on record, where it clearly gives another letter.
  if (matchDetail.type === 'recordedLetterChart') {
    return `Taken from the brand's own size chart, which gives your size a different letter from most brands.`;
  }

  // Phase 21 Part 2: a static-table match is only described as "read off
  // this page" when a live chart was actually read off this page.
  //
  // Same field-name bug as styleFitExplanation()'s staticTable branch
  // above, confirmed live: this read `matchDetail.isReferenceFallback`,
  // which styleAdjustment.js stopped producing when Phase 40 renamed it
  // to `fromPublishedTable`. Every real static-table result silently took
  // the FALSE branch — "Matched directly to this retailer's own size
  // chart" — even for a brands.json-table match where nothing was read
  // off this listing at all. The old TRUE-branch copy ("Matched to a
  // general reference chart... this retailer publishes no conversion of
  // its own") is also retired rather than restored: it's false for the
  // real fromPublishedTable:true case, which is this retailer's own
  // verified data, just not read live off this listing.
  if (matchDetail.type === 'staticTable' && matchDetail.listingBrandSizeChart) {
    return `Matched directly to this listing's own brand size chart as ${_bcK.withArticle(matchDetail.bucketLabel)}.`;
  }
  if (matchDetail.type === 'staticTable') {
    return matchDetail.fromPublishedTable
      ? `Matched to this retailer's own size chart as ${_bcK.withArticle(matchDetail.bucketLabel)}, published on their site rather than read from this listing's page.`
      : `Matched directly to this retailer's own size chart as ${_bcK.withArticle(matchDetail.bucketLabel)}.`;
  }

  return NO_STYLE_ADJUSTMENT_NOTE;
}

/**
 * Phase 349: how far a band/cup size is from hers, in the words a shopper
 * sizes by: band sizes, and cup sizes of volume. Volume, not letters: a sister
 * size holds the same cup under a different letter, so "the same cup volume"
 * is the true thing to say about it, however far its letter is.
 *
 * @param {number} bandDiff - band steps, negative for a smaller band
 * @param {number} volumeDiff - cup letters of volume (bandDiff + cupDiff), negative for less
 * @returns {string} e.g. "six band sizes smaller, with the same cup volume"
 */
function bandCupDistancePhrase(bandDiff, volumeDiff, sisterShown) {
  const words = _bcK.NUMBER_WORDS;
  const count = (n, noun) => `${words[Math.abs(n)] || Math.abs(n)} ${noun}${Math.abs(n) === 1 ? '' : 's'}`;
  if (bandDiff === 0) return `${count(volumeDiff, 'cup size')} ${volumeDiff > 0 ? 'larger' : 'smaller'} on the same band`;
  // Phase 448 (Dan's brief, item 3): in plain letters, as the card line says it.
  return bandAndCupLettersPhrase(bandDiff, volumeDiff, sisterShown, { closest: true });
}

/**
 * Availability — NOT a confidence level, a gate: "can you actually buy
 * this size on THIS listing." Its own label/icon/color vocabulary,
 * deliberately never reusing the confidence-dot styling from the two
 * badges above, so it can never be misread as a third confidence tier.
 *
 * Reference table of every reachable value, kept here so a new value
 * added to either input is a visible, deliberate choice to also add
 * copy, not an accidental gap. Corrected this phase — it had drifted
 * behind the function below it, still naming two labels ("Sister size
 * available", "Closest size available") that the Fix 3 merge further
 * down this same file retired; re-verified directly against the
 * function body rather than assumed correct because it looked settled:
 *
 *   Label                    | gridResult.status / gridSkippedReason / productUnavailable
 *   --------------------------|----------------------------------------
 *   Product unavailable       | productUnavailable: true (checked FIRST, overrides everything else)
 *   This size is in stock     | status: 'exact' | 'substituted' | 'approximate' (merged, see Fix 3 below)
 *   Not available here        | status: 'out-of-range'
 *   Not confirmed here        | status: 'out-of-range' with unreadNearSize (Phase 353)
 *   Availability not tracked  | gridResult: null, reason: 'alpha-sized' | 'no-grid-data' | 'no-size-resolved' | 'not-sized-like-a-bra' | 'stock-list-unread' | 'size-list-unread' | 'brand-chart-gap' | null
 *                             | (one visible label, a tooltip per reason); also status 'exact' | 'substituted' | 'approximate' with stockUnconfirmed (Phase 367)
 *   Low stock                 | gridResult: null, stockStatus.state: 'low-stock' (Phase 53)
 *
 * Three real, distinguishable states this maps onto (a later phase's
 * explicit requirement): "size available" (exact/substituted/
 * approximate, all real purchasable candidates), "product unavailable"
 * (the whole listing, independent of size — content.js's
 * detectProductUnavailable() is what makes this third state real rather
 * than indistinguishable from "not checked" or "out-of-range," which
 * both used to be the closest available answer for a genuinely
 * discontinued listing even though neither one means that), and "not
 * available here" (a real check ran, nothing purchasable was found).
 * Low stock is a fourth, later addition: real, retailer-stated, and
 * neither good nor bad on its own.
 *
 * Fix 2 (real bug, second occurrence of the same class this project has
 * already hit once — internal system vocabulary leaking into the
 * default-VISIBLE label): 'alpha-sized' used to render its own
 * distinct label ("Not sized by band and cup") in the same primary
 * slot a real availability result occupies. Two problems at once: the
 * wording named this app's own internal band/cup-vs-alpha distinction
 * (meaningless to a user), and it was shown even on pages where a real
 * alpha-size selector (S/M/L, live-confirmed on Old Navy) WAS
 * successfully read — because popup.js used to treat "this style is
 * alpha-sized" and "we have no availability data" as the same case,
 * when they're not. Now 'alpha-sized' only ever reaches here when a
 * real alpha selector genuinely couldn't be read either (see
 * popup.js's gridSkippedReason wiring) — a real "not checked," same as
 * the band/cup equivalent — so it shares that exact visible label.
 * Only the TOOLTIP (a secondary, hover/click-only affordance) still
 * names the S/M/L-specific reason, in plain language, for anyone who
 * clicks for more detail.
 *
 * @param {{status:string}|null} gridResult - sizeAvailability.js's unchanged return value
 * @param {'alpha-sized'|'no-grid-data'|'no-size-resolved'|'not-sized-like-a-bra'|'stock-list-unread'|'size-list-unread'|'brand-chart-gap'|null} gridSkippedReason
 * @param {string} [productName] - product.name, the same name shown at
 *   the top of the popup (e.g. "Smooth Push-Up Bra") — what a user
 *   actually scans for on the page. Two real, live-caught bugs this
 *   replaced: it used to be product.brand (the product's own JSON-LD
 *   brand/LINE, e.g. "Very Sexy" — additive marketing text that isn't
 *   on the product itself), then briefly the RETAILER's display name
 *   (e.g. "Victoria's Secret") — neither is what a user scans the page
 *   for to identify which listing this refers to. Falls back to
 *   generic "this listing" phrasing when absent.
 * @param {boolean} [productUnavailable] - content.js's detectProductUnavailable() — checked FIRST, overrides every other input.
 * @param {object|null} [stockStatus]
 * @param {string|null} [calculatedLabel] - Phase 303: the band and cup size that WAS worked out, as shown on screen, when 'no-size-resolved' is the reason. Absent means no size was worked out at all
 * @param {string|null} [nearestLabel] - Phase 349: the nearest in-stock size past the band/cup outer limit, as shown on screen (calculatedLabel is her own size, the same way). Absent means gridResult's own labels are used
 * @returns {{label:string, tooltip:string, icon:string, cls:string}}
 */
function availabilityInfo(gridResult, gridSkippedReason, productName, productUnavailable, stockStatus, calculatedLabel, nearestLabel) {
  const retailer = productName || 'this retailer';

  // Phase 447 (Dan's brief, item 2): her own size, sold out in the colour on
  // screen and in stock in another (decideAnswer.js herSizeInAnotherColour()).
  if (!productUnavailable && gridResult && gridResult.herInAnotherColour) {
    const found = gridResult.herInAnotherColour;
    return {
      label: soldOutInThisColourLine(found),
      icon: '!',
      cls: 'availWarn',
      tooltip: `Your size is sold out in the color on screen, and in stock in ${colourListPhrase(found.colours, found.colours.length)}. Pick one of those colors on the page to buy it in your size.`,
    };
  }

  if (productUnavailable) {
    return {
      label: 'Product unavailable',
      icon: '⊘',
      cls: 'availBad',
      tooltip: `${retailer === 'this retailer' ? 'This listing' : retailer} appears to be out of stock or no longer available, independent of size.`,
    };
  }

  if (!gridResult) {
    // Fix 1 (real bug, live-confirmed twice now): this icon glyph used
    // to be an em dash ('—'), which — rendered right before the label
    // text in the DOM ("<icon> <label>") — visually reads as a single
    // dash-joined phrase, even though no individual STRING here
    // actually contains a dash construction. That's exactly why a
    // naive per-string regex audit missed it: the dash lives in a
    // separate icon field, not concatenated text. '○' (open circle)
    // reads as a neutral/empty glyph without being a punctuation mark
    // that can be misread as a broken sentence.
    //
    // Fix 2: the visible label is the SAME neutral "Not checked" for
    // every "no real availability data" case — only the tooltip
    // (secondary, hover/click-only) varies by reason, naming the
    // S/M/L-specific explanation in plain language when relevant.
    // This phase's Part 1 (real bug): both branches below used to read
    // "Not checked" with a tooltip beginning "we couldn't read...",
    // which describes an ATTEMPT THAT FAILED. On the great majority of
    // listings nothing was attempted, because the page publishes no
    // per-size stock state this extension can read. Saying "we
    // couldn't" for that is the same collapse of two different
    // situations into one label that domTrigger.js already had to
    // separate (trigger-not-found vs content-never-appeared).
    //
    // Live-verified this phase, and the distinction is real: SKIMS
    // marks NOTHING on its size options (no disabled, no aria-disabled,
    // no class, no strikethrough, opacity 1, before and after picking a
    // band), so there is genuinely nothing to read there and never was.
    // Neither of these is a failure, so neither should read like one.
    // Phase 32 (real bug): this case used to read "This listing is sold
    // in letter sizes rather than band and cup, and no size for it could
    // be matched to your measurements, so no stock check was attempted."
    // The first half of that sentence is a false explanation. Phase 31's
    // investigation established that letter-sized listings CAN have
    // availability read generically, Old Navy included, so the sizing
    // system is not what blocks this and never was.
    //
    // The real and only cause is the second half: no confident size was
    // determined for this listing at all, so there is no size to look
    // stock up for. Naming the wrong mechanism is worse than saying
    // nothing, because it teaches something false about why it failed.
    //
    // 'alpha-sized' is still accepted as an alias so an older cached
    // payload cannot fall through to the wrong branch.
    // Phase 53 (real bug, live-confirmed on a real Amazon Bravado Designs
    // listing): this badge read "Availability not tracked" while the
    // explanation directly below it read "This retailer says there are only 3
    // left." One card, two lines, disagreeing.
    //
    // Nothing was wrong with the detection. Phase 52 read the retailer's own
    // "Only 3 left in stock" correctly and surfaced it in the sentence, but
    // this badge was never given the same state, so it kept answering from
    // the only thing it could see: no per-size stock grid, therefore nothing
    // tracked. Two sources of truth for one question.
    //
    // Placed inside the no-grid branch on purpose. Where a listing DOES
    // publish per-size stock, that is the more specific answer to the
    // question this badge asks (is YOUR size available), and the low-stock
    // sentence still shows alongside it. This only replaces the cases that
    // currently claim nothing is known, where the retailer has in fact said
    // something.
    if (stockStatus && stockStatus.state === 'low-stock') {
      const units = typeof stockStatus.unitsLeft === 'number' ? stockStatus.unitsLeft : null;
      return {
        label: 'Low stock',
        icon: '!',
        cls: 'availWarn',
        // Scope stated plainly: a retailer's low-stock line is about the
        // listing, not about your size. This badge sits in a per-size slot,
        // so leaving that unsaid would overstate what is known.
        tooltip: units === 1
          ? 'This retailer says there is only 1 left of this listing. That is the whole listing, not your size specifically.'
          : `This retailer says there are only ${units === null ? 'a few' : units} left of this listing. That is the whole listing, not your size specifically.`,
      };
    }

    // Phase 262: an out-of-scope listing that nonetheless published a
    // readable size grid. showProductMatch() drops that grid's verdict before
    // calling this (its own comment says why), and hands this reason instead,
    // so the neutral label below is not reached through the wrong explanation:
    // nothing failed to be read here, and no size failed to be worked out. A
    // size was worked out and this listing does not sell sizes of that kind.
    if (gridSkippedReason === 'not-sized-like-a-bra') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: `${retailer === 'this retailer' ? 'This listing' : retailer} is not sold in band and cup sizes, so your size is not one of its options and there was no stock check to run.`,
      };
    }

    // Phase 383 (Dan's decisions, items 2 and 5): a listing sold in one size
    // only, and Measured's own brand data failing to load. Nothing of hers was
    // looked up, so no stock is claimed, and the tooltip says why.
    if (gridSkippedReason === 'one-size-only') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: `${retailer === 'this retailer' ? 'This listing' : retailer} comes in one size only, so there is no size of yours on it to check stock for.`,
      };
    }
    if (gridSkippedReason === 'brand-data-unavailable') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: "Measured Size couldn't load its brand data, so it didn't match your size to this listing's sizes or check their stock. Close and reopen Measured Size to try again.",
      };
    }

    // Phase 306: the brand's own size calculator refused this body, so no size
    // of the brand's was worked out and none was looked up. Not "couldn't be
    // confirmed" (Phase 303's sentence below): the brand itself says it has
    // no size for these measurements.
    if (gridSkippedReason === 'brand-calculator-refused') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: `The brand's own size calculator gives no size for your measurements, so there was no size on ${retailer === 'this retailer' ? 'this listing' : retailer} to check stock for.`,
      };
    }

    // Phase 308: the brand's own size chart gives no single size for this
    // body, so none was looked up. Same reasoning as the calculator above.
    if (gridSkippedReason === 'brand-chart-gap') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: `The brand's own size chart gives no single size for your measurements, so there was no size on ${retailer === 'this retailer' ? 'this listing' : retailer} to check stock for.`,
      };
    }

    // Phase 303: two situations shared this sentence, and only one of them is
    // what it says. Every 'no-size-resolved' popup.js sends today carries a
    // band and cup size that WAS worked out and is the headline (styleAdjustment.js's
    // unresolvedAlphaSizeResult()); what failed is matching it to one of this
    // listing's own sizes, the cup not verified, no chart cell, or a combined
    // cell. Read live on ThirdLove and Blush by Phase 299, thirteen cases, all
    // told "No confident size ... could be worked out" under a size that had
    // been. So where the size is known it is named, and the sentence says what
    // could not be confirmed. The old sentence stays for the case it is true
    // of, no size at all.
    if ((gridSkippedReason === 'no-size-resolved' || gridSkippedReason === 'alpha-sized') && calculatedLabel) {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: `${retailer === 'this retailer' ? "This listing's" : `${possessiveName(retailer)}`} own sizes don't say which one is your ${calculatedLabel}.`,
      };
    }

    if (gridSkippedReason === 'no-size-resolved' || gridSkippedReason === 'alpha-sized') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: 'There was no size here to check stock against.',
      };
    }

    // Phase 292, the fifth reason, and it exists because the one below it was
    // being said where it is false. Phase 283's `stockPairsRequired` refusal
    // reached this function as 'no-grid-data' and was told "This retailer
    // doesn't publish which sizes are in stock in a way Measured can read" --
    // on ThirdLove and Montelle, the two hosts that had it, the retailer
    // publishes exactly that, Phase 258 built the reader for it, and the list
    // simply did not arrive. Phase 289 recorded that as its own "Found, not
    // fixed"; this is it.
    //
    // Deliberately NOT given to every refusal on that path. popup.js routes
    // here only where src/shopifyVariantFeed.js marked `pairsListDeclared`,
    // which is true only on a host that really does publish a list this
    // project reads. SKIMS declares the same refusal with no list behind it,
    // and the sentence below is accurate for it, so it keeps it: a fifth
    // reason that over-claimed in the other direction would be the same bug
    // wearing different words.
    //
    // Same label, same icon, same muted class as the other four. The label is
    // the one thing a shopper reads without hovering, and what it has to say
    // is unchanged: nothing about your size's stock is being claimed. What
    // moves is the explanation behind it, which is the only part that was
    // wrong.
    if (gridSkippedReason === 'stock-list-unread') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: "This retailer does publish which sizes are in stock, but its list couldn't be read just now, and this listing's size options don't say which band and cup combinations exist on their own. So no stock check was made this time.",
      };
    }
    // Phase 364, Part 7: the page shows a size selector, and its sizes had not
    // appeared by the time Measured read it (Amazon builds its size list after
    // the page loads). Said as it is, never as "this retailer doesn't publish".
    if (gridSkippedReason === 'size-list-unread') {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: "This listing's sizes couldn't be read: its size options hadn't loaded when Measured Size read the page, so no size on it was checked. Close and reopen Measured Size to read them again.",
      };
    }
    return {
      label: 'Availability not tracked',
      icon: '○',
      cls: 'availNeutral',
      tooltip: "This store doesn't show stock for each size on the page, so check it when you pick your size.",
    };
  }
  // This phase's Fix 3 (real bug, live-confirmed on the Bombshell
  // Add-2-Cups Push-Up Bra): 'substituted' and 'approximate' used to
  // render their OWN labels here ("Sister size available", "Closest
  // size available") — wording that describes what KIND of match was
  // made, not whether the size actually being shown (e.g. 36DDD) is
  // itself in stock. A real substitution occupying this slot silently
  // displaced the one thing this badge exists to answer. Every status
  // that reaches this point (exact/substituted/approximate) already
  // means a real, purchasable candidate was found and IS what's being
  // shown as the headline — so this badge now answers ONLY that
  // question, uniformly. Which kind of match produced it is instead
  // folded into styleFitExplanation()'s own "why" sentence (Phase 20
  // Fix 3 — a standalone match-type badge used to exist here too, but
  // was removed as redundant with that sentence).
  // Phase 367, Part 4: the size shown is one the listing makes in the colour
  // shown (its own variation tree says so), and the page shows no stock for it:
  // Target's chips show stock only for the combinations they link to
  // (src/sizeAvailability.js withStockShown()). So no stock is claimed.
  if (gridResult.stockUnconfirmed && (gridResult.status === 'exact' || gridResult.status === 'substituted' || gridResult.status === 'approximate')) {
    // Phase 436 (Dan's brief, item 2): two rows, bands and cups, with no list of
    // which combinations are in stock (Lane Bryant). Her size is in both rows;
    // whether it is in stock only shows once it is chosen there.
    if (gridResult.stockUnreadOnRows) {
      return {
        label: 'Availability not tracked',
        icon: '○',
        cls: 'availNeutral',
        tooltip: "This listing shows its bands and cups in two rows, and they don't say which sizes are in stock, so no stock is claimed. Check it when you pick your size.",
      };
    }
    return {
      label: 'Availability not tracked',
      icon: '○',
      cls: 'availNeutral',
      tooltip: "This size is made in the color shown, but the page doesn't show whether it's in stock until it's chosen there, so no stock is claimed.",
    };
  }
  if (gridResult.status === 'exact' || gridResult.status === 'substituted' || gridResult.status === 'approximate') {
    // Phase 57: "In stock" alone did not say WHAT was checked. The check
    // is strictly per-size, and on a substitution it refers to the
    // SUBSTITUTED size in the headline, not the shopper's calculated
    // size, so "your size" would be wrong here as often as "this
    // product" would be. "This size" is the one claim that is true in
    // all three statuses that reach this line, and it names the size
    // sitting directly above the badge.
    // The tooltip states the confirmation and stops. It used to add
    // "Nothing else on the listing was checked", which is true but
    // describes this project's own procedure rather than anything about
    // the product, and leaves a shopper with nothing to do about it.
    // Kept deliberately narrow ("this size", not "this product") for
    // the reason above: the claim really is per-size.
    return { label: 'This size is in stock', icon: '✓', cls: 'availGood', tooltip: 'This size is available on this listing.' };
  }
  // Phase 360: the store's own stock answer was read and has no size in stock
  // at all in the colour shown (Brooks, CUUP's wired bras). Phase 358 told her
  // the list "couldn't be read just now"; it was read, and it was empty.
  if (gridResult.status === 'out-of-range' && gridResult.nothingInStock) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || null;
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: gridResult.nothingInStockFrom === 'page'
        ? `Nothing is in stock in your size${shown ? `, ${shown},` : ''} on this listing right now. The listing shows every size sold out in the color shown.`
        : `Nothing is in stock in your size${shown ? `, ${shown},` : ''} on this listing right now. The store's own stock list shows no size in stock in the color shown.`,
    };
  }
  // Phase 383 (Dan's decision, item 1): a listing sold by band alone. Its own
  // words give a cup range that leaves out hers; or none of its bands in stock
  // is close enough, and the closest is named, in bands only (its cups are
  // never read).
  if (gridResult.status === 'out-of-range' && gridResult.bandOnly) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    if (gridResult.cupRangeExcluded) {
      return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: `${gridResult.note} Your size is ${shown}.` };
    }
    const near = gridResult.nearestBeyondReach;
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: near && !near.unnamed && typeof near.bandDiff === 'number' && near.bandDiff !== 0
        ? `This bra is sold by band only, and your size, ${shown}, isn't within one band of a band in stock here. The closest size that is, ${nearestLabel || near.label}, is ${bandOnlyDistancePhrase(near.bandDiff)}, ${TOO_FAR_TO_RECOMMEND}.`
        : `This bra is sold by band only, and no band in stock here is close enough to your size, ${shown}, to recommend.`,
    };
  }
  // Phase 427 (Dan's rule, 2026-10-12): the listing's own words give one cup
  // range for every size, and hers is outside it; the closest it sells is
  // named, for naming only.
  if (gridResult.listingCupsLeftOut) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    const [from, to] = gridResult.listingCups || [];
    const says = gridResult.listingCupsFromTitle ? "This listing's title says it is made for" : 'This listing says it is made for';
    // Phase 427 (Dan, 2026-10-12): the same bra in her cup group, where the page links it.
    const sibling = gridResult.siblingListing ? ` The same bra is sold for your cup as its own listing, "${gridResult.siblingListing}".` : '';
    const closest = gridResult.closestInStockLabel ? ` ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` : '';
    return { label: NOT_MADE_HERE_LABEL, icon: '✕', cls: 'availBad', tooltip: `${says} ${from} to ${to} cups, not your size, ${shown}.${sibling}${closest}` };
  }
  // Phase 364, Part 1: a listing that sells only letter sizes, and no source
  // gives her size a letter (popup.js; styleAdjustment.js
  // closestLetterBeyondSources()). Her own size is not a size this listing
  // sells, so it is not offered as one; the closest letter it does sell is
  // named, with what it was taken from, and never recommended.
  if (gridResult.status === 'out-of-range' && gridResult.noLetterSource) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    const c = gridResult.closestLetter;
    // A brand with letter sizing on record that the usual conversion does not
    // stand in for (Phase 363): its own record is there, and does not reach her.
    // Phase 366, Part 5 (Dan's request): where the brand's own letter chart is
    // made for a range her size is past, say so plainly: "Pepper's letter sizes
    // are made for AA to B cups; your size is 34C". Only for a brand whose cup
    // letters are this project's (ownLettersShown), so the range reads true.
    // Phase 371, Part 1.3 (Dan's decision): every brand whose letter chart ends
    // before her size, including one printing its own letters, whose range
    // comes already converted into them (popup.js, coverageCupsShown): "Aubade's
    // letter sizes are made for A to E cups; your size is 34F".
    const cupsShown = c && Array.isArray(c.coverageCupsShown) && c.coverageCupsShown.length === 2 ? c.coverageCupsShown : null;
    const cov = c && c.source === 'brand-table' && c.sourceName && (c.ownLettersShown === true || cupsShown) ? c.coverage : null;
    const cups = cov ? (cupsShown || cov.cups) : null;
    const range = cov && cov.past
      ? ({
        cup: `${cups[0]} to ${cups[1]} cups`,
        band: `bands ${cov.bands[0]} to ${cov.bands[1]}`,
        both: `bands ${cov.bands[0]} to ${cov.bands[1]} and ${cups[0]} to ${cups[1]} cups`,
      })[cov.past]
      : null;
    // Phase 378, Part 3.7 (Dan's decision): her band past the chart's bands is
    // said from the end she is past: "HATCH's letter sizes start at a 30 band".
    const bandEnd = cov && cov.past === 'band' && cov.bandSide
      ? (cov.bandSide === 'below' ? `start at ${_bcK.withArticle(cov.bands[0])} band` : `end at ${_bcK.withArticle(cov.bands[1])} band`)
      : null;
    // Phase 424 (Dan's decision, 2026-10-12): a brand whose own charts on
    // record give her size two or more letters, none the usual conversion's.
    const recordedLetters = c && c.source === 'brand-record' && Array.isArray(c.recordedLetters) ? c.recordedLetters : null;
    const orList = (items) => (items.length < 2 ? items[0] : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`);
    // Phase 459 (Dan's answer 1 at the merge of Phase 458: no "no letter is recommended"
    // left): where a letter can be given, it now is (Nike's usual letter, Harper Wilde's
    // pick); every refusal left is a size the brand or the listing doesn't make, and says
    // that plainly, in her letters beside the brand's where they differ (Dan's answer 1:
    // "Hanro's cups stop at E, a US DD").
    const cupSide = cov && cov.cupSide === 'below' ? 'below' : 'above';
    const usAlso = (at) => (cupsShown && cov && cupsShown[at] !== cov.cups[at] ? `, a US ${cov.cups[at]}` : '');
    const usRange = cupsShown && cov && (cupsShown[0] !== cov.cups[0] || cupsShown[1] !== cov.cups[1]) ? `, ${cov.cups[0]} to ${cov.cups[1]} in US letters` : '';
    const notOneOfIts = `so your ${shown} isn't one of its sizes.`;
    const facts = gridResult.refusalFacts || {};
    const withArticle = (letter) => `${letterSizeArticle(letter)} ${letter}`;
    const owner0 = c && c.sourceName ? possessiveName(c.sourceName) : "The brand's";
    const baseLead = recordedLetters
      ? (c.recordedLetterNotSold
        ? `${owner0} own size chart puts your ${shown} in ${withArticle(recordedLetters[0])}, which this listing doesn't sell.`
        : `${owner0} own size charts put ${shown} in ${orList(recordedLetters)}, and no single letter is sold here for it.`)
      : bandEnd
      ? `${possessiveName(c.sourceName)} letter sizes ${bandEnd}, ${notOneOfIts}`
      : (range && cov.past === 'cup')
      ? `${possessiveName(c.sourceName)} letter sizes ${cupSide === 'above' ? `stop at ${cups[1]} cups${usAlso(1)}` : `start at ${cups[0]} cups${usAlso(0)}`}, ${notOneOfIts}`
      : range
      ? `${possessiveName(c.sourceName)} letter sizes are made for ${range}${cov.past === 'both' ? usRange : ''}, ${notOneOfIts}`
      : ((c && c.source === 'usual' && c.usualAllowed === false && c.sourceName)
        ? (facts.brandChart
          ? `${possessiveName(c.sourceName)} size chart doesn't include your ${shown}.`
          : (facts.usual === null
            ? `Letter sizes don't include your ${shown}.`
            : `${possessiveName(c.sourceName)} letter sizes don't include your ${shown}.`))
        : (facts.listingChart
          ? `This listing's own size chart doesn't include your ${shown}.`
          : (facts.usual === null
            ? `Letter sizes don't include your ${shown}.`
            : (facts.usual && facts.usualSold === false
              ? `Your ${shown} is ${withArticle(facts.usual)} in letter sizes, which this listing doesn't sell.`
              : `This listing's letter sizes don't include your ${shown}.`))));
    // Phase 458 (Dan's answer 1 at the merge of Phase 457): the brand's own guide for this
    // bra names her size nowhere (Araks's bralettes at 28D, 40H, 44H): not made here, said
    // so, never "Not available here", which reads as sold out. Phase 459 (Dan's answer 1 at
    // the merge of Phase 458): in plainer words, with no "size guide" or "size record".
    const guided = gridResult.outsideBrandGuide;
    const lead = guided
      ? (guided.brand ? `${guided.brand} doesn't make this bra in your ${shown}.` : `This bra isn't made in your ${shown}.`)
      : baseLead;
    const refusalLabel = guided ? NOT_MADE_HERE_LABEL : 'Not available here';
    // Phase 458: the letter the listing sells nearest her is past two steps: named nowhere.
    if (!c || !c.label || c.beyondTwoSteps === true) return { label: refusalLabel, icon: '✕', cls: 'availBad', tooltip: lead };
    // Phase 380, Stage 4 (Dan's decision, scope section 6, item 1): no source
    // named a size, and the usual conversion names the closest in stock, for
    // naming only.
    if (c.namedOnly) return { label: refusalLabel, icon: '✕', cls: 'availBad', tooltip: `${lead} ${namedClosestSentence(c.closestInStockNamed || { label: c.label })}` };
    const owner = c.sourceName ? `${possessiveName(c.sourceName)}` : "The brand's";
    const via = c.source === 'brand-table' ? `${owner} own letter size chart`
      : (c.source === 'cup-group' ? `${owner} own sizing` : 'Most brand size charts');
    // Phase 431: the usual letter, said as most brand charts, takes a plural verb.
    const [splits, putsVerb] = (c.source === 'brand-table' || c.source === 'cup-group') ? ['splits', 'puts'] : ['split', 'put'];
    let cell = nearestLabel || c.cell;
    if (c.cell === c.own) cell = 'your size';
    else if (/^sister/.test(c.relation || '')) cell = `your sister size, ${cell},`;
    // Phase 478: by how the letter is said (sizingConstants.js indefiniteArticle()).
    const an = (letter) => _bcK.withArticle(letter);
    // Phase 373: a cell the brands split on is said as the split.
    const split = Array.isArray(c.sourceSplit) && c.sourceSplit.length === 2 ? c.sourceSplit : null;
    // Phase 418 (Phase 417's question 7, taken at its merge): where the brand's
    // own chart gives her own size a letter and this listing still refused it
    // (ThirdLove's wireless bra, whose D-and-fuller answers Phase 222 refuses),
    // "ThirdLove's own letter size chart puts your size in an M." argued against
    // the refusal above it, so it is not said.
    // Phase 424: the lead already names the letters the brand's charts give.
    const chartRefused = (c.source === 'brand-table' && c.cell === c.own && !split) || !!recordedLetters;
    const puts = chartRefused ? '' : split
      ? ` ${via} ${splits} ${cell} between ${an(split[0])} and ${an(split[1])}.`
      : ((c.sourceLetterSold === true || c.sourceLetter === c.label)
        ? ` ${via} ${putsVerb} ${cell} in ${an(c.label)}.`
        : ` ${via} ${putsVerb} ${cell} in ${an(c.sourceLetter)}, which this listing doesn't sell.`);
    return {
      label: refusalLabel,
      icon: '✕',
      cls: 'availBad',
      // Phase 380, Stage 4 (Dan's decision, scope section 6, item 1): the closest
      // size in stock is always named, for naming only, where the closest the
      // listing sells is sold out.
      // Dan, 2026-09-29: in the approved refusal format, with how far it is.
      tooltip: c.inStock || !c.closestInStockLabel
        ? `${lead} The closest size this listing sells is ${c.label}${c.inStock ? '' : ' (not in stock)'}.${puts}`
        : `${lead} The closest size this listing sells is ${c.label} (not in stock).${puts} ${namedClosestSentence(c.closestInStockNamed || { label: c.closestInStockLabel })}`,
    };
  }
  // Phase 436 (Dan's brief, item 1): the listing's own band and cup rows leave
  // her size out (La Senza's cups stop at DDD, a 32G body). Refused, saying in
  // plain words where its sizes stop, and naming the closest size its rows sell
  // (her true sister size first), whose stock is not read: "Closest size here".
  if (gridResult.status === 'out-of-range' && gridResult.rowsLeaveOut) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    const near = gridResult.nearestBeyondReach;
    const closest = near ? closestInStockSentence(near, nearestLabel || near.label, null) : null;
    return { label: NOT_MADE_HERE_LABEL, icon: '✕', cls: 'availBad', tooltip: `${rowsLeaveOutSentence(gridResult.rowsLeaveOut, shown)}${closest ? ` ${closest}` : ''}` };
  }
  // Phase 456 (Phase 455's triage, T2): her band or cup crossed out on the
  // listing's own rows (decideAnswer.js `crossedOnRows`, Lane Bryant and Soma):
  // sold out in this color, said from the row's mark; the closest open on both
  // rows within one step named, its stock unread ("Closest size here").
  if (gridResult.status === 'out-of-range' && gridResult.crossedOnRows) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    const parts = /^(\d{2})(.+)$/.exec(shown);
    const crossed = gridResult.crossedOnRows;
    const what = parts
      ? (crossed.band && crossed.cup ? `band ${parts[1]} and cup ${parts[2]}` : (crossed.band ? `band ${parts[1]}` : `cup ${parts[2]}`))
      : (crossed.band && crossed.cup ? 'its band and cup' : (crossed.band ? 'its band' : 'its cup'));
    const near = gridResult.nearestBeyondReach;
    const closest = near ? closestInStockSentence(near, nearestLabel || near.label, null) : null;
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: `This listing crosses out ${what}, so ${shown} is sold out in this color.${closest ? ` ${closest}` : ''}` };
  }
  // Phase 437 (the live sweep): her size on both rows, but not on the store's
  // own list of the sizes this listing is made in (decideAnswer.js, Bare
  // Necessities' Freya Fascinate: its 30s start at DD). Said as not made, never
  // as out of stock, the closest size the list makes named with its stock unread.
  if (gridResult.status === 'out-of-range' && gridResult.notMadeByList) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'Your size';
    const near = gridResult.nearestBeyondReach;
    const closest = near ? closestInStockSentence(near, nearestLabel || near.label, null) : null;
    return { label: NOT_MADE_HERE_LABEL, icon: '✕', cls: 'availBad', tooltip: `This bra isn't made in ${shown}: the store's own list of its sizes doesn't include it.${closest ? ` ${closest}` : ''}` };
  }
  // Phase 353: nothing readable was offered in her place, and the listing has
  // cup letters in stock that could not be read, right where her size would
  // sit. Every sentence below says her size is not here; that was not checked.
  if (gridResult.status === 'out-of-range' && Array.isArray(gridResult.unreadNearSize) && gridResult.unreadNearSize.length) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'Your size';
    // Phase 382 (B20): the closest size in stock named here too, as every other
    // refusal's tooltip names it; the card says a displaced closest line lives
    // in the tooltip, and this one named none.
    const closest = gridResult.nearestBeyondReach
      ? closestInStockSentence(gridResult.nearestBeyondReach, nearestLabel || gridResult.nearestBeyondReach.label, null)
      : null;
    return {
      label: 'Check your size on the page',
      icon: '○',
      cls: 'availNeutral',
      tooltip: `${shown} couldn't be found among this listing's sizes. ${unreadLettersSentence(gridResult.unreadNearSize, null, gridResult.unreadAreSizes === true)}${closest ? ` ${closest}` : ''}`,
    };
  }
  // Phase 305: a letter size whose nearest in-stock size is too far to
  // recommend (src/alphaSizeAvailability.js MAX_ALPHA_SUBSTITUTION_DISTANCE).
  // Said with what IS in stock and how far it is, so "not available" is not
  // read as "nothing here at all", and the reason it was not recommended is
  // the distance, stated.
  const beyond = gridResult.nearestBeyondReach;
  // Phase 458: past two steps, nothing is named; said as not in stock (or not made) alone.
  if (beyond && beyond.unnamed === true && beyond.targetLabel) {
    const notMadeHere = typeof beyond.inches === 'number' ? herNotMadeSentence(gridResult.herNotMade, calculatedLabel || beyond.targetLabel) : null;
    const sisterAlso = notMadeHere ? sisterNotMadeSentence(gridResult.herNotMade) : null;
    return {
      label: notMadeHere ? NOT_MADE_HERE_LABEL : 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: notMadeHere ? `${notMadeHere}${sisterAlso ? ` ${sisterAlso}` : ''}` : `${calculatedLabel || beyond.targetLabel} isn't in stock on this listing, and no size near it is.`,
    };
  }
  if (beyond && beyond.targetLabel && beyond.label && beyond.distance > _bcK.MAX_LEAD_STEPS) {
    const words = _bcK.NUMBER_WORDS.slice(0, 8);
    const howFar = `${words[beyond.distance] || beyond.distance} sizes ${beyond.relation === 'size-down' ? 'smaller' : 'larger'}`;
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: `${beyond.targetLabel} isn't in stock on this listing. The closest size that is, ${beyond.label}, is ${howFar}, ${TOO_FAR_TO_RECOMMEND}.`,
    };
  }
  // Phase 349: the band/cup path's refusal past its own outer limit
  // (src/sizeAvailability.js MAX_SUBSTITUTE_INCHES), said the same way: what
  // IS in stock, and how far it is. Both sizes are named as shown on screen,
  // in the brand's own letters where it has them, by the caller.
  if (beyond && beyond.targetLabel && beyond.label && typeof beyond.inches === 'number') {
    // Phase 447 (Dan's brief, item 4): her size isn't one this listing makes, so
    // it is never said to be out of stock, which suggests it may come back.
    const notMade = herNotMadeSentence(gridResult.herNotMade, calculatedLabel || beyond.targetLabel);
    // Phase 448 (Dan's brief, items 3 and 5): the distance in plain letters; her sister
    // size one cup off is said so, with what it means for the cup in place of "too far
    // from your size to recommend"; and where her sister size isn't made either, so.
    const sister = sisterOnBandOf(beyond, beyond.volumeDiff);
    const far = bandCupDistancePhrase(beyond.bandDiff, beyond.volumeDiff, beyond.sisterShown || (sister && sister.label));
    // Phase 453: every form past one step says it is too far, once (a sister size's form
    // says so itself); a size within one step (named where something else kept it from
    // leading) isn't too far, and isn't called so.
    const tooFar = typeof beyond.bandDiff !== 'number' || typeof beyond.volumeDiff !== 'number'
      || _bcK.sizeSteps(beyond.bandDiff, beyond.volumeDiff) > _bcK.MAX_LEAD_STEPS;
    const why = (far.includes(TOO_FAR_TO_RECOMMEND) || !tooFar) ? far : `${far}, ${TOO_FAR_TO_RECOMMEND}`;
    const sisterToo = notMade ? sisterNotMadeSentence(gridResult.herNotMade) : null;
    return {
      label: notMade ? NOT_MADE_HERE_LABEL : 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: notMade
        ? `${notMade}${sisterToo ? ` ${sisterToo}` : ''} The closest size in stock, ${nearestLabel || beyond.label}, is ${why}.`
        : `${calculatedLabel || beyond.targetLabel} isn't in stock on this listing. The closest size that is, ${nearestLabel || beyond.label}, is ${why}.`,
    };
  }
  // Phase 364: her size's own option (a listed size, "L (32DD, 34D, 36C)", or a
  // cup-group size, Nike's "M (C-E)") is sold here and not in stock, and no
  // other option lists a size close enough to offer.
  if (gridResult.listedSoldOut) {
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      // Phase 425: with the closest in stock named (7.2.11), where an option is in stock.
      tooltip: gridResult.closestInStockLabel
        ? `This listing sells your size as ${gridResult.listedSoldOut}, which isn't in stock. No other size it sells covers a size close enough to yours to recommend. ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}`
        : `This listing sells your size as ${gridResult.listedSoldOut}, which isn't in stock. No other size it sells covers a size close enough to yours to recommend.`,
    };
  }
  // Phase 435: her size in the brand's own sizes (ThirdLove's SM++, from its
  // cup-group record) isn't one this listing sells at all (a plain XS-to-3X
  // listing), and no option it sells is close enough to offer.
  if (gridResult.listedNotOffered) {
    const closest = gridResult.closestInStockLabel ? ` ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` : '';
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: `Your size in this brand's sizes is ${gridResult.listedNotOffered}, and this listing doesn't sell it. No size it sells is close enough to yours to recommend.${closest}`,
    };
  }
  // Phase 367, Part 2: her letter is one of this listing's own options, and
  // not in stock, with no letter beside it this project can place near it
  // (Curvy Couture's "L+", Blush's "S+": sizes of their own, on no ladder).
  // "Doesn't carry your size" would be false on the page selling it.
  if (gridResult.soldOutHere) {
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      // Phase 380, Stage 4 (Dan's decision, item 1): the closest in stock, named.
      tooltip: gridResult.closestInStockLabel
        ? `This listing sells your size, ${gridResult.soldOutHere}, and it isn't in stock right now. No other size is recommended in its place. ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}`
        : `This listing sells your size, ${gridResult.soldOutHere}, and it isn't in stock right now. No other size is recommended in its place.`,
    };
  }
  // Phase 332: her letter is sold here inside a pair (Bluebella's XS/S), and
  // the pair is sold out. The listing does carry her size, so "doesn't carry
  // your size" would be false; nothing is offered in its place because the
  // next pair holds two other sizes (src/alphaSizeAvailability.js).
  if (Array.isArray(gridResult.soldInPairs) && gridResult.soldInPairs.length === 2 && gridResult.pairedFrom) {
    const closest = gridResult.closestInStockLabel ? ` ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` : '';
    return { label: 'Not available here', icon: '\u2715', cls: 'availBad', tooltip: `This listing sells ${gridResult.pairedFrom} as ${gridResult.soldInPairs[0]} and ${gridResult.soldInPairs[1]}, and neither is in stock. No other size is recommended in its place.${closest}` };
  }
  if (gridResult.soldAsPair && gridResult.pairedFrom) {
    // Phase 418 (Dan's answer 8 at the merge of Phase 417): with the closest pair
    // in stock named, for naming only (src/alphaSizeAvailability.js).
    const closest = gridResult.closestInStockLabel ? ` ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` : '';
    return {
      label: 'Not available here',
      icon: '✕',
      cls: 'availBad',
      tooltip: `This listing sells ${gridResult.pairedFrom} as ${gridResult.soldAsPair}, and ${gridResult.soldAsPair} isn't in stock. No other size is recommended in its place, because the next option on this listing is a pair of two other sizes.${closest}`,
    };
  }
  // Phase 426 (Dan's rule, 2026-10-12): the listing is sold in fits that each
  // name their cups, and none sold here holds hers. Where the bra's other fit,
  // sold as its own listing, holds it, that fit and her size in it are named;
  // else the closest this listing sells.
  // Phase 426: her fit has nothing near her size in stock; the closest in
  // another fit is named, for naming only.
  if (gridResult.status === 'out-of-range' && gridResult.closestInOtherFit && gridResult.ownFit) {
    const shown = calculatedLabel ? `your size, ${calculatedLabel},` : 'your size';
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: `Nothing close to ${shown} is in stock in this listing's ${gridResult.ownFit} fit, the one made for your cup. ${namedClosestSentence(gridResult.closestInStockNamed)}` };
  }
  if (gridResult.fitLeftOut) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    const lead = gridResult.otherFit
      ? `This listing's own fit isn't made for your size, ${shown}. Its ${gridResult.otherFit} fit, sold as a separate listing, is made for your cup${gridResult.otherFitLetter ? `; your size there is ${gridResult.otherFitLetter}` : ''}.`
      : `This listing's own fits aren't made for your size, ${shown}.`;
    const closest = gridResult.closestInStockLabel ? ` ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` : '';
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: `${lead}${closest}` };
  }
  // Phase 427 (Dan's rule, 2026-10-12): her letter's printed cups ("Medium
  // B/C") leave hers out. The option one size away made for her cup is named
  // with its stock; the closest in stock is named, for naming only.
  if (gridResult.letterCupsLeftOut) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label) || 'your size';
    const [from, to] = gridResult.ownLetterCups || [];
    const lead = `This listing's ${gridResult.ownLetter} is made for ${from} to ${to} cups, not your size, ${shown}.`;
    const way = gridResult.holderDirection ? `one size ${gridResult.holderDirection}` : 'one size away';
    const holder = !gridResult.holderLetter ? ''
      : gridResult.holderInStock === false ? ` Its ${gridResult.holderLetter}, ${way}, is made for your cup but isn't in stock.`
      : ` Its ${gridResult.holderLetter}, ${way}, is made for your cup.`;
    const closest = gridResult.closestInStockLabel
      ? ` ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` : '';
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: `${lead}${holder}${closest}` };
  }
  // Phase 333: the listing's own product data lists every size it is made in,
  // and this one is not there (src/sizeAvailability.js findUnmadeListingSize()).
  // "or anything close to it" would be false: SKIMS's Clay listing is made in
  // 32DD, one cup from the 32DDD this was found on. So Phase 239's sentence for
  // a size never made, naming it as shown on screen.
  if (gridResult.notMade && _bcVariantFeedFactText) {
    const shown = calculatedLabel || (gridResult.trueSize && gridResult.trueSize.label);
    if (shown) return { label: NOT_MADE_HERE_LABEL, icon: '✕', cls: 'availBad', tooltip: _bcVariantFeedFactText('notMade', shown) };
  }
  // Phase 380, Stage 4 (Dan's decision, item 1): the closest size in stock, named
  // (src/alphaSizeAvailability.js closestInStockPlaced()), for naming only, in the
  // approved refusal format with how far it is ("Closest in stock: XS, six sizes
  // smaller.", Dan, 2026-09-29).
  if (gridResult.closestInStockLabel) {
    return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: `This listing doesn't carry your size. ${namedClosestSentence(gridResult.closestInStockNamed || { label: gridResult.closestInStockLabel })}` };
  }
  return { label: 'Not available here', icon: '✕', cls: 'availBad', tooltip: "This listing doesn't carry your size, or anything close to it." };
}

/**
 * Phase 363, Part 2: what the listing's own cup letters were read as, and why,
 * in plain words. Where the letters could not tell and the benchmark's
 * evidence chose, it says the listing does not state it and that the rating is
 * lower for that reason.
 *
 * @param {{reading:string, decidedBy:string, pastDD:string[]}} letters
 * @returns {string}
 */
function listingCupLettersSentence(letters) {
  const joined = (cups) => (cups.length > 1 ? `${cups.slice(0, -1).join(', ')} and ${cups[cups.length - 1]}` : (cups[0] || ''));
  const pastDD = letters.pastDD || [];
  if (letters.decidedBy === 'letters') {
    // The letters that decided it: the ones only UK sizing has.
    const ukOnly = pastDD.filter((c) => /^(FF|GG|HH|JJ|KK|LL)$/.test(c)).slice(0, 3);
    return `This listing prints UK cup letters (it sells ${joined(ukOnly)}, which only UK sizing has), so your size is shown in UK letters.`;
  }
  // Phase 437: the store's own lettering, declared for its pages
  // (siteAdapters.js `sizeSystemToggle`, every one of them UK letters), where
  // the page printed no cup letters to choose one: Panache's store, whose cup
  // row is drawn only once a band is chosen.
  if (letters.decidedBy === 'store') {
    return 'This store prints UK cup letters, so your size is shown in UK letters.';
  }
  // Phase 454: the brand's own record, for this store (brands.json
  // `cup_letters_at_stores`), where the listing's letters couldn't say.
  if (letters.decidedBy === 'brandStore') {
    return `This store prints ${possessiveName(letters.brandName || 'this brand')} sizes in UK cup letters, so your size is shown in UK letters.`;
  }
  // Phase 470 (Dan's batch 8): next (US)'s E, read by the page's order and its size guide.
  if (letters.decidedBy === 'sizeGuide') {
    return "This listing prints E where next's size guide has the US DD, so your size is shown that way.";
  }
  // Phase 367, Part 3: the brand's own letters, extended by the listing's.
  if (letters.decidedBy === 'brand' && Array.isArray(letters.added) && letters.added.length) {
    const brand = letters.brandName || 'This brand';
    const added = letters.added.slice(0, 3);
    const printed = joined(added.map((a) => a.printed));
    const meaning = joined(added.map((a) => `${a.printed} is the US ${a.ours}`));
    const lead = `This listing prints ${printed}, which ${brand} doesn't use itself. Read with ${possessiveName(brand)} own letters and where the listing places it, ${meaning}, so your size is shown that way.`;
    return letters.readThroughAdded ? `${lead} The listing doesn't say so itself.` : lead;
  }
  const list = joined(pastDD.slice(0, 4));
  const meaning = letters.reading === 'continental'
    ? 'E is the US DD and F the US DDD'
    : 'F is the US DDD';
  const shape = letters.reading === 'continental' ? `cup letters ${list} with no DD` : `DD and then ${list} with no E or DDD`;
  return `This listing prints ${shape}, which on listings like it means ${meaning}, so your size is shown that way. The listing doesn't say so itself.`;
}

/**
 * Phase 363: "a"/"an" before a letter size as it is said aloud. Every letter
 * of the misses run is said with a vowel sound (ess, em, el, ex); the plus run
 * and 4XL start with a number.
 */
function letterSizeArticle(label) {
  // Phase 478: by how it is said (sizingConstants.js indefiniteArticle()): "a Medium", "an XL".
  return _bcK.indefiniteArticle(String(label || ''));
}

/**
 * Phase 438 (RELEASE_1_0_3.md item 7; Dan's answer 3 at the Phase 437 merge):
 * since Phase 436 the card names a size as the listing prints it, and Target
 * prints its letters in lower case, so a heading read "Why m?", which looks
 * like a typo. A bare letter size is shown in capitals: S, M or L after any X's
 * ("s", "xl", "xxl"), or a number before X's ("2x", "3xl"). A longer spelling
 * is the listing's own word and keeps its case ("X-Large", "Medium", "an x-small"
 * inside a sentence), as does anything that is not a lone size code.
 */
const SHORT_LETTER_SIZE = /^(?:\d{0,2}X{0,4}[SML]|\d{1,2}X{1,4})$/i;

function shortSizeInCapitals(label) {
  if (typeof label !== 'string') return label;
  const size = label.trim();
  return SHORT_LETTER_SIZE.test(size) ? label.replace(size, size.toUpperCase()) : label;
}

/** A listing's printed labels (sizeDataExtractor.js `printedLabels`) as the card shows them. */
function printedLabelsShown(printedLabels) {
  if (!printedLabels || typeof printedLabels !== 'object') return printedLabels;
  const shown = {};
  Object.keys(printedLabels).forEach((key) => { shown[key] = shortSizeInCapitals(printedLabels[key]); });
  return shown;
}

/**
 * Phase 436 (Dan's brief, item 4): every line on a card names a letter size the
 * way the listing prints it, as the headline does (popup.js asPrinted()). 41
 * retailer cards and 6 phone cards said "XXL" in "Why" under a headline of
 * "2XL" (Macy's Under Armour bra, Amazon's "4X-Large"), and "Closest in stock:
 * XXL" on the line itself. Each letter the listing prints in its own spelling
 * (sizeDataExtractor.js `printedLabels`, the map the headline reads) is said in
 * it wherever a card line names it as a whole word, its article with it ("an
 * XL" is "a 2XL"). Only letter sizes (XS to 6XL, S, M, L): a band/cup size is
 * shown in the brand's letters by its own rule, and a printed label carrying a
 * band ("L (12-14)") or naming more than the letter is left alone. Was Dan's
 * decision of Phase 366, Part 7 ("Why" in Measured's spelling); his brief
 * replaces it.
 *
 * @param {string} text - a card line
 * @param {Object<string,string>|null} printedLabels - the listing's letter (Measured's token) to its printed label
 * @returns {string}
 */
function sizesAsPrinted(text, printedLabels, ownLabel) {
  if (typeof text !== 'string' || !text || !printedLabels) return text;
  // Phase 437 (the live sweep): on a listing printing European bands ("75E"
  // for 34DD, Naturana), every band and cup size on the line in its band, the
  // cup kept as the line already shows it (the brand's own letter).
  text = europeanBandsAsPrinted(text, printedLabels, ownLabel);
  const letter = /^(XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-6]XL)$/;
  const pairs = Object.entries(printedLabels)
    .filter(([key, printed]) => letter.test(key) && typeof printed === 'string' && printed.trim() && printed !== key
      && !/\d{2}|[()]/.test(printed) && printed.length <= 12)
    .sort((a, b) => b[0].length - a[0].length);
  if (!pairs.length) return text;
  // Words take "a" (a Small, a small, a 2XL); a spelled letter "an" (an XL, an
  // X-Large, an x-small, an M).
  // Phase 478: by how it is said (sizingConstants.js indefiniteArticle()).
  const article = (label) => _bcK.indefiniteArticle(label);
  let out = text;
  pairs.forEach(([key, printed]) => {
    const re = new RegExp(`(\\b(?:a|an|A|An) )?(?<![\\w/+\\-])${key}(?![\\w/+\\-])`, 'g');
    out = out.replace(re, (whole, art) => {
      if (!art) return printed;
      const a = article(printed);
      return `${art[0] === 'A' ? a[0].toUpperCase() + a.slice(1) : a} ${printed}`;
    });
  });
  return out;
}

/**
 * Phase 437 (the live sweep): a line's band and cup sizes ("34E", "your 32F")
 * written in the European bands the listing prints, where its own labels say
 * which (the split rows' printedLabels: 34DD is "75E"). The bands the listing
 * prints give the step, 5 for every 2 inches (65, 70, 75 ... for 30, 32, 34),
 * so a band it doesn't print is written the same way ("70F" for her 32F), and
 * so is a band named alone where the line says where the listing's bands start
 * or stop, or which they are (Phase 436's "This listing's bands start at 34").
 * Her own size after "your" is left in Measured's spelling, unless its cup is a
 * letter Measured's own sizes never use (E, F, FF, GG ...): "your 32F" is her
 * size in the listing's letters, so it takes the listing's band too. Only where
 * every printed label is a European band (60 and up) with the US band it is in
 * that step; any other line is unchanged.
 *
 * Phase 478 (Dan's brief, item 1: the Not made here card speaks one system): where the
 * brand's own stores print these labels (`ownLabel`, popup.js ownLabelOf(): Naturana,
 * House of Silk, Livy, Maison Lejaby), a size in Measured's spelling the listing doesn't
 * print is named in the brand's own label, hers included ("This listing's bands start at
 * 75, above your 60D.", where it said "your 28D"), unless its sentence already names that
 * label beside it ("Your 32DDD is labeled 70F on this listing.") or marks it US.
 *
 * @param {string} text
 * @param {Object<string,string>} printedLabels - Measured's size to the label printed
 * @param {function(string):(string|null)} [ownLabel] - the brand's own label for a size in Measured's spelling
 * @returns {string}
 */
function europeanBandsAsPrinted(text, printedLabels, ownLabel) {
  const rows = Object.entries(printedLabels || {})
    .map(([ours, printed]) => [/^(\d{2})([A-Z]{1,4})$/.exec(ours), /^(\d{2,3})([A-Z]{1,4})$/.exec(String(printed || '').trim().toUpperCase())])
    .filter(([ours, printed]) => ours && printed);
  if (!rows.length || rows.length !== Object.keys(printedLabels).length) return text;
  const bands = {};
  for (const [ours, printed] of rows) {
    if (Number(printed[1]) < 60 || (bands[ours[1]] && bands[ours[1]] !== Number(printed[1]))) return text;
    bands[ours[1]] = Number(printed[1]);
  }
  const known = Object.keys(bands).map(Number).sort((a, b) => a - b);
  if (!known.slice(1).every((b, i) => (bands[b] - bands[known[i]]) * 2 === (b - known[i]) * 5)) return text;
  const printedBand = (band) => bands[band] || (bands[known[0]] + ((band - known[0]) / 2) * 5);
  const usBand = (n) => n >= 26 && n <= 56 && n % 2 === 0;
  const MEASURED_CUPS = /^(AA|A|B|C|D|DD|DDD|G|H|I|J|K)$/;
  const sizes = text.replace(/(?<![\w/+\-])([Yy]our )?(\d{2})(AA|[A-K]{1,4})(?![\w/+\-])/g, (whole, your, band, cup, at) => {
    const n = Number(band);
    if (!usBand(n)) return whole;
    // Phase 478: the brand's own label, where its stores print one, for a size in
    // Measured's spelling, unless the line names it already or says the size is US.
    const own = typeof ownLabel === 'function' && MEASURED_CUPS.test(cup) && text.slice(Math.max(0, at - 3), at) !== 'US '
      ? ownLabel(`${band}${cup}`) : null;
    // Kept in Measured's spelling only where its own sentence names the label beside it.
    const end = text.indexOf('. ', at);
    const sentence = text.slice(text.lastIndexOf('. ', at) + 1, end === -1 ? text.length : end);
    const ownShown = own && !sentence.includes(own) ? own : null;
    // Her own size, "your 32DDD", stays hers: Measured's spelling, as every card names it,
    // unless the brand's own stores print a label for it (Phase 478).
    if (your && MEASURED_CUPS.test(cup)) return ownShown ? `${your}${ownShown}` : whole;
    // A size the listing prints, as it prints it; one in letters Measured never uses (the
    // brand's own, "32F") in the listing's band. Any other is Measured's own spelling of a
    // size the listing doesn't print ("32DDD isn't in stock" on Livy's French rows), and
    // stays so: "85DDD" would be a label neither prints.
    const key = `${band}${cup}`;
    if (Object.prototype.hasOwnProperty.call(printedLabels, key)) return `${your || ''}${String(printedLabels[key]).trim()}`;
    if (MEASURED_CUPS.test(cup)) return ownShown || whole;
    return `${your || ''}${printedBand(n)}${cup}`;
  });
  const banded = sizes.replace(/\b(bands (?:start at|stop at|are) )(\d{2}(?:(?:, | and | or )\d{2})*)\b/g, (whole, lead, list) => (
    `${lead}${list.replace(/\d{2}/g, (b) => (usBand(Number(b)) ? String(printedBand(Number(b))) : b))}`));
  // Phase 496 (Dan's brief, FIX_RECORDS_1_0_9.md, section 3): the plain style's "Your size here is 38D, in
  // standard US sizes." (composeCupShiftExplanation()) now names a European label ("100D" on Maison Lejaby's
  // own store), which is no standard US size: the clause goes, and the label is named as the store prints it.
  return banded.replace(/(?<![\w/+\-])(\d{2,3}[A-Z]{1,4}), in standard US sizes\./g, (whole, label) => (inUsBands(label) ? whole : `${label}.`));
}

/**
 * Phase 363: how far the brand letter charts on file agree about her size,
 * said plainly. Where fewer than half of them give the letter shown, it says
 * the charts disagree rather than implying most agree.
 *
 * @param {{bucketLabel:string, baseLabel:string, agree:number, total:number}} matchDetail
 * @param {string|null} [displayBaseLabel] - her size as shown on screen
 * @returns {string}
 */
function usualLetterSentence(matchDetail, displayBaseLabel) {
  const size = displayBaseLabel || matchDetail.baseLabel;
  // Phase 378: an answer this listing sells in its other run's letters is said
  // as the letter the brand charts give, then as the listing sells it.
  const given = matchDetail.equivalentOf || matchDetail.bucketLabel;
  const letter = `${letterSizeArticle(given)} ${given}`;
  const sameSize = matchDetail.equivalentOf
    ? ` This listing sells it as ${matchDetail.bucketLabel}: charts that print both give ${matchDetail.equivalentOf} and ${matchDetail.bucketLabel} as one size.`
    : '';
  // The 1.1.0 audit's words (RULEBOOK "1.1.0 audit fixes: words", E10, Dan 2026-11-23): one line for every case, no
  // vote counts and no "most brands" (the split, the floor and the counts were Phases 363, 373, 380 to 383's lines).
  return `Your ${size} is ${letter} in letter sizes.${sameSize}`;
}


/**
 * Phase 22 Fix 4: the single decision for whether the calculation
 * panel's Source/Detected-via pair may say anything at all, and what.
 *
 * The standing rule (from the phase that first fixed this) is that
 * these two fields may only ever describe something that GENUINELY
 * happened for this specific result, and must be omitted entirely
 * rather than show a fabricated or mismatched value. The previous
 * implementation only enumerated one way that could go wrong (a real
 * per-product magnitude claim being mislabelled), so a plain generic
 * style convention — push-up's standard "+1 cup", with nothing
 * product-specific behind it — still rendered "Source: product
 * description" and "Detected via: static fallback." Neither is true:
 * no per-listing source was consulted at all.
 *
 * The real question is not "which chart tier was this" but "was a
 * real, per-listing or per-product source actually used to produce
 * THIS number." Only four states answer yes:
 *
 *   - chartMatch                      -> a real per-listing chart was matched
 *   - staticTable, live chart         -> a chart read off this very page
 *   - cupShift, usedProductClaim      -> this listing's own copy stated a magnitude
 *   - cupShift, bandAdjustmentApplied -> this listing's own copy stated a band claim
 *
 * Everything else (a generic style convention, the borrowed reference
 * table, an unresolved conversion, no style at all) used nothing
 * specific to this listing, so both fields are omitted.
 *
 * @param {{matchDetail?:object}|null} confidenceFactors - getAdjustedSize()'s own field
 * @param {string|null|undefined} extractionTier - content.js's chart-only provenance label
 * @returns {{sourceLabel:string, detectionLabel:string}|null} null means "render neither field"
 */
function provenanceFor(confidenceFactors, extractionTier) {
  const matchDetail = confidenceFactors && confidenceFactors.matchDetail;
  if (!matchDetail) return null;

  // A real claim in this listing's own copy — the product description
  // genuinely IS the source, whatever the chart pipeline was doing.
  // Phase 58: cupAdjustmentApplied joins the two that were already here.
  // A real per-listing cup claim IS the product description speaking, and
  // it is the one that now moves a cup, so it has to cite the same source
  // the band claim does.
  if (matchDetail.usedProductClaim || matchDetail.bandAdjustmentApplied || matchDetail.cupAdjustmentApplied) {
    return { sourceLabel: 'product description', detectionLabel: 'product description' };
  }

  // Same field-name bug as the two functions above, confirmed live and
  // fixed here too: this read `matchDetail.isReferenceFallback`, which
  // styleAdjustment.js stopped producing when Phase 40 renamed it to
  // `fromPublishedTable`. `undefined` is falsy, so `!undefined` is always
  // true — this module's own documented design ("the borrowed reference
  // table... used nothing specific to this listing, so both fields are
  // omitted") was being silently defeated for every real staticTable
  // result: Source/Detected-via rendered even for a brands.json-table
  // match where nothing was read off this listing at all.
  const usedRealChart = matchDetail.type === 'chartMatch' || matchDetail.type === 'listedSize'
    || (matchDetail.type === 'staticTable' && !matchDetail.fromPublishedTable);
  if (!usedRealChart) return null;

  // A chart-based result cites the chart, not the prose description —
  // saying "product description" here was its own small untruth.
  const detectionLabel = (typeof extractionTier === 'string' && extractionTier) ? extractionTier : null;
  if (!detectionLabel) return null;
  return { sourceLabel: "this listing's own size chart", detectionLabel };
}

/**
 * Phase 379 (Dan's rule 1 for the card, 2026-09-28): besides her size, the
 * badge and the stock line, the card shows at most one short sentence without
 * a click, about 20 words or fewer, and only when it changes what she does.
 * CARD_LINE_WORD_LIMIT is that limit; copyAudit.test.js holds every sentence
 * this file can put there to it, and popup.dom.test.html every card it renders.
 */
const CARD_LINE_WORD_LIMIT = _bcK.CARD_LINE_WORD_LIMIT;

const cardLineWords = (text) => String(text || '').split(/\s+/).filter(Boolean).length;

// A colour name printed in capitals is shown in title case; nothing else about
// it is changed.
function tidyColourName(name) {
  const text = String(name || '').trim().replace(/\s+/g, ' ');
  return (text === text.toUpperCase() && /[A-Z]/.test(text))
    ? text.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase())
    : text;
}

/**
 * Phase 447 (Dan's brief, item 4): her size isn't one the listing makes
 * (decideAnswer.js withWhatTheListingMakes()), in words: "This bra comes in
 * 34B to 40D, so your 32DDD isn't made here." The ends as the listing prints
 * them where the card passed them (fromShown, toShown). Null without the fact.
 *
 * @param {{from:{label:string}, to:{label:string}, fromShown?:string, toShown?:string}|null} notMade
 * @param {string} herShown - her size as the card names it
 * @returns {string|null}
 */
function herNotMadeSentence(notMade, herShown) {
  if (!notMade || !notMade.from || !notMade.to || !herShown) return null;
  // Phase 448 (Dan's answer 3 at the merge of Phase 447): where the listing's sizes
  // skip around (not every band in the same cups), its bands and its cups, never
  // "comes in 36DDD to 40C" (decideAnswer.js `fullGrid`, `bands`, `cups`).
  if (notMade.fullGrid === false && Array.isArray(notMade.bands) && Array.isArray(notMade.cups)) {
    const cups = Array.isArray(notMade.cupsShown) ? notMade.cupsShown : notMade.cups;
    const bands = notMade.bands[0] === notMade.bands[1] ? `band ${notMade.bands[0]}` : `bands ${notMade.bands[0]} to ${notMade.bands[1]}`;
    const cupWords = cups[0] === cups[1] ? `cup ${cups[0]}` : `cups ${cups[0]} to ${cups[1]}`;
    return `This bra comes in ${bands}, ${cupWords}, so your ${herShown} isn't made here.`;
  }
  return `This bra comes in ${notMade.fromShown || notMade.from.label} to ${notMade.toShown || notMade.to.label}, so your ${herShown} isn't made here.`;
}

/**
 * Phase 448 (Dan's brief, item 5): where her size isn't made and neither is her
 * sister size one band away, the card says why her sister size doesn't help:
 * "Your sister size, 34DD, isn't made here either." (decideAnswer.js
 * `herNotMade.sisterNotMade`, named as the card names sizes).
 *
 * @param {{sisterNotMade?:{label:string}, sisterNotMadeShown?:string}|null} notMade
 * @returns {string|null}
 */
function sisterNotMadeSentence(notMade) {
  const sister = notMade && notMade.sisterNotMade;
  if (!sister || !sister.label) return null;
  return `Your sister size, ${notMade.sisterNotMadeShown || sister.label}, isn't made here either.`;
}

/**
 * Phase 447 (Dan's brief, item 3): her sister size, made here and sold out
 * (in the colour on screen, where the listing's stock is per colour), said
 * rather than a bare "Not available here": "34DD, your sister size, is sold out
 * in this colour." Where the page states another colour has it in stock, that
 * colour is named ("...; it's in stock in Black."), never otherwise.
 *
 * @param {{inThisColour:boolean, inStockIn?:string[]}|null} sister - decideAnswer.js sisterSoldOut
 * @param {string} shown - that size as the listing prints it
 * @returns {string|null}
 */
function sisterSoldOutLine(sister, shown) {
  if (!sister || !shown) return null;
  const where = sister.inThisColour ? 'in this color' : 'here';
  const colours = Array.isArray(sister.inStockIn) ? sister.inStockIn : [];
  return colours.length
    ? `${shown}, your sister size, is sold out ${where}; it's in stock in ${colourListPhrase(colours, 2)}.`
    : `${shown}, your sister size, is sold out ${where}.`;
}

/**
 * Phase 447 (Dan's brief, item 2): a colour name that carries a store's code is
 * not a name she would recognise. Nordstrom's swatches are titled "COFFEE
 * LATTE-2T", "ROS-RG" and "INK-VB", and its own "Color:" line prints them
 * "Coffee Latte 2 T", "Ros Rg" and "Ink Vb" (read live 2026-10-19): a name with
 * a digit in it, or ending in a hyphen and one to three letters or digits.
 *
 * @param {string} name
 * @returns {boolean}
 */
function colourNameHasCode(name) {
  const text = String(name || '').trim();
  return !text || /\d/.test(text) || /-[A-Za-z0-9]{1,3}$/.test(text);
}

/**
 * Phase 447: the colours her size is in stock in, as the shopper sees them:
 * up to `n` named (those whose names carry no store code), the rest counted.
 * "Black, Beige Blush and 6 more"; where every name carries a code, "8 other
 * colours"; one colour, its name.
 *
 * @param {string[]} colours - as the page's data names them
 * @param {number} n - at most this many named
 * @returns {string}
 */
function colourListPhrase(colours, n) {
  const all = (colours || []).filter((c) => typeof c === 'string' && c.trim());
  const named = all.filter((c) => !colourNameHasCode(c)).slice(0, Math.max(0, n)).map(tidyColourName);
  const more = all.length - named.length;
  if (!named.length) return `${more} other color${more === 1 ? '' : 's'}`;
  if (!more) return named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
  return `${named.join(', ')} and ${more} more`;
}

/**
 * Phase 447 (Dan's brief, item 2): the stock line where her own size leads,
 * sold out in the colour on screen and in stock in another
 * (decideAnswer.js herSizeInAnotherColour()): "Sold out in this colour. In
 * stock in Black, Beige Blush and 6 more." At most two colours named, so the
 * line stays one short line.
 *
 * @param {{colours:string[]}} found - gridResult.herInAnotherColour
 * @returns {string}
 */
function soldOutInThisColourLine(found) {
  return `${SOLD_OUT_IN_THIS_COLOUR}. In stock in ${colourListPhrase(found && found.colours, 2)}.`;
}
const SOLD_OUT_IN_THIS_COLOUR = 'Sold out in this color';

/**
 * Phase 447 (Dan's brief, item 2): where her own size leads sold out in the
 * colour on screen, the size beside it in stock in this colour, in one line:
 * "In this colour, 32E, one cup smaller, is in stock." Her sister sizes are
 * named by their own line (418.2), so a sister isn't named here again.
 *
 * @param {string} shown - that size as the listing prints it
 * @param {{bandDiff:number, cupDiff:number, volumeDiff:number}|{letterSteps:number}|null} gap - sizeAvailability.js substituteGap()
 * @returns {string|null}
 */
function thisColourLine(shown, gap) {
  if (!shown || !gap) return null;
  const words = _bcK.NUMBER_WORDS;
  const count = (n, noun) => `${words[Math.abs(n)] || Math.abs(n)} ${noun}${Math.abs(n) === 1 ? '' : 's'}`;
  let how = null;
  if (typeof gap.bandDiff === 'number' && gap.bandDiff === 0 && gap.cupDiff) how = `${count(gap.cupDiff, 'cup')} ${gap.cupDiff > 0 ? 'larger' : 'smaller'}`;
  else how = substituteGapPhrase(gap, 'short');
  return how ? `In this color, ${shown}, ${how}, is in stock.` : null;
}

/**
 * Phase 366, Part 2: her size in another colour of the same listing, from data
 * the page already holds. Phase 379: one sentence, where Phase 366 wrote two
 * ("34G isn't available in Black. It's in stock in Nude and Navy."): "Your 34G
 * is in stock in Nude and Navy, not Black." Where no colour has her size, the
 * size Measured would offer from the other colours: "Your 34G isn't in stock
 * in any colour; 36F is, in Nude." Up to three colours are named, fewer where
 * their names would take the sentence past CARD_LINE_WORD_LIMIT, and the rest
 * are counted.
 *
 * @param {{own:boolean, colours:string[]}|null} found - src/sizeAvailability.js otherColourAvailability()
 * @param {string} herSize - her size as shown on screen
 * @param {string|null} shownSize - the size found, as shown on screen (another size, where found.own is false)
 * @param {string|null} onScreen - the colour on screen, as the data names it
 * @param {string|null} [ownLabel] - Phase 408: her size in Measured Size's letters; where herSize is the store's
 *   own label for it, the sentence names both ("Your 36DDD, labelled 36F here, is in stock in ...")
 * @returns {string|null}
 */
function otherColourCardLine(found, herSize, shownSize, onScreen, ownLabel) {
  if (!found || !Array.isArray(found.colours) || !found.colours.length || !herSize) return null;
  if (!found.own && !shownSize) return null;
  const labelled = storeLabelFor(ownLabel, herSize);
  const her = labelled ? `${labelled.own}, labeled ${labelled.store} here,` : herSize;
  // Phase 447 (Dan's brief, item 2): colours as the shopper reads them; a name
  // carrying a store's code ("Coffee Latte-2t", "Ros-Rg") is counted, never named.
  const colours = found.colours.filter((c) => !colourNameHasCode(c)).map(tidyColourName);
  const here = onScreen && !colourNameHasCode(onScreen) ? tidyColourName(onScreen) : 'the color shown';
  const listOf = (n) => {
    const named = colours.slice(0, n);
    const more = found.colours.length - named.length;
    const counted = `${more} other color${more === 1 ? '' : 's'}`;
    if (!named.length) return counted;
    if (more > 0) return `${named.join(', ')} and ${counted}`;
    return named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
  };
  const say = (list) => (found.own
    ? `Your ${her} is in stock in ${list}, not ${here}.`
    : `Your ${her} isn't in stock in any color; ${shownSize} is, in ${list}.`);
  for (let n = Math.min(3, colours.length); n > 0; n -= 1) {
    const text = say(listOf(n));
    if (cardLineWords(text) <= CARD_LINE_WORD_LIMIT) return text;
  }
  return say(listOf(0));
}

/**
 * Phase 367: how far a size is from hers, in the words of the "Closest in
 * stock" line Dan approved: "two band sizes larger, same cup volume", "three
 * cup sizes smaller, same band", "one band size larger, one cup size less
 * volume". Phase 379 shares it with a substitute's card line.
 *
 * @param {number} bandDiff - band steps, positive larger
 * @param {number} volumeDiff - cup volume steps (cup steps on the same band), positive more
 * @returns {string}
 */
function closestDistancePhrase(bandDiff, volumeDiff, sisterShown, opts) {
  const words = _bcK.NUMBER_WORDS;
  const count = (n, noun) => `${words[Math.abs(n)] || Math.abs(n)} ${noun}${Math.abs(n) === 1 ? '' : 's'}`;
  if (bandDiff === 0) return `${count(volumeDiff, 'cup size')} ${volumeDiff > 0 ? 'larger' : 'smaller'}, same band`;
  return bandAndCupLettersPhrase(bandDiff, volumeDiff, sisterShown, { short: true, ...(opts || {}) });
}

/**
 * Phase 448 (Dan's brief, item 3): a size on another band, said in plain letters,
 * never in steps of cup volume. Dan's card: "Closest in stock: 34D, one band size
 * larger, cups one size smaller." under his 32DDD read as a mistake, since D is two
 * letters below DDD; it meant one cup smaller than her sister size 34DD.
 *
 * Where the size is her sister size one cup off (one band away, one cup of volume
 * off), that is how it is said, with what it means for the cup: "your sister size
 * 34DD one cup smaller, so the cup may feel snug". Otherwise both moves in letters:
 * "one band size larger, two cup letters smaller"; a size with her cups' volume
 * (her sister size further away) says so: "..., so the cups are the same size".
 *
 * @param {number} bandDiff - band steps from her size, positive larger (never 0 here)
 * @param {number} volumeDiff - cup volume steps (bandDiff + cup letter steps), positive more
 * @param {string|null} [sisterShown] - her sister size on that band, as the card names it,
 *   where the caller can name it; without it the one-cup-off form isn't used
 * @param {{cupDiff?:number, short?:boolean, closest?:boolean}} [opts] - cupDiff: the cup letter steps where the caller
 *   has them (else volumeDiff less bandDiff); short: the card line's form, "same-size cups"; closest: the
 *   size is named as the closest, not leading (Phase 453: her sister size two bands away is said so)
 * @returns {string}
 */
function bandAndCupLettersPhrase(bandDiff, volumeDiff, sisterShown, opts) {
  const words = _bcK.NUMBER_WORDS;
  const count = (n, noun) => `${words[Math.abs(n)] || Math.abs(n)} ${noun}${Math.abs(n) === 1 ? '' : 's'}`;
  const o = opts || {};
  if (sisterShown && Math.abs(bandDiff) === 1 && Math.abs(volumeDiff) === 1) {
    // Phase 451 (Dan, item 1b): on the card's line, what the size is ("one cup smaller
    // than your sister size 34DD"); how the cup may feel is said in "Why".
    if (o.short) return `one cup ${volumeDiff > 0 ? 'larger' : 'smaller'} than your sister size ${sisterShown}`;
    // Phase 453: two steps from her size (a band and a cup of volume), said as too far,
    // the one definition every refusal uses; how the cup may feel after it.
    return `your sister size ${sisterShown} one cup ${volumeDiff > 0 ? 'larger' : 'smaller'}, ${TOO_FAR_TO_RECOMMEND}: the cup may feel ${volumeDiff > 0 ? 'roomy' : 'snug'}`;
  }
  const band = `${count(bandDiff, 'band size')} ${bandDiff > 0 ? 'larger' : 'smaller'}`;
  // Phase 453 (Dan, 2026-10-20): her sister size two or more bands away (her cups,
  // more than MAX_LEAD_STEPS steps) never leads; it is named plainly, with what the
  // band will do: "36D, your sister size two bands up; the band will likely be too
  // loose." Was "two band sizes larger, two cup letters smaller, same-size cups".
  if (o.closest && volumeDiff === 0 && _bcK.sizeSteps(bandDiff, volumeDiff) > _bcK.MAX_LEAD_STEPS) {
    const feel = `the band will likely be too ${bandDiff > 0 ? 'loose' : 'tight'}`;
    if (o.short) return `your sister size ${words[Math.abs(bandDiff)] || Math.abs(bandDiff)} bands ${bandDiff > 0 ? 'up' : 'down'}; ${feel}`;
    return `your sister size ${band}, ${TOO_FAR_TO_RECOMMEND}: the cups should fit, but ${feel}`;
  }
  const letters = typeof o.cupDiff === 'number' ? o.cupDiff : volumeDiff - bandDiff;
  const cups = letters === 0 ? 'same cup letter' : `${count(letters, 'cup letter')} ${letters > 0 ? 'larger' : 'smaller'}`;
  // The same letter on another band is another size of cup (a 36D's cups are bigger
  // than a 34D's), which the letters alone don't say.
  if (letters === 0 && volumeDiff !== 0) return o.short ? `${band}, ${cups}, ${volumeDiff > 0 ? 'bigger' : 'smaller'} cups` : `${band}, ${cups}, so the cups are ${volumeDiff > 0 ? 'bigger' : 'smaller'}`;
  if (volumeDiff !== 0) return `${band}, ${cups}`;
  return o.short ? `${band}, ${cups}, same-size cups` : `${band}, ${cups}, so the cups are the same size`;
}

/**
 * Phase 448: her sister size on the band of `size` (one band from hers, the same
 * cup volume), from the size and how far its cups are from hers in volume: the
 * cup `volumeDiff` letters back along the ladder, on the same band. Null where the
 * ladder doesn't reach it or the size isn't a band and cup.
 *
 * @param {{band:number, cup:string}|null} size
 * @param {number} volumeDiff
 * @returns {{band:number, cup:string, label:string}|null}
 */
function sisterOnBandOf(size, volumeDiff) {
  if (!size || typeof size.band !== 'number' || !size.cup || typeof volumeDiff !== 'number') return null;
  const ladder = _bcK.CUP_LETTERS;
  const at = ladder.indexOf(size.cup);
  const cup = at === -1 ? null : ladder[at - volumeDiff];
  return cup ? { band: size.band, cup, label: `${size.band}${cup}` } : null;
}

/**
 * Phase 367, Dan's decision at the Phase 366 merge: where her size is refused
 * because nothing in stock is close enough, the closest in-stock size is named
 * on the visible stock line with how far it is, so the option stays in view
 * without being the big number. "Closest in stock: 36DD, two band sizes larger,
 * same cup volume." Band/cup refusals (src/sizeAvailability.js, Phases 349,
 * 366 and 367) carry the band and volume steps; a letter refusal
 * (src/alphaSizeAvailability.js, Phase 305) carries the letter steps.
 *
 * @param {object|null} beyond - gridResult.nearestBeyondReach
 * @param {string|null} shownLabel - the closest size as shown on screen (the brand's own letters)
 * @param {string|null} colour - the colour on screen, named only where another colour was just named
 * @param {string|null} [sisterShown] - Phase 448: her sister size on the closest size's band, as the card
 *   names it (the brand's letters); without it, in Measured Size's letters
 * @returns {string|null}
 */
function closestInStockSentence(beyond, shownLabel, colour, sisterShown) {
  // Phase 458: a closest past two steps is never named (decideAnswer.js closestWithinTwoSteps()).
  if (!beyond || beyond.unnamed === true || !(shownLabel || beyond.label)) return null;
  const words = _bcK.NUMBER_WORDS;
  const count = (n, noun) => `${words[Math.abs(n)] || Math.abs(n)} ${noun}${Math.abs(n) === 1 ? '' : 's'}`;
  let howFar = null;
  // Phase 383 (item 1): on a listing sold by band alone, the bands apart only.
  if (beyond.bandOnly === true && typeof beyond.bandDiff === 'number' && beyond.bandDiff !== 0) {
    howFar = bandOnlyDistancePhrase(beyond.bandDiff);
    // Phase 453: a band her cups' volume reads to (bandOnlyStock()) two or more bands
    // away is too far to lead, and the line says what the band will do.
    if (_bcK.sizeSteps(beyond.bandDiff, 0) > _bcK.MAX_LEAD_STEPS) howFar = `${howFar}; the band will likely be too ${beyond.bandDiff > 0 ? 'loose' : 'tight'}`;
  } else if (typeof beyond.inches === 'number' && typeof beyond.bandDiff === 'number' && typeof beyond.volumeDiff === 'number') {
    const sister = sisterOnBandOf(beyond, beyond.volumeDiff);
    howFar = closestDistancePhrase(beyond.bandDiff, beyond.volumeDiff, sisterShown || beyond.sisterShown || (sister && sister.label), { closest: true });
  } else if (typeof beyond.distance === 'number' && beyond.distance > 0) {
    howFar = `${count(beyond.distance, 'size')} ${beyond.relation === 'size-down' ? 'smaller' : 'larger'}`;
  }
  if (!howFar) return null;
  const where = colour ? ` in ${tidyColourName(colour)}` : '';
  // Phase 426: a listing whose options show no stock names the closest it sells.
  if (beyond.stockNotShown === true) return `Closest size here${where}: ${shownLabel || beyond.label}, ${howFar}.`;
  return `Closest in stock${where}: ${shownLabel || beyond.label}, ${howFar}.`;
}

/**
 * Phase 436 (Dan's brief, item 1): where a listing's own band and cup rows
 * leave her size out, in plain words: "This listing's cups stop at DDD, before
 * your 32G." Below the rows, "start at ... above"; a gap inside them, the sizes
 * the row prints. Each end as the listing prints it (popup.js sets fromShown,
 * toShown and printedShown in the brand's own letters).
 *
 * @param {{axis:'band'|'cup', from:(number|string), to:(number|string), past:('above'|'below'|null), printed:Array, fromShown?:string, toShown?:string, printedShown?:string[]}} left
 * @param {string} shown - her size as the card names it
 * @returns {string}
 */
function rowsLeaveOutSentence(left, shown) {
  const rows = left.axis === 'band' ? 'bands' : 'cups';
  const from = left.fromShown || left.from;
  const to = left.toShown || left.to;
  if (left.past === 'above') return `This listing's ${rows} stop at ${to}, before your ${shown}.`;
  if (left.past === 'below') return `This listing's ${rows} start at ${from}, above your ${shown}.`;
  const printed = (Array.isArray(left.printedShown) && left.printedShown.length ? left.printedShown : (left.printed || [])).map(String);
  const list = printed.length > 1 ? `${printed.slice(0, -1).join(', ')} and ${printed[printed.length - 1]}` : printed.join('');
  return `This listing's ${rows} are ${list}, not your ${shown}.`;
}

/**
 * Phase 380, Stage 4 (Dan, 2026-09-29): every refusal names the closest size in
 * stock in the one approved format, with how far it is: "Closest in stock: S,
 * two sizes larger." A size the usual conversion itself gives her, in stock
 * where no source recommends it, has no distance to state: "Closest in stock: M."
 *
 * @param {{label:string, distance?:number, relation?:string}|null} named - a result's closestInStockNamed
 * @returns {string|null}
 */
function namedClosestSentence(named) {
  if (!named || !named.label) return null;
  return closestInStockSentence(named, named.label, null) || (named.stockNotShown === true ? `Closest size here: ${named.label}.` : `Closest in stock: ${named.label}.`);
}

/**
 * Phase 379: the card line for a body near the line between two sizes on the
 * retailer's own chart, in Dan's own example's words: "Between M and L on this
 * chart; M is closer." Only where the "Why" names the other size too
 * (matchDetail.boundaryAlternate, Phase 322), and not for a sister size the
 * chart lists under two letters, which it places in neither.
 *
 * @param {object|null} matchDetail
 * @returns {string|null}
 */
/**
 * Phase 458 (Dan's standing rule, 2026-10-22, "We give the answer"): the trade a
 * size picked between two makes, in her words. The band of the size picked is
 * looser than hers where it covers larger bands, snugger where smaller.
 *
 * @param {('loose'|'snug'|null)} band
 * @returns {string}
 */
function betweenSizesBandWords(band) {
  if (band === 'loose') return 'the band may feel a little loose';
  if (band === 'snug') return 'the band may feel a little snug';
  return '';
}

/**
 * Phase 458: the card's one line where her size falls between two of a brand's
 * sizes and one is picked (styleAdjustment.js pickBetweenSizes()). By her bust:
 * "M fits your cup; the band may feel a little loose." (Dan's example). By the
 * brand's own advice: "Between S and M, Calvin Klein says to size up." Where
 * the brand's chart has no bust (an underbust chart), the larger: "L gives your
 * cup more room; the band may feel a little loose."
 *
 * @param {object|null} matchDetail - a 'betweenSizes' matchDetail
 * @param {(label:string) => string} [printedAs] - a letter as the listing prints it
 * @returns {string|null}
 */
function betweenSizesCardLine(matchDetail, printedAs) {
  if (!matchDetail || matchDetail.type !== 'betweenSizes' || !matchDetail.bucketLabel) return null;
  const as = typeof printedAs === 'function' ? printedAs : (l) => l;
  const picked = as(matchDetail.bucketLabel);
  const letters = (matchDetail.letters || []).map(as);
  const band = betweenSizesBandWords(matchDetail.band);
  if (letters.length < 2) return `${picked} holds your band and your bust here.`;
  if (matchDetail.by === 'brand' && matchDetail.advice && matchDetail.advice.says) {
    const brand = matchDetail.brandDisplayName || 'The brand';
    return `Between ${letters[0]} and ${letters[letters.length - 1]}, ${brand} says to ${matchDetail.advice.says}.`;
  }
  if (matchDetail.by === 'bust') return band ? `${picked} fits your cup; ${band}.` : `${picked} fits your cup.`;
  // An underbust chart, no bust: the size picked's cup against the other's.
  const room = matchDetail.bucketLabel === (matchDetail.letters || [])[matchDetail.letters.length - 1]
    ? `${picked} gives your cup more room` : `${picked} is nearer your size`;
  return band ? `${room}; ${band}.` : `${room}.`;
}

/**
 * Phase 458: "Why" for a size picked between two (styleAdjustment.js
 * pickBetweenSizes()): which two, why this one, and the trade.
 *
 * @param {object} matchDetail - a 'betweenSizes' matchDetail
 * @param {string} shown - her size as shown on screen
 * @returns {string}
 */
function betweenSizesWhy(matchDetail, shown) {
  const brand = matchDetail.brandDisplayName || null;
  const owner = brand ? possessiveName(brand) : "The brand's";
  const ownerMid = brand ? possessiveName(brand) : "the brand's";
  const letters = matchDetail.letters || [];
  const picked = matchDetail.bucketLabel;
  const band = betweenSizesBandWords(matchDetail.band);
  const inches = (n) => `${Math.round(n * 100) / 100}"`;
  const row = (r) => `${r.label} (${r.min}-${r.max}")`;
  let lead;
  if (letters.length < 2) {
    lead = `Your ${shown} isn't on ${ownerMid} letter chart, and its ${picked} holds both your band and your bust.`;
  } else if (matchDetail.from === 'rows' && Array.isArray(matchDetail.rows) && matchDetail.rows.length === 2) {
    const [first, second] = matchDetail.rows;
    lead = first.max >= second.min
      ? `Your underbust, ${inches(matchDetail.underbust)}, is where two rows of ${ownerMid} size chart meet, ${row(first)} and ${row(second)}.`
      : `Your underbust, ${inches(matchDetail.underbust)}, falls between two rows of ${ownerMid} size chart, ${row(first)} and ${row(second)}.`;
  } else if (matchDetail.from === 'recorded') {
    lead = `${owner} own size charts put your ${shown} in ${letters.slice(0, -1).join(', ')} or ${letters[letters.length - 1]}.`;
  } else {
    const bandLetter = letters.find((l) => l !== picked);
    lead = `Your ${shown} isn't on ${ownerMid} letter chart: its ${bandLetter} holds your band, and its ${picked} your bust.`;
  }
  if (letters.length < 2) return lead;
  let because;
  if (matchDetail.by === 'brand' && matchDetail.advice) {
    // Its own words are quoted in its record (brands.json between_sizes_advice.quote) and the findings.
    because = `${brand ? possessiveName(brand) : "The brand's"} own size guide says to ${matchDetail.advice.says || 'take the larger'} between two of its sizes, so ${picked} is the pick.`;
  } else if (matchDetail.by === 'bust') {
    because = `${picked} is the pick because it fits your cup${band ? `; ${band}` : ''}.`;
  } else if (matchDetail.by === 'usual') {
    because = `The chart doesn't go by bust, so ${picked} is the pick: it's nearer your ${shown}${band ? `, and ${band}` : ''}.`;
  } else {
    because = `The chart doesn't go by bust, so ${picked}, the larger, is the pick: it gives your cup more room${band ? `, and ${band}` : ''}.`;
  }
  return `${lead} ${because}`;
}

/**
 * Phase 458 (PHASE_NEXT_READERS_2.md item 2, Phase 454's answer 4): the closest size
 * a brand makes, said after a brand-level "Not carried here" (decideAnswer.js
 * brandLevelRange()), under the card's rules: one step from her size leads, as the
 * card leads with it ("Your sister size, 34E, one band up, is the closest it
 * makes."); two are named with Phase 453's warning; farther, nothing is named.
 *
 * @param {object|null} closest - brandRange.closest
 * @returns {string}
 */
function brandRangeClosestSentence(closest) {
  if (!closest || !closest.label) return '';
  const shown = closest.shown || closest.label;
  const words = _bcK.NUMBER_WORDS;
  if (closest.leads) {
    if (closest.volumeDiff === 0) return `Your sister size, ${shown}, one band ${closest.bandDiff > 0 ? 'up' : 'down'}, is the closest it makes.`;
    if (closest.bandDiff === 0) return `The closest it makes is ${shown}, one cup ${closest.volumeDiff > 0 ? 'larger' : 'smaller'}.`;
    return `The closest it makes is ${shown}.`;
  }
  if (closest.bandDiff === 0) {
    return `The closest it makes is ${shown}, ${words[Math.abs(closest.volumeDiff)] || Math.abs(closest.volumeDiff)} cups ${closest.volumeDiff > 0 ? 'larger' : 'smaller'}, ${TOO_FAR_TO_RECOMMEND}.`;
  }
  return `The closest it makes is ${shown}, ${bandAndCupLettersPhrase(closest.bandDiff, closest.volumeDiff, closest.sisterShown || null, { closest: true })}.`;
}

/**
 * Phase 458: "Why" for a brand-level answer past the cups a brand makes, or past
 * the sizes its own European labels name (Livy prints no F; neither it nor Maison
 * Lejaby pairs a 28 band): the brand's range, in its own letters, and the closest
 * size it makes.
 *
 * @param {object} range - matchDetail.brandRange
 * @param {string|null} brandName
 * @returns {string}
 */
function brandRangeWhy(range, brandName) {
  const brand = brandName || 'This brand';
  const own = range.ownShown || range.own;
  let lead;
  if (range.past === 'label') {
    // Phase 459 (Dan's answer 1 at the merge of Phase 458): plainer words. Was "Livy's own
    // sizes are French, and its size chart names none for your 32DDD."
    const system = range.system === 'fr' ? 'French' : (range.system === 'it' ? 'Italian' : 'European');
    lead = `${brand} doesn't make ${system === 'Italian' ? 'an' : 'a'} ${system} size that matches your ${own}.`;
  } else if (range.past === 'bandSold' || range.past === 'cupGap') {
    // Phase 478 (Dan's merge prompt): a band its store sells no band/cup size on (Calvin Klein's
    // 30), in the sentence below for a brand with no cups on record.
    // Phase 521 (Fix E, F3.6): and a cup her band doesn't sell inside its range (Cosabella's 30G), the same line.
    lead = `${brand} doesn't make your ${own}.`;
  } else {
    // Phase 459 (Dan's answer 1 at the merge of Phase 458): the end of its cups she is past, in
    // its own letters and, where they differ, ours: "Hanro's cups stop at E, a US DD, so your
    // 32DDD isn't one of its sizes." (was "Hanro makes bands 32 to 40, cups A to E, so ...").
    const cups = range.cupsAtBand || range.cups;
    const at = range.cupSide === 'below' ? 0 : 1;
    const us = Array.isArray(range.cupsUs) && cups && range.cupsUs[at] !== cups[at] ? `, a US ${range.cupsUs[at]}` : '';
    // Phase 478: the band the cups were read at (range.cupsBand), where it is known.
    const inBand = range.cupsAtBand ? ` in ${_bcK.withArticle(range.cupsBand != null ? range.cupsBand : String(range.own).replace(/[A-Z]+$/, ''))} band` : '';
    lead = cups
      ? `${possessiveName(brand)} cups ${at === 0 ? 'start' : 'stop'} at ${cups[at]}${us}${inBand}, so your ${own} isn't one of its sizes.`
      : `${brand} doesn't make your ${own}.`;
  }
  const closest = brandRangeClosestSentence(range.closest);
  return closest ? `${lead} ${closest}` : lead;
}

/**
 * Phase 459 (Dan's brief, item 1): "Why" for a brand's letter style its own letter chart
 * doesn't reach her in, asked with no listing: the end of the chart she is past, in the
 * card's words for a listing ("Warner's letter sizes stop at DD cups, so your 32DDD isn't
 * one of its sizes."), the brand's own cup letters beside ours where they differ; inside
 * the chart, that it has no letter for her.
 *
 * @param {object} range - matchDetail.letterRange
 * @param {string|null} brandName
 * @param {string} own - her size as shown
 * @returns {string}
 */
function brandLetterRangeWhy(range, brandName, own) {
  const brand = brandName || 'This brand';
  const sizes = `${possessiveName(brand)} letter sizes`;
  const notOneOfIts = `so your ${own} isn't one of its sizes.`;
  const cups = range.cups || range.cupsUs;
  const us = (at) => (range.cupsUs && cups && range.cupsUs[at] !== cups[at] ? `, a US ${range.cupsUs[at]}` : '');
  if (range.past === 'cup') {
    const at = range.cupSide === 'below' ? 0 : 1;
    return `${sizes} ${at === 0 ? 'start' : 'stop'} at ${cups[at]} cups${us(at)}, ${notOneOfIts}`;
  }
  if (range.past === 'band') {
    return `${sizes} ${range.bandSide === 'below' ? `start at ${_bcK.withArticle(range.bands[0])} band` : `end at ${_bcK.withArticle(range.bands[1])} band`}, ${notOneOfIts}`;
  }
  if (range.past === 'both') {
    const inUs = range.cupsUs && (range.cupsUs[0] !== cups[0] || range.cupsUs[1] !== cups[1]) ? `, ${range.cupsUs[0]} to ${range.cupsUs[1]} in US letters` : '';
    return `${sizes} are made for bands ${range.bands[0]} to ${range.bands[1]} and ${cups[0]} to ${cups[1]} cups${inUs}, ${notOneOfIts}`;
  }
  return `Your ${own} isn't on ${possessiveName(brand)} letter chart.`;
}

function chartBetweenCardLine(matchDetail) {
  if (!matchDetail || matchDetail.type !== 'chartMatch') return null;
  const alternate = matchDetail.boundaryAlternate;
  if (!alternate || !alternate.label || !matchDetail.bucketLabel || alternate.label === matchDetail.bucketLabel) return null;
  if (matchDetail.matchType === 'pair' && matchDetail.pairMatchType === 'sister') return null;
  // Phase 382 (C1): two sizes exactly as close are named, and neither is "closer".
  if (matchDetail.tiedWith && matchDetail.tiedWith !== matchDetail.bucketLabel) return `You're between ${matchDetail.bucketLabel} and ${alternate.label} on this chart, as close to each.`;
  // Phase 448 (Dan's brief, item 2a): the card's one edge line, in the same words on
  // every card: which size she is on the edge of, and which way the other goes. Was
  // (Phase 379): "Between M and L on this chart; M is closer."
  const way = alternate.direction === 'down' ? 'a closer fit' : 'more room';
  return `You're on the edge between ${matchDetail.bucketLabel} and ${alternate.label}; ${alternate.label} is worth trying if you'd like ${way}.`;
}

/**
 * Phase 448 (Dan's brief, item 2a, 2026-10-19): whether her measurements put her
 * on the edge between two band/cup sizes, by the engine's own rounding
 * (src/fitEngine.js): her band is her underbust rounded to the nearest even band,
 * so bands part at the odd inch between them; her cup is counted from halfway
 * between her underbust and her band and rounded, so cups part at each half step.
 * She is on the edge where she is within EDGE_OF_SIZE_INCHES (a quarter inch) of
 * that rounding point: a quarter inch of tape would give her the other size.
 * Only where the size on the card is on the band Measured's own rounding gives
 * her (not a brand's own band rule or a clamp); the other size is reckoned from
 * the size on the card, so a style's cup move carries over. Where both her band
 * and her cup are on the edge, the one nearer its rounding point is named (the
 * band where they are as near).
 *
 * @param {{underbust:number, bust:number}|null} measurements - in inches
 * @param {{band:number, cup:string}|null} shown - the size on the card, in Measured Size's letters
 * @param {{band:number, cup:string}|null} [base] - her base size; where given, it must be Measured's own
 *   rounding of her measurements (not a brand's own method), or she isn't judged
 * @returns {{axis:'band'|'cup', direction:(1|-1), size:{band:number, cup:string, label:string}, bandLean:(1|-1|0)}|null}
 */
function bandCupEdge(measurements, shown, base) {
  if (!measurements || !shown || typeof shown.band !== 'number' || !shown.cup) return null;
  const underbust = Number(measurements.underbust);
  const bust = Number(measurements.bust);
  if (!Number.isFinite(underbust) || !Number.isFinite(bust) || underbust <= 0 || bust <= 0) return null;
  const band = 2 * Math.round(underbust / 2);
  if (band !== shown.band) return null;
  const ladder = _bcK.CUP_LETTERS;
  const at = ladder.indexOf(shown.cup);
  if (at === -1) return null;
  const settle = (n) => Math.round(n * 1e6) / 1e6;
  const difference = settle(bust - (underbust + band) / 2);
  const bandOffset = settle(underbust - band); // -1 up to (not including) 1
  const cupOffset = settle(difference - Math.round(difference)); // -0.5 up to 0.5
  if (base && (base.band !== band || base.cup !== ladder[Math.round(difference)])) return null;
  const edge = _bcK.EDGE_OF_SIZE_INCHES;
  const bandFromPoint = 1 - Math.abs(bandOffset);
  const cupFromPoint = 0.5 - Math.abs(cupOffset);
  const bandLean = (bandFromPoint <= edge + 1e-9 && bandOffset !== 0) ? Math.sign(bandOffset) : 0;
  const cupLean = (cupFromPoint <= edge + 1e-9 && cupOffset !== 0) ? Math.sign(cupOffset) : 0;
  if (!bandLean && !cupLean) return null;
  if (bandLean && (!cupLean || bandFromPoint <= cupFromPoint)) {
    const cup = ladder[at - bandLean];
    const next = band + 2 * bandLean;
    return cup ? { axis: 'band', direction: bandLean, size: { band: next, cup, label: `${next}${cup}` }, bandLean } : null;
  }
  const cup = ladder[at + cupLean];
  return cup ? { axis: 'cup', direction: cupLean, size: { band, cup, label: `${band}${cup}` }, bandLean } : null;
}

/**
 * Phase 448 (Dan's brief, item 2a): the card's one line where her measurements
 * put her on the edge between two band/cup sizes (bandCupEdge()), in place of
 * Phase 442's sister line on every card: "You're between bands; 34DD is worth
 * trying if you'd like a looser band." One sentence (RULEBOOK 9.2).
 *
 * @param {ReturnType<typeof bandCupEdge>} edge
 * @param {string} shown - the other size as the listing prints it
 * @returns {string|null}
 */
function bandCupEdgeLine(edge, shown) {
  if (!edge || !shown) return null;
  if (edge.axis === 'band') return `You're between bands; ${shown} is worth trying if you'd like a ${edge.direction > 0 ? 'looser' : 'firmer'} band.`;
  return `You're between cups; ${shown} is worth trying if you'd like ${edge.direction > 0 ? 'more room in the cup' : 'a closer fit in the cup'}.`;
}

/**
 * Phase 448 (Dan's brief, item 2c, and his words of 2026-10-18, "at least one if
 * not two"): "See nearby sizes" on a band/cup card, at most two rows, one size up
 * (more room) and one down (a firmer fit), each only where the listing makes it.
 * Her two sister sizes one band away are the natural pair (one band up and a cup
 * letter down, a looser band; one band down and a cup letter up, a firmer band);
 * where the listing makes no sister on one side, the same band one cup letter that
 * way stands in. Never a size the card already names. Where her band leans one way
 * (on the edge, bandCupEdge()), the other way's row is left out where her sister size
 * her way is a row, since sizing the other way clearly doesn't suit her; never both, so
 * where the listing makes a size either way, at least one row shows.
 *
 * @param {Array<{label:string, relation:string}>} sizes - her sister sizes (relation sister-size-up/down)
 *   and the stock step's same-band candidates (same-band-larger-cup/smaller-cup), each the listing makes
 * @param {string[]} named - the sizes the card already names (as Measured spells them and as printed)
 * @param {number} [bandLean] - 1 where her band leans to the next band up, -1 down, 0 neither
 * @returns {Array<object>} the rows, up first, each with `way` ('looser'|'firmer'|'cupUp'|'cupDown')
 */
function nearbyBandCupRows(sizes, named, bandLean) {
  const list = Array.isArray(sizes) ? sizes.filter((c) => c && c.label) : [];
  const said = new Set((named || []).filter(Boolean).map((label) => String(label).replace(/\s+/g, '').toUpperCase()));
  const open = (c) => ![c.label, c.printed].some((label) => label && said.has(String(label).replace(/\s+/g, '').toUpperCase()));
  const first = (relation) => list.find((c) => c.relation === relation && open(c)) || null;
  const up = first('sister-size-up') || first('same-band-larger-cup');
  const down = first('sister-size-down') || first('same-band-smaller-cup');
  const way = { 'sister-size-up': 'looser', 'sister-size-down': 'firmer', 'same-band-larger-cup': 'cupUp', 'same-band-smaller-cup': 'cupDown' };
  let rows = [up, down].filter(Boolean).map((c) => ({ ...c, way: way[c.relation] }));
  // Her band leaning one way, the other way's row goes only where her way's row is her
  // sister size, a band her way: a same-band cup row standing in for it says nothing
  // about her band, so both stay (the retailer benchmark's 31/38 cards, whose 30H isn't
  // made: their looser sister 34DDD was dropped for 32DDD).
  const herWay = bandLean > 0 ? rows[0] : bandLean < 0 ? rows[1] : null;
  if (rows.length === 2 && herWay && /^sister-size-/.test(herWay.relation || '')) rows = [herWay];
  return rows;
}

/**
 * Phase 448 (Dan's brief, item 2d): a band/cup row's words, what changes in plain
 * letters, then one honest reason to try it, then its stock where the page states
 * it. No "cup volume". Dan's examples: "34DD: One band up, one cup letter down, so
 * the cups fit the same. Worth trying if bands tend to feel tight on you." The size
 * is the row's label; this is its reason.
 *
 * @param {{way:('looser'|'firmer'|'cupUp'|'cupDown'), inStock:(boolean|null)}} row
 * @returns {string|null}
 */
function nearbyBandCupReason(row) {
  const words = {
    looser: 'One band up, one cup letter down, so the cups fit the same. Worth trying if bands tend to feel tight on you.',
    firmer: 'One band down, one cup letter up, so the cups fit the same. Worth trying if bands tend to ride up on you.',
    cupUp: 'Same band, one cup letter up. Worth trying if cups tend to feel snug on you.',
    cupDown: 'Same band, one cup letter down. Worth trying if cups tend to gap on you.',
  };
  const text = row && words[row.way];
  if (!text) return null;
  return row.inStock === true ? `${text} In stock.` : text;
}

/**
 * Phase 379: which one sentence the card shows, when more than one applies.
 * Her own size in another colour first, since that is her size, buyable; then
 * the closest size in stock where hers is refused (Dan's approved line); then
 * a substitute; then between two chart sizes; then the store's own stock
 * words. The rest are returned as `displaced`: each is said elsewhere (the
 * "Why" lead, or the "Not available here" tooltip, which already names the
 * closest size), except the store's stock words, which popup.js adds to the
 * availability tooltip.
 *
 * Phase 383 (Dan's decisions at the merge of Phases 381 and 382): three lines
 * that say what the card is, each in his words. A listing sold in one size only
 * and brand data that failed to load come before everything: they say what the
 * whole card is. The band-only line comes after the closest size in stock (a
 * band-only refusal names that, as every refusal does) and before the rest.
 *
 * Phase 408 (Dan's decision, 2026-10-09): where the headline is her own size in
 * the store's label, `herLabel` ("32F here (your 32DDD).", storeLabelFor()'s
 * `main`) comes first, before anything else. The sentence picked follows it
 * where the two fit the word limit together; otherwise it is handed back as
 * displaced, like the rest. Her size in another colour names both labels in its
 * own sentence, so `herLabel` is not added to it.
 *
 * @param {{oneSize?:string|null, brandData?:string|null, otherColour?:string|null, closest?:string|null, bandOnly?:string|null, substitute?:string|null, between?:string|null, stock?:string|null, herLabel?:string|null}} pieces
 * @returns {{text:(string|null), kind:(string|null), displaced:Array<{kind:string, text:string}>}}
 */
function cardLine(pieces) {
  const p = pieces || {};
  // Phase 447: 'thisColour', her own size leading sold out in the colour on
  // screen, and the size beside it in stock in this colour.
  // Phase 447: 'sisterSoldOut', her sister size made here and sold out, before the closest line.
  // Phase 448: 'edge', her measurements on the edge between two band/cup sizes (bandCupEdgeLine()),
  // where 'between' is a letter chart's.
  const order = [['oneSize', p.oneSize], ['brandData', p.brandData], ['storeSizes', p.storeSizes], ['backorder', p.backorder], ['thisColour', p.thisColour], ['otherColour', p.otherColour], ['sisterSoldOut', p.sisterSoldOut], ['closest', p.closest], ['bandOnly', p.bandOnly], ['substitute', p.substitute], ['twoSizes', p.twoSizes], ['pastChartEdge', p.pastChartEdge], ['betweenSizes', p.betweenSizes], ['between', p.between], ['edge', p.edge], ['stock', p.stock]]
    .filter(([, text]) => !!text);
  const displacedFrom = (list) => list.map(([kind, text]) => ({ kind, text }));
  // Phase 447: 'thisColour' joins her store label ("36F here (your 36DDD). In this colour, ..."), as a stock line does.
  if (p.herLabel && !(order.length && ['otherColour', 'substitute'].includes(order[0][0]))) {
    if (!order.length) return { text: p.herLabel, kind: 'herLabel', displaced: [] };
    const joined = `${p.herLabel} ${order[0][1]}`;
    if (cardLineWords(joined) <= CARD_LINE_WORD_LIMIT) return { text: joined, kind: order[0][0], displaced: displacedFrom(order.slice(1)) };
    // Phase 482 (Dan's brief, item 4): a refusal's closest size in stock stays on the card
    // (the standard: "Not available here", with the closest size in stock named), beside
    // her size in the store's label, past the word limit: Dan's answer 3 at the Phase 453
    // merge, the line's length is a guide, not a hard cap (Phase 451), so the band warning
    // can show on the card too. Was: the label alone, the closest size in stock pushed
    // under "Why" (Maison Lejaby's 75D, 20 other retailer cards).
    if (order[0][0] === 'closest') return { text: joined, kind: 'closest', displaced: displacedFrom(order.slice(1)) };
    return { text: p.herLabel, kind: 'herLabel', displaced: displacedFrom(order) };
  }
  if (!order.length) return { text: null, kind: null, displaced: [] };
  return { text: order[0][1], kind: order[0][0], displaced: displacedFrom(order.slice(1)) };
}

/**
 * Phase 383 (Dan's decisions at the merge of Phases 381 and 382), his words:
 * item 1, a listing sold by band alone; item 2, a listing sold in one size only;
 * item 5, Measured's own brand data failing to load.
 */
const BAND_ONLY_LINE = "This bra is sold by band only, so the cup fit isn't checked.";

/**
 * Phase 414 (Dan's answer 7 at the merge of Phase 409): "Why" names the stock
 * reason wherever stock, or the listing's sizes, decided her own size's rating;
 * of the 49 benchmark cards rated Possible Match for it, 48 had said nothing of
 * it. And rule A's reason, a disputed style at a brand whose sizing is
 * verified. One sentence, added after the rest of "Why"; null where neither
 * decided it.
 *
 * @param {{ratedBy:(string|null), sizeLabel:string, substituted:boolean, disputed:(object|null), onRows?:boolean}} ctx
 * @returns {string|null}
 */
function ratingStockWhy(ctx) {
  const c = ctx || {};
  const size = c.sizeLabel || 'Your size';
  // Phase 430 (Dan's decision 6): a listing that contradicts itself says so first.
  const contradiction = listingContradictionWhy(c.contradiction || null);
  if (contradiction) return contradiction;
  // Each sentence below rates her own size; a substitute shown has its own
  // reason (substitutionWhy()) and its own cap, so none of them is said for it.
  if (c.substituted) return null;
  // Phase 430: and each names the rating it explains, so it is said only where
  // the card shows that rating (`shown`, the internal value; a later cap, a
  // lettering read from evidence, can lower the badge below it). Absent, as before.
  const sentence = ratingStockSentence(c, size);
  if (!sentence) return null;
  const names = { 'Strong Match': 'Good match', 'Good Match': 'Likely fits', 'Best Match': 'Great match' };
  const named = (/\b(Best|Strong|Good) Match\b/.exec(sentence) || [])[0];
  if (c.shown && named && names[named] !== c.shown) return null;
  return sentence;
}

// The sentence ratingStockWhy() says for her own size's reason, or null.
function ratingStockSentence(c, size) {
  // Phase 447 (Dan's brief, item 2): her own size, sold out in the colour on
  // screen and in stock in another.
  if (c.ratedBy === 'in stock in another colour') {
    const colours = c.otherColours && Array.isArray(c.otherColours.colours) ? c.otherColours.colours : [];
    return colours.length
      ? `${size} is sold out in this color right now, and in stock in ${colourListPhrase(colours, 3)}; pick one of those on the page to buy it in your size.`
      : `${size} is sold out in this color right now, and in stock in another color of this bra.`;
  }
  if (c.ratedBy === 'on the listing, stock not read') {
    return `${size} is one of this listing's own sizes; check its stock when you pick your size.`;
  }
  // Phase 430 (Dan's decision 3): her own size is Strong Match whatever was read
  // of the listing's stock; Best Match needs it confirmed in stock.
  if (c.ratedBy === 'her own size, stock not checked') {
    // Phase 436: two rows, bands and cups, were read and include hers; only
    // which combinations are in stock wasn't (Lane Bryant, La Senza).
    if (c.onRows === true) return `${size} is your own size, and this listing's band and cup rows include it; check its stock when you pick your size.`;
    return `${size} is your own size; this listing's sizes couldn't be read, so check that it's offered and in stock when you pick it.`;
  }
  if (c.ratedBy === 'stock not confirmed') {
    return "This size couldn't be checked for stock here, so check it when you pick your size.";
  }
  if (c.ratedBy === 'a style read between two') {
    // Phase 464 (Dan's brief, item 9; 458.2's standing rule): the card gives the answer, so
    // no line sends her to the listing's fit notes.
    return 'Your size is the same in either style.';
  }
  if (c.ratedBy === 'an option made for two cups') {
    return `${size} is sold here in an option made for two cups.`;
  }
  if (c.ratedBy === "the brand's cup letters unresolved") {
    const name = c.brandName ? String(c.brandName).replace(/\s*\([^)]*\)\s*$/, '') : '';
    return `${name || 'The brand'} uses its own cup letters past DD.`;
  }
  // Phase 482 (Dan's brief, item 2; proposed words, for Dan): a size in a label its own
  // chart doesn't pair (decideAnswer.js ratedByTheBrandsOwnChart(): Maison Lejaby's 75D).
  if (c.ratedBy === "the usual conversion, not the brand's own chart") {
    const name = c.brandName ? String(c.brandName).replace(/\s*\([^)]*\)\s*$/, '') : '';
    return `${name || 'The brand'} has no chart on file, so this is standard sizing for your measurements.`;
  }
  if (c.ratedBy === 'a disputed style' && c.styleKey) {
    return `Your size is the same in ${humanizeStyleKey(c.styleKey)} styles.`;
  }
  if (c.ratedBy === 'not confirmed in stock here' && !c.substituted) {
    return `This listing's sizes couldn't be read, so check that ${size} is offered when you pick your size.`;
  }
  if (c.ratedBy === "the brand's sizing confirmed, her size on the listing") {
    const name = c.brandName ? String(c.brandName).replace(/\s*\([^)]*\)\s*$/, '') : '';
    const brand = name ? `${possessiveName(name)}` : "The brand's";
    return `${size} matches ${brand} own sizing and is one of this listing's own sizes.`;
  }
  if (c.ratedBy === 'a disputed style, at a brand whose sizing is verified' && c.disputed) {
    const name = c.disputed.brandDisplayName ? String(c.disputed.brandDisplayName).replace(/\s*\([^)]*\)\s*$/, '') : '';
    const brand = name ? `${possessiveName(name)}` : "The brand's";
    const style = c.disputed.styleKey ? humanizeStyleKey(c.disputed.styleKey) : 'this';
    return `${size} is on ${brand} own chart. Your size is the same in ${style} styles.`;
  }
  return null;
}

/**
 * Phase 430 (Dan's decision 6, 2026-10-13): the "Why" line for a listing whose
 * own words disagree about her cup or her size (src/decideAnswer.js
 * listingContradiction()), in plain words, and why it caps the rating.
 *
 * @param {{kind:string, other:string, from?:string, to?:string, sizes?:string[]}|null} c
 * @returns {string|null}
 */
function listingContradictionWhy(c) {
  if (!c || !c.kind) return null;
  const cups = c.from && c.to ? `${c.from} to ${c.to} cups` : null;
  // Phase 431 (Dan, 2026-10-13, the shopper's voice): what the two descriptions
  // are, which one the size shown follows, and what to do; not the rating's mechanics.
  // Phase 458 (Dan's standing rule, 2026-10-22: the card gives the answer): which one the size
  // follows ends it; it no longer sends her to the page's fit notes before she picks.
  const where = c.other === 'title' ? 'title' : 'description';
  if (c.kind === 'chart' && c.other === 'chart' && Array.isArray(c.sizes)) {
    return `This listing's two size charts put you in different sizes, ${c.sizes[0]} and ${c.sizes[1]}; this size follows the chart tied to this listing.`;
  }
  // Phase 431: one chart, its measurements and the bra sizes it lists for each size.
  if (c.kind === 'chart' && c.other === 'lists' && Array.isArray(c.sizes)) {
    return `This listing's size chart puts you in ${c.sizes[0]} by your measurements and in ${c.sizes[1]} by the bra sizes it lists; this size follows your measurements.`;
  }
  // Phase 431: her letter's own cups hold hers, and the listing's fit options name none that does.
  if (c.kind === 'options' && c.other === 'fit') {
    return `This listing describes its sizes two ways: this size's option includes your cup, but none of its fit options says it does.`;
  }
  if (c.kind === 'listed' && Array.isArray(c.sizes)) {
    return `This listing's size options and its size chart put you in different sizes, ${c.sizes[0]} and ${c.sizes[1]}; this size follows the options.`;
  }
  if (!cups) return null;
  if (c.kind === 'chart') return `This listing describes its sizes two ways: its ${where} says ${cups}, and this size follows its size chart.`;
  if (c.kind === 'options') return `This listing describes its sizes two ways: its title says ${cups}, and this size follows the option made for your cup.`;
  if (c.kind === 'title') return `This listing describes its sizes two ways: its description says ${cups}, and this size follows its title.`;
  if (c.kind === 'sizes') return `This listing sells your size, but its ${where} says ${cups}.`;
  return null;
}

/**
 * Phase 414 (Dan's answer 2 at the merge of Phase 413): her size, where the
 * store's own list says it is backordered (orderable now, sent later). Never
 * claimed in stock: the stock line stays as it was, and this says what the
 * store says.
 *
 * @param {string} herSize - her size as the listing prints it
 * @returns {string}
 */
function backorderCardLine(herSize) {
  return `${herSize} is on backorder here: you can order it now, and it's sent later.`;
}
const ONE_SIZE_ONLY_LINE = "This bra comes in one size only, so Measured Size can't check it against yours.";
const BRAND_DATA_UNAVAILABLE_LINE = "Brand sizes didn't load; reopen the card to try again.";
// Phase 384 (Dan's decision at the review of PR #301, item 1), his words.
const STORE_SIZES_UNREAD_LINE = "This store's sizes couldn't be read, so this is your Measured Size.";
// Phase 433 (the final audit's S-8, Dan's decision 2026-10-13): and on a bra sold
// in letter sizes, the usual letter beside her size, in her words.
// Phase 450 (Phase 449's known issue 7a): a known store's listing whose sizes
// haven't shown on the page yet; the card reads it again when they do.
// Phase 451 (Dan's answer 5 at the merge of Phase 450): his words, which say what's
// happening and that it's temporary; "Why" says the size is from her measurements.
const SIZES_NOT_SHOWN_YET_LINE = "Waiting for this listing's sizes to load.";
// Phase 466 (Dan's answer 8, 2026-10-27): the letter leads (item 7's rule), her band and
// cup size in the line, his words. It was "32DDD, or M in letter sizes, from your measurements."
function storeSizesUnreadLine(size, letter, notShownYet) {
  if (notShownYet) return SIZES_NOT_SHOWN_YET_LINE;
  if (!letter) return STORE_SIZES_UNREAD_LINE;
  // The 1.1.0 audit's words E8b, its letter line as Dan approved it word for word on 2026-11-24 (Phase 521, Fix E;
  // ANSWERS_521_WORDS.md line 1): 19 words, so Phase 379's limit of 20 holds. It was "[M], from your measurements; your
  // band and cup size is [32DDD]. This store's sizes couldn't be read." (Phase 466).
  return `${letter} is your Measured Size in letter sizes, ${size} in band and cup. This store's sizes couldn't be read.`;
}

/**
 * Phase 383 (item 1): how far a band is from hers, in band sizes alone. A
 * band-only listing's cup is never read, so nothing is said about cup volume.
 *
 * @param {number} bandDiff - band steps, negative for a smaller band
 * @returns {string} e.g. "three band sizes larger"
 */
function bandOnlyDistancePhrase(bandDiff) {
  const words = _bcK.NUMBER_WORDS;
  const n = Math.abs(bandDiff);
  return `${words[n] || n} band size${n === 1 ? '' : 's'} ${bandDiff > 0 ? 'larger' : 'smaller'}`;
}

/**
 * Phase 380, Stage 4, items 2 and 7a (Dan's decision and wording): the card's
 * line for a size from a letter chart her band is one past the edge of, the
 * chart's own or the listing's: "Your band is one size smaller than this chart's
 * smallest." Past its largest band, the same sentence the other way.
 *
 * @param {{direction:'smaller'|'larger'}} pastChartEdge - matchDetail.pastChartEdge
 * @returns {string}
 */
function pastChartEdgeCardLine(pastChartEdge) {
  return pastChartEdge.direction === 'larger'
    ? "Your band is one size larger than this chart's largest."
    : "Your band is one size smaller than this chart's smallest.";
}

/**
 * Phase 380, Stage 4, item 1 (Dan's decision and wording): the card's line for a
 * size from a two-size cell of the brand's own chart (styleAdjustment.js
 * _saTwoSizeCell()): "SHEFIT's chart gives your size as Small or Medium; Medium
 * is in stock." The sizes are named as the listing prints them. Where both are
 * in stock, or neither, the same sentence says so; where the listing's stock was
 * not read, it names the two and stops.
 *
 * @param {{sizes:string[], pick:string, stockRead:boolean, brandDisplayName:(string|null)}} twoSizes - matchDetail.twoSizes
 * @param {string} shownLabel - the picked size as the listing prints it
 * @param {function(string):string} printed - a size as the listing prints it
 * @returns {string}
 */
function twoSizesCardLine(twoSizes, shownLabel, printed) {
  const brand = (twoSizes.brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '');
  const [a, b] = twoSizes.sizes.map(printed);
  const lead = `${brand ? `${possessiveName(brand)}` : "The brand's"} chart gives your size as ${a} or ${b}`;
  if (!twoSizes.stockRead) return `${lead}.`;
  if (twoSizes.pick === 'in stock') return `${lead}; ${shownLabel} is in stock.`;
  if (twoSizes.pick === 'larger') return `${lead}; both are in stock, and ${shownLabel} is the larger.`;
  return `${lead}; neither is in stock.`;
}

/**
 * Phase 411 (Dan's decision, 2026-10-09): the rating in plain words. Under the
 * badge, at most six words naming the main reason for the rating shown, so
 * "Possible Match" no longer stands with nothing to explain it (Dan and
 * Caitlin's Victoria's Secret card, 32DDD). Tapping the badge or the words
 * opens the legend, as before.
 *
 * One helper, in two halves. ratingReasonKey() decides WHICH reason, from the
 * same facts "Why" is built from (the answer's match detail, the substitute and
 * how it relates to her size, the listing's own lettering, what was confirmed
 * on the listing) and from the step that last moved the badge (popup.js passes
 * it as `cause`, beside the badgeSource it already records). RATING_REASON_PHRASES
 * says each reason. A reason with no phrase shows nothing rather than a guess;
 * a later phase adds a reason by adding one key there and one branch here, and
 * badgeCopy.test.js holds every phrase to six words, no internal terms and no
 * dashes.
 *
 * The badges that are not a rating ("Not carried here", "Not a bra size" and
 * the rest) get no words: the badge is itself the reason, and the legend's own
 * row says it.
 */
const RATING_REASON_WORD_LIMIT = 6;
// Phase 429 (Dan's report, 2026-10-12: "Couldn't confirm it on this listing" on
// Torrid, "One cup from your size" on Montelle, "The brand's chart, not this
// listing's" on New Balance): each phrase makes sense to a shopper reading that
// line alone. No "it", "their" or "not X's" she can't place; a size not hers
// says which way it is from hers; a brand's own table says whose.
const RATING_REASON_PHRASES = Object.freeze({
  // The size shown is not hers: the substitute, or the size she chose, against her own.
  'sister-size': 'Your sister size, a close fit',
  'one-cup-smaller': 'One cup smaller, nearest available',
  'one-cup-larger': 'One cup larger, nearest available',
  'one-letter-smaller': 'One size smaller, nearest available',
  'one-letter-larger': 'One size larger, nearest available',
  'nearby-size': 'Close to your size, nearest available',
  'half-cup-smaller': 'Half a cup smaller, very close',
  'half-cup-larger': 'Half a cup larger, very close',
  'further-size': 'A few sizes off; check fit',
  'unread-letters': 'Best pick from the sizes shown',
  'not-made-here': 'Closest size this bra comes in',
  // Her own size, rated by what was confirmed (decideAnswer.js ratedByWhatWasConfirmed()).
  // Phase 448 (Dan's brief, item 4: "in stock" said once): the stock line under it
  // says "This size is in stock"; was 'Your size, in stock here'.
  'stock-confirmed': 'Your size, on this listing',
  'stock-unconfirmed': 'Your size; check stock when ordering',
  // Phase 430 (Dan's decisions 3 and 6): her own size with nothing of the
  // listing read, Strong Match; Best Match withheld for a two-cup option; a
  // listing that contradicts itself.
  'own-size': 'Your Measured Size',
  'two-cup-option': 'This option fits two cup sizes',
  'listing-contradicts': 'Listing describes sizes two ways',
  'brand-letters-unresolved': "The brand's own cup letters",
  // Phase 482 (Dan's brief; proposed words, for Dan): a size its own chart doesn't pair.
  'usual-conversion': 'Standard sizing for your measurements',
  // Phase 414 (Dan's answers 1, 2 and 5 at the merge of Phase 409).
  'stock-unread': 'Your size is listed here',
  // Phase 450 (Dan's brief, item 3): her band on a listing's band row, another band
  // selected, so the cup row shown is that band's and can't confirm her size is made.
  'band-not-picked': 'Pick your band size to confirm',
  // Phase 447 (Dan's brief, item 2): her own size, in stock in another colour only.
  'other-colour': 'Your size, in another color',
  'disputed-style': 'Your size in this style',
  'letter-cups-differ': 'Closest letter size',
  'brand-sizing-confirmed': 'Your size, matching the brand',
  'brand-sizing': "Matches the brand's own sizing",
  'listing-claim': "Adjusted for this listing's fit notes",
  'listing-lettering': "Your size in this store's labels",
  'two-options': 'Your size fits two options here',
  // Phase 433 (the final audit's N12): what it means for her, not a note to ourselves.
  'no-style': 'Your Measured Size',
  // This listing's own size chart (composeChartMatchPositionExplanation()'s branches).
  'chart-centred': "Mid-range on this listing's chart",
  'chart-fits': "Fits this listing's size chart",
  'chart-between': "Between sizes on this listing's chart",
  'chart-sister': 'Size chart lists your sister size',
  'chart-edge': 'Near the edge of a size',
  'chart-wide': 'This size covers a wide range',
  'chart-unplaced': "Closest on this listing's size chart",
  // A letter size from a table.
  'brand-calculator': "From the brand's size calculator",
  'brand-chart': "Matches the brand's size chart",
  'brand-chart-not-listing': "Matches the brand's size chart",
  'listing-chart': "Matches this listing's size chart",
  'store-tool': "From the store's size tool",
  'two-sizes': 'The size chart gives two sizes',
  'past-chart-edge': 'Nearest size the chart reaches',
  'usual-letter': 'Standard sizing for your measurements',
  'listed-size': 'The listing names your size',
  'listed-sister': 'The listing names your sister size',
  'no-letter': 'Your band and cup size shown',
  // Phase 458 (Dan's standing rule): between two of the brand's sizes, one picked.
  'between-sizes': 'Between two sizes, one picked',
  'band-only': 'Sold by band size only',
  'fit-tool': "From the brand's own fit tool",
  'store-sizes-unread': 'Your size; store sizes not read',
  // Phase 450: a known store's listing whose sizes haven't shown on the page yet.
  // Phase 451: the card's line says it in full ("Waiting for this listing's sizes to
  // load.", Dan's words), so this is never shown beside it (RATING_REASON_SAID_BY_LINE).
  'sizes-not-shown': "Waiting for this listing's sizes",
  'brand-data': 'Your Measured Size',
  // Phase 509: the bust reader's reasons where its own words can't be filled (bustChartReasonPhrase()).
  'bust-chart': "The brand's chart, by your bust",
  'bust-chart-nearer': 'Between two sizes, one picked',
  'bust-chart-larger': 'Between two sizes, one picked',
  'bust-chart-near-miss': "Just past the brand's chart",
});

// Phase 447: 'chart-sister' with the sister size the chart lists, named.
const RATING_REASON_CHART_SISTER_NAMED = 'Chart lists {size}, your sister size';

// Phase 429: where the card knows the brand, its name in place of "the brand"
// ("From New Balance's size chart", Dan's example). {brand} is the brand's
// name in the possessive (possessiveName()); a name long enough to take the
// phrase past six words keeps the plain phrase above.
// Phase 482: the label systems a brand's own stores print (brands.json band_labels.system), in words.
// Phase 496: UK, for a cup letter read through the usual UK conversion (Boux Avenue's 34F).
const LABEL_SYSTEM_WORDS = Object.freeze({ fr: 'French', eu: 'European', it: 'Italian', uk: 'UK' });
// Phase 482: a reason said in the system the size's label is in, where known.
const RATING_REASON_SYSTEM_PHRASES = Object.freeze({
  'usual-conversion': 'Standard {system} sizing for your measurements',
});

const RATING_REASON_BRAND_PHRASES = Object.freeze({
  'brand-sizing': 'Matches {brand} own sizing',
  'brand-calculator': 'From {brand} size calculator',
  'brand-chart': 'Matches {brand} size chart',
  'brand-chart-not-listing': 'Matches {brand} size chart',
  'fit-tool': 'From {brand} own fit tool',
});

// Phase 411's fresh-eyes check: a reason the card's one line already says in
// full (cardLine()'s kind) is not said again under the badge.
const RATING_REASON_SAID_BY_LINE = Object.freeze({
  'band-only': 'bandOnly',
  'two-sizes': 'twoSizes',
  'past-chart-edge': 'pastChartEdge',
  'store-sizes-unread': 'storeSizes',
  'sizes-not-shown': 'storeSizes',
  'brand-data': 'brandData',
  // Phase 451 (Dan, item 1b, Old Navy's edge): the edge line says she is between two
  // sizes, so the rating's reason doesn't say it again.
  'chart-between': 'between',
  'chart-edge': 'between',
  // Phase 453 (Dan's brief, item 2b, Nordstrom's Norah): "Your 32DDD is 32F here." says
  // it is her size, so "Your size, from your measurements" isn't said beside it.
  'own-size': 'herLabel',
  // Phase 458: the line says which size and the trade.
  'between-sizes': 'betweenSizes',
});

// The badges that are not a fit rating (styleFitBadgeText()'s non-ratings).
const RATING_REASON_NON_RATINGS = ['No style detected', 'Not sized like a bra', 'Sold in girls sizes', 'Beyond supported sizes', "Outside this brand's range", "Not on this brand's chart", "Between this brand's chart rows"];

/**
 * Which reason, as a RATING_REASON_PHRASES key, or null.
 *
 * @param {object} ctx
 * @param {string|null} ctx.confidence - the rating on the badge (the internal value), null when no badge shows
 * @param {('unreadLetters'|'noStyleGrid'|'pastBrandRange'|null)} [ctx.cause] - the step that last moved the badge, in popup.js
 * @param {string|null} [ctx.relation] - how the size shown relates to hers (a substitute's or a chosen size's), null or 'exact' when it is hers
 * @param {boolean} [ctx.oneStep] - a chosen size: false where it is more than one step from hers (src/sizeOverride.js)
 * @param {boolean} [ctx.halfStep] - a chosen size: half a cup from hers
 * @param {object|null} [ctx.factors] - the answer's confidenceFactors (matchDetail, listingCupLetters)
 * @param {string|null} [ctx.ratedBy] - decideAnswer.js's note of what rated her own size
 * @returns {string|null}
 */
function ratingReasonKey(ctx) {
  const c = ctx || {};
  const confidence = c.confidence || null;
  if (!confidence || RATING_REASON_NON_RATINGS.includes(confidence)) return null;
  // Phase 521 (Fix E, F1.8): her own size below band 28, asked with no listing at a brand whose range
  // doesn't hold her band (decideAnswer.js brandLevelBelowFloor()). The card's reason for it on a
  // listing ("Your sister size, a close fit") is said of the 28 it shows; no approved reason is true
  // of her own size here, so none is shown until Dan gives one.
  if (c.factors && c.factors.matchDetail && c.factors.matchDetail.belowFloorNotMade) return null;
  if (confidence === "Sized by this brand's fit tool") return 'fit-tool';
  if (c.cause === 'unreadLetters') return 'unread-letters';
  const relation = c.relation && c.relation !== 'exact' ? c.relation : null;
  if (relation === 'unordered') return null;
  // Phase 429: which way, where the relation says (Dan's Montelle card: "One
  // cup from your size" read as a cup bigger to a shopper who knows E follows
  // DDD in US letters, where 38E there is one cup smaller than her 38F).
  const smaller = /smaller|-down$/.test(relation || '');
  const larger = /larger|-up$/.test(relation || '');
  const relationKey = !relation ? null
    : c.halfStep ? (smaller ? 'half-cup-smaller' : larger ? 'half-cup-larger' : 'nearby-size')
    : c.oneStep === false ? 'further-size'
    : /^sister-size/.test(relation) ? 'sister-size'
    : /^same-band-(smaller|larger)-cup$/.test(relation) ? (smaller ? 'one-cup-smaller' : 'one-cup-larger')
    : (relation === 'size-up' || relation === 'size-down') ? (smaller ? 'one-letter-smaller' : 'one-letter-larger')
    : 'nearby-size';
  // The size shown is not hers. Its distance is the reason where it set the
  // rating (the substitute's cap, 8.2.6; a chosen size, which has no answer of
  // its own), and where her own size would have been rated by what was
  // confirmed on the listing, which a substitute never is. Where a true sister
  // keeps her own rating from a chart, a table or the usual letter, that
  // rating's own reason is the main one.
  if (relationKey && (c.cause === 'substitute' || !c.factors)) return relationKey;
  const own = ownRatingReasonKey(c, confidence);
  // Phase 509: the bust reader's reason names the size its chart picked ("Between XL and XXL, nearer XXL"); where the
  // card shows another (that one isn't sold here), the substitute's distance is the reason instead.
  if (relationKey && (!own || RATING_REASON_CONFIRMATION_KEYS.includes(own) || /^bust-chart/.test(own))) return relationKey;
  return own;
}

// Her own size's reasons that rest on what was confirmed on the listing, or on
// her own size being the one shown; a substitute's distance comes before them.
const RATING_REASON_CONFIRMATION_KEYS = ['stock-confirmed', 'other-colour', 'stock-unconfirmed', 'stock-unread', 'disputed-style', 'brand-sizing-confirmed', 'brand-sizing', 'listing-claim', 'no-style', 'not-made-here', 'own-size', 'band-not-picked', 'two-cup-option', 'brand-letters-unresolved', 'usual-conversion'];

// The reason for her own size's rating, from the answer the "Why" is built from.
function ownRatingReasonKey(c, confidence) {
  if (c.cause === 'pastBrandRange') return 'not-made-here';
  if (c.cause === 'noStyleGrid') return 'no-style';
  const factors = c.factors || {};
  // Phase 430 (Dan's decision 6): the listing contradicting itself capped it.
  if (factors.listingContradiction && c.ratedBy === 'the listing contradicts itself') return 'listing-contradicts';
  // Phase 482: a size in a label the brand's own chart doesn't pair (decideAnswer.js ratedByTheBrandsOwnChart()).
  if (c.ratedBy === "the usual conversion, not the brand's own chart") return 'usual-conversion';
  const detail = factors.matchDetail || null;
  const lettering = factors.listingCupLetters || null;
  const limited = confidence === 'Uncertain, check size chart';
  // Phase 414 (rule B): a guessed lettering caps at Possible Match now, so the
  // cap itself, not Limited Data, says it was the reason.
  const letteringGuessed = !!(lettering && (lettering.decidedBy === 'evidence' || lettering.readThroughAdded));
  if (letteringGuessed && (limited || lettering.capped === true || c.ratedBy === 'a lettering the listing does not state')) return 'listing-lettering';
  // Phase 414 (Phase 409's fix 7): a letter whose listed cups leave hers out.
  if (detail && detail.letterCupRange && detail.letterCupRange.fits === false) return 'letter-cups-differ';
  // Phase 426: and a fit row whose every fit's cups leave hers out.
  if (detail && detail.fitOption && detail.fitOption.fits === false) return 'letter-cups-differ';
  if (c.ratedBy === 'her letter is in two overlapping options, both in stock') return 'two-options';
  const type = detail ? detail.type : null;
  if (type === 'bandOnly') return 'band-only';
  if (type === 'storeSizesUnread') return detail.notShownYet ? 'sizes-not-shown' : 'store-sizes-unread';
  if (type === 'brandDataUnavailable') return 'brand-data';
  if (!detail || type === 'cupShift') {
    if (detail && detail.verifiedFormula) return 'brand-sizing';
    if (detail && (detail.usedProductClaim || detail.bandAdjustmentApplied || detail.cupAdjustmentApplied)) return 'listing-claim';
    if (c.ratedBy === 'on the listing, in stock') return 'stock-confirmed';
    // Phase 447: her own size, sold out in this colour, in stock in another.
    if (c.ratedBy === 'in stock in another colour') return 'other-colour';
    // Phase 414 (Dan's answer 5): found on the listing, its stock not readable.
    if (c.ratedBy === 'on the listing, stock not read') return 'stock-unread';
    // Phase 414 (rule A): the style's dispute alone kept a verified brand's size from Best Match.
    if (c.ratedBy === 'a disputed style, at a brand whose sizing is verified' || c.ratedBy === 'a disputed style') return 'disputed-style';
    // Phase 430 (Dan's decision 3): her own size, Strong Match, with nothing of the
    // listing read; Best Match withheld for a style read two ways or a two-cup option.
    if (c.ratedBy === 'her own size, stock not checked') return 'own-size';
    // Phase 450: her band on the rows, another band's cups shown.
    if (c.ratedBy === 'her band not picked on the rows') return 'band-not-picked';
    if (c.ratedBy === 'a style read between two') return 'no-style';
    if (c.ratedBy === 'an option made for two cups') return 'two-cup-option';
    // Phase 430 (Dan's decision 5): a brand whose ladder research left unresolved, past DD.
    if (c.ratedBy === "the brand's cup letters unresolved") return 'brand-letters-unresolved';
    // Phase 414 (Dan's answer 6): the broader Best Match.
    if (c.ratedBy === "the brand's sizing confirmed, her size on the listing") return 'brand-sizing-confirmed';
    // Phase 409 (merged during this phase; Dan's answers at its merge) checked the
    // engine: her own size here, a disputed style or not (Dan's Victoria's Secret
    // push-up), is Strong Match when found on the listing in stock and Possible
    // Match when not, so what was confirmed is the reason, not the style.
    if (c.ratedBy === 'not confirmed in stock here') return 'stock-unconfirmed';
    return null;
  }
  if (type === 'chartMatch') return chartReasonKey(detail);
  if (type === 'listedSize') {
    if ((limited || confidence === 'Likely fits') && detail.lettering && detail.lettering.decidedBy === 'evidence') return 'listing-lettering';
    return detail.relation === 'exact' ? 'listed-size' : 'listed-sister';
  }
  // Phase 424: a recorded chart's letter is rated as the usual letter is, and for the same reason.
  if (type === 'letterConsensus' || type === 'recordedLetterChart') return 'usual-letter';
  if (type === 'betweenSizes') return 'between-sizes';
  if (type === 'unresolvedAlpha' || type === 'listedSizesLeaveOut' || type === 'fitLeavesOut' || type === 'letterCupsLeaveOut' || type === 'listingCupsLeaveOut') return 'no-letter';
  if (type === 'staticTable') {
    // Phase 509: the bust reader's letter (styleAdjustment.js bustReaderResult()).
    if (detail.bustChart) return bustChartReasonKey(detail.bustChart);
    if (detail.twoSizes) return 'two-sizes';
    if (detail.pastChartEdge) return 'past-chart-edge';
    if (detail.brandCalculator) return 'brand-calculator';
    if (detail.listingBrandSizeChart) return 'listing-chart';
    if (detail.cupGroupSize && detail.cupGroupSize.onListingPage) return 'store-tool';
    if (detail.fromPublishedTable) return 'brand-chart-not-listing';
    return 'brand-chart';
  }
  return null;
}

// The chart's reason, by the same branches and cut-offs as the chart's "Why"
// (composeChartMatchPositionExplanation()).
function chartReasonKey(matchDetail) {
  const positions = Object.values(matchDetail.dimensionPositions || {});
  const minPosition = positions.length ? Math.min(...positions) : 0;
  const rated = typeof matchDetail.chartScore === 'number' ? matchDetail.chartScore : minPosition;
  if (matchDetail.nearestMatch) return 'chart-between';
  if (matchDetail.matchType === 'pair' && matchDetail.pairMatchType === 'sister') return 'chart-sister';
  if (matchDetail.ambiguousChart) return 'chart-edge';
  if (rated >= CHART_TIER_CENTRED) return 'chart-centred';
  if (rated >= CHART_TIER_COMFORTABLE) return 'chart-fits';
  if (matchDetail.wideRange && minPosition >= CHART_NEAR_EDGE) return 'chart-wide';
  if (rated < CHART_TIER_POSSIBLE) return 'chart-unplaced';
  return 'chart-edge';
}

// ---------------------------------------------------------------------------
// Phase 509: the bust reader's words (src/bustReader.js; styleAdjustment.js bustReaderResult()). The reason under the
// badge says which measurement decided, in SU-8's approved lines where they fit (RULEBOOK 497.10: "[Brand]'s chart,
// by your bust"; "Between [size] and [size], nearer [size]" and its "Why", "falls" for one measurement); every other
// line here is new, approved by Dan word for word on 2026-11-18 (docs/archive/ANSWERS_509_WORDS.md; the one-row "Why"
// as he wrote it; RULEBOOK 509.4).
// ---------------------------------------------------------------------------
const BUST_CHART_WORDS = Object.freeze({
  // Reasons, six words at most ({brand} possessive; a name that passes six words takes the plain phrase).
  reasonRowBrand: '{brand} chart, by your bust',
  reasonRow: "The brand's chart, by your bust",
  reasonNearer: 'Between {a} and {b}, nearer {x}',
  reasonLarger: 'Between {a} and {b}, the larger',
  reasonNearMissBrand: 'Just past {brand} chart',
  reasonNearMiss: "Just past the brand's chart",
  // "Why".
  whyRow: '{Brand} chart sizes this by bust alone. Your {bust} bust is its {size}.',
  whyNearer: 'Your bust, {bust}, falls between {Brand} {a} and {b} on its chart. {x} is the nearer one.',
  whyBoth: 'Your bust, {bust}, is in both {Brand} {a} and {b} on its chart. {b} is the larger one.',
  whyHalfway: 'Your bust, {bust}, is halfway between {Brand} {a} and {b} on its chart. {b} is the larger one.',
  whyNearMissAbove: 'Your bust, {bust}, is {distance} past {Brand} {size}, the largest size on its chart.',
  whyNearMissBelow: 'Your bust, {bust}, is {distance} under {Brand} {size}, the smallest size on its chart.',
});

/** The bust reader's reason key, from its detail (styleAdjustment.js bustReaderResult()). */
function bustChartReasonKey(bustChart) {
  if (bustChart.nearMiss) return 'bust-chart-near-miss';
  const between = bustChart.between;
  if (between && between.pickedBy === 'nearer') return 'bust-chart-nearer';
  if (between && between.pickedBy === 'larger') return 'bust-chart-larger';
  return 'bust-chart';
}

/** The bust reader's reason, in six words at most, or null where it has nothing to say (the caller's own phrase then). */
function bustChartReasonPhrase(key, bustChart, brandName) {
  const words = (s) => s.split(/\s+/).filter(Boolean).length;
  const fill = (s) => s.replace('{brand}', possessiveName(brandName || ''));
  const first = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (key === 'bust-chart' || key === 'bust-chart-near-miss') {
    const branded = key === 'bust-chart' ? BUST_CHART_WORDS.reasonRowBrand : BUST_CHART_WORDS.reasonNearMissBrand;
    const plain = key === 'bust-chart' ? BUST_CHART_WORDS.reasonRow : BUST_CHART_WORDS.reasonNearMiss;
    if (brandName && words(fill(branded)) <= RATING_REASON_WORD_LIMIT) return first(fill(branded));
    return plain;
  }
  const between = bustChart && bustChart.between;
  if (!between || !Array.isArray(between.sizes) || between.sizes.length !== 2) return null;
  const [a, b] = between.sizes;
  const text = (key === 'bust-chart-nearer' ? BUST_CHART_WORDS.reasonNearer : BUST_CHART_WORDS.reasonLarger)
    .replace('{a}', a).replace('{b}', b).replace('{x}', bustChart.size);
  return words(text) <= RATING_REASON_WORD_LIMIT ? text : null;
}

/** The bust reader's "Why". */
function bustChartWhy(bustChart) {
  const brand = (bustChart.brandDisplayName || '').replace(/\s*\([^)]*\)\s*$/, '');
  const Brand = brand ? possessiveName(brand) : "the brand's";
  const inches = (n) => `${Math.round(n * 100) / 100}"`;
  const first = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fill = (s, extra) => {
    let out = s.replace('{Brand}', Brand).replace('{bust}', inches(bustChart.bust)).replace('{size}', bustChart.size);
    for (const [k, v] of Object.entries(extra || {})) out = out.split(`{${k}}`).join(v);
    return first(out);
  };
  if (bustChart.nearMiss) {
    return fill(bustChart.nearMiss.side === 'below' ? BUST_CHART_WORDS.whyNearMissBelow : BUST_CHART_WORDS.whyNearMissAbove,
      { distance: inches(bustChart.nearMiss.distance) });
  }
  const between = bustChart.between;
  if (between && Array.isArray(between.sizes) && between.sizes.length === 2) {
    const [a, b] = between.sizes;
    if (between.pickedBy === 'nearer') return fill(BUST_CHART_WORDS.whyNearer, { a, b, x: bustChart.size });
    if (between.pickedBy === 'larger') {
      const both = between.why === 'boundary' || between.why === 'overlap';
      return fill(both ? BUST_CHART_WORDS.whyBoth : BUST_CHART_WORDS.whyHalfway, { a, b });
    }
  }
  return fill(BUST_CHART_WORDS.whyRow);
}

/**
 * The words for a reason, or null.
 *
 * @param {string|null} key - ratingReasonKey()'s answer
 * @param {{lineKind?:string|null, brandName?:string|null}} [ctx] - lineKind: the kind of the card's one line (cardLine()), where it already says this reason; brandName: the brand's display name, for a reason that is the brand's own table (Phase 429)
 * @returns {string|null}
 */
function ratingReasonPhrase(key, ctx) {
  if (key && ctx && ctx.lineKind && RATING_REASON_SAID_BY_LINE[key] === ctx.lineKind) return null;
  const template = key ? RATING_REASON_PHRASES[key] : null;
  if (!template) return null;
  // Phase 447 (Dan's brief, item 1.3): the sister size a listing's chart lists
  // for her is named ("Chart lists 34DD, your sister size").
  if (key === 'chart-sister' && ctx && typeof ctx.sisterSize === 'string' && /^\d{2}[A-Z]{1,4}$/.test(ctx.sisterSize)) {
    return RATING_REASON_CHART_SISTER_NAMED.replace('{size}', ctx.sisterSize);
  }
  if (RATING_REASON_SYSTEM_PHRASES[key] && ctx && LABEL_SYSTEM_WORDS[ctx.labelSystem]) {
    return RATING_REASON_SYSTEM_PHRASES[key].replace('{system}', LABEL_SYSTEM_WORDS[ctx.labelSystem]);
  }
  const brand = ctx && typeof ctx.brandName === 'string' ? ctx.brandName.replace(/\s*\([^)]*\)\s*$/, '').trim() : '';
  // Phase 509: the bust reader's reasons name the measurement, and the two sizes where it picked between them.
  if (/^bust-chart/.test(key)) return bustChartReasonPhrase(key, (ctx && ctx.bustChart) || null, brand) || template;
  const branded = brand && RATING_REASON_BRAND_PHRASES[key] ? RATING_REASON_BRAND_PHRASES[key].replace('{brand}', possessiveName(brand)) : null;
  if (branded && branded.split(/\s+/).filter(Boolean).length <= RATING_REASON_WORD_LIMIT) {
    // "Montelle Intimates's sizing not yet confirmed": a sentence's first word.
    return branded.charAt(0).toUpperCase() + branded.slice(1);
  }
  return template;
}

// ---------------------------------------------------------------------------
// Phase 418 (Dan's decisions, 2026-10-10, after Dan and Caitlin's testing): a
// rating that reads the way shoppers expect, her sister size on the card, and
// the closest suggestion leading a card where her size isn't on the listing or
// its chart. Shared by the extension's card on every platform and, through the
// card's own classes, the app's Shop tab and My sizes (ios/shop/size-bar.js,
// ios/mysizes/answers.js).
// ---------------------------------------------------------------------------

/**
 * A name in the possessive, once: "Bali" is "Bali's", and "Warner's", already
 * possessive, stays "Warner's" (the card read "Warner's's size for 34D").
 * Phase 543: a brand whose record gives its possessive takes that ("No Boundaries'",
 * sizingConstants.js brandPossessiveOf()); a singular name ending in s keeps the rule ("Hanes's").
 *
 * @param {string} name
 * @returns {string}
 */
function possessiveName(name) {
  const n = String(name || '').trim();
  if (!n) return n;
  const own = typeof _bcK.brandPossessiveOf === 'function' ? _bcK.brandPossessiveOf(n) : null;
  if (own) return own;
  return /['’]s$/i.test(n) ? n : `${n}'s`;
}

// The non-ratings that mean no size of hers is here (Dan's decision 4): not
// carried, not on the brand's chart, past the range Measured sizes.
const RATING_LOOK_PROBLEMS = ["Outside this brand's range", "Not on this brand's chart", 'Beyond supported sizes'];

/**
 * Phase 418: the badge's look, by Dan's decisions 1 to 4 (2026-10-10). Green for
 * Strong Match, and for a card recommending her sister size, which still says
 * "Your sister size" in words; Best Match green, bold, larger and the one badge
 * with a marker (popup.css); Possible Match on her own size and Limited Data
 * calm and neutral, a rose outline with the short reason under it; a warning
 * look only for a real problem (not carried, not on the brand's chart, past the
 * range), never where the card leads with a size close to hers. The names stay
 * as they are, so the fit API, the MCP server and the site don't change.
 *
 * @param {string} confidence - the rating shown, as styleFitBadgeText() takes it
 * @param {{sisterShown?:boolean, suggestion?:boolean}} [ctx] - sisterShown: the
 *   size shown is her true sister size (relation sister-size-up/down);
 *   suggestion: the card leads with a size close to hers (cardSuggestion())
 * @returns {string} a .confidence* CSS class
 */
function ratingLookClass(confidence, ctx) {
  const o = ctx || {};
  const cls = confidenceClass(confidence);
  if (cls === 'confidenceLikely' && o.sisterShown) return 'confidenceSister';
  if (cls === 'confidenceNeutral' && RATING_LOOK_PROBLEMS.includes(confidence) && !o.suggestion) return 'confidenceWarn';
  return cls;
}

// Phase 418 (decision 2) gave Best Match a check mark, the one marker. Phase 430
// (Dan's decision 2, 2026-10-12): no marker on any badge, Best Match included; it
// stays the darkest and most prominent by its colour alone.
const BEST_MATCH_MARKER = '';

/**
 * Phase 418 (Dan's decision 5, 2026-10-10): one line under the size naming her
 * sister size where the listing carries one, with its stock where it was read.
 * The full list stays under "More" (See nearby sizes).
 *
 * Phase 442 (Dan's decisions, 2026-10-18): it says how each fits, in plain words:
 * one band up and one cup down is "a looser band", one band down and one cup up
 * "a firmer band", both the same cup volume, and names both sisters where the
 * listing carries both: "Also worth trying: 40DD (a looser band) or 36F (a firmer
 * band), your sister sizes, same cup volume." The stock words are each size's
 * own, read in stock ("in stock", "both in stock", "40DD is in stock"), never
 * from another size. At most two lines on the card: where the full line needs
 * more, the stock words go first, then Dan's short form ("40DD or 36F, same cup,
 * looser or firmer band."); popup.js measures and picks (sisterSizeLineVariants()).
 *
 * @param {Array<{label:string, way:('looser'|'firmer'), inStock:(boolean|null)}>} sisters - looser first, as the listing prints each
 * @returns {string|null}
 */
function sisterSizeLine(sisters) {
  return sisterSizeLineVariants(sisters)[0] || null;
}

/**
 * Phase 442: the sister line from longest to shortest, the first that fits two
 * lines is shown: with each size's stock words, without them, and Dan's short form.
 *
 * @param {Array<{label:string, way:('looser'|'firmer'), inStock:(boolean|null)}>} sisters
 * @returns {string[]} empty where there is no sister size
 */
function sisterSizeLineVariants(sisters) {
  const list = (Array.isArray(sisters) ? sisters : []).filter((s) => s && s.label && (s.way === 'looser' || s.way === 'firmer')).slice(0, 2);
  if (!list.length) return [];
  const named = list.map((s) => `${s.label} (a ${s.way} band)`).join(' or ');
  const lead = `Also worth trying: ${named}, your sister size${list.length > 1 ? 's' : ''}, same cup volume`;
  const inStock = list.filter((s) => s.inStock === true);
  const stock = !inStock.length ? '' : inStock.length === list.length ? (list.length > 1 ? ', both in stock' : ', in stock') : `; ${inStock[0].label} is in stock`;
  const short = `${list.map((s) => s.label).join(' or ')}, same cup, ${list.map((s) => s.way).join(' or ')} band.`;
  return [...new Set([`${lead}${stock}.`, `${lead}.`, short])];
}

/**
 * Phase 442 (Dan's decision): each sister size's own sentence in "See nearby
 * sizes": "40DD: the same cup volume with a looser band, in stock." The size
 * itself is the row's label; this is the row's reason.
 *
 * @param {{way:('looser'|'firmer'), inStock:(boolean|null)}} sister
 * @returns {string|null}
 */
function sisterNearbyReason(sister) {
  if (!sister || (sister.way !== 'looser' && sister.way !== 'firmer')) return null;
  return `The same cup volume with a ${sister.way} band${sister.inStock === true ? ', in stock' : ''}.`;
}

/**
 * Phase 418 (Dan's decision 6 and his answer 2 at the merge of Phase 417,
 * 2026-10-10): where her size isn't on the listing or its chart, or is sold out
 * with nothing within the engine's reach in stock, but a size close to hers is, that size leads the card as the closest suggestion, never as her
 * size, with what will fit and what won't, as a fitter would say it. "Close"
 * is a size with her own cup volume one band size from hers (her sister size,
 * one step, sizingConstants.js MAX_LEAD_STEPS; Phase 453, Dan's rule of
 * 2026-10-20: one or two band sizes until then): the cups should fit and the
 * band is the trade-off. Anything further, or with another cup volume, stays a
 * refusal naming the closest size, as before. Nothing here picks a size: each
 * source is the size the engine already named as the closest in stock, and
 * every fit word comes from the bands and cups it already measured.
 *
 *   1. A band/cup listing (gridResult.nearestBeyondReach): "32DDD isn't made
 *      here; same cups, one band looser."
 *   2. A brand's letter chart her band is past (closestLetter.closestInStock):
 *      "32DDD isn't on Patagonia's chart; its M is for your sister size, 34DD."
 *   3. The listing's own chart (Bali's on Amazon), where no chart gives her
 *      size a letter and the closest named holds her sister size: "32DDD isn't
 *      on Bali's chart; Medium includes your sister size 34DD."
 *      Its "Why" names a closer band from another row where one is in stock.
 *
 * @param {object} o
 * @param {string} o.refusal - the refusal's stock line ("Not available here" only)
 * @param {{band:number, cup:string}} o.her - her size, band and cup
 * @param {string} o.herShown - her size as the card names it
 * @param {{own:string, store:string}|null} [o.herLabel] - where the card names her size in the store's
 *   label (Phase 408): the line opens "32F here (your 32DDD)." and the "Why" "Your 32DDD is labelled
 *   32F on this listing.", then each says "It"
 * @param {boolean} [o.herListedSoldOut] - her size is listed here and sold out, which the line says
 * @param {object|null} [o.rowsLeaveOut] - Phase 436: the listing's own band and cup rows leave her size
 *   out (gridResult.rowsLeaveOut, its ends as printed): the line says where they stop
 * @param {object|null} [o.beyond] - nearestBeyondReach {label, band, cup, bandDiff, volumeDiff}
 * @param {string|null} [o.beyondShown]
 * @param {object|null} [o.pastChart] - closestLetter.closestInStock {label, cell, bandDiff, volumeDiff}
 * @param {string|null} [o.pastChartShown]
 * @param {string|null} [o.chartOwner] - the brand whose letter chart her band is past, or null
 * @param {string|null} [o.listingChartOwner] - the brand the listing's own chart is for, or null
 * @param {Array<{label:string, pairs:string[]}>|null} [o.listingChart]
 * @param {{label:string}|null} [o.named] - the closest in stock the refusal names
 * @param {boolean} [o.noLetterSource] - no chart gives her size a letter
 * @param {string[]} [o.inStock] - the listing's letters in stock
 * @param {function(string):string} [o.printed] - a letter as the listing prints it
 * @param {function(string):boolean} [o.letterWithinReason] - whether a letter is within reason for her
 *   (src/letterConsensus.js letterWithinReason(), at her size): a letter suggestion must be, as the
 *   brand-chart edge rule's is (Phase 380), so a 28D isn't led to a Medium made for 32 bands
 * @returns {{label:string, shown:string, kind:string, bandDiff:number, line:string, why:string}|null}
 */
function cardSuggestion(o) {
  if (!o || !['Not available here', NOT_MADE_HERE_LABEL].includes(o.refusal) || !o.her || typeof o.her.band !== 'number' || !o.her.cup || !o.herShown) return null;
  const words = _bcK.NUMBER_WORDS;
  const bands = (n) => `${words[Math.abs(n)] || Math.abs(n)} band size${Math.abs(n) === 1 ? '' : 's'} ${n > 0 ? 'larger' : 'smaller'}`;
  const feel = (n) => `the band may feel ${Math.abs(n) === 1 ? 'a little ' : ''}${n > 0 ? 'loose' : 'tight'}`;
  // Phase 453: her sister size leads only one band away (sisterCloseEnoughToLead()).
  const near = sisterCloseEnoughToLead;
  const printed = typeof o.printed === 'function' ? o.printed : (label) => label;
  const owner = o.chartOwner ? possessiveName(o.chartOwner) : null;
  // Phase 408: her size in the store's label is connected first, in Dan's words.
  const labelled = o.herLabel ? storeLabelFor(o.herLabel.own, o.herLabel.store) : null;
  // Phase 451 (Dan, item 1b: "We already have a detailed why section so these little
  // liners don't need to say much"): the line says her size isn't here and what the
  // size shown is, in his words ("32DDD isn't made here. Same cups, one band looser.");
  // how the band may feel, and where the rows stop, are said in "Why".
  const lineSubject = labelled ? `${labelled.store} (your ${labelled.own})` : o.herShown;
  const sameCups = (n) => `same cups, ${words[Math.abs(n)] || Math.abs(n)} band${Math.abs(n) === 1 ? '' : 's'} ${n > 0 ? 'looser' : 'firmer'}.`;
  const whySubject = labelled ? `${labelled.sentence} It` : `Your ${o.herShown}`;

  if (o.beyond && typeof o.beyond.band === 'number' && o.beyond.cup && near(o.beyond)) {
    const shown = o.beyondShown || o.beyond.label;
    // Phase 436 (Dan's brief, item 1): her size left out by the listing's own
    // band and cup rows, said in plain words: where they stop, on the line;
    // the whole sentence in "Why".
    const left = o.rowsLeaveOut || null;
    if (left) {
      return {
        label: o.beyond.label, shown, kind: 'sisterBeyond', bandDiff: o.beyond.bandDiff,
        line: `${lineSubject} isn't made here; ${sameCups(o.beyond.bandDiff)}`,
        why: `${labelled ? `${labelled.sentence} ` : ''}${rowsLeaveOutSentence(left, o.herShown)} ${shown} is your sister size, ${bands(o.beyond.bandDiff)}, so the cups should fit, but ${feel(o.beyond.bandDiff)}.`,
      };
    }
    // Phase 451: "sold out in this color" where the listing's stock is per colour.
    const soldOut = o.inThisColour ? 'is sold out in this color' : 'is sold out here';
    const here = o.herListedSoldOut ? soldOut : (o.refusal === NOT_MADE_HERE_LABEL ? "isn't made here" : "isn't available here");
    return {
      label: o.beyond.label, shown, kind: 'sisterBeyond', bandDiff: o.beyond.bandDiff,
      line: `${lineSubject} ${here}; ${sameCups(o.beyond.bandDiff)}`,
      why: `${whySubject} ${here}. ${shown} is your sister size, ${bands(o.beyond.bandDiff)}, so the cups should fit, but ${feel(o.beyond.bandDiff)}.`,
    };
  }

  const reasonable = (label) => typeof o.letterWithinReason !== 'function' || o.letterWithinReason(label) !== false;
  if (o.pastChart && o.pastChart.label && o.pastChart.cell && near(o.pastChart) && reasonable(o.pastChart.label)) {
    const shown = o.pastChartShown || printed(o.pastChart.label);
    const chart = owner ? `${owner} chart` : "the brand's chart";
    // Phase 427: her own cup is one the listing's own words leave out, and her
    // sister size, in its cups, is the one named.
    const cups = Array.isArray(o.pastChart.listingCups) ? o.pastChart.listingCups : null;
    if (cups) {
      return {
        label: o.pastChart.label, shown, kind: 'sisterInListingCups', bandDiff: o.pastChart.bandDiff,
        line: `${lineSubject} isn't in this listing's ${cups[0]} to ${cups[1]} cups; its ${shown} is for your sister size, ${o.pastChartCellShown || o.pastChart.cell}.`,
        why: `This listing says it is made for ${cups[0]} to ${cups[1]} cups, not your ${o.herShown}. ${owner || "The brand's"} chart puts your sister size ${o.pastChartCellShown || o.pastChart.cell}, ${bands(o.pastChart.bandDiff)}, in ${shown}, so the cups should fit, but ${feel(o.pastChart.bandDiff)}.`,
      };
    }
    return {
      label: o.pastChart.label, shown, kind: 'sisterOnBrandChart', bandDiff: o.pastChart.bandDiff,
      line: `${lineSubject} isn't on ${chart}; its ${shown} is for your sister size, ${o.pastChartCellShown || o.pastChart.cell}.`,
      why: `${whySubject} isn't on ${chart}. It puts your sister size ${o.pastChartCellShown || o.pastChart.cell}, ${bands(o.pastChart.bandDiff)}, in ${shown}, so the cups should fit, but ${feel(o.pastChart.bandDiff)}.`,
    };
  }

  const onChart = listingChartSisters(o);
  if (onChart) {
    const { rows, row, sisters, same } = onChart;
    if (!sisters.length || !near(sisters[0]) || !reasonable(row.label)) return null;
    const nearest = sisters[0];
    // Phase 453: only her sister sizes close enough to lead are named with it.
    const listed = sisters.filter((c) => Math.sign(c.bandDiff) === Math.sign(nearest.bandDiff) && near(c)).slice(0, 2).map((c) => c.pair);
    const shown = printed(row.label);
    const chart = o.listingChartOwner ? `${possessiveName(o.listingChartOwner)} chart` : "this listing's chart";
    const sisterWords = listed.length > 1 ? `your sister sizes ${listed[0]} and ${listed[1]}` : `your sister size ${listed[0]}`;
    // A closer band from another row in stock, about a cup off, for the "Why".
    const inStock = (o.inStock || []).map((l) => String(l).trim().toUpperCase());
    let closer = null;
    rows.forEach((r) => {
      if (same(r.label, row.label) || !inStock.includes(r.label.trim().toUpperCase())) return;
      r.cells.forEach((c) => {
        if (Math.abs(c.volumeDiff) !== 1 || !Number.isInteger(c.bandDiff) || Math.sign(c.bandDiff) !== Math.sign(nearest.bandDiff)
          || Math.abs(c.bandDiff) >= Math.abs(nearest.bandDiff)) return;
        if (!closer || Math.abs(c.bandDiff) < Math.abs(closer.cell.bandDiff)) closer = { label: r.label, cell: c };
      });
    });
    const closerWords = closer
      ? ` If you like a ${nearest.bandDiff > 0 ? 'snug' : 'looser'} band, ${printed(closer.label)} has a closer band but runs about a cup ${closer.cell.volumeDiff < 0 ? 'smaller' : 'larger'}.`
      : '';
    return {
      label: row.label, shown, kind: 'sistersOnListingChart', bandDiff: nearest.bandDiff,
      line: `${lineSubject} isn't on ${chart}; ${shown} includes ${sisterWords}.`,
      why: `${whySubject} isn't on ${chart}. ${shown} includes ${sisterWords}, so the cups should fit, but ${feel(nearest.bandDiff)}.${closerWords}`,
    };
  }
  return null;
}

/**
 * Phase 453 (Dan, 2026-10-20): whether a size with her cups' volume on another band
 * (her sister size) is close enough to lead the card: one band away, one step
 * (sizingConstants.js MAX_LEAD_STEPS, sizeSteps()). Two bands or more is too far:
 * her size stays the headline, struck, and the size is named as the closest with its
 * warning. Phase 418 let one or two bands lead, how 36D led for 32DDD at JCPenney.
 *
 * @param {{bandDiff:number, volumeDiff:number}|null} s
 * @returns {boolean}
 */
function sisterCloseEnoughToLead(s) {
  return !!s && s.volumeDiff === 0 && typeof s.bandDiff === 'number' && s.bandDiff !== 0
    && _bcK.sizeSteps(s.bandDiff, s.volumeDiff) <= _bcK.MAX_LEAD_STEPS;
}

/**
 * Phase 453: a brand chart's size for her sister size two or more bands away
 * (closestLetter.closestInStock, cardSuggestion()'s second form, which no longer
 * leads), said in "Why" after the refusal's own sentences: "34C is your sister size
 * two band sizes larger, too far from your size to recommend: the cups should fit,
 * but the band will likely be too loose." Null where it is within one step or isn't
 * her sister size.
 *
 * @param {{bandDiff:number, volumeDiff:number}|null} pastChart
 * @param {string} cellShown - the chart's cell, as the card names sizes
 * @returns {string|null}
 */
function farSisterOnBrandChartWhy(pastChart, cellShown) {
  if (!pastChart || !cellShown || pastChart.volumeDiff !== 0 || typeof pastChart.bandDiff !== 'number' || !pastChart.bandDiff
    || sisterCloseEnoughToLead(pastChart)) return null;
  return `${cellShown} is ${bandAndCupLettersPhrase(pastChart.bandDiff, 0, null, { closest: true })}.`;
}

/**
 * Phase 418's third form, read once: the listing's own chart where no chart gives her
 * size a letter, the row the refusal named, and her sister sizes in it, nearest first.
 * Null where it isn't that case (her own size on the chart, no row named).
 *
 * @param {object} o - cardSuggestion()'s input
 * @returns {{rows:Array, row:object, sisters:Array, same:function}|null}
 */
function listingChartSisters(o) {
  if (!o || !o.noLetterSource || !Array.isArray(o.listingChart) || !o.listingChart.length || !o.named || !o.named.label) return null;
  if (!o.her || typeof o.her.band !== 'number' || !o.her.cup) return null;
  const ladder = _bcK.CUP_LETTERS;
  const herAt = ladder.indexOf(o.her.cup);
  if (herAt === -1) return null;
  const place = (pair) => {
    const m = /^(\d{2})([A-Z]+)$/.exec(String(pair || '').trim().toUpperCase());
    if (!m || ladder.indexOf(m[2]) === -1) return null;
    const bandDiff = (Number(m[1]) - o.her.band) / 2;
    return { pair: `${m[1]}${m[2]}`, bandDiff, volumeDiff: (ladder.indexOf(m[2]) - herAt) + bandDiff };
  };
  const rows = o.listingChart.map((row) => ({ label: String(row.label || ''), cells: (row.pairs || []).map(place).filter(Boolean) }));
  // Her own size on the chart is not this case (the chart answers it).
  if (rows.some((row) => row.cells.some((c) => c.bandDiff === 0 && c.volumeDiff === 0))) return null;
  const same = (a, b) => String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
  const row = rows.find((r) => same(r.label, o.named.label));
  if (!row) return null;
  const sisters = row.cells.filter((c) => c.volumeDiff === 0 && Number.isInteger(c.bandDiff) && c.bandDiff !== 0)
    .sort((a, b) => Math.abs(a.bandDiff) - Math.abs(b.bandDiff));
  return { rows, row, sisters, same };
}

/**
 * Phase 453 (Dan, 2026-10-20): on the listing's own chart, where the closest size the
 * refusal names holds her sister size only two or more bands away (Bali's Medium for a
 * 32DDD: 36D and 38C), it doesn't lead (it did under Phase 418); the closest line names
 * it plainly with the warning, as a band/cup listing's does ("Closest in stock: 36D,
 * your sister size two bands up; the band will likely be too loose."), and "Why" says
 * what would fit and what won't. Null where her nearest sister in that row is one band
 * away (cardSuggestion() leads with it) or there is none.
 *
 * @param {object} o - cardSuggestion()'s input
 * @returns {{line:string, why:string}|null}
 */
function farSisterOnListingChart(o) {
  const onChart = listingChartSisters(o);
  if (!onChart || !onChart.sisters.length || sisterCloseEnoughToLead(onChart.sisters[0])) return null;
  const nearest = onChart.sisters[0];
  const printed = typeof o.printed === 'function' ? o.printed : (label) => label;
  const shown = printed(onChart.row.label);
  const n = _bcK.NUMBER_WORDS[Math.abs(nearest.bandDiff)] || Math.abs(nearest.bandDiff);
  const way = nearest.bandDiff > 0 ? 'loose' : 'tight';
  return {
    line: `Closest in stock: ${shown}, which includes your sister size ${nearest.pair}, ${n} bands ${nearest.bandDiff > 0 ? 'up' : 'down'}; the band will likely be too ${way}.`,
    why: `The closest size in stock, ${shown}, includes your sister size ${nearest.pair}, ${n} band sizes ${nearest.bandDiff > 0 ? 'larger' : 'smaller'}, ${TOO_FAR_TO_RECOMMEND}: the cups should fit, but the band will likely be too ${way}.`,
  };
}

/**
 * Phase 451 (Dan, 2026-10-20, release 1.0.4 rebuilt, item 1): the product's name as
 * the card shows it, without the size the store writes into it. Target names the
 * colour and size on screen ("Maidenform ... SE6990 - Beige 34A: Lightly Lined,
 * Underwire, Knit"), so the card read "Beige 34A" above "Your size 32DDD". Taken out:
 * a band/cup size ("34A", "32DDD", "40 DD"), a letter size where the store appends
 * one (at the end, before Target's ":" or a closing bracket or comma, "Size M",
 * ThirdLove's "Bra XL Black" at Target), and the punctuation left behind. Kept: the
 * colour, the style words, model numbers ("SE6990", "2-Pack", "Style 3D7"), and a
 * range the bra comes in ("Sizes 32A-42DDD", "S to 5XL", "Cups C-J"), which isn't
 * the store's selected size. Only what the card shows: the brand, style and listing
 * are read from the name as the page gives it (content.js), never from this.
 *
 * @param {string} name - the product's name as read from the page
 * @returns {string}
 */
function displayedProductName(name) {
  const original = String(name == null ? '' : name);
  const BAND_CUP = '(?:2[89]|[3-5]\\d)\\s?(?:AA|DDDD|DDD|DD|FF|GG|HH|JJ|[A-K])';
  const LETTER = '(?:XXS|XS|XXXL|XXL|XL|S|M|L|[1-6]X|[2-6]XL)';
  // A size beside a dash or "to" and another size is a range, not the size on screen.
  const SIZE_NEAR = `(?:${BAND_CUP}|${LETTER}|Small|Medium|Large|X-?Large|XX-?Large|X-?Small)`;
  const inRange = (text, start, end) => new RegExp(`(?:${SIZE_NEAR}|\\d{2})\\s*(?:-|\\u2013|\\bto)\\s*$`, 'i').test(text.slice(0, start))
    || new RegExp(`^\\s*(?:-|\\u2013|to\\b)\\s*(?:${SIZE_NEAR}|\\d{2}\\b|[A-K]\\b)`, 'i').test(text.slice(end));
  const MARK = '\u0001';
  const drop = (text, pattern) => text.replace(pattern, (...args) => {
    const match = args[0];
    const offset = args[args.length - 2];
    const whole = args[args.length - 1];
    return inRange(whole, offset + (match.length - match.trimStart().length), offset + match.length) ? match : MARK;
  });
  let s = original;
  // "Size 2XL", "Size M" (one size, not "Sizes XS-3XL" nor "Plus Size").
  s = drop(s, new RegExp(`[,\\s]*\\bSize\\s+(?:${BAND_CUP}|${LETTER}|X-?Small|Small|Medium|Large|X-?Large|XX-?Large)(?![\\w+])`, 'gi'));
  // A band/cup size anywhere in the name ("Beige 34A:", ", 34B", "(Black 48C)", "40 DD,"),
  // never inside a word or model number ("B540", "SE6990") nor after "Style".
  s = drop(s, new RegExp(`(?<![\\w/.-])(?<!Style\\s)(?<!Model\\s)${BAND_CUP}(?![\\w+/-])`, 'g'));
  // A letter size where the store appends one: at the end (before Target's " : Target"),
  // before Target's ":", or before a closing bracket or comma that ends the name's tail.
  s = drop(s, new RegExp(`(?<=[\\s,(])${LETTER}(?=\\s*(?::\\s*Target\\s*$|$|:|\\)\\s*$|,[^,]*$))`, 'g'));
  // ThirdLove at Target: "Women's Thirdlove Wireless Bra XL Black".
  s = drop(s, new RegExp(`(?<=\\b(?:Bra|Bralette)\\s)${LETTER}(?=\\s+[A-Z][a-z]+(?:\\s[A-Z][a-z]+)?\\s*$)`, 'g'));
  if (!s.includes(MARK)) return original;
  // The punctuation the size leaves behind, around each removed size only.
  const M = MARK;
  return s
    .replace(new RegExp(`\\(\\s*${M}\\s*\\)`, 'g'), '')
    .replace(new RegExp(`\\(\\s*${M}\\s*,\\s*`, 'g'), '(')
    .replace(new RegExp(`\\s*,\\s*${M}\\s*(?=\\))`, 'g'), '')
    .replace(new RegExp(`\\s*${M}\\s*(?=\\))`, 'g'), '')
    .replace(new RegExp(`(,\\s*)${M}\\s*,\\s*`, 'g'), '$1')
    .replace(new RegExp(`-\\s*${M}\\s*,\\s*`, 'g'), '- ')
    .replace(new RegExp(`\\s*,?\\s*${M}\\s*(?=\\s:\\s*Target\\s*$)`, 'g'), '')
    .replace(new RegExp(`\\s*,?\\s*${M}\\s*$`, 'g'), '')
    .replace(new RegExp(`\\s*${M}\\s*(?=[:,])`, 'g'), '')
    .replace(new RegExp(`\\s*,\\s*${M}\\s+`, 'g'), ' ')
    .replace(new RegExp(`\\s*${M}\\s*`, 'g'), ' ')
    .trim();
}

if (typeof module !== 'undefined' && module.exports) {
  // Phase 453: one export list over several lines (a single line passed the package
  // check's 2,000-character limit for minified code, release/check-package.js).
  module.exports = {
    displayedProductName, NOT_MADE_HERE_LABEL, TOO_FAR_TO_RECOMMEND, chartMissPlainPhrase, shortSizeInCapitals,
    printedLabelsShown, SHORT_LETTER_SIZE, sizesAsPrinted, europeanBandsAsPrinted, rowsLeaveOutSentence,
    ratingStockWhy, backorderCardLine, BAND_ONLY_LINE, ONE_SIZE_ONLY_LINE, BRAND_DATA_UNAVAILABLE_LINE,
    STORE_SIZES_UNREAD_LINE, SIZES_NOT_SHOWN_YET_LINE, storeSizesUnreadLine, bandOnlyWhy, bandOnlyDistancePhrase,
    namedClosestSentence, pastChartEdgeCardLine, twoSizesCardLine, closestInStockSentence, closestDistancePhrase,
    styleFitBadgeText, qualityDetailText, baseSizeStepText, brandChartGapDetailText, confidenceClass,
    styleFitExplanation, fitCheckTipKey, fitCheckTipText, FIT_CHECK_TIP_TEXT, CHOOSE_SIZE_HINT_TEXT,
    composeAdjustmentSummary, availabilityInfo, unreadLettersSentence, unreadLettersStepText,
    NO_STYLE_ADJUSTMENT_NOTE, provenanceFor, whyLineArguedAlternate, cardLineArguedAlternate, whyWithoutCardLineNudge,
    nearbyRowReason, NEARBY_PLAIN_REASON, crossRetailerNoteParts, garmentTypesPhrase, FIT_CHECK_LOWER_TIERS,
    substituteGapPhrase, substituteCardLine, substitutionWhy, cardLine, chartBetweenCardLine, otherColourCardLine,
    colourNameHasCode, colourListPhrase, herNotMadeSentence, sisterSoldOutLine, soldOutInThisColourLine,
    SOLD_OUT_IN_THIS_COLOUR, thisColourLine, CARD_LINE_WORD_LIMIT, CROSS_RETAILER_SUMMARY_CHAR_LIMIT,
    belowBandFloorSentence, usualLetterSentence, letterSizeArticle, listingCupLettersSentence, storeLabelFor,
    herStoreSizeNote, brandCupLetterSentence, storeLabelWhyLead, ratingReasonKey, ratingReasonPhrase,
    currentBadgeName, BADGE_NAMES_BEFORE_430, listingContradictionWhy, RATING_REASON_PHRASES,
    BUST_CHART_WORDS, bustChartReasonKey, bustChartReasonPhrase, bustChartWhy,
    RATING_REASON_BRAND_PHRASES, RATING_REASON_WORD_LIMIT, RATING_REASON_SAID_BY_LINE, possessiveName,
    ratingLookClass, BEST_MATCH_MARKER, sisterSizeLine, sisterSizeLineVariants, sisterNearbyReason, cardSuggestion,
    sisterCloseEnoughToLead, farSisterOnListingChart, farSisterOnBrandChartWhy, bandAndCupLettersPhrase,
    sisterOnBandOf, sisterNotMadeSentence, bandCupEdge, bandCupEdgeLine, nearbyBandCupRows, nearbyBandCupReason,
    betweenSizesCardLine, betweenSizesWhy, brandRangeWhy, brandRangeClosestSentence,
  };
}
