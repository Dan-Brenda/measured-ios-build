/**
 * Measured — style/product adjustment layer
 *
 * Takes the base band/cup size from fitEngine.js and adjusts it for a
 * specific product's style (push-up, bralette, etc.) using the rules
 * in styleModifiers.json — turning "your base size is 34B" into "buy
 * a 34C in this push-up style, and here's why." Pure and
 * Node-testable, same as fitEngine.js: no DOM, no chrome.* APIs.
 *
 * Needs fitEngine.js's CUP_LETTERS/VALID_BANDS. In the browser these
 * are already in scope here because fitEngine.js loads first via its
 * own <script> tag on the same page (a classic <script>'s top-level
 * `const`s stay in scope for scripts that run after it) — so under
 * Node, where each file is its own isolated module, they're pulled in
 * explicitly via require() instead.
 */

const _saFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
// Phase 380: the thresholds are in src/sizingConstants.js, loaded before this file.
const _saK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
const _saCupLetters = _saFitEngine ? _saFitEngine.CUP_LETTERS : CUP_LETTERS;
const _saValidBands = _saFitEngine ? _saFitEngine.VALID_BANDS : VALID_BANDS;
// Phase 478: the European labels a brand's own stores print (src/europeanBandLabels.js).
const _saBandLabels = (typeof module !== 'undefined' && module.exports) ? require('./europeanBandLabels') : null;

/**
 * Phase 478 (Dan's brief, item 1: one system on the card): where a brand's own stores
 * print European labels (decideAnswer.js detectionMeta.brandOwnLabels: Naturana's
 * 60 to 125), its band limit, her band and her size in them, for the sentence that
 * says her band is past what it makes. Null where its labels don't pair them, or the
 * brand prints none; the sentence is then in US sizes, as before.
 *
 * @returns {{limit:string, band:string, size:string}|null}
 */
function _saBrandOwnBandWords(baseSize, detectionMeta) {
  const labels = detectionMeta && detectionMeta.brandOwnLabels;
  const ownLabel = _saBandLabels ? _saBandLabels.brandOwnEuropeanLabel : (typeof brandOwnEuropeanLabel === 'function' ? brandOwnEuropeanLabel : null);
  if (!labels || !ownLabel || !baseSize || baseSize.beyondLadder || baseSize.beyondBandLadder || typeof baseSize.brandBandLimit !== 'number') return null;
  const entry = { band_labels: { ...labels, printed_on_own_stores: true } };
  const her = ownLabel({ band: baseSize.honestBand, cup: baseSize.honestCup }, entry);
  const limit = ownLabel({ band: baseSize.brandBandLimit, cup: 'A' }, entry);
  if (!limit) return null;
  const bandOf = (label) => label.replace(/[A-Z]+$/, '');
  // Her band past the brand's own pairing (House of Silk's labels start at 65, a US 30): its
  // edge in its labels with the US band beside, hers said as US ("put you at a US 28").
  if (!her) return { limit: `${bandOf(limit.label)} (US ${baseSize.brandBandLimit})`, band: `US ${baseSize.honestBand}`, size: `US ${baseSize.honestLabel}`, usOnly: true };
  return { limit: bandOf(limit.label), band: bandOf(her.label), size: her.label };
}
// Phase 58: magnitudeParser.js is deliberately NOT required here any more.
// Every pattern it has is an appearance claim ("adds up to 2 cup sizes",
// "Add-2-Cups"), and cupInstructionParser.js now owns that category and
// reports it as a note. Requiring it here is what let a sentence about
// how a bra looks become a size.
const _saFitInstructionParser = (typeof module !== 'undefined' && module.exports) ? require('./fitInstructionParser') : null;
const _saParseFitInstructions = _saFitInstructionParser ? _saFitInstructionParser.parseFitInstructions : parseFitInstructions;
const _saCupInstructionParser = (typeof module !== 'undefined' && module.exports) ? require('./cupInstructionParser') : null;
const _saParseCupInstructions = _saCupInstructionParser ? _saCupInstructionParser.parseCupInstructions : parseCupInstructions;
const _saChartMatcher = (typeof module !== 'undefined' && module.exports) ? require('./chartMatcher') : null;
const _saMatchMeasurementsToChart = _saChartMatcher ? _saChartMatcher.matchMeasurementsToChart : matchMeasurementsToChart;
const _saGetChartConfidence = _saChartMatcher ? _saChartMatcher.getChartConfidence : getChartConfidence;
const _saChartQualityFor = _saChartMatcher ? _saChartMatcher.chartQualityFor : chartQualityFor;
const _saBoundaryAlternate = _saChartMatcher ? _saChartMatcher.boundaryAlternate : boundaryAlternate;
const _saChartForHer = _saChartMatcher ? _saChartMatcher.chartForHer : chartForHer;
const _saChartMissPhrase = _saChartMatcher ? _saChartMatcher.chartMissPhrase : chartMissPhrase;
const _saGetSisterSizes = _saFitEngine ? _saFitEngine.getSisterSizes : getSisterSizes;
const _saCalculateSize = _saFitEngine ? _saFitEngine.calculateSize : calculateSize;
// Phase 363: the usual band/cup-to-letter conversion, src/letterConsensus.js,
// which the popup loads before this file.
const _saLetterConsensus = (typeof module !== 'undefined' && module.exports) ? require('./letterConsensus') : null;
const _saLetterConsensusFor = _saLetterConsensus ? _saLetterConsensus.letterConsensusFor : letterConsensusFor;
// Phase 509: the bust reader, src/bustReader.js (over src/bodySizing.js), which the popup loads after this file;
// read at call time there (_saReadBustChart()).
const _saBustReader = (typeof module !== 'undefined' && module.exports) ? require('./bustReader') : null;
const _saLetterConsensusFamilies = _saLetterConsensus ? _saLetterConsensus.LETTER_CONSENSUS_FAMILIES : LETTER_CONSENSUS_FAMILIES;

/**
 * Shifts a cup index by a cupShift value from styleModifiers.json.
 * Bra cup sizing has no half-letters, so a "half cup" shift (-0.5; no
 * style carries one today) would be a full one-letter nudge in that
 * direction, rather than rounded away to nothing.
 *
 * AUDITED Phase 86 (item 3b), third instance of the clamp-and-discard
 * pattern, NOT fixed because it is not reachable. It clamps at both ends
 * of CUP_LETTERS and throws the fact away, exactly as calculateCupSize()
 * did. It is inert today only because every cupShift in
 * styleModifiers.json is 0, which styleAdjustment.test.js already pins
 * with an explicit tripwire. The day a non-zero shift is added under
 * STYLE_CUP_SHIFT_AUDIT.md this becomes live and needs the same
 * treatment the cup ceiling just got.
 */
function applyCupShift(cupIndex, cupShift) {
  if (!cupShift) return cupIndex;
  const step = Math.sign(cupShift) * Math.ceil(Math.abs(cupShift));
  return Math.max(0, Math.min(cupIndex + step, _saCupLetters.length - 1));
}

/**
 * The sentence describing a listing's own band claim.
 *
 * Phase 86, found by the item 3b audit and the SECOND live instance of
 * the same pattern: applyBandShift() clamps at the ends of VALID_BANDS,
 * and both call sites then stated unconditionally that the claim "was
 * applied". For a shopper already at band 28 whose listing says it runs
 * small in the band, the shift is clamped away and nothing happens, and
 * the app said it had happened anyway. A clamp that discards itself, and
 * copy that asserts the discarded thing, which is exactly the shape of
 * the cup-ceiling bug in a different place.
 *
 * @param {{matchedText:string}} bandAdjustment
 * @param {boolean} applied - did the band actually move?
 * @returns {string}
 */
function bandClaimNote(bandAdjustment, applied) {
  const claim = ` This listing's own description says "${bandAdjustment.matchedText},"`;
  return applied
    ? `${claim} so that specific band claim was applied.`
    // Phase 433: in her words, not "the range we size".
    : `${claim} but your band is already at the edge of the bands Measured Size sizes, so that claim couldn't be applied here.`;
}

/**
 * Shifts a band index by a real number of band steps (VALID_BANDS is
 * an ordered array, same invariant applyCupShift relies on for cups).
 * Used for an explicit, product-specific band claim found in a
 * listing's own copy (fitInstructionParser.js's parseBandAdjustment())
 * — a real signal independent of styleModifiers.json's per-style
 * rules, since a "runs small in the band" claim isn't specific to any
 * one cut.
 */
function applyBandShift(bandIndex, steps) {
  if (!steps) return bandIndex;
  return Math.max(0, Math.min(bandIndex + steps, _saValidBands.length - 1));
}

/**
 * Phase 382 (S1, S2, S3, S5): her size after the listing's own band and cup
 * claims and the style's cup shift, and what actually moved. A claim clamped
 * at a ladder's end moves nothing, and is then neither reported as applied nor
 * allowed to withhold the top tier (S2, S3). Below band 28 a band claim moves
 * her own band in decideAnswer.js (belowFloorClaimSize()), not the 28, so it
 * counts as applied whatever the 28 did.
 *
 * @param {object} baseSize - {band, cup, label, belowBandFloor?}
 * @param {{direction:number, magnitude:number}|null} bandAdjustment
 * @param {{direction:number, magnitude:number}|null} cupAdjustment
 * @param {number} styleCupShift - the style's own cup shift (0 for every style since Phase 57)
 * @returns {{band:number, cup:string, label:string, bandApplied:boolean, cupSteps:number, cupClaimApplied:boolean, bandSteps:number}}
 */
function listingClaimSize(baseSize, bandAdjustment, cupAdjustment, styleCupShift) {
  const cupIndex = _saCupLetters.indexOf(baseSize.cup);
  const cupShift = cupAdjustment ? cupAdjustment.direction * cupAdjustment.magnitude : styleCupShift;
  const shiftedIndex = applyCupShift(cupIndex, cupShift);
  const bandSteps = bandAdjustment ? bandAdjustment.direction * bandAdjustment.magnitude : 0;
  const band = bandSteps ? _saValidBands[applyBandShift(_saValidBands.indexOf(baseSize.band), bandSteps)] : baseSize.band;
  const cup = _saCupLetters[shiftedIndex];
  const cupSteps = shiftedIndex - cupIndex;
  return {
    band,
    cup,
    label: `${band}${cup}`,
    bandApplied: !!bandSteps && (band !== baseSize.band || !!baseSize.belowBandFloor),
    cupSteps,
    cupClaimApplied: !!cupAdjustment && cupSteps !== 0,
    bandSteps,
  };
}

/**
 * This phase's Fix 1: turns fitInstructionParser.js's conditional/vague
 * classifications into one appendable sentence for the explanation —
 * both are deliberately note-only (never auto-applied), so this is the
 * ONLY place their text reaches the recommendation at all. A listing
 * can carry both at once (e.g. "runs small" AND "if between sizes,
 * size up"); both are worth surfacing, so neither takes priority over
 * the other here — they're just two independent notes appended in a
 * stable order.
 *
 * Phase 58: the cup side's note-only tiers arrive here too, through the
 * same door and with the same rule. cupInstructions.appearance is one of
 * them on purpose: an "adds up to 2 cup sizes" claim is a real fact this
 * listing states and worth showing, and it is the one claim that must
 * never reach a size. Surfacing it as a note is what lets it be both.
 *
 * @param {{conditional:{note:string}|null, vague:{note:string}|null}|null} fitInstructions
 * @param {{conditional:{note:string}|null, vague:{note:string}|null, appearance:{note:string}|null}|null} [cupInstructions]
 * @returns {string} '' when none is present
 */
function composeFitInstructionNote(fitInstructions, cupInstructions) {
  const parts = [];
  if (fitInstructions) parts.push(fitInstructions.conditional, fitInstructions.vague);
  if (cupInstructions) parts.push(cupInstructions.conditional, cupInstructions.vague, cupInstructions.appearance);
  const notes = parts.filter(Boolean).map((n) => n.note);
  return notes.length ? ` ${notes.join(' ')}` : '';
}

