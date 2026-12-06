/**
 * Measured — European band/cup labels, read as the US sizes they are
 * (Phase 373, Part 2)
 *
 * House of Silk's own stores print only continental labels, "70B" to "85C",
 * and so do many European brands' own stores and paths (Marie Jo's and
 * Aubade's outside the US). src/sizeLabelReader.js reads the SHAPE of "75B"
 * and lists the systems its band could belong to (EU and FR centimetres, IT
 * numbers), and converts nothing, so every such label read as no size. This
 * file converts them, only through a published source:
 *
 *   1. the brand's own chart, where brands.json records one for it
 *      (`band_labels`: House of Silk's EU chart pairs EU 65 with US 30 up to
 *      EU 80 with US 36, the cup kept A to D and EU E as UK DD);
 *   2. otherwise the project's own EU, FR and IT band table
 *      (brands.json `international_band_conversion`), recorded only because
 *      several independent brands' published charts give the same pairing:
 *      EU 70 is US 32, 5 cm per 2 inches, and the FR number is the EU one
 *      plus 15 (Spain is printed with FR by some brands and with EU by others,
 *      so a label marked ES is not read); IT 1 is US 32, one number per band. src/europeanBandLabels.test.js
 *      fails if EUROPEAN_BAND_TABLE below drifts from that record.
 *
 * Which system a listing's labels are in is never guessed:
 *   - the label says so ("EU 75B", "FR 90C", "IT 2B"), or
 *   - the brand declares it (`band_labels.system`), or
 *   - the listing's own band run can only be EU: every band/cup label's band is
 *     a centimetre number (60 and up, in fives) and one is 65 or 70, which no
 *     FR band is (FR starts at 80). A run from 75 up could be either, and
 *     is left as printed.
 * IT numbers ("2B") are read only where the label or the brand says IT.
 *
 * Cup letters: A to D (and AA) are the same in every system. A continental
 * letter past D (E, F, G with no DD) is read only through the brand's own
 * pairing: its `band_labels.cups`, or its own declared letters (`cup_display`,
 * which content.js's readers apply after the band is renamed). Without one the
 * label is left as printed, and so unread.
 *
 * Pure: no DOM, no chrome.*. Loaded before content.js (manifest.json).
 * Internal names carry `_eb` because content scripts share one global scope.
 */

var _ebLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _ebReadSizeLabel = _ebLabelReader ? _ebLabelReader.readSizeLabel : readSizeLabel;

// The project's table, brands.json international_band_conversion, pairing for
// pairing (the test checks). Only the pairings at least two brands' own charts
// print are here.
var EUROPEAN_BAND_TABLE = {
  eu: { 65: 30, 70: 32, 75: 34, 80: 36, 85: 38, 90: 40, 95: 42, 100: 44 },
  fr: { 85: 32, 90: 34, 95: 36, 100: 38, 105: 40 },
  it: { 1: 32, 2: 34, 3: 36, 4: 38, 5: 40 },
};

// Cup letters every system shares.
var _EB_SHARED_CUPS = ['AA', 'A', 'B', 'C', 'D'];

/**
 * One label read as a European band/cup size: its band number, cup and any
 * system the label names for itself. Null for anything else.
 *
 * @param {string} label
 * @returns {{band:number, cup:string, marked:(string|null)}|null}
 */
function readEuropeanLabel(label, bareBands) {
  if (typeof label !== 'string' || !label.trim()) return null;
  const read = _ebReadSizeLabel(label);
  // A bare centimetre band ("75"), only where the listing prints its cups as a
  // row of their own (Naturana's Size and Cup rows): then it is a band.
  if (bareBands && read.system === 'number' && Number.isFinite(read.number) && read.number >= 60 && read.number <= 145 && read.number % 5 === 0) {
    return { band: read.number, cup: null, marked: null };
  }
  if (read.system !== 'band_cup' || read.band == null || !read.cup || read.cupAlso || read.alsoSize || read.cupRange || read.cupHalf) return null;
  const marked = read.labelSystem && ['eu', 'fr', 'it'].includes(read.labelSystem) ? read.labelSystem : null;
  const band = Number(read.band);
  if (!Number.isFinite(band)) return null;
  const centimetres = band >= 60 && band <= 145 && band % 5 === 0;
  const italian = band >= 1 && band <= 8;
  if (!centimetres && !(italian && marked === 'it')) return null;
  return { band, cup: String(read.cup).toUpperCase(), marked };
}

/**
 * Which system this listing's European labels are in, and why, or null.
 *
 * @param {string[]} labels - the listing's size labels as printed
 * @param {object|null} brandEntry
 * @returns {{system:('eu'|'fr'|'it'), decidedBy:('label'|'brand'|'run')}|null}
 */
