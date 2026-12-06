/**
 * Measured — which cup lettering a listing's own set of letters says it uses
 * (Phase 363, Part 2)
 *
 * Past DD the letter systems part ways. This project's (US) letters run DD,
 * DDD, G, H; UK letters run DD, E, F, FF, G, GG; continental letters on inch
 * bands run D, E, F, G with E the US DD; and a US ladder some brands use runs
 * DD, F, G with F the US DDD. A brand declaring its own lettering in
 * brands.json (cup_display, cup_ladder) is read through that declaration. A
 * brand declaring none, and every seller Measured does not recognise, has only
 * the listing's own set of letters to go on, which is what this reads:
 *
 *   - no letter past DD at all: 'plain', and every system agrees;
 *   - FF, GG, HH, JJ, KK or LL: 'UK'. Those letters exist only in UK sizing;
 *   - DDD (or DDDD) and neither E nor F: 'US', this project's own letters;
 *   - anything else: 'cannot tell'. E or F with no double letter is UK, the
 *     continental letters or the DD, F, G ladder; DDD beside F is a ladder with
 *     F between DDD and G (F is the US G there); and G or above with none of
 *     these could be the US G or the UK G;
 *   - UK doubles and DDD in one set: 'mixed', two systems on one listing.
 *
 * Only plain labels count ("34FF", "34 FF"). A dual label ("36G (36I US)") is
 * read by its bracketed US size elsewhere, and says nothing here.
 *
 * Pure: it names no brand, store or host.
 */

var _csqLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _csqReadSizeLabel = _csqLabelReader ? _csqLabelReader.readSizeLabel : readSizeLabel;

var CUP_LETTERS_TO_DD = ['AAA', 'AA', 'A', 'B', 'C', 'D', 'DD'];
var UK_ONLY_CUPS = ['FF', 'GG', 'HH', 'JJ', 'KK', 'LL'];
var US_ONLY_CUPS = ['DDD', 'DDDD'];
// Phase 414: a DDD printed on this many labels or fewer, beside at least this
// many times as many labels in letters past DD, is a stray in a UK listing
// (readListingCupLettering()). Macy's Elomi Morgan: 1 against 37.
var STRAY_US_LABELS = 2;
var STRAY_UK_SHARE = 10;

/**
 * @param {string[]} cups - the cup letters a listing prints, any case
 * @returns {{reading:'plain'|'UK'|'US'|'cannot tell'|'mixed', pastDD:string[]}}
 */
function readCupLetterSequence(cups) {
  const printed = [...new Set((cups || []).map((c) => String(c || '').trim().toUpperCase()).filter(Boolean))];
  const pastDD = printed.filter((c) => !CUP_LETTERS_TO_DD.includes(c)).sort((a, b) => a.localeCompare(b) || a.length - b.length);
  const uk = pastDD.some((c) => UK_ONLY_CUPS.includes(c));
  const us = pastDD.some((c) => US_ONLY_CUPS.includes(c));
  const eOrF = pastDD.includes('E') || pastDD.includes('F');
  let reading;
  if (!pastDD.length) reading = 'plain';
  else if (uk && us) reading = 'mixed';
  else if (uk) reading = 'UK';
  else if (us && !eOrF) reading = 'US';
  else reading = 'cannot tell';
  return { reading, pastDD };
}

/**
 * The cup letters a set of size labels prints, from plain labels only: a band
 * and a cup ("34FF", "34 FF") or a cup alone, as a separate cup selector
 * prints it ("FF").
 *
 * @param {string[]} labels
 * @returns {string[]}
 */
function cupLettersPrinted(labels) {
  const cups = new Set();
  (labels || []).forEach((label) => {
    const read = _csqReadSizeLabel(String(label == null ? '' : label));
    if ((read.system !== 'band_cup' && read.system !== 'cup') || !read.cup) return;
    // A stock note beside it ("32 FF - Out of Stock") still prints the letter.
    if (read.cupAlso || read.alsoSize || read.labelSystem || read.cupRange || read.cupHalf) return;
    cups.add(read.cup.toUpperCase());
  });
  return [...cups];
}

/**
 * Phase 414: how many of a set of size labels print each cup letter, from the
 * same plain labels cupLettersPrinted() reads, each label once.
 *
 * @param {string[]} labels
 * @returns {Object<string, number>}
 */
function cupLetterCounts(labels) {
  const counts = {};
  [...new Set((labels || []).map((label) => String(label == null ? '' : label)))].forEach((label) => {
    const cups = cupLettersPrinted([label]);
    if (cups.length === 1) counts[cups[0]] = (counts[cups[0]] || 0) + 1;
  });
  return counts;
}