function _saCapitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function _saJoinList(items) {
  if (items.length <= 1) return items[0] || '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * This phase's Fix 1: the OTHER real, simultaneously-true facts
 * styleClassifier.js resolved about this same garment, on axes that
 * don't compete with the primary style (see its own header comment).
 * "Wicked Unlined Lace Balconette Bra" is a balconette AND unlined;
 * before this phase the two fought for a single winner and one of them
 * was silently thrown away. Now the losing-axis facts are reported
 * rather than discarded.
 *
 * Deliberately NOT summed into the cup shift. Each cupShift in
 * styleModifiers.json was researched as a standalone advisory against
 * an otherwise-ordinary bra, not as one additive component of a
 * compound adjustment, so stacking them would fabricate a number
 * nothing in this project's data supports. Every cupShift is 0 today
 * (Phase 57), so summing would also change nothing. Naming the
 * attributes is the part that carries actual information.
 *
 * @param {Array<{axis:string, styleKey:string, label:string}>|null|undefined} styleAttributes
 * @param {object} styleModifiers - parsed styleModifiers.json
 * @param {boolean} hasPrimaryStyle - whether a primary style rule was found at all
 * @returns {string} '' when there are no secondary attributes
 */
function composeStyleAttributeNote(styleAttributes, styleModifiers, hasPrimaryStyle) {
  if (!Array.isArray(styleAttributes) || !styleAttributes.length) return '';
  const labelled = styleAttributes.filter((attribute) => attribute && attribute.label);
  if (!labelled.length) return '';
  const list = _saJoinList(labelled.map((attribute) => attribute.label));

  if (!hasPrimaryStyle) {
    return `${_saCapitalize(list)}. Those are real features of this listing, but none of them names a cut, so there's no cut-based adjustment to apply.`;
  }

  const shifting = labelled.filter((attribute) => {
    const attributeRule = styleModifiers && styleModifiers[attribute.styleKey];
    return !!attributeRule && typeof attributeRule.cupShift === 'number' && attributeRule.cupShift !== 0;
  });
  if (shifting.length) {
    const shiftingList = _saJoinList(shifting.map((attribute) => attribute.label));
    return `${_saCapitalize(list)}. ${_saCapitalize(shiftingList)} can affect cup fit too, but only one style adjustment is applied here, never several stacked on top of each other.`;
  }
  return `${_saCapitalize(list)}. Those describe how this bra is built rather than how it is cut, so they don't change the recommended size on their own.`;
}

/**
 * Phase 223: the note of an attribute whose rule says it stays in the
 * always-visible "why" line even when another style took the primary slot.
 *
 * Only mastectomy declares `keepNoteInHeadline`. Phase 222 gave a mastectomy
 * bra sold in letter sizes the primary style `listingLetterSized`, which is
 * right for the size, and its certified-fitter note went with it into the
 * attribute list. That note is medical guidance, not a styling caution, and
 * showing a letter size does not make it less true, so it is carried to the
 * copy layer (badgeCopy.js has no access to styleModifiers.json) beside the
 * letter-size answer rather than instead of it.
 *
 * @returns {string|null} null when no attribute keeps its note
 */
function headlineStyleNoteFor(styleAttributes, styleModifiers, primaryStyleKey) {
  if (!Array.isArray(styleAttributes)) return null;
  const kept = styleAttributes.find((attribute) => {
    if (!attribute || attribute.styleKey === primaryStyleKey) return false;
    const attributeRule = styleModifiers && styleModifiers[attribute.styleKey];
    return !!attributeRule && attributeRule.keepNoteInHeadline === true && !!attributeRule.note;
  });
  return kept ? styleModifiers[kept.styleKey].note : null;
}

/** Phase 223: headlineStyleNoteFor()'s note on a result's matchDetail, when there is one. */
function withHeadlineStyleNote(result, headlineStyleNote) {
  if (headlineStyleNote && result && result.confidenceFactors && result.confidenceFactors.matchDetail) {
    result.confidenceFactors.matchDetail.headlineStyleNote = headlineStyleNote;
  }
  return result;
}

/**
 * Re-expresses a cup index as if it belonged to a different
 * (reference) band, using the same invariant fitEngine.getSisterSizes
 * already relies on: cupIndex + bandIndex stays constant across
 * sister sizes. This is how a bralette's S/M/L table stays
 * mathematically consistent with the rest of the app instead of using
 * an unrelated conversion scheme.
 */
// AUDITED Phase 86 (item 3b), fourth instance, NOT fixed because it has no
// live caller. Same clamp-and-discard shape. It is exported and tested but
// nothing in src/ calls it since the bralette path moved to
// lookupFlatSizeTable(). Left in place as a generic primitive, flagged here so
// that whoever wires it up next knows it needs the same surfacing first.
function normalizeCupToBand(band, cupIndex, referenceBand) {
  const bandIndex = _saValidBands.indexOf(band);
  const refIndex = _saValidBands.indexOf(referenceBand);
  const normalized = cupIndex + (bandIndex - refIndex);
  return Math.max(0, Math.min(normalized, _saCupLetters.length - 1));
}

/**
 * Exact {band}{cup} lookup against a flat alpha-size table — the shape
 * shared by both a live-scraped chart (src/sizeDataExtractor.js) and
 * styleModifiers.json's static bralette fallback, so "prefer the live
 * chart, else fall back to static" is a one-line branch at the call
 * site rather than two parallel lookup mechanisms.
 *
 * A real published chart doesn't cover every band (e.g. Victoria
 * Secret's bralette chart stops at 30-42) — for a band outside
 * table.bandRange, this clamps to the nearest documented band (cup
 * letter unchanged), mirroring brandFormula.js's existing
 * clampBandToRange precedent rather than inventing a new sister-size-
 * preserving clamp rule with no precedent in this codebase.
 *
 * Phase 20 Fix 1 (real bug, live-confirmed on a real Old Navy "Lace-
 * Trim Cotton Triangle Bralette"): styleModifiers.json's static
 * bralette table is Victoria's Secret's OWN real chart, stored verbatim
 * (per its own _comment) — including cells that are genuinely
 * COMPOUND, human-readable reference text, not a single selectable
 * size (e.g. "32DD": "S-DD, Curvy XS", meaning "check S-DD or the
 * Curvy line's XS depending on fit"). This table is used as the
 * generic fallback for ANY retailer's bralette when no live per-
 * listing chart was found — on the real Old Navy product, no listing
 * chart existed for that specific item, so this static (VS-specific)
 * table's raw compound cell was rendered verbatim as the confident
 * headline size. That's a data-integrity failure, not a formatting
 * one: this function's whole contract is "a single, real, selectable
 * size," and a comma-joined compound cell can never satisfy that,
 * regardless of which table it came from. A compound cell is now
 * treated exactly like "not in this table at all" for lookup purposes
 * — `malformed:true` lets the caller degrade honestly (see
 * getAdjustedSize()'s usesOwnSizingTable branch) instead of fabricating
 * a confident single answer out of reference text meant for a human to
 * read and choose from.
 *
 * @param {number} band
 * @param {string} cup
 * @param {{flat:{[key:string]:string|null}, bandRange:[number,number]}} table
 * @returns {{label:string|null, clampedBand:number|null, malformed:boolean}}
 */
function lookupFlatSizeTable(band, cup, table) {
  const [min, max] = table.bandRange;
  const clampedBand = band < min ? min : (band > max ? max : null);
  const lookupBand = clampedBand || band;
  const rawLabel = table.flat[`${lookupBand}${cup}`];
  const malformed = typeof rawLabel === 'string' && rawLabel.includes(',');
  const label = malformed ? null : rawLabel;
  return { label: label == null ? null : label, clampedBand, malformed };
}

/**
 * Phase 61: the REVERSE of lookupFlatSizeTable()'s usual job. That
 * function answers "what alpha size does this table say for a band/cup
 * a STYLE told us to look up" (a style genuinely classified as using
 * its own table, e.g. bralette). This answers a different question: a
 * style that was NOT classified that way still calculated a real
 * band/cup size, but the live listing's own selector only offers this
 * retailer's alpha sizes (confirmed on ThirdLove's real wireless-
 * construction bras, which are sized band/cup by the fit engine but
 * sold only in S/M/L-style options) — is it honest to translate that
 * calculated band/cup into this retailer's alpha vocabulary so
 * availability can still be checked against what's actually offered?
 *
 * Only ever answers for a cup letter brands.json's own
 * `reverseProjectionVerifiedCups` explicitly lists for this table —
 * live-verified against ThirdLove's real PDP "Precise Size™ Conversion"
 * widget (a second, separate ThirdLove-published source, distinct from
 * the chart this table itself was built from): A/B/C cups matched
 * exactly, but D and fuller cups route through ThirdLove's own separate
 * +/++ ladders this table never captured, and disagreed outright (see
 * that field's own comment in brands.json for the live evidence). A
 * table with no such field at all (every brand except the one this was
 * verified for) answers null for every cup, same as before this
 * function existed — this is opt-in per verified cup letter, never a
 * default capability of having an alpha table at all.
 *
 * Phase 301: EXCEPT a table that carries a `measurement_rule`, which has no
 * cells and so nothing for a cup gate to gate. It answers from the shopper's
 * own measurements through lookupMeasurementAlphaRule() below, or not at
 * all; band and cup are not consulted.
 *
 * @param {number} band
 * @param {string} cup
 * @param {{flat?:object, bandRange?:[number,number], reverseProjectionVerifiedCups?:string[], measurement_rule?:object}|null} table
 * @param {{underbust:number, bust:number}|null} [measurements] - read only by a measurement_rule table
 * @returns {string|null}
 */
function projectVerifiedAlphaLabel(band, cup, table, measurements) {
  if (activeMeasurementRule(table)) {
    const hit = lookupMeasurementAlphaRule(measurements, activeMeasurementRule(table));
    return hit ? hit.label : null;
  }
  if (!table || !Array.isArray(table.reverseProjectionVerifiedCups)) return null;
  if (!table.reverseProjectionVerifiedCups.includes(cup)) return null;
  const result = lookupFlatSizeTable(band, cup, table);
  return result.label;
}

/**
 * Phase 366, Part 5: the measurement rule a brand's letter table answers by,
 * or null.
 *
 * A letter chart is a translation, Dan's rule of 2026-09-27, and is fed
 * Measured's own size, or her measurements where the chart itself is keyed by
 * measurements (Bluebella's underbust rows). A rule that replays a brand's own
 * band method keys the chart to a band rule that no longer sets the size once
 * that method is kept on record only (Phase 361). Such a table declares
 * `measurement_rule_record_only: true`: the rule stays in the file as the
 * record of what the brand's calculator says, and the table answers from its
 * `flat` cells, keyed by Measured's own size, like every other letter table.
 * Pepper is the one table that does.
 *
 * @param {object|null} table - an entry's alpha_size_table
 * @returns {object|null}
 */
function activeMeasurementRule(table) {
  if (!table || !table.measurement_rule || typeof table.measurement_rule !== 'object') return null;
  if (table.measurement_rule_record_only === true) return null;
  if (table.measurement_rule_record_only !== undefined) {
    throw new Error(`alpha_size_table declares measurement_rule_record_only as ${JSON.stringify(table.measurement_rule_record_only)}, which is not true`);
  }
  return table.measurement_rule;
}

/**
 * Phase 366, Part 5: does this letter table declare that the brand's own
 * letter listings open it (`opened_by_its_letter_listings: true`)? Read
 * strictly: any other value throws.
 *
 * @param {object|null} table
 * @returns {boolean}
 */
function openedByLetterListings(table) {
  if (!table || table.opened_by_its_letter_listings === undefined) return false;
  if (table.opened_by_its_letter_listings === true) return true;
  throw new Error(`alpha_size_table declares opened_by_its_letter_listings as ${JSON.stringify(table.opened_by_its_letter_listings)}, which is not true`);
}

/**
 * PHASE 355: letter sizes that each cover a band and a range of cups.
 *
 * Many brands sell a letter size crossed with a cup range: ThirdLove's
 * Precise Sizes ("MD+" is 34D to 34DD, and 32DD½), Nike's "M (C-E)", CUUP's
 * "SD-E". A brand's own record of that is brands.json `cup_group_sizes`:
 * `sizes` keyed by the label as the listing prints it, each a list of
 * `{band, cups}` in this project's letters. Kept apart from alpha_size_table,
 * whose cells name one letter per band and cup and whose gates (Phase 61's
 * reverseProjectionVerifiedCups) stay exactly as they are.
 *
 * Every cell the record's sizes cover, "34D" -> "MD+". A cell two sizes both
 * claim is not an answer, and is listed in `doubled` rather than picked.
 *
 * PHASE 457 (the readers phase, item 2): unless the record says which cups
 * each of its sizes is made for (`label_cups`, from the brand's own chart:
 * Araks's Bralette Sizing Guide prints its plain letters under "A - C Cups"
 * and names each fit for its cup, "Small D", "Small DD"). Then a cell two
 * sizes claim is answered by the one made for that cell's cup, where exactly
 * one is: the brand's chart names both, and the listing's own words ("SM
 * DD-CUP") say which one is made for her cup, so the other is a size its words
 * exclude (Dan's rule, Phase 426). Otherwise it stays doubled. Read strictly:
 * `label_cups` is an object of cup-letter lists, or it is refused.
 *
 * @param {{sizes?:object, label_cups?:object}|null} table - an entry's cup_group_sizes
 * @returns {{cells:{[cell:string]:string}, doubled:string[], byCup?:string[]}}
 */
function cupGroupCells(table) {
  const claims = {};
  const sizes = (table && table.sizes) || {};
  const labelCups = table && table.label_cups;
  if (labelCups !== undefined && (!labelCups || typeof labelCups !== 'object' || Array.isArray(labelCups)
    || Object.values(labelCups).some((cups) => !Array.isArray(cups) || cups.some((c) => typeof c !== 'string')))) {
    throw new Error(`cup_group_sizes declares label_cups as ${JSON.stringify(labelCups)}, which is not an object of cup-letter lists`);
  }
  Object.keys(sizes).filter((label) => !label.startsWith('_')).forEach((label) => {
    (sizes[label] || []).forEach((row) => {
      (row.cups || []).forEach((cup) => {
        const cell = `${row.band}${cup}`;
        const list = (claims[cell] = claims[cell] || []);
        if (!list.includes(label)) list.push(label);
      });
    });
  });
  const cells = {};
  const doubled = [];
  const byCup = [];
  const alsoUnder = {};
  Object.keys(claims).forEach((cell) => {
    const labels = claims[cell];
    if (labels.length === 1) { cells[cell] = labels[0]; return; }
    const cup = (/^\d+([A-Z]+)$/.exec(cell) || [])[1];
    const madeForIt = labelCups ? labels.filter((label) => (labelCups[label] || []).includes(cup)) : [];
    if (madeForIt.length === 1) {
      cells[cell] = madeForIt[0];
      byCup.push(cell);
      alsoUnder[cell] = labels.filter((label) => label !== madeForIt[0]);
      return;
    }
    doubled.push(cell);
  });
  return labelCups ? { cells, doubled, byCup, alsoUnder } : { cells, doubled };
}

/**
 * PHASE 355: the letter size a brand's cup_group_sizes gives this band and
 * cup, in the form the listing's reader reports it (the brand's own
 * `canonical` spelling applied, so ThirdLove's "SM" is looked for as "S", as
 * sizeDataExtractor.js parseAlphaSizeToken() reads it). Null when no size
 * covers the cell, or two do. No band is clamped and no neighbour is
 * borrowed: a cell the brand's record does not name has no answer here.
 *
 * PHASE 457: and where the record's guide puts the cell under two of its
 * sizes (cupGroupCells()'s `alsoUnder`), the one made for her cup answers,
 * unless the listing has it out of stock and has the other in stock: then the
 * other, the brand's guide naming it for her size too (`madeForCupNotInStock`
 * says so). The listing's letters in stock decide a cell its sources split
 * on, as the usual letter's do (Phase 373).
 *
 * @param {number} band
 * @param {string} cup - this project's letter
 * @param {{table:object, canonical?:object}|null} listing - cupGroupSizesForListing()'s result
 * @param {string[]|null} [inStockLabels] - Phase 457: the listing's letters in stock, as read
 * @returns {{label:string, printedLabel:string, cell:string, madeForCupNotInStock?:string}|null}
 */
function lookupCupGroupSize(band, cup, listing, inStockLabels) {
  if (!listing || !listing.table || band == null || !cup) return null;
  const cell = `${band}${cup}`;
  const read = cupGroupCells(listing.table);
  let printedLabel = read.cells[cell];
  if (!printedLabel) return null;
  const canonical = listing.canonical || {};
  const asRead = (printed) => String(canonical[printed] || printed).trim().toUpperCase();
  let madeForCup = null;
  if (read.alsoUnder && read.alsoUnder[cell] && Array.isArray(inStockLabels)) {
    const inStock = new Set(inStockLabels.map((l) => String(l || '').trim().toUpperCase()));
    const others = read.alsoUnder[cell].filter((p) => inStock.has(asRead(p)));
    if (!inStock.has(asRead(printedLabel)) && others.length === 1) {
      madeForCup = canonical[printedLabel] || printedLabel;
      printedLabel = others[0];
    }
  }
  return { label: canonical[printedLabel] || printedLabel, printedLabel, cell, ...(madeForCup ? { madeForCupNotInStock: madeForCup } : {}) };
}

/**
 * Phase 364, Part 4: a cup-group record as the listed sizes Phase 364's Part 3
 * reads ({label: [{band, cup}]}, this project's letters, labels as the listing
 * reads them), so a sold-out cup-group size (Nike's "M (C-E)") offers the one
 * in stock holding her nearest size, by the band/cup substitution rules
 * (src/alphaSizeAvailability.js findAvailableListedSize()).
 *
 * @param {{table:object, canonical?:object}} listing - cupGroupSizesForListing()'s result
 * @returns {{[label:string]: Array<{band:number, cup:string}>}}
 */
function cupGroupListedSizes(listing) {
  const out = {};
  if (!listing || !listing.table) return out;
  const canonical = listing.canonical || {};
  // Phase 457: a record declaring its sizes' cups (Araks's guide) lists every
  // size its guide puts under each, a size two claim under both, so the one in
  // stock nearest her is found among all of them (32DD is under MD D-CUP too).
  if (listing.table.label_cups) {
    const sizes = listing.table.sizes || {};
    Object.keys(sizes).filter((l) => !l.startsWith('_')).forEach((printed) => {
      const label = canonical[printed] || printed;
      (sizes[printed] || []).forEach((row) => (row.cups || []).forEach((cup) => (out[label] = out[label] || []).push({ band: Number(row.band), cup })));
    });
    return out;
  }
  const { cells } = cupGroupCells(listing.table);
  Object.keys(cells).forEach((cell) => {
    const m = /^(\d+)([A-Z]+)$/.exec(cell);
    if (!m) return;
    const label = canonical[cells[cell]] || cells[cell];
    (out[label] = out[label] || []).push({ band: Number(m[1]), cup: m[2] });
  });
  return out;
}

// A size in the ordinary letter family, which a plain letter-sized listing
// sells too. The same family styleClassifier.js _scIsLetterSize() reads, less
// its pairs and one-size labels, which no cup-group record prints.
//
// Phase 362: read by src/sizeLabelReader.js: an abbreviated letter of this
// family, or SM, MD or LG, with no modifier and nothing around it.
const _saLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
const _saReadSizeLabel = _saLabelReader ? _saLabelReader.readSizeLabel : readSizeLabel;
const _saPlainLetterFamilyRe = /^(XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[0-9]X|[0-9]XL)$/;
function _saIsPlainLetterSize(label) {
  const read = _saReadSizeLabel(label);
  if (read.system !== 'letter' || read.letterModifier || read.noise.length || read.also) return false;
  if (read.letterSpelling === 'abbreviation') return _saPlainLetterFamilyRe.test(read.letter);
  return read.letterSpelling === 'short' && ['SM', 'MD', 'LG'].includes(read.text);
}

/**
 * PHASE 355: does this listing sell the brand's cup-group sizes? Only then is
 * the record read for it. A listing offering at least one label that ONLY the
 * record defines ("MD+", "M (C-E)") sells them; a plain XS to XL listing of
 * the same brand does not, and its "M" is not the record's "M (C-E)" or even,
 * necessarily, its plain "MD" (Nike's plain and cup-grouped charts put 34D in
 * different letters).
 *
 * @param {string[]} offeredLabels - the listing's own letter options (alphaGrid.offeredLabels)
 * @param {{sizes?:object}|null} table - an entry's cup_group_sizes
 * @returns {boolean}
 */
function listingSellsCupGroupSizes(offeredLabels, table) {
  const sizes = table && table.sizes;
  if (!sizes) return false;
  const own = new Set(Object.keys(sizes)
    .filter((label) => !label.startsWith('_') && !_saIsPlainLetterSize(label.trim()))
    .map((label) => label.trim().toUpperCase()));
  return (offeredLabels || []).some((label) => own.has(String(label || '').trim().toUpperCase()));
}

/**
 * PHASE 355: the brand's cup-group record, for this listing, or null. `held`
 * says the record is read (the listing's sizes and their stock) but not yet
 * used to size anyone, which popup.js honours by not handing it to
 * getAdjustedSize(). ThirdLove's was held until Phase 357, when Dan chose this
 * project's own size as the input to look up in it; no record is held now.
 *
 * PHASE 357: `onListingPage` says the record was read from a tool the brand
 * shows on the listing itself (ThirdLove's Precise Size Conversion widget, on
 * every wireless listing), declared by `shown_on_listing_page: true`. The copy
 * then says so, instead of "rather than from this listing's page", which is
 * right for a chart on a separate page (Nike's) and wrong for ThirdLove's.
 * Read strictly: anything but a boolean is refused, as every declaration is.
 *
 * @param {object|null} brandEntry - a brands.json entry
 * @param {{offeredLabels?:string[]}|null} alphaGrid - the listing's letter selector
 * @returns {{table:object, canonical:object, held:boolean, onListingPage:boolean}|null}
 */
function cupGroupSizesForListing(brandEntry, alphaGrid) {
  const table = brandEntry && brandEntry.cup_group_sizes;
  if (!table || !table.sizes) return null;
  if (!listingSellsCupGroupSizes(alphaGrid && alphaGrid.offeredLabels, table)) return null;
  const aliases = brandEntry.size_label_aliases;
  const shown = table.shown_on_listing_page;
  if (shown !== undefined && typeof shown !== 'boolean') {
    throw new Error(`cup_group_sizes declares shown_on_listing_page as ${JSON.stringify(shown)}, which is neither true nor false`);
  }
  return { table, canonical: (aliases && aliases.canonical) || {}, held: !!table.held, onListingPage: shown === true };
}

/**
 * PHASE 435 (Dan's decision, 2026-10-17, option A): does this cup-group record
 * declare itself the brand's own conversion for its band/cup-named bras sold
 * in letters (`answers_band_cup_named_bras: true`)? ThirdLove's does: its
 * Precise Size Conversion widget answers every band and cup it offers, so such
 * a bra is answered from the record on every letter listing of the brand,
 * plain (XS to 3X) or Precise Size, and not only for the cups its letter
 * table's projection was verified for (Phase 61's A to C, 7.1.4). Read
 * strictly: anything but true is refused, as every declaration is.
 *
 * @param {{answers_band_cup_named_bras?:boolean}|null} table - an entry's cup_group_sizes
 * @returns {boolean}
 */
function cupGroupAnswersBandCupNamedBras(table) {
  if (!table || table.answers_band_cup_named_bras === undefined) return false;
  if (table.answers_band_cup_named_bras === true) return true;
  throw new Error(`cup_group_sizes declares answers_band_cup_named_bras as ${JSON.stringify(table.answers_band_cup_named_bras)}, which is not true`);
}

/**
 * PHASE 435: the brand's cup-group record for a band/cup-named bra sold in
 * letters (a style the letter path asks as `listingLetterSized`, or a band/cup
 * style 423.2 asks that way), on any letter listing of the brand, plain or
 * cup-grouped, where the record declares it (cupGroupAnswersBandCupNamedBras()).
 * Else what cupGroupSizesForListing() gives: the record only where the listing
 * sells its own labels. A bralette, bandeau or other style sized by its own
 * table is not a band/cup-named bra, and keeps the brand's chart for it.
 *
 * @param {object|null} brandEntry - a brands.json entry
 * @param {{offeredLabels?:string[]}|null} alphaGrid - the listing's letter selector
 * @param {object|null} styleRule - the style's styleModifiers.json rule
 * @returns {{table:object, canonical:object, held:boolean, onListingPage:boolean}|null}
 */
function cupGroupSizesForBra(brandEntry, alphaGrid, styleRule) {
  const table = brandEntry && brandEntry.cup_group_sizes;
  // `answersThisBra`: the record answers this bra, so a refusal names the closest from it, not from the brand's
  // letter table (closestLetterBeyondSources()); a bralette keeps its own chart's.
  const bandCupNamed = !!(styleRule && (!styleRule.usesOwnSizingTable || styleRule.publishedTableOnlyForVerifiedCups));
  const answersThisBra = !!(table && table.sizes && bandCupNamed && cupGroupAnswersBandCupNamedBras(table));
  const listing = cupGroupSizesForListing(brandEntry, alphaGrid);
  if (listing) return answersThisBra ? { ...listing, answersThisBra } : listing;
  if (!answersThisBra) return null;
  if (!alphaGrid || !((alphaGrid.offeredLabels || alphaGrid.availableLabels) || []).length) return null;
  const aliases = brandEntry.size_label_aliases;
  // Not on this listing's page: the widget is on the listings selling its sizes, not the plain ones.
  return { table, canonical: (aliases && aliases.canonical) || {}, held: !!table.held, onListingPage: false, answersThisBra };
}

/**
 * PHASE 355: would the brand's letter table answer this cell by the route
 * getAdjustedSize() already takes? A cup-group record answers only where it
 * would not, so no size the letter table gives today moves.
 */
function _saBrandLetterTableAnswers(baseSize, rule, brandTable, measurements) {
  if (!brandTable) return false;
  if (activeMeasurementRule(brandTable)) return true;
  // Phase 425: a table its letter listings open answers this style as any other (Phase 366).
  if (rule && rule.publishedTableOnlyForVerifiedCups && !openedByLetterListings(brandTable)) {
    return !!projectVerifiedAlphaLabel(baseSize.band, baseSize.cup, brandTable, measurements);
  }
  return !!(brandTable.flat && lookupFlatSizeTable(baseSize.band, baseSize.cup, brandTable).label);
}

/**
 * Phase 301: a brand's letter chart that is keyed by its OWN band/cup labels,
 * answered from the shopper's measurements through the brand's own size
 * calculator, never from this project's band/cup.
 *
 * Pepper is the case (brands.json pepper.alpha_size_table). Its chart says
 * 38AA/38A/38B is an L, but a Pepper 38B is not this project's 38B: Pepper's
 * band runs about four inches over the underbust, so the shopper this project
 * calls 38B (36.5"/39.5") is a 40A on Pepper's own calculator, an XL. Looking
 * a computed band/cup up in that chart lands one letter off (the step 8
 * failure, BRAND_RESEARCH_PASS_PROTOCOL.md). A table keyed by THIS project's
 * band/cup cannot fix it either: the two rules round an x.5 underbust in
 * opposite directions (fitEngine takes 32.5 up to band 34, Pepper takes it
 * down to 32), so every such cell splits one body in four on a half-inch grid.
 * The only faithful key is the measurements themselves.
 *
 * So this replays the brand's calculator exactly: the underbust rounded the
 * brand's way (a fraction over one half up, anything else down) into the
 * brand's band, the bust into the brand's bucket, the cup read off the pair,
 * and the letter off the chart row for that band. Where the brand's own
 * calculator refuses the body (no bucket, or a cup it does not make), this
 * refuses too, so nothing is answered that the brand itself would not answer.
 *
 * @param {{underbust:number, bust:number}|null} measurements - inches
 * @param {{underbust_buckets:{min:number,max:number,band:number}[], bust_buckets:{min:number,max:number,bucket:number}[], cup_by_bust_bucket:object, letter_by_band:object}|null} rule
 * @returns {{label:string, brandSize:string}|null}
 */
function lookupMeasurementAlphaRule(measurements, rule) {
  if (!rule || !measurements) return null;
  // Phase 332: a chart keyed by the underbust alone (Bluebella's).
  if (Array.isArray(rule.underbust_rows)) {
    const read = readUnderbustLetterRows(measurements, rule);
    return read && read.label ? { label: read.label, underbustRow: read.row, underbust: read.underbust } : null;
  }
  // Phase 370: a chart keyed by underbust AND bust, one letter per cell
  // (Gymshark's).
  if (rule.grid) {
    const read = readMeasurementGrid(measurements, rule);
    return read && read.label ? { label: read.label, gridCell: read.cell, underbust: read.underbust, bust: read.bust } : null;
  }
  const underbust = Number(measurements.underbust);
  const bust = Number(measurements.bust);
  if (!Number.isFinite(underbust) || !Number.isFinite(bust)) return null;
  const fraction = underbust % 1;
  const rounded = fraction > 0.5 ? underbust - fraction + 1 : underbust - fraction;
  const bandHit = rule.underbust_buckets.find((b) => rounded >= b.min && rounded <= b.max);
  const bustHit = rule.bust_buckets.find((b) => bust >= b.min && bust <= b.max);
  if (!bandHit || !bustHit) return null;
  const cup = (rule.cup_by_bust_bucket[bustHit.bucket] || {})[bandHit.band];
  const label = rule.letter_by_band[bandHit.band];
  if (!cup || !label) return null;
  return { label, brandSize: `${bandHit.band}${cup}` };
}

/**
 * Phase 332: a brand's letter chart keyed by the UNDERBUST ALONE, read as
 * printed. Bluebella is the case (brands.json bluebella.alpha_size_table): its
 * "SOFT CUP BRAS AND BODIES (NON-WIRED)" table maps an underbust range to a
 * letter, 26-28" XXS to 42-44" XXXL, and nothing else. Its UK and EU stores
 * print a cup column beside each row; that column is NOT read here, because
 * what a Bluebella cup letter means is Phase 181's open band-offset question.
 *
 * The table is read exactly as printed, and where it gives no one letter this
 * gives none, by the owner's decision:
 *
 *   - one row holds the underbust: that row's letter;
 *   - two rows hold it (the table prints every shared endpoint in both rows,
 *     28" in XXS and XS, 34" in S and M): 'two-rows', neither picked;
 *   - no row holds it, but it lies inside the table (30" to 32" is in no row,
 *     on all three of Bluebella's stores): 'gap';
 *   - past either end of the table: 'outside'.
 *
 * The bust is not read. Rows are compared on the underbust as saved, which is
 * on the popup's 0.01-inch grid, so no rounding is applied or needed.
 *
 * @param {{underbust:number}|null} measurements - inches
 * @param {{underbust_rows:{min:number,max:number,label:string}[]}|null} rule - rows in ascending order
 * @returns {{label:string, row:object, underbust:number}
 *   |{refused:'two-rows'|'gap'|'outside', rows:object[], underbust:number}|null}
 *   null only when there is no rule or no underbust to read
 */
function readUnderbustLetterRows(measurements, rule) {
  if (!rule || !Array.isArray(rule.underbust_rows) || !rule.underbust_rows.length || !measurements) return null;
  const underbust = Number(measurements.underbust);
  if (!Number.isFinite(underbust)) return null;
  const rows = rule.underbust_rows;
  const holding = rows.filter((row) => underbust >= row.min && underbust <= row.max);
  if (holding.length === 1) return { label: holding[0].label, row: holding[0], underbust };
  if (holding.length > 1) return { refused: 'two-rows', rows: holding, underbust };
  const below = rows.filter((row) => row.max < underbust);
  const above = rows.filter((row) => row.min > underbust);
  if (below.length && above.length) {
    return { refused: 'gap', rows: [below[below.length - 1], above[0]], underbust };
  }
  return { refused: 'outside', rows: [rows[0], rows[rows.length - 1]], underbust };
}

/**
 * Phase 370: a brand's letter chart printed as a GRID, underbust ranges down
 * the side and bust ranges across the top, one letter in each cell. Gymshark
 * is the case (brands.json gymshark.alpha_size_table): the "Sports Bra" size
 * guide every one of its sports bras opens, in centimetres, 63-67 to 93-97
 * underbust by 79-82 to 109-112 bust. It maps her MEASUREMENTS to a letter,
 * so, as with Bluebella's underbust rows (Phase 332), it is read from her
 * measurements, never from a band/cup size (Phase 301: a table keyed by this
 * project's band/cup would split bodies a measurement chart does not).
 *
 * Each axis is read the same way:
 *   - inside a printed range: that row or column;
 *   - in the gap between two printed ranges (Gymshark prints 63-67 then 68-72,
 *     and 79-82 then 84-87): only where the rule declares
 *     `between_ranges: 'halfway'`, the nearer range, the gap split halfway and
 *     its midpoint going to the larger (Dan's rule for charts printing single
 *     values, standing decision 4 of the brand-batch brief, applied to the gap
 *     between two ranges); without it, no letter, as Bluebella's gap;
 *   - past either end of the printed ranges: no letter.
 * A cell the chart leaves blank (a size it does not make for that body) gives
 * no letter. Ranges are compared in the chart's own unit (`unit`, 'cm' or
 * 'inches'); the saved measurements are inches.
 *
 * @param {{underbust:number, bust:number}|null} measurements - inches
 * @param {{unit:string, between_ranges?:string, grid:{underbust_rows:{min:number,max:number}[], bust_columns:{min:number,max:number}[], cells:(string|null)[][]}}|null} rule
 * @returns {{label:(string|null), cell:object|null, underbust:number, bust:number}|null}
 *   null only when there is no grid or no measurements to read
 */
function readMeasurementGrid(measurements, rule) {
  const grid = rule && rule.grid;
  if (!grid || !Array.isArray(grid.underbust_rows) || !Array.isArray(grid.bust_columns) || !Array.isArray(grid.cells) || !measurements) return null;
  const underbust = Number(measurements.underbust);
  const bust = Number(measurements.bust);
  if (!Number.isFinite(underbust) || !Number.isFinite(bust)) return null;
  const factor = rule.unit === 'cm' ? _saK.CM_PER_INCH : 1;
  const halfway = rule.between_ranges === 'halfway';
  const pick = (value, ranges) => {
    for (let i = 0; i < ranges.length; i += 1) {
      if (value >= ranges[i].min && value <= ranges[i].max) return { index: i, inRange: true };
      const next = ranges[i + 1];
      if (next && value > ranges[i].max && value < next.min) {
        if (!halfway) return null;
        const mid = (ranges[i].max + next.min) / 2;
        return { index: value < mid ? i : i + 1, inRange: false };
      }
    }
    return null;
  };
  const row = pick(Math.round(underbust * factor * 1e6) / 1e6, grid.underbust_rows);
  const column = pick(Math.round(bust * factor * 1e6) / 1e6, grid.bust_columns);
  if (!row || !column) return { label: null, cell: null, underbust, bust };
  const label = (grid.cells[row.index] || [])[column.index] || null;
  return {
    label,
    cell: label ? {
      unit: rule.unit === 'cm' ? 'cm' : 'inches',
      underbust: { ...grid.underbust_rows[row.index], inRange: row.inRange },
      bust: { ...grid.bust_columns[column.index], inRange: column.inRange },
    } : null,
    underbust,
    bust,
  };
}

/**
 * Phase 332: the result for a body an underbust-only letter chart gives no one
 * letter (readUnderbustLetterRows() refused it). Phase 308's chart-gap result,
 * on the letter path: no size is named, band and cup are null so nothing
 * downstream steps from them, and popup.js runs no stock check. The chart's
 * own rows are named in the sentence, so she can see what it says.
 *
 * PHASE 339, the owner's decision on Phase 332's measurement: the two states
 * this covers are not the same state, and only one of them has nothing to
 * name.
 *
 *   - 'gap' and 'outside': the chart prints no row at all for this body
 *     (Bluebella's 30-32", or past either end). There is no size to show,
 *     so none is shown. Unchanged.
 *   - 'two-rows': the chart prints this body in BOTH of two rows and says
 *     nothing about which. Both letters are the chart's own answer, not a
 *     guess, so both are named and neither is picked — `brandChartBetween`,
 *     Phase 308's own Savage X Fenty treatment ("S or M"), reused here
 *     rather than reinvented. popup.js headlines the two labels joined by
 *     " or ", labels the line "Between two sizes on their chart", and still
 *     runs no stock check and offers no nearby sizes, because
 *     `brandChartGap` is still true.
 *
 * This matters at whole inches, which is what shoppers type: on Phase 332's
 * own grid of the chart's 28" to 40", 5 of the 6 bodies that got no size got
 * it from a shared endpoint, and only 1 from the genuine gap.
 */
function underbustChartGapResult(baseSize, styleKey, source, ambiguous, refusal, detectionMeta, fitInstructionNote) {
  const brandName = ((detectionMeta && detectionMeta.brandDisplayName) || '').replace(/\s*\([^)]*\)\s*$/, '') || 'This brand';
  const inches = (n) => `${Math.round(n * 100) / 100}"`;
  const row = (r) => `${r.label} (${r.min}-${r.max}")`;
  const [first, second] = refusal.rows;
  let note;
  if (refusal.refused === 'two-rows') {
    // Phase 339: both rows are shown now, so the sentence says so. Phase 308's
    // own wording for the same shape ("Both are shown here, and neither is
    // picked for you"), rather than a second way of saying it.
    note = `Your underbust, ${inches(refusal.underbust)}, is where two rows of ${_saPossessive(brandName)} size chart meet: the chart puts it in both ${row(first)} and ${row(second)}, and says nothing about which one. Both are shown here, and neither is picked for you.`;
  } else if (refusal.refused === 'gap') {
    note = `${_saPossessive(brandName)} size chart has no size for an underbust of ${inches(refusal.underbust)}: it goes from ${row(first)} to ${row(second)}, with nothing in between, so no ${brandName} size is recommended here.`;
  } else {
    note = `${_saPossessive(brandName)} size chart has no size for an underbust of ${inches(refusal.underbust)}: its sizes run from ${first.min}" to ${second.max}", so no ${brandName} size is recommended here.`;
  }
  const twoRows = refusal.refused === 'two-rows';
  return {
    label: baseSize.label,
    band: null,
    cup: null,
    brandChartGap: true,
    // Phase 339: the chart's own two letters, for the shared-endpoint case
    // only. Null for 'gap' and 'outside', where the chart names nothing.
    brandChartBetween: twoRows ? [first.label, second.label] : null,
    explanation: `${note}${fitInstructionNote}`,
    confidence: twoRows ? "Between this brand's chart rows" : "Not on this brand's chart",
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: 0,
      matchDetail: {
        type: 'brandChartGap', styleKey, baseLabel: baseSize.label, brandDisplayName: brandName, between: null,
        underbustRows: { refused: refusal.refused, underbust: refusal.underbust, rows: refusal.rows.map((r) => ({ label: r.label, min: r.min, max: r.max })) },
        note,
      },
    },
    fitInstructionNote: fitInstructionNote.trim() || null,
  };
}

/**
 * Phase 509: the bust reader (src/bustReader.js). A brand whose own chart sizes
 * by bust (brands.json `bust_chart`: Reflex's lines, L*Space, Rhone, Terez,
 * Threads 4 Thought, Oh La La Cheri, Seven 'til Midnight, Mapale, L'AGENCE,
 * Polo Ralph Lauren) gives her letter from her bust on it, in the run of letters
 * the listing sells (its paired S/M or its single S), rated by Dan's table of
 * 2026-11-18 (ANSWERS_509.md): one row, the chart's own rating (Good Match until
 * keyed); between two sizes, Good Match at most; a near miss, Fair Match. Null
 * where the chart has nothing for this listing (one size only) or can't answer:
 * the usual letter stands, as before.
 *
 * @param {object} detectionMeta - carries brandBustChart, rawMeasurements, listingLetters
 * @returns {object|null} src/bustReader.js readBustChart()'s answer
 */
function _saReadBustChart(detectionMeta) {
  const reader = _saBustReader || (typeof readBustChart === 'function' ? { readBustChart } : null);
  if (!reader || !detectionMeta || !detectionMeta.brandBustChart) return null;
  return reader.readBustChart(detectionMeta.brandBustChart, {
    brandId: detectionMeta.brandId || 'brand',
    measurements: detectionMeta.rawMeasurements || null,
    listingLetters: detectionMeta.listingLetters || null,
  });
}

/**
 * Phase 509: the letter the brand's bust chart gives her, as a published table's
 * letter (`staticTable`, fromPublishedTable), its `bustChart` detail naming her
 * bust, the size and how it was picked, which the reason and "Why" say. Its rating:
 * Good Match ('Likely fits'), Fair Match for a near miss, and, once the chart's
 * answer keys pass, Strong Match with `gatePassed` so her letter confirmed in stock
 * is Best Match (decideAnswer.js ratedByAPassedLetterChart(), as 430.7).
 */
function bustReaderResult(read, baseSize, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote) {
  const brandName = ((detectionMeta && detectionMeta.brandDisplayName) || '').replace(/\s*\([^)]*\)\s*$/, '') || null;
  const confidence = read.rating === 'Fair Match' ? 'Uncertain, check size chart'
    : read.rating === 'Good Match' ? 'Likely fits' : 'Good match';
  const gatePassed = read.keyed === true && read.rating === 'Best Match';
  return {
    label: read.label,
    band: null,
    cup: null,
    explanation: `${rule.note} Your bust, ${read.bust}", gives ${read.label} on ${brandName ? _saPossessive(brandName) : "the brand's"} own size chart.${fitInstructionNote}`,
    confidence,
    detailQuality: detailQualityFor(ambiguous, source),
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
      matchDetail: {
        type: 'staticTable',
        styleKey,
        bucketLabel: read.label,
        fromPublishedTable: true,
        ...(gatePassed ? { gatePassed: true } : {}),
        bustChart: {
          brandDisplayName: brandName,
          bust: read.bust,
          size: read.label,
          run: read.run,
          row: read.row,
          between: read.between,
          nearMiss: read.nearMiss,
        },
      },
    },
    // The run's own letters, the only sizes it can suggest as neighbours.
    alphaSequence: read.sequence,
    fitInstructionNote: fitInstructionNote.trim() || null,
    styleAttributeNote: attributeNote || null,
  };
}

/**
 * Phase 509: her bust past the brand's bust chart by more than the near miss
 * reaches (RULEBOOK 6.3.6, 1.5 inches): refused as Bluebella's underbust chart
 * refuses past its ends (underbustChartGapResult(), 'outside'), "Not on their
 * chart", no size headlined, no stock walk; the usual letter does not stand in
 * for a brand whose own chart doesn't reach her (378 Part 3.7).
 */
