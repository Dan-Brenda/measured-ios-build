/**
 * Phase 485: the in-store scanner's tag reader and its answers (the build of Phase 481's
 * research, PHASE481_IN_STORE_SCANNER_FINDINGS.md, with Dan's answers, ANSWERS_481_SCANNER.md).
 *
 * Nothing here sizes anyone. It runs in My sizes' own JavaScriptCore context
 * (ios/App/MySizesEngine.swift), after the calculator's two built files and my-sizes.js, so her
 * size at a brand, its badge, its reason and her sister sizes are My sizes' own (myBrand(),
 * mySisters()), the engine's through the fit API's code. ios/scripts/stage.js writes it into
 * MySizes/scan.js behind the bra size translator's published brand list and its table of
 * labels (Phase 475, release/site/bra-size-translator.js and -data.js: each brand's names and
 * aliases, and each band and cup brand's label for every base size), which is how a brand's
 * name is found on a tag and how a label a brand prints two ways is caught.
 *
 * What is new here, and only here:
 *   - the tag reader: the brand and the size picked out of what the camera read (or what she
 *     typed), sizes marked UK, EU or FR read, store numbers and barcodes dropped, a tag that
 *     isn't a bra's told apart (Phase 481's rules, "Not a bra"), and a question where the tag
 *     disagrees with itself, never a guess;
 *   - the relation: the tag is her size, her sister size or another size at that brand, by
 *     the brand's own labels, so the scanner can never name a size My sizes doesn't;
 *   - Best Match in hand (Dan's rule): her exact size, at a brand whose answer for her is
 *     Strong Match, in her hand. Every other result keeps My sizes' badge. A brand with no
 *     record, or a letter read on each listing, gets no badge at all (Dan's answer 4).
 *
 * Every word is the approved word (the mockup's words list, Dan's answers 10 and 12), in
 * SCAN_WORDS below; ios/scan.test.js checks them against the list.
 *
 * The functions Swift calls take and return JSON text. Internal names carry `scan`, as the
 * bundle shares one global scope. Nothing here can send or store anything.
 */

// ---------------------------------------------------------------------------
// The words, as approved (the mockup's last section; Dan's answers 10 and 12).

const SCAN_WORDS = Object.freeze({
  title: 'Scan a tag',
  hint: "Point at the brand's tag or the size label inside the band.",
  hintTicket: "Not the store's price ticket: it doesn't name the brand.",
  typeIt: 'Type the brand and size',
  sizeFound: "Found the size. Now the brand's name.",
  sizeFoundDetail: "It's often on the back of the hang tag, or the other side of this label.",
  brandFoundDetail: "It's on the label sewn inside the band.",
  sizeWait: 'Size: not yet',
  brandWait: 'Brand: not yet',
  yourSize: 'Your size',
  inYourHand: 'Your size, in your hand',
  sisterSize: 'Your sister size',
  lookFor: 'Not your size. Look for',
  notYours: 'Not your size',
  standardYours: 'Your Measured Size',
  // The 1.1.0 audit's words (RULEBOOK "1.1.0 audit fixes: words", N19 and N20, Dan 2026-11-23), for the sheet Fix C draws
  // (F6.3: a typed size the engine can't read; F6.2: a sheet with nothing to show).
  // Phase 520 (Dan, 2026-11-24): "75E" dropped from the example (typed, it reads at 4 of 184 brands).
  typedUnread: 'Couldn\'t read "{size}" as a size. Type it as the tag shows it, such as 34DD or M.',
  somethingWrong: 'Something went wrong. Scan or type the tag again.',
  standardLookFor: 'Not your size. In standard US sizes, yours is',
  oneQuestion: 'One question',
  isBralette: 'Is it a bralette?',
  bralette: 'Bralette',
  anotherStyle: 'Another style',
  anotherStyleDetail: 'Such as a T-shirt, sports or wireless bra',
  couldNotRead: "Couldn't read this tag",
  couldNotReadLine: 'Try the size label sewn inside the band, turn on the light, or type it.',
  whichSize: 'Which size is it?',
  whichTag: 'Which tag is it?',
  twoBrands: "Two brands are in view. Pick the one on the bra you're holding, or move closer to its tag.",
  notABra: 'Not a bra',
  swimTop: "This is a swim top in letter sizes. Measured Size gives swim tops a size only when they're sold in band and cup sizes, like 34D.",
  isBra: 'Is it a bra?',
  aBra: 'A bra or bralette',
  somethingElse: 'Something else',
  braSizesOnly: "Measured Size gives bra sizes only, so there's no size for this here.",
  savedStore: 'Scanned in a store',
  // Phase 541: the calculator page's own lines where a body has no usual letter (release/site/bra-size-calculator.js
  // paintLetter()), so a letter tag is answered, never left unread.
  noUsualLetter: 'No usual letter for your size.',
  noLetterPast: 'No letter size for a size past the bands and cups Measured Size sizes.',
  // Phase 541, Dan's picks (ANSWERS_541_PICKS.md, 2026-12-05), word for word. Mockup 1A: the top line, then the verdict
  // (notYours, yourSize, sisterSize, standardYours, as before), then "Look for" and her size.
  youreHolding: "You're holding: {tag} ({Brand})",
  lookForShort: 'Look for',
  // Mockup 2: what the scanner read the tag as, and the way to change it (the list is "What are you holding?", today's).
  readAs: 'Read as:',
  change: 'Change',
  // Mockup 4: a brand we don't carry. Her Measured Size at Fair Match, with the card's own reason and My sizes' letter line.
  standardSizing: 'Standard sizing for your measurements',
  letterSizes: 'Letter sizes: {letter}',
  noChartYet: "We don't have {Brand} size chart yet.",
  addBrand: 'Ask us to add this brand',
  addBrandSubject: 'A brand to add',
  // Its mail's body: today's report lines (SCAN_GARMENT_WORDS's, 512.10), here for the bra-only scanner too.
  mailBrand: 'Brand on the tag: {Brand}',
  mailSize: 'Size on the tag: {size}',
  mailSaid: 'Measured Size said: {answer}',
  mailWrong: 'What was wrong (optional):',
});

/** A SCAN_WORDS line with its blanks filled. */
function scanFill(template, values) {
  return template.replace(/\{(\w+)\}/g, (m, key) => (values[key] == null ? m : String(values[key])));
}

/** "No Boundaries'" and "Wishlist's", as Dan's line for a brand we don't carry has them (2026-12-05). */
function scanChartPossessive(name) {
  return /s$/i.test(String(name || '')) ? `${name}'` : scanPossessive(name);
}

// The same address as src/wrongSizeReport.js MEASURED_SUPPORT_EMAIL (ios/scannerPicks541.test.js holds them equal), for the
// bra-only scanner, which loads no report file.
const SCAN_SUPPORT_EMAIL = 'support@measuredsize.com';

// "Bra" counts as a garment word only on a name line, never in care text (Phase 481, rule 2).
const SCAN_CARE_WORDS = /\b(wash|washing|dry|bleach|iron|tumble|remove|separately|machine|lay flat|line dry|do not|cold water|warm water|dry clean|pads? before)\b/i;
// The words that make a tag a bra's (on a name line).
const SCAN_BRA_WORDS = /\b(bras?|bralettes?|bralet|brassieres?|soutien|sost[eé]n|brasier|push[\s-]?up|underwire|under wire|wirefree|wire[\s-]?free|wireless|balconette|balcony|plunge|demi|longline|minimi[sz]er)\b/i;
// Garment words that aren't a bra decide first (rule 1): the result is "Not a bra".
const SCAN_OTHER_WORDS = /\b(period underwear|panties|panty|briefs?|hipsters?|thongs?|bikinis?|boy\s?shorts?|tangas?|swim\s?bottoms?|bikini\s?bottoms?|swimsuits?|one[\s-]piece|tankinis?|leggings)\b/i;
// The pieces a set prints its second size for (rule 5).
const SCAN_SET_PIECES = /\b(panties|panty|tangas?|thongs?|boy\s?shorts?|briefs?|bikinis?|hipsters?)\b/i;
const SCAN_SET_WORD = /\b(set|sets|2[\s-]?piece|two[\s-]piece)\b/i;
const SCAN_SWIM_TOP = /\b(swim\s?tops?|bikini\s?tops?|swim\s?bras?)\b/i;
// Style words a tag may print. Bralette decides ThirdLove's question; the rest say "another style".
const SCAN_BRALETTE_WORD = /\b(bralettes?|bralet)\b/i;
const SCAN_OTHER_STYLE_WORDS = /\b(t[\s-]?shirt|sports?\s?bras?|sport|wireless|wirefree|wire[\s-]?free|underwire|push[\s-]?up|plunge|balconette|strapless|minimi[sz]er|nursing)\b/i;
// Phase 414's disputed styles (src/styleModifiers.json disputedFactor): the card's own rule caps a
// Best Match at Strong Match for them (RULEBOOK 414.2, Dan's answer 5 at Phase 481).
const SCAN_DISPUTED_STYLES = [
  ['pushUp', /\bpush[\s-]?up\b/i],
  ['minimizer', /\bminimi[sz]er\b/i],
  ['mastectomy', /\bmastectomy\b/i],
  ['shelfBra', /\bshelf\s?bra\b/i],
  ['bustier', /\bbustier\b/i],
];
// A store's own ticket or shelf label: a price, or its words. They never name the brand.
const SCAN_TICKET = /(\$\s?\d+(?:\.\d\d)?|\b\d+\.\d\d\b|\bcompare at\b|\bcompare\b|\brollback\b|\breduced\b|\bmarkdown\b|\bclearance\b|\bour price\b|\bper each\b)/i;