/**
 * The lettering to read a listing in, for a brand declaring none, or null to
 * read it as printed (this project's letters), exactly as before.
 *
 *   - 'UK' by its letters: `listing_uk` (src/cupDisplay.js), decided.
 *   - 'cannot tell', and the listing prints E but neither DD nor DDD: the
 *     continental letters on inch bands, E the US DD and F the US DDD
 *     (`listing_e_f_for_dd_ddd`). Chosen by evidence: all 7 benchmark listings
 *     of this shape are, by each brand's own evidence (Chantelle, Simone
 *     Perele, ThirdLove, Dominique and an unknown seller).
 *   - 'cannot tell', and the listing prints DD and F but neither E nor DDD: the
 *     DD, F, G ladder, F the US DDD (`listing_f_for_ddd`). Chosen by evidence:
 *     all 6 benchmark listings of this shape are (Glamorise, Leading Lady).
 *   - anything else, null: every other undecided shape (DD, E and F together;
 *     DDD beside E or F; G and above alone) has no evidence either way, and
 *     today's reading stands.
 *
 * `decidedBy` says which: 'letters' where the set itself says so, 'evidence'
 * where it could not and the benchmark's evidence chose. The popup rates a
 * size shown in a reading chosen by evidence Limited Data, and says why.
 *
 * @param {string[]} cups - the cup letters the listing prints
 * @returns {{vocabulary:string, reading:string, decidedBy:'letters'|'evidence', pastDD:string[]}|null}
 */
function readListingCupLettering(cups, counts, hostConfig) {
  const printed = new Set((cups || []).map((c) => String(c || '').trim().toUpperCase()));
  // Phase 470 (Dan's batch 8): on a host that declares it (siteAdapters.js `printsEForDD`, next
  // (US)), E beside DDD with no DD is the DD: there E sits between D and DDD, and the store's own
  // size guide says so. Everywhere else these letters stay unread, as below.
  if (hostConfig && hostConfig.printsEForDD === true && printed.has('E') && printed.has('DDD') && !printed.has('DD') && !printed.has('F')) {
    return { vocabulary: 'listing_e_for_dd', reading: 'E for DD', decidedBy: 'sizeGuide', pastDD: readCupLetterSequence([...printed]).pastDD };
  }
  const { reading, pastDD } = readCupLetterSequence([...printed]);
  if (reading === 'UK') return { vocabulary: 'listing_uk', reading: 'UK', decidedBy: 'letters', pastDD };
  // Phase 414 (Phase 409's fix 4, Dan's decision at its merge): UK letters with
  // a stray DDD. Macy's Elomi listings print UK letters on every size (E, F,
  // FF, G, GG, H, HH, J) and "42DDD" on one, where 42E would be. The whole list
  // went unread. Where DDD is the only letter of this project's own in the set
  // and is printed on at most STRAY_US_LABELS labels, against at least
  // STRAY_UK_SHARE times as many labels in letters past DD, the listing is read
  // in UK letters, and its DDD as the cup DDD always means, the US DDD, which
  // is the UK E (listing_uk_stray_ddd, src/cupDisplay.js). Only with the
  // labels counted (cupLetterCounts()); the set alone can't tell a stray from a
  // second system.
  if (reading === 'mixed' && counts && printed.has('DDD') && !printed.has('DDDD')) {
    const labelsWith = (letter) => Number(counts[letter]) || 0;
    const usLabels = labelsWith('DDD');
    const ukLabels = pastDD.filter((c) => !US_ONLY_CUPS.includes(c)).reduce((sum, c) => sum + labelsWith(c), 0);
    if (usLabels > 0 && usLabels <= STRAY_US_LABELS && ukLabels >= STRAY_UK_SHARE * usLabels) {
      return { vocabulary: 'listing_uk_stray_ddd', reading: 'UK', decidedBy: 'letters', pastDD, strayLetters: ['DDD'] };
    }
  }
  if (reading !== 'cannot tell' || printed.has('DDD') || printed.has('DDDD')) return null;
  if (printed.has('E') && !printed.has('DD')) {
    return { vocabulary: 'listing_e_f_for_dd_ddd', reading: 'continental', decidedBy: 'evidence', pastDD };
  }
  if (printed.has('DD') && printed.has('F') && !printed.has('E')) {
    return { vocabulary: 'listing_f_for_ddd', reading: 'DD, F, G', decidedBy: 'evidence', pastDD };
  }
  return null;
}