function bustChartGapResult(baseSize, styleKey, source, ambiguous, read, detectionMeta, fitInstructionNote) {
  const brandName = ((detectionMeta && detectionMeta.brandDisplayName) || '').replace(/\s*\([^)]*\)\s*$/, '') || 'This brand';
  const inches = (n) => `${Math.round(n * 100) / 100}"`;
  const note = BUST_CHART_PAST_NOTE
    .replace('{brandPossessive}', _saPossessive(brandName))
    .replace('{bust}', inches(read.bust))
    .replace('{lo}', inches(read.first.min))
    .replace('{hi}', inches(read.last.max))
    .replace('{brand}', brandName);
  return {
    label: baseSize.label,
    band: null,
    cup: null,
    brandChartGap: true,
    brandChartBetween: null,
    explanation: `${note}${fitInstructionNote}`,
    confidence: "Not on this brand's chart",
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: 0,
      matchDetail: {
        type: 'brandChartGap', styleKey, baseLabel: baseSize.label, brandDisplayName: brandName, between: null,
        bustRows: { refused: 'outside', bust: read.bust, run: read.run, closest: read.closest, distance: read.distance, side: read.side, first: read.first, last: read.last },
        note,
      },
    },
    fitInstructionNote: fitInstructionNote.trim() || null,
  };
}
// Phase 509: the refusal's sentence, Phase 332's underbust sentence for her bust (approved by Dan, 2026-11-18,
// docs/archive/ANSWERS_509_WORDS.md; RULEBOOK 509.4).
const BUST_CHART_PAST_NOTE = "{brandPossessive} size chart has no size for a bust of {bust}: its sizes run from {lo} to {hi}, so no {brand} size is recommended here.";

/**
 * Phase 373, Part 1 (Dan's decision): the result for a body outside every range
 * of this listing's own chart and too far from all of them to be placed
 * (src/chartMatcher.js: no size within NEAR_MISS_TOLERANCE_INCHES). The chart's
 * closest size is named, with how far she is from it, and nothing is
 * recommended. Phase 332's "past either end" refusal (underbustChartGapResult()
 * above), for a listing's chart: `brandChartGap` so no size is headlined, no
 * stock is looked up and no nearby size is offered, and its badge, "Not on
 * their chart".
 *
 * A closest size printed as two letters ("M/L") that the listing does not sell
 * as one option is not a size (Phase 335), and is not named.
 *
 * @param {{label:(string|null), misses:Array<object>}} outside - matchMeasurementsToChart()'s outsideChart
 */
function listingChartOutsideResult(baseSize, styleKey, source, ambiguous, outside, detectionMeta, fitInstructionNote) {
  const sold = ((detectionMeta && detectionMeta.listingLetters) || []).map(String);
  const nameable = outside.label && (!String(outside.label).includes('/') || sold.includes(String(outside.label)));
  const closest = nameable ? outside.label : null;
  const phrase = closest ? _saChartMissPhrase(outside.misses) : null;
  const note = closest && phrase
    ? `This listing's own size chart has no size for your measurements, so no size is recommended here. Its closest size is ${closest}, too far to recommend: ${phrase}.`
    : "This listing's own size chart has no size for your measurements, so no size is recommended here.";
  return {
    label: baseSize.label,
    band: null,
    cup: null,
    brandChartGap: true,
    brandChartBetween: null,
    explanation: `${note}${fitInstructionNote}`,
    confidence: "Not on this brand's chart",
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 0,
      matchDetail: {
        type: 'brandChartGap', styleKey, baseLabel: baseSize.label, brandDisplayName: null, between: null,
        listingChartOutside: { closest, misses: closest ? outside.misses : [] },
        note,
      },
    },
    fitInstructionNote: fitInstructionNote.trim() || null,
  };
}

/**
 * Phase 305: the popup's measurement inputs step 0.01 inch (popup.html), and a
 * cm entry is stored rounded to 0.01 inch (popup.js), so every body a shopper
 * can save lies on a 0.01-inch grid. A calculator checked on a coarser grid was
 * checked on a sample of those bodies, not all of them.
 */
const MEASUREMENT_INPUT_STEP_INCHES = 0.01;

/**
 * Phase 305: a 32-bit FNV-1a over the parts of a measurement_rule that decide
 * an answer, so a verification record names the exact rule it verified. Any
 * edit to a bucket, a cup or a letter changes it, and the rule then has to be
 * verified again before its answers earn anything.
 *
 * @param {object} rule - a measurement_rule
 * @returns {number}
 */
function measurementRuleFingerprint(rule) {
  const text = JSON.stringify([rule.underbust_buckets, rule.bust_buckets, rule.cup_by_bust_bucket, rule.letter_by_band]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Phase 305, the owner's decision: the top tier covers a brand's own size
 * calculator as well as its printed chart, but only a calculator whose
 * transcription has been checked against the live calculator on EVERY body a
 * shopper can reach in its answering range, and matched on all of them. A
 * spot check, a sample, or a grid coarser than what a shopper can type does not
 * qualify, however many bodies it ran.
 *
 * Read from the rule's own `exhaustive_live_verification` record, and every
 * claim in that record is checked against the rule rather than trusted:
 *
 *   - no disagreement at all, and answered plus refused adds up to the bodies;
 *   - measured in the rule's own unit, in inches, on a grid no coarser than the
 *     popup's input step, so no reachable body falls between two checked ones;
 *   - the body count is the whole grid the record names, not part of it;
 *   - that grid covers every body the rule can answer: its underbust range runs
 *     at least half an inch past the rule's first and last band buckets (the
 *     rule rounds the underbust to a whole inch first), and its bust range
 *     covers every bust bucket;
 *   - it names this rule: its fingerprint is this rule's, so a rule edited
 *     after it was verified has to be verified again.
 *
 * Nothing here is Pepper's. Any brand whose calculator is transcribed as a
 * measurement_rule and verified this way qualifies with no code change.
 *
 * @param {object|null} rule - a measurement_rule
 * @returns {boolean}
 */
function sizeCalculatorExhaustivelyVerified(rule) {
  if (!rule || typeof rule !== 'object') return false;
  const record = rule.exhaustive_live_verification;
  if (!record || typeof record !== 'object') return false;
  const whole = (n) => Number.isInteger(n) && n >= 0;
  if (record.disagreements !== 0) return false;
  if (!whole(record.bodies) || !whole(record.answered) || !whole(record.refused)) return false;
  if (record.answered === 0 || record.answered + record.refused !== record.bodies) return false;
  if (record.unit !== 'inches' || rule.unit !== 'inches') return false;
  const step = record.step;
  if (typeof step !== 'number' || !(step > 0) || step > MEASUREMENT_INPUT_STEP_INCHES) return false;
  const range = (r) => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[0] < r[1];
  if (!range(record.underbust) || !range(record.bust)) return false;
  const points = (r) => Math.round((r[1] - r[0]) / step) + 1;
  if (record.bodies !== points(record.underbust) * points(record.bust)) return false;
  const ub = Array.isArray(rule.underbust_buckets) ? rule.underbust_buckets : [];
  const bu = Array.isArray(rule.bust_buckets) ? rule.bust_buckets : [];
  if (!ub.length || !bu.length) return false;
  const lowest = (list) => Math.min(...list.map((b) => b.min));
  const highest = (list) => Math.max(...list.map((b) => b.max));
  if (record.underbust[0] > lowest(ub) - 0.5 || record.underbust[1] < highest(ub) + 0.5) return false;
  if (record.bust[0] > lowest(bu) || record.bust[1] < highest(bu)) return false;
  return record.rule_fingerprint === measurementRuleFingerprint(rule);
}

/**
 * Phase 21 Part 1 (real regression, live-confirmed on the Old Navy
 * "Lace-Trim Cotton Triangle Bralette"): every way an alpha-size
 * conversion can fail used to dead-end on instructional text in the
 * HEADLINE slot ("See size chart", "Not available in this size").
 * Telling someone to go read the chart themselves is precisely the
 * outcome this extension exists to prevent, so no failure mode may
 * ever put that kind of string where the recommended size goes.
 *
 * The honest answer when no S/M/L conversion can be resolved is the
 * person's own calculated band and cup size: still a real, concrete
 * number they can reason about and compare against the listing, just
 * not converted into this retailer's letter sizing. Marked with an
 * explicit `unresolvedAlphaSize` flag so callers can tell this apart
 * from a genuine alpha match (see hasNoResolvableAlphaSize(), which
 * popup.js uses to skip an availability lookup that would otherwise
 * compare a band/cup string against an S/M/L selector and wrongly
 * report "Not available here").
 *
 * @param {{band:number, cup:string, label:string}} baseSize
 * @param {{note:string}} rule - this style's own styleModifiers.json entry
 * @param {string|null} styleKey
 * @param {string} reason - one plain sentence naming what actually failed
 * @param {string} fitInstructionNote
 */
function unresolvedAlphaSizeResult(baseSize, rule, styleKey, reason, fitInstructionNote, diagnosis, chartQuality) {
  // Phase 382 (S14): her own size where the brand's band range clamped her.
  // The clamped pair describes a body two inches from hers: Leonisa at
  // 27"/30" on a chart row "XS/S" was headlined "32AA".
  const own = (baseSize.bandClamped && baseSize.honestLabel) ? baseSize.honestLabel : baseSize.label;
  return {
    label: own,
    band: null,
    cup: null,
    // Present only when a real per-listing chart was actually consulted
    // and yielded nothing. That is genuinely a statement about a chart,
    // so chart vocabulary is honest here; where no chart existed at all
    // this stays absent and the popup shows no line rather than
    // describing a document nobody opened.
    ...(chartQuality ? { chartQuality } : {}),
    explanation: `${rule.note} ${reason} Showing your calculated band and cup size, ${own}, instead.${fitInstructionNote}`,
    confidence: 'Uncertain, check size chart',
    confidenceFactors: {
      source: 'heuristic', ambiguous: false, usesOwnSizingTable: true, styleKey, shiftMagnitude: 0,
      // `diagnosis` names WHICH table failed and HOW, for the
      // extraction diagnostic report. Deliberately separate from
      // `reason` (the user-facing sentence) so the report can stay
      // precise without the copy having to carry internal vocabulary.
      matchDetail: { type: 'unresolvedAlpha', styleKey, baseLabel: own, reason, ...(diagnosis || {}) },
    },
    unresolvedAlphaSize: true,
    fitInstructionNote: fitInstructionNote.trim() || null,
  };
}

/**
 * Phase 363, Part 1: the usual letter for her size, where nothing stronger
 * exists: no chart read off this listing, no letter table or cup-group record
 * for the brand. src/letterConsensus.js holds what the brands' own letter
 * charts on file agree on; this is the fourth and weakest source, so it is
 * never asked while any of the other three is present, and it is rated
 * Limited Data ('Uncertain, check size chart'), the lowest fit rating, however
 * many of those charts agree.
 *
 * Replaces unresolvedAlphaSizeResult()'s band/cup size, which a listing sold
 * in letters does not sell, with a letter it does. Where no usual letter exists
 * (too few charts list her size) the caller keeps that result.
 *
 * @param {{band:number, cup:string, label:string}} baseSize - the size looked up (her own, not a clamped one)
 * @param {{label:string, family:string, cell:string, agree:number, total:number, spread:number}} hit - letterConsensusFor()'s answer
 * @returns {object} a letter-size result, band and cup null
 */
function letterConsensusResult(baseSize, rule, styleKey, source, ambiguous, hit, detectionMeta, fitInstructionNote, attributeNote) {
  const family = _saLetterConsensusFamilies[hit.family] || [];
  const offered = ((detectionMeta && detectionMeta.listingLetters) || []).map((l) => String(l).trim().toUpperCase());
  const listed = family.filter((letter) => offered.includes(letter));
  return {
    label: hit.label,
    band: null,
    cup: null,
    // Phase 373: a cell the brands split on says so.
    explanation: hit.split
      ? `${rule.note} This brand has no letter chart of its own to go by, so this is the usual one, and the brand size charts Measured Size has split on ${baseSize.label}: ${hit.split[0][1]} of the ${hit.total} that list it give ${hit.split[0][0]}, and ${hit.split[1][1]} give ${hit.split[1][0]}.${fitInstructionNote}`
      : `${rule.note} This brand has no letter chart of its own to go by, so this is the usual one: ${hit.agree} of the ${hit.total} brand size charts Measured Size has that list ${baseSize.label} give ${hit.label}.${fitInstructionNote}`,
    confidence: 'Uncertain, check size chart',
    detailQuality: detailQualityFor(ambiguous, source),
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
      matchDetail: {
        type: 'letterConsensus',
        styleKey,
        bucketLabel: hit.label,
        baseLabel: baseSize.label,
        cell: hit.cell,
        family: hit.family,
        agree: hit.agree,
        total: hit.total,
        spread: hit.spread,
        // Phase 373: both letters of a split cell, with their votes, and
        // how the one shown was picked ('majority', 'larger' of a tie, or, where
        // the listing does not sell that one, 'in stock', 'sold', 'nearest').
        ...(hit.split ? { split: hit.split, splitPick: hit.splitPick } : {}),
        // Phase 378: the letter the conversion gave, where this listing sells
        // it in its other run's letters (XXXL as 2X), which the "why" says.
        ...(hit.equivalentOf ? { equivalentOf: hit.equivalentOf } : {}),
        // Phase 382: the smaller size a zero-count letter comes from.
        ...(hit.raisedBy ? { raisedBy: hit.raisedBy } : {}),
        // Phase 383: a smaller size's floor that overruled some of the charts
        // listing her size, which the "why" names.
        ...(hit.floored ? { floored: hit.floored } : {}),
        // Phase 424: the brand records a letter chart that couldn't be used
        // (unwired, or skipped as unclear), so the "why" doesn't say it has none.
        ...(detectionMeta && detectionMeta.brandChartOnRecord ? { brandChartOnRecord: true } : {}),
        // Phase 459: given past the brand's own cup-group record, which this listing's
        // plain letters don't use (Nike's), so the "why" says its letters vary by style.
        ...(detectionMeta && detectionMeta.usualLetterOverBrandRecord ? { overBrandRecord: detectionMeta.brandDisplayName || 'This brand' } : {}),
      },
    },
    // The letters this listing sells in that run, or the whole run where its
    // letters were not read: the only neighbours the popup may suggest.
    alphaSequence: listed.length ? listed : family.slice(),
    fitInstructionNote: fitInstructionNote.trim() || null,
    styleAttributeNote: attributeNote || null,
  };
}

/**
 * Phase 363: the usual letter for this size on this listing, or null, asked
 * only where no stronger source for a letter exists, and only where popup.js
 * says the brand records nothing about its letter sizes
 * (`usualLetterAllowed`, from letterConsensus.js brandRecordsLetterSizing()):
 * a seller Measured does not recognise, or a brand whose entry has no letter
 * chart on record, wired or not.
 *
 * @param {{band:number, cup:string}} size
 * @param {object} detectionMeta
 * @returns {object|null} letterConsensusFor()'s answer
 */
function usualLetterFor(size, detectionMeta) {
  if (!detectionMeta || detectionMeta.usualLetterAllowed !== true) return null;
  const key = usualLetterKeySize(size, detectionMeta);
  if (!key || key.band == null || !key.cup) return null;
  // Phase 373: with the listing's letters in stock, which decide a cell the
  // brands split on.
  const hit = _saLetterConsensusFor(key.band, key.cup, detectionMeta.listingLetters || null, detectionMeta.listingLettersInStock || null);
  return hit ? { ...hit, keySize: key } : null;
}

/**
 * Phase 424 (Dan's decision, 2026-10-12): the brand's letter charts on record
 * (brands.json `letter_chart_on_record`, handed over by decideAnswer.js only
 * for a brand whose chart isn't wired) against the usual letter for her, both
 * looked up by Measured's own size. Null where the usual letter stands (no
 * record, nothing recorded for her, or a recorded letter that is the usual
 * one); else the verdict, 'letter' (one other letter) or 'refuse' (two or
 * more, none the usual one).
 *
 * @param {{band:number, cup:string, label:string}} baseSize
 * @param {object|null} usual - usualLetterFor()'s answer
 * @param {object} detectionMeta
 * @returns {{verdict:string, letter?:string, letters?:string[], charts:string[], keySize:object}|null}
 */
function recordedLetterAnswer(baseSize, usual, detectionMeta) {
  if (!detectionMeta || detectionMeta.usualLetterAllowed !== true || !detectionMeta.brandLetterRecord || !_saLetterConsensus && typeof recordedLettersFor !== 'function') return null;
  const lc = _saLetterConsensus || { recordedLettersFor, recordedLetterVerdict };
  const key = usual ? usual.keySize : usualLetterKeySize(baseSize, detectionMeta);
  if (!key || key.band == null || !key.cup) return null;
  const recorded = lc.recordedLettersFor(detectionMeta.brandLetterRecord, key, detectionMeta.listingLetters || null);
  if (!recorded) return null;
  const usualLetters = usual ? [usual.label, usual.equivalentOf, ...((usual.split || []).map((s) => s[0]))] : [];
  const verdict = lc.recordedLetterVerdict(recorded, usualLetters);
  if (verdict.verdict === 'none' || verdict.verdict === 'agree') return null;
  // A letter of a plain run that this listing, its letters read, doesn't sell at
  // all (Harper Wilde's quiz gives a 42 band 4XL; its bralettes stop at 3XL): no
  // letter is recommended, and the closest it sells is named, as for two letters.
  const lcm = _saLetterConsensus || { letterFamilyOf, equivalentLetter };
  const keysOf = (label) => {
    const r = lcm.letterFamilyOf(label);
    if (!r) return [];
    const e = lcm.equivalentLetter(r.family, r.letter);
    return [`${r.family}:${r.letter}`, ...(e ? [`${e.family}:${e.letter}`] : [])];
  };
  const soldKeys = new Set(((detectionMeta.listingLetters) || []).flatMap((l) => keysOf(String(l))));
  const wanted = verdict.verdict === 'letter' ? keysOf(verdict.letter) : [];
  if (wanted.length && soldKeys.size && !wanted.some((k) => soldKeys.has(k))) {
    return { verdict: 'refuse', notSold: true, letters: [verdict.letter], charts: recorded.charts, keySize: key };
  }
  return { ...verdict, letters: verdict.letters || [verdict.letter], charts: recorded.charts, keySize: key };
}

/** "Knix's", "Evelyn & Bobbie's". */
function possessive(name) {
  // Phase 543: a brand whose record gives its possessive ("No Boundaries'").
  const own = typeof _saK.brandPossessiveOf === 'function' ? _saK.brandPossessiveOf(name) : null;
  if (own) return own;
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** "S or M", "XS, S or M". */
function listWithOr(items) {
  return items.length < 2 ? (items[0] || '') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

/**
 * Phase 424: the one letter a brand's letter charts on record give her where
 * the usual conversion gives another. Rated Limited Data, as the usual letter
 * is (Dan's decision, 2026-10-12): the chart is the brand's own, but on record
 * only, unconfirmed for wiring.
 *
 * @returns {object} a letter-size result, band and cup null
 */
function recordedChartLetterResult(recorded, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote) {
  const brand = (detectionMeta && detectionMeta.brandDisplayName) || 'This brand';
  const key = recorded.keySize;
  const offered = ((detectionMeta && detectionMeta.listingLetters) || []).map(String);
  // The neighbours the stock step may place it among, as for the usual letter
  // (letterConsensusResult()): its run's letters this listing sells, or the
  // whole run; a label in no run ("M+") among the listing's own options.
  const read = (_saLetterConsensus ? _saLetterConsensus.letterFamilyOf : letterFamilyOf)(recorded.letter);
  const family = read ? (_saLetterConsensusFamilies[read.family] || []) : [];
  const listed = family.filter((letter) => offered.map((l) => l.trim().toUpperCase()).includes(letter));
  return {
    label: recorded.letter,
    band: null,
    cup: null,
    explanation: `${rule.note} ${possessive(brand)} own size chart, not confirmed for every size, gives ${key.label} as ${recorded.letter}, where the usual conversion gives another letter, so this is the brand's.${fitInstructionNote}`,
    confidence: 'Uncertain, check size chart',
    detailQuality: detailQualityFor(ambiguous, source),
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
      matchDetail: {
        type: 'recordedLetterChart',
        styleKey,
        bucketLabel: recorded.letter,
        baseLabel: key.label,
        charts: recorded.charts.slice(),
        brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null,
      },
    },
    alphaSequence: read ? (listed.length ? listed : family.slice()) : (offered.length ? offered : [recorded.letter]),
    fitInstructionNote: fitInstructionNote.trim() || null,
    styleAttributeNote: attributeNote || null,
  };
}

/**
 * Phase 363: the size the usual letter is looked up by. The charts it was built
 * from are indexed by the standard US band and cup, which is this project's own
 * size for her measurements (fitEngine.calculateSize()), so that is the key,
 * whatever band rule a brand record applies to its own labels: Natori's chart
 * calls a 27"/28" body 32A, which the brand charts would read as an XS for a
 * different body. The size handed in where no measurements are on the meta;
 * none past either end of the ladder, which names no size.
 *
 * @returns {{band:number, cup:string, label:string}|null}
 */
function usualLetterKeySize(size, detectionMeta) {
  const raw = detectionMeta && detectionMeta.rawMeasurements;
  const underbust = Number(raw && raw.underbust);
  const bust = Number(raw && raw.bust);
  if (!Number.isFinite(underbust) || !Number.isFinite(bust)) return size || null;
  const own = _saCalculateSize(underbust, bust);
  if (!own || own.beyondLadder || own.beyondBandLadder) return null;
  return { band: own.band, cup: own.cup, label: own.label };
}

/**
 * Phase 260: which of THIS listing's own numbered sizes its own "Brand Size"
 * chart (src/sizeDataExtractor.js readBrandSizeChart()) gives for a band and
 * cup, or why it gives none.
 *
 * Only a size the listing sells can be the answer, and only when it is the
 * one such size the chart names. Read live 2026-09-19 on Fruit of the Loom:
 *   - the racerback's chart prints "44" and "44 Plus" with the same cups, and
 *     the listing sells only "44", so 44A is 44;
 *   - the cami's chart lists 38DD and 38DDD under both 38 and 40, and the
 *     listing sells both. The brand's own chart contradicts itself there, and
 *     reading it harder cannot say which it meant, so no size is picked. That
 *     is the same refusal lookupFlatSizeTable() makes for a compound cell;
 *   - the Front-Close multi-pack is sold 34 to 48 but its chart's brand sizes
 *     are S to 2XL, so it names none of the listing's sizes and answers
 *     nothing, rather than turning a letter chart into numbers.
 * No band is clamped: a 32B shopper on a listing whose chart starts at 34 is
 * not told 34, because the chart does not say so.
 *
 * @param {number} band
 * @param {string} cup
 * @param {{brandSizes:string[], byBandCup:object}|null} chart
 * @param {string[]|null} soldLabels - the listing's own numbered sizes
 * @returns {{label:string}|{label:null, failureKind:string, reason:string, chartLabels?:string[]}}
 */
function resolveListingBrandSize(band, cup, chart, soldLabels) {
  const sold = soldLabels || [];
  if (!chart) {
    return { label: null, failureKind: 'no brand size chart read', reason: "This listing's own size chart couldn't be read." };
  }
  if (!chart.brandSizes.some((size) => sold.includes(size))) {
    return { label: null, failureKind: 'chart names none of the sizes sold', reason: "This listing's own size chart doesn't use the numbered sizes it is sold in, so it can't say which number fits you." };
  }
  const named = (chart.byBandCup && chart.byBandCup[`${band}${cup}`]) || [];
  const soldNamed = named.filter((size) => sold.includes(size));
  if (soldNamed.length === 1) return { label: soldNamed[0] };
  if (soldNamed.length > 1) {
    return {
      label: null,
      failureKind: 'chart lists this size twice',
      chartLabels: soldNamed,
      reason: `This listing's own size chart lists your size under more than one of its sizes (${soldNamed.join(' and ')}), so neither can be picked for you.`,
    };
  }
  if (named.length) {
    return {
      label: null,
      failureKind: 'chart size not sold here',
      chartLabels: named,
      reason: `This listing's own size chart puts your size in ${_saK.withArticle(named.join(' or '))}, which this listing isn't sold in.`,
    };
  }
  return { label: null, failureKind: 'size not in chart', reason: "This listing's own size chart doesn't list your size." };
}

/**
 * Phase 260: the listingBrandSized answer, from resolveListingBrandSize().
 * A size the chart gives is shown as that number, the way a letter read off a
 * listing's own chart is shown; anything else is the calculated size marked
 * uncertain, through unresolvedAlphaSizeResult(), with the reason.
 */
function listingBrandSizeResult(baseSize, rule, styleKey, ambiguous, source, detectionMeta, fitInstructionNote, attributeNote) {
  const listing = (detectionMeta && detectionMeta.listingBrandSizing) || null;
  const resolved = resolveListingBrandSize(baseSize.band, baseSize.cup, listing && listing.chart, listing && listing.soldLabels);
  if (!resolved.label) {
    return unresolvedAlphaSizeResult(
      baseSize, rule, styleKey, resolved.reason, fitInstructionNote,
      { failedTable: "this listing's own brand size chart", failureKind: resolved.failureKind, listingBrandSizeChart: true, ...(resolved.chartLabels ? { chartLabels: resolved.chartLabels } : {}) },
      null, null
    );
  }
  const label = resolved.label;
  return {
    label,
    band: null,
    cup: null,
    explanation: `${rule.note} This listing's own size chart puts your base size (${baseSize.label}) in ${_saK.withArticle(label)}.${fitInstructionNote}`,
    confidence: getConfidence(styleKey, ambiguous, source),
    detailQuality: detailQualityFor(ambiguous, source),
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
      matchDetail: { type: 'staticTable', styleKey, bucketLabel: label, fromPublishedTable: false, listingBrandSizeChart: true, baseLabel: baseSize.label },
    },
    alphaSequence: (listing.soldLabels || []).slice(),
    fitInstructionNote: fitInstructionNote.trim() || null,
    styleAttributeNote: attributeNote || null,
  };
}

/**
 * Phase 458 (Dan's standing rule of 2026-10-22: "We should never ever point a
 * user to have to open and check a chart. We give the answer."): a size's bust,
 * in inches over a zero point every size shares, its band plus its cup steps
 * (A one, B two ... DDD six, G seven, this project's ladder). A letter chart
 * keyed by band and cup sizes gives each letter a range of these: Calvin Klein's
 * M is 34C, 34D, 36A and 36B, busts 37 to 38. Null for a cup off the ladder.
 *
 * @param {{band:number, cup:string}} size
 * @returns {number|null}
 */
function _saBustOf(size) {
  if (!size || typeof size.band !== 'number') return null;
  const at = _saCupLetters.indexOf(String(size.cup || '').toUpperCase());
  return at === -1 ? null : size.band + at;
}

/**
 * Phase 458: a letter's place in its run (XXS to 4XL, or 1X to 5X), for ordering
 * and for telling two letters next to each other. "2XL" is XXL; "Small" is S.
 *
 * @returns {{family:string, at:number}|null}
 */
function _saLetterPlace(label) {
  const read = (_saLetterConsensus ? _saLetterConsensus.letterFamilyOf : letterFamilyOf)(String(label || ''));
  if (!read) return null;
  const run = _saLetterConsensusFamilies[read.family] || [];
  const at = run.indexOf(read.letter);
  return at === -1 ? null : { family: read.family, at };
}

/**
 * Phase 458: the bands and busts each letter of a chart keyed by band and cup
 * sizes covers ({"32B": "S", "32A": "XS, S"}), in this project's letters. A cell
 * naming two letters counts for both.
 *
 * @param {object|null} flat
 * @returns {Object<string, {bands:number[], busts:number[]}>}
 */
function _saLetterRanges(flat) {
  const out = {};
  for (const [key, value] of Object.entries(flat || {})) {
    const m = /^(\d+)([A-Z]+)$/.exec(key);
    if (!m || typeof value !== 'string') continue;
    const size = { band: Number(m[1]), cup: m[2] };
    const bust = _saBustOf(size);
    if (bust == null) continue;
    for (const letter of value.split(',').map((l) => l.trim()).filter(Boolean)) {
      if (!out[letter]) out[letter] = { bands: [], busts: [] };
      out[letter].bands.push(size.band);
      out[letter].busts.push(bust);
    }
  }
  return out;
}

