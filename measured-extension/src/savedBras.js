/**
 * Phase 469 (Dan, 2026-11-04): Saved bras. "Save their favorite bras to come back
 * and view them later, like a cart." PHASE469_SAVED_BRAS_FINDINGS.md.
 *
 * A bra saved from the card is what the card showed that day, dated: never a new
 * answer, and never a stock line without its date. The list cannot check stock in the
 * background (the extension has no permission to, and must not try); the fresh answer
 * comes when she opens the listing and the card reads it as usual.
 *
 * Where it is kept: Chrome and Firefox, this browser's chrome.storage.local, under one
 * key beside her measurements. On iPhone and iPad, one list for the app and Safari: a
 * small file in the App Group (ios/Shared/SavedBras.swift), the only copy, changed one
 * bra at a time by its own messages to the Phase 419 handler. Whole-list "newest save
 * wins" could silently lose a bra there (Dan's answer 6). Nothing leaves the device but
 * the photos' own requests, when the list opens, which say nothing about her size.
 *
 * The page read (measuredSavedPageRead) runs only when she taps Save, by
 * chrome.scripting.executeScript, so the card's own read, its answer and the benchmark
 * responses are untouched. Nothing a page script loads names this file. No price is read:
 * no reader reads one (Dan's answer 3). A color the page doesn't plainly mark is left out,
 * never guessed (answer 4).
 *
 * Pure and Node-testable, but for the storage calls it is handed. Plain script in the
 * popup; exports for node. src/savedBrasView.js draws it.
 */

const SAVED_BRAS_KEY = 'measuredSavedBras';
const SAVED_BRAS_LIMIT = 100;
// Waits for the app's answer in Safari and the Shop tab, then says it couldn't be saved (Dan's answer 6).
const SAVED_APP_WAIT_MS = 2000;
// The longest text kept in one field, and the longest address (ios/Shared/SavedBras.swift, the same).
const SAVED_TEXT_MAX = 300;
const SAVED_ADDRESS_MAX = 2048;
const SAVED_BRA_FIELDS = Object.freeze(['id', 'address', 'store', 'brand', 'style', 'photo', 'colour', 'caption', 'size', 'struck', 'yours', 'herNote', 'badge', 'tone', 'reason', 'stock', 'savedAt']);
const SAVED_TONES = Object.freeze(['great', 'good', 'sister', 'likely', 'uncertain', 'neutral', 'warn']);
// A photo's row asks for no referrer; src is set only once the row is on screen (savedBrasView.js).
const SAVED_PHOTO_ATTRIBUTES = Object.freeze({ referrerpolicy: 'no-referrer', decoding: 'async', alt: '' });
// Phase 485 (Phase 481's build plan; the words approved by Dan, ANSWERS_481_SCANNER.md): a tag the app's
// in-store scanner read is saved with no web address, its id "scan:" and when it was saved, and
// "Scanned in a store" in place of a store. It has no listing to open. Only the app saves one (into
// the list it shares with Safari); Chrome and Firefox carry this unused.
const SAVED_SCANNED_STORE = 'Scanned in a store';
// Phase 513 (SU-10, RULEBOOK 497.11): what an item is, where it isn't a bra; a bra's entry has no kind, so it is the old
// entry exactly (ios/Shared/SavedBras.swift SavedBra.kinds, the same).
const SAVED_KINDS = Object.freeze(['swim_top', 'swim_bottom', 'one_piece', 'swim_set', 'underwear']);
const SAVED_SCAN_ID = /^scan:[0-9]{1,16}$/;
/** Whether an entry is a tag scanned in a store: no web address, a scan's id. */
function savedIsScanned(entry) {
  return !!entry && typeof entry.id === 'string' && SAVED_SCAN_ID.test(entry.id) && !entry.address;
}