/**
 * Phase 433 (the final audit's M-1): whether a listing is read in the
 * lettering its own cup letters chose (readListingCupLettering()'s answer).
 *
 *   - a lettering the letters themselves decide (UK by FF, GG and the like), for
 *     every brand, as since Phase 363;
 *   - for a seller with no brands.json entry, any lettering, as since Phase 363;
 *   - for a brand declaring its own letters (`cup_display`), any lettering
 *     (Phase 367: the listing's letters may add to the brand's);
 *   - Phase 433: for a recognised brand whose entry records no cup vocabulary at
 *     all (no `cup_display`, no `cup_ladder`, no `cup_letters_by_listing`), the
 *     evidence readings too. Before, a recognised brand declaring nothing was
 *     read as printed, so Kohl's Dominique Maxine (E, F, G, H, I with no DD, the
 *     continental run) gave a 32DDD shopper its 32G. A recorded ladder or a
 *     brand whose listings' letters decide (Wonderbra) keeps its own reading.
 *
 * @param {object|null} lettering - readListingCupLettering()'s answer
 * @param {object|null} brandEntry - the brand's entry (after any letter toggle), null for none
 * @param {boolean} recognised - whether the brand was recognised at all
 * @returns {boolean}
 */
function listingLetteringDecides(lettering, brandEntry, recognised) {
  if (!lettering) return false;
  // Phase 454: a lettering the brand's own record gives for this store.
  // Phase 470: and one the store's size guide gives.
  if (lettering.decidedBy === 'letters' || lettering.decidedBy === 'brandStore' || lettering.decidedBy === 'sizeGuide' || !recognised || !brandEntry) return true;
  if (brandEntry.cup_display) return true;
  return !brandEntry.cup_ladder && brandEntry.cup_letters_by_listing !== true;
}

/**
 * Phase 454 (brand research 3): the lettering a brand's listings print at one
 * store, where its record says so (brands.json `cup_letters_at_stores`), for a
 * listing whose own letters can't say.
 *
 * Freya, Fantasie, Elomi and Panache print this project's letters on their own
 * US stores (each store's US | UK toggle opens on US) and UK letters at every
 * US store read on 2026-10-21 that sells them, store by store: a listing there
 * printing FF or GG is already read in UK letters by its letters
 * (readListingCupLettering()), and this reads the rest the same way. A listing
 * printing D, DD, E and F only, or E alone (Bare Necessities' Panache Andorra,
 * sold in 38E only), or no cup letter at all (sizes not read yet) was read as
 * printed or by the benchmark's evidence for unknown sellers, which put
 * Panache's E at the US DD where Panache's own conversion puts it at the US
 * DDD.
 *
 *   - only at a store the record names, by the page's host (its "www." and
 *     "m." left off, or a subdomain of it); every other store as before;
 *   - never over the listing's own letters: a set they decide (UK by FF or GG,
 *     or a stray DDD in a UK set) is theirs, and a set in this project's own
 *     letters (any DDD or DDDD; Macy's prints Panache's sports bras that way,
 *     which is why Macy's is not named on Panache's record) or two systems at
 *     once is read as before;
 *   - over the evidence readings (E with no DD; DD and F with no E), which are
 *     for sellers nothing is known about.
 *
 * Pure: the store and the brand come from the arguments.
 *
 * @param {object|null} brandEntry - the recognised brand's entry, null for none
 * @param {string} host - the page's hostname
 * @param {string[]} cups - the cup letters the listing prints (cupLettersPrinted())
 * @param {object|null} lettering - readListingCupLettering()'s answer for them
 * @returns {{vocabulary:string, reading:string, decidedBy:'brandStore', pastDD:string[], brandName:(string|null)}|null}
 */
function brandStoreCupLettering(brandEntry, host, cups, lettering) {
  const declared = brandEntry && brandEntry.cup_letters_at_stores;
  if (!declared || !Array.isArray(declared.uk) || typeof host !== 'string') return null;
  const page = host.trim().toLowerCase().replace(/^(www|m)\./, '');
  const named = declared.uk.some((store) => {
    const s = String(store || '').trim().toLowerCase().replace(/^(www|m)\./, '');
    return !!s && (page === s || page.endsWith(`.${s}`));
  });
  if (!named) return null;
  if (lettering && lettering.decidedBy === 'letters') return null;
  const { reading, pastDD } = readCupLetterSequence(cups);
  if (reading === 'US' || reading === 'mixed' || pastDD.some((c) => US_ONLY_CUPS.includes(c))) return null;
  return { vocabulary: 'listing_uk', reading: 'UK', decidedBy: 'brandStore', pastDD, brandName: brandEntry.display_name || null };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { brandStoreCupLettering, listingLetteringDecides, readCupLetterSequence, readListingCupLettering, cupLettersPrinted, cupLetterCounts, UK_ONLY_CUPS, US_ONLY_CUPS, STRAY_US_LABELS, STRAY_UK_SHARE };
}