/**
 * Phase 458 (Dan's rule, PHASE_NEXT_READERS_2.md item 1, reversing Phases 364
 * and 424's split refusals): where her measurements fall between two of a
 * brand's sizes, the card picks one.
 *   1. The brand's own published between-sizes advice, where its record quotes
 *      one (brands.json `between_sizes_advice`: "size up", the larger).
 *   2. Otherwise the size whose range holds her bust, the measurement that
 *      matters most for a bra, bralette or sports bra: the letter whose busts
 *      (_saLetterRanges()) hold hers, nearest the middle of its range; where
 *      the chart has no bust (Bluebella's underbust rows), the letter nearer the
 *      one most brands' charts give her size (the usual letter); still even, the
 *      larger, which has the larger cup.
 * The trade is said plainly: the band of the size picked is looser than hers
 * where it covers larger bands, snugger where smaller.
 *
 * @param {object} p
 * @param {{band:number, cup:string, label:string}} p.size - her own size
 * @param {string[]} p.letters - the letters she falls between (two or more)
 * @param {Object<string, {bands:number[], busts:number[]}>|null} [p.ranges] - the chart's ranges, where it has them
 * @param {object|null} [p.advice] - the brand's record's `between_sizes_advice`
 * @param {string|null} [p.usual] - the usual letter for her size
 * @returns {{picked:string, letters:string[], by:('brand'|'bust'|'usual'|'larger'), band:('loose'|'snug'|null), advice:(object|null)}|null}
 */
function pickBetweenSizes(p) {
  const letters = Array.from(new Set((p && p.letters) || [])).filter((l) => _saLetterPlace(l));
  if (letters.length < 2) return null;
  const places = letters.map((l) => _saLetterPlace(l));
  if (places.some((x) => x.family !== places[0].family)) return null;
  const ordered = letters.slice().sort((a, b) => _saLetterPlace(a).at - _saLetterPlace(b).at);
  const smaller = ordered[0];
  const larger = ordered[ordered.length - 1];
  const herBust = _saBustOf(p.size);
  const ranges = p.ranges || null;
  const bandWay = (letter) => {
    const r = ranges && ranges[letter];
    if (r && r.bands.length && p.size && typeof p.size.band === 'number') {
      const lo = Math.min(...r.bands);
      const hi = Math.max(...r.bands);
      if (p.size.band < lo) return 'loose';
      if (p.size.band > hi) return 'snug';
    }
    if (letter === larger) return 'loose';
    if (letter === smaller) return 'snug';
    return null;
  };
  const advice = p.advice && (p.advice.pick === 'larger' || p.advice.pick === 'smaller') ? p.advice : null;
  if (advice) {
    const picked = advice.pick === 'larger' ? larger : smaller;
    return { picked, letters: ordered, by: 'brand', band: bandWay(picked), advice };
  }
  if (herBust != null && ranges) {
    const scored = ordered.map((letter) => {
      const r = ranges[letter];
      if (!r || !r.busts.length) return null;
      const lo = Math.min(...r.busts);
      const hi = Math.max(...r.busts);
      const holds = herBust >= lo && herBust <= hi;
      return { letter, holds, off: holds ? Math.abs(herBust - (lo + hi) / 2) : Math.min(Math.abs(herBust - lo), Math.abs(herBust - hi)) };
    }).filter(Boolean);
    if (scored.length === ordered.length) {
      const holding = scored.filter((s) => s.holds);
      const pool = holding.length ? holding : scored;
      const best = Math.min(...pool.map((s) => s.off));
      const top = pool.filter((s) => s.off === best);
      // Two as near: the larger, which has the larger cup.
      const picked = top[top.length - 1].letter;
      return { picked, letters: ordered, by: 'bust', band: bandWay(picked), advice: null };
    }
  }
  const usualAt = p.usual ? _saLetterPlace(p.usual) : null;
  if (usualAt && usualAt.family === places[0].family) {
    const gaps = ordered.map((l) => Math.abs(_saLetterPlace(l).at - usualAt.at));
    const best = Math.min(...gaps);
    const nearest = ordered.filter((l, i) => gaps[i] === best);
    const picked = nearest[nearest.length - 1];
    return { picked, letters: ordered, by: nearest.length === 1 ? 'usual' : 'larger', band: bandWay(picked), advice: null };
  }
  return { picked: larger, letters: ordered, by: 'larger', band: bandWay(larger), advice: null };
}

/**
 * Phase 458: her size on a brand's letter chart that has no cell for it. The
 * letter holding her bust (pickBetweenSizes()'s rule 2) and the letter nearest
 * it that holds her band: next to each other, she is between them; the same
 * letter, that letter holds both. Null where her cup is past the cups the brand
 * makes (brands.json cup_range) or the cups the chart covers, her bust past every
 * letter's, her band in no
 * cell, or the two letters two or more apart: those are sizes the brand doesn't
 * make here, refused as before.
 *
 * @returns {object|null} pickBetweenSizes()'s answer
 */
function _saBetweenOnTable(baseSize, table, detectionMeta) {
  if (!baseSize || typeof baseSize.band !== 'number' || !baseSize.cup || !table || !table.flat) return null;
  // ThirdLove's and Blush's projections (Phases 61 and 222) are held for Dan's
  // cup-group decision (424, 425): untouched.
  if (Array.isArray(table.reverseProjectionVerifiedCups)) return null;
  const flat = table.flat;
  const cupRange = detectionMeta && Array.isArray(detectionMeta.brandCupRange) ? detectionMeta.brandCupRange : null;
  const at = (cup) => _saCupLetters.indexOf(String(cup || '').toUpperCase());
  if (cupRange && (at(cupRange[0]) === -1 || at(cupRange[1]) === -1 || at(baseSize.cup) < at(cupRange[0]) || at(baseSize.cup) > at(cupRange[1]))) return null;
  // The cups the chart itself covers (Phase 366's range: Pepper's AA to B, Jockey's A
  // to DD): past them her size isn't one its letters are made for, a refusal, as before.
  const chartCups = Object.keys(flat || {}).map((k) => /^\d+([A-Z]+)$/.exec(k)).filter(Boolean).map((m) => at(m[1])).filter((i) => i !== -1);
  if (!chartCups.length || at(baseSize.cup) < Math.min(...chartCups) || at(baseSize.cup) > Math.max(...chartCups)) return null;
  const herBust = _saBustOf(baseSize);
  if (herBust == null) return null;
  const ranges = _saLetterRanges(flat);
  const letters = Object.keys(ranges).filter((l) => _saLetterPlace(l));
  const holdsBust = letters.filter((l) => herBust >= Math.min(...ranges[l].busts) && herBust <= Math.max(...ranges[l].busts));
  const holdsBand = letters.filter((l) => ranges[l].bands.includes(baseSize.band));
  if (!holdsBust.length || !holdsBand.length) return null;
  const byBust = pickBetweenSizes({ size: baseSize, letters: holdsBust.length > 1 ? holdsBust : [holdsBust[0], holdsBust[0]], ranges });
  const bustLetter = byBust ? byBust.picked : holdsBust[0];
  const placeOf = (l) => _saLetterPlace(l);
  const family = placeOf(bustLetter).family;
  const bandLetters = holdsBand.filter((l) => placeOf(l).family === family);
  if (!bandLetters.length) return null;
  const gap = (l) => Math.abs(placeOf(l).at - placeOf(bustLetter).at);
  const bandLetter = bandLetters.slice().sort((a, b) => gap(a) - gap(b))[0];
  if (gap(bandLetter) > 1) return null;
  if (bandLetter === bustLetter) return { picked: bustLetter, letters: [bustLetter], by: 'bust', band: null, advice: null };
  return pickBetweenSizes({
    size: baseSize,
    letters: [bandLetter, bustLetter],
    ranges,
    advice: (detectionMeta && detectionMeta.brandBetweenSizesAdvice) || null,
  });
}

/**
 * Phase 458: the letter result for a size picked between two (pickBetweenSizes()):
 * Fair Match, or Good Match where the brand's own advice decided (never above
 * Good for a split, Dan's rule). Its stock is read as any letter's.
 *
 * @returns {object} a letter-size result, band and cup null
 */
function betweenSizesResult(pick, baseSize, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote, from) {
  const offered = ((detectionMeta && detectionMeta.listingLetters) || []).map(String);
  const place = _saLetterPlace(pick.picked);
  const run = place ? (_saLetterConsensusFamilies[place.family] || []) : [];
  const listed = run.filter((letter) => offered.map((l) => l.trim().toUpperCase()).includes(letter));
  return {
    label: pick.picked,
    band: null,
    cup: null,
    explanation: pick.letters.length > 1
      ? `${rule.note} Your size, ${baseSize.label}, falls between ${pick.letters.join(' and ')}; ${pick.picked} is picked.${fitInstructionNote}`
      : `${rule.note} Your size, ${baseSize.label}, isn't on the chart; its ${pick.picked} holds your band and your bust.${fitInstructionNote}`,
    confidence: pick.by === 'brand' ? 'Likely fits' : 'Uncertain, check size chart',
    detailQuality: detailQualityFor(ambiguous, source),
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
      matchDetail: {
        type: 'betweenSizes',
        styleKey,
        bucketLabel: pick.picked,
        baseLabel: baseSize.label,
        letters: pick.letters.slice(),
        by: pick.by,
        band: pick.band,
        from,
        brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null,
        ...(pick.advice ? { advice: { says: pick.advice.says || null, quote: pick.advice.quote || null } } : {}),
      },
    },
    alphaSequence: listed.length ? listed : run.slice(),
    fitInstructionNote: fitInstructionNote.trim() || null,
    styleAttributeNote: attributeNote || null,
  };
}

/**
 * Qualitative-only confidence, deliberately not a fabricated
 * percentage: a small rules-based score from signals about the
 * DETECTION itself (how the style was identified, how clear-cut the
 * match was) — never from a per-product size chart (chartMatcher.js's
 * getChartConfidence() rates those).
 *
 * Fix 3 (real bug, same class chartMatcher.js's getChartConfidence()
 * already had inverted for the chart-confidence side): this used to
 * ALSO penalize the size of the cup-shift adjustment itself — any
 * style needing more than a half-cup shift was structurally capped
 * below "Good match," and a usesOwnSizingTable style was hardcoded to
 * behave as if it always needed the biggest possible shift, regardless
 * of how confidently it was actually detected. That was backwards: the
 * size of a documented shift is no reason to trust the result less
 * (and every cupShift has been 0 since Phase 57, so no style moves a
 * cup now). A confidently-detected style (the retailer's own
 * structured product data, unambiguous classification) reaches "Good
 * match". Genuine uncertainty is
 * reserved for what's ACTUALLY uncertain: how the style was detected
 * (heuristic text-matching vs. structured data) and whether the
 * classification itself was ambiguous (another style fit the
 * description almost as well).
 */
/**
 * Phase 382 (C13): the weaker of two ratings on the ladder; a rating the ladder
 * doesn't hold, or none, leaves the first as it is.
 *
 * @param {string} rating
 * @param {string|null|undefined} cap
 * @returns {string}
 */