/**
 * Does this listing print its cup letters as a row of their own (two or more
 * labels that are a cup and nothing else)? Then a bare number beside them is a
 * band.
 */
function printsCupRow(labels) {
  const cups = new Set((labels || []).map((l) => (typeof l === 'string' ? _ebReadSizeLabel(l) : null)).filter((r) => r && r.system === 'cup' && r.cup).map((r) => r.cup));
  return cups.size >= 2;
}

function listingEuropeanBandSystem(labels, brandEntry) {
  const bare = printsCupRow(labels);
  const reads = (labels || []).map((l) => readEuropeanLabel(l, bare)).filter(Boolean);
  if (!reads.length) return null;
  const marks = [...new Set(reads.map((r) => r.marked).filter(Boolean))];
  if (marks.length === 1) return { system: marks[0], decidedBy: 'label' };
  if (marks.length > 1) return null;
  const declared = brandEntry && brandEntry.band_labels && brandEntry.band_labels.system;
  if (['eu', 'fr', 'it'].includes(declared)) return { system: declared, decidedBy: 'brand' };
  // A band printed that no inch band is (the reads above) and no FR band is.
  if (reads.every((r) => r.band >= 60) && reads.some((r) => r.band === 65 || r.band === 70)) return { system: 'eu', decidedBy: 'run' };
  return null;
}

/**
 * The US band for a European band in a system: the brand's own chart first,
 * then the project's table. Null where neither pairs it.
 */
function usBandFor(band, system, brandEntry) {
  const own = brandEntry && brandEntry.band_labels && brandEntry.band_labels.system === system && brandEntry.band_labels.bands;
  if (own && Object.prototype.hasOwnProperty.call(own, String(band))) return Number(own[String(band)]);
  const table = EUROPEAN_BAND_TABLE[system];
  return table && Object.prototype.hasOwnProperty.call(table, band) ? table[band] : null;
}

/**
 * Each European label on this listing renamed to the US size it is, where a
 * published source converts it: a map from the printed label to the renamed
 * one ("70B" -> "32B"; "70E" -> "32DD" through the brand's own cup pairing, or
 * "32E" for its declared letters to read). A label no source converts is left
 * out, and so read as printed, which reads it as no size.
 *
 * @param {string[]} labels
 * @param {object|null} brandEntry
 * Phase 427: a brand declaring that a label on its European listings that reads
 * as an inch band ("34B" among "85C", "90B") is its own mislabel
 * (`band_labels.inch_labels_unread`: Livy, whose SKUs show each such label is a
 * French size printed wrong) has those labels in `strays`, never read as the US
 * sizes they look like: a reader marks them unread.
 *
 * @returns {{system:string, decidedBy:string, renamed:Object<string,string>, unread:string[], strays:string[]}|null}
 */
function europeanBandRelabels(labels, brandEntry) {
  const decided = listingEuropeanBandSystem(labels, brandEntry);
  if (!decided) return null;
  const cupPairs = (brandEntry && brandEntry.band_labels && brandEntry.band_labels.cups) || {};
  const ownLetters = !!(brandEntry && brandEntry.cup_display && brandEntry.cup_display.vocabulary);
  const straysUnread = !!(brandEntry && brandEntry.band_labels && brandEntry.band_labels.inch_labels_unread === true
    && brandEntry.band_labels.system === decided.system);
  const renamed = {};
  const unread = [];
  const strays = [];
  const bare = printsCupRow(labels);
  (labels || []).forEach((label) => {
    const read = readEuropeanLabel(label, bare);
    if (!read) {
      if (straysUnread && typeof label === 'string') {
        const inch = _ebReadSizeLabel(label);
        if (inch.system === 'band_cup' && Number(inch.band) >= 26 && Number(inch.band) <= 56 && !strays.includes(label)) { strays.push(label); unread.push(label); }
      }
      return;
    }
    if (read.marked && read.marked !== decided.system) { unread.push(label); return; }
    const us = usBandFor(read.band, decided.system, brandEntry);
    if (us == null) { unread.push(label); return; }
    // A bare band in a band row: its cup row is read by the readers after this.
    if (read.cup == null) { renamed[label] = String(us); return; }
    let cup = null;
    if (_EB_SHARED_CUPS.includes(read.cup)) cup = read.cup;
    else if (Object.prototype.hasOwnProperty.call(cupPairs, read.cup)) cup = String(cupPairs[read.cup]);
    else if (ownLetters) cup = read.cup;
    if (!cup) { unread.push(label); return; }
    renamed[label] = `${us}${cup}`;
  });
  return { ...decided, renamed, unread, strays };
}

