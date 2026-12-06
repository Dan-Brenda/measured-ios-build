/**
 * Measured — one reader for every size label a store prints (Phase 362)
 *
 * Every other parser in this project reads a size label for one purpose: a
 * combined "34B" for the stock grid, a cup-only "E (DD)" for a split row, a
 * letter "XL" for a letter grid, a "34G (34I US)" for a dual-labelled
 * <select>. Each was written when a phase tripped over its format, so each
 * knew only the formats seen by then, and a format none of them knew was
 * dropped without a trace: Montelle's E, Hanro's "34 E", Amazon's "(32) 32B".
 *
 * This file reads the SHAPE of a label, once, for all of them:
 *
 *   readSizeLabel('34 E')          band/cup: band 34, cup E
 *   readSizeLabel('E (DD)')        cup: E, also printed DD
 *   readSizeLabel('M (C-E)')       letter M with cups C to E
 *   readSizeLabel('MD++')          letter M, spelled MD, modifier ++
 *   readSizeLabel('XS/S')          paired letters XS and S
 *   readSizeLabel('34E US')        band/cup 34E, marked US
 *   readSizeLabel('34DDD/36DD')    a list of band/cup sizes sold as one option
 *   readSizeLabel('2 (SM)')        the number 2, also printed as letter S
 *   readSizeLabel('75B')           band/cup: band 75 (EU or FR centimetres)
 *   readSizeLabel('Petite')        unknown, with the text kept
 *
 * THREE RULES, and src/sizeLabelReader.test.js checks each:
 *
 * 1. Shape, not meaning. The reader says "letter M, spelled MD, with ++"; it
 *    never says which band and cup that is, and it never says whether a
 *    printed E is this project's DD. That is brand data (brands.json
 *    cup_display, cup_ladder, size_label_aliases, cup_group_sizes), read by
 *    the callers exactly as before. No brand, store or host is named in the
 *    logic below.
 * 2. Never guess. A label that fits no shape comes back `system: 'unknown'`
 *    with its text, never dropped and never forced into the nearest shape.
 *    Where one shape has two readings (a slash between two cups is two names
 *    for one cup on one store and a range of two cups on another), both
 *    parts are returned and the choice is left to brand data.
 * 3. A band is a number, with the systems it could belong to. 34 could be
 *    inches; 75 EU or FR centimetres; 10 an Australian dress size. The reader
 *    lists the candidates and converts nothing. A store's own numbered scale
 *    ("0" to "5", "2 (SM)") is a `number`, resolved only through brand data.
 *
 * Pure: no DOM, no chrome.*. The manifest loads it before
 * sizeDataExtractor.js, and the popup before cupDisplay.js, so its globals
 * exist for every caller. Internal names carry `_slr` because content scripts
 * share one global scope.
 */

// ---------------------------------------------------------------------------
// Vocabulary: shapes only
// ---------------------------------------------------------------------------

// One cup NAME as printed: a letter A to R (Elomi's Morgan prints P, Q and R,
// past this project's O, and Bare Necessities a "36Q US"), the repeated-letter spellings
// stores use (AA, AAA, DD to DDDDD) and the UK doubles (FF, GG, HH, JJ, KK,
// LL; src/pageGate.js has read LL since Phase 307).
// Deliberately not "any letters": "32XL" and "44 Plus" are not a band and a cup.
var _slrCupName = '(?:AAA|AA|DDDDD|DDDD|DDD|DD|FF|GG|HH|JJ|KK|LL|[A-R])';
// Inside a store's own conversion ("34G (34I US)") the position says both are
// cups, so any letters are read there, as cupDisplay.js always read them.
var _slrAnyLetters = '[A-Z]{1,4}';

// A half cup, every way a page prints one: C½, C 1/2, C1/2, C-1/2, C.5.
var _slrHalf = '(?:\\s?½|\\s?-?\\s?1\\/2|\\.5)';

// The plain letter family, abbreviated: XS, XXS, 2XS, S, M, L, XL, XXL,
// XXXL, XXXXL, 2XL to 9XL, and the plus line 0X to 9X.
var _slrLetterAbbrev = '(?:X{1,4}S|[2-6]XS|S|M|X{0,4}L|[1-9]XL|[0-9]X)';
// Short words for the same letters: SM, SML, MD, MED, LG, LRG.
var _slrLetterShort = '(?:SML|SM|MED|MD|LRG|LG)';
var _slrShortToLetter = { SM: 'S', SML: 'S', MD: 'M', MED: 'M', LG: 'L', LRG: 'L' };

// The words, flattened (hyphens and spaces removed) to their letter. The table
// sizeDataExtractor.js has used since Phase 248: "3X-Large" is XXXL there, the
// family's third X, and "2X-Large" and "4X-Large" upward are nXL, never merged
// into XXL. "2 X Small" is 2XS on the same terms.
var _slrWordToLetter = {
  XXSMALL: 'XXS',
  XSMALL: 'XS',
  EXTRASMALL: 'XS',
  SMALL: 'S',
  MEDIUM: 'M',
  LARGE: 'L',
  XLARGE: 'XL',
  EXTRALARGE: 'XL',
  XXLARGE: 'XXL',
  XXXLARGE: 'XXXL',
  '3XLARGE': 'XXXL',
};
var _slrNumberedLargeRe = /^([2-9])XLARGE$/;
var _slrNumberedSmallRe = /^([2-6])XSMALL$/;

var _slrOneSizeRe = /^(?:ONE\s?SIZE(?:\s?FITS\s?(?:ALL|MOST))?|OS|O\/S|OSFA|OSFM|TU|1SZ)$/;

// Phase 426: the words maternity and nursing stores print for a cup FIT beside
// a letter size, or as a fit option of their own: Hotmilk's "M Busty", "S
// Regular" and "S Full Cup", and its "Regular (A–DD Cup)" button; Kindred
// Bravely's fit row, "Regular (B-D)", "Busty (E-H)", "Super Busty (I-K)" (all
// read live 2026-10-12). A word names a fit, never which cups: that is the
// listing's own words (a fit option's bracket), or nothing.
var _slrFitWords = '(?:SUPER\\s?BUSTY|BUSTY|REGULAR|FULL\\s?CUP|FULLER\\s?BUST|FULL\\s?BUST)';

// A store's stock note after a size (Phase 199's shape): "32A - Only one left",
// "34E - Sold Out", "S (Sold out)". Taken off and recorded, never read as size.
var _slrStockNoteRe = /\s*(?:[-\u2013\u2014:|]\s*|\(\s*)(only\s+(?:one|\d+)\s+left|low\s+(?:in\s+)?stock|sold\s*out|out\s+of\s+stock|unavailable|no\s+longer\s+available|back\s*order(?:ed)?|pre-?order)\s*\)?\s*\.?$/i;

// Phase 371: how many come in the box, as stores print it beside a size:
// "Single", "Single Pack", "2 Pack", "2-Pack", "2PK", "3 Packs", "5 PCS",
// "Pack of 2", "Set of 3", "2 Count". Upper case, as _slrClean() reads it.
var _slrPackCount = '(?:SINGLE(?:\\s?PACK)?|\\d{1,2}\\s?-?\\s?(?:PACKS?|PK|PCS|PIECES?|COUNT)|(?:PACK|SET)\\s?OF\\s?\\d{1,2})';
var _slrPackCountAfterRe = new RegExp(`^(.*?[0-9A-Z+½)])\\s*(?:[-,/|:]\\s*)?\\(?\\s*${_slrPackCount}\\s*\\)?$`);
var _slrPackCountBeforeRe = new RegExp(`^\\(?${_slrPackCount}\\)?\\s*[-,/|:]?\\s+(.+)$`);

// Which sizing system a label names for itself: "34E US", "US DDD", "34DD US &
// UK", "L (12 UK)". Recorded as printed; nothing is converted.
var _slrSystemWord = '(?:US|USA|UK|EU|EUR|FR|IT|AU|INT)';
var _slrSystemNames = { US: 'us', USA: 'us', UK: 'uk', EU: 'eu', EUR: 'eu', FR: 'fr', IT: 'it', AU: 'au', INT: 'int' };

var _slrRe = (body) => new RegExp(`^${body}$`);

// Cup expressions. "34DDD(F)" and "E (DD)" are a cup with a second name in a
// bracket; "DD/E" a slash between two names (or a range, which the reader
// does not decide); "A-C" a range; "C½" a half.
var _slrCupHalfRe = _slrRe(`(${_slrCupName})(${_slrHalf})?`);
var _slrCupBracketRe = _slrRe(`(${_slrCupName})(${_slrHalf})?\\s*\\(\\s*(${_slrCupName})(${_slrHalf})?\\s*\\)`);
var _slrCupSlashRe = _slrRe(`(${_slrCupName})(${_slrHalf})?\\s*\\/\\s*(${_slrCupName})(${_slrHalf})?`);
var _slrCupRangeRe = _slrRe(`(${_slrCupName})(${_slrHalf})?\\s*[-&]\\s*(${_slrCupName})(${_slrHalf})?(\\+)?`);
var _slrCupOpenRe = _slrRe(`(${_slrCupName})\\+`);