// Phase 418: a brand's name in the possessive, once ("Warner's" stays "Warner's").
function _saPossessive(name) {
  const n = String(name || '').trim();
  // Phase 543: a brand whose record gives its possessive ("No Boundaries'").
  const own = typeof _saK.brandPossessiveOf === 'function' ? _saK.brandPossessiveOf(n) : null;
  if (own) return own;
  return /['’]s$/i.test(n) ? n : `${n}'s`;
}

/**
 * Phase 430 (Dan's decision 4, 2026-10-12): a brand's own letter table that
 * passed 418's gate, rerun with every answer key on file: scored against keys
 * read independently of brands.json (the brand's chart read live, or what the
 * listing itself shows the shopper, the retailer benchmark's rule) and none of
 * the scored answers the wrong size. Recorded on the table
 * (`rating_gate_phase_430`, its evidence beside it); such a table's letter is
 * Strong Match, where every other published table stays Good Match (the old
 * Possible Match, RULEBOOK 5.2.5). PHASE430_RATING_REWORK_FINDINGS.md lists every
 * table, passed, failed or unscored.
 *
 * @param {object|null} table - the brand's alpha_size_table
 * @returns {boolean}
 */
function letterChartPassedGate(table) {
  const gate = table && table.rating_gate_phase_430;
  // Phase 431 (Dan, 2026-10-13): and on at least RATING_GATE_MIN_KEYS
  // independent keys (SKIMS 9 and ThirdLove 5 stay; Nordstrom 2 and SHEFIT 1
  // are Good Match until the answer-key phase adds keys).
  return !!(gate && gate.result === 'passed' && gate.wrong === 0 && gate.right >= _saK.RATING_GATE_MIN_KEYS);
}

function _saWeakerRating(rating, cap) {
  const RANK = _saK.RATING_LADDER;
  if (!RANK.includes(rating) || !RANK.includes(cap)) return rating;
  return RANK[Math.max(RANK.indexOf(rating), RANK.indexOf(cap))];
}

function getConfidence(styleKey, ambiguous, source) {
  if (!styleKey) return 'Uncertain, check size chart';

  let score = source === 'jsonld' ? 2 : 1;
  score += ambiguous ? 0 : 2;

  if (score >= 4) return 'Good match';
  if (score >= 2) return 'Likely fits';
  return 'Uncertain, check size chart';
}

/**
 * Phase 68, path 2: top-tier confidence earned from a live-verified
 * brand formula alone, with no chart involved.
 *
 * This is NOT a bonus stacked on getConfidence()'s ceiling. It is a
 * separate question with its own answer, and it returns null rather
 * than a tier when its own conditions are not met, so the caller falls
 * back to the detection-quality scale untouched.
 *
 * Why it exists, and why it is not a consolation prize: item 2
 * (BAND-CUP-CHART-READER-FINDINGS.md) established that no retailer
 * publishes a chart that can confirm a band/cup size, because band/cup
 * is formula-derived and a lookup for it would be redundant. So for
 * band/cup-native styles, which are most real inventory, this is not
 * the lesser of two routes to a verified answer. It is the only one
 * that will ever exist, and the copy layer describes it accordingly.
 *
 * Every condition below is a real requirement, not a hedge:
 *
 *   - The brand's formula must be LIVE-verified against a primary
 *     source (brands.json's formula_verified_live, threaded in as
 *     detectionMeta.brandFormulaVerified). A researched-but-unconfirmed
 *     formula is a different kind of evidence and stays in its own lane.
 *   - The style must be confidently identified. If the cut is unknown
 *     or ambiguous, this cannot know whether a disputed factor applies
 *     to it, so it must not claim the answer is verified.
 *   - The style must carry no `disputedFactor`. A verified BAND formula
 *     does not vouch for the CUP answer on a style whose own research
 *     says the cup is unresolved (push-up padding is the known case).
 *     This is per-style on purpose: a blanket per-brand pass is exactly
 *     the silent over-claim this gate exists to prevent.
 *   - No per-listing claim may have moved the answer. Once a marketing
 *     sentence on the page has shifted a band or cup, the result is no
 *     longer what the verified formula says, and only the formula is
 *     what was verified.
 *
 * @param {string|null} styleKey
 * @param {object|null} rule - this style's styleModifiers.json entry
 * @param {boolean} ambiguous
 * @param {string} source
 * @param {object|null} detectionMeta
 * @param {boolean} listingClaimApplied - a band or cup claim from this listing's own copy moved the answer
 * @returns {'Great match'|null}
 */
/**
 * Phase 364: are both measurements whole inches? To a millionth, as
 * fitEngine.measuredCupStep() rounds, so a stored 32.0000001 from a unit
 * conversion reads as the 32 it is. Missing measurements are not whole inches:
 * nothing can be said to be verified for a body that is not known.
 */
function wholeInchMeasurements(measurements) {
  const whole = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && Math.abs(n - Math.round(n)) < 1e-6;
  };
  return !!measurements && whole(measurements.underbust) && whole(measurements.bust);
}

function verifiedFormulaConfidence(styleKey, rule, ambiguous, source, detectionMeta, listingClaimApplied) {
  if (!detectionMeta || detectionMeta.brandFormulaVerified !== true) return null;
  // PHASE 360: nor a band rule kept on record only (brands.json
  // band_rule_record_only). Since Phase 357 that rule sizes nobody: the size is
  // this project's own, in the brand's labels, so it earns what this project's
  // own size earns at every other brand, and the verified rule vouches for
  // nothing shown. Dan's decision, 2026-09-26. ThirdLove, Auden, Vanity Fair,
  // Jockey and Honey Birdette. A letter answer from ThirdLove's Precise Size
  // tool never reaches this gate (its cap is the published-table one).
  if (detectionMeta.brandBandRuleRecordOnly === true) return null;
  // PHASE 364: nor, for a rule verified at whole inches only (brands.json
  // verified_whole_inch_only, Cacique), a body with a fractional measurement.
  // Cacique's calculator takes whole inches and answers nothing between them,
  // so nothing verified the size there. Dan's decision, 2026-09-26: Strong
  // Match there, the tier this project's own size earns everywhere else.
  if (detectionMeta.brandFormulaWholeInchOnly === true && !wholeInchMeasurements(detectionMeta.rawMeasurements)) return null;
  if (!styleKey || !rule) return null;
  if (ambiguous || source !== 'jsonld') return null;
  if (rule.disputedFactor) return null;
  if (listingClaimApplied) return null;
  return 'Great match';
}

/**
 * Phase 305: the same tier for a LETTER a measurement_rule table gave (Phase
 * 301's path, getAdjustedSize()'s published-table branch). The letter is the
 * chart row's letter for the band the calculator gave, so it is the
 * calculator's answer read through the brand's printed chart, and it earns the
 * top tier exactly when the calculator does. The guards are
 * verifiedFormulaConfidence()'s; no listing claim applies on this path, which never
 * moves a letter.
 *
 * @param {object|null} measurementRule - the table's measurement_rule
 * @param {object|null} measured - lookupMeasurementAlphaRule()'s answer
 * @returns {'Great match'|null}
 */
function brandCalculatorLetterConfidence(styleKey, rule, ambiguous, source, measurementRule, measured) {
  if (!measured || !sizeCalculatorExhaustivelyVerified(measurementRule)) return null;
  if (!styleKey || !rule) return null;
  if (ambiguous || source !== 'jsonld') return null;
  if (rule.disputedFactor) return null;
  return 'Great match';
}

const DETAIL_QUALITY_CONFIRMED = 'Confirmed product details';
const DETAIL_QUALITY_ESTIMATED = 'Estimated from description';

/**
 * The non-chart path's parallel to chartMatcher.js's chartQualityFor():
 * how much this listing actually told us, as its own signal rather than
 * blended into the fit rating beside it.
 *
 * Same two inputs getConfidence() scores from, read for a different
 * question. getConfidence() asks how much to trust the style call;
 * this states plainly where the details came from. The retailer's own
 * structured product data, unambiguously classified, is a confirmed
 * reading; anything guessed out of prose, or ambiguous between two
 * styles, is an estimate and should say so.
 *
 * Deliberately NOT chart vocabulary. Nothing on this path involved a
 * per-listing chart, and borrowing "Basic chart" for a cup-shift result
 * would describe a document that was never read.
 *
 * @param {boolean} ambiguous
 * @param {'jsonld'|'heuristic'} source
 * @returns {'Confirmed product details'|'Estimated from description'}
 */
function detailQualityFor(ambiguous, source) {
  return (source === 'jsonld' && !ambiguous) ? DETAIL_QUALITY_CONFIRMED : DETAIL_QUALITY_ESTIMATED;
}

/**
 * Phase 335: the measurements a listing's own letter chart is matched on.
 *
 * Pulled out of the letter path so the band-clamp branch above can ask the
 * same question of the same chart with the same inputs, and so there is one
 * place that decides which band and cup a clamped body is looked up by.
 *
 * A band-clamped baseSize carries TWO sizes: `band`/`cup`, moved into the
 * brand's own range, and `honestBand`/`honestCup`, the shopper's real
 * calculated size (src/brandFormula.js). The clamped pair exists so a band
 * and cup answer names something the brand makes. It is the wrong key for a
 * `pairs` chart, which maps real band/cup combinations to letters: looking up
 * a 30D as a 32D would read the row of a body two inches away from her. Her
 * honest size is the one that describes her, so it is the one used.
 *
 * A `ranges` chart ignores both and reads her raw underbust and bust, which
 * no clamp ever touched.
 *
 * @param {object} baseSize
 * @param {object} detectionMeta
 * @returns {{band:number, cup:string, sisterPairs:string[], underbust:number|undefined, bust:number|undefined}}
 */
function chartMeasurementsFor(baseSize, detectionMeta) {
  const clamped = !!(baseSize && baseSize.bandClamped);
  const band = clamped ? baseSize.honestBand : baseSize.band;
  const cup = clamped ? baseSize.honestCup : baseSize.cup;
  const sisters = _saGetSisterSizes(band, cup);
  const sisterPairs = [sisters.sizeUp, sisters.sizeDown].filter(Boolean).map((s) => s.label);
  const rawMeasurements = (detectionMeta && detectionMeta.rawMeasurements) || {};
  return { band, cup, sisterPairs, underbust: rawMeasurements.underbust, bust: rawMeasurements.bust };
}

/**
 * Phase 335: does this listing's own letter chart actually reach a body whose
 * band the brand does not carry?
 *
 * The one question the band-clamp branch asks before standing down. True only
 * when the style is sold in the retailer's own sizes, the listing published a
 * chart, and that chart produces a match — so "Not carried here" is replaced
 * only by a real answer read off this page, never by silence.
 *
 * `answersFromListingBrandSizeChart` styles are excluded: those are sold in
 * the brand's own NUMBERED sizes (Phase 260), where the band range is the
 * right axis after all.
 *
 * @param {object} baseSize
 * @param {object|null} rule - this style's styleModifiers.json entry
 * @param {object} detectionMeta
 * @returns {boolean}
 */
function _saLetterChartReaches(baseSize, rule, detectionMeta) {
  if (!rule || !rule.usesOwnSizingTable || rule.answersFromListingBrandSizeChart) return false;
  const buckets = detectionMeta && detectionMeta.listingChart;
  if (!buckets || !buckets.length) return false;
  const match = _saMatchMeasurementsToChart(chartMeasurementsFor(baseSize, detectionMeta), buckets);
  return !!(match && match.matched);
}

/**
 * Phase 363: her OWN size (a band-clamped body's honest band and cup) as the
 * size a letter-sized listing's letter is looked up by, when a letter source
 * other than this listing's chart answers it. Null when none does, and the
 * clamp's "Not carried here" stands.
 *
 * Phase 335 stood the clamp down for the listing's own chart only, and said
 * why: `band_range` describes the band/cup bras a brand makes, not whether an
 * XS to XXL garment fits. So a Hanes letter listing (band_range 34 to 40) told
 * a 32"/38" shopper "Not carried here" and headlined 32DDD on a page selling
 * S to XXXL. The same holds for the other letter sources, strongest first:
 *
 *   - the brand's own letter table, only where it has her exact cell (no band
 *     borrowed from the table's edge, no compound cell) and, on a band/cup bra
 *     sold in letters, only for a cup the table is verified for (Phase 61), or
 *     where the brand's own letter listings open the table (Phase 366's mark,
 *     which the table path's own gate already honoured; Phase 425);
 *   - a measurement-keyed letter chart (Pepper's, Bluebella's), which reads her
 *     measurements and was never told her band;
 *   - the brand's cup-group record, where it lists her cell;
 *   - the usual letter (src/letterConsensus.js), only where the brand has no
 *     letter source at all and the listing no chart.
 *
 * @returns {{band:number, cup:string, label:string}|null}
 */
function _saHonestLetterSize(baseSize, rule, detectionMeta) {
  if (!baseSize || !baseSize.bandClamped || !rule || !rule.usesOwnSizingTable || rule.answersFromListingBrandSizeChart) return null;
  if (baseSize.honestBand == null || !baseSize.honestCup) return null;
  // `pastClamp` marks it as her own size in place of a clamped one, which no
  // brand chart credited for the clamped size gave.
  const honest = { band: baseSize.honestBand, cup: baseSize.honestCup, label: baseSize.honestLabel, pastClamp: true };
  const meta = detectionMeta || {};
  const brandTable = meta.brandAlphaTable || null;
  if (brandTable) {
    if (activeMeasurementRule(brandTable)) {
      return lookupMeasurementAlphaRule(meta.rawMeasurements, activeMeasurementRule(brandTable)) ? honest : null;
    }
    if (!brandTable.flat || !Array.isArray(brandTable.bandRange)) return null;
    if (honest.band < brandTable.bandRange[0] || honest.band > brandTable.bandRange[1]) return null;
    // Phase 425: and not for a table its letter listings open (Phase 366), as
    // getAdjustedSize()'s own gate already lets through. Without it, a body
    // her brand's band range clamps (On Gossamer's 30 to 36, a 38 band) was
    // refused "Outside this brand's range" on a band/cup-named bra sold in
    // letters, where the brand's own letter chart prints her band.
    if (rule.publishedTableOnlyForVerifiedCups && !openedByLetterListings(brandTable)
      && !(Array.isArray(brandTable.reverseProjectionVerifiedCups) && brandTable.reverseProjectionVerifiedCups.includes(honest.cup))) return null;
    const hit = lookupFlatSizeTable(honest.band, honest.cup, brandTable);
    return hit.label && !hit.clampedBand ? honest : null;
  }
  if (meta.brandCupGroupSizes) {
    return lookupCupGroupSize(honest.band, honest.cup, meta.brandCupGroupSizes) ? honest : null;
  }
  if (meta.listingChart && meta.listingChart.length) return null;
  return usualLetterFor(honest, meta) ? honest : null;
}

/**
 * Phase 364, Part 3: her size answered by the listing's own option that lists
 * it ("L (32DD, 34D, 36C)"; src/alphaSizeAvailability.js listedSizeFor()). The
 * listing's own chart, the strongest source, so it replaces whatever answer
 * the style step gave. Rated what a confidently read style earns (capped at
 * Strong Match, as any chart answer here), a true sister size the same (Phase
 * 360); Possible Match at most where the listing's cup letters were read by
 * evidence, not by the letters themselves, as withListingCupLetters() rates a
 * size shown in such a reading (Limited Data until Phase 414's rule B).
 *
 * @param {object} adjusted - getAdjustedSize()'s answer
 * @param {{token:string, cell:string, relation:string, decidedBy:(string|null), reading:(string|null)}} listed
 * @param {{band:number, cup:string, label:string}} own - her own size
 * @returns {object} a letter result, band and cup null
 */
function listedSizeResult(adjusted, listed, own, styleKey, source, ambiguous) {
  const RANK = _saK.RATING_LADDER;
  const styled = getConfidence(styleKey, ambiguous, source);
  let confidence = RANK.includes(styled) ? RANK[Math.max(RANK.indexOf(styled), 1)] : styled;
  // Phase 414 (rule B): Possible Match at most, as withListingCupLetters() caps it.
  if (listed.decidedBy === 'evidence' && LISTING_LETTERING_CAPPED_RATINGS.includes(confidence)) confidence = LISTING_LETTERING_CAP;
  // Phase 426 (Dan's answer to Phase 425's question 1): a lettering the listing's
  // own letters leave undecided, read in the one reading that reads every cup it
  // prints (Kat the Label's UK letters), is Limited Data.
  if (listed.limited === true) confidence = _saK.RATING_LADDER[3];
  return {
    label: listed.token,
    band: null,
    cup: null,
    explanation: '',
    confidence,
    detailQuality: detailQualityFor(ambiguous, source),
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 0,
      matchDetail: { type: 'listedSize', styleKey, bucketLabel: listed.token, baseLabel: own.label, cell: listed.cell, relation: listed.relation, lettering: listed.decidedBy ? { reading: listed.reading, decidedBy: listed.decidedBy, pastDD: (listed.pastDD || []).slice(), ...(listed.limited === true ? { limited: true } : {}) } : null },
    },
    listedSize: listed,
    fitInstructionNote: (adjusted && adjusted.fitInstructionNote) || null,
    styleAttributeNote: (adjusted && adjusted.styleAttributeNote) || null,
  };
}

/**
 * Phase 364, Part 1 (Dan's decision): on a listing that sells only letter
 * sizes, where no source gives her size a letter (Calvin Klein's table stops
 * at DDD; the usual conversion has too few charts at band 28 and cups G and
 * up), popup.js shows no band/cup size as the answer. It shows her own size,
 * "Not available here", and names the closest size the listing sells, which is
 * this function's answer.
 *
 * "Closest" is decided the way every band/cup substitute is: the cells the
 * letter source covers are handed to src/sizeAvailability.js
 * findAvailableSize() as if they were a listing's sizes, so its category order
 * (a true sister size first), its band-step cap and its 4-inch limit pick the
 * nearest cell, or name the nearest past that limit. The source's letter for
 * that cell is then matched to the letters this listing sells, in the same run
 * (S to 4XL, or 1X to 5X), the nearest one if the listing does not sell it.
 *
 * The source, strongest first, as for any letter answer: the brand's own
 * letter table, its cup-group record, else the usual conversion
 * (src/letterConsensus.js). A table keyed by measurements (Pepper's,
 * Bluebella's) has no cells to rank. The usual conversion is used here even
 * for a brand with letter research on record, because it only NAMES a size
 * the listing sells and recommends nothing; it is never used over a letter
 * chart read off this listing, which names no size here.
 *
 * @param {{band:number, cup:string}} size - her size, this project's letters (at band 28 or above)
 * @param {object} detectionMeta - popup.js's, with brandAlphaTable, brandCupGroupSizes, listingChart
 * @param {{offeredLabels?:string[], availableLabels?:string[]}} alphaGrid - the listing's letter options
 * @returns {{label:string, inStock:boolean, sourceLetter:string, cell:string, relation:string, source:string}|null}
 */
/**
 * Phase 380, Stage 4, item 1 (Dan's decision at the merge of 377-379): a brand's
 * own letter chart whose cell for her names two sizes ("S, M": SHEFIT's
 * calculator in 55 of its 93 cells, Blush's 38DD and 38DDD) gives her both, as
 * at an exact tie in the usual conversion: the one this listing has in stock;
 * both in stock, the larger (SHEFIT's reviews lean that way); neither, the one
 * nearer a size it has in stock; else the one it sells; else the larger. Null
 * for any other cell, which is refused as before (Phase 20's compound cell).
 *
 * @param {string} rawCell - the chart's cell, as recorded
 * @param {object} detectionMeta - listingLetters and listingLettersInStock, as popup.js hands them
 * @returns {{sizes:string[], label:string, pick:string, stockRead:boolean}|null}
 */
function _saTwoSizeCell(rawCell, detectionMeta) {
  const sizes = String(rawCell || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (sizes.length !== 2 || sizes[0] === sizes[1]) return null;
  // Two sizes, each a plain label ("S", "L+", "LUXE"). Victoria's Secret's
  // compound cells ("S-DD, Curvy XS") name two of its own lines, not two sizes,
  // and stay refused (Phase 20, Phase 40).
  if (!sizes.every((s) => /^[A-Z0-9]+\+?$/i.test(s))) return null;
  const canon = (label) => String(label).trim().toUpperCase();
  const offered = ((detectionMeta && detectionMeta.listingLetters) || []).map(canon);
  const inStockList = detectionMeta && detectionMeta.listingLettersInStock;
  const inStock = (inStockList || []).map(canon);
  const [smaller, larger] = sizes;
  const pickOf = (label, pick) => ({ sizes, label, pick, stockRead: !!inStockList });
  if (inStockList) {
    const both = sizes.filter((s) => inStock.includes(canon(s)));
    if (both.length === 1) return pickOf(both[0], 'in stock');
    if (both.length === 2) return pickOf(larger, 'larger');
    const at = (s) => offered.indexOf(canon(s));
    const stockAt = offered.map((l, i) => (inStock.includes(l) ? i : -1)).filter((i) => i !== -1);
    const distance = (s) => (at(s) === -1 || !stockAt.length ? Infinity : Math.min(...stockAt.map((i) => Math.abs(i - at(s)))));
    if (distance(smaller) !== distance(larger)) return pickOf(distance(smaller) < distance(larger) ? smaller : larger, 'nearest');
  }
  const sold = sizes.filter((s) => offered.includes(canon(s)));
  if (sold.length === 1) return pickOf(sold[0], 'sold');
  return pickOf(larger, inStockList ? 'neither' : 'larger');
}

/**
 * Phase 429 (Dan's answer 3 at the merge of Phase 428): a chart cell that
 * pairs two letters ("M/L", FP Movement's own chart) on a listing that sells
 * them as single sizes (XS, S, M, L, XL on the Don't Let Go Halter Sports Bra)
 * is the chart giving her both, so it is read as Phase 380's two-size cell is
 * (_saTwoSizeCell()): stock picks one, at that rule's rating. The pair stays
 * one size where the listing sells it as one (Free People's own XS/S, M/L
 * listings), where neither letter is sold, and where the listing's letters
 * weren't read.
 *
 * @returns {object|null} _saTwoSizeCell()'s answer, or null
 */
function _saPairedCell(rawLabel, detectionMeta) {
  // Two letters of one run only (XS/S, S/M, M/L, L/XL). A letter paired with a
  // plus size ("XXL/1X", Champion's and Reebok's charts) is one size under two
  // names, not two sizes, and stays as it was (the findings' question 6).
  const pair = /^\s*(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)\s*\/\s*(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)\s*$/i.exec(String(rawLabel || ''));
  if (!pair) return null;
  const canon = (label) => String(label).trim().toUpperCase().replace(/\s+/g, '');
  const sold = ((detectionMeta && detectionMeta.listingLetters) || []).map(canon);
  if (!sold.length || sold.includes(canon(rawLabel))) return null;
  if (!sold.includes(canon(pair[1])) && !sold.includes(canon(pair[2]))) return null;
  return _saTwoSizeCell(`${pair[1]}, ${pair[2]}`, detectionMeta);
}

/**
 * Phase 431 (Dan's answer 6 at the merge of Phase 429): a brand table's cell
 * printing one size under two names, a letter of the regular run and its plus
 * size ("XXL/1X", Champion's chart; "XL/1X", Reebok's), is that one size, not
 * two (Phase 429 kept these out of _saPairedCell()). On a listing whose letters
 * were read and that sells the size under exactly one of its names, that name
 * is the answer, at the table's own rating. Null where the listing sells the
 * cell as printed, both names as separate options, neither, or its letters
 * weren't read: the cell stands as before.
 *
 * @returns {{label:string, cell:string}|null}
 */
function _saLetterPlusCell(rawLabel, detectionMeta) {
  const cell = /^\s*(XS|S|M|L|XL|XXL|XXXL|[2-5]XL)\s*\/\s*([1-6]X)\s*$/i.exec(String(rawLabel || ''));
  if (!cell) return null;
  const SAME = { '2XL': 'XXL', '3XL': 'XXXL' };
  const canon = (label) => { const t = String(label).trim().toUpperCase().replace(/\s+/g, ''); return SAME[t] || t; };
  const offered = (detectionMeta && detectionMeta.listingLetters) || [];
  if (!offered.length || offered.some((l) => canon(l) === canon(rawLabel))) return null;
  const named = offered.filter((l) => canon(l) === canon(cell[1]) || canon(l) === canon(cell[2]));
  const names = new Set(named.map(canon));
  if (names.size !== 1) return null;
  return { label: String(named[0]).trim(), cell: String(rawLabel).trim() };
}

/**
 * Phase 380, Stage 4, item 2: a brand letter chart's size for her when her band
 * is one past its edge: her true sister size at the edge band (one band up, one
 * cup letter down, or the reverse), looked up in the chart, if the chart prints
 * one plain size there and it is within reason for her, and, where the
 * listing's own letters were read, one it sells (the catalogue replay found
 * Blush's S+ and Curvy Couture's plus letters named on listings that sell
 * none: a refusal naming nothing, where the refusal before named the closest
 * it sells; the two-size rule's guard). Null otherwise.
 *
 * @returns {{label:string, cell:string, direction:'smaller'|'larger'}|null}
 */
function _saChartEdgeSize(table, baseSize, edgeBand, detectionMeta) {
  const up = edgeBand > baseSize.band;
  const c = _saCupLetters.indexOf(baseSize.cup) + (up ? -1 : 1);
  if (c < 0 || c >= _saCupLetters.length) return null;
  const cell = `${edgeBand}${_saCupLetters[c]}`;
  const label = table.flat[cell];
  if (typeof label !== 'string' || !label || label.includes(',')) return null;
  const withinReason = _saLetterConsensus ? _saLetterConsensus.letterWithinReason : letterWithinReason;
  if (!withinReason(label, { band: baseSize.band, cup: baseSize.cup })) return null;
  const sold = ((detectionMeta && detectionMeta.listingLetters) || []).map((l) => String(l).trim().toUpperCase());
  if (sold.length && !sold.includes(label.trim().toUpperCase())) return null;
  return { label, cell, direction: up ? 'smaller' : 'larger' };
}

// Phase 380, Stage 3: what closestLetterBeyondSources() derives from a
// listing's letters alone, kept once per list of letters. Each is a pure
// function of its inputs; recomputed on every answer, the usual conversion's
// cells made a catalogue replay of the pipeline about twenty times slower.
const _saLetterFamilyMemo = new Map();
const _saUsualCellsMemo = new Map();
function _saMemo(map, key, compute) {
  if (map.has(key)) return map.get(key);
  if (map.size > 5000) map.clear();
  const value = compute();
  map.set(key, value);
  return value;
}

// Phase 380, Stage 4: alphaSizeAvailability.js's closestInStockByOrder(), on first
// use (loaded after this file in popup.html; a top-level require would be circular).
// closestInStockPlaced() also says how far, for "Closest in stock: XL, one size
// smaller." (Dan, 2026-09-29: every refusal in the approved format).
let _saAlphaAvailabilityLazy = null;
function _saClosestInStockPlaced(offered, available, target, named) {
  if (typeof module !== 'undefined' && module.exports) {
    return (_saAlphaAvailabilityLazy || (_saAlphaAvailabilityLazy = require('./alphaSizeAvailability'))).closestInStockPlaced(offered, available, target, named);
  }
  return typeof closestInStockPlaced === 'function' ? closestInStockPlaced(offered, available, target, named) : null;
}

function closestLetterBeyondSources(size, detectionMeta, alphaGrid) {
  const found = _saClosestLetterBeyondSources(size, detectionMeta, alphaGrid);
  if (found || !size || size.band == null || !size.cup || !alphaGrid || !alphaGrid.offeredLabels) return found;
  // Phase 380, Stage 4 (Dan's decision, scope section 6, item 1): a refusal
  // always names the closest size in stock. Where no source above names one
  // (the listing's own chart does not reach her, or the listing sells none of
  // the source's run), the usual conversion ranks the listing's in-stock
  // letters for naming only: never her size, never offered.
  const available = (alphaGrid.availableLabels || []).map(String);
  if (!available.length) return null;
  const familyOf = (label) => _saMemo(_saLetterFamilyMemo, String(label),
    () => (_saLetterConsensus ? _saLetterConsensus.letterFamilyOf : letterFamilyOf)(label));
  const consensus = _saLetterConsensus ? _saLetterConsensus.LETTER_CONSENSUS : LETTER_CONSENSUS;
  const cellsOf = (family) => Object.keys(consensus).filter((cell) => /^\d+[A-Z]+$/.test(cell) && consensus[cell][family]);
  const families = [...new Set(available.map((l) => familyOf(l)).filter(Boolean).map((r) => r.family))];
  const findAvailable = (typeof module !== 'undefined' && module.exports) ? _saSizeAvailabilityLazyModule().findAvailableSize : findAvailableSize;
  const split = (cell) => { const m = /^(\d+)([A-Z]+)$/.exec(cell); return { band: Number(m[1]), cup: m[2] }; };
  let best = null;
  families.forEach((family) => {
    const pairs = cellsOf(family);
    if (!pairs.length) return;
    const ranked = findAvailable({ band: size.band, cup: size.cup }, {
      availableBands: [...new Set(pairs.map((cell) => split(cell).band))],
      availableCups: [...new Set(pairs.map((cell) => split(cell).cup))],
      availablePairs: pairs,
    });
    const top = (ranked.candidates && ranked.candidates[0]) || ranked.nearestBeyondReach || null;
    if (!top || !consensus[top.label] || !consensus[top.label][family]) return;
    const letter = consensus[top.label][family][0];
    const order = (_saLetterConsensus ? _saLetterConsensus.LETTER_CONSENSUS_FAMILIES : LETTER_CONSENSUS_FAMILIES)[family];
    available.forEach((label) => {
      const read = familyOf(label);
      if (!read || read.family !== family) return;
      const distance = Math.abs(order.indexOf(read.letter) - order.indexOf(letter));
      if (!best || distance < best.distance || (distance === best.distance && order.indexOf(read.letter) > best.index)) {
        best = { label, distance, index: order.indexOf(read.letter), relation: order.indexOf(read.letter) < order.indexOf(letter) ? 'size-down' : 'size-up' };
      }
    });
  });
  if (best) return { label: best.label, inStock: true, namedOnly: true, source: 'naming', closestInStockNamed: { label: best.label, distance: best.distance, relation: best.relation } };
  // Where the listing's letters are in no family the conversion reads (joined
  // "S/M", "M/L", "L/XL"): the usual conversion's letter for her size, placed
  // by the listing's own order of options (closestInStockPlaced()).
  const misses = cellsOf('misses');
  if (!misses.length) return null;
  const ranked = findAvailable({ band: size.band, cup: size.cup }, {
    availableBands: [...new Set(misses.map((cell) => split(cell).band))],
    availableCups: [...new Set(misses.map((cell) => split(cell).cup))],
    availablePairs: misses,
  });
  const top = (ranked.candidates && ranked.candidates[0]) || ranked.nearestBeyondReach || null;
  const letter = top && consensus[top.label] && consensus[top.label].misses ? consensus[top.label].misses[0] : null;
  const named = letter ? _saClosestInStockPlaced(alphaGrid.offeredLabels, available, letter) : null;
  return named ? { label: named.label, inStock: true, namedOnly: true, source: 'naming', closestInStockNamed: named } : null;
}

/**
 * Phase 424: the letter this listing sells nearest any of the letters a
 * brand's charts on record give her (recordedLetterAnswer(), 'refuse'), in
 * the same run; a tie goes to the larger. Where that one is sold out, the one
 * in stock nearest it, as for every closest named (Phase 380, Stage 4).
 */
function _saClosestToRecordedLetters(recorded, offered, available, alphaGrid, familyOf) {
  const order = (family) => (_saLetterConsensus ? _saLetterConsensus.LETTER_CONSENSUS_FAMILIES : LETTER_CONSENSUS_FAMILIES)[family];
  const wants = recorded.letters.map((l) => familyOf(l)).filter(Boolean);
  const sold = [];
  offered.forEach((label) => {
    const read = familyOf(label);
    if (!read) return;
    wants.filter((w) => w.family === read.family).forEach((w) => {
      const o = order(read.family);
      sold.push({ label, distance: Math.abs(o.indexOf(read.letter) - o.indexOf(w.letter)), index: o.indexOf(read.letter) });
    });
  });
  // A label the listing sells exactly as recorded ("M+", "M/L"), at no distance.
  offered.forEach((label, index) => { if (recorded.letters.some((l) => l.toUpperCase() === String(label).toUpperCase())) sold.push({ label, distance: 0, index: 100 + index }); });
  if (!sold.length) return null;
  sold.sort((a, b) => (a.distance - b.distance) || (b.index - a.index));
  const pick = sold[0].label;
  const inStockSame = alphaGrid.offeredLabels ? sold.find((o) => available.includes(o.label)) : null;
  const stockedNearest = (alphaGrid.offeredLabels && !available.includes(pick))
    ? _saClosestInStockPlaced(offered, available, pick, inStockSame ? inStockSame.label : undefined)
    : null;
  return {
    label: pick,
    inStock: available.includes(pick),
    ...(stockedNearest && stockedNearest.label !== pick ? { closestInStockLabel: stockedNearest.label, closestInStockNamed: stockedNearest } : {}),
    coverage: null,
    sourceLetter: recorded.letters[0],
    recordedLetters: recorded.letters.slice(),
    ...(recorded.notSold ? { recordedLetterNotSold: true } : {}),
    sourceLetterSold: sold[0].distance === 0,
    cell: `${recorded.keySize.band}${recorded.keySize.cup}`,
    relation: 'beyond-reach',
    source: 'brand-record',
  };
}

function _saClosestLetterBeyondSources(size, detectionMeta, alphaGrid) {
  if (!size || size.band == null || !size.cup || !alphaGrid) return null;
  const meta = detectionMeta || {};
  const offered = (alphaGrid.offeredLabels || alphaGrid.availableLabels || []).map(String);
  const available = (alphaGrid.availableLabels || []).map(String);
  if (!offered.length) return null;
  const familyOf = (label) => _saMemo(_saLetterFamilyMemo, String(label),
    () => (_saLetterConsensus ? _saLetterConsensus.letterFamilyOf : letterFamilyOf)(label));
  // A joined option of two ladder letters ("M/L", Miel Seamless's) the listing sells as printed, case and
  // spaces aside, or null. Only that shape: a fit variant ("S+", Blush's; "LUXE", SHEFIT's) is left to the
  // letter path, as before (the listing's order puts Blush's "L+" after XXL, so a sold-out L+ named XXL).
  const printed = (label) => String(label).replace(/\s+/g, '').toUpperCase();
  const offeredAsPrinted = (label) => {
    const parts = printed(label).split('/');
    if (parts.length !== 2 || !parts.every((part) => familyOf(part))) return null;
    return offered.find((o) => printed(o) === printed(label)) || null;
  };

  // Phase 424: where the brand's letter charts on record refuse her (two or
  // more letters for her size, none the usual one), the closest is named from
  // those letters: the one this listing sells nearest any of them.
  if (!meta.brandAlphaTable && !meta.brandCupGroupSizes && !(meta.listingChart && meta.listingChart.length)) {
    const recorded = recordedLetterAnswer(size, usualLetterFor(size, meta), meta);
    if (recorded && recorded.verdict === 'refuse') return _saClosestToRecordedLetters(recorded, offered, available, alphaGrid, familyOf);
  }

  // The cells the strongest source covers, each with its letter.
  const cells = {};
  // Phase 373: the usual conversion's cells the brands split on, each with both letters.
  const splits = {};
  let source = null;
  const table = meta.brandAlphaTable;
  // Phase 435: where the brand's cup-group record answers this bra (ThirdLove's
  // conversion, option A), the closest is named from it, the source that sized her.
  if (meta.brandCupGroupSizes && meta.brandCupGroupSizes.answersThisBra) {
    const { cells: groups } = cupGroupCells(meta.brandCupGroupSizes.table);
    const canonical = meta.brandCupGroupSizes.canonical || {};
    Object.keys(groups).forEach((cell) => { cells[cell] = canonical[groups[cell]] || groups[cell]; });
    source = 'cup-group';
  } else if (table && !activeMeasurementRule(table) && table.flat) {
    Object.keys(table.flat).forEach((cell) => {
      const value = table.flat[cell];
      // Phase 431: or a joined option the listing sells as printed ("M/L", Miel Seamless's pairs).
      if (typeof value === 'string' && !value.includes(',') && (familyOf(value) || offeredAsPrinted(value))) cells[cell] = value;
    });
    source = 'brand-table';
  } else if (meta.brandCupGroupSizes) {
    const { cells: groups } = cupGroupCells(meta.brandCupGroupSizes.table);
    const canonical = meta.brandCupGroupSizes.canonical || {};
    Object.keys(groups).forEach((cell) => { cells[cell] = canonical[groups[cell]] || groups[cell]; });
    source = 'cup-group';
  }
  if (!Object.keys(cells).length && !(meta.listingChart && meta.listingChart.length)) {
    const stock = alphaGrid.offeredLabels ? available : null;
    const usual = _saMemo(_saUsualCellsMemo, JSON.stringify([offered, stock]), () => {
      const consensus = _saLetterConsensus ? _saLetterConsensus.LETTER_CONSENSUS : LETTER_CONSENSUS;
      const found = { cells: {}, splits: {} };
      Object.keys(consensus).forEach((cell) => {
        const m = /^(\d+)([A-Z]+)$/.exec(cell);
        // Phase 373: with the listing's stock, as usualLetterFor() asks it.
        const hit = m ? _saLetterConsensusFor(Number(m[1]), m[2], offered, stock) : null;
        if (hit) found.cells[cell] = hit.label;
        if (hit && hit.split) found.splits[cell] = hit.split.map((s) => s[0]);
      });
      return found;
    });
    Object.assign(cells, usual.cells);
    Object.assign(splits, usual.splits);
    source = 'usual';
  }
  // Phase 427 (Dan's rule, 2026-10-12): never a size the listing's own words
  // exclude. Where the listing prints each letter with the cups it is made for
  // ("Medium B/C"; content.js letterCupRanges), a cell whose cup its letter's
  // printed cups leave out is not that letter's here (Ingrid & Isabel's chart
  // puts 34DDD in M; Nordstrom's listing makes its Medium for B and C cups), so
  // it is never the cell a size is named or suggested from.
  // The chart's own range (coverage, below) is the whole chart's.
  const chartPairs = Object.keys(cells).filter((cell) => /^\d+[A-Z]+$/.test(cell));
  const cupRanges = alphaGrid.letterCupRanges;
  if (cupRanges) {
    const at = (cup) => _saCupLetters.indexOf(String(cup || '').toUpperCase());
    Object.keys(cells).forEach((cell) => {
      const m = /^(\d+)([A-Z]+)$/.exec(cell);
      const value = cells[cell];
      const letter = typeof value === 'string' ? ((familyOf(value) || {}).letter || value.toUpperCase()) : null;
      const range = letter && Object.prototype.hasOwnProperty.call(cupRanges, letter) ? cupRanges[letter] : null;
      if (!m || !range || at(range[0]) === -1 || at(range[1]) === -1 || at(m[2]) === -1) return;
      if (at(m[2]) < at(range[0]) || at(m[2]) > at(range[1])) delete cells[cell];
    });
  }
  // Phase 427 (Dan, 2026-10-12): the cups the listing's own title or words give
  // for every size ("Vital Sports Bra D-DD"; decideAnswer.js). A chart whose
  // every letter is one band and every band one letter (Athleta's: L is 38) is
  // a band per letter, so in that listing each letter holds that band in the
  // listing's cups: "in a D-DD bra, L also covers 38DD" (Dan). Any other chart's
  // cells are kept where their cup is the listing's.
  const listingRange = Array.isArray(alphaGrid.listingCupRange) && alphaGrid.listingCupRange.length === 2 ? alphaGrid.listingCupRange : null;
  if (listingRange) {
    const at = (cup) => _saCupLetters.indexOf(String(cup || '').toUpperCase());
    const [lo, hi] = listingRange.map(at);
    if (lo !== -1 && hi !== -1 && lo <= hi) {
      const parts = Object.keys(cells).map((cell) => /^(\d+)([A-Z]+)$/.exec(cell)).filter(Boolean);
      const bandsOf = {};
      const lettersOf = {};
      parts.forEach((m) => {
        const letter = cells[m[0]];
        (bandsOf[letter] = bandsOf[letter] || new Set()).add(m[1]);
        (lettersOf[m[1]] = lettersOf[m[1]] || new Set()).add(letter);
      });
      const bandPerLetter = source === 'brand-table' && parts.length
        && Object.values(bandsOf).every((bands) => bands.size === 1) && Object.values(lettersOf).every((letters) => letters.size === 1);
      if (bandPerLetter) {
        const rebuilt = {};
        Object.keys(lettersOf).forEach((band) => {
          const letter = [...lettersOf[band]][0];
          _saCupLetters.slice(lo, hi + 1).forEach((cup) => { rebuilt[`${band}${cup}`] = letter; });
        });
        Object.keys(cells).forEach((cell) => { delete cells[cell]; });
        Object.assign(cells, rebuilt);
      } else {
        parts.forEach((m) => { if (at(m[2]) < lo || at(m[2]) > hi) delete cells[m[0]]; });
      }
    }
  }
  const pairs = Object.keys(cells).filter((cell) => /^\d+[A-Z]+$/.test(cell));
  if (!pairs.length) return null;

  const findAvailable = (typeof module !== 'undefined' && module.exports) ? _saSizeAvailabilityLazyModule().findAvailableSize : findAvailableSize;
  const split = (cell) => { const m = /^(\d+)([A-Z]+)$/.exec(cell); return { band: Number(m[1]), cup: m[2] }; };
  const grid = {
    availableBands: [...new Set(pairs.map((cell) => split(cell).band))],
    availableCups: [...new Set(pairs.map((cell) => split(cell).cup))],
    availablePairs: pairs,
  };
  const ranked = findAvailable({ band: size.band, cup: size.cup }, grid);
  const top = (ranked.candidates && ranked.candidates[0]) || ranked.nearestBeyondReach || null;
  if (!top || !cells[top.label]) return null;
  const sourceLetter = cells[top.label];

  // The letter this listing sells nearest to the source's, in the same run.
  const want = familyOf(sourceLetter);
  // Phase 431: a brand table's joined option ("M/L") is named as the listing prints it,
  // where its letters are in no family the ladder reads (Miel Seamless: 32DDD, past its
  // chart's cups, names 32DD's M/L, not the first option holding the usual M).
  // Phase 435: and the label of a cup-group record that answers this bra (ThirdLove's XL++),
  // named as the listing sells it. Only such a record: Nike's, which answers no band/cup-named
  // bra, names its closest as on main.
  const recordAnswers = source === 'cup-group' && !!(meta.brandCupGroupSizes && meta.brandCupGroupSizes.answersThisBra);
  const joined = !want && source === 'brand-table' ? offeredAsPrinted(sourceLetter)
    : (!want && recordAnswers ? (offered.find((o) => String(o).trim().toUpperCase() === String(sourceLetter).trim().toUpperCase()) || null) : null);
  if (!want && !joined) return null;
  const order = want ? (_saLetterConsensus ? _saLetterConsensus.LETTER_CONSENSUS_FAMILIES : LETTER_CONSENSUS_FAMILIES)[want.family] : null;
  const sold = !want ? [{ label: joined, distance: 0, index: 0 }] : offered
    .map((label) => ({ label, read: familyOf(label) }))
    .filter((o) => o.read && o.read.family === want.family)
    .map((o) => ({ label: o.label, distance: Math.abs(order.indexOf(o.read.letter) - order.indexOf(want.letter)), index: order.indexOf(o.read.letter) }))
    .sort((a, b) => (a.distance - b.distance) || (b.index - a.index));
  if (!sold.length) return null;
  const pick = sold[0].label;
  // Phase 380, Stage 4 (Dan's decision, scope section 6, item 1): a refusal
  // always names the closest size in stock, for naming only. Where the letter
  // this listing sells nearest the source's is sold out, the one in stock
  // nearest it, ranked the same way (null where the listing's stock was not
  // read, or nothing in that run is in stock).
  // Nothing of that run in stock (ThirdLove's 1X to 3X, all sold out, beside XS
  // to XL in stock): the listing's own order places the closest in stock.
  // How far either is from the one named sold out, counted in the listing's own
  // order, for "Closest in stock: XL, one size smaller." (Dan, 2026-09-29).
  const sameRun = alphaGrid.offeredLabels && want ? sold.find((o) => available.includes(o.label)) : null;
  const stockedNearest = (alphaGrid.offeredLabels && !available.includes(pick))
    ? _saClosestInStockPlaced(offered, available, pick, sameRun ? sameRun.label : undefined)
      || (sameRun ? { label: sameRun.label, distance: Math.max(1, sameRun.distance), relation: sameRun.index < sold[0].index ? 'size-down' : 'size-up' } : null)
    : null;
  // Phase 366, Part 5 (Dan's request, 2026-09-27): where the brand's own letter
  // table leaves her size out because her cup or band is past every cell it
  // has (Pepper's chart is made for AA to B cups), the range it covers, so the
  // card can say so plainly. Null for a hole inside the range, and for any
  // other source.
  let coverage = null;
  // Phase 378, Part 3.7: the size this listing has in stock nearest hers, among
  // the cells the brand's chart covers, for the visible "Closest in stock" line
  // beside a refusal past the chart. Ranked as `top` is, over the cells whose
  // letter the listing has in stock; the steps are counted from her own size.
  let closestInStock = null;
  // Phase 435: a cup-group record answering this bra (ThirdLove's conversion) says
  // where her size is past its cells as a letter table does, its own labels
  // ("XL++", in no letter family) matched as the listing prints them.
  const answeringRecord = source === 'cup-group' && !!(meta.brandCupGroupSizes && meta.brandCupGroupSizes.answersThisBra);
  const sourceKey = (label) => {
    const r = familyOf(label);
    if (r) return `${r.family}:${r.letter}`;
    return answeringRecord ? `printed:${String(label).trim().toUpperCase()}` : null;
  };
  if ((source === 'brand-table' || answeringRecord) && alphaGrid.availableLabels) {
    const stocked = new Set(available.map(sourceKey).filter(Boolean));
    const stockedPairs = pairs.filter((cell) => { const k = sourceKey(cells[cell]); return k && stocked.has(k); });
    if (stockedPairs.length) {
      const near = findAvailable({ band: size.band, cup: size.cup }, {
        availableBands: [...new Set(stockedPairs.map((cell) => split(cell).band))],
        availableCups: [...new Set(stockedPairs.map((cell) => split(cell).cup))],
        availablePairs: stockedPairs,
      });
      const at = (near.candidates && near.candidates[0]) || near.nearestBeyondReach || null;
      const letters = _saCupLetters || [];
      if (at && cells[at.label] && letters.includes(at.cup) && letters.includes(size.cup)) {
        const wantKey = sourceKey(cells[at.label]);
        const shown = available.find((label) => sourceKey(label) === wantKey);
        const bandDiff = (at.band - size.band) / 2;
        const volumeDiff = bandDiff + (letters.indexOf(at.cup) - letters.indexOf(size.cup));
        // Inches of tape as every substitute is costed (src/sizeAvailability.js bandStepCost()).
        const costOf = (typeof module !== 'undefined' && module.exports) ? _saSizeAvailabilityLazyModule().bandStepCost : bandStepCost;
        closestInStock = { label: shown, cell: at.label, band: at.band, cup: at.cup, bandDiff, volumeDiff, inches: costOf(bandDiff, volumeDiff - bandDiff) };
      }
    }
  }
  if (source === 'brand-table' || answeringRecord) {
    const cellParts = chartPairs.map(split);
    const cupAt = (cup) => (_saCupLetters ? _saCupLetters.indexOf(cup) : -1);
    const cupsSeen = [...new Set(cellParts.map((c) => c.cup))].filter((cup) => cupAt(cup) !== -1).sort((a, b) => cupAt(a) - cupAt(b));
    const bandsSeen = [...new Set(cellParts.map((c) => c.band))].sort((a, b) => a - b);
    if (cupsSeen.length && bandsSeen.length && cupAt(size.cup) !== -1) {
      const cupPast = cupAt(size.cup) < cupAt(cupsSeen[0]) || cupAt(size.cup) > cupAt(cupsSeen[cupsSeen.length - 1]);
      const bandPast = size.band < bandsSeen[0] || size.band > bandsSeen[bandsSeen.length - 1];
      coverage = {
        cups: [cupsSeen[0], cupsSeen[cupsSeen.length - 1]],
        bands: [bandsSeen[0], bandsSeen[bandsSeen.length - 1]],
        past: cupPast && bandPast ? 'both' : (cupPast ? 'cup' : (bandPast ? 'band' : null)),
        // Phase 378: which end of the chart her band is past, for the "Why".
        ...(bandPast ? { bandSide: size.band < bandsSeen[0] ? 'below' : 'above' } : {}),
        // Phase 459: and which end of its cups, so the "Why" names the end she is past.
        ...(cupPast ? { cupSide: cupAt(size.cup) < cupAt(cupsSeen[0]) ? 'below' : 'above' } : {}),
      };
    }
  }
  return {
    label: pick,
    inStock: available.includes(pick),
    ...(stockedNearest && stockedNearest.label !== pick ? { closestInStockLabel: stockedNearest.label, closestInStockNamed: stockedNearest } : {}),
    coverage,
    // Phase 427: and on a listing whose own cups are known, the nearest of those named.
    ...(closestInStock && coverage && (coverage.past || Array.isArray(alphaGrid.listingCupRange)) ? { closestInStock } : {}),
    sourceLetter,
    // The listing sells the source's own letter, however it spells it ("2XL" for XXL).
    sourceLetterSold: sold[0].distance === 0,
    // Phase 458: how many letters the one named is from the source's, for its distance from
    // her size (decideAnswer.js closestWithinTwoSteps(): the cell's steps plus these).
    pickDistance: sold[0].distance,
    // Phase 373: where the brands split on that cell, its two letters.
    ...(splits[top.label] ? { sourceSplit: splits[top.label] } : {}),
    cell: top.label,
    relation: ranked.candidates && ranked.candidates[0] ? ranked.candidates[0].relation : 'beyond-reach',
    source,
  };
}

/**
 * @param {{band:number, cup:string, label:string}} baseSize - fitEngine.calculateSize() output
 * @param {string|null} styleKey - e.g. 'pushUp', null if undetected
 * @param {object} styleModifiers - parsed styleModifiers.json
 * @param {{source:'jsonld'|'heuristic', ambiguous:boolean, fullText?:string, sizeChart?:{chart:object|null}, listingChart?:Array<{label:string, pairs?:string[], ranges?:object}>, rawMeasurements?:{underbust:number, bust:number}}} detectionMeta
 * @returns {{label:string, band:number|null, cup:string|null, explanation:string, confidence:string}}
 */
/**
 * Phase 363, Part 2: a result on a listing whose band/cup options were read
 * in the lettering its own cup letters chose (content.js listingCupLetters,
 * src/cupLetterSequence.js readListingCupLettering()), for a brand declaring
 * none.
 *
 * The fact travels on confidenceFactors.listingCupLetters for the "why" line,
 * on every path. Where the letters themselves
 * could not tell and the benchmark's evidence chose the reading, a band/cup
 * size shown in it is rated Possible Match at most ('Likely fits'; Limited
 * Data until Phase 414's rule B): nothing on the page says what its E or F
 * means, which is real size doubt. A reading
 * the letters decided (UK) keeps its rating. A result that is not a fit rating
 * (not a bra size, beyond the ladder) is left as it is, as is a letter size,
 * whose letters are not cup letters.
 *
 * @param {object} result - getAdjustedSize()'s answer
 * @param {{reading:string, decidedBy:string, pastDD:string[]}|null} lettering
 * @returns {object} a new result, or the same one when there is nothing to say
 */
// Phase 414 (rule B, Dan's answer 2 at the merge of Phase 409): capped at
// Possible Match, not Limited Data. Guessed lettering is real size doubt,
// which is what Possible Match is for; decideAnswer.js
// ratedByWhatWasConfirmed() keeps the cap after it rates her own size.
const LISTING_LETTERING_CAPPED_RATINGS = _saK.RATING_LADDER.slice(0, 2);
const LISTING_LETTERING_CAP = _saK.RATING_LADDER[2];
function withListingCupLetters(result, lettering) {
  if (!result || !lettering || result.band == null) return result;
  // Phase 470: next (US)'s E only says anything about a size that prints as E.
  if (lettering.decidedBy === 'sizeGuide' && result.cup !== 'DD') return result;
  const facts = { reading: lettering.reading, decidedBy: lettering.decidedBy, pastDD: (lettering.pastDD || []).slice() };
  // Phase 367, Part 3: a lettering that extends the brand's own (decidedBy
  // 'brand', content.js) is the brand's own letters plus the ones the listing
  // added; only a size read through an added letter rests on the listing's
  // shape alone, so only that size is rated lower.
  const added = (lettering.decidedBy === 'brand' && Array.isArray(lettering.added)) ? lettering.added : null;
  if (added) {
    facts.added = added.map((a) => ({ printed: a.printed, ours: a.ours }));
    facts.brandName = lettering.brandName || null;
  }
  // Phase 454: whose sizes a store prints in UK letters, for the "Why" line.
  if (lettering.decidedBy === 'brandStore') facts.brandName = lettering.brandName || null;
  const readThroughAdded = !!(added && added.some((a) => a.ours === result.cup));
  if (added) facts.readThroughAdded = readThroughAdded;
  const capped = (lettering.decidedBy === 'evidence' || readThroughAdded) && LISTING_LETTERING_CAPPED_RATINGS.includes(result.confidence);
  return {
    ...result,
    ...(capped ? { confidence: LISTING_LETTERING_CAP } : {}),
    confidenceFactors: { ...(result.confidenceFactors || {}), listingCupLetters: capped ? { ...facts, capped: true } : facts },
  };
}

function getAdjustedSize(baseSize, styleKey, styleModifiers, detectionMeta) {
  const result = adjustedSizeFor(baseSize, styleKey, styleModifiers, detectionMeta);
  // Phase 223: on the letter-size path (usesOwnSizingTable), an attribute
  // whose rule keeps its note in the "why" line (mastectomy's certified-fitter
  // guidance) is carried on matchDetail for badgeCopy.js to lead with. Every
  // other path, and every result without such an attribute, is untouched.
  const rule = styleKey ? styleModifiers[styleKey] : null;
  if (!rule || !rule.usesOwnSizingTable) return result;
  return withHeadlineStyleNote(result, headlineStyleNoteFor(detectionMeta && detectionMeta.styleAttributes, styleModifiers, styleKey));
}

function adjustedSizeFor(baseSize, styleKey, styleModifiers, detectionMeta) {
  const rule = styleKey ? styleModifiers[styleKey] : null;
  const source = (detectionMeta && detectionMeta.source) || 'heuristic';
  const ambiguous = !!(detectionMeta && detectionMeta.ambiguous);

  // This phase's Fix 1: fitInstructionParser.js's three categories,
  // computed once and reused across every branch below. Band
  // adjustment is a real, specific, product-level claim (independent
  // of which style got detected, or whether one did at all) — same
  // "explicit claim can override a generic default" priority the
  // existing cup-magnitude override already has. Conditional/vague are
  // NEVER applied to band/cup/confidence — composeFitInstructionNote()
  // is the only place their text reaches the user, appended to
  // `explanation` (this module's existing secondary-detail surface,
  // rendered in the popup's opt-in "How Measured calculated this"
  // disclosure, not the primary recommendation).
  // Phase 382 (S7): the cup claim is read first, so the band side's vague scan
  // doesn't show an applied "runs small in the cup" again as "runs small".
  const cupInstructions = (detectionMeta && detectionMeta.fullText) ? _saParseCupInstructions(detectionMeta.fullText) : null;
  const fitInstructions = (detectionMeta && detectionMeta.fullText)
    ? _saParseFitInstructions(detectionMeta.fullText, cupInstructions && cupInstructions.cupAdjustment ? [cupInstructions.cupAdjustment.matchedText] : [])
    : null;
  // Phase 58: the cup-side equivalent. Only its tier 1 can move a size,
  // and only ever from THIS listing's own text. It is not a style default
  // under a new name: styleModifiers.json stays at zero for every style
  // per the Phase 57 audit, and nothing here reads it.
  //
  // The parser's discriminator has already run by the time this returns,
  // so an appearance claim cannot be sitting in cupAdjustment. That is
  // the guarantee the whole module exists to provide.
  const fitInstructionNote = composeFitInstructionNote(fitInstructions, cupInstructions);
  const bandAdjustment = fitInstructions && fitInstructions.bandAdjustment;
  const cupAdjustment = cupInstructions && cupInstructions.cupAdjustment;

  // This phase's Fix 1. Absent detectionMeta.styleAttributes (every
  // existing call site before this phase), this is '' and every
  // explanation below is byte-identical to what it was.
  const attributeNote = composeStyleAttributeNote(
    detectionMeta && detectionMeta.styleAttributes,
    styleModifiers,
    !!rule
  );

  // Phase 66: this garment is not sized by band and cup at all. A
  // stick-on bra has no band, and a camisole with a built-in shelf is a
  // top. Both used to classify as nothing and fall through to the
  // `!rule` branch below, which says "this is your calculated size with
  // no style-specific adjustment" — a confident band-and-cup answer for
  // a garment that has no band, and the silent wrong answer this branch
  // exists to replace.
  //
  // It still puts a real size in the label, for the same reason
  // unresolvedAlphaSizeResult() does (see RETAILER-ADAPTER-CHECKLIST.md
  // rule 7): the shopper's own calculated size is real information and
  // instructional text must never occupy the size slot. What changes is
  // that the explanation says plainly that this number does not
  // describe this product, and the confidence value carries that
  // outright rather than implying a graded fit judgement.
  // Phase 86 (item 3b). Checked FIRST, ahead of every other branch
  // including outOfScope, because this is the most fundamental failure
  // available: not "we can't rate the fit of this garment" but "we
  // cannot name this person's size at all". Every branch below assumes
  // baseSize is real, and for these shoppers it is not.
  //
  // The old behaviour was the worst combination possible. The cup was
  // clamped to K, the clamp was discarded, and the result then flowed
  // through the ordinary paths, so a 12" difference came back as a
  // specific "36K" carrying 'Great match' and the Best Match badge.
  //
  // On the headline, and RETAILER-ADAPTER-CHECKLIST.md rule 7: that rule
  // says a failure path must not put instructional text where the size
  // goes, and must fall back to the person's real calculated size. Here
  // that fallback does not exist, which is the entire finding. So the
  // label stays size-SHAPED and stops claiming precision it does not
  // have: the band is genuinely correct and kept, and the cup carries a
  // "+" meaning "at least this, and past what we can name". "36K+" is a
  // true lower bound rather than the false exact answer "36K" was.
  //
  // band and cup are deliberately left as the real (clamped) values
  // rather than nulled. A null band is this project's signal for "alpha
  // sized" and would make the popup render this as a letter size, and
  // getSisterSizes() throws on a null cup. The honest signal is the
  // explicit flag, not a hole where a value should be.
  // ITEM 5g. Checked BEFORE beyondLadder, and the ordering is the argument.
  //
  // 3b's branch below says "the band is genuinely correct and kept, and the
  // cup carries a +". That sentence is true only while the band really is
  // correct. When the BAND ladder has been exceeded it is not: the band was
  // pulled down to the top of the ladder, away from the body, and the cup was
  // then computed as `bust - band` from that wrong number. So the cup is not
  // merely unnameable here, it is INFLATED — an upper bound, in the exact
  // direction opposite to the lower bound a "+" claims. Running this case
  // through 3b's branch would print a "+" on a letter that is already too
  // large and call it a floor.
  //
  // This is the same magnification Phase 117 found in Torrid's 50J, and it
  // reaches this function through the brand-agnostic path that phase's guard
  // does not watch: measurementValidation accepts an underbust up to 60, the
  // ladder stops at 54, and an underbust of 60 with a 66 bust — a real 60DDD
  // — arrives here as 54L.
  //
  // THE LABEL NAMES THE BAND ONLY, and that is deliberate. Rule 7 of
  // RETAILER-ADAPTER-CHECKLIST.md says a failure path may not put
  // instructional text in the size slot and must fall back to something real.
  // The band is real as a lower bound — she is at least a 54 — so "54+" is a
  // true statement in size shape. The cup is not real in either direction
  // here, so it is not printed. Inventing the true band instead (60) is the
  // one thing this must not do: no source on file publishes a 60 band, and
  // minting one is the accretion item 5b removed from CUP_LETTERS.
  //
  // band and cup stay populated with the clamped values for the same reason
  // 3b gives: a null band is this project's signal for "alpha sized" and
  // getSisterSizes() throws on a null cup. The honest signal is the flag.
  //
  // PHASE 131, THE FLOOR MIRROR. The flag fires at both ends of the ladder, but
  // this copy was only ever written for the top. Below the floor every word of
  // it is backwards: the band was pulled UP, so the band shown is a ceiling, not
  // a floor, and "28+" claims the opposite of the truth. The direction is read
  // from the two numbers the flag already carries rather than a new key, so the
  // result keeps its shape. The top-of-ladder copy is unchanged byte for byte.
  if (baseSize && baseSize.beyondBandLadder) {
    // Phase 521 (Fix E, the 1.1.0 audit's F1.4, the coordinator's decision under Dan's go-ahead of
    // 2026-11-24): past the band ladder every brand shows her own beyond-ladder label, as 3.2.3 and
    // 3.2.5 give it with no brand ("54+", "≤28"), never the brand's edge band ("40+" at Hanro, "≤38"
    // at Just My Size). A brand range clamped her band (src/brandFormula.js); her honest size is the
    // ladder's end, calculateSize()'s. This changes Phase 131's rule (Chantelle's "48+").
    const ownBand = baseSize.bandClamped && typeof baseSize.honestBand === 'number' && baseSize.honestCup
      ? { band: baseSize.honestBand, cup: baseSize.honestCup }
      : null;
    if (ownBand) baseSize = Object.assign({}, baseSize, ownBand);
    const belowLadder = baseSize.trueBand < baseSize.band;
    // Phase 380, Stage 2: the reason is the "Why" too (`why`, badgeCopy.js
    // styleFitExplanation()). `explanation` renders nowhere, so under "Beyond
    // our range" the "Why" said "Bras run true to your calculated size".
    const why = belowLadder
      // Phase 433 (the final audit's S8): the same facts in her words, no memo on the method.
      ? `Your underbust puts your band at ${baseSize.trueBand}, below the smallest band Measured Size sizes, so it can't give you a cup it can trust. Your band is at most ${_saK.withArticle(baseSize.band)}. A fitter, or a brand that makes smaller bands, will get you closer.`
      : `Your underbust measures ${typeof baseSize.trueUnderbust === 'number' ? Math.round(baseSize.trueUnderbust * 100) / 100 : baseSize.trueBand}", past the largest band Measured Size sizes, so it can't give you a cup it can trust. Your band is at least ${_saK.withArticle(baseSize.band)}. A fitter, or a brand that makes larger bands, will get you closer.`;
    return {
      label: belowLadder ? `≤${baseSize.band}` : `${baseSize.band}+`,
      band: baseSize.band,
      cup: baseSize.cup,
      beyondBandLadder: true,
      trueBand: baseSize.trueBand,
      explanation: `${why}${fitInstructionNote}`,
      confidence: 'Beyond supported sizes',
      confidenceFactors: {
        source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: 0,
        matchDetail: {
          type: 'beyondBandLadder',
          floorBand: baseSize.band,
          trueBand: baseSize.trueBand,
          why,
        },
      },
      fitInstructionNote: fitInstructionNote.trim() || null,
    };
  }

  if (baseSize && baseSize.beyondLadder) {
    // Phase 518 (the 1.1.0 audit, F1.4): her own size, never the one a brand's band range
    // clamped it to (src/brandFormula.js: the range's edge band and a cup recomputed there, so
    // Hanes said "34L+" and "Your band is 34" to a 30O+). 3.2.3: the headline is her "30O+".
    const own = baseSize.bandClamped && typeof baseSize.honestBand === 'number' && baseSize.honestCup
      ? { band: baseSize.honestBand, cup: baseSize.honestCup, label: baseSize.honestLabel }
      : { band: baseSize.band, cup: baseSize.cup, label: baseSize.label };
    // Phase 433 (S8): in her words.
    const why = `Your measurements are past the cups Measured Size sizes, so it can't give you an exact size here. Your band is ${own.band}, and your cup is at least ${_saK.withArticle(own.cup)}. A fitter, or a brand that makes fuller cups, will get you closer.`;
    return {
      label: `${own.label}+`,
      band: own.band,
      cup: own.cup,
      beyondLadder: true,
      trueDifference: baseSize.trueDifference,
      explanation: `${why}${fitInstructionNote}`,
      confidence: 'Beyond supported sizes',
      confidenceFactors: {
        source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: 0,
        matchDetail: {
          type: 'beyondLadder',
          band: own.band,
          floorCup: own.cup,
          trueDifference: baseSize.trueDifference,
          // Phase 380, Stage 2: the reason is the "Why" too (above).
          why,
        },
      },
      fitInstructionNote: fitInstructionNote.trim() || null,
    };
  }

  // Phase 382 (S12): before the band clamp. A garment not sized like a bra is
  // "Not a bra size" whatever the brand's band range: checked after it,
  // Leonisa at 27"/30" on a stick-on showed "28C, Not carried here" and kept
  // the stock check. Her own size is named, not the clamped one.
  if (rule && rule.outOfScope) {
    const ownLabel = (baseSize.bandClamped && baseSize.honestLabel) ? baseSize.honestLabel : baseSize.label;
    // Phase 507 (Dan's answers, ANSWERS_507_GIRLS.md): a girls' bra listing.
    // Dan's Why alone: no calculated size and no pointer to a guide, and its
    // own rating, which src/badgeCopy.js shows as "Girls' sizes".
    const girls = rule.girlsSizes === true;
    return {
      label: ownLabel,
      band: null,
      cup: null,
      explanation: girls ? rule.note
        : `${rule.note} Your calculated size is ${ownLabel}, which is worth knowing, but check this retailer's own guide for how this particular product is sized.${fitInstructionNote}`,
      confidence: girls ? 'Sold in girls sizes' : 'Not sized like a bra',
      confidenceFactors: {
        source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: 0,
        // The rule's own note travels with the result so badgeCopy.js
        // can show it verbatim rather than composing a sentence about a
        // "<style> bra", which is the wrong shape for a garment that is
        // not one.
        matchDetail: { type: 'outOfScope', styleKey, baseLabel: ownLabel, note: rule.note },
      },
      outOfScope: true,
      fitInstructionNote: fitInstructionNote.trim() || null,
    };
  }

  // ITEM 3c: the band was clamped into this brand's own range, which means
  // this retailer does not carry this person's band at all.
  //
  // Checked AFTER beyondLadder and before everything else, and the ordering is
  // the argument. 3b's case is "we cannot name your size"; this one is "we can
  // name it, and this shop does not stock it". The first is more fundamental,
  // so it still wins when both are true. But this one still has to come before
  // every branch below, because all of them assume the band they were handed
  // describes the shopper, and here it does not.
  //
  // WHAT MAKES THIS DIFFERENT FROM 3b, AND WHY THE LABEL IS THE HONEST SIZE.
  // 3b's fallback did not exist — past the ladder there is no true answer to
  // show, which is why it shows a lower bound with a "+". Here the true answer
  // exists and is known, so RETAILER-ADAPTER-CHECKLIST.md rule 7 applies in
  // its ordinary form: fall back to the person's real calculated size. She is
  // a 46J. Printing the clamped "44L" was the bug — a specific, confident,
  // wrong size, two letters up from her real cup because the band moved two
  // inches away from her body.
  //
  // Nearby sizes are deliberately NOT suppressed the way 3b suppresses them.
  // There they were computed by stepping a ladder from a letter the shopper is
  // not, so every row was wrong. Here they come from what the listing actually
  // has in stock, and "the closest thing this shop carries" is exactly what
  // someone outside a brand's range needs next.
  // Phase 335: unless this listing is sold in letters and publishes a chart
  // of its own that reaches her. Phase 322's found-not-fixed item, read live
  // at Old Navy: its band range is [32, 42], so a 28.5"/33.5" body was
  // band-clamped and told "Not carried here", with the headline "30D" — on a
  // bralette sold XXS to 4X whose own Size Guide chart starts at a 27.25"
  // underbust and covers her outright.
  //
  // The clamp is a true statement about the wrong axis. `band_range` in
  // brands.json describes the band and cup bras a brand makes; it says
  // nothing about whether a garment sized XS/S/M/L fits, and on a letter-
  // sized listing her band is not the thing being looked up. The branch
  // below returns before the letter path further down ever runs, so the
  // chart on the page was never consulted.
  //
  // Deliberately narrow. The clamp still stands unless all three hold: the
  // style is one sold in the retailer's own sizes, the listing published its
  // own chart, and that chart actually matches her. No chart, or a chart that
  // does not reach her, and she is told "Not carried here" exactly as before
  // — which is the honest answer when nothing on the page says otherwise.
  // When it does reach her, this falls through to the letter path below, which
  // reads her honest band and cup (chartMeasurementsFor()) rather than the
  // clamped ones.
  // Phase 363: nor where another letter source answers her own size
  // (_saHonestLetterSize()). The letter path then looks up her honest size,
  // not the clamped pair, which describes a body two inches from hers: sized
  // again from it, unclamped, so every branch above answers exactly as it just
  // did, and the result carries that size (`ownLetterBase`) so the "why" line
  // names it rather than the clamped pair popup.js holds as the base size.
  // Phase 380, Stage 3: asked once, for both steps below (S27).
  const clampedPastLetterChart = !!(baseSize && baseSize.bandClamped && !_saLetterChartReaches(baseSize, rule, detectionMeta));
  const honestLetterSize = clampedPastLetterChart
    ? _saHonestLetterSize(baseSize, rule, detectionMeta)
    : null;
  if (honestLetterSize) {
    const own = adjustedSizeFor(honestLetterSize, styleKey, styleModifiers, detectionMeta);
    return { ...own, ownLetterBase: own.ownLetterBase || honestLetterSize };
  }
  if (clampedPastLetterChart) {
    const brandName = (detectionMeta && detectionMeta.brandDisplayName) || 'this brand';
    const over = baseSize.bandClamped === 'above';
    const direction = over ? 'larger than' : 'smaller than';
    const edge = over ? 'largest' : 'smallest';
    // Phase 380, Stage 2: the reason is the "Why" too (`why`), where "Not
    // carried here" had "Bras run true to your calculated size" under it.
    // Phase 478 (Dan's brief, item 1): a brand whose own stores print European labels
    // (Naturana's 70 to 110) is spoken of in them, her US size beside her own:
    // "Their smallest band is 70, and your measurements put you at a 65, so your size
    // is 65D (US 30D)." Where its labels have no band for her, in US sizes as before.
    const own = _saBrandOwnBandWords(baseSize, detectionMeta);
    const limitWords = own ? own.limit : baseSize.brandBandLimit;
    const herBandWords = own ? own.band : baseSize.honestBand;
    const herSizeWords = own ? (own.usOnly ? own.size : `${own.size} (US ${baseSize.honestLabel})`) : baseSize.honestLabel;
    const why = `Your band is ${direction} anything ${brandName} makes. Their ${edge} band is ${limitWords}, and your measurements put you at ${_saK.withArticle(herBandWords)}, so your size is ${herSizeWords}. That is worth knowing anywhere else; it just isn't a size this brand carries.`;
    return {
      label: baseSize.honestLabel,
      band: baseSize.honestBand,
      cup: baseSize.honestCup,
      bandClamped: baseSize.bandClamped,
      brandBandLimit: baseSize.brandBandLimit,
      explanation: `${why}${fitInstructionNote}`,
      confidence: "Outside this brand's range",
      confidenceFactors: {
        source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: 0,
        matchDetail: {
          type: 'bandClamped',
          direction: baseSize.bandClamped,
          brandBandLimit: baseSize.brandBandLimit,
          honestBand: baseSize.honestBand,
          honestCup: baseSize.honestCup,
          why,
        },
      },
      fitInstructionNote: fitInstructionNote.trim() || null,
    };
  }

  if (!rule) {
    // Fix 5: an unrecognized style is NOT the same situation as a
    // genuinely low-confidence result (a usesOwnSizingTable style with
    // no data, or a low-scoring getConfidence result below) — the base
    // math and any grid-availability check are still fully valid here,
    // so this gets its own distinct confidence value and explanation
    // rather than reusing 'Uncertain, check size chart' for both.
    // Phase 382 (S1, S5): the listing's own cup claim applies here as its band
    // claim always has (Phase 58: no style is privileged), and whatever a
    // claim moved is carried as the styled branch carries it, so a body below
    // band 28 is moved from her own band (decideAnswer.js reads
    // bandAdjustmentSteps; with none here, "size up" put a 26G at 30DDD, two
    // bands from her) and the "Why" says the listing moved her size.
    const claimed = listingClaimSize(baseSize, bandAdjustment, cupAdjustment, 0);
    const bandNote = bandAdjustment ? bandClaimNote(bandAdjustment, claimed.bandApplied) : '';
    const claimApplied = claimed.bandApplied || claimed.cupClaimApplied;
    return {
      label: claimed.label,
      band: claimed.band,
      cup: claimed.cup,
      explanation: "This listing doesn't say which cut this bra is, so this is your size from your measurements, with no style adjustment. It's still a solid starting point, but padding, cut, or construction details for this particular style may shift the ideal fit."
        + bandNote + fitInstructionNote,
      confidence: 'No style detected',
      // No style-specific factors exist to explain — there's no
      // adjustment being made at all, which is itself the explanation.
      // Phase 382: unless the listing's own claim moved her size.
      confidenceFactors: claimApplied ? {
        source, ambiguous, usesOwnSizingTable: false, styleKey: null, shiftMagnitude: Math.abs(claimed.cupSteps),
        matchDetail: {
          type: 'cupShift',
          styleKey: null,
          shiftDirection: Math.sign(claimed.cupSteps),
          shiftMagnitude: Math.abs(claimed.cupSteps),
          styleNote: null,
          label: claimed.label,
          baseLabel: baseSize.label,
          verifiedFormula: null,
          usedProductClaim: claimed.cupClaimApplied,
          bandAdjustmentApplied: claimed.bandApplied,
          bandAdjustmentSteps: claimed.bandApplied ? claimed.bandSteps : 0,
          cupAdjustmentApplied: claimed.cupClaimApplied,
        },
      } : null,
      // This phase's Fix 2: fitInstructionNote exposed as its OWN
      // field (not just baked into `explanation`'s prose) so a caller
      // that wants to show it as a distinct, separately-labeled step
      // (the calculation panel's "Also note") doesn't have to parse it
      // back out of a concatenated string. Purely additive — every
      // existing `explanation` consumer/test is unaffected.
      fitInstructionNote: fitInstructionNote.trim() || null,
      // This phase's Fix 4: the non-competing attributes as their
      // OWN field. They used to be spliced into `explanation`, which
      // popup.js renders nowhere at all, so the work was invisible.
      // The always-visible "why" line stays one clean sentence; this
      // belongs in the calculation panel that exists for the fuller
      // picture.
      styleAttributeNote: attributeNote || null,
    };
  }

  if (rule.usesOwnSizingTable) {
    // Phase 260: a listing sold in the brand's own numbered sizes answers from
    // its own "Brand Size" chart only. Neither the letter-chart pools below nor
    // the brand's alpha_size_table may stand in: Phase 256 found that the
    // brand's one recorded table is wrong for DD and DDD on some of its lines.
    if (rule.answersFromListingBrandSizeChart) {
      return listingBrandSizeResult(baseSize, rule, styleKey, ambiguous, source, detectionMeta, fitInstructionNote, attributeNote);
    }
    // Fix 3: a real per-listing chart read directly off THIS page by a
    // named adapter (e.g. retailerAdapters/oldNavy.js's prose parser)
    // outranks both the generic Tier 1/2/3 grid chart and the static
    // styleModifiers.json table — it's the most specific, most
    // verified source available. Its bucket shape (label/pairs or
    // label/ranges) is genuinely different from the flat {band}{cup}
    // table below, so it needs its own matcher (src/chartMatcher.js)
    // rather than lookupFlatSizeTable. Confidence for this path comes
    // from getChartConfidence()'s position-dominant model (Fix 2),
    // NOT getConfidence() below — a clean, centered real-chart match
    // deserves to reach "Good match," which getConfidence()'s
    // style-detection heuristic structurally can't do for any
    // usesOwnSizingTable style (see its shiftMagnitude comment).
    const listingBuckets = detectionMeta && detectionMeta.listingChart;
    let failedListingChartQuality = null;
    if (listingBuckets && listingBuckets.length) {
      // Both measurement shapes chartMatcher.js supports are passed
      // together, unconditionally — a `pairs` chart (Old Navy) only
      // reads band/cup/sisterPairs, a `ranges` chart (Target/Auden)
      // only reads underbust/bust; each bucket type ignores whatever
      // it doesn't need, so this call site doesn't need to know which
      // shape any given adapter's chart uses.
      // Phase 335: built by chartMeasurementsFor(), which the band-clamp
      // branch above also calls, so a body whose band this brand does not
      // carry is matched on her honest band and cup rather than the clamped
      // pair — and on exactly the inputs that branch stood down for.
      const chartMeasurements = chartMeasurementsFor(baseSize, detectionMeta);
      // Phase 433 (S-2): a tie between two rows goes to the larger one in stock here, then the larger one it sells.
      const matchResult = _saMatchMeasurementsToChart(chartMeasurements, listingBuckets, { sold: detectionMeta.listingLetters || null, inStock: detectionMeta.listingLettersInStock || null });

      // Phase 335: a two-letter row is not a size, and is never the answer.
      //
      // Auden's chart prints "M/L" and "L/XL" in its "Bralette & Cami Size"
      // column, and Target sells neither: that listing's own options are XS,
      // S, M, L, XL, XXL, 1X and 2X. A body landing on one of those rows was
      // headlined "M/L" anyway, which is Phase 322's third unexplained case,
      // read live at 34"/40.5" on three Auden listings. The size then failed
      // its own availability lookup, so the card showed a greyed size the
      // shopper cannot buy, with no badge and no "why" line beside it.
      //
      // This is the refusal lookupFlatSizeTable() has made for a compound
      // CELL since Phase 20, and that chartMatcher.js's boundaryAlternate()
      // already makes for a compound row it might otherwise name (Phase 322):
      // when the source names two sizes and cannot say which, name neither.
      // The sentence and the failureKind are that path's own, unchanged.
      //
      // Deliberately not resolved to one letter, and deliberately not passed
      // down to the brand's own alpha table either: this listing's own chart
      // is the most specific source there is, and it answered "M or L". A
      // less specific table overriding that would be the same borrowing
      // Phase 260 closed off.
      // Phase 369: unless the listing sells that very pair as one option (a
      // bralette sold XS/S, S/M and L/XL, read off the page by
      // src/listingSizeChart.js). There the row is a size, not two.
      const soldAsOneOption = Array.isArray(detectionMeta.listingLetters)
        && detectionMeta.listingLetters.map(String).includes(String(matchResult.bucket && matchResult.bucket.label));
      if (matchResult.matched && String(matchResult.bucket.label || '').includes('/') && !soldAsOneOption) {
        return unresolvedAlphaSizeResult(
          baseSize, rule, styleKey,
          "This retailer's own chart lists a combined range for your size rather than one clear letter.",
          fitInstructionNote,
          { failedTable: "this listing's own chart", failureKind: 'compound cell', compoundRow: matchResult.bucket.label },
          _saChartQualityFor(matchResult),
          null
        );
      }

      if (matchResult.matched) {
        // Phase 322: the other letter this chart puts her next to, when her
        // own measurements are why the match is not a confident one. Copy
        // only; the rating above is unchanged.
        const boundaryAlternate = _saBoundaryAlternate(chartMeasurements, listingBuckets, matchResult);
        // Phase 335: `score` is destructured too. It is the number this
        // badge's own tier came from, and carrying it into matchDetail below
        // is what lets the "why" sentence describe the rating the shopper is
        // actually looking at rather than re-deciding from the raw position.
        const { confidence: chartConfidence, chartQuality, score: chartScore } = _saGetChartConfidence(matchResult, 'clean');
        const label = matchResult.bucket.label;
        // Phase 380, Stage 4, item 7a (Dan's decision, with item 2): a list
        // chart matched through her true sister size, where her own band is on
        // none of its rows, is one band past the chart's edge: Limited Data, and
        // said so, as a brand letter chart one band past its edge. A letter out
        // of reason for her is refused (letterWithinReason()).
        const chartBands = listingBuckets.flatMap((b) => (Array.isArray(b.pairs) ? b.pairs : []))
          .map((p) => /^(\d+)/.exec(String(p))).filter(Boolean).map((m) => Number(m[1]));
        const pastChartEdge = (matchResult.pairMatchType === 'sister' && chartBands.length
          && (chartMeasurements.band < Math.min(...chartBands) || chartMeasurements.band > Math.max(...chartBands)))
          ? { direction: chartMeasurements.band < Math.min(...chartBands) ? 'smaller' : 'larger' }
          : null;
        if (pastChartEdge && !(_saLetterConsensus ? _saLetterConsensus.letterWithinReason : letterWithinReason)(label, { band: chartMeasurements.band, cup: chartMeasurements.cup })) {
          return unresolvedAlphaSizeResult(
            baseSize, rule, styleKey,
            "This listing's own size chart starts past your band, and its nearest size is too far from your measurements to give.",
            fitInstructionNote,
            { failedTable: "this listing's own chart", failureKind: 'band outside chart' },
            _saChartQualityFor(matchResult),
            null
          );
        }
        const confidence = pastChartEdge && ['Great match', 'Good match', 'Likely fits'].includes(chartConfidence)
          ? 'Uncertain, check size chart' : chartConfidence;
        // Phase 335: her honest size when the band was clamped, since that is
        // the size this chart was matched on. `baseSize.label` is the clamped
        // pair, which she is not, and naming it here would have this sentence
        // report a size two inches from her body as her own.
        const baseLabelForChart = baseSize.bandClamped ? baseSize.honestLabel : baseSize.label;
        let explanation = `${rule.note} Your base size (${baseLabelForChart}) matches this listing's own size chart as ${_saK.withArticle(label)}.`;
        if (matchResult.pairMatchType === 'sister') {
          explanation += " (Based on a true sister size of your calculated size, since your exact size isn't one of this chart's listed combinations.)";
        }
        if (matchResult.ambiguous) explanation += ` ${matchResult.note}`;
        explanation += fitInstructionNote;

        return {
          label,
          band: null,
          cup: null,
          explanation,
          confidence,
          // How much chart this listing published, as its own signal
          // beside the fit rating rather than folded into it. Only this
          // branch can carry it: it is the only one where a real
          // per-listing chart was actually read and matched.
          chartQuality,
          confidenceFactors: {
            source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
            // Fix 3: the REAL chart-match detail (which dimensions were
            // checked, how centered the match was, whether it was an
            // exact or sister-size match) — this is what lets the
            // consumer-facing "why" explanation describe THIS specific
            // product's real position in the retailer's own chart,
            // rather than generic boilerplate keyed only to the label.
            matchDetail: {
              type: 'chartMatch',
              matchType: matchResult.matchType,
              pairMatchType: matchResult.pairMatchType,
              // Phase 447: the sister size the list names for her, which the card names.
              ...(matchResult.sisterListed ? { sisterListed: matchResult.sisterListed } : {}),
              dimensionPositions: matchResult.dimensionPositions,
              // Phase 335: the score getChartConfidence() rated this match
              // at, penalties included. dimensionPositions above is the raw
              // input to it and stays for everything that reads a single
              // dimension; this is the number the badge was decided by.
              chartScore,
              ambiguousChart: matchResult.ambiguous,
              // Phase 23: this chart had no bucket actually containing
              // these measurements; the closest adjacent size was used.
              // Real, retailer-specific evidence, but the copy must not
              // imply the chart confirmed this size outright.
              nearestMatch: !!matchResult.nearestMatch,
              // Phase 373: how far outside that size she is, which the "why"
              // line names.
              ...(matchResult.nearestMatch ? { nearestMisses: matchResult.nearestMisses || [] } : {}),
              // Phase 322: {label, direction} or null; badgeCopy.js names it.
              boundaryAlternate,
              // Phase 382 (C1): another size exactly as close, which the copy
              // then never calls the farther one.
              ...(matchResult.tiedWith ? { tiedWith: matchResult.tiedWith } : {}),
              // Phase 382 (C7): a matched range 4" or wider, which lowers the
              // rating however central she is; the "why" line then says the
              // range is wide, not that she is near its edge.
              ...(Object.values(matchResult.rangeWidths || {}).some((w) => w >= _saK.WIDE_RANGE_INCHES) ? { wideRange: true } : {}),
              bucketLabel: label,
              // Phase 335: the band and cup this chart was actually matched
              // on, which for a band-clamped body is her honest pair, not the
              // clamped one. Same reason as baseLabelForChart above.
              baseBand: chartMeasurements.band,
              baseCup: chartMeasurements.cup,
              // Phase 380, Stage 4, item 7a: her band one past the chart's edge.
              ...(pastChartEdge ? { pastChartEdge } : {}),
            },
          },
          // Phase 23 Fix 2: the letters THIS chart actually lists, so a
          // caller can offer a real adjacent-size suggestion without
          // ever inventing a size the source never mentioned.
          // Phase 447: the letters of the chart that answered, where the listing
          // prints both bra-size lines and measurements, each once.
          alphaSequence: [...new Set(_saChartForHer(chartMeasurements, listingBuckets).map((b) => b.label))],
          fitInstructionNote: fitInstructionNote.trim() || null,
      // This phase's Fix 4: the non-competing attributes as their
      // OWN field. They used to be spliced into `explanation`, which
      // popup.js renders nowhere at all, so the work was invisible.
      // The always-visible "why" line stays one clean sentence; this
      // belongs in the calculation panel that exists for the fuller
      // picture.
      styleAttributeNote: attributeNote || null,
        };
      }
      // Phase 373, Part 1 (Dan's decision): a body outside every range of
      // this listing's own chart, and too far from all of them for the near
      // miss above to reach (NEAR_MISS_TOLERANCE_INCHES), is refused here, with
      // the chart's closest size named. The chart spoke: it has no size for
      // her, and a less specific table answering instead would contradict it,
      // as Phase 363 already holds for the usual letter. A `pairs` chart has
      // no distance to be outside by, and still falls through below.
      if (matchResult.outsideChart) {
        return listingChartOutsideResult(baseSize, styleKey, source, ambiguous, matchResult.outsideChart, detectionMeta, fitInstructionNote);
      }
      // A real chart was found but nothing on it covers this user's
      // size (or its sister sizes) — fall through to the flat-table
      // path below rather than dead-ending on a partial read.
      //
      // The chart is still a fact about this listing, though, and losing
      // it here is how the badge could end up reading Limited Data with
      // nothing beside it explaining why. Carried forward so that if the
      // fall-through also comes up empty, the two lines say the same
      // thing. If the published table DOES resolve it, this is dropped:
      // the result then came from that table, not from this chart.
      failedListingChartQuality = _saChartQualityFor(matchResult);
    }

    // The real fallback chain for an alpha-sized style, most-specific
    // first: (1) a named adapter's own per-listing chart for THIS exact
    // product (handled above), (2) a live chart read off THIS page
    // (src/sizeDataExtractor.js's Tier 1/2/3 result), and only then
    // (3) this retailer's own verified alpha table from brands.json.
    //
    // Phase 40: step 3 is now THIS retailer's own verified alpha table from
    // brands.json, and there is no step 4.
    //
    // It used to be styleModifiers.json's bralette.sizeTable, which is
    // Victoria's Secret's own published chart, handed to every retailer as a
    // "general reference". Phase 36 found that and fixed the labelling;
    // retiring the borrowing itself is what this phase does. The consequences
    // were not cosmetic: every compound cell in VS's chart is a DD cup that
    // exists only because VS runs two overlapping bralette lines, so a
    // DD-cup shopper on any other retailer hit a dead end caused entirely by
    // a different brand's catalogue. VS and ThirdLove, the only two retailers
    // found publishing a real per-cell grid, disagree by roughly four size
    // steps at 34DD, so there was never a universal answer to borrow.
    //
    // Both remaining sources are this retailer's own data, so neither is
    // "borrowed" and neither needs the reference-fallback hedging that used
    // to apply here. What still differs is how the data was obtained, which
    // is what fromPublishedTable records.
    const liveChart = detectionMeta && detectionMeta.sizeChart && detectionMeta.sizeChart.chart;
    const brandTable = (detectionMeta && detectionMeta.brandAlphaTable) || null;
    const table = liveChart || brandTable;
    const fromPublishedTable = !liveChart;

    // Phase 355: the brand's own letter sizes that each cover a band and cup
    // range (brands.json cup_group_sizes), on a listing that sells them. Only
    // where neither a chart read off this listing nor the brand's letter
    // table (through its own gates, Phase 61's included) answers, so every
    // size those give today is unchanged. popup.js hands over no record that
    // is held, and none for a listing that does not sell its labels.
    const cupGroupListing = (!liveChart && detectionMeta && detectionMeta.brandCupGroupSizes) || null;
    const cupGroupHit = (cupGroupListing && !_saBrandLetterTableAnswers(baseSize, rule, brandTable, detectionMeta && detectionMeta.rawMeasurements))
      ? lookupCupGroupSize(baseSize.band, baseSize.cup, cupGroupListing, (detectionMeta && detectionMeta.listingLettersInStock) || null)
      : null;
    if (cupGroupHit) {
      const label = cupGroupHit.label;
      return {
        label,
        band: null,
        cup: null,
        // PHASE 357: a record read from a tool on the listing itself says so.
        explanation: `${rule.note} Your base size (${baseSize.label}) is ${_saK.withArticle(cupGroupHit.printedLabel)} on this retailer's own conversion from band and cup sizes to the letter sizes this listing sells. ${cupGroupListing.onListingPage ? "This comes from this retailer's own size conversion tool, the one on this listing's page." : "This comes from this retailer's own published sizing rather than from this listing's page."}${fitInstructionNote}`,
        // The cap every published letter table takes (see the table branch
        // below): this retailer's own data, not read off this listing.
        // PHASE 435: and Strong Match where the record passed the answer-key
        // gate (letterChartPassedGate(), Phase 430's rule, as a letter table
        // does), Best with her size's stock confirmed (decideAnswer.js
        // ratedByAPassedLetterChart(), from `gatePassed`).
        confidence: letterChartPassedGate(cupGroupListing.table) ? 'Good match' : 'Likely fits',
        detailQuality: detailQualityFor(ambiguous, source),
        confidenceFactors: {
          source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
          matchDetail: {
            type: 'staticTable',
            styleKey,
            bucketLabel: label,
            fromPublishedTable: true,
            cupGroupSize: { cell: cupGroupHit.cell, printedLabel: cupGroupHit.printedLabel, ...(cupGroupListing.onListingPage ? { onListingPage: true } : {}) },
            ...(letterChartPassedGate(cupGroupListing.table) ? { gatePassed: true } : {}),
          },
        },
        // The record's own sizes, the only ones it can suggest as neighbours.
        alphaSequence: Object.keys(cupGroupListing.table.sizes).filter((l) => !l.startsWith('_'))
          .map((l) => (cupGroupListing.canonical || {})[l] || l),
        fitInstructionNote: fitInstructionNote.trim() || null,
        styleAttributeNote: attributeNote || null,
      };
    }

    if (!table) {
      // Phase 509: a brand whose own chart sizes by bust (`bust_chart`), where no chart of this listing's spoke and no
      // cup-group record is in play: her bust on that chart gives the letter, or refuses past it (_saReadBustChart()).
      const bustRead = (!(listingBuckets && listingBuckets.length) && !cupGroupListing) ? _saReadBustChart(detectionMeta) : null;
      if (bustRead) {
        return bustRead.ok
          ? bustReaderResult(bustRead, baseSize, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote)
          : bustChartGapResult(baseSize, styleKey, source, ambiguous, bustRead, detectionMeta, fitInstructionNote);
      }
      // Phase 363, Part 1: the usual letter, where nothing stronger exists at
      // all. Not where this listing published a chart of its own that did not
      // reach her (it spoke, and the usual letter would contradict it), and not
      // where the brand has a cup-group record that does not list her size.
      // Phase 457: unless that record names only some sizes and says so
      // (letterConsensus.js cupGroupLeavesUsualLetter(): Araks's fits).
      const usualAsked = !(listingBuckets && listingBuckets.length)
        && (!cupGroupListing || cupGroupListing.table.usual_letter_where_it_names_none === true);
      const usual = usualAsked
        ? usualLetterFor(baseSize, detectionMeta)
        : null;
      // Phase 424 (Dan's decision, 2026-10-12): a brand whose letter chart is
      // on record but couldn't be wired gets the usual letter, unless the
      // record clearly puts her in a different letter: one other letter is
      // given (Limited Data), two or more refuse with the closest named.
      const recorded = usualAsked ? recordedLetterAnswer(baseSize, usual, detectionMeta) : null;
      if (recorded && recorded.verdict === 'letter') {
        const result = recordedChartLetterResult(recorded, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote);
        return (recorded.keySize.label === baseSize.label) ? result : { ...result, ownLetterBase: recorded.keySize };
      }
      // Phase 458 (Dan's standing rule, reversing 424.2's refusal): two or more
      // letters from the brand's own charts, none the usual one, and all sold
      // here: one is picked (pickBetweenSizes()), by the brand's own advice, else
      // by her bust against each letter's range on those charts.
      if (recorded && recorded.verdict === 'refuse' && !recorded.notSold) {
        const ranges = {};
        for (const chart of ((detectionMeta.brandLetterRecord && detectionMeta.brandLetterRecord.charts) || [])) {
          if (!chart || !chart.flat || !recorded.charts.includes(chart.name)) continue;
          for (const [letter, r] of Object.entries(_saLetterRanges(chart.flat))) {
            if (!ranges[letter]) ranges[letter] = { bands: [], busts: [] };
            ranges[letter].bands.push(...r.bands);
            ranges[letter].busts.push(...r.busts);
          }
        }
        const pick = pickBetweenSizes({
          size: recorded.keySize,
          letters: recorded.letters,
          ranges,
          advice: (detectionMeta && detectionMeta.brandBetweenSizesAdvice) || null,
          usual: usual ? usual.label : null,
        });
        // Phase 459 (Dan's answer 4 at the merge of Phase 458): charts a letter or more apart
        // (Harper Wilde's L or XXL) are picked the same way, by her bust, where Phase 458 refused.
        if (pick) {
          const result = betweenSizesResult(pick, recorded.keySize, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote, 'recorded');
          return (recorded.keySize.label === baseSize.label) ? result : { ...result, ownLetterBase: recorded.keySize };
        }
      }
      if (recorded && recorded.verdict === 'refuse') {
        const brand = (detectionMeta && detectionMeta.brandDisplayName) || 'This brand';
        return unresolvedAlphaSizeResult(
          baseSize, rule, styleKey,
          recorded.notSold
            // Phase 433: "on record" was a note to ourselves.
            ? `${possessive(brand)} own size chart gives your size as ${recorded.letters[0]}, which this listing doesn't sell.`
            : `${possessive(brand)} own size charts give your size as ${listWithOr(recorded.letters)}, not the usual conversion's letter, and don't say which.`,
          fitInstructionNote,
          { failedTable: "this brand's own letter charts on record", failureKind: recorded.notSold ? 'recorded letter not sold' : 'recorded charts differ', recordedLetters: recorded.letters, recordedCharts: recorded.charts, keySize: recorded.keySize },
          failedListingChartQuality
        );
      }
      if (usual) {
        // Phase 188's credit for the brand chart that gave her size, kept for
        // the panel, only where that chart gave the very size looked up: not
        // past a clamp, and not where a brand's own band rule sized her
        // differently from the standard size the letter is looked up by. The
        // result then carries the size looked up (ownLetterBase), so the "why"
        // line names it.
        const key = usual.keySize;
        const sameSize = key.label === baseSize.label && !baseSize.pastClamp;
        const result = letterConsensusResult(key, rule, styleKey, source, ambiguous, usual, detectionMeta, fitInstructionNote, attributeNote);
        return (key.label === baseSize.label) ? result : { ...result, ownLetterBase: key };
      }
      // Phase 40's honest empty state, deliberately distinct from both
      // messages it replaces. "Compound cell" implied the shopper's own size
      // was ambiguous; "borrowed chart does not apply" implied a borrowed
      // chart had been consulted at all. Neither is true here: nothing was
      // consulted, because there is nothing verified to consult.
      return unresolvedAlphaSizeResult(
        baseSize, rule, styleKey,
        // Phase 433: in her words, no note on what we do or don't have yet.
        "There's no letter size chart to go by for this listing, so this is your band and cup size from your measurements.",
        fitInstructionNote,
        { failedTable: 'no verified table for this retailer', failureKind: 'no verified conversion' },
        failedListingChartQuality
      );
    }

    // Phase 222: a rule declaring publishedTableOnlyForVerifiedCups
    // (listingLetterSized) is a bra calculated in band and cup but sold in
    // letters. That is Phase 61's reverse-projection case, not the garment a
    // retailer's letter table was built for, so a PUBLISHED table answers it
    // only for a cup that table's reverseProjectionVerifiedCups lists, through
    // projectVerifiedAlphaLabel(), the same opt-in Phase 61 requires. ThirdLove's
    // D and fuller cups disagreed with its own conversion widget, and every
    // other table declares no verified cup. A chart read off this listing
    // answers as it would for any letter-sized style.
    // PHASE 296: this asked projectVerifiedAlphaLabel() for a LABEL and read a
    // null as "this cup is not verified", which conflates three different
    // reasons that function returns null: the cup really is unverified, the
    // cup is verified but the chart has no cell at this band, and the cup is
    // verified and the cell is COMPOUND. Only the first is what this message
    // says. The other two were already reachable before this phase -- ThirdLove
    // declares cup A verified and its chart has no 30A, 32A or 38A to 46A cell,
    // so a real 30A shopper was told her cup was unverified when it is the one
    // cup ThirdLove's own conversion widget confirmed -- and Phase 296's
    // compound cells at Blush's 38DD and 38DDD make the third reachable too.
    // So the gate now asks the question it means: is this CUP LETTER verified.
    // A verified cup whose cell is missing or compound falls through to the two
    // branches below, which name the real reason.
    const cupVerified = !!table.reverseProjectionVerifiedCups
      && Array.isArray(table.reverseProjectionVerifiedCups)
      && table.reverseProjectionVerifiedCups.includes(baseSize.cup);
    // Phase 301: a measurement_rule table has no cells, so there is no cup to
    // verify. It answers from the shopper's own measurements through the
    // brand's own calculator (lookupMeasurementAlphaRule), or refuses.
    const measurementRule = fromPublishedTable ? activeMeasurementRule(table) : null;
    const measured = measurementRule
      ? lookupMeasurementAlphaRule(detectionMeta && detectionMeta.rawMeasurements, measurementRule)
      : null;
    // Phase 332: an underbust-only chart that gives no one letter for this
    // body (the 30-32" gap, a shared row endpoint, or past either end) names
    // no size, rather than falling back to a band/cup size the brand labels
    // differently.
    const underbustRefusal = (measurementRule && Array.isArray(measurementRule.underbust_rows) && !measured)
      ? readUnderbustLetterRows(detectionMeta && detectionMeta.rawMeasurements, measurementRule)
      : null;
    // Phase 458 (Dan's standing rule, reversing Phase 339's "neither is picked"):
    // her underbust where two rows meet is between two sizes, and one is picked.
    // The chart has no bust, so the row nearer the letter most brands' charts give
    // her size, else the larger (pickBetweenSizes()).
    // In the gap between two printed rows (Bluebella's 30.01 to 31.99 inches) she
    // is between those two sizes too; past either end she isn't, and is refused.
    if (underbustRefusal && (underbustRefusal.refused === 'two-rows' || underbustRefusal.refused === 'gap') && Array.isArray(underbustRefusal.rows) && underbustRefusal.rows.length === 2) {
      const usualHit = baseSize && baseSize.band != null ? _saLetterConsensusFor(baseSize.band, baseSize.cup, null, null) : null;
      const pick = pickBetweenSizes({
        size: baseSize,
        letters: underbustRefusal.rows.map((r) => r.label),
        ranges: null,
        advice: (detectionMeta && detectionMeta.brandBetweenSizesAdvice) || null,
        usual: usualHit ? usualHit.label : null,
      });
      if (pick) {
        const result = betweenSizesResult(pick, baseSize, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote, 'rows');
        const factors = result.confidenceFactors;
        return {
          ...result,
          confidenceFactors: { ...factors, matchDetail: { ...factors.matchDetail, underbust: underbustRefusal.underbust, rows: underbustRefusal.rows.map((r) => ({ label: r.label, min: r.min, max: r.max })) } },
        };
      }
    }
    if (underbustRefusal && underbustRefusal.refused) {
      return underbustChartGapResult(baseSize, styleKey, source, ambiguous, underbustRefusal, detectionMeta, fitInstructionNote);
    }
    // Phase 366, Part 5: a brand's letter table that its own letter listings
    // open (Pepper's Size Chart, served in the HTML of all five of its alpha
    // bra styles; Curvy Couture's Alpha+ Size Chart, opened by Size Guide on its
    // alpha PDPs) is the chart this listing prints, which the gate's own note
    // says answers directly. Declared per table, never assumed.
    const openedByItsLetterListings = fromPublishedTable && openedByLetterListings(table);
    if (rule.publishedTableOnlyForVerifiedCups && fromPublishedTable && !cupVerified && !measurementRule && !openedByItsLetterListings) {
      // Phase 435: a brand whose cup-group record answers such a bra (ThirdLove's
      // conversion, option A) answered every size it converts above; this one it
      // doesn't convert, which is what is said, not that a cup isn't verified.
      if (cupGroupListing && cupGroupAnswersBandCupNamedBras(cupGroupListing.table)) {
        const brand = (detectionMeta && detectionMeta.brandDisplayName) || 'This brand';
        return unresolvedAlphaSizeResult(
          baseSize, rule, styleKey,
          `${_saPossessive(brand)} own size conversion has no letter size for ${baseSize.label}, so this is your band and cup size from your measurements.`,
          fitInstructionNote,
          { failedTable: "this retailer's own size conversion", failureKind: 'not on the brand conversion' },
          failedListingChartQuality
        );
      }
      return unresolvedAlphaSizeResult(
        baseSize, rule, styleKey,
        "This listing's own size chart couldn't be read, and the store's letter chart isn't known to fit band-and-cup bras in your cup, so this is your band and cup size from your measurements.",
        fitInstructionNote,
        { failedTable: "this retailer's published chart", failureKind: 'cup not verified for band/cup bras' },
        failedListingChartQuality
      );
    }

    const { label: rawLabel, clampedBand, malformed } = measurementRule
      ? { label: measured ? measured.label : null, clampedBand: null, malformed: false }
      : lookupFlatSizeTable(baseSize.band, baseSize.cup, table);
    // Phase 380, Stage 4, item 1: a two-size cell of the brand's own chart gives
    // her both, and stock picks one (_saTwoSizeCell()).
    // Phase 429 (Dan's answer 3 at the merge of Phase 428): and a paired cell
    // ("M/L", FP Movement's chart) on a listing that sells the two letters
    // singly, the same way (_saPairedCell()).
    const twoSizes = (malformed && fromPublishedTable)
      ? _saTwoSizeCell(table.flat[`${clampedBand || baseSize.band}${baseSize.cup}`], detectionMeta)
      : (fromPublishedTable && !measurementRule ? _saPairedCell(rawLabel, detectionMeta) : null);
    // Phase 431 (Dan's answer 6 at the merge of Phase 429): a cell naming one
    // size twice, a letter and its plus size ("XXL/1X", Champion's chart;
    // "XL/1X", Reebok's), is that one size, under whichever name the listing's
    // own option uses, at the table's own rating (_saLetterPlusCell()).
    const letterPlus = (!twoSizes && fromPublishedTable && !measurementRule) ? _saLetterPlusCell(rawLabel, detectionMeta) : null;
    // Phase 380, Stage 4, item 2 (Dan's decision): one band past the chart's
    // edge, the chart's size for her true sister size at its edge band (the same
    // cup volume), at Limited Data and saying so, where the letter passes the
    // letter sanity check (letterConsensus.js letterWithinReason()). Two or more
    // bands past it, or a letter out of reason, is still refused (below).
    const edgeSize = (clampedBand && fromPublishedTable && !measurementRule && Math.abs(baseSize.band - clampedBand) === 2)
      ? _saChartEdgeSize(table, baseSize, clampedBand, detectionMeta)
      : null;

    // Phase 21 Part 1 (real regression this phase fixes): a
    // compound/malformed cell (Phase 20's fix, see lookupFlatSizeTable())
    // and a cup this chart simply doesn't list both used to dead-end on
    // instructional text ("See size chart" / "Not available in this
    // size") IN THE HEADLINE SLOT — telling someone to go read the chart
    // themselves is the exact outcome this extension exists to prevent.
    // Both now fall through to the person's own real, calculated band
    // and cup size, which is still a concrete number they can act on.
    //
    // This phase's Fix 2 (real, deterministically reproduced): both
    // messages below used to blame "this retailer" unconditionally,
    // even when the table that actually failed was the borrowed general
    // reference chart rather than anything this retailer published.
    // That is the same misattribution Phase 20 and Phase 21 were both
    // about, surviving in the failure copy after being fixed in the
    // success copy.
    //
    // It matters concretely, and it is not rare. Every compound cell in
    // the reference table is a DD cup (32DD, 34DD, 36DD, 38DD), so a
    // DD-cup shopper on ANY alpha-sized product whose own chart could
    // not be read lands here every single time, deterministically,
    // independent of caching and of any modal timing. They were then
    // told their retailer publishes no clear conversion, when in fact
    // this app never managed to read that retailer's chart at all and
    // fell back to a chart from a different brand that does not cover
    // DD cups. Naming the real source is what makes the next report
    // diagnosable instead of another round of elimination.
    // Phase 40. Both remaining tables belong to THIS retailer, so a
    // compound cell is now genuinely a statement about this retailer's own
    // sizing rather than an artifact of whose chart got borrowed. The
    // separate "borrowed chart does not apply" outcome that Phase 36 added,
    // and Phase 37 fixed for unadaptered sites, is gone with the borrowing
    // that caused it.
    //
    // Still deliberately NOT resolved to a number. A compound cell is the
    // retailer declining to pick between two of its own overlapping lines
    // (VS's standard and Curvy bralettes are the case this project has
    // measured), and there is no consensus value to substitute: VS and
    // ThirdLove, the only two retailers found publishing a real per-cell
    // grid, disagree by roughly four size steps at 34DD.
    if (malformed && !twoSizes && !edgeSize) {
      return unresolvedAlphaSizeResult(
        baseSize, rule, styleKey,
        fromPublishedTable
          ? "This listing's own size chart couldn't be read, and this retailer's published chart lists a combined range for your size rather than one clear letter."
          : "This retailer's own chart lists a combined range for your size rather than one clear letter.",
        fitInstructionNote,
        { failedTable: fromPublishedTable ? "this retailer's published chart" : "this retailer's own chart", failureKind: 'compound cell' },
        failedListingChartQuality
      );
    }
    // Phase 378, Part 3.7 (Dan's decision, from Phase 376's sanity check): her
    // band outside the bands the brand's own letter chart covers is refused, as
    // a chart that stops before her cup is (Phase 366's Pepper, Phase 371's
    // standing decision): no letter is looked up at the chart's edge, and the
    // usual conversion does not stand in for a brand whose own chart does not
    // reach her. A 28D is not HATCH's M because its chart starts at 30. The
    // popup names the range and the closest size in stock
    // (closestLetterBeyondSources()).
    if (clampedBand && fromPublishedTable && !measurementRule && !edgeSize) {
      return unresolvedAlphaSizeResult(
        baseSize, rule, styleKey,
        `This brand's own letter-size chart covers bands ${table.bandRange[0]} to ${table.bandRange[1]}, and your band, ${baseSize.band}, is outside it.`,
        fitInstructionNote,
        { failedTable: "this brand's own letter-size chart", failureKind: 'band outside chart' },
        failedListingChartQuality
      );
    }
    // Phase 458 (Dan's standing rule): the brand's own letter chart has no cell for
    // her size, inside the cups the brand makes, but one letter of it holds her band
    // and the next one up or down her bust (Calvin Klein's chart, 32DDD: S holds band
    // 32, M busts 37 to 38): she is between those two, and one is picked
    // (pickBetweenSizes()). Two letters apart or more, or her bust past every letter's,
    // isn't between two sizes, and is refused as before.
    const between = (!rawLabel && !twoSizes && !edgeSize && fromPublishedTable && !measurementRule && table.flat)
      ? _saBetweenOnTable(baseSize, table, detectionMeta)
      : null;
    if (between) {
      return betweenSizesResult(between, baseSize, rule, styleKey, source, ambiguous, detectionMeta, fitInstructionNote, attributeNote, 'table');
    }
    if (!rawLabel && !twoSizes && !edgeSize) {
      return unresolvedAlphaSizeResult(
        baseSize, rule, styleKey,
        fromPublishedTable
          ? "This listing's own size chart couldn't be read, and this retailer's published chart doesn't cover your size."
          : "This retailer's sizing information doesn't cover your size.",
        fitInstructionNote,
        { failedTable: fromPublishedTable ? "this retailer's published chart" : "this retailer's own chart", failureKind: 'size not listed' },
        failedListingChartQuality
      );
    }

    const label = edgeSize ? edgeSize.label : (twoSizes ? twoSizes.label : (letterPlus ? letterPlus.label : rawLabel));
    // Phase 301: a measurement_rule answer never came from the base size, and
    // saying "38B maps to an XL" would state a mapping that exists nowhere.
    // Phase 332: nor does an underbust-only chart's, which read one row.
    let explanation;
    if (measured && measured.underbustRow) {
      explanation = `${rule.note} Your underbust, ${Math.round(measured.underbust * 100) / 100}", is in the ${measured.underbustRow.min}-${measured.underbustRow.max}" row of this retailer's own size chart, which it sells as ${label}.`;
    } else if (measured && measured.gridCell) {
      // Phase 370: a grid chart read one row and one column.
      const g = measured.gridCell;
      const unit = g.unit === 'cm' ? ' cm' : '"';
      explanation = `${rule.note} Your underbust and bust fall in the ${g.underbust.min}-${g.underbust.max}${unit} underbust row and the ${g.bust.min}-${g.bust.max}${unit} bust column of this retailer's own size chart, which it sells as ${label}.`;
    } else if (measured) {
      explanation = `${rule.note} Your measurements are ${_saK.withArticle(measured.brandSize)} on this retailer's own size calculator, which its size chart sells as ${label}.`;
    } else {
      explanation = `${rule.note} Your base size (${baseSize.label}) maps to ${_saK.withArticle(label)}.`;
    }
    if (clampedBand) {
      explanation += ` (Based on the closest documented band, ${clampedBand}, since ${baseSize.band} isn't in this retailer's chart.)`;
    }
    if (fromPublishedTable) {
      explanation += ' This comes from this retailer\'s own published size chart rather than from this listing\'s page.';
    }
    explanation += fitInstructionNote;
    // Phase 305: a letter a verified calculator gave earns the top tier.
    const calculatorLetterTier = brandCalculatorLetterConfidence(styleKey, rule, ambiguous, source, measurementRule, measured);
    return {
      label,
      // An alpha-sized (S/M/L) result has no band/cup pair — grid
      // projection against a retailer's numeric band/cup selector
      // doesn't apply to it, so callers use this null to skip that step.
      band: null,
      cup: null,
      explanation,
      // Phase 21 Part 2 capped this at 'Likely fits' because the table
      // could be another retailer's chart borrowed as a backup, and
      // getConfidence() only scores style detection so it would never
      // have noticed. Phase 40 retired the borrowing, so the cap now
      // reflects the one thing that still differs: a table published on
      // the retailer's size-guide page, verified on a date recorded in
      // brands.json, rather than read live off this listing. That is
      // this retailer's own data either way, but it is not this
      // listing's, and a listing can always differ from the house chart.
      // Phase 305: a verified calculator's letter is the brand's own answer for
      // these measurements, so the published-table cap below does not apply.
      // Phase 380, Stage 4, item 1 (Dan's decision): a two-size cell's answer is
      // one rung below the single size's (the published table's Possible Match).
      // Phase 382 (C13): a table read off the page is rated no higher than its
      // reader's own tier says (sizeDataExtractor.js: a configured chart or
      // structured data Strong Match, Tier 3's unverified table Possible Match),
      // which was carried and never applied.
      // Phase 430 (Dan's decision 4, 2026-10-12): a brand's table that passed
      // 418's gate, rerun with every answer key on file (independent keys only,
      // none wrong), is Strong Match (letterChartPassedGate()).
      confidence: calculatorLetterTier || ((twoSizes || edgeSize) ? 'Uncertain, check size chart'
        : (fromPublishedTable ? (letterChartPassedGate(table) ? 'Good match' : 'Likely fits') : _saWeakerRating(getConfidence(styleKey, ambiguous, source), detectionMeta.sizeChart.confidence))),
      // The non-chart path's own quality signal. No per-listing chart
      // was read here, so it says where the product DETAILS came from
      // and never borrows chart vocabulary for a chart that was never
      // consulted.
      detailQuality: detailQualityFor(ambiguous, source),
      // Real signals getConfidence() computes from, exposed so a
      // caller can build a "why" explanation FROM this specific
      // calculation's actual factors, not a generic lookup by label —
      // two different usesOwnSizingTable products landing on the same
      // confidence must not read as if they share one canned reason.
      confidenceFactors: {
        source, ambiguous, usesOwnSizingTable: true, styleKey, shiftMagnitude: 1,
        matchDetail: {
          type: 'staticTable',
          styleKey,
          bucketLabel: label,
          fromPublishedTable,
          // Phase 431: the table passed the answer-key gate (letterChartPassedGate()),
          // so its letter confirmed in stock rates Best Match (decideAnswer.js
          // ratedByAPassedLetterChart()).
          ...(fromPublishedTable && !measurementRule && letterChartPassedGate(table) ? { gatePassed: true } : {}),
          // Phase 380, Stage 4, item 1: both sizes the brand's chart gives her,
          // and how the one shown was picked, which the card line and "why" say.
          // Phase 431: a letter/plus cell read as the one size it names.
          ...(letterPlus ? { letterPlusCell: { cell: letterPlus.cell, name: letterPlus.label } } : {}),
          ...(twoSizes ? { twoSizes: { sizes: twoSizes.sizes, pick: twoSizes.pick, stockRead: twoSizes.stockRead, brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null } } : {}),
          // Phase 380, Stage 4, item 2: her band one past the chart's edge.
          ...(edgeSize ? { pastChartEdge: { direction: edgeSize.direction, cell: edgeSize.cell } } : {}),
          // Phase 305: set only when a verified calculator earned the tier,
          // with the calculator's own size, which the copy names.
          ...(calculatorLetterTier ? {
            brandCalculator: {
              brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null,
              brandSize: measured.brandSize,
            },
          } : {}),
          // Phase 332: the underbust-only chart row that gave the letter, which
          // the "why" line names.
          // Phase 370: the grid cell that gave the letter, which the "why"
          // line names.
          ...(measured && measured.gridCell ? {
            gridCell: {
              brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null,
              underbust: Math.round(measured.underbust * 100) / 100,
              bust: Math.round(measured.bust * 100) / 100,
              unit: measured.gridCell.unit,
              underbustRange: { min: measured.gridCell.underbust.min, max: measured.gridCell.underbust.max, inRange: measured.gridCell.underbust.inRange },
              bustRange: { min: measured.gridCell.bust.min, max: measured.gridCell.bust.max, inRange: measured.gridCell.bust.inRange },
            },
          } : {}),
          ...(measured && measured.underbustRow ? {
            underbustRow: {
              brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null,
              underbust: Math.round(measured.underbust * 100) / 100,
              min: measured.underbustRow.min,
              max: measured.underbustRow.max,
            },
          } : {}),
        },
      },
      // Phase 23 Fix 2: the distinct values this reference table itself
      // lists — the only sizes it can honestly suggest as neighbours.
      //
      // PHASE 296 (real, live on `main` before this phase, found while
      // verifying this phase's own change in the installed extension): a
      // COMPOUND cell is not a size, and this list is rendered to the shopper
      // as sizes. It feeds popup.js's adjacentAlphaSizes() and, through
      // sizeOverride.js, the "Choose a different size" picker — so every
      // compound cell in a brand's table was being offered as something to
      // pick. Victoria's Secret has three ("S-DD, Curvy XS", "M-DD, Curvy M",
      // "L-DD, Curvy M"), and its picker really did list them. That is the
      // exact failure Phase 20 fixed in the HEADLINE slot, surviving in the
      // neighbour list: lookupFlatSizeTable() has refused these values since
      // Phase 20 precisely because reference text a human is meant to read and
      // choose from can never be a single selectable size, and the same
      // contract has to hold here or the two disagree about what this table
      // contains. Blush's two ambiguous cells would have joined that list.
      // Phase 370: a grid's letters are its cells', each once, in the order
      // the chart prints them.
      alphaSequence: measurementRule
        ? (Array.isArray(measurementRule.underbust_rows)
          ? measurementRule.underbust_rows.map((r) => r.label)
          : measurementRule.grid
            ? [...new Set((measurementRule.grid.cells || []).flat().filter(Boolean))]
            : Object.values(measurementRule.letter_by_band || {}))
        : Object.values(table.flat || {}).filter((v) => v && !v.includes(',')),
      fitInstructionNote: fitInstructionNote.trim() || null,
      // This phase's Fix 4: the non-competing attributes as their
      // OWN field. They used to be spliced into `explanation`, which
      // popup.js renders nowhere at all, so the work was invisible.
      // The always-visible "why" line stays one clean sentence; this
      // belongs in the calculation panel that exists for the fuller
      // picture.
      styleAttributeNote: attributeNote || null,
    };
  }

  // Phase 58: an explicit, product-specific CUP claim from THIS listing's
  // own text, the cup-side equivalent of the band claim below.
  //
  // This replaces the magnitudeOverride block that used to sit here.
  // That one read "adds up to 2 cup sizes" and applied it, which moved a
  // real 34D shopper to 34DDD on the strength of a sentence about how
  // the bra looks. Phase 57 removed the flag; this is what takes its
  // place, and the difference is the discriminator: cupInstructionParser
  // separates a claim about the shopper's PURCHASE from a claim about
  // the garment's APPEARANCE before any of it can become a size.
  //
  // rule.cupShift is still read, and is 0 for every style in the table
  // after the Phase 57 audit. It stays in the expression rather than
  // being deleted so that a value which survives a future audit still
  // works, and so that a per-listing claim visibly OVERRIDES it rather
  // than stacking on top of it.
  // This phase's Fix 1: an explicit, product-specific BAND claim
  // ("size up one band size," "runs small in the band") applies here
  // too, independent of styleKey/magnitudeOverride — it's a real fact
  // about this listing, not a style-family default, so it isn't gated
  // to any particular style the way the cup-magnitude override is.
  // Phase 382 (S2, S3): what a claim moved, not whether one was found. A cup
  // claim clamped at AA or O moved nothing, and was reported as "-1 cup" and
  // "sized from your calculated 34AA to 34AA"; a band claim at 28 or 54 still
  // withheld the top tier.
  const claimed = listingClaimSize(baseSize, bandAdjustment, cupAdjustment, rule.cupShift);
  const band = claimed.band;
  const shiftedCup = claimed.cup;
  const effectiveCupShift = claimed.cupSteps;
  const magnitudeNote = claimed.cupClaimApplied
    ? ` This listing's own description says "${cupAdjustment.matchedText}," so that specific cup claim was applied.`
    : '';
  const bandNote = bandAdjustment ? bandClaimNote(bandAdjustment, claimed.bandApplied) : '';
  const label = claimed.label;
  const explanation = (shiftedCup === baseSize.cup && band === baseSize.band
    ? rule.note
    : `${rule.note} Adjusted from your base ${baseSize.label} to ${_saK.withArticle(label)} for this style.`) + magnitudeNote + bandNote + fitInstructionNote;

  // Phase 68: the two paths, asked as two separate questions. Path 2
  // answers first because it is the stronger claim when it applies, and
  // it returns null rather than a weaker tier when it doesn't, so the
  // detection-quality scale below is reached completely unchanged.
  const listingClaimApplied = claimed.bandApplied || claimed.cupClaimApplied;
  const verifiedFormulaTier = verifiedFormulaConfidence(styleKey, rule, ambiguous, source, detectionMeta, listingClaimApplied);
  const confidence = verifiedFormulaTier || getConfidence(styleKey, ambiguous, source);
  // Phase 414 (rule A, Dan's answer 1 at the merge of Phase 409): whether the
  // verified formula's tier was withheld by the style's dispute alone, every
  // other condition holding. decideAnswer.js ratedByWhatWasConfirmed() then
  // caps that size at Strong Match, not lower.
  const blockedByDisputeAlone = !verifiedFormulaTier && !!(rule && rule.disputedFactor)
    && verifiedFormulaConfidence(styleKey, { ...rule, disputedFactor: undefined }, ambiguous, source, detectionMeta, listingClaimApplied) === 'Great match';

  return {
    label,
    band,
    cup: shiftedCup,
    explanation,
    confidence,
    // See the staticTable branch's identical comment above: this is the
    // detail-provenance signal, not a second fit rating.
    detailQuality: detailQualityFor(ambiguous, source),
    // See the usesOwnSizingTable branch's identical comment above.
    confidenceFactors: {
      source, ambiguous, usesOwnSizingTable: false, styleKey, shiftMagnitude: Math.abs(effectiveCupShift || 0),
      matchDetail: {
        type: 'cupShift',
        styleKey,
        shiftDirection: Math.sign(effectiveCupShift || 0),
        shiftMagnitude: Math.abs(effectiveCupShift || 0),
        // This phase's Fix 3: the style's own researched note, carried
        // to the copy layer. badgeCopy.js has no access to
        // styleModifiers.json (popup.js fetches it), so without this it
        // could only ever describe a style by NAME, never by what this
        // project actually knows about it. That mattered most for the
        // eleven styles whose cupShift is 0: their copy was generated
        // purely from the fact that no number was applied, which is not
        // the same thing as having nothing to say.
        styleNote: rule.note || null,
        // Phase 459 (Dan's brief, item 3): the plain style (underwire), whose "Why" says what is
        // true of the brand's labels; and the brand's own true-to-size evidence, where its
        // record carries it (decideAnswer.js brandTrueToSize), said in its reviewers' words.
        ...(rule.plainStyle === true ? { plainStyle: true } : {}),
        ...(detectionMeta && detectionMeta.brandTrueToSize ? { trueToSize: { brand: detectionMeta.brandDisplayName || null, says: detectionMeta.brandTrueToSize.says } } : {}),
        label,
        // Phase 57: where the recommendation came FROM, so the copy can
        // say so. Nearby sizes are framed against the recommendation and
        // the base size sits several lines away in its own block, which
        // left the relationship between the two for the shopper to infer.
        baseLabel: baseSize.label,
        // Phase 68: set only when path 2 actually earned the tier, so the
        // copy layer can describe a verified-formula result as the real,
        // fully verified answer it is, rather than leaving "Best Match"
        // to be read as a chart claim it never made.
        //
        // PHASE 360: Phase 357's `bandRuleRecordOnly` key is gone. A record-only
        // band rule no longer earns this tier (verifiedFormulaConfidence()), so
        // there is no verified-formula result left for it to describe.
        verifiedFormula: verifiedFormulaTier
          ? { brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null }
          : null,
        // Phase 414 (rule A): the verified formula, withheld by the style's dispute alone.
        ...(blockedByDisputeAlone ? { verifiedFormulaDisputed: { brandDisplayName: (detectionMeta && detectionMeta.brandDisplayName) || null, styleKey } } : {}),
        usedProductClaim: !!magnitudeNote,
        bandAdjustmentApplied: claimed.bandApplied,
        // Phase 364: the claim itself, in band steps (+1 size up), before any
        // clamp, so a body below the ladder is moved from her own band (popup.js).
        bandAdjustmentSteps: claimed.bandApplied ? claimed.bandSteps : 0,
        // Phase 58: which dimension the per-listing claim moved, so the
        // copy layer can describe the real one rather than guessing.
        cupAdjustmentApplied: claimed.cupClaimApplied,
      },
    },
    fitInstructionNote: fitInstructionNote.trim() || null,
    styleAttributeNote: attributeNote || null,
  };
}