/**
 * Phase 457 (the readers phase, item 5; Phase 454's rule, Dan's answer 1: the
 * brand's own label first): her size as the brand's own stores print it, where
 * its record says they print European labels (`band_labels.printed_on_own_stores:
 * true`, Maison Lejaby's and Livy's own US stores, read 2026-10-22: "85E" for a
 * US 32DD). The same pairings europeanBandRelabels() reads a label through, run
 * the other way: the band from the brand's own chart, then the project's table;
 * the cup shared (AA to D) or from the brand's own pairing. Null where either
 * has no pairing (Livy's F is in no table it publishes: a 32DDD has no Livy
 * label), or the record doesn't say so.
 *
 * @param {{band:number, cup:string}} size - in Measured's letters
 * @param {object|null} brandEntry
 * @returns {{label:string, system:string}|null}
 */
function brandOwnEuropeanLabel(size, brandEntry) {
  const declared = brandEntry && brandEntry.band_labels;
  if (!declared || declared.printed_on_own_stores !== true || !size || size.band == null || !size.cup) return null;
  const system = declared.system;
  if (!['eu', 'fr', 'it'].includes(system)) return null;
  const inverse = (pairs) => Object.keys(pairs || {}).find((k) => Number(pairs[k]) === Number(size.band)) || null;
  const band = inverse(declared.bands) || inverse(EUROPEAN_BAND_TABLE[system]);
  if (band == null) return null;
  // Phase 478 (Dan's merge prompt: the sizes a brand sells decide its range): where the record
  // lists the bands its own store sells (`sold_bands`: Livy's FR 85 to 105, its chart pairing
  // FR 80 too), a band it doesn't sell has no size of its own. Reading a label is unchanged.
  if (Array.isArray(declared.sold_bands) && !declared.sold_bands.map(String).includes(String(band))) return null;
  const cupPairs = declared.cups || {};
  const cup = _EB_SHARED_CUPS.includes(size.cup) ? size.cup
    : (Object.keys(cupPairs).find((theirs) => String(cupPairs[theirs]) === size.cup) || null);
  return cup ? { label: `${band}${cup}`, system } : null;
}

/**
 * Phase 482 (Dan's brief, docs/archive/PHASE_NEXT_BORROWED_PAIRINGS.md: confidence is
 * earned): whether a European label of this brand's is paired by the brand's own
 * published chart. Its record lists the bands its own chart pairs
 * (`band_labels.own_chart_bands`: Maison Lejaby's FR 80 to 100); a band outside it was
 * paired from other brands' charts or the project's table (Maison Lejaby's FR 75 and
 * 105 to 120), so a size shown in it is a translation (decideAnswer.js
 * ratedByTheBrandsOwnChart()). True or false for a label in the record's system; null
 * where the record lists no such bands, or the label isn't one of its European labels
 * (an inch size, "28D").
 *
 * @param {string} label - as printed ("75D")
 * @param {object|null} brandEntry
 * @returns {boolean|null}
 */
function brandLabelFromOwnChart(label, brandEntry) {
  const declared = brandEntry && brandEntry.band_labels;
  if (!declared || !Array.isArray(declared.own_chart_bands)) return null;
  const read = readEuropeanLabel(label);
  if (!read || read.cup == null || (read.marked && read.marked !== declared.system)) return null;
  return declared.own_chart_bands.map(String).includes(String(read.band));
}

/**
 * Phase 478 (Dan's brief, item 1): a brand's `band_range` in US bands. Every range
 * on record is in US bands but Naturana's, [70, 110], which is in its own EU
 * numbers as its store prints them (Phase 474, section 3); the engine skipped it,
 * so every band was sized as made there (65D and 115D, Strong Match). A range in
 * the brand's own numbers is read through its own published pairing
 * (`band_labels.bands`: Naturana's 70 is US 32, its 110 US 48). Null where no
 * range is recorded, or where one is that neither reads (engineFixes478.test.js
 * fails on any such record).
 *
 * @param {object|null} brandEntry
 * @returns {number[]|null} [smallest, largest], US bands
 */
function brandBandRangeInUs(brandEntry) {
  const range = brandEntry && brandEntry.band_range;
  if (!Array.isArray(range) || range.length !== 2) return null;
  const usBand = (b) => typeof b === 'number' && b >= 24 && b <= 56;
  if (range.every(usBand)) return range;
  const own = brandEntry.band_labels && brandEntry.band_labels.bands;
  if (!own) return null;
  const read = range.map((b) => (Object.prototype.hasOwnProperty.call(own, String(b)) ? Number(own[String(b)]) : null));
  return read.every(usBand) && read[0] <= read[1] ? read : null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { EUROPEAN_BAND_TABLE, readEuropeanLabel, listingEuropeanBandSystem, usBandFor, europeanBandRelabels, brandOwnEuropeanLabel, brandBandRangeInUs, brandLabelFromOwnChart };
}