// ---------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------

/**
 * Every system a printed band number could belong to. Candidates, never a
 * choice: a 34 is inches on every store this project reads, but the reader
 * does not know which store it is on.
 *
 *   inch - US/UK underbust in inches, 24 to 58
 *   eu   - EU/JP centimetres, 60 to 130 in fives
 *   fr   - FR/ES/BE, the EU number plus 15: 75 to 145 in fives
 *   au   - AU/NZ dress sizes, 6 to 26, even
 *   it   - IT numbers, 1 to 8, one digit
 *
 * @param {number} n
 * @param {number} digits - how many digits the page printed
 * @returns {string[]}
 */
function sizeLabelBandSystems(n, digits) {
  const systems = [];
  if (!Number.isInteger(n)) return systems;
  if (n >= 24 && n <= 58) systems.push('inch');
  if (n >= 60 && n <= 130 && n % 5 === 0) systems.push('eu');
  if (n >= 75 && n <= 145 && n % 5 === 0) systems.push('fr');
  if (n >= 6 && n <= 26 && n % 2 === 0) systems.push('au');
  if (digits === 1 && n >= 1 && n <= 8) systems.push('it');
  return systems;
}

// ---------------------------------------------------------------------------
// Cleaning
// ---------------------------------------------------------------------------

/**
 * The label with every difference that is only typography taken out: case,
 * runs of whitespace, non-breaking spaces, dash characters. What was taken
 * off (a stock note, a "Size" prefix, a repeated band) is listed in `noise`.
 */