/**
 * True when getAdjustedSize() could not resolve this alpha-sized style
 * into one of the retailer's own letter sizes at all, and fell back to
 * showing the person's calculated band and cup size instead (see
 * unresolvedAlphaSizeResult()). Lets a caller (popup.js) skip checking
 * a live S/M/L selector against a band/cup string that was never one of
 * its options, rather than silently reporting "Not available here" as
 * if a genuine size lookup had run and failed.
 *
 * Phase 21 Part 1: keyed on the explicit `unresolvedAlphaSize` flag
 * rather than Phase 20's `band == null && confidenceFactors == null`
 * proxy, which stopped being precise once these results started
 * carrying real confidenceFactors of their own (so the "why" sentence
 * could explain what actually failed instead of falling back to
 * generic copy).
 *
 * @param {object} adjusted - getAdjustedSize()'s own return value
 * @returns {boolean}
 */
function hasNoResolvableAlphaSize(adjusted) {
  return !!adjusted && adjusted.unresolvedAlphaSize === true;
}

// Phase 380, Stage 3: required once, on first use (a top-level require would be
// circular); resolving it on every call made a catalogue replay much slower.
let _saSizeAvailabilityLazy = null;
const _saSizeAvailabilityLazyModule = () => (_saSizeAvailabilityLazy || (_saSizeAvailabilityLazy = require('./sizeAvailability')));

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { getAdjustedSize, chartMeasurementsFor, letterChartPassedGate, resolveListingBrandSize, normalizeCupToBand, lookupFlatSizeTable, projectVerifiedAlphaLabel, activeMeasurementRule, openedByLetterListings, cupGroupCells, lookupCupGroupSize, listingSellsCupGroupSizes, cupGroupSizesForListing, cupGroupSizesForBra, cupGroupAnswersBandCupNamedBras, lookupMeasurementAlphaRule, readUnderbustLetterRows, readMeasurementGrid, MEASUREMENT_INPUT_STEP_INCHES, measurementRuleFingerprint, sizeCalculatorExhaustivelyVerified, getConfidence, verifiedFormulaConfidence, brandCalculatorLetterConfidence, detailQualityFor, applyCupShift, applyBandShift, composeFitInstructionNote, composeStyleAttributeNote, hasNoResolvableAlphaSize, withListingCupLetters, closestLetterBeyondSources, listedSizeResult, cupGroupListedSizes, pickBetweenSizes };
}