// Letter sizes, as English, Spanish and French tags print them. Spanish and French letters are
// read only beside an English one ("S / P / CH"), never alone.
const SCAN_LETTERS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL', '5XL', '6XL', '0X', '1X', '2X', '3X', '4X', '5X', '6X'];
const SCAN_LETTER_WORDS = {
  'XX-SMALL': 'XXS', XXSMALL: 'XXS', 'X-SMALL': 'XS', XSMALL: 'XS', 'EXTRA-SMALL': 'XS', SMALL: 'S', MEDIUM: 'M', LARGE: 'L',
  'X-LARGE': 'XL', XLARGE: 'XL', 'EXTRA-LARGE': 'XL', 'XX-LARGE': 'XXL', XXLARGE: 'XXL', '2XL': 'XXL', '3XL': 'XXXL', XXXXL: '4XL',
};
const SCAN_FOREIGN_LETTERS = { P: 'S', CH: 'S', G: 'L', EG: 'XL', XG: 'XL', '2XG': 'XXL', '3XG': 'XXXL', '4XG': '4XL', '5XG': '5XL', TP: 'XS', ECH: 'XS', XCH: 'XS', T: null };
const SCAN_CUP = /^(AA|A|B|C|D|DD|DDD|DDDD|E|F|FF|G|GG|H|HH|I|J|JJ|K|KK|L|M|N|O)$/;
const SCAN_SYSTEMS = { US: 'us', USA: 'us', UK: 'uk', EU: 'eu', EUR: 'eu', FR: 'fr', IT: 'it' };

// Brand names that are also everyday words, or two or three letters: read only where the line
// is the name alone (a logo line), never inside a sentence ("Made on ...", "so soft").
const SCAN_WHOLE_LINE_KEYS = new Set(['on', 'so', 'bare', 'blush', 'hatch', 'sewn', 'pact', 'reveal', 'goddess', 'intimately', 'champion', 'pepper',
  'commando', 'thenatural', 'bodyup', 'stateofday', 'vabien', 'brooks', 'medela', 'joyspun', 'etam', 'huit', 'zara', 'gap', 'vs', 'vf', 'ck', 'ua', 'hm', 'jms',
  'dsg', 'alo', 'puma', 'soma', 'rago', 'miel', 'livy', 'olga', 'nike', 'hanes', 'bali', 'calia', 'elila', 'araks', 'cuup']);

/**
 * Brands with no record whose names Phase 481 found on Dan's tags and racks, and Phase 480 at
 * the off-price stores (PHASE481_IN_STORE_SCANNER_FINDINGS.md, "For the coordinator"). Named so
 * a tag that prints one is answered in standard US sizes with no badge, never as another brand.
 * A brand that gains a record moves to the record (ios/scan.test.js fails if one is in both).
 * Phase 505: Marika moved (its own chart, wired). A record awaiting the bust reader is no record
 * in any published list (src/brandMatcher.js), so Yogalicious, 90 Degree by Reflex, L*Space and
 * Rhone stay here, answered as before.
 * Phase 507: Nautica and Laura Ashley moved (one Dreamwear chart, wired); L'AGENCE and Polo Ralph
 * Lauren, awaiting the bust reader, were never named here.
 */
// Phase 542: No Boundaries left this list: Walmart's own label is a brand on record (its tag's bra chart, brands.json no_boundaries); Roxy, a swim brand on record (its own swim chart).
// Phase 509: Oh La La Cheri, Seven 'til Midnight, Yogalicious, L*Space, Rhone and 90 Degree by Reflex left this list when the
// bust reader published their records (each is now a brand on record, its letters from its bust chart).
const SCAN_UNRECORDED_BRANDS = ['Jezebel', 'Aéropostale', 'Lucky Brand', 'Marilyn Monroe', 'Juicy Couture', 'U.S. Polo Assn.',
  'Ellen Tracy', 'Jason Wu Intimates', 'Jason Wu', 'Danskin', 'Move Theology',
  'Booty by Brabants', 'Wishlist', 'Underwhere', 'Born', 'Steve Madden', 'Nicole Miller',
  'Baby Phat', 'Tahari', 'René Rofé', 'Gottex', 'Cath Kidston'];

// ---------------------------------------------------------------------------
// Reading the lines.