// Every new line, word for word as Dan approved it (SAVED_BRAS_469_ANSWERS.md, answer 9).
const SAVED_LINES = Object.freeze({
  save: 'Save',
  saved: 'Saved',
  saveLabel: 'Save this bra',
  savedLabel: 'Saved, tap to remove',
  couldNotSave: "This bra couldn't be saved. Try again.",
  atLimit: "You've saved 100 bras, the most this list holds.",
  removeOldest: 'Remove the oldest and save this one',
  notNow: 'Not now',
  heading: 'Saved bras',
  back: 'Back',
  empty: 'Nothing saved yet. Open a bra, then tap Save on its card, and it will wait here.',
  // Dan, merge prompt, answer 3: the list that doesn't answer.
  couldNotOpen: "Your saved bras couldn't be opened right now. Close this and try again.",
  olderMeasurements: 'Saved before you updated your measurements.',
  remove: 'Remove',
  clear: 'Clear all',
  underList: 'This is what your card said the day you saved each one. Open one to read it fresh.',
  privateWindow: 'This is a private window, so nothing can be saved here. Bras you saved in a regular window are below.',
  // Phase 470 (Dan's answers, 2026-11-04): a saved bra's way into the report flow.
  boughtIt: 'Bought it? Tell us how it fit.',
  boughtItLead: "Opens an email to Measured Size with this bra's details, the size shown and your browser's name. Nothing is sent until you send it.",
});
const SAVED_WHERE_BROWSER = "Saved is kept in this browser. It isn't shared with your phone or other computers.";

// The 1.1.0 audit's words (N2, F5.4, Dan 2026-11-23): with the swimUnderwear flag on, Saved's own words name items, not
// bras (popup.js swimUnderwearSavedWords() turns them on; the app's are Fix C's). Flag off, SAVED_LINES as before.
const SAVED_LINES_ITEMS = Object.freeze({
  saveLabel: 'Save this item',
  atLimit: "You've saved 100 items, the most this list holds.",
  boughtItLead: "Opens an email to Measured Size with this item's details, the size shown and your browser's name. Nothing is sent until you send it.",
});
let savedItemWords = false;
function savedUseItemWords(on) { savedItemWords = on === true; }
/** One of Saved's lines, the flag-on one where it has one. */
function savedLine(key) { return savedItemWords && SAVED_LINES_ITEMS[key] ? SAVED_LINES_ITEMS[key] : SAVED_LINES[key]; }

