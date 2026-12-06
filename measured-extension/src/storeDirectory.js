/**
 * Measured Size: the store directory (Phase 501, UX-2 of the 1.1.0 redesign).
 *
 * What the app's Shop tab, the extension's popup and the site say about where Measured Size works, read from
 * ios/shop/stores.json (made by ios/scripts/shop-stores.js) and the calculator's brand list, never typed in a view.
 * Pure: no page, no storage, no request. Each function takes the parsed stores.json (and, where it needs them, the
 * brands in My sizes: the calculator's list, each with `id` and `display_name`).
 *
 * The words are RULEBOOK.md 497's approved lines, word for word (Dan's round 3, 2026-11-14):
 *   - the band (497.2): "Where it works / [Dan's seven names] and many more. / See all"; VoiceOver "Where it works:
 *     [the seven names] and many more. See all stores.";
 *   - a tile (497.4): its three example names, VoiceOver "[Tile]: [three names] and more." when it holds more stores
 *     than it names, else "[Tile]: [its names]." ("Big stores: Amazon, Walmart and Target."; Dan, MERGE_501.md,
 *     RULEBOOK 501.8); the Plus size list "Stores that carry bras in larger bands.";
 *   - the A to Z list (497.4): each store's line, written into stores.json by shop-stores.js;
 *   - the search (497.3): stores first, then brands ("[Brand] isn't a store on the list. / Your size at [Brand] /
 *     Opens My sizes at [Brand]."), and "Not on the list. On other stores, Measured Size reads what it can and says
 *     when it can't. Type the store's web address and tap Go.";
 *   - the counts, for About only (497.1): "Where it works / Measured Size reads [count] stores and knows the sizes of
 *     [count] brands. The stores are in the Shop tab; the brands in My sizes.";
 *   - the site's store line (497.13): "[big and department stores]; [off-price stores]; and many brands' own stores,
 *     including Shopify stores.";
 *   - Phase 503 (UX-5), the extension popup (497.6): "Works at [the first three of Dan's seven] and many more stores.",
 *     "See where it works", and the list "Where it works / [Dan's seven names] and many more. / Back" with the search's
 *     "Find your store". The popup has no Go (Dan, ANSWERS_503.md: typing filters and she taps a store; any other
 *     address goes in the browser's own address bar), so its no-match line and its hint are 497.3's without their last
 *     sentence (RULEBOOK 503.4). popup.js draws them; this module joins the extension package with it.
 * No count is given to any front screen (497.1): storeDirectoryCounts() is About's.
 *
 * Tested by src/storeDirectory.test.js.
 */

const STORE_DIRECTORY_WORDS = {
  whereItWorks: 'Where it works',
  seeAll: 'See all',
  plusList: 'Stores that carry bras in larger bands.',
  noMatch: "Not on the list. On other stores, Measured Size reads what it can and says when it can't. Type the store's web address and tap Go.",
  searchHint: "Type a store's name. To open any other store, type its web address.",
  // Phase 503 (UX-5): the extension popup's (RULEBOOK 497.6, and 503.4: the popup has no Go, so its no-match line and
  // its hint are 497.3's without their last sentence; Dan, ANSWERS_503.md).
  seeWhereItWorks: 'See where it works',
  back: 'Back',
  findYourStore: 'Find your store',
  popupNoMatch: "Not on the list. On other stores, Measured Size reads what it can and says when it can't.",
  popupSearchHint: "Type a store's name.",
  // Phase 523 (Dan, 2026-11-27, RULEBOOK 523.16): the app's garment icons, for VoiceOver: "Bras, swim and underwear sized
  // here", or only the garments that are lit.
  garments: { bras: 'Bras', swim: 'swim', underwear: 'underwear' },
  sizedHere: 'sized here',
};

/**
 * Phase 523 (Dan's pick of 2026-11-27, RULEBOOK 523.16): a store's three garment icons, bra, swim and underwear, each lit
 * where the store list's own record says Measured Size reads that garment there (its categories), dimmed where not, and
 * what VoiceOver reads for them: the lit ones, "Bras, swim and underwear sized here".
 */