/** Brand names compared as tags print them: letters and digits only, in one case, accents off. */
function scanKey(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/['’]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
}

/** A line's words, as scanKey() reads each. */
function scanWords(line) {
  return String(line || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/['’]/g, '').toLowerCase().replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/).filter(Boolean);
}

let scanBrandIndexCache = null;
/** Every name a brand is known by (the translator's list), and the names with no record. */
function scanBrandIndex() {
  if (scanBrandIndexCache) return scanBrandIndexCache;
  const keys = new Map();
  const add = (key, value) => { if (key && key.length >= 2 && !keys.has(key)) keys.set(key, value); };
  const list = (typeof MEASURED_SCAN_BRANDS !== 'undefined' && MEASURED_SCAN_BRANDS.list) || [];
  list.forEach((b) => [b.name, b.id, ...(b.aliases || [])].forEach((n) => add(scanKey(n), { id: b.id, name: b.name })));
  // The calculator's own names too, where a brand's record names it otherwise (the same ids).
  SCAN_UNRECORDED_BRANDS.forEach((n) => add(scanKey(n), { id: null, name: n }));
  let longest = 1;
  keys.forEach((v, k) => { longest = Math.max(longest, scanWords(v.name).length, 1); });
  scanBrandIndexCache = { keys, longest: Math.min(Math.max(longest, 6), 8) };
  return scanBrandIndexCache;
}

/**
 * The brands named on a line: the longest name at each place, whole words only. A name that is
 * an everyday word counts only as the whole line. "b.tempt'd by Wacoal" names b.tempt'd alone:
 * a brand after "by" is its maker.
 */
function scanBrandsOnLine(line, spans) {
  const { keys, longest } = scanBrandIndex();
  const words = scanWords(line);
  const whole = words.join('');
  const found = [];
  for (let i = 0; i < words.length; i++) {
    let hit = null;
    for (let j = Math.min(words.length, i + longest); j > i; j--) {
      const key = words.slice(i, j).join('');
      const brand = keys.get(key);
      if (!brand) continue;
      if (SCAN_WHOLE_LINE_KEYS.has(key) && key !== whole) continue;
      hit = { ...brand, start: i, end: j };
      break;
    }
    if (!hit) continue;
    if (found.length && words[i - 1] === 'by' && found[found.length - 1].end === i - 1) { i = hit.end - 1; continue; }
    found.push(hit);
    i = hit.end - 1;
  }
  if (spans === true) return found.map(({ id, name, start, end }) => ({ id, name, whole: start === 0 && end === words.length }));
  return found.map(({ id, name }) => ({ id, name }));
}

/** One printed part of a size ("34DD", "UK", "M", "160") as the reader takes it. */
function scanPart(text) {
  const t = String(text || '').toUpperCase().replace(/^[([{]+|[)\]},;:.]+$/g, '');
  if (!t) return null;
  if (SCAN_SYSTEMS[t]) return { kind: 'system', system: SCAN_SYSTEMS[t] };
  const bc = /^(\d{2,3})\s?([A-Z]{1,4})$/.exec(t);
  if (bc && SCAN_CUP.test(bc[2])) {
    const band = Number(bc[1]);
    const inch = band >= 26 && band <= 58;
    const cm = band >= 60 && band <= 130 && band % 5 === 0;
    if (inch || cm) return { kind: 'bandCup', band, cup: bc[2], printed: `${band}${bc[2]}` };
    return null;
  }
  if (/^\d{2,3}$/.test(t)) return { kind: 'number', number: Number(t) };
  // Phase 541: a one-digit number ("9" in "9/2X") and a women's plus number ("18W" in "3X/18W"), read only as one half of
  // a compound label (scanSizesOnLine()); alone, neither is ever a size.
  if (/^\d$/.test(t)) return { kind: 'number', number: Number(t) };
  if (/^\d{1,2}W$/.test(t)) return { kind: 'plusNumber', number: Number(t.slice(0, -1)) };
  if (SCAN_LETTERS.includes(t)) return { kind: 'letter', letter: t };
  if (SCAN_LETTER_WORDS[t]) return { kind: 'letter', letter: SCAN_LETTER_WORDS[t] };
  if (Object.prototype.hasOwnProperty.call(SCAN_FOREIGN_LETTERS, t)) return { kind: 'foreign', letter: SCAN_FOREIGN_LETTERS[t] };
  if (SCAN_CUP.test(t)) return { kind: 'cup', cup: t };
  return null;
}

/**
 * The sizes printed on one line. Slashes join one size's parts ("S / P / CH" is one size in
 * three languages, "34C/M" a set's two, "38 / DD" a hanger clip's 38DD); "S/M" is a letter
 * range. A bare number is never a size, so "380" is never read as 38D (Phase 481), and hip
 * charts ("36-37 in") and height and chest marks ("165/100") are not sizes either.
 */
function scanSizesOnLine(line) {
  const text = String(line || '').replace(/[·•|,]/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim();
  const out = [];
  const tokens = text.split(' ');
  let system = null;
  tokens.forEach((token, ti) => {
    if (/^\d+(?:\.\d+)?-\d+/.test(token) || /^\d+(\.\d+)?"$/.test(token)) return;
    const raw = token.split('/');
    const parts = raw.map(scanPart);
    const asPrinted = (letter) => { const at = parts.findIndex((p) => p && p.kind === 'letter' && p.letter === letter); return at >= 0 ? raw[at].replace(/^[([{]+|[)\]},;:.]+$/g, '') : letter; };
    if (parts.length === 1 && parts[0] && parts[0].kind === 'system') { system = parts[0].system; return; }
    const markAfter = (() => { const next = scanPart(tokens[ti + 1]); return next && next.kind === 'system' ? next.system : null; })();
    const english = parts.filter((p) => p && p.kind === 'letter').map((p) => p.letter);
    const foreign = parts.filter((p) => p && p.kind === 'foreign').map((p) => p.letter).filter(Boolean);
    const bandCups = parts.filter((p) => p && p.kind === 'bandCup');
    // "38/DD": a band, then its cup.
    if (!bandCups.length && parts.length === 2 && parts[0] && parts[0].kind === 'number' && parts[1] && parts[1].kind === 'cup' && parts[0].number >= 26 && parts[0].number <= 58) {
      bandCups.push({ kind: 'bandCup', band: parts[0].number, cup: parts[1].cup, printed: `${parts[0].number}${parts[1].cup}` });
    }
    bandCups.forEach((bc, i) => {
      // "34B/C": a band and a cup range, both cups at that band.
      const next = parts[parts.indexOf(bc) + 1];
      const also = next && next.kind === 'cup' ? next.cup : null;
      const mark = system || markAfter;
      out.push({ kind: 'bandCup', band: bc.band, cup: bc.cup, ...(also ? { cupAlso: also } : {}), marked: mark,
        printed: `${mark ? `${mark.toUpperCase()} ` : ''}${bc.printed}${also ? `/${also}` : ''}` });
    });
    // Phase 541 (Dan's Fruit of the Loom "Size: 12/4X"): a number and a letter joined as one label ("12/4X", "9/2X", "5/S")
    // or a plus letter and its women's plus number ("3X/18W") are one size, kept as printed; a band ("36/M") is not one.
    const compound = !bandCups.length && parts.length === 2 && english.length === 1 && !foreign.length
      && parts.some((p) => p && ((p.kind === 'number' && p.number <= 24) || p.kind === 'plusNumber'));
    // A letter with its dress sizes in brackets after it ("XL (16-18)", "M (7-9)"): one size, kept as printed.
    const bracket = english.length === 1 && parts.length === 1 && /^\(\s*(?:(?:US|UK)\s?)?\d{1,2}\s?[-/]\s?\d{1,2}\s*\)$/i.test(tokens[ti + 1] || '') ? tokens[ti + 1] : null;
    if (compound || bracket) {
      const own = raw.join('/').replace(/^[([{]+|[)\]},;:.]+$/g, '');
      out.push({ kind: 'letter', letters: english, printed: bracket ? `${asPrinted(english[0])} ${bracket}` : own });
    } else if (english.length) {
      const same = [...new Set(english)];
      const agrees = foreign.every((f) => same.includes(f));
      if (same.length === 1 && agrees) out.push({ kind: 'letter', letters: same, printed: asPrinted(same[0]) });
      else if (same.length === 2 && !foreign.length) {
        const [a, b] = same.map((l) => SCAN_LETTERS.indexOf(l));
        if (Math.abs(a - b) === 1) out.push({ kind: 'letter', letters: same, printed: same.map(asPrinted).join('/') });
      }
    }
    system = null;
  });
  return out;
}

/** The garment phrase as printed, for "This tag says ...": the words around it, counts off, in title case. */
function scanGarmentPhrase(line) {
  const words = String(line || '').replace(/\s+/g, ' ').trim().split(' ')
    .filter((w) => !/^\d+$/.test(w) && !/^\d+-?(pk|pack|ct)$/i.test(w) && !/^(pack|pk)$/i.test(w));
  return words.map((w) => w.toLowerCase().replace(/(^|[-\s])([a-z])/g, (m, p, c) => p + c.toUpperCase())).join(' ');
}

/**
 * Everything one tag's lines say: its sizes, the brands named, its garment words, and its marks.
 * Lines are what the camera read (VisionKit or Vision), or what she typed.
 */
function scanReadLines(lines) {
  const read = { sizes: [], brands: [], braWord: false, other: null, swimTop: false, setWord: false, setPiece: false, bralette: false, otherStyle: false, disputed: null, ticket: false, pant: null, chartRow: false };
  const seen = new Set();
  (Array.isArray(lines) ? lines : []).forEach((raw) => {
    const line = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!line) return;
    const care = SCAN_CARE_WORDS.test(line);
    const ticket = SCAN_TICKET.test(line);
    if (ticket) read.ticket = true;
    // The 1.1.0 audit (F11.2): a line that is a brand's name and nothing else ("L SPACE") is the brand's, never a size.
    let nameOnly = false;
    scanBrandsOnLine(line, true).forEach(({ id, name, whole }) => {
      if (whole) nameOnly = true;
      const b = { id, name };
      const key = b.id || `unrecorded:${scanKey(b.name)}`;
      if (!seen.has(key)) { seen.add(key); read.brands.push(b); }
    });
    if (!care) {
      if (SCAN_BRA_WORDS.test(line)) read.braWord = true;
      if (SCAN_SWIM_TOP.test(line)) read.swimTop = true;
      const other = SCAN_OTHER_WORDS.exec(line);
      if (other && !read.other) read.other = scanGarmentPhrase(line);
      if (SCAN_SET_WORD.test(line)) read.setWord = true;
      if (SCAN_SET_PIECES.test(line)) read.setPiece = true;
      if (SCAN_BRALETTE_WORD.test(line)) read.bralette = true;
      if (SCAN_OTHER_STYLE_WORDS.test(line)) read.otherStyle = true;
      const disputed = SCAN_DISPUTED_STYLES.find(([, re]) => re.test(line));
      if (disputed && !read.disputed) read.disputed = disputed[0];
    }
    // Phase 541: "Pant Size: 26-28" is her waist range, as printed, never a size; what is before it on the line is read.
    const pant = /\bpants?\s*size\s*:?\s*([0-9][0-9WX\s/-]*[0-9WX])/i.exec(line);
    if (pant && !read.pant) read.pant = pant[1].replace(/\s+/g, ' ').trim();
    const sizeText = pant ? line.slice(0, pant.index) : line;
    // Phase 541: a row of the pack's size chart ("9/1X 45 - 46.5 14W/16W": a size with its measurements) is the chart's,
    // never the tag's size. (One size printed three ways on a line, "US 34DD · UK 34DD · EU 75E", is the tag's.)
    const found = !ticket && !nameOnly ? scanSizesOnLine(sizeText) : [];
    const measured = /(?:^|\s)\d{2}(?:\.\d+)?\s?-\s?\d{2}(?:\.\d+)?(?=["\s]|in\b|$)/.test(sizeText.replace(/\([^)]*\)/g, ''));
    const chartRow = found.length && measured;
    if (chartRow) read.chartRow = true;
    // A size on the store's own ticket or shelf label is the ticket's (or the shelf slot's), never the tag's.
    else found.forEach((s) => read.sizes.push(s));
  });
  // Phase 541 (Dan, 2026-12-05, from his No Boundaries tag): a brand name split across two lines ("NO" over "BOUNDARIES")
  // is read as one name. Two lines next to each other join only where neither names a brand of its own, neither holds a
  // digit, and their words together are a brand's whole name; care text and a store's ticket never join.
  scanSplitNames(lines).forEach((b) => {
    const key = b.id || `unrecorded:${scanKey(b.name)}`;
    if (!seen.has(key)) { seen.add(key); read.brands.push(b); }
  });
  // A "swim top" is not an "other" garment, and "bikini top" is a swim top, not a bikini.
  if (read.swimTop && read.other && /bikini/i.test(read.other) && !/bottom/i.test(read.other)) read.other = null;
  return read;
}

/** The brands whose names a tag prints split across two lines (scanReadLines()). */
function scanSplitNames(lines) {
  const { keys, longest } = scanBrandIndex();
  const kept = (Array.isArray(lines) ? lines : []).map((raw) => String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean);
  const found = [];
  for (let i = 0; i + 1 < kept.length; i++) {
    const [a, b] = [kept[i], kept[i + 1]];
    if ([a, b].some((l) => /\d/.test(l) || SCAN_CARE_WORDS.test(l) || SCAN_TICKET.test(l) || scanBrandsOnLine(l).length)) continue;
    const words = [...scanWords(a), ...scanWords(b)];
    if (words.length < 2 || words.length > longest) continue;
    const brand = keys.get(words.join(''));
    if (brand) found.push({ id: brand.id, name: brand.name });
  }
  return found;
}

// ---------------------------------------------------------------------------
// Sizes in Measured's letters, and in the brand's.

/** A band and cup read in Measured's own US letters, through the published tables only, or null (unread). */
function scanOurs(size, entry) {
  const ownSystem = entry && entry.band_labels && entry.band_labels.system;
  let system = size.marked;
  if (!system) {
    if (size.band >= 26 && size.band <= 58) system = 'own';
    else if (['eu', 'fr', 'it'].includes(ownSystem)) system = ownSystem;
    else if ([60, 65, 70].includes(size.band)) system = 'eu';
    else return null;
  }
  const cupIn = (cup) => (CUP_LETTERS.includes(cup) ? cup : null);
  if (system === 'us') return cupIn(size.cup) ? { band: size.band, cup: size.cup } : null;
  if (system === 'uk') {
    if (size.band < 26 || size.band > 58) return null;
    const c = _EB_SHARED_CUPS.includes(size.cup) ? { cup: size.cup } : toStandardCup(size.cup, { kind: LADDER_VOCABULARY, system: 'uk' });
    return c.cup ? { band: size.band, cup: c.cup } : null;
  }
  if (system === 'own') {
    const c = toStandardCup(size.cup, resolveCupLadder(entry || null));
    return c.cup ? { band: size.band, cup: c.cup } : null;
  }
  // EU, FR or IT: the band through the brand's own chart, then the project's table; the cup shared
  // (AA to D), or the brand's own pairing where its own labels are in that system. A continental
  // letter past D with no pairing is unread, as the engine leaves it (src/europeanBandLabels.js).
  const band = usBandFor(size.band, system, entry || null);
  if (band == null) return null;
  const pairs = entry && entry.band_labels && entry.band_labels.system === system ? (entry.band_labels.cups || {}) : {};
  const cup = _EB_SHARED_CUPS.includes(size.cup) ? size.cup : (Object.prototype.hasOwnProperty.call(pairs, size.cup) ? String(pairs[size.cup]) : null);
  return cup && CUP_LETTERS.includes(cup) ? { band, cup } : null;
}

/** A size in Measured's letters, as the brand labels it (src/cupDisplay.js displaySizeLabel()). */
function scanBrandLabel(ours, displayEntry) {
  const size = { band: ours.band, cup: ours.cup, label: `${ours.band}${ours.cup}` };
  return displaySizeLabel(size, displayEntry || null);
}

/**
 * A tag's size as the brand labels its sizes. Printed with no system at a brand with a record, it
 * is the brand's own label as printed (Knix's "28DD", Freya's UK "32E", Livy's French "85E"), but
 * for a centimetre band at a brand whose own labels aren't European, which is read through the
 * tables. Marked UK, US, EU or FR, it is read in Measured's letters, then labelled as the brand
 * labels it. Null where nothing published reads it.
 */
function scanTagLabel(size, entry, displayEntry) {
  const own = entry && entry.band_labels && ['eu', 'fr', 'it'].includes(entry.band_labels.system);
  if (entry && !size.marked && ((size.band >= 26 && size.band <= 58) || own)) return `${size.band}${size.cup}`;
  const ours = scanOurs(size, entry);
  if (!ours) return null;
  return entry ? scanBrandLabel(ours, displayEntry) : `${ours.band}${ours.cup}`;
}

/**
 * Phase 521 (Fix E, answer 6): a Knix tag printed with no system is in Knix's own letters, one step above
 * ours to its E/DDD (Knix's DD is our D, its E/DDD our DD, its F our DDD), meeting ours again at G and H
 * (src/cupDisplay.js's `knix` pairing). Its cup as Knix prints it ("E/DDD", or either half read alone)
 * with ours beside it, or null where it isn't a Knix band and cup: a tag marked US or UK, a centimetre
 * band, or a cup Knix doesn't print (past its H), each read as before.
 */
function scanKnixCup(tag, displayEntry) {
  if (typeof resolveCupDisplay !== 'function' || typeof CUP_DISPLAY_VOCABULARIES === 'undefined') return null;
  const vocab = resolveCupDisplay(displayEntry || null);
  if (!vocab || vocab !== CUP_DISPLAY_VOCABULARIES.knix || tag.marked || !tag.cup || !(tag.band >= 26 && tag.band <= 58)) return null;
  const printed = [tag.cup, tag.cupAlso].filter(Boolean).join('/').toUpperCase();
  const theirs = vocab.theirs.find((t) => t === printed || t.split('/').includes(printed));
  return theirs ? { theirs, ours: vocab.ours[vocab.theirs.indexOf(theirs)] } : null;
}

/** Her UK size, for "Your 32DDD is 32E in UK sizes." (Phase 408's form). */
function scanUkLabel(ours) {
  if (!ours) return null;
  const cup = _EB_SHARED_CUPS.includes(ours.cup) ? ours.cup : toBrandCup(ours.cup, { kind: LADDER_VOCABULARY, system: 'uk' }).cup;
  return cup ? `${ours.band}${cup}` : null;
}

/** "34DDD" read back to {band, cup} in Measured's letters, or null. */
function scanParseOurs(label) {
  const m = /^(\d{2})([A-Z]{1,4})$/.exec(String(label || '').replace(/\s+/g, '').toUpperCase());
  return m && CUP_LETTERS.includes(m[2]) ? { band: Number(m[1]), cup: m[2] } : null;
}

/** The base sizes a brand's label stands for, in the translator's table (its US labels, and its own European ones). */
function scanLabelBases(brandId, label) {
  const table = typeof MEASURED_SCAN_TABLE !== 'undefined' ? MEASURED_SCAN_TABLE : null;
  if (!table || !table.labels[brandId]) return [];
  const key = String(label).replace(/\s+/g, '').toUpperCase();
  const own = (table.own && table.own[brandId]) || [];
  const out = [];
  table.labels[brandId].forEach((l, i) => {
    if ([l, own[i]].some((x) => x != null && String(x).replace(/\s+/g, '').toUpperCase() === key)) out.push(table.sizes[i]);
  });
  return [...new Set(out)];
}

const scanSame = (a, b) => !!a && !!b && String(a).replace(/\s+/g, '').toUpperCase() === String(b).replace(/\s+/g, '').toUpperCase();
const scanLetterKey = (l) => ({ XXL: 'XXL', '2XL': 'XXL', XXXL: 'XXXL', '3XL': 'XXXL' }[String(l).toUpperCase()] || String(l).toUpperCase());

// ---------------------------------------------------------------------------
// The answer.

function scanPossessive(name) {
  return typeof possessiveName === 'function' ? possessiveName(name) : `${name}'s`;
}

function scanBadgeLine(answer) {
  return answer.badge ? `${answer.badge}: ${answer.reason ? answer.reason.charAt(0).toLowerCase() + answer.reason.slice(1) : ''}`.replace(/: $/, '') : '';
}

/** What VoiceOver says for a result, once: "Wacoal 32DDD. Your size. Best Match: your size, in your hand." */
function scanSpoken(answer) {
  const relation = answer.relation === 'her' ? 'Your size'
    : answer.relation === 'sister' ? 'Your sister size'
      // Phase 541: her Measured Size where nothing says whether the tag is hers.
      : answer.relation === 'measured' ? `${SCAN_WORDS.standardYours}, ${answer.big}`
        : answer.big ? `Not your size, look for ${answer.big}` : 'Not your size';
  const parts = [`${answer.brand} ${answer.tagPrinted}`, relation, scanBadgeLine(answer)].filter(Boolean);
  return `${parts.join('. ')}.`;
}

/** "Your size" or "Not your size. Look for 32DDD", for a row in "Scanned today". */
function scanRowLine(answer) {
  if (/(Look for|yours is)$/.test(answer.eyebrow)) return answer.big ? `${answer.eyebrow} ${answer.big}` : answer.eyebrow;
  if (answer.big && !scanSame(answer.big, answer.tagPrinted)) return `${answer.eyebrow}, ${answer.big}`;
  return answer.eyebrow;
}

/** The entry "Save" puts in the Saved list: no web address, "Scanned in a store" in place of a store. */
function scanSavedEntry(answer, now) {
  const caption = answer.relation === 'sister' ? SCAN_WORDS.sisterSize : (answer.badge ? SCAN_WORDS.yourSize : SCAN_WORDS.standardYours);
  return {
    id: `scan:${Math.floor(now)}`,
    address: '',
    store: SCAN_WORDS.savedStore,
    brand: answer.brand,
    style: answer.tagSize,
    photo: '',
    colour: '',
    caption: answer.big ? caption : '',
    size: answer.big || answer.tagSize,
    struck: false,
    yours: answer.own || '',
    herNote: '',
    badge: answer.badge || '',
    tone: answer.badge ? answer.tone : 'neutral',
    reason: answer.reason || '',
    stock: '',
    savedAt: Math.floor(now),
  };
}

/**
 * Phase 541, mockup 1A (Dan's pick, 2026-12-05): the verdict, large, and what to look for. Her size and her sister size
 * are the verdict alone ("Your size", "Your sister size", "Your Measured Size"), the tag's size in the top line; another
 * size is "Not your size", then "Look for" and her size where there is one. Other answers keep their own words.
 */
function scanVerdict(out) {
  if (out.relation === 'her' || out.relation === 'sister') return { verdict: out.eyebrow, lookFor: null };
  if (out.relation === 'another') return { verdict: SCAN_WORDS.notYours, lookFor: out.big ? SCAN_WORDS.lookForShort : null };
  return { verdict: null, lookFor: null };
}

/** A finished answer, with what every screen needs from it. */
function scanFinish(answer, now) {
  const out = { kind: 'answer', ...answer };
  out.chip = `This tag: ${answer.brand} ${answer.tagPrinted}`;
  // Phase 541, mockup 1A: "You're holding: 36D (Wacoal)", the top line.
  out.holding = scanFill(SCAN_WORDS.youreHolding, { tag: answer.tagPrinted, Brand: answer.brand });
  Object.assign(out, scanVerdict(out));
  // Phase 541, mockup 4: a brand we don't carry, "Ask us to add this brand" (never a brand on the bra list whose swim or
  // underwear chart isn't on file: listedBrandId, ios/mysizes/garments.js).
  if (!answer.brandId && !answer.listedBrandId) out.addBrand = true;
  out.accessibility = scanSpoken(out);
  out.row = scanRowLine(out);
  out.saved = scanSavedEntry(out, now);
  return out;
}

/** The fitting-room check for a sister size: the card's own delivery check, said for a fitting room (Phase 481's words). */
function scanFittingRoomCheck(relation) {
  const card = typeof fitCheckTipText === 'function' ? fitCheckTipText(relation) : null;
  if (!card) return null;
  const two = card.split(/(?<=\.) /).slice(0, 2).join(' ');
  return two.replace(/^When it arrives, check/, 'Try it on and check');
}

/**
 * Her own size at a brand with a record, by the brand's labels: her size, a sister size, or
 * another size. My sizes' cell (myBrand()) is the answer; the scanner adds only the relation.
 */
function scanKnownBandCup(ctx) {
  const { entry, brand, name, tag, m, data, now, disputed } = ctx;
  const cell = brand.bandCup;
  const decided = brand.decided.bandCup;
  const displayEntry = (decided && decided.displayEntry) || entry;
  // Phase 521 (Fix E, answer 6): a Knix tag is Knix's label, compared only with her size in Knix's letters.
  const knix = scanKnixCup(tag, displayEntry);
  const ours = knix ? { band: tag.band, cup: knix.ours } : scanOurs(tag, entry);
  const tagLabel = knix ? `${tag.band}${knix.theirs}` : scanTagLabel(tag, entry, displayEntry);
  if (!tagLabel) return null;
  const alsoLabel = !knix && tag.cupAlso ? scanTagLabel({ ...tag, cup: tag.cupAlso, printed: tag.printed.replace(/\/.*$/, '').replace(/[A-Z]+$/, tag.cupAlso) }, entry, displayEntry) : null;
  const her = cell && !cell.refused ? cell : null;
  const herOurs = her ? (scanParseOurs(her.own) || scanParseOurs(myHerBandCup(decided) && myHerBandCup(decided).label)) : null;
  const marked = tag.marked === 'uk';
  const ukLine = marked && herOurs ? `Your ${herOurs.band}${herOurs.cup} is ${scanUkLabel(herOurs)} in UK sizes.` : null;
  const lead = (line) => (ukLine ? `${ukLine} ${line}` : line);
  const tagShown = tag.printed.replace(/^(US|UK|EU|FR|IT) /, '');
  const base = { brand: name, brandId: entry.id, tagPrinted: tag.printed, tagSize: tagShown };
  const covers = (label) => scanSame(label, tagLabel) || (!!alsoLabel && scanSame(label, alsoLabel));
  // Phase 521 (Fix E, F1.7): her size in US letters ("your 34J") is not her size on a tag whose letter is one
  // the brand's ladder names past its display letters: Brooks's own J is our M, past its GG (our J). Only the
  // letters F1.7 added (the vocabulary's `ladderFrom`); a brand's other letters are compared as before.
  const vocab = typeof resolveCupDisplay === 'function' ? resolveCupDisplay(displayEntry) : null;
  const fromAt = vocab && vocab.ladderFrom ? vocab.ours.indexOf(vocab.ladderFrom) : -1;
  const tagAt = vocab && tag.cup ? vocab.theirs.indexOf(String(tag.cup).toUpperCase()) : -1;
  const brandPrints = fromAt !== -1 && tagAt >= fromAt;
  const isHer = her && (covers(her.size) || (her.own && !brandPrints && !knix && covers(her.own)));
  if (isHer) {
    const strong = her.rating === 'Good match' && !disputed;
    const big = marked && ours ? (scanUkLabel(ours) || her.size) : her.size;
    const own = marked ? `${herOurs.band}${herOurs.cup}` : her.own;
    if (strong) {
      return scanFinish({ ...base, relation: 'her', eyebrow: SCAN_WORDS.yourSize, big, own, badge: styleFitBadgeText('Great match'), tone: 'great', rating: 'Great match',
        reason: SCAN_WORDS.inYourHand, line: lead(`This is your size at ${name}, and you're holding it.`), whyTitle: 'Best Match',
        why: `Your size at ${name} is ${her.size}. This tag is ${her.size} and the bra is in your hand, so it's a Best Match.` }, now);
    }
    const reason = disputed && her.rating === 'Good match' ? ratingReasonPhrase('disputed-style') : her.reason;
    return scanFinish({ ...base, relation: 'her', eyebrow: SCAN_WORDS.yourSize, big, own, badge: her.badge, tone: her.tone, rating: her.rating, reason,
      line: lead(`This is your size at ${name}.`), whyTitle: her.size, why: her.why }, now);
  }
  const sisters = her ? mySisters(decided, entry, name).filter((s) => s.carried) : [];
  // Phase 518 (the 1.1.0 audit, F1.8): below band 28 she is sized at the 28 of her cups, the
  // size the brand makes for her (3.2.6), which her answer's own "Why" names as her sister size:
  // a tag in that size is her sister size, never "Not your size. Look for 26DDD".
  const at28 = her && decided && decided.adjusted && decided.adjusted.belowBandFloor && decided.adjusted.belowBandFloor.sister;
  const floorSister = at28 ? { size: displaySizeLabel(at28, displayEntry || null), own: null, where: 'One band up' } : null;
  const sister = sisters.find((s) => covers(s.size) || (s.own && !knix && covers(s.own)))
    || (floorSister && (covers(floorSister.size) || (!knix && covers(at28.label))) ? floorSister : null);
  if (sister) {
    const looser = sister.where === 'One band up';
    const rating = capRating(her.rating, 'Likely fits');
    const relation = looser ? 'sister-size-up' : 'sister-size-down';
    return scanFinish({ ...base, relation: 'sister', eyebrow: SCAN_WORDS.sisterSize, big: sister.size, own: sister.own, badge: styleFitBadgeText(rating), tone: 'sister', rating,
      reason: ratingReasonPhrase('sister-size'), line: lead(`The same cup volume with a ${looser ? 'looser' : 'firmer'} band. Your size at ${name} is ${her.size}.`),
      tip: scanFittingRoomCheck(relation) }, now);
  }
  if (!her) {
    const line = myRefusalLine(decided, null) || 'Not made in your size.';
    return scanFinish({ ...base, relation: 'another', eyebrow: SCAN_WORDS.notYours, big: null, badge: null, tone: 'warn', rating: null, reason: null,
      line: lead(`This tag is ${tagShown}. ${name} doesn't make your size: ${line}`) }, now);
  }
  const up = sisters.find((s) => s.where === 'One band up');
  const down = sisters.find((s) => s.where === 'One band down');
  const offer = up ? `, or try your sister size, ${up.size} (a looser band)` : (down ? `, or try your sister size, ${down.size} (a firmer band)` : '');
  return scanFinish({ ...base, relation: 'another', eyebrow: SCAN_WORDS.lookFor, big: her.size, own: her.own, badge: her.badge, tone: her.tone, rating: her.rating, reason: her.reason,
    line: lead(`This tag is ${tagShown}. Your size at ${name} is ${her.size}${offer}.`), whyTitle: her.size, why: her.why }, now);
}

/** A band and cup tag at a brand with no record (or none for band and cup sizes): her size in standard US sizes, no badge. */
function scanStandardBandCup(ctx) {
  const { name, tag, m, now } = ctx;
  const your = calcYourSize(m);
  // Phase 541 (the road to "Something went wrong"): a body past the bands or cups Measured Size sizes is answered, her
  // size and its note as the calculator says them ("30O+", "Past the largest cup we can size."), never left unread.
  if (!calcNamesASize(your)) {
    const shown = tag.printed.replace(/^(US|UK|EU|FR|IT) /, '');
    return scanFinish({ brand: name, brandId: null, tagPrinted: tag.printed, tagSize: shown, badge: null, tone: 'neutral', rating: null, reason: null,
      relation: 'another', eyebrow: SCAN_WORDS.standardLookFor, big: your.label, line: `This tag is ${shown}. ${your.note} No chart from ${name} on file.` }, now);
  }
  const herOurs = your.kind === 'belowFloor' ? your.size.belowBandFloor : your.size;
  const ours = scanOurs(tag, null);
  if (!ours) return null;
  const tagShown = tag.printed.replace(/^(US|UK|EU|FR|IT) /, '');
  const marked = tag.marked === 'uk';
  const ukLine = marked ? `Your ${herOurs.band}${herOurs.cup} is ${scanUkLabel(herOurs)} in UK sizes.` : null;
  const lead = (line) => (ukLine ? `${ukLine} ${line}` : line);
  const base = { brand: name, brandId: null, tagPrinted: tag.printed, tagSize: tagShown, badge: null, tone: 'neutral', rating: null, reason: null };
  const poss = scanPossessive(name);
  const coversHer = (ours.band === herOurs.band && ours.cup === herOurs.cup)
    || (tag.cupAlso && (scanOurs({ ...tag, cup: tag.cupAlso }, null) || {}).cup === herOurs.cup && ours.band === herOurs.band);
  if (coversHer) {
    return scanFinish({ ...base, relation: 'her', eyebrow: SCAN_WORDS.standardYours, big: marked ? scanUkLabel(ours) : your.label, own: marked ? your.label : null,
      line: lead(`This tag is your Measured Size. No chart from ${name} on file, so try it on.`) }, now);
  }
  return scanFinish({ ...base, relation: 'another', eyebrow: SCAN_WORDS.standardLookFor, big: your.label,
    line: lead(`This tag is ${tagShown}. Your Measured Size is ${your.label}. No chart from ${name} on file.`) }, now);
}

/** Her usual letter, with no badge: a brand with no record, or whose letters are read on each listing (Dan's answer 4). */
function scanUsualLetter(ctx) {
  const { name, tag, m, now, recorded } = ctx;
  const your = calcYourSize(m);
  const usual = calcUsualLetter(your);
  if (!usual || !usual.label) {
    // Phase 541 (the road to "Something went wrong"): no usual letter for her size (28D, 38H), or a size past the bands and
    // cups: her Measured Size, with the calculator's own line for it, never left unread.
    const why = usual ? SCAN_WORDS.noUsualLetter : SCAN_WORDS.noLetterPast;
    return scanFinish({ brand: name, brandId: ctx.brandId || null, tagPrinted: tag.printed, tagSize: tag.printed, relation: 'measured',
      eyebrow: SCAN_WORDS.standardYours, big: your.label, badge: null, tone: 'neutral', rating: null, reason: null,
      line: `${why} This tag is ${tag.printed}.${recorded ? '' : ` No chart from ${name} on file.`}` }, now);
  }
  const matches = tag.letters.some((l) => scanLetterKey(l) === scanLetterKey(usual.label));
  const poss = scanPossessive(name);
  const unchecked = recorded ? '' : (matches ? ` No chart from ${name} on file, so try it on.` : ` No chart from ${name} on file.`);
  return scanFinish({ brand: name, brandId: ctx.brandId || null, tagPrinted: tag.printed, tagSize: tag.printed, relation: matches ? 'her' : 'another',
    eyebrow: matches ? SCAN_WORDS.standardYours : SCAN_WORDS.standardLookFor, big: usual.label, badge: null, tone: 'neutral', rating: null, reason: null,
    line: `${usual.sentence} This tag is ${tag.printed}.${unchecked}` }, now);
}

/** A letter tag at a brand with a record for her letters: My sizes' letter, or the style question where its styles differ. */
function scanKnownLetter(ctx, choices) {
  const { entry, brand, name, tag, now, disputed, read } = ctx;
  const styles = brand.letterStyles || [];
  const lettered = styles.filter((s) => s.kind !== 'listing');
  if (!lettered.length) return scanUsualLetter({ ...ctx, recorded: true, brandId: entry.id });
  const [bralette, other] = styles;
  const differ = !(bralette.kind === other.kind && bralette.size === other.size && bralette.badge === other.badge);
  let cell = bralette;
  if (differ) {
    const said = choices.style || (read.bralette ? 'bralette' : (read.otherStyle ? 'other' : null));
    if (!said) {
      return { kind: 'question', question: 'style', eyebrow: SCAN_WORDS.oneQuestion, title: SCAN_WORDS.isBralette,
        line: `${scanPossessive(name)} letter sizes differ between its bralettes and its other styles, and the tag doesn't say which this is.`,
        options: [{ label: SCAN_WORDS.bralette, value: 'bralette' }, { label: SCAN_WORDS.anotherStyle, detail: SCAN_WORDS.anotherStyleDetail, value: 'other' }],
        chip: `This tag: ${name} ${tag.printed}` };
    }
    cell = said === 'bralette' ? bralette : other;
  }
  if (cell.kind === 'listing') return scanUsualLetter({ ...ctx, recorded: true, brandId: entry.id });
  const base = { brand: name, brandId: entry.id, tagPrinted: tag.printed, tagSize: tag.printed };
  if (cell.refused || !cell.size) {
    const decided = cell === bralette ? brand.decided.bralette : brand.decided.letterSized;
    const line = myRefusalLine(decided, 'letter') || 'Not made in your size.';
    return scanFinish({ ...base, relation: 'another', eyebrow: SCAN_WORDS.notYours, big: null, badge: null, tone: 'warn', rating: null, reason: null,
      line: `This tag is ${tag.printed}. ${name} doesn't make your size: ${line}` }, now);
  }
  const isHer = tag.letters.some((l) => scanLetterKey(l) === scanLetterKey(cell.size));
  if (isHer) {
    if (cell.rating === 'Good match' && !disputed) {
      return scanFinish({ ...base, relation: 'her', eyebrow: SCAN_WORDS.yourSize, big: cell.size, badge: styleFitBadgeText('Great match'), tone: 'great', rating: 'Great match',
        reason: SCAN_WORDS.inYourHand, line: `This is your size at ${name}, and you're holding it.`, whyTitle: 'Best Match',
        why: `Your size at ${name} is ${cell.size}. This tag is ${cell.size} and the bra is in your hand, so it's a Best Match.` }, now);
    }
    return scanFinish({ ...base, relation: 'her', eyebrow: SCAN_WORDS.yourSize, big: cell.size, badge: cell.badge, tone: cell.tone, rating: cell.rating,
      reason: disputed && cell.rating === 'Good match' ? ratingReasonPhrase('disputed-style') : cell.reason, line: `This is your size at ${name}.`, whyTitle: cell.size, why: cell.why }, now);
  }
  return scanFinish({ ...base, relation: 'another', eyebrow: SCAN_WORDS.lookFor, big: cell.size, badge: cell.badge, tone: cell.tone, rating: cell.rating, reason: cell.reason,
    line: `This tag is ${tag.printed}. Your size at ${name} is ${cell.size}.`, whyTitle: cell.size, why: cell.why }, now);
}

/** The sizes a tag shows, as one: agreeing sizes are one; sizes that aren't the same ask (never a guess). */
function scanOneSize(read, entry, displayEntry, choices) {
  const bandCups = read.sizes.filter((s) => s.kind === 'bandCup');
  const letters = read.sizes.filter((s) => s.kind === 'letter');
  if (bandCups.length) {
    if (choices.size) {
      const picked = bandCups.find((s) => s.printed === choices.size);
      if (picked) return { size: picked };
    }
    const readable = bandCups.map((s) => ({ s, ours: scanOurs(s, entry), tagLabel: scanTagLabel(s, entry, displayEntry) })).filter((x) => x.tagLabel);
    if (!readable.length) return { size: null, unread: true };
    const label = (x) => x.tagLabel.toUpperCase() + (x.s.cupAlso ? `/${x.s.cupAlso}` : '');
    const distinct = [];
    readable.forEach((x) => { if (!distinct.some((d) => label(d) === label(x))) distinct.push(x); });
    if (distinct.length === 1) {
      // The one printed as she'd read it: an unmarked size first, else the first marked one.
      const primary = readable.find((x) => !x.s.marked && label(x) === label(distinct[0])) || readable[0];
      return { size: primary.s, letterAlso: letters[0] || null };
    }
    const uk = distinct.find((x) => x.s.marked === 'uk');
    const line = uk
      ? `This tag shows two sizes that aren't the same: in UK sizes, ${uk.s.printed.replace(/^UK /, '')} is a US ${uk.ours.band}${uk.ours.cup}. Pick the one on the size label sewn inside.`
      : "This tag shows two sizes that aren't the same. Pick the one on the size label sewn inside.";
    return { question: { kind: 'question', question: 'size', eyebrow: SCAN_WORDS.whichSize, line,
      options: distinct.map((x) => ({ label: x.s.printed, value: x.s.printed, ...(x.s.marked && x.s.marked !== 'us' ? { detail: `A US ${x.ours.band}${x.ours.cup}` } : {}) })) } };
  }
  if (letters.length) {
    const keys = [...new Set(letters.map((l) => l.letters.map(scanLetterKey).join('/')))];
    if (keys.length === 1) return { size: letters[0] };
    if (choices.size) {
      const picked = letters.find((s) => s.printed === choices.size);
      if (picked) return { size: picked };
    }
    return { question: { kind: 'question', question: 'size', eyebrow: SCAN_WORDS.whichSize,
      line: "This tag shows two sizes that aren't the same. Pick the one on the size label sewn inside.",
      options: [...new Map(letters.map((l) => [l.printed, l])).values()].map((l) => ({ label: l.printed, value: l.printed })) } };
  }
  return { size: null };
}

/**
 * One tag, read: what the camera read so far (or what she typed), and what she has answered
 * (`choices`: brand, size, style, isBra). Kinds: 'noMeasurements', 'reading' (found so far, with
 * the hint), 'notABra', 'question', 'answer'.
 */
function scanAnswer(saved, lines, choices, opts) {
  const now = (opts && typeof opts.now === 'number') ? opts.now : Date.now();
  const typed = !!(opts && opts.typed);
  const m = myMeasurements(saved);
  if (!m) return { kind: 'noMeasurements' };
  const data = MEASURED_CALCULATOR_DATA;
  // Phase 543: the brands' own possessives (brands.json `possessive`, "No Boundaries'"), for every line below.
  if (typeof SIZING_CONSTANTS !== 'undefined' && SIZING_CONSTANTS && typeof SIZING_CONSTANTS.registerBrandPossessives === 'function'
    && data && data.brandData) SIZING_CONSTANTS.registerBrandPossessives(data.brandData.brands);
  const read = scanReadLines(lines);
  const c = { ...(choices || {}) };
  // Rule 1: a garment word that isn't a bra decides first, outside a set; a letter-sized swim top too.
  const set = (read.braWord || read.sizes.some((s) => s.kind === 'bandCup')) && read.setPiece && (read.setWord || read.braWord);
  const hasBandCup = read.sizes.some((s) => s.kind === 'bandCup');
  // Phase 513 (SU-11): with the swimUnderwear flag on (ios/mysizes/garments.js loaded, and only then), a swim or
  // underwear tag is the Beta's; a bra's tag goes on below exactly as before.
  if (typeof scanGarmentsOn === 'function' && scanGarmentsOn()) {
    if (c.garment === 'bra') c.isBra = true;
    const beta = scanBetaStep(saved, lines, read, c, { set, hasBandCup, now, typed, data });
    if (beta) return beta;
  }
  if (read.swimTop && !hasBandCup && read.sizes.length) return { kind: 'notABra', eyebrow: SCAN_WORDS.notABra, line: SCAN_WORDS.swimTop };
  if (read.other && !set && !(read.swimTop && hasBandCup)) {
    return { kind: 'notABra', eyebrow: SCAN_WORDS.notABra, line: `This tag says ${read.other}. ${SCAN_WORDS.braSizesOnly} Point at a bra's tag.` };
  }
  // The brand: hers, if she picked one or typed one; else the one the tag names.
  let brands = read.brands;
  if (c.brand) brands = [c.brand.id ? { id: c.brand.id, name: (data.names && data.names[c.brand.id]) || c.brand.name } : { id: null, name: String(c.brand.name || '').trim().slice(0, 40) }];
  if (brands.length > 1) {
    return { kind: 'question', question: 'brand', eyebrow: SCAN_WORDS.whichTag, line: SCAN_WORDS.twoBrands,
      options: brands.map((b) => ({ label: b.name, value: b.id || `unrecorded:${b.name}` })) };
  }
  const brandFound = brands[0] || null;
  const entry = brandFound && brandFound.id ? data.brandData.brands.find((b) => b.id === brandFound.id) : null;
  const name = brandFound ? ((entry && data.names && data.names[entry.id]) || brandFound.name) : null;
  // A ticket or shelf label with no brand: its sizes are the store's, not the tag's.
  if (read.ticket && !brandFound) read.sizes = [];
  const brand = entry ? myBrand(entry, m, data) : null;
  const displayEntry = brand && brand.decided.bandCup ? (brand.decided.bandCup.displayEntry || entry) : entry;
  const one = scanOneSize(read, entry, displayEntry, c);
  if (one.question) return { ...one.question, chip: name ? `This tag: ${name}` : null };
  const size = one.size;
  if (!size || !brandFound) {
    return {
      kind: 'reading',
      size: size ? size.printed : null,
      brand: name,
      chips: [size ? `Size: ${size.printed}` : (brandFound ? SCAN_WORDS.sizeWait : null), brandFound ? `Brand: ${name}` : (size ? SCAN_WORDS.brandWait : null)].filter(Boolean),
      title: size && !brandFound ? SCAN_WORDS.sizeFound : (brandFound && !size ? `Found ${name}. Now the size.` : null),
      detail: size && !brandFound ? SCAN_WORDS.sizeFoundDetail : (brandFound && !size ? (typeof scanGarmentsOn === 'function' && scanGarmentsOn() ? SCAN_GARMENT_WORDS.brandFoundDetail : SCAN_WORDS.brandFoundDetail) : null),
      ticket: read.ticket,
    };
  }
  // Rule 4: a letter size with no garment word asks once whether it is a bra.
  if (size.kind === 'letter' && !read.braWord && !set && !typed && c.isBra !== true) {
    if (c.isBra === false) return { kind: 'notABra', eyebrow: SCAN_WORDS.notABra, line: SCAN_WORDS.braSizesOnly };
    return { kind: 'question', question: 'isBra', eyebrow: SCAN_WORDS.oneQuestion, title: SCAN_WORDS.isBra,
      line: `The tag shows a size, ${size.printed}, but doesn't say what it's for.`,
      options: [{ label: SCAN_WORDS.aBra, value: 'yes' }, { label: SCAN_WORDS.somethingElse, value: 'no' }], chip: `This tag: ${name} ${size.printed}` };
  }
  // Phase 475's case: a label the brand prints for more than one size asks which the tag means.
  if (entry && size.kind === 'bandCup' && !size.marked && !c.base) {
    const bases = scanLabelBases(entry.id, size.printed);
    if (bases.length > 1) {
      return { kind: 'question', question: 'base', eyebrow: SCAN_WORDS.whichSize, line: `${size.printed} at ${name} can be more than one size. Pick the one the tag means:`,
        options: bases.map((b) => ({ label: b, value: b })), chip: `This tag: ${name} ${size.printed}` };
    }
  }
  const sold = entry && entry.sizing_systems && Array.isArray(entry.sizing_systems.sold) ? entry.sizing_systems.sold : [];
  const ctx = { entry, brand, name, tag: c.base ? { ...size, marked: 'us', ...scanParseOurs(c.base), printed: size.printed } : size, m, data, now, read, disputed: read.disputed };
  let answer = null;
  if (size.kind === 'bandCup') {
    answer = entry && sold.includes('band_cup') ? scanKnownBandCup(ctx) : scanStandardBandCup(ctx);
  } else {
    answer = entry && sold.includes('alpha_range_bucket') ? scanKnownLetter(ctx, c) : scanUsualLetter({ ...ctx, recorded: !!entry, brandId: entry ? entry.id : null });
  }
  if (!answer) return { kind: 'reading', size: size.printed, brand: name, chips: [`Size: ${size.printed}`, `Brand: ${name}`], title: null, detail: null, ticket: read.ticket, unread: true };
  // Rule 5: a set's letter is the other piece's, said once after the bra's answer.
  if (answer.kind === 'answer' && set && size.kind === 'bandCup' && one.letterAlso) {
    answer.line = `${answer.line} This set's ${one.letterAlso.printed} is its panty size.`;
    answer.saved = scanSavedEntry(answer, now);
  }
  // Phase 541, mockup 2 (Dan's pick): "Read as: Bra · Change" on a letter-sized tag read as a bra, the flag on; a band and
  // cup size is only ever a bra's, so it has nothing to change to.
  if (answer.kind === 'answer' && size.kind === 'letter' && typeof mySizesKindWord === 'function') {
    answer.readAs = mySizesKindWord('bra');
    answer.canChange = true;
  }
  return answer;
}

/**
 * Phase 513 (SU-11; RULEBOOK 512.9, 512.10): the Beta's step, with the flag on only. A tag that names a swim or
 * underwear garment (or that she says is one) gets the Beta's answer (ios/mysizes/garments.js); a kind it doesn't size,
 * "Not sized here"; a letter size that names no garment, "What are you holding?". Anything a bra's tag shows (a bra
 * word with its size, a band and cup size, a set) returns null, so the bra path below is today's. The Beta reads
 * letter sizes (XS to 6X, and two letters such as S/M), as the scanner already reads them.
 */
function scanBetaStep(saved, lines, read, c, ctx) {
  const said = c.garment && c.garment !== 'bra' ? c.garment : null;
  if (c.garment === 'bra') return null;
  // "Something else": Dan's line (2026-11-21, RULEBOOK 513.11), under "Not sized here" as the kinds it doesn't size.
  if (said === 'other') return { kind: 'notABra', eyebrow: SCAN_GARMENT_WORDS.notSized, line: SCAN_GARMENT_WORDS.somethingElse };
  if (ctx.set || ctx.hasBandCup) return null;
  const of = scanGarmentOf(lines);
  if (read.braWord && !said) return null;
  // The 1.1.0 audit (F2.6): a kind it doesn't size is refused whether or not the tag names a garment beside it ("Girls'
  // Bikini Top", "Men's Briefs", "Rash Guard Swim Top"): refusals stay refusals (510.4, 511.7, 513.9).
  if (of.refused && !said) return scanNotSized(of.refused);
  const garment = said || of.garment;
  // The brand: hers, if she picked or typed one; else the one the tag names on the bra list; else a swim or underwear one.
  let found = null;
  if (c.brand) found = c.brand.id ? { id: c.brand.id, name: (ctx.data.names && ctx.data.names[c.brand.id]) || c.brand.name } : { id: null, name: String(c.brand.name || '').trim().slice(0, 40) };
  else if (read.brands.length > 1) return null;
  else found = read.brands[0] || scanGarmentBrand(lines);
  const letters = read.sizes.filter((s) => s.kind === 'letter');
  if (!letters.length && !garment) return null;
  const one = scanOneSize({ ...read, sizes: letters }, null, null, c);
  if (one.question) return { ...one.question, chip: found ? `This tag: ${found.name}` : null };
  const size = one.size;
  if (!size || !found) {
    if (!garment && !(found && !read.brands.length)) return null;
    return {
      kind: 'reading',
      size: size ? size.printed : null,
      brand: found ? found.name : null,
      chips: [size ? `Size: ${size.printed}` : (found ? SCAN_WORDS.sizeWait : null), found ? `Brand: ${found.name}` : (size ? SCAN_WORDS.brandWait : null)].filter(Boolean),
      title: size && !found ? SCAN_WORDS.sizeFound : (found && !size ? `Found ${found.name}. Now the size.` : null),
      detail: size && !found ? SCAN_WORDS.sizeFoundDetail : (found && !size ? SCAN_GARMENT_WORDS.brandFoundDetail : null),
      ticket: read.ticket,
    };
  }
  if (!garment) return c.isBra === true ? null : scanGarmentQuestion(size, found.name);
  return scanGarmentAnswer({ garment, found, lines, size, saved, now: ctx.now });
}

// ---------------------------------------------------------------------------
// What Swift calls (ios/App/MySizesEngine.swift), JSON text in and out.

function scanParse(text, fallback) {
  try { return JSON.parse(text); } catch (err) { return fallback; }
}

/**
 * What the camera read so far, answered.
 * @param {string} savedJson - her saved measurements
 * @param {string} linesJson - the lines read, newest last
 * @param {string} choicesJson - what she answered: {brand:{id,name}, size, style, isBra, base}
 * @param {string} nowText - milliseconds, for the saved entry's date
 */
function scanTag(savedJson, linesJson, choicesJson, nowText) {
  const lines = scanParse(linesJson, []);
  const out = scanAnswer(scanParse(savedJson, null), Array.isArray(lines) ? lines.slice(-200) : [], scanParse(choicesJson, {}) || {}, { now: Number(nowText) || Date.now() });
  return JSON.stringify(out);
}

/** The typed fallback: a brand picked from the list (or one that isn't there) and the size as the tag prints it. */
function scanTyped(savedJson, brandJson, sizeText, choicesJson, nowText) {
  const brand = scanParse(brandJson, null);
  const choices = { ...(scanParse(choicesJson, {}) || {}), ...(brand && (brand.id || brand.name) ? { brand } : {}) };
  const out = scanAnswer(scanParse(savedJson, null), [String(sizeText || '').slice(0, 40)], choices, { now: Number(nowText) || Date.now(), typed: true });
  return JSON.stringify(out);
}

/**
 * Phase 541 (Dan's store test: "My brand isn't here" did nothing): a brand that isn't on the list. With a size typed, the
 * typed answer itself; with none yet, her Measured Size in today's words ("Your Measured Size", her size, "No chart from
 * [Brand] on file."), no badge, until Dan picks the unknown-brand screen's design (Phase 541, Part 2). Nothing is kept or
 * saved for it: no tag was read.
 */
function scanUnknownBrand(savedJson, brandJson, sizeText, choicesJson, nowText) {
  const brand = scanParse(brandJson, null) || {};
  const name = String(brand.name || '').trim().slice(0, 40);
  if (String(sizeText || '').trim()) return scanTyped(savedJson, JSON.stringify({ name }), sizeText, choicesJson, nowText);
  const saved = scanParse(savedJson, null);
  const m = myMeasurements(saved);
  if (!m) return JSON.stringify({ kind: 'noMeasurements' });
  // Phase 541, mockup 4 (Dan's pick, approved as drawn, 2026-12-05): her Measured Size at Fair Match, the card's own reason,
  // My sizes' letter line, "We don't have [Brand]'s size chart yet." and "Ask us to add this brand". Nothing is kept or
  // saved for it: no tag was read. With the flag on, "Read as: Bra · Change", and a pick gives her usual size for it.
  const choices = scanParse(choicesJson, {}) || {};
  const flag = typeof mySizesKindWord === 'function';
  const garment = flag && choices.garment && choices.garment !== 'bra' ? choices.garment : null;
  const noChart = scanFill(SCAN_WORDS.noChartYet, { Brand: scanChartPossessive(name) });
  const base = { kind: 'answer', relation: 'measured', brand: name, brandId: null, eyebrow: SCAN_WORDS.standardYours, rating: null, addBrand: true,
    ...(flag ? { readAs: mySizesKindWord(garment || 'bra'), canChange: true } : {}) };
  const spoken = (a) => [`${SCAN_WORDS.standardYours}, ${a.big || ''}`.replace(/, $/, ''), scanBadgeLine(a), a.letter ? `${a.letter}, ${a.letterBadge}` : null, a.line]
    .filter(Boolean).map((s) => s.replace(/\.$/, '')).join('. ') + '.';
  let out;
  if (garment) {
    out = scanUnknownGarment(saved, garment, base, noChart);
    if (out.kind === 'answer') out.accessibility = spoken(out);
    return JSON.stringify(out);
  }
  const your = calcYourSize(m);
  if (!calcNamesASize(your)) {
    // A body past the bands and cups: her size and its note, as the calculator says them; no badge it can't give.
    out = { ...base, big: your.label, badge: null, tone: 'neutral', reason: null, line: `${your.note} ${noChart}` };
  } else {
    const fair = styleFitBadgeText('Uncertain');
    const usual = calcUsualLetter(your);
    const api = typeof apiBaseSize === 'function' ? apiBaseSize(m, MEASURED_CALCULATOR_DATA) : null;
    const letter = usual && usual.label ? scanFill(SCAN_WORDS.letterSizes, { letter: usual.label }) : null;
    out = { ...base, big: your.label, badge: fair, tone: 'uncertain', reason: SCAN_WORDS.standardSizing, line: noChart,
      ...(letter ? { letter, letterBadge: (api && api.usual_letter && api.usual_letter.badge) || fair } : {}) };
  }
  out.accessibility = spoken(out);
  return JSON.stringify(out);
}

/**
 * Phase 541, mockup 4 with "Change" (the flag on): her usual size for a swim or underwear garment at a brand we don't
 * carry (My sizes' usual conversion, Fair Match), or "Add your hips to size this" where it needs a measurement she hasn't
 * saved; past the standard sizes, its badge and line.
 */
function scanUnknownGarment(saved, garment, base, noChart) {
  if (typeof _mgUsual !== 'function') return { ...base, big: null, badge: null, tone: 'neutral', reason: null, line: noChart };
  const usual = _mgUsual(saved, garment, _mgBraSize(saved));
  const at = { ...base, garment };
  if (usual.missing) return _mgAsk(usual.missing, { brand: base.brand, brandId: null, unknownBrand: true });
  if (usual.size) return { ...at, big: usual.size, badge: styleFitBadgeText('Uncertain'), tone: 'uncertain', reason: SCAN_WORDS.standardSizing, line: noChart };
  return { ...at, big: null, badge: usual.badge || null, tone: 'warn', reason: null, line: [usual.why, noChart].filter(Boolean).join(' ') };
}

/**
 * Phase 541, mockup 4: "Ask us to add this brand" opens her own mail app, as "Report a wrong answer" does: To support,
 * Subject "A brand to add", today's report lines (no size line where no tag was read). The app sends nothing.
 */
function scanAddBrandMail(answerJson) {
  const a = scanParse(answerJson, {}) || {};
  const to = typeof MEASURED_SUPPORT_EMAIL !== 'undefined' ? MEASURED_SUPPORT_EMAIL : SCAN_SUPPORT_EMAIL;
  const said = scanFill(SCAN_WORDS.mailSaid, { answer: a.big || '' }) + (a.badge ? `, ${a.badge}` : '');
  const body = [scanFill(SCAN_WORDS.mailBrand, { Brand: a.brand || '' }), a.tagPrinted ? scanFill(SCAN_WORDS.mailSize, { size: a.tagPrinted }) : null,
    said, SCAN_WORDS.mailWrong].filter(Boolean).join('\n');
  const subject = SCAN_WORDS.addBrandSubject;
  return JSON.stringify({ mailto: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, subject, body });
}

/** The brands a typed name finds, best first, as the translator finds them (names that start with it, then that contain it). */
function scanBrandSuggestions(text) {
  const key = scanKey(text);
  const list = (typeof MEASURED_SCAN_BRANDS !== 'undefined' && MEASURED_SCAN_BRANDS.list) || [];
  if (!key) return JSON.stringify([]);
  const names = (b) => [b.name, ...(b.aliases || [])].map(scanKey);
  const starts = list.filter((b) => names(b).some((n) => n.startsWith(key)));
  const contains = list.filter((b) => !starts.includes(b) && names(b).some((n) => n.includes(key)));
  return JSON.stringify([...starts, ...contains].slice(0, 8).map((b) => ({ id: b.id, name: b.name })));
}

/** Every brand name, for the still-picture reader's custom words (Vision reads a brand's name better knowing it). */
function scanBrandNames() {
  const list = (typeof MEASURED_SCAN_BRANDS !== 'undefined' && MEASURED_SCAN_BRANDS.list) || [];
  return JSON.stringify([...new Set([...list.flatMap((b) => [b.name, ...(b.aliases || [])]), ...SCAN_UNRECORDED_BRANDS])]);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { scanTag, scanTyped, scanUnknownBrand, scanAddBrandMail, scanBrandSuggestions, scanBrandNames, SCAN_WORDS, SCAN_UNRECORDED_BRANDS };
}