function savedLinkText(count) { return count > 0 ? `Saved (${count})` : 'Saved'; }
function savedLinkLabel(count) {
  if (savedItemWords) return count > 0 ? `Saved, ${count}` : 'Saved, none yet';
  return count > 0 ? `Saved bras, ${count}` : 'Saved bras, none yet';
}
function savedClearArmed(count) { return `Press again to clear all ${count}`; }
/** What two names are compared by: any case, with or without an apostrophe or an accent. */
function savedComparable(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/['\u2019]/g, '').toLowerCase();
}
/** Whether a name holds these words whole: Gap is in "Gap Lace Bra", not in "Gapless Bra". */
function savedNameHolds(name, words) {
  const partOfAWord = (ch) => /[\p{L}\p{N}]/u.test(ch || ' ');
  for (let at = name.indexOf(words); at >= 0; at = name.indexOf(words, at + 1)) {
    if (!partOfAWord(name[at - 1]) && !partOfAWord(name[at + words.length])) return true;
  }
  return false;
}
/**
 * The entry's name (Dan's Chrome check, merge prompt, answer 6): the listing's own name alone
 * where it already contains the brand's name, else the brand in front. "Auden (Target)" is
 * named Auden, its brackets say where it is sold; "Lane Bryant / Cacique" has two names.
 * ios/Shared/SavedBras.swift, the same.
 */
function savedTitle(entry) {
  const brand = String((entry && entry.brand) || '').trim();
  const style = String((entry && entry.style) || '').trim();
  if (!brand) return style;
  const listing = savedComparable(style);
  const named = brand.replace(/\s*\(.*\)\s*$/, '').split(' / ').map(savedComparable).filter(Boolean);
  return named.some((name) => savedNameHolds(listing, name)) ? style : `${brand} ${style}`.trim();
}
function savedRemoveLabel(entry) { return `Remove ${savedTitle(entry)} from Saved`; }
function savedOpenLabel(entry) { return `Open ${savedTitle(entry)} at ${(entry && entry.store) || ''}`.trim(); }
function savedBoughtItLabel(entry) { return `Bought ${savedTitle(entry)}? Tell us how it fit.`; }

/** Where the list stays, for the line under it: the device she holds on iPhone and iPad, else this browser. */
function savedWhereLine(runtime, userAgent, maxTouchPoints) {
  const browser = typeof measuredBrowser === 'function' ? measuredBrowser(runtime) : 'chrome';
  if (browser === 'safari') {
    const ua = String(userAgent || '');
    const device = /\b(iPhone|iPod)\b/.test(ua) ? 'iPhone'
      : (typeof measuredPopupIsIPad === 'function' && measuredPopupIsIPad('safari', ua, maxTouchPoints) ? 'iPad' : null);
    if (device) return 'Saved is one list for the Measured Size app and Safari.';
  }
  return SAVED_WHERE_BROWSER;
}

const SAVED_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The card's words, after "Saved Nov 4:": a capital only where it is a name or all capitals. */
function savedStockWords(stock) {
  const text = String(stock || '').trim();
  if (!text) return '';
  const first = text.split(/\s+/)[0];
  const common = /^(In|Out|Sold|Not|No|Only|Low|Limited|Check|Availability|Available|Unavailable|Closest|Your|Back|Backordered|Ships|Product|Size|This|The|You're)$/;
  return common.test(first) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** "Saved Nov 4: in stock". The one way a stock line is ever shown in the list: never without its date. */
function savedDayWords(entry, now) {
  const at = new Date(entry && entry.savedAt);
  const thisYear = new Date(typeof now === 'number' ? now : Date.now()).getFullYear();
  const year = at.getFullYear() === thisYear ? '' : `, ${at.getFullYear()}`;
  return `${SAVED_MONTHS[at.getMonth()]} ${at.getDate()}${year}`;
}

function savedDateLine(entry, now) {
  const stock = savedStockWords(entry && entry.stock);
  return `Saved ${savedDayWords(entry, now)}${stock ? `: ${stock}` : ''}`;
}

/** The added line (Dan's answer 8): a saved size from before her latest measurements. It recomputes nothing. */
function savedOlderLine(entry, measuredAt) {
  return typeof measuredAt === 'number' && entry && typeof entry.savedAt === 'number' && entry.savedAt < measuredAt
    ? SAVED_LINES.olderMeasurements : '';
}

// Tags a link adds, never the listing's own: the same bra from an ad or a search is one entry.
const SAVED_DROPPED_PARAMS = /^(utm_.+|gclid|gbraid|wbraid|dclid|fbclid|msclkid|ttclid|twclid|yclid|igshid|mc_cid|mc_eid|_ga|_gl|irclickid|clickid|ref_|ref|keywords|qid|sr|crid|sprefix|dib|dib_tag|pd_rd_.+|pf_rd_.+|content-id|sp_csd|spla|linkcode|tag)$/i;

/** The listing's address, as the list keeps it: a web page only, no fragment, no ad tags. Null for anything else. */
function savedCleanAddress(address) {
  let url;
  try { url = new URL(String(address || '')); } catch (err) { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.hash = '';
  const host = url.hostname.toLowerCase();
  const amazon = /(?:^|\.)amazon\.[a-z.]+$/.test(host) && /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i.exec(url.pathname);
  if (amazon) url.pathname = `/dp/${amazon[1]}`;
  const dropped = [...url.searchParams.keys()].filter((key) => SAVED_DROPPED_PARAMS.test(key));
  dropped.forEach((key) => url.searchParams.delete(key));
  const whole = url.toString();
  return whole.length <= SAVED_ADDRESS_MAX ? whole : null;
}

/** One bra, one entry: its clean address. */
function savedId(address) { return savedCleanAddress(address); }

const SAVED_STORE_NAMES = Object.freeze({
  'amazon.com': 'Amazon', 'walmart.com': 'Walmart', 'target.com': 'Target', 'macys.com': "Macy's", 'nordstrom.com': 'Nordstrom',
  'kohls.com': "Kohl's", 'jcpenney.com': 'JCPenney', 'victoriassecret.com': "Victoria's Secret", 'gap.com': 'Gap',
  'oldnavy.gap.com': 'Old Navy', 'athleta.gap.com': 'Athleta', 'bananarepublic.gap.com': 'Banana Republic', 'lanebryant.com': 'Lane Bryant',
});

/** The store's name: the main stores' own, else the name its page gives, else its address. */
function savedStoreName(hostname, siteName) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  if (SAVED_STORE_NAMES[host]) return SAVED_STORE_NAMES[host];
  const parent = Object.keys(SAVED_STORE_NAMES).filter((name) => host.endsWith(`.${name}`)).sort((a, b) => b.length - a.length)[0];
  if (parent) return SAVED_STORE_NAMES[parent];
  const given = String(siteName || '').replace(/\s+/g, ' ').trim();
  return given && given.length <= 40 ? given : host;
}

/**
 * What the card shows now, read as ios/shop/size-bar.js reads it for the Shop tab's bar
 * (src/savedBras.test.js holds the two together), or null where it shows no size.
 * Reads the card only, never the page: her size is the card's, not a new answer.
 */
function savedReadCard(doc) {
  const byId = (id) => doc.getElementById(id);
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const shown = (el) => {
    if (!el) return false;
    for (let node = el; node && node !== doc.body; node = node.parentElement) if (node.hidden) return false;
    return true;
  };
  const text = (id) => (shown(byId(id)) ? clean(byId(id).textContent) : '');
  if (shown(byId('formView')) || !shown(byId('resultView')) || shown(byId('productLoading')) || !shown(byId('productMatch'))) return null;
  const headline = byId('productSizeLabel');
  // Phase 512 (RULEBOOK 512.4, 512.12): a swim set with a size for each piece saves both, "Top L · Bottom L".
  const pieces = (shown(headline) || typeof doc.querySelectorAll !== 'function') ? [] : [...doc.querySelectorAll('.garmentSetPiece')].filter(shown)
    .map((p) => [...p.querySelectorAll('p')].map((n) => clean(n.textContent)).join(' ')).filter(Boolean);
  const size = shown(headline) ? clean(headline.textContent) : (pieces.length === 2 ? pieces.join(' · ') : '');
  if (!size || size === '--') return null;
  const data = (headline && headline.dataset) || {};
  const plain = (t) => clean(t).replace(/\s+/g, '').toUpperCase();
  // The 1.1.0 audit (F7.3): never her bra size beside a swim or underwear size (popup.js drawGarmentCard() marks the card
  // and hides her bra block without emptying it; RULEBOOK 512.23, 429.5).
  const garmentCard = ((byId('productMatch') || {}).dataset || {}).garment !== undefined;
  const base = garmentCard ? '' : clean((byId('sizeLabel') || {}).textContent);
  const shownAs = [size, data.size || ''].filter(Boolean).map(plain);
  const yours = base && base !== '--' && !data.suggestion && !data.substitute && !shownAs.includes(plain(base)) ? base : '';
  const badgeClass = (byId('styleFitBadge') || {}).className || '';
  const tones = { confidenceGreat: 'great', confidenceGood: 'good', confidenceSister: 'sister', confidenceLikely: 'likely', confidenceUncertain: 'uncertain', confidenceNeutral: 'neutral', confidenceWarn: 'warn' };
  const tone = Object.keys(tones).filter((cls) => badgeClass.split(/\s+/).includes(cls)).map((cls) => tones[cls])[0] || 'uncertain';
  return {
    caption: text('sizeSubLabel'),
    size,
    struck: !!(headline.classList && headline.classList.contains('sizeUnavailable')),
    yours,
    herNote: data.substitute && data.herNote ? clean(data.herNote) : '',
    badge: shown(byId('styleFitSignalWrap')) ? text('styleFitBadgeText') : '',
    tone,
    reason: text('ratingReason'),
    // The stock line the card showed: its availability line, or where it hides that, its one short line.
    stock: (shown(byId('availabilitySignalWrap')) ? text('availabilityBadgeText') : '') || text('stockStatusNote'),
    // Phase 513: a swim or underwear card's kind (popup.js drawGarmentCard() marks #productMatch); none on a bra card.
    ...(SAVED_KINDS.includes(((byId('productMatch') || {}).dataset || {}).garment) ? { kind: byId('productMatch').dataset.garment } : {}),
  };
}

/** Whether the card offers Save: a size shown, a normal window, and a card that can reach the page. */
function savedOffersSave(state) {
  return !!(state && state.card && state.card.size && !state.private && state.tabs);
}

/**
 * The page's own photo address, the color it marks as shown and its name, read once
 * when she taps Save. One self-contained function, because
 * chrome.scripting.executeScript runs it alone in the page: it refers to nothing outside
 * itself. It takes the page's markup and address only so the tests can run it on real
 * captured pages; on a real page it is called with neither.
 *
 * @returns {{photo:string|null, colour:string|null, siteName:string|null}}
 */
function measuredSavedPageRead(markup, pageAddress) {
  const html = typeof markup === 'string' ? markup : document.documentElement.outerHTML;
  const address = typeof pageAddress === 'string' ? pageAddress : location.href;
  const decode = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#x27;/gi, "'").replace(/&nbsp;/g, ' ');
  const tags = (name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || [];
  const attr = (tag, name) => {
    const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
    return m ? decode(m[1] !== undefined ? m[1] : m[2]) : null;
  };
  const meta = (names) => {
    for (const tag of tags('meta')) {
      const name = String(attr(tag, 'property') || attr(tag, 'name') || '').toLowerCase();
      if (names.includes(name) && attr(tag, 'content')) return attr(tag, 'content').trim();
    }
    return null;
  };
  // An address made whole, https only: never another scheme in the list.
  const https = (value) => {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      const url = new URL(value.trim(), address);
      return url.protocol === 'https:' && url.toString().length <= 2048 ? url.toString() : null;
    } catch (err) {
      return null;
    }
  };
  const products = [];
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') return;
    const type = [].concat(node['@type'] || []).map(String);
    if (type.includes('Product') || type.includes('ProductGroup')) products.push(node);
    ['@graph', 'hasVariant', 'mainEntity', 'mainEntityOfPage'].forEach((key) => { if (node[key]) walk(node[key]); });
  };
  const ldBlocks = html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  ldBlocks.forEach((block) => {
    try { walk(JSON.parse(block.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim())); } catch (err) { /* a block that doesn't parse says nothing */ }
  });

  const photoFrom = () => {
    const host = (() => { try { return new URL(address).hostname.toLowerCase(); } catch (err) { return ''; } })();
    // Amazon has no photo tag: its main image, never the brand's logo or a color's swatch.
    if (/(?:^|\.)amazon\.[a-z.]+$/.test(host)) {
      const imgs = tags('img');
      const landing = imgs.find((tag) => /\bid\s*=\s*["']landingImage["']/i.test(tag));
      const main = landing ? (attr(landing, 'data-old-hires') || attr(landing, 'src')) : null;
      if (https(main)) return https(main);
      const big = imgs.map((tag) => attr(tag, 'src')).find((src) => /^https:\/\/m\.media-amazon\.com\/images\/I\/[^/]+_AC_U[XY]\d{3,4}_\.jpg$/.test(src || ''));
      return https(big);
    }
    // Target's in-site links leave the head as it was: its tag names its item, and that item must be the
    // address's (the page's "A-" number or its preselect). A tag for another item is no photo at all.
    const ogAddress = meta(['og:url']);
    const item = /\/A-(\d+)(?:[/?#]|$)/.exec(ogAddress || '');
    const stale = item && /\/A-\d+/.test(address) && !address.includes(item[1]);
    if (!stale) {
      const tagged = https(meta(['og:image:secure_url', 'og:image', 'twitter:image']));
      if (tagged) return tagged;
    }
    for (const product of products) {
      const raw = [].concat(product.image || []);
      for (const one of raw) {
        const value = typeof one === 'string' ? one : (one && (one.url || one.contentUrl));
        if (https(value)) return https(value);
      }
    }
    return null;
  };

  const usable = (value) => {
    const t = decode(value).replace(/\s+/g, ' ').trim();
    if (t.length < 2 || t.length > 40 || /[<>{}:;=]/.test(t) || !/[a-z]{2}/i.test(t)) return null;
    if (/^(select|choose|pick|view|see|show|all|more|options?|swatch|colou?rs?|is|by|and|the|feel)\b/i.test(t)) return null;
    return t;
  };
  const one = (values) => {
    const seen = new Map();
    values.filter(Boolean).forEach((v) => { const key = v.toLowerCase(); if (!seen.has(key)) seen.set(key, v); });
    return seen.size === 1 ? [...seen.values()][0] : null;
  };
  const colourFrom = () => {
    // 1. What the page's own controls say is selected, in the words a screen reader hears.
    const marked = [];
    const labelled = html.match(/\saria-label\s*=\s*(?:"[^"]*"|'[^']*')/gi) || [];
    labelled.forEach((raw) => {
      const label = decode(raw.replace(/^\s*aria-label\s*=\s*["']/i, '').replace(/["']$/, ''));
      const a = /^colou?r,\s*(.+?),\s*selected\s*$/i.exec(label) // Target: "Color, Black, selected"
        || /^colou?r\s*-\s*(.+?)\s*-\s*button\s*-\s*selected\s*$/i.exec(label) // "color - Black - button - selected"
        || /^selected colou?r is\s+(.+?)\.(?:\s|$)/i.exec(label); // Amazon: "Selected color is Black. Tap to expand."
      if (a) marked.push(usable(a[1].replace(/\s*-\s*out of stock\s*$/i, '')));
    });
    const chosen = one(marked);
    if (chosen) return chosen;
    if (marked.filter(Boolean).length) return null;
    // 2. The label the page shows beside its swatches ("Color: Black"), read outside scripts and styles.
    const visible = html.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    const labels = [...visible.matchAll(/>\s*colou?r\b\s*:?\s*(?:<[^>]{0,200}>\s*){0,4}([^<]{1,60})</gi)]
      .map((m) => usable(m[1].replace(/^[\s:\-]+/, '')));
    const shownLabel = one(labels);
    if (shownLabel) return shownLabel;
    if (labels.filter(Boolean).length) return null;
    // 3. The page's product data, only where it names exactly one.
    const named = [];
    products.forEach((product) => {
      [].concat(product.color || []).forEach((c) => { if (typeof c === 'string') named.push(usable(c)); });
    });
    return one(named);
  };
  return { photo: photoFrom(), colour: colourFrom(), siteName: meta(['og:site_name']) };
}

/** One entry, from what the card shows, what the card already knows and what the tap read. Null with no size or no web address. */
function savedBuildEntry(parts) {
  const { address, card, brand, style, page, colourShown, now } = parts || {};
  if (!card || !card.size) return null;
  const clean = savedCleanAddress(address);
  if (!clean) return null;
  const read = page || {};
  return savedCleanEntry({
    id: savedId(clean),
    address: clean,
    store: savedStoreName(new URL(clean).hostname, read.siteName),
    brand: brand || '',
    style: style || '',
    photo: read.photo || '',
    // The tap's read of the page first: it is what's on screen now. The card's own where the page says nothing.
    colour: read.colour || colourShown || '',
    caption: card.caption || '',
    size: card.size,
    struck: !!card.struck,
    yours: card.yours || '',
    herNote: card.herNote || '',
    badge: card.badge || '',
    tone: card.tone || '',
    reason: card.reason || '',
    stock: card.stock || '',
    savedAt: typeof now === 'number' ? now : Date.now(),
    ...(card.kind ? { kind: card.kind } : {}),
  });
}

/** An entry in its one shape, or null for one that can't be shown (ios/Shared/SavedBras.swift, the same rules). */
function savedCleanEntry(value) {
  if (!value || typeof value !== 'object') return null;
  // Phase 485: a scanned tag has no address; its id is its own.
  const scanned = typeof value.id === 'string' && SAVED_SCAN_ID.test(value.id) && (value.address === '' || value.address == null);
  const address = scanned ? '' : savedCleanAddress(value.address);
  if ((!address && !scanned) || typeof value.savedAt !== 'number' || !Number.isFinite(value.savedAt) || value.savedAt <= 0) return null;
  const text = (key) => (typeof value[key] === 'string' ? value[key].slice(0, SAVED_TEXT_MAX) : '');
  if (!text('size')) return null;
  let photo = typeof value.photo === 'string' ? value.photo : '';
  if (!/^https:\/\//i.test(photo) || photo.length > SAVED_ADDRESS_MAX) photo = '';
  return {
    id: scanned ? value.id : savedId(address),
    address,
    store: scanned ? SAVED_SCANNED_STORE : text('store'),
    brand: text('brand'),
    style: text('style'),
    photo,
    colour: text('colour'),
    caption: text('caption'),
    size: text('size'),
    struck: value.struck === true,
    yours: text('yours'),
    herNote: text('herNote'),
    badge: text('badge'),
    tone: SAVED_TONES.includes(value.tone) ? value.tone : 'uncertain',
    reason: text('reason'),
    stock: text('stock'),
    savedAt: value.savedAt,
    ...(SAVED_KINDS.includes(value.kind) ? { kind: value.kind } : {}),
  };
}

/** Newest first. */
function savedInOrder(entries) {
  return (Array.isArray(entries) ? entries : []).map(savedCleanEntry).filter(Boolean).sort((a, b) => b.savedAt - a.savedAt);
}
function savedHas(entries, id) { return (entries || []).some((entry) => entry.id === id); }

// ---------------------------------------------------------------------------
// Where it is kept.

/** The app's list: Safari's own extension and the Shop tab's card. Null anywhere else. */
function savedAppAsk(runtime, options) {
  const opts = options || {};
  const wait = opts.waitMs == null ? SAVED_APP_WAIT_MS : opts.waitMs;
  if (typeof measuredSharesWithApp === 'function' && measuredSharesWithApp(runtime)) {
    return (message) => measuredAskApp(runtime, { type: 'measuredSaved', ...message }, wait, opts.timers);
  }
  if (typeof measuredIsShopTab === 'function' && measuredIsShopTab(runtime) && typeof __measuredShopSaved === 'function') {
    return (message) => new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), wait);
      Promise.resolve(__measuredShopSaved({ type: 'measuredSaved', ...message })).then(
        (answer) => { clearTimeout(timer); resolve(answer && typeof answer === 'object' ? answer : null); },
        () => { clearTimeout(timer); resolve(null); },
      );
    });
  }
  return null;
}

/**
 * The list, wherever it is kept. Each call answers { ok, entries, measuredAt, limit }:
 * ok false with limit true at 100 (nothing changes), ok false alone when it couldn't be
 * reached. `add` with { removeOldest: true } is her yes to removing the oldest.
 */
function savedStoreFor(runtime, local, options) {
  const ask = savedAppAsk(runtime, options);
  if (ask) {
    const call = async (message) => {
      const answer = await ask(message);
      if (!answer || answer.ok !== true) return { ok: false, limit: !!(answer && answer.limit === true), entries: null };
      return { ok: true, entries: savedInOrder(answer.entries), measuredAt: typeof answer.measuredAt === 'number' ? answer.measuredAt : null };
    };
    return {
      shared: true,
      list: () => call({ op: 'list' }),
      add: (entry, opts) => call({ op: 'add', entry, removeOldest: !!(opts && opts.removeOldest) }),
      remove: (id) => call({ op: 'remove', id }),
      clear: () => call({ op: 'clear' }),
    };
  }
  const read = () => new Promise((resolve) => {
    try {
      local.get([SAVED_BRAS_KEY], (got) => resolve(got || {}));
    } catch (err) {
      resolve(null);
    }
  });
  // When she last saved her measurements, from the card's own notes (popup.js savedBraMeasuredAt()).
  const whenMeasured = () => Promise.resolve(options && typeof options.measuredAt === 'function' ? options.measuredAt() : null).then((at) => (typeof at === 'number' ? at : null), () => null);
  const answer = async (entries) => ({ ok: true, entries, measuredAt: await whenMeasured() });
  const write = (entries) => new Promise((resolve) => {
    try {
      local.set({ [SAVED_BRAS_KEY]: entries }, () => resolve(answer(entries)));
    } catch (err) {
      resolve({ ok: false, limit: false, entries: null });
    }
  });
  return {
    shared: false,
    list: async () => {
      const got = await read();
      return got ? answer(savedInOrder(got[SAVED_BRAS_KEY])) : { ok: false, limit: false, entries: null };
    },
    add: async (entry, opts) => {
      const got = await read();
      if (!got) return { ok: false, limit: false, entries: null };
      const clean = savedCleanEntry(entry);
      if (!clean) return { ok: false, limit: false, entries: null };
      const others = savedInOrder(got[SAVED_BRAS_KEY]).filter((one) => one.id !== clean.id);
      if (others.length >= SAVED_BRAS_LIMIT) {
        if (!(opts && opts.removeOldest)) return { ok: false, limit: true, entries: null };
        others.pop();
      }
      return write(savedInOrder([clean, ...others]));
    },
    remove: async (id) => {
      const got = await read();
      if (!got) return { ok: false, limit: false, entries: null };
      return write(savedInOrder(got[SAVED_BRAS_KEY]).filter((one) => one.id !== id));
    },
    clear: async () => {
      const got = await read();
      if (!got) return { ok: false, limit: false, entries: null };
      return write([]);
    },
  };
}

/** Opens an entry's listing, where the card reads it fresh as usual. False for an address that isn't a web page. */
function savedOpen(entry, tabs, win) {
  const address = savedCleanAddress(entry && entry.address);
  if (!address) return false;
  if (tabs && typeof tabs.create === 'function') tabs.create({ url: address });
  else if (win && typeof win.open === 'function') win.open(address, '_blank');
  else return false;
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { savedUseItemWords, savedLine, SAVED_LINES_ITEMS,
    savedBoughtItLabel,
    savedDayWords,
    SAVED_BRAS_KEY, SAVED_BRAS_LIMIT, SAVED_APP_WAIT_MS, SAVED_TEXT_MAX, SAVED_ADDRESS_MAX, SAVED_BRA_FIELDS, SAVED_PHOTO_ATTRIBUTES, SAVED_LINES,
    savedLinkText, savedLinkLabel, savedClearArmed, savedTitle, savedRemoveLabel, savedOpenLabel, savedWhereLine,
    SAVED_SCANNED_STORE, savedIsScanned,
    savedStockWords, savedDateLine, savedOlderLine, savedCleanAddress, savedId, savedStoreName, savedReadCard, savedOffersSave,
    measuredSavedPageRead, savedBuildEntry, savedCleanEntry, savedInOrder, savedHas, savedStoreFor, savedOpen,
  };
}