function storeDirectoryGarments(store) {
  const cats = (store && store.categories) || [];
  const garments = ['bras', 'swim', 'underwear'].map((key) => ({ key, lit: cats.includes(key) }));
  const lit = garments.filter((g) => g.lit).map((g, i) => {
    const word = STORE_DIRECTORY_WORDS.garments[g.key];
    return i === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word.toLowerCase();
  });
  return { garments, label: lit.length ? `${storeDirectoryListWords(lit)} ${STORE_DIRECTORY_WORDS.sizedHere}` : '' };
}

/** "A, B and C" */
function storeDirectoryListWords(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The text her search is matched on: no case, no accents, a typed apostrophe for a curly one (as the app's ShopStore.folded). */
function storeDirectoryFold(text) {
  return String(text == null ? '' : text).trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/’/g, "'");
}

function _sdStoresById(data) {
  const byId = new Map();
  ((data && data.stores) || []).forEach((store) => byId.set(store.id, store));
  return byId;
}

function _sdStore(byId, id) {
  const store = byId.get(id);
  if (!store) throw new Error(`stores.json names ${id}, which is not a store on the list`);
  return store;
}

/** Shop's top band (and the popup's list): Dan's seven, by the ids stores.json keeps, in his order. */
function storeDirectoryBand(data) {
  const byId = _sdStoresById(data);
  const stores = ((data && data.headline) || []).map((id) => _sdStore(byId, id));
  const names = stores.map((s) => s.name);
  const text = `${names.join(', ')} and many more.`;
  return {
    title: STORE_DIRECTORY_WORDS.whereItWorks,
    stores,
    names,
    text,
    seeAll: STORE_DIRECTORY_WORDS.seeAll,
    label: `${STORE_DIRECTORY_WORDS.whereItWorks}: ${text} See all stores.`,
  };
}

/**
 * Phase 503 (UX-5): the welcome's and the extension popup's line (RULEBOOK 497.6), "Works at [the first three of
 * Dan's seven] and many more stores.", and the popup's way to the list, "See where it works".
 */
function storeDirectoryWorksAt(data) {
  const byId = _sdStoresById(data);
  const names = ((data && data.headline) || []).slice(0, 3).map((id) => _sdStore(byId, id).name);
  if (names.length < 3) throw new Error('stores.json names fewer than three headline stores');
  return { names, text: `Works at ${names.join(', ')} and many more stores.`, link: STORE_DIRECTORY_WORDS.seeWhereItWorks };
}

/**
 * The tiles, in Dan's order, each with its stores, its three example names (fewer if it has fewer) and `more`, true
 * only when it holds more stores than it names: the views say "and more" from it, never typed. The "Shopping for" tiles come first,
 * and only with the swimUnderwear flag on. A tile with no store is not given (SU-10 fills Bras, Swim and Underwear).
 */
function storeDirectoryTiles(data, options) {
  const flags = options || {};
  const byId = _sdStoresById(data);
  return ((data && data.tiles) || [])
    .filter((tile) => !tile.flag || flags[tile.flag] === true)
    .map((tile) => {
      const stores = (tile.stores || []).map((id) => _sdStore(byId, id));
      // Phase 523 (Dan, 2026-11-27): a tile that names its own stores (the "Shopping for" tiles) names those.
      const examples = tile.examples ? tile.examples.map((id) => _sdStore(byId, id).name) : stores.slice(0, 3).map((s) => s.name);
      // "and more" only when it's true (Dan, MERGE_501.md): more stores than the tile names.
      const more = stores.length > examples.length;
      const label = more ? `${tile.name}: ${examples.join(', ')} and more.` : `${tile.name}: ${storeDirectoryListWords(examples)}.`;
      const out = { id: tile.id, name: tile.name, section: tile.section, stores, examples, more, label };
      if (tile.id === 'plus') out.subtitle = STORE_DIRECTORY_WORDS.plusList;
      return out;
    })
    .filter((tile) => tile.stores.length > 0);
}

/** "All stores, A to Z": a section per first letter, each store with its line. A name not starting with a letter goes under "#", last. */
function storeDirectoryAToZ(data) {
  const stores = (((data && data.stores) || []).slice())
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  const sections = [];
  stores.forEach((store) => {
    const first = storeDirectoryFold(store.name).charAt(0).toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : '#';
    let section = sections.find((s) => s.letter === letter);
    if (!section) { section = { letter, stores: [] }; sections.push(section); }
    section.stores.push(store);
  });
  return sections.filter((s) => s.letter !== '#').concat(sections.filter((s) => s.letter === '#'));
}

function _sdMatches(name, wanted) {
  const folded = storeDirectoryFold(name);
  return folded.includes(wanted) || folded.replace(/ /g, '').includes(wanted.replace(/ /g, ''));
}

/**
 * What she typed: the stores it matches first, in the list's order (by name, with or without spaces, or by address,
 * as the app's ShopStore.matches), then the brands in My sizes it matches that are not a store on the list. Nothing
 * matched: the approved no-match line. Nothing typed: nothing (the tiles show instead).
 */
function storeDirectorySearch(data, query, brands) {
  const wanted = storeDirectoryFold(query);
  if (!wanted) return { query: '', stores: [], brands: [], noMatch: null };
  const all = (data && data.stores) || [];
  const stores = all.filter((s) => _sdMatches(s.name, wanted) || String(s.domain || '').includes(wanted.replace(/ /g, '')));
  const storeBrands = new Set(all.map((s) => s.brand).filter(Boolean));
  const storeNames = new Set(all.map((s) => storeDirectoryFold(s.name)));
  const seen = new Set();
  const brandRows = [];
  (brands || []).forEach((brand) => {
    const name = typeof brand === 'string' ? brand : (brand.display_name || brand.name);
    const id = typeof brand === 'string' ? null : brand.id;
    if (!name || (id && storeBrands.has(id)) || storeNames.has(storeDirectoryFold(name))) return;
    if (seen.has(storeDirectoryFold(name)) || !_sdMatches(name, wanted)) return;
    seen.add(storeDirectoryFold(name));
    brandRows.push({ id, name, note: `${name} isn't a store on the list.`, title: `Your size at ${name}`, hint: `Opens My sizes at ${name}.` });
  });
  return {
    query: String(query).trim(),
    stores,
    brands: brandRows,
    noMatch: stores.length || brandRows.length ? null : STORE_DIRECTORY_WORDS.noMatch,
  };
}

/** The counts, for About only (RULEBOOK 497.1): never on a front screen. */
function storeDirectoryCounts(data, brands) {
  const stores = ((data && data.stores) || []).length;
  const brandCount = (brands || []).length;
  return {
    stores,
    brands: brandCount,
    title: STORE_DIRECTORY_WORDS.whereItWorks,
    text: `Measured Size reads ${stores} stores and knows the sizes of ${brandCount} brands. The stores are in the Shop tab; the brands in My sizes.`,
  };
}

/** The site's store line, under "Where it works best" (RULEBOOK 497.13): the big and department stores, then the off-price stores. */
function storeDirectorySiteLine(data) {
  const tile = (id) => (((data && data.tiles) || []).find((t) => t.id === id) || { stores: [] }).stores;
  const byId = _sdStoresById(data);
  const names = (ids) => ids.map((id) => _sdStore(byId, id).name);
  const main = names(tile('big').concat(tile('department')));
  const offPrice = names(tile('offPrice'));
  if (!main.length || !offPrice.length) throw new Error('stores.json has no big, department or off-price stores');
  return `${storeDirectoryListWords(main)}; ${storeDirectoryListWords(offPrice)}; and many brands' own stores, including Shopify stores.`;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    STORE_DIRECTORY_WORDS, storeDirectoryBand, storeDirectoryTiles, storeDirectoryAToZ, storeDirectorySearch, storeDirectoryCounts,
    storeDirectorySiteLine, storeDirectoryFold, storeDirectoryListWords, storeDirectoryWorksAt, storeDirectoryGarments,
  };
}