function _slrClean(raw) {
  const noise = [];
  let text = String(raw == null ? '' : raw)
    .replace(/[\u00a0\u2007\u202f\t\r\n]+/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  const note = _slrStockNoteRe.exec(text);
  if (note && note.index > 0) {
    noise.push('stock note');
    text = text.slice(0, note.index).trim();
  }
  let upper = text.toUpperCase();
  const quoted = /^["'](.*)["']$/.exec(upper);
  if (quoted) {
    noise.push('quotes');
    upper = quoted[1].trim();
  }
  const prefixed = /^(?:SIZE|SZ)\s*[:.]?\s+(.+)$/.exec(upper);
  if (prefixed) {
    noise.push('size prefix');
    upper = prefixed[1];
  }
  // Amazon prints some sizes with the band in brackets first: "(32) 32B",
  // and "(36) C". Taken off only when the bracket repeats the band after it,
  // or when what follows is a cup alone and so needs the band.
  const bracketed = /^\((\d{2,3})\)\s*(.+)$/.exec(upper);
  if (bracketed) {
    if (bracketed[2].startsWith(bracketed[1])) {
      noise.push('repeated band');
      upper = bracketed[2];
    } else if (_slrReadCup(bracketed[2])) {
      noise.push('bracketed band');
      upper = `${bracketed[1]}${bracketed[2]}`;
    }
  }
  // A garment word glued on after a size: "40GWomens", "36C WOMEN'S".
  const garment = /^(.*[0-9A-Z])\s?WOMEN'?S$/.exec(upper);
  if (garment && /\d/.test(garment[1])) {
    noise.push('garment word');
    upper = garment[1];
  }
  // Phase 371, Part 2.4: a pack count stuck to a size, "36BSingle" (Walmart's
  // Exerin, whose "Pack Size" option was joined to its size), "36B 2 Pack",
  // "M (3-Pack)", "L - Pack of 2". How many come in the box says nothing about
  // the size, so it is taken off and recorded, before or after the size. Never
  // the whole label: "2 Pack" alone is not a size and stays unread.
  const pack = _slrPackCountAfterRe.exec(upper) || _slrPackCountBeforeRe.exec(upper);
  if (pack && pack[1].trim()) {
    noise.push('pack count');
    upper = pack[1];
  }
  return { text, upper: upper.trim(), noise };
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/**
 * One cup expression: a name, optionally half, optionally with a second name
 * in a bracket or after a slash, or a range. Null when it is none of those.
 */
function _slrReadCup(text) {
  const t = String(text || '').trim().replace(/\s?-?\s?CUPS?$/, '');
  let m = _slrCupHalfRe.exec(t);
  if (m) return { cup: m[1], cupHalf: !!m[2] };
  m = _slrCupBracketRe.exec(t);
  if (m) return { cup: m[1], cupHalf: !!m[2], cupAlso: m[3], cupAlsoHalf: !!m[4], cupJoin: 'bracket' };
  m = _slrCupSlashRe.exec(t);
  if (m) return { cup: m[1], cupHalf: !!m[2], cupAlso: m[3], cupAlsoHalf: !!m[4], cupJoin: 'slash' };
  m = _slrCupRangeRe.exec(t);
  if (m) {
    const range = { cupRange: [m[1], m[3]], cupRangeOpen: !!m[5] };
    // "32C-C½": a range whose ends are half cups says so.
    if (m[2] || m[4]) range.cupRangeHalf = [!!m[2], !!m[4]];
    return range;
  }
  m = _slrCupOpenRe.exec(t);
  if (m) return { cupRange: [m[1], null], cupRangeOpen: true };
  return null;
}

/**
 * One letter size, abbreviated, as a short word, or spelled out, with a
 * trailing modifier (+, ++, -, Plus). Null when it is none of those.
 */
function _slrReadLetter(text) {
  const mod = /^(.*?)\s?(\+\+|\+|-|PLUS)?$/.exec(String(text || '').trim());
  const body = mod[1].trim();
  const modifier = mod[2] || null;
  if (!body) return null;
  if (_slrRe(_slrLetterAbbrev).test(body)) return { letter: body, spelling: 'abbreviation', modifier };
  if (_slrRe(_slrLetterShort).test(body)) return { letter: _slrShortToLetter[body], spelling: 'short', modifier };
  if (/^[A-Z0-9]+(?:[ -][A-Z0-9]+)*$/.test(body)) {
    const key = body.replace(/[ -]/g, '');
    if (_slrWordToLetter[key]) return { letter: _slrWordToLetter[key], spelling: 'word', modifier };
    const large = _slrNumberedLargeRe.exec(key);
    if (large) return { letter: `${large[1]}XL`, spelling: 'word', modifier };
    const small = _slrNumberedSmallRe.exec(key);
    if (small) return { letter: `${small[1]}XS`, spelling: 'word', modifier };
  }
  return null;
}

/** Two or more letter sizes as one option, split on slashes, else dashes. */
function _slrReadLetters(text) {
  const asPair = (read) => {
    const spellings = [...new Set(read.map((r) => r.spelling))];
    return { letters: read.map((r) => r.letter), spelling: spellings.length === 1 ? spellings[0] : 'mixed' };
  };
  for (const sep of [/\s*\/\s*/, /\s*-\s*/]) {
    const parts = String(text || '').split(sep);
    if (parts.length < 2) continue;
    const read = parts.map(_slrReadLetter);
    if (read.every((r) => r && !r.modifier)) return asPair(read);
  }
  // Phase 371, Part 2.3: two spelled-out letters joined by a dash where a word
  // has a dash of its own: Duufin's "Large-X-Large" (and "X-Small-Small",
  // "X-Large-XX-Large"). Split in two at the one dash where both halves are
  // letters; a label that splits more than one way is not read as a pair.
  const dashes = String(text || '').split(/\s*-\s*/);
  if (dashes.length > 2) {
    const splits = [];
    for (let i = 1; i < dashes.length; i += 1) {
      const halves = [dashes.slice(0, i).join('-'), dashes.slice(i).join('-')].map(_slrReadLetter);
      if (halves.every((r) => r && !r.modifier)) splits.push(halves);
    }
    if (splits.length === 1) return asPair(splits[0]);
  }
  return null;
}

/** A system word before or after a label: "34E US", "US DDD", "34DD US & UK". */
function _slrSplitSystem(text) {
  let m = new RegExp(`^(.+?)\\s(${_slrSystemWord})(?:\\s?(?:&|AND|\\/)\\s?(${_slrSystemWord}))?$`).exec(text);
  if (m) return { body: m[1], system: _slrSystemNames[m[2]] + (m[3] ? `+${_slrSystemNames[m[3]]}` : '') };
  m = new RegExp(`^(${_slrSystemWord})\\s(.+)$`).exec(text);
  if (m) return { body: m[2], system: _slrSystemNames[m[1]] };
  return null;
}

// ---------------------------------------------------------------------------
// The reader
// ---------------------------------------------------------------------------

function _slrEmpty() {
  return {
    system: 'unknown',
    band: null,
    bandSystems: [],
    bandSpaced: false,
    cup: null,
    cupHalf: false,
    cupAlso: null,
    cupAlsoHalf: false,
    cupJoin: null,
    cupRange: null,
    cupRangeOpen: false,
    cupRangeHalf: null,
    cupFirst: false,
    labelSystem: null,
    letter: null,
    letterSpelling: null,
    letterModifier: null,
    letterIsCupName: false,
    letters: null,
    number: null,
    sizes: null,
    scaleName: null,
    also: null,
    alsoSize: null,
  };
}

/**
 * One size with no decoration around it: a band and cup, a cup, a letter, a
 * pair of letters, a letter with cups, a number, one size, a measurement.
 * Null when it is none of those.
 */
function _slrReadCore(t) {
  // A band and a cup: "34B", "34 E", "34DDD(F)", "32DD/E", "34C½", "75B",
  // "44 D-DD".
  const banded = /^(\d{1,3})(\s?)(.+)$/.exec(t);
  if (banded) {
    const cup = _slrReadCup(banded[3]);
    if (cup) {
      const n = Number(banded[1]);
      return { system: 'band_cup', band: n, bandSystems: sizeLabelBandSystems(n, banded[1].length), bandSpaced: !!banded[2], ...cup };
    }
  }
  // The same with the cup first: "A34", "DD 36".
  const cupFirst = new RegExp(`^(${_slrCupName})\\s?(\\d{2,3})$`).exec(t);
  if (cupFirst) {
    const n = Number(cupFirst[2]);
    return { system: 'band_cup', band: n, bandSystems: sizeLabelBandSystems(n, cupFirst[2].length), cup: cupFirst[1], cupFirst: true };
  }
  // A number alone: a band row's "34", a store's own "3", a dress size, "6.5".
  if (/^\d{1,3}(?:\.\d)?$/.test(t)) {
    const n = Number(t);
    return { system: 'number', number: n, bandSystems: sizeLabelBandSystems(n, t.includes('.') ? 0 : t.length) };
  }
  if (_slrOneSizeRe.test(t)) return { system: 'one_size' };
  const letter = _slrReadLetter(t);
  if (letter) {
    // "M" and "L" are also cup names. Which one a page means depends on the
    // row it sits in (sizeDataExtractor.js anchorsCupRow()), not on the label.
    const alsoCup = letter.spelling === 'abbreviation' && !letter.modifier && _slrRe(_slrCupName).test(t);
    return { system: 'letter', letter: letter.letter, letterSpelling: letter.spelling, letterModifier: letter.modifier, letterIsCupName: alsoCup };
  }
  const letters = _slrReadLetters(t);
  if (letters) return { system: 'letter_pair', letters: letters.letters, letterSpelling: letters.spelling };
  const letterCup = _slrReadLetterCup(t);
  if (letterCup) return { system: 'letter_cup', ...letterCup };
  const letterFit = _slrReadLetterFit(t);
  if (letterFit) return { system: 'letter_fit', ...letterFit };
  const fit = _slrReadFit(t);
  if (fit) return { system: 'fit', ...fit };
  const cup = _slrReadCup(t);
  if (cup) return { system: 'cup', ...cup };
  if (_slrIsMeasurement(t)) return { system: 'measurement' };
  return null;
}

// A letter size with a cup or a range of cups: "M (C-E)", "2XL (A-B)",
// "S DD", "S-DD", "LG D-CUP", "XSA-C", "1XF-G".
function _slrReadLetterCup(t) {
  const letterPart = `(${_slrLetterAbbrev}|${_slrLetterShort})`;
  const tries = [
    new RegExp(`^${letterPart}\\s*\\(\\s*(.+?)\\s*\\)$`),
    new RegExp(`^${letterPart}(?:\\s|\\s?-\\s?)(.+)$`),
    // Joined, and only with a range, since a joined "SD" or "MF" is too short
    // to be anything but a guess.
    new RegExp(`^${letterPart}(${_slrCupName}\\s*-\\s*${_slrCupName}\\+?)$`),
  ];
  for (const re of tries) {
    const m = re.exec(t);
    if (!m) continue;
    const cup = _slrReadCup(m[2]);
    if (!cup || cup.cupHalf || cup.cupJoin === 'bracket') continue;
    // "S-M" and "L-XL" are letter pairs; a cup that is also a letter size
    // (M, L) alone after a dash is left to that reading.
    if (!cup.cupRange && !cup.cupAlso && _slrReadLetter(cup.cup)) continue;
    return {
      letter: _slrShortToLetter[m[1]] || m[1],
      letterSpelling: _slrShortToLetter[m[1]] ? 'short' : 'abbreviation',
      ...cup,
    };
  }
  // Phase 414 (Phase 409's fix 7, Dan's decision at its merge): a letter size
  // spelled as a word, then two cups joined by a slash, "Medium B/C",
  // "X-Large D/DD" (Nordstrom's Ingrid & Isabel nursing bras). The two cups
  // are the range the option is made for, as "M (B-C)" would print it.
  const worded = /^(.+?)\s+([A-Z]{1,4}\s*\/\s*[A-Z]{1,4})$/.exec(t);
  if (worded) {
    const letter = _slrReadLetter(worded[1]);
    const cup = _slrReadCup(worded[2]);
    if (letter && !letter.modifier && cup && cup.cupJoin === 'slash' && cup.cupAlso && !cup.cupHalf && !cup.cupAlsoHalf
      && _slrCupLadderIndex(cup.cupAlso) === _slrCupLadderIndex(cup.cup) + 1) {
      return { letter: letter.letter, letterSpelling: letter.spelling, cup: null, cupHalf: false, cupAlso: null, cupJoin: null, cupRange: [cup.cup, cup.cupAlso], cupRangeOpen: false, cupRangeHalf: null };
    }
  }
  return null;
}

// Phase 426: a letter size with a fit word after it, "M BUSTY", "S REGULAR",
// "XL FULL CUP": the letter, and the fit as printed (spaces closed up). Which
// cups the fit holds is not in the label.
function _slrReadLetterFit(t) {
  const m = new RegExp(`^(.+?)\\s+(${_slrFitWords})$`).exec(t);
  if (!m) return null;
  const letter = _slrReadLetter(m[1]);
  if (!letter || letter.modifier) return null;
  return { letter: letter.letter, letterSpelling: letter.spelling, letterFit: m[2].replace(/\s+/g, ' ') };
}

// Phase 426: a fit option with the cups it is made for, in brackets: "BUSTY
// (E-H)", "SUPER BUSTY (I-K)", "REGULAR (A-DD CUP)". The cups are the
// listing's own letters, as printed; a fit word with no cups is not a fit
// option here (it says nothing about her cup).
function _slrReadFit(t) {
  const m = new RegExp(`^(${_slrFitWords})\\s*\\(\\s*(.+?)\\s*\\)$`).exec(t);
  if (!m) return null;
  const cup = _slrReadCup(m[2]);
  if (!cup || !cup.cupRange || cup.cupRangeOpen || cup.cupRangeHalf) return null;
  return { fit: m[1].replace(/\s+/g, ' '), cupRange: cup.cupRange };
}

// Phase 414: a cup's place on this project's ladder, for telling two
// neighbouring cups ("B/C", a range) from one size in two letterings ("E/DD").
function _slrCupLadderIndex(cup) {
  return ['AAA', 'AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'].indexOf(String(cup || '').toUpperCase());
}

// Phase 282's measurement test, moved here from sizeDataExtractor.js in Phase
// 362 so there is one copy: no letter once units are taken off, and either two
// numbers or one naming its unit. A bare number is a label, not a measurement.
function _slrIsMeasurement(t) {
  const withoutUnits = t.replace(/(?:INCHES|INCH|IN|CM|MM)\b\.?/g, ' ');
  const namesItsUnit = withoutUnits !== t;
  if (/[A-Z]/.test(withoutUnits)) return false;
  const numbers = withoutUnits.match(/\d+(?:\.\d+)?/g) || [];
  if (numbers.length === 2) return true;
  if (numbers.length !== 1) return false;
  return namesItsUnit || /[^0-9.\s]/.test(withoutUnits);
}

// A short summary of a second reading, for `also`.
function _slrSummary(read) {
  const out = { system: read.system };
  ['band', 'cup', 'cupAlso', 'cupRange', 'letter', 'letters', 'number', 'numbers', 'sizes', 'labelSystem'].forEach((k) => {
    if (read[k] != null && read[k] !== false) out[k] = read[k];
  });
  return out;
}

// One band/cup size in a list: "32DD", "36E-F", "34H+".
function _slrReadListSize(text) {
  const core = _slrReadCore(text.trim());
  return core && core.system === 'band_cup' && !core.cupFirst ? core : null;
}

/**
 * A size with something around it: a system word ("34E US"), a second
 * system ("US DDD - UK E"), a bracketed equivalent ("M (6 US)", "2 (SM)",
 * "L (32DD, 34D, 36C)"), a list of sister sizes ("34DDD/36DD"), a store's
 * size name before a list ("T4 - 32DD/34D/36C/38B").
 */
function _slrReadDecorated(t) {
  // Phase 364, Part 3: a letter size in brackets before the band/cup sizes it
  // is made for, a band or a band range and a cup or a cup range: True & Co's
  // "(X-Small) 30-32DD/DDD" and "(2X) 42-44D/DDD" on Amazon (read 2026-09-26),
  // "(Large) 38A/C". The slash is a RANGE here, not a pair: "D/DDD" skips DD.
  // Read as the letter, with its sizes as a band_cup_list, the shape
  // "L (32DD, 34D, 36C)" already reads as.
  const listed = new RegExp(`^\\(\\s*([^()]+?)\\s*\\)\\s*(\\d{2})(?:\\s?-\\s?(\\d{2}))?\\s?(${_slrCupName})(?:\\s?\\/\\s?(${_slrCupName}))?$`).exec(t);
  if (listed) {
    const letter = _slrReadCore(listed[1]);
    const from = Number(listed[2]);
    const to = listed[3] ? Number(listed[3]) : from;
    if (letter && letter.system === 'letter' && to >= from && to - from <= 12 && (to - from) % 2 === 0) {
      const sizes = [];
      for (let band = from; band <= to; band += 2) {
        sizes.push(listed[5] ? { band, cup: null, cupRange: [listed[4], listed[5]] } : { band, cup: listed[4] });
      }
      return { ...letter, letterIsCupName: false, also: { system: 'band_cup_list', sizes } };
    }
  }
  // "US DDD - UK E": one cup in two systems.
  const twoSystems = new RegExp(`^(${_slrSystemWord})\\s(.+?)\\s-\\s(${_slrSystemWord})\\s(.+)$`).exec(t);
  if (twoSystems) {
    // Each side is read as a cup first: "US L - UK HH" is two cups, and an L
    // alone would otherwise read as a letter size.
    const side = (text) => { const cup = _slrReadCup(text); return cup ? { system: 'cup', ...cup } : _slrReadCore(text); };
    const a = side(twoSystems[2]);
    const b = side(twoSystems[4]);
    if (a && b && a.system === b.system && (a.system === 'cup' || a.system === 'band_cup') && !a.cupAlso && !b.cupAlso) {
      return { ...a, labelSystem: _slrSystemNames[twoSystems[1]], also: { ..._slrSummary(b), labelSystem: _slrSystemNames[twoSystems[3]] } };
    }
  }
  // "34E US", "34DD US & UK", "34H+ UK", "US DDD".
  const marked = _slrSplitSystem(t);
  if (marked) {
    const core = _slrReadCore(marked.body);
    if (core && (core.system === 'band_cup' || core.system === 'cup')) return { ...core, labelSystem: marked.system };
  }
  // A list of band/cup sizes sold as one option, with or without a store's
  // own name for it first: "34DDD/36DD", "T4 - 32DD/34D/36C/38B".
  const named = /^([A-Z]{1,2}\d{1,2})\s-\s(.+)$/.exec(t);
  const listText = named ? named[2] : t;
  const parts = listText.split(/\s*[/,]\s*/);
  if (parts.length >= 2 && parts.every((p) => /^\d/.test(p))) {
    const sizes = parts.map(_slrReadListSize);
    if (sizes.every(Boolean)) {
      return { system: 'band_cup_list', sizes: sizes.map(_slrListEntry), scaleName: named ? named[1] : null };
    }
  }
  // Something with a bracketed second reading.
  const bracket = /^(.+?)\s?\(\s*(.+?)\s*\)$/.exec(t);
  if (bracket) {
    const outer = _slrReadCore(bracket[1].trim());
    const inner = _slrReadBracket(bracket[2]);
    if (outer && inner && ['number', 'letter', 'letter_pair'].includes(outer.system)) {
      // "L (12 UK)" is a letter size with its dress size, never cup L.
      return { ...outer, letterIsCupName: false, also: inner };
    }
  }
  // "1 / XS": a number and a letter as one option.
  const slashed = /^(\d{1,2})\s?\/\s?(.+)$/.exec(t);
  if (slashed) {
    const other = _slrReadCore(slashed[2]);
    if (other && (other.system === 'letter' || other.system === 'letter_pair')) {
      const n = Number(slashed[1]);
      return { system: 'number', number: n, bandSystems: sizeLabelBandSystems(n, slashed[1].length), also: _slrSummary(other) };
    }
  }
  return null;
}

function _slrListEntry(read) {
  const entry = { band: read.band, cup: read.cup };
  if (read.cupRange) { entry.cup = null; entry.cupRange = read.cupRange; }
  if (read.cupAlso) entry.cupAlso = read.cupAlso;
  return entry;
}

/**
 * What a bracket after a size says: a letter or letters ("SM", "XS-M"), a
 * number or a range of numbers with a system ("6 US", "2-4 US", "6-8"), a
 * range of cups ("A-C cups", "D+ cups"), or a list of band/cup sizes
 * ("32DD, 34D, 36C").
 */
function _slrReadBracket(text) {
  let t = String(text || '').trim();
  let labelSystem = null;
  const marked = new RegExp(`^(.+?)\\s(${_slrSystemWord})$`).exec(t);
  if (marked) { t = marked[1]; labelSystem = _slrSystemNames[marked[2]]; }
  const numbers = /^(\d{1,2}(?:\.\d)?)(?:\s?-\s?(\d{1,2}(?:\.\d)?))?$/.exec(t);
  if (numbers) {
    const out = { system: 'number', numbers: numbers[2] ? [Number(numbers[1]), Number(numbers[2])] : [Number(numbers[1])] };
    if (labelSystem) out.labelSystem = labelSystem;
    return out;
  }
  if (labelSystem) return null;
  const core = _slrReadCore(t);
  if (core && ['letter', 'letter_pair'].includes(core.system) && !core.letterModifier) return _slrSummary(core);
  const cups = _slrReadCup(t);
  if (cups && cups.cupRange) return { system: 'cup', cupRange: cups.cupRange };
  const parts = t.split(/\s*,\s*/);
  if (parts.length >= 1 && parts.every((p) => /^\d/.test(p))) {
    const sizes = parts.map(_slrReadListSize);
    if (sizes.every(Boolean)) return { system: 'band_cup_list', sizes: sizes.map(_slrListEntry) };
  }
  // Phase 426: a band range and a cup range written out, "FITS 32 TO 34, C TO
  // DD", "32-34, C-DD": every band of the range (in twos) with the cups, the
  // shape "L (32DD, 34D, 36C)" reads as a list.
  const spelled = new RegExp(`^(?:FITS\\s+)?(\\d{2})(?:\\s?(?:-|TO)\\s?(\\d{2}))?\\s*,?\\s+(${_slrCupName})(?:\\s?(?:-|TO)\\s?(${_slrCupName}))?(?:\\s?CUPS?)?$`).exec(t);
  if (spelled) {
    const from = Number(spelled[1]);
    const to = spelled[2] ? Number(spelled[2]) : from;
    if (to >= from && to - from <= 12 && (to - from) % 2 === 0) {
      const sizes = [];
      for (let band = from; band <= to; band += 2) {
        sizes.push(spelled[4] ? { band, cup: null, cupRange: [spelled[3], spelled[4]] } : { band, cup: spelled[3] });
      }
      return { system: 'band_cup_list', sizes };
    }
  }
  return null;
}

/**
 * The shape of one size label.
 *
 * `system` is one of:
 *   'band_cup'      a band and a cup: "34B", "34 E", "34DDD(F)", "32DD/E",
 *                   "75B", "A34" (cupFirst), "44 D-DD" (cupRange),
 *                   "34G (34I US)" (alsoSize), "34E US" (labelSystem)
 *   'band_cup_list' several band/cup sizes as one option: "34DDD/36DD",
 *                   "T4 - 32DD/34D/36C/38B" (scaleName T4)
 *   'cup'           a cup alone, as a split row prints it: "E", "E (DD)",
 *                   "DD/E", "C½", "US DDD - UK E", or a range "A-C"
 *   'letter'        one letter size: "M", "Medium", "MD", "MD++", "1X",
 *                   "L Plus", "M (6 US)" (also), "L (32DD, 34D, 36C)" (also)
 *   'letter_cup'    a letter size with a cup or a range of cups: "M (C-E)",
 *                   "XSA-C", "S DD", "LG D-CUP"
 *   'letter_pair'   two or more letter sizes as one option: "XS/S", "S-M",
 *                   "XL/1X", "S/M/L"
 *   'one_size'      "One Size", "OS", "O/S", "TU"
 *   'number'        a bare number: a band row's "34", a store's own "3", a
 *                   dress size "12", "2 (SM)" (also). The reader cannot tell
 *                   these apart, so `number` is set and `bandSystems` lists
 *                   what it could be as a band.
 *   'measurement'   a body measurement, not a size: `30"`, "74-76cm"
 *   'unknown'       anything else, with `text` kept
 *
 * @param {*} label - as the page printed it
 * @returns {object} every field of _slrEmpty(), plus raw, text and noise
 */
function readSizeLabel(label) {
  const clean = _slrClean(label);
  const t = clean.upper;
  const out = { raw: typeof label === 'string' ? label : String(label == null ? '' : label), text: t, ..._slrEmpty(), noise: clean.noise };
  if (!t) return out;

  // A band and a cup, with the store's own conversion in brackets:
  // "34G (34I US)", "34E (USA 34DDD/F)", "34E (US 34DDD)".
  const dual = new RegExp(`^(\\d{2,3})\\s?(${_slrAnyLetters})\\s*\\(\\s*(?:(?:US|USA)\\s+(\\d{2,3})\\s?(${_slrAnyLetters}(?:\\/${_slrAnyLetters})?)|(\\d{2,3})\\s?(${_slrAnyLetters}(?:\\/${_slrAnyLetters})?)\\s+(?:US|USA))\\s*\\)$`).exec(t);
  if (dual) {
    const n = Number(dual[1]);
    const alsoCups = (dual[4] || dual[6]).split('/');
    return {
      ...out,
      system: 'band_cup',
      band: n,
      bandSystems: sizeLabelBandSystems(n, dual[1].length),
      cup: dual[2],
      alsoSize: { band: Number(dual[3] || dual[5]), cup: alsoCups[0], cupAlso: alsoCups[1] || null, labelSystem: 'us' },
    };
  }

  const read = _slrReadCore(t) || _slrReadDecorated(t);
  return read ? { ...out, ...read } : out;
}

// What _slrClean() takes off that is only typography around a size and says
// nothing about it: Amazon's "(32) 32B" and "(36) C", Target's "40GWomens", a
// "Size" prefix, quotes. A stock note is not one of these: it says something
// about stock, and sizeDataExtractor.js readSelectOptionText() reads it.
// Phase 371: and a pack count ("36BSingle"), which says how many come in the
// box, not anything about the size.
var _slrSpellingNoise = ['repeated band', 'bracketed band', 'garment word', 'quotes', 'size prefix', 'pack count'];

/**
 * Whether everything the reader took off a label was only typography, so the
 * label reads the same as its plain spelling ("(32) 32B" as "32B").
 *
 * @param {{noise:string[]}} read - a readSizeLabel() result
 * @returns {boolean}
 */
function sizeLabelOnlySpelling(read) {
  return !!read && read.noise.every((n) => _slrSpellingNoise.includes(n));
}

/**
 * Whether a chart cell is a body measurement rather than a size (Phase 282):
 * `29"-30"`, "74-76cm", `30"`. sizeDataExtractor.js _sdeIsBareMeasurement()
 * asks this.
 *
 * @param {string} text
 * @returns {boolean}
 */
function sizeLabelIsMeasurement(text) {
  const t = String(text == null ? '' : text).trim().toUpperCase();
  return !!t && _slrIsMeasurement(t);
}

/**
 * Whether a cup name is one of the spellings this reader knows, for callers
 * that split a label themselves.
 *
 * @param {string} text
 * @returns {boolean}
 */
function isSizeLabelCupName(text) {
  return _slrRe(_slrCupName).test(String(text || '').trim().toUpperCase());
}

/**
 * Phase 383 (Dan's decision at the merge of Phases 381 and 382): a band/cup
 * option as the listing prints it, tidied for display. The listing's own label
 * is kept, its letters and spellings ("44F/DDD", "36 B/C" as "36B/C"), with
 * only its formatting tidied:
 *   - a repeated band in brackets dropped: Amazon's "(36) 36D" is "36D";
 *   - no space between band and cup: "34 DD" is "34DD";
 *   - cup letters in capitals: Target's "34e" is "34E".
 * Only a label this reader reads as a band and cup, with nothing taken off it
 * but a repeated band; every other label (a letter, "X-Small", "1Luxe", "S
 * (D-DD)", a store's own numbers) comes back as printed. For display only:
 * the stock match reads the raw label.
 *
 * @param {string} text - the option's own text
 * @returns {string}
 */
function tidyPrintedSizeLabel(text) {
  if (typeof text !== 'string') return text;
  const read = readSizeLabel(text);
  if (read.system !== 'band_cup' || read.noise.some((n) => n !== 'repeated band')) return text;
  return text.trim()
    .replace(/^\(\s*(\d{2,3})\s*\)\s*(?=\1(?!\d))/, '')
    .replace(/^(\d{2,3})\s+(?=[A-Za-z])/, '$1')
    .replace(/^(\d{2,3})([A-Za-z]+(?:\s*\/\s*[A-Za-z]+)*)/, (whole, band, cups) => `${band}${cups.toUpperCase()}`);
}

/**
 * Phase 427 (Dan, 2026-10-12): the cup group a listing's own title gives
 * ("Invisiwear Uplift Bra *B/C Cup", lululemon; "Vital Sports Bra D-DD",
 * Athleta; "Sports Bra A-D Cups", Halara; "Shock Absorber D+"), in this
 * project's letters, or null. Two letters joined by "-", "/", "–" or "to", or one
 * letter and "+" (that cup and every larger one). One group only, never a chain
 * of them ("B/C-E/F", Gymshark's title listing the cup groups its sizes come in)
 * and never a letter this project's letters don't name alike in every lettering
 * (E, F: "DD-F Cups"), which are never guessed.
 *
 * @param {string|null|undefined} title
 * @returns {{from:string, to:string, cups:string[], printed:string}|null}
 */
var _slrTitleLetter = '(AA|A|B|C|DDD|DD|D|E|F|FF|G|GG|H|HH|I|J|JJ|K)';
var _slrTitleGroupRe = new RegExp(`(?<![A-Za-z0-9/+\\-\u2013])\\*?(?:[Cc]ups?\\s+)?${_slrTitleLetter}(?:\\s*(?:-|\u2013|/|to)\\s*${_slrTitleLetter}|(\\+))(?:\\s*[Cc]ups?)?(?![A-Za-z0-9/+\\-\u2013])`, 'g');
function readTitleCupRange(title) {
  if (typeof title !== 'string' || !title) return null;
  const _szCupLetters = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine').CUP_LETTERS : CUP_LETTERS;
  const found = [];
  _slrTitleGroupRe.lastIndex = 0;
  let m;
  while ((m = _slrTitleGroupRe.exec(title))) found.push(m);
  if (found.length !== 1) return null;
  const [printed, a, b, plus] = found[0];
  const from = _szCupLetters.indexOf(a);
  const to = plus ? _szCupLetters.length - 1 : _szCupLetters.indexOf(b);
  if (from === -1 || to === -1 || from >= to) return null;
  return { from: _szCupLetters[from], to: _szCupLetters[to], cups: _szCupLetters.slice(from, to + 1), printed: printed.trim() };
}

/**
 * Phase 427 (Dan, 2026-10-12): the same bra in another cup group, where the
 * page links it: a link whose text is this listing's own title with only its
 * cup group changed ("Vital Sports Bra A-C" on "Vital Sports Bra D-DD"), as
 * Hotmilk links its Busty listing (426.7). A related product ("Vital Print
 * Sports Bra A-C") is not the same bra.
 *
 * @param {string} title - this listing's title
 * @param {string[]} linkTexts - the page's link texts
 * @returns {Array<{title:string, from:string, to:string, cups:string[]}>}
 */
function siblingCupGroupTitles(title, linkTexts) {
  const own = readTitleCupRange(title);
  if (!own) return [];
  const withoutGroup = (text, printed) => String(text).replace(printed, ' ').replace(/[*,|]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const ownWithoutGroup = withoutGroup(title, own.printed);
  const seen = new Set();
  const out = [];
  (linkTexts || []).forEach((text) => {
    if (typeof text !== 'string' || text.length > 160) return;
    const clean = text.replace(/\s+/g, ' ').trim();
    const range = readTitleCupRange(clean);
    if (!range || (range.from === own.from && range.to === own.to) || withoutGroup(clean, range.printed) !== ownWithoutGroup) return;
    const key = `${range.from}-${range.to}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ title: clean, from: range.from, to: range.to, cups: range.cups });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Phase 511 (SU-6): a swim or underwear listing's sizes, as the listing labels
// them, with their stock. Read only with the swimUnderwear flag on, for a
// listing src/pageGate.js pageGateAnswer() names a swim or underwear garment;
// nothing here is asked on a bra, and no card reads it until SU-8.
// ---------------------------------------------------------------------------

// The swim and underwear garments src/pageGate.js names (GARMENTS, less "bra").
var GARMENT_SIZE_GARMENTS = ['swim_top', 'swim_bottom', 'one_piece', 'swim_set', 'underwear'];

// What a size label is, in the words of SWIM_UNDERWEAR_PLAN.md ("How each garment is sized"):
//   letter      XS to XXL, 2XL, 3XL, "X LARGE", "SM" (the letter, canonical, in `letter`)
//   combined    two sizes sold as one: "S/M", "XS-S", "M-L", "5/S", "S (6/8)", "5 - 7"
//   numeric     an underwear number, 4 to 16 (Hanes, Jockey, Bali): read through the brand's own chart
//   dress       a swim dress size, 0 to 34 ("US4" too)
//   plus        0X to 9X (Teri prints up to 9X), and a "W" size (14W and up)
//   letter_cup  a letter with a cup line: "S-D+", "M D/DD", "S-DD"
//   dress_cup   a dress size with a cup line: "10D", "08DD", "10DDD"
//   band_cup    34D, "36 C": band/cup swim, which stays on the bra readers (Dan, MERGE_484 answer 8)
//   cup         a swim top's bare cup line, Beach Bunny's "DD" and "DDD" beside XS to XL (the 1.1.0 audit, F2.3)
//   one_size    "ONE SIZE", "OS"
//   unknown     anything else, its text kept: never forced into the nearest kind
// A size's torso length ("10 LONG", "16 W LONG", "2LT") is read apart from the size, in `length`, so a long
// size is never mixed with a regular one (the plan's open question for SU-6).
var GARMENT_SIZE_KINDS = ['letter', 'combined', 'numeric', 'dress', 'plus', 'letter_cup', 'dress_cup', 'band_cup', 'cup', 'one_size', 'unknown'];

var _sgrLength = /^(.*?\d.*?)\s*(?:-\s*)?(LONG TORSO|LONG|TALL|LT|PETITE)$/;
var _sgrDressCups = /^(?:[A-H]|DD|DDD|DDDD)$/;

// Phase 532 (the coordinator's brief, 2026-11-29: Torrid's 00 and 0, Phase 529): a size printed as a run of zeros is its
// own size, below 0 and each zero a step: 00 is read as -1 and 000 as -2 (`number`; src/garmentCard.js sizeKeys() keys
// them "N:00" and "N:000"). They were all 0, one key: a chart's 0 was matched to a listing's 000.
function _sgrSizeNumber(digits) {
  const d = String(digits);
  return /^0{2,}$/.test(d) ? 1 - d.length : Number(d);
}

/**
 * One swim or underwear size label's kind.
 *
 * @param {*} label - as the listing prints it
 * @param {string|null} garment - the listing's garment (src/pageGate.js): a whole number is an underwear number on
 *   underwear and a dress size on swim
 * @returns {{label:string, kind:string, length?:string, letter?:string, letters?:string[], number?:number,
 *   cup?:string, band?:number}}
 */
function readGarmentSizeLabel(label, garment) {
  const printed = String(label == null ? '' : label).replace(/\s+/g, ' ').trim();
  const out = { label: printed, kind: 'unknown' };
  if (!printed) return out;
  let text = printed.toUpperCase();
  const long = _sgrLength.exec(text);
  if (long) {
    text = long[1].trim();
    out.length = long[2] === 'PETITE' ? 'petite' : 'long';
  }
  const swim = garment === 'swim_top' || garment === 'swim_bottom' || garment === 'one_piece' || garment === 'swim_set';
  const wholeNumber = () => (garment === 'underwear' ? 'numeric' : (swim ? 'dress' : 'numeric'));
  // A women's plus "W" size: 14W, "16 W".
  const w = /^(\d{1,2})\s?W$/.exec(text);
  if (w) return { ...out, kind: 'plus', number: Number(w[1]) };
  // 0X to 9X.
  if (/^[0-9]X$/.test(text)) return { ...out, kind: 'plus', letter: text };
  // A US dress size as some swim stores print it: "US4", "AU8/US4" (the US part).
  const us = /(?:^|\/)\s*US\s?(\d{1,2})$/.exec(text);
  // `us`: the label itself says whose numbers they are (the 1.1.0 audit, F4.1).
  if (us) return { ...out, kind: 'dress', number: _sgrSizeNumber(us[1]), us: true };
  // Two numbers sold as one ("5 - 7", "7-8"): a combined size.
  const numberPair = /^(\d{1,2})\s?(?:-|\/)\s?(\d{1,2})$/.exec(text);
  if (numberPair) return { ...out, kind: 'combined', numbers: [_sgrSizeNumber(numberPair[1]), _sgrSizeNumber(numberPair[2])] };
  // A letter with a dress size in brackets: "S (6/8)", "XS (0-2)". Phase 532 (the store sweep's cause 3, Relleciga at
  // Walmart): with the system the numbers are in named first, "S (US 4/6)", "M (UK 10/12)". Only the letter is read
  // (RULEBOOK 512.6): the bracket's numbers are never matched as another chart's numbers.
  const letterDress = /^([A-Z0-9 ]{1,12}?)\s*\(\s*(?:(?:US|UK|AU|EU)\s?)?\d{1,2}\s?(?:-|\/)\s?\d{1,2}\s*\)$/.exec(text);
  if (letterDress) {
    const inner = readSizeLabel(letterDress[1]);
    if (inner.system === 'letter') return { ...out, kind: 'combined', letter: inner.letter };
    // Phase 514: one size with the sizes it fits in brackets: Hanky Panky's "One Size (2-12)" (read live 2026-11-21).
    if (inner.system === 'one_size') return { ...out, kind: 'one_size' };
  }
  // Phase 514: an underwear number joined to its letter by a hyphen, as "5/S" is by a slash: MeMoi's "4-XS" to
  // "9-XXL" (read live 2026-11-21). Only where the number is first and the rest reads as a letter.
  const numberLetter = /^(\d{1,2})\s?-\s?([A-Z][A-Z ]{0,11})$/.exec(text);
  if (numberLetter && garment === 'underwear') {
    const inner = readSizeLabel(numberLetter[2]);
    if (inner.system === 'letter' && inner.letter) return { ...out, kind: 'combined', number: Number(numberLetter[1]), letter: inner.letter };
  }
  // The 1.1.0 audit (F2.3, known item 8): a swim top's bare cup line, Beach Bunny's "DD" and "DDD" beside XS to XL (its
  // chart's own rows), is its own size: never a letter, and never the same as another label nobody can read.
  if ((garment === 'swim_top' || garment === 'one_piece' || garment === 'swim_set') && _sgrDressCups.test(text)) return { ...out, kind: 'cup', cup: text };
  // The 1.1.0 audit (F2.2): a cup line printed with a space at its hyphen, Cupshe's chart's "S -DD", is "S-DD".
  const spacedLine = /^([A-Z0-9]{1,4})\s*-\s*((?:[A-H]|DD|DDD|DDDD)\+?)$/.exec(text);
  if (spacedLine && /\s/.test(text)) {
    const joined = readGarmentSizeLabel(`${spacedLine[1]}-${spacedLine[2]}`, garment);
    if (joined.kind === 'letter_cup') return { ...joined, label: printed, ...(out.length ? { length: out.length } : {}) };
  }
  const read = readSizeLabel(text);
  switch (read.system) {
    case 'letter':
      // A "3X LARGE" is a letter (3XL); a bare "3X" is a plus size, above.
      return read.letter ? { ...out, kind: 'letter', letter: read.letter } : out;
    case 'letter_pair':
      return { ...out, kind: 'combined', letters: read.letters };
    case 'number':
      if (read.also && read.also.system === 'letter') return { ...out, kind: 'combined', number: read.number, letter: read.also.letter };
      return read.number == null ? out : { ...out, kind: wholeNumber(read.number), number: /^0{2,}$/.test(text) ? _sgrSizeNumber(text) : read.number };
    case 'letter_cup':
      // "S-D+" names a cup line from D up (`cups`, open-ended); "S-DD" one cup.
      return { ...out, kind: 'letter_cup', ...(read.letter ? { letter: read.letter } : {}), ...(read.cup ? { cup: read.cup } : {}),
        ...(read.cupRange ? { cups: read.cupRange.filter(Boolean), ...(read.cupRangeOpen ? { cupsOpen: true } : {}) } : {}) };
    case 'one_size':
      return { ...out, kind: 'one_size' };
    case 'band_cup':
      // A band of 28 or more is a bra band (band/cup swim); below it, a dress size with a cup line.
      if (read.band >= 28) return { ...out, kind: 'band_cup', band: read.band, cup: read.cup };
      if (swim && _sgrDressCups.test(read.cup || '')) return { ...out, kind: 'dress_cup', number: read.band, cup: read.cup };
      return out;
    default:
      return out;
  }
}

/**
 * Phase 511 (SU-6): the shape SU-8 builds the card from. One listing's garment, its sizes as the listing labels
 * them with their stock, and, for a set, which piece each size list sizes.
 *
 * @param {{garment:string, source:string, colour?:string|null, stockRead:boolean,
 *   groups:{piece:string, name?:string|null, options:{label:string, disabled?:boolean}[]}[],
 *   setShape?:string|null}} read - what the page's reader found: one group per size picker
 * @returns {{read:true, garment:string, source:string, colour:string|null, stockRead:boolean, setShape:string|null,
 *   pieces:{piece:string, name:string|null, sizes:{label:string, kind:string, inStock:boolean|null}[]}[]}
 *   |{read:false, garment:string|null, reason:string}}
 */
function garmentSizeRead(read) {
  const r = read || {};
  if (!GARMENT_SIZE_GARMENTS.includes(r.garment)) return { read: false, garment: r.garment || null, reason: 'not a swim or underwear garment' };
  const groups = (Array.isArray(r.groups) ? r.groups : []).filter((g) => g && Array.isArray(g.options) && g.options.length);
  if (!groups.length) return { read: false, garment: r.garment, reason: r.reason || 'no size picker was read' };
  const stockRead = r.stockRead === true;
  const pieces = groups.map((g) => {
    const seen = new Set();
    const sizes = [];
    g.options.forEach((o) => {
      const one = readGarmentSizeLabel(o && o.label, r.garment);
      if (!one.label || seen.has(one.label)) return;
      seen.add(one.label);
      // Stock as read: false where the page marks the size sold out, true where it lists it orderable,
      // null where the page states no stock at all. Never "in stock" for a size the page marks sold out.
      // A reader that knows each size's stock on its own says so in `stock` (true, false, or null: unknown).
      const own = o && Object.prototype.hasOwnProperty.call(o, 'stock') && (o.stock === true || o.stock === false || o.stock === null) ? o.stock : undefined;
      sizes.push({ ...one, inStock: o.disabled === true ? false : (own !== undefined ? own : (stockRead ? true : null)) });
    });
    // Phase 535: a swim top's cup picker beside its band picker (pickGarmentSizeClusters()), each cup as printed, sold
    // out where the page marks it, else unknown: a cup's mark follows the band chosen, so it is never read "in stock".
    const cups = Array.isArray(g.cups) && g.cups.length ? g.cups.filter((o) => o && typeof o.label === 'string')
      .map((o) => ({ label: o.label, inStock: o.disabled === true ? false : null })) : null;
    return { piece: g.piece || 'whole', name: g.name || null, sizes, ...(cups && cups.length ? { cups } : {}) };
  }).filter((p) => p.sizes.length);
  if (!pieces.length) return { read: false, garment: r.garment, reason: 'no size picker was read' };
  return {
    read: true,
    garment: r.garment,
    source: String(r.source || ''),
    colour: r.colour || null,
    stockRead,
    setShape: r.setShape || (r.garment === 'swim_set' ? (pieces.length > 1 ? 'two_pickers' : 'one_picker')
      : (pieces.length === 1 && pieces[0].cups ? 'band_and_cup_pickers' : null)),
    pieces,
  };
}

/**
 * Phase 511 (SU-6): which of the page's drawn button groups (content.js readSizeSelectorCandidates()) is the swim or
 * underwear listing's size picker. A group is a picker when it holds at least two labels (or one "one size") and
 * at least four in five of them read as sizes of a known kind, not all band/cup. Copies of one picker (a phone and a
 * computer layout of the same buttons) are one. Exactly one picker is read; more than one, or none, is a refusal:
 * which one sizes the listing is not guessed.
 *
 * Where the listing's own data names its sizes (content.js readListingSizeLabels(): a Shopify product's own variants,
 * its JSON-LD), only a group all of whose labels are the listing's own counts, and the fullest of those is the
 * listing's picker: a recommended product's "XS S M L XL" beside Andie's "XS S S-D+ M ..." is never read, and
 * neither is a "1 2 3" pager.
 *
 * @param {Array<Array<{label:string, disabled?:boolean}>>} clusters
 * @param {string} garment
 * @param {string[]} [ownLabels] - the listing's own sizes from its structured data, where read
 * @returns {{ok:true, groups:{piece:string, options:{label:string, disabled:boolean}[]}[]}|{ok:false, reason:string}}
 */
function pickGarmentSizeClusters(clusters, garment, ownLabels) {
  const own = new Set((Array.isArray(ownLabels) ? ownLabels : []).map((l) => String(l).replace(/\s+/g, ' ').trim().toUpperCase()).filter(Boolean));
  const pickers = [];
  const allSizes = new Map();
  const seen = new Set();
  // The 1.1.0 audit (F4.10, 511.2): the sold-out marks of each set of labels seen, so two pickers alike but for their marks
  // (another product's S to XL beside the listing's) are told apart from copies of one picker.
  const marksSeen = new Map();
  let markClash = false;
  (Array.isArray(clusters) ? clusters : []).forEach((cluster) => {
    const options = (Array.isArray(cluster) ? cluster : [])
      .filter((o) => o && typeof o.label === 'string' && o.label.trim())
      .map((o) => ({ label: o.label.replace(/\s+/g, ' ').trim(), disabled: o.disabled === true }));
    if (!options.length) return;
    // Phase 531 (the store sweep's cause 6): a run of ten or more whole numbers, each one more than the last, is a
    // measurement scale (Honeylove's "find your size" slider, waist inches 23 to 53, radio buttons in a carousel beside
    // its XS to 3X; frozen as su526-honeylove-underwear-1), never a size picker. Numbered sizes step by two (4 to 24), or
    // run short (a store's 1 to 8).
    if (_slrMeasurementScale(options.map((o) => o.label))) return;
    const kinds = options.map((o) => readGarmentSizeLabel(o.label, garment).kind);
    // A bare cup line ("DD") is a size of its own but counts as none here, so the four-in-five rule reads what it read
    // before the 1.1.0 audit (F2.3): BECCA's S, M, L and "D" stay unread (RULEBOOK 514.5).
    const known = kinds.filter((k) => k !== 'unknown' && k !== 'cup').length;
    const oneSize = options.length === 1 && kinds[0] === 'one_size';
    if (!oneSize && (options.length < 2 || known < Math.ceil(options.length * 0.8))) return;
    // A group of cup letters alone (a cup picker beside the size picker) is never the size picker (the 1.1.0 audit, F2.3).
    if (kinds.every((k) => k === 'band_cup' || k === 'unknown' || k === 'cup')) return;
    if (own.size && !options.every((o) => own.has(o.label.toUpperCase()))) return;
    const key = options.map((o) => o.label.toUpperCase()).join('|');
    const marks = options.map((o) => (o.disabled ? 'x' : '-')).join('');
    if (marksSeen.has(key) && marksSeen.get(key) !== marks) markClash = true;
    if (!marksSeen.has(key)) marksSeen.set(key, marks);
    if (seen.has(key)) return;
    seen.add(key);
    pickers.push(options);
    allSizes.set(options, known === options.length);
  });
  if (markClash) return { ok: false, reason: 'two drawn size pickers hold the same sizes with different sold-out marks; which one sizes this listing is not known' };
  // Several groups and no own sizes to tell them apart: a group whose every label is a size, where exactly one is,
  // over groups carrying a word ("Size" heading a recommended product's buttons, Summersalt's carousel).
  if (!own.size && pickers.length > 1) {
    const pure = pickers.filter((p) => allSizes.get(p));
    if (pure.length === 1) return { ok: true, groups: [{ piece: 'whole', options: pure[0], ..._sgrCupPickerBeside(pure[0], clusters, garment) }] };
  }
  if (!pickers.length) return { ok: false, reason: own.size ? "no drawn size picker holds only the listing's own sizes" : 'no size picker was found among the drawn buttons' };
  if (own.size && pickers.length > 1) {
    // The fullest of the groups the listing's own sizes allow; a tie between two different groups is not guessed.
    const most = Math.max(...pickers.map((p) => p.length));
    const fullest = pickers.filter((p) => p.length === most);
    if (fullest.length === 1) return { ok: true, groups: [{ piece: 'whole', options: fullest[0], ..._sgrCupPickerBeside(fullest[0], clusters, garment) }] };
  }
  if (pickers.length > 1) return { ok: false, reason: `${pickers.length} different size pickers are drawn; which one sizes this listing is not known` };
  return { ok: true, groups: [{ piece: 'whole', options: pickers[0], ..._sgrCupPickerBeside(pickers[0], clusters, garment) }] };
}

// The cup letters a bra's cup picker prints, in this project's letters and in UK letters. A `var`, as every top-level
// name here: this is a page script, put on a page again on the next click (Phase 422, src/pageScripts.test.js).
var _sgrCupPickerLetter = /^(AA|A|B|C|D|DD|DDD|DDDD|E|F|FF|G|GG|H|HH|I|J|JJ|K|KK|L|LL|M|N|O)$/;

/**
 * Phase 535 (Freya's band-and-cup bikini tops, the coordinator's brief of 2026-11-30): a swim top sold in two pickers,
 * a band ("Select Size (US)": 30 to 36) and a cup ("Select Cup Size (US)": C to I), as Freya's own store sells its
 * bikini tops. The band picker is the size picker read above; the cup picker beside it is kept with it (`cups`), so the
 * card can read her bra size across both. Only where the size picker is bands alone (28 to 56, even) and exactly one
 * other drawn group (copies of one are one) is cup letters alone; anything else keeps the read as it was.
 *
 * @returns {{cups:{label:string, disabled:boolean}[]}|{}}
 */
function _sgrCupPickerBeside(picker, clusters, garment) {
  if (garment !== 'swim_top' || !Array.isArray(picker) || picker.length < 2) return {};
  if (!picker.every((o) => /^\d\d$/.test(o.label) && Number(o.label) >= 28 && Number(o.label) <= 56 && Number(o.label) % 2 === 0)) return {};
  const found = new Map();
  (Array.isArray(clusters) ? clusters : []).forEach((cluster) => {
    const options = (Array.isArray(cluster) ? cluster : [])
      .filter((o) => o && typeof o.label === 'string' && o.label.trim())
      .map((o) => ({ label: o.label.replace(/\s+/g, ' ').trim(), disabled: o.disabled === true }));
    if (options.length < 2 || !options.every((o) => _sgrCupPickerLetter.test(o.label.toUpperCase()))) return;
    const key = options.map((o) => o.label.toUpperCase()).join('|');
    const marks = options.map((o) => (o.disabled ? 'x' : '-')).join('');
    if (!found.has(key)) found.set(key, { options, marks: new Set([marks]) });
    else found.get(key).marks.add(marks);
  });
  if (found.size !== 1) return {};
  const [only] = [...found.values()];
  // Copies of one cup picker with different sold-out marks: which marks are the listing's is not known, so none is kept.
  return { cups: only.marks.size === 1 ? only.options : only.options.map((o) => ({ label: o.label, disabled: false })) };
}

/**
 * Phase 531: whether a group's labels are a measurement scale: ten or more whole numbers, each one more than the last.
 *
 * @param {string[]} labels
 * @returns {boolean}
 */
function _slrMeasurementScale(labels) {
  if (!Array.isArray(labels) || labels.length < 10 || !labels.every((l) => /^\d{1,3}$/.test(String(l).trim()))) return false;
  const n = labels.map((l) => Number(String(l).trim()));
  return n.every((v, i) => i === 0 || v === n[i - 1] + 1);
}

/**
 * Phase 531 (the store sweep's cause 6; the coordinator's answers at ANSWERS_526_STAGE1.md): the listing's own size
 * labels from its structured data (content.js readListingSizeLabels()) that read as a size of the garment's kinds. Its
 * structured data can name something else under "size": ThirdLove's underwear variants carry each colour's name in
 * brackets there (frozen as su526-thirdlove-underwear-1 and -2), and five such names hid the one picker the page draws
 * (XS, SM, MD, LG, XL: "no drawn size picker holds only the listing's own sizes"). Where none of them reads as a size,
 * they are not the listing's sizes; where any does, they all stand and choose the listing's picker as before.
 *
 * @param {string[]} labels
 * @param {string} garment
 * @returns {string[]}
 */
function listingOwnGarmentSizes(labels, garment) {
  const list = Array.isArray(labels) ? labels : [];
  // Only where none of them reads as a size: a listing whose own labels mix sizes with a few the reader doesn't know
  // (Felina's "1X2X" beside "X-Small" to "XX-Large") keeps them all, so its picker reads as before.
  return list.some((label) => readGarmentSizeLabel(String(label == null ? '' : label), garment).kind !== 'unknown') ? list : [];
}

/**
 * Phase 514: a listing sold in one size only, from its product's own variant titles (a Shopify product's `meta`,
 * "<colour> / One Size"), where the page draws no picker to read: Skarlett Blue's "Vanilla / One Size", Hanky Panky's
 * "Central Park / CENTRAL PARK (NAVY) / One Size (2-12)" (both read live 2026-11-21; Phase 512's live check found
 * each "Couldn't read this listing's sizes."). The one-size label only where every variant names exactly one, the
 * same one, and no part of any variant reads as another size: a listing sold in sizes is never read as one size.
 *
 * @param {string[]} titles - each variant's title, its parts joined by " / "
 * @param {string} garment
 * @returns {string|null} the one-size label as printed, or null
 */
function oneSizeOfVariantTitles(titles, garment) {
  const list = (Array.isArray(titles) ? titles : []).map((t) => String(t == null ? '' : t));
  if (!list.length) return null;
  let label = null;
  for (const title of list) {
    const kinds = title.split(' / ').map((part) => readGarmentSizeLabel(part.trim(), garment));
    const sizes = kinds.filter((k) => k.kind !== 'unknown');
    if (sizes.length !== 1 || sizes[0].kind !== 'one_size') return null;
    if (label !== null && sizes[0].label !== label) return null;
    label = sizes[0].label;
  }
  return label;
}

/**
 * Phase 538 (the store sweep's Stage 2b, fix 5): a listing's sizes from the store's own variation tree (Target's
 * __NEXT_DATA__ variation_hierarchy, the tree the bra card's Phase 381 read finds: Color > Size, each size a child item
 * with its tcin), for a page that draws no size buttons at load (Target's phone page, its chips behind a "Size" tap).
 * The colour the address chooses (`chosenItem`, its ?preselect=, or `pageItem`), else the sizes every colour shares;
 * colours that differ with nothing choosing one, a tree with no size level, or a band and cup tree (the bra card's):
 * null. The tree states no stock.
 *
 * @param {object[]} hierarchy
 * @param {{chosenItem?:string, pageItem?:string}} [opts]
 * @returns {string[]|null}
 */
function variationTreeSizes(hierarchy, opts = {}) {
  if (!Array.isArray(hierarchy) || !hierarchy.length) return null;
  const isSize = (n) => n && /^\s*size\s*$/i.test(String(n.name || ''));
  const kids = (n) => (n && Array.isArray(n.variation_hierarchy) ? n.variation_hierarchy : []);
  if (hierarchy.some((n) => /band|cup/i.test(String(n.name || '')) || kids(n).some((k) => /band|cup/i.test(String(k.name || ''))))) return null;
  // One level of sizes, or colours each holding one.
  if (hierarchy.every(isSize)) return hierarchy.map((n) => String(n.value || '').trim()).filter(Boolean);
  const colours = hierarchy.filter((n) => kids(n).length && kids(n).every(isSize));
  if (colours.length !== hierarchy.length) return null;
  const sizesOf = (n) => kids(n).map((k) => String(k.value || '').trim()).filter(Boolean);
  const wanted = [opts.chosenItem, opts.pageItem].map((x) => String(x || '')).filter((x) => /^\d+$/.test(x));
  for (const item of wanted) {
    const colour = colours.find((n) => kids(n).some((k) => String(k.tcin || '') === item));
    if (colour) return sizesOf(colour);
  }
  const keys = new Set(colours.map((n) => sizesOf(n).join('|')));
  return keys.size === 1 ? sizesOf(colours[0]) : null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    variationTreeSizes,
    oneSizeOfVariantTitles,
    listingOwnGarmentSizes,
    readGarmentSizeLabel,
    garmentSizeRead,
    pickGarmentSizeClusters,
    GARMENT_SIZE_GARMENTS,
    GARMENT_SIZE_KINDS,
    readSizeLabel,
    sizeLabelBandSystems,
    sizeLabelIsMeasurement,
    sizeLabelOnlySpelling,
    isSizeLabelCupName,
    tidyPrintedSizeLabel,
    readTitleCupRange,
    siblingCupGroupTitles,
  };
}
