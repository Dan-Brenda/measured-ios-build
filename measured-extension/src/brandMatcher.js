/**
 * Measured — identifying a brand from page content
 *
 * Phase 41. Brand identity is resolved in three steps, fastest and most
 * certain first:
 *
 *   1. a registered retailer adapter for this hostname
 *   2. a brand's own `hosts` list in brands.json (Phase 40)
 *   3. this module: read the brand off the page itself
 *
 * Steps 1 and 2 are both "this hostname IS this brand", which is true of a
 * brand's own store and false of every marketplace. Amazon and Nordstrom sell
 * hundreds of brands on one domain, so no static list can ever claim them,
 * and a real Bali product on Amazon came back brandId:null and fell to the
 * generic calculated size even though `bali` is a fully researched entry.
 *
 * retailerAdapters/target.js already established the pattern of reading brand
 * identity from the page (Target carries several house brands). This
 * generalizes it to any host that nothing else claims.
 *
 * THE BAR IS DELIBERATELY HIGH. Applying the wrong brand's formula is a real,
 * wrong recommendation, not a harmless guess, and it is worse than applying
 * none: the person is told a specific size with brand-backed confidence. So
 * matching here is exact equality on normalized text, never a substring or
 * edit-distance search, and the riskiest signal is fenced off (see
 * isTitleSafeAlias below).
 *
 * Pure and Node-testable: DOM harvesting stays in content.js and hands this
 * module plain strings.
 */

/**
 * Brand text as written on a page varies in punctuation, case and possessive
 * apostrophes without varying in meaning. "Warner's" and "Warners" are both
 * real aliases of the same brand and must normalize together.
 *
 * @param {string} text
 * @returns {string} '' when there is nothing usable
 */
function normalizeBrandText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/[‘’ʼ]/g, "'")   // curly apostrophes to straight
    .toLowerCase()
    .replace(/'/g, '')                        // warner's -> warners
    .replace(/[^a-z0-9]+/g, ' ')              // every other separator is a space
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Strips the wrapping a page puts around a brand name in a field whose whole
 * purpose is to name the brand.
 *
 * These are text shapes rather than site rules, which is why they live in
 * this pure module rather than in siteAdapters.js: "Visit the Bali Store" is
 * how Amazon writes its byline today, but nothing here is keyed to Amazon,
 * and a page that simply writes "Bali" is handled by the same code path.
 *
 * @param {string} text
 * @returns {string}
 */
function unwrapBrandLabel(text) {
  if (typeof text !== 'string') return '';
  let out = text.trim();
  out = out.replace(/^\s*(?:brand|marque|by)\s*[:\-]?\s+/i, '');
  out = out.replace(/^\s*visit\s+the\s+/i, '').replace(/\s+store\s*$/i, '');
  // Phase 417: Target's brand link, "Shop all Thirdlove".
  out = out.replace(/^\s*shop\s+all\s+/i, '');
  out = out.replace(/^\s*brand\s*[:\-]\s*/i, '');
  return out.trim();
}

/**
 * An alias safe to look for at the START OF A PRODUCT TITLE.
 *
 * This is the one genuinely dangerous signal, and the danger is concrete
 * rather than theoretical. brands.json contains the aliases "blush", "bali",
 * "VS", "CK" and "VF". "Blush Pink Lace Bralette" is a colour, "Bali Beach
 * Cover-Up" is a place, and two-letter aliases collide with everything. Any
 * of those would silently apply a real brand's real formula to a product that
 * has nothing to do with that brand.
 *
 * A multi-word alias appearing as a title's opening words is a completely
 * different proposition: "calvin klein", "vanity fair" and "savage x fenty"
 * do not begin unrelated product titles by coincidence. So single-token
 * aliases are simply not eligible for title matching. They remain fully
 * eligible through a structured brand field, where the field's entire value
 * is the brand and "Bali" means Bali.
 *
 * The cost is a miss on single-word brands whose page has no structured
 * field, which is the correct trade: a miss degrades to the honest generic
 * size, a false match does not.
 *
 * @param {string} normalizedAlias
 * @returns {boolean}
 */
function isTitleSafeAlias(normalizedAlias) {
  return !!normalizedAlias && normalizedAlias.split(' ').length >= 2;
}

/**
 * Every name a brands.json entry answers to, normalized.
 *
 * @param {object} brand
 * @returns {string[]}
 */
function brandNameForms(brand) {
  if (!brand) return [];
  const raw = [brand.display_name].concat(Array.isArray(brand.aliases) ? brand.aliases : []);
  const seen = [];
  raw.forEach((name) => {
    const normalized = normalizeBrandText(name);
    if (normalized && seen.indexOf(normalized) === -1) seen.push(normalized);
  });
  return seen;
}

/**
 * Exact match of one candidate string against every brand's known names.
 *
 * @param {object[]} brands
 * @param {string} candidate - raw text straight off the page
 * @returns {{brand:object, matchedName:string}|null}
 */
function matchBrandByName(brands, candidate) {
  const normalized = normalizeBrandText(unwrapBrandLabel(candidate));
  if (!normalized) return null;
  const list = Array.isArray(brands) ? brands : [];
  for (let i = 0; i < list.length; i += 1) {
    const forms = brandNameForms(list[i]);
    if (forms.indexOf(normalized) !== -1) return { brand: list[i], matchedName: normalized };
  }
  return null;
}

/**
 * Does this product title BEGIN with a brand's name?
 *
 * Whole-token prefix only: "Calvin Klein Modern Cotton Bralette" matches
 * "calvin klein", while "Calvinia Something" does not, because the comparison
 * is token by token rather than by character prefix.
 *
 * @param {object[]} brands
 * @param {string} title
 * @returns {{brand:object, matchedName:string}|null}
 */
function matchBrandByTitlePrefix(brands, title) {
  const tokens = normalizeBrandText(title).split(' ').filter(Boolean);
  if (!tokens.length) return null;
  const list = Array.isArray(brands) ? brands : [];

  // Longest first, so "playtex 18 hour" is preferred over "playtex" when both
  // could match, rather than depending on alias order in the data file.
  let best = null;
  list.forEach((brand) => {
    brandNameForms(brand).forEach((form) => {
      if (!isTitleSafeAlias(form)) return;
      const formTokens = form.split(' ');
      if (formTokens.length > tokens.length) return;
      for (let i = 0; i < formTokens.length; i += 1) {
        if (tokens[i] !== formTokens[i]) return;
      }
      if (!best || formTokens.length > best.matchedName.split(' ').length) {
        best = { brand, matchedName: form };
      }
    });
  });
  return best;
}

/**
 * Phase 378, Part 2: a product name that names another brand than the store's
 * structured brand field. The product name wins, because the field is the
 * store's filing and the name is the product's own (the brief's rule; Dan's
 * decision on Phases 374 and 375):
 *
 *   - Hanesbrands' own stores file Just My Size's two bras under "Hanes" and
 *     name them "Hanes Just My Size Pure Comfort ..." (hanes.com, read in the
 *     owner's browser 2026-09-28): the name's opening words are a longer name
 *     of another brand (JMS's alias "Hanes Just My Size"), which wins;
 *   - Walmart files some Olga bras under "Warners" and names them "Olga Womens
 *     Cloud 9 ..." (362953395, 267570208): the name opens with another brand's
 *     own name, a single word. A single word opening a name is fenced off
 *     everywhere else (isTitleSafeAlias(): "Blush Pink Lace Bralette" is a
 *     colour), so here it counts only in the marketplace naming shape "<brand>
 *     Women's ...", against a field naming a different brand that the name
 *     does not mention anywhere: Amazon's Just My Size
 *     listing named "Hanes Women's Wireless Bra, Just My Size Pure Comfort
 *     ..." keeps its field's JMS, because the name names JMS too.
 *
 * @param {object[]} brands
 * @param {string} title - the product name
 * @param {object} fieldBrand - the entry the structured field matched
 * @returns {{brand:object, matchedName:string}|null}
 */
function productNameBrandOver(brands, title, fieldBrand) {
  const tokens = normalizeBrandText(title).split(' ').filter(Boolean);
  if (!tokens.length || !fieldBrand) return null;
  const opens = matchBrandByTitlePrefix(brands, title);
  if (opens && opens.brand.id !== fieldBrand.id) return opens;
  if (opens) return null;
  // A single word only in the marketplace naming shape "<brand> Women's ..."
  // (Walmart's "Olga Womens Cloud 9", Amazon's "Hanes Women's Wireless Bra"):
  // a colour or a style word does not stand before "Women's".
  if (!/^(womens|women|ladies)$/.test(tokens[1] || '')) return null;
  const list = Array.isArray(brands) ? brands : [];
  const single = list.find((brand) => brand.id !== fieldBrand.id
    && brandNameForms(brand).some((form) => form.split(' ').length === 1 && form === tokens[0]));
  if (!single) return null;
  const text = ` ${tokens.join(' ')} `;
  const namesField = brandNameForms(fieldBrand).some((form) => text.includes(` ${form} `));
  return namesField ? null : { brand: single, matchedName: tokens[0] };
}

/**
 * Phase 378, Part 2.2: a store's brand field that the listing's own text says
 * is not the product's brand. Only where a seller is known (Walmart's product
 * data) and the product name does not name the field's brand anywhere:
 *
 *   - the name opens with the seller's own name: the seller names its product
 *     after itself ("Curve Muse Women's Plus Size Underwired ... Balconette",
 *     sold by Curve Muse, filed under "Just My Size");
 *   - the seller is a maker's own shop, a name ending "Lingerie" or
 *     "Intimates": UNIBRA LINGERIE sells one bra, 34 to 44 in C to J, filed
 *     under "Olga" (253789921), "Warners" (577559230) and "Playtex" (925914579),
 *     read in the owner's browser 2026-09-28.
 *
 * The listing is then read as the seller's: its brand where the seller's name
 * is a brand on file, else as a seller Measured does not recognise, whose
 * own labels are read as printed. A reseller's name ("Shine Shops LLC",
 * "Prox Mart", Hanes selling Just My Size) sets nothing aside.
 *
 * @returns {{brandId:(string|null), matchedVia:string, matchedText:string, overBrandField:string}|null}
 */
function brandFieldSetAside(brands, title, fieldBrand, seller) {
  if (!fieldBrand || typeof seller !== 'string' || !seller.trim()) return null;
  const name = ` ${normalizeBrandText(title)} `;
  if (brandNameForms(fieldBrand).some((form) => name.includes(` ${form} `))) return null;
  const sellerText = normalizeBrandText(seller);
  if (!sellerText || brandNameForms(fieldBrand).some((form) => ` ${sellerText} `.includes(` ${form} `))) return null;
  const namesItself = sellerText.length >= 3 && name.startsWith(` ${sellerText} `);
  const makersShop = / (lingerie|intimates?)$/.test(` ${sellerText}`);
  if (!namesItself && !makersShop) return null;
  const sellerBrand = matchBrandByName(brands, seller);
  return {
    brandId: sellerBrand ? sellerBrand.brand.id : null,
    matchedVia: namesItself ? "page content: the seller's own name on the product, over the structured brand field"
      : "page content: a maker's own shop selling it, over the structured brand field",
    matchedText: seller.trim().slice(0, 120),
    overBrandField: fieldBrand.display_name || fieldBrand.id,
  };
}

/**
 * Phase 496 (Dan's brief, docs/archive/FIX_RECORDS_1_0_9.md, section 1): where an entry's
 * record says one of its aliases also files another entry's products, and which words in
 * the product's own name mark them (brands.json alias_routes_by_name). Nordstrom and Rack
 * file FP Movement under "Free People", and some of its sports bras are named without "FP
 * Movement" ("Never Better Twist Sports Bra"); Free People's own label sells no sports bra.
 * Only the alias the route names: a field matched another way is left alone.
 *
 * @param {object[]} brands
 * @param {{brand:object, matchedName:string}} hit - the structured field's match
 * @param {string} title - the product name
 * @returns {object|null} the entry the name routes to
 */
function routeByName(brands, hit, title) {
  const routes = hit && hit.brand && Array.isArray(hit.brand.alias_routes_by_name) ? hit.brand.alias_routes_by_name : null;
  if (!routes) return null;
  // A name opening with a brand's own name ("Intimately FP ...", "FP Movement ...") says whose it is.
  if (matchBrandByTitlePrefix(brands, title)) return null;
  const words = normalizeBrandText(title).split(' ').filter(Boolean);
  const route = routes.find((r) => normalizeBrandText(r.alias) === hit.matchedName
    && Array.isArray(r.name_words) && r.name_words.some((w) => words.includes(normalizeBrandText(w))));
  if (!route) return null;
  const list = Array.isArray(brands) ? brands : [];
  return list.find((brand) => brand.id === route.to) || null;
}

/**
 * The whole step 3, given signals content.js harvested from the page.
 *
 * Structured fields are tried before the title on purpose: a field whose
 * entire value is the brand is a statement, while a title is prose that
 * happens to start with one.
 *
 * @param {{structured?: string[], title?: string|null}} signals
 * @param {object[]} brands
 * @returns {{brandId:string, matchedVia:string, matchedText:string}|null}
 */
function identifyBrandFromPage(signals, brands) {
  const structured = (signals && Array.isArray(signals.structured)) ? signals.structured : [];
  const title = (signals && signals.title) || '';
  for (let i = 0; i < structured.length; i += 1) {
    const hit = matchBrandByName(brands, structured[i]);
    if (hit) {
      // Phase 378: where the product's own name names another brand, the name
      // wins (productNameBrandOver()).
      const byName = productNameBrandOver(brands, title, hit.brand);
      // Phase 378: and where the listing's own text says the field is the
      // store's filing, not the product's brand (brandFieldSetAside()).
      const setAside = byName ? null : brandFieldSetAside(brands, title, hit.brand, signals && signals.seller);
      if (setAside) return setAside;
      // Phase 496: an alias its record says also files another entry's products, by the name's words.
      const routed = byName ? null : routeByName(brands, hit, title);
      if (routed) {
        return {
          brandId: routed.id,
          matchedVia: 'page content: structured brand field, routed by the product name',
          matchedText: String(structured[i]).trim().slice(0, 120),
        };
      }
      if (byName) {
        return {
          brandId: byName.brand.id,
          matchedVia: 'page content: product name, over the structured brand field',
          matchedText: byName.matchedName,
          overBrandField: String(structured[i]).trim().slice(0, 120),
        };
      }
      return {
        brandId: hit.brand.id,
        matchedVia: 'page content: structured brand field',
        matchedText: String(structured[i]).trim().slice(0, 120),
      };
    }
  }

  const byTitle = matchBrandByTitlePrefix(brands, title);
  if (byTitle) {
    return {
      brandId: byTitle.brand.id,
      matchedVia: 'page content: product title prefix',
      matchedText: byTitle.matchedName,
    };
  }
  return null;
}

/**
 * Phase 221: the label a host's own page data names, where its structured
 * brand field names another.
 *
 * www.fabletics.com sells two labels, Fabletics and YITTY, and every product
 * page's JSON-LD says brand "fabletics" for both. The store's own code tells
 * them apart by one number in the product record it serves in its page data:
 * membershipBrandId, 1 for Fabletics and 2 for YITTY (its bundle's own
 * {FABLETICS:1,YITTY:2}, the number its "YITTY COLLECTION" callout keys on).
 *
 * That page data is written once, on a full page load. Moving to another
 * product inside the store does not rewrite it, so on the second page it still
 * describes the first (checked live 2026-09-14: after a move from a YITTY bra
 * to a Fabletics sports bra it still named the YITTY bra, brand 2). So the
 * identifier the data was served for is compared with the page's own path
 * first, and data for some other page yields nothing rather than a guess.
 *
 * Only a number the host's rule names maps to a brand name. Any other number,
 * or anything missing or malformed, returns null, which leaves the page's
 * other signals to decide exactly as before. Pure: content.js hands in the
 * script's text, location.pathname and the rule from siteAdapters.js.
 *
 * @param {string|null} pageDataText - raw text of the rule's script element
 * @param {string} pathname - location.pathname
 * @param {{identifierPath:string[], pathPrefix:string, recordsPath:string[], idField:string, names:Object<string,string>}} rule
 * @returns {string|null}
 */
function brandNameFromPageData(pageDataText, pathname, rule) {
  if (typeof pageDataText !== 'string' || !pageDataText || typeof pathname !== 'string' || !rule || (!rule.names && !Array.isArray(rule.namePath))) return null;
  let data;
  try {
    data = JSON.parse(pageDataText);
  } catch (err) {
    return null;
  }
  const at = (root, keys) => (Array.isArray(keys) ? keys : []).reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), root);

  const identifier = at(data, rule.identifierPath);
  if (typeof identifier !== 'string' || !identifier) return null;
  if (pathname.replace(/\/+$/, '') !== `${rule.pathPrefix}${identifier}`) return null;

  // Phase 368: a store whose page data names the product's own label as a
  // string (shapermint.com's `props.pageProps.product.vendor`, which reads
  // "Shapermint Essentials", "Bali" or "Wacoal" on one store whose JSON-LD
  // names every product "Shapermint"). The name is handed on as written, and
  // matched exactly like any other structured brand field.
  if (Array.isArray(rule.namePath)) {
    const name = at(data, rule.namePath);
    return (typeof name === 'string' && name.trim()) ? name.trim() : null;
  }

  const records = at(data, rule.recordsPath);
  if (!records || typeof records !== 'object') return null;
  const own = Object.keys(records).map((key) => records[key]).find((record) => (
    record && record.permalink === identifier && Object.prototype.hasOwnProperty.call(record, rule.idField)
  ));
  if (!own) return null;
  const name = rule.names[String(own[rule.idField])];
  return (typeof name === 'string' && name) ? name : null;
}

/**
 * Phase 46: what this page claimed its brand was, when none of it matched.
 *
 * On a successful match the report records `brandMatchedText`. This is the
 * same text on the failing side, so a brand nobody has researched yet can be
 * staged for review (src/brandCandidateQueue.js) instead of being read once
 * and discarded.
 *
 * Only structured fields count. A structured brand field's entire value IS
 * the brand, so reporting it unmatched is a statement about the page. A
 * product title is prose that merely tends to begin with one, and staging its
 * first words would fill the queue with colours and adjectives, which is the
 * same false-positive risk isTitleSafeAlias() exists to avoid, just moved
 * downstream. The title travels separately, labelled as a product title.
 *
 * @param {{structured?: string[]}} signals
 * @returns {{text:string, source:string}|null}
 */
function unmatchedBrandCandidate(signals) {
  const structured = (signals && Array.isArray(signals.structured)) ? signals.structured : [];
  for (let i = 0; i < structured.length; i += 1) {
    const unwrapped = unwrapBrandLabel(structured[i]);
    // A brand name is a short phrase. Anything longer is a sentence that
    // happened to sit in the element, and is not worth a queue entry.
    if (unwrapped && unwrapped.length <= 60) {
      return { text: unwrapped, source: 'a structured brand field on the page' };
    }
  }
  return null;
}

/**
 * Phase 366, Part 3: a brand named by the store's own category for the page,
 * on a host that declares it (siteAdapters.js `brandFromBreadcrumb`).
 *
 * Cacique has no host of its own. cacique.lanebryant.com 301s to
 * www.lanebryant.com/cacique-intimates (Phase 124), the domain also sells
 * Lane Bryant's clothing, LIVI Active and other brands, and every listing's
 * JSON-LD brand reads "00001". So its research reached no shopper (Phase 364).
 * The page's own breadcrumb says which line it is: a Cacique bra, read live on
 * 2026-09-27 (prd-353108), links Home > Cacique Intimates (/cacique-intimates)
 * > Bras (/cacique-intimates/bras). The entry's own note names that path as
 * the target once matching could read one.
 *
 * Matched on the link's path, never its words, and only at or under the
 * declared prefix ("/cacique-intimates/bras" and "/cacique-intimates/bras/..."
 * but not "/cacique-intimates" alone or "/cacique-intimates-sale"). Only the
 * breadcrumb's links are read (the declared selector), never the site's menus,
 * which link every category on every page.
 *
 * @param {{brandId:string, pathPrefixes:string[]}|null} rule
 * @param {string[]} paths - the breadcrumb links' pathnames
 * @returns {string|null} the brand id, or null
 */
function brandFromBreadcrumbPaths(rule, paths) {
  if (!rule || typeof rule.brandId !== 'string' || !Array.isArray(rule.pathPrefixes) || !Array.isArray(paths)) return null;
  const clean = (p) => String(p || '').trim().toLowerCase().replace(/\/+$/, '');
  const hit = paths.some((path) => rule.pathPrefixes.some((prefix) => {
    const want = clean(prefix);
    const got = clean(path);
    return !!want && (got === want || got.startsWith(`${want}/`));
  }));
  return hit ? rule.brandId : null;
}

/**
 * Phase 426: which brand a multi-label host's page is, by the label its own
 * page title names. A host that sells several labels declares the label's
 * title words and where they count (siteAdapters.js `brandFromTitle`): Cotton
 * On's store titles every Cotton On Body product "... | Cotton On Body United
 * States" (read live 2026-10-12 on its bralettes and bras; its analytics name
 * the label "Body" on all 400 bra tiles), while its other labels' pages name
 * their own. Only the declared words, after the title's last "|", on a path
 * under one of the declared prefixes; anywhere else, null.
 *
 * @param {{brandId:string, titleLabel:string, pathPrefixes?:string[]}} rule
 * @param {string} title - document.title
 * @param {string} pathname - location.pathname
 * @returns {string|null}
 */
function brandFromTitleText(rule, title, pathname) {
  if (!rule || typeof rule.brandId !== 'string' || typeof rule.titleLabel !== 'string' || typeof title !== 'string') return null;
  if (Array.isArray(rule.pathPrefixes) && rule.pathPrefixes.length
    && !rule.pathPrefixes.some((prefix) => String(pathname || '').toLowerCase().startsWith(String(prefix).toLowerCase()))) return null;
  const at = title.lastIndexOf('|');
  if (at === -1) return null;
  const suffix = normalizeBrandText(title.slice(at + 1));
  const label = normalizeBrandText(rule.titleLabel);
  return label && (suffix === label || suffix.startsWith(`${label} `)) ? rule.brandId : null;
}

/**
 * Phase 505 (Dan's answer 1; docs/archive/ANSWERS_505_HIDE.md): a brands.json
 * record kept only to hold a bust chart for the bust reader of 1.1.0 carries
 * `awaiting_bust_reader: true` (strictly the boolean). Until that reader is
 * built, the record behaves exactly as no record: every published list skips
 * it. Read by each reader of brands.json that publishes: content.js and popup.js
 * as they load the file; release/package.js's shipped copy (the app's Shop tab
 * runs that package); release/api-build.js (the fit API, its MCP server, the
 * translator and so the in-store scanner); release/calculator-build.js (the
 * calculator, My sizes and About's count); release/site.js (the pages, llms.txt
 * and the brand pages); ios/scripts/shop-stores.js (the store directory); and
 * the store-catalogue replay, which stands in for the extension.
 * src/awaitingBustReader.test.js fails if any published list holds one.
 *
 * @param {object} entry - a brands.json entry
 * @returns {boolean}
 */
function isAwaitingBustReader(entry) {
  return !!entry && entry.awaiting_bust_reader === true;
}

/**
 * Phase 512 (SU-9; Dan's answer to item 6, RULEBOOK 512.8): a brand that has a swim or underwear chart and no bra
 * record carries `apparel_only: true` (strictly the boolean). It is no record on any bra list; only the swim and
 * underwear card reaches it, with the swimUnderwear flag on (apparelBrandEntries()).
 *
 * @param {object} entry - a brands.json entry
 * @returns {boolean}
 */
function isApparelOnly(entry) {
  return !!entry && entry.apparel_only === true;
}

/** The entries a published (bra) list may hold: every one but those awaiting the bust reader, and the apparel-only ones. */
function publishedBrandEntries(brands) {
  return Array.isArray(brands) ? brands.filter((entry) => !isAwaitingBustReader(entry) && !isApparelOnly(entry)) : brands;
}

/** Phase 512: the entries the swim and underwear card matches a listing against: the bra records and the apparel-only ones. */
function apparelBrandEntries(brands) {
  return Array.isArray(brands) ? brands.filter((entry) => !isAwaitingBustReader(entry)) : brands;
}

/** Phase 512: the parsed brands.json the package ships: without the records awaiting the bust reader, with the apparel-only ones. */
function shippedBrandData(data) {
  return (data && Array.isArray(data.brands)) ? { ...data, brands: apparelBrandEntries(data.brands) } : data;
}

/**
 * Phase 512 (SU-9; RULEBOOK 512.8): a name a swim or underwear chart prints that is no brands.json alias (Jezebel, on
 * Felina's underwear chart, Dan's answer 6 at MERGE_494) reaches that chart's brand through the chart's own `names`,
 * compared as any brand name is (normalizeBrandText()). Read only by the swim and underwear card, with the flag on.
 *
 * @param {object[]} charts - the swim and underwear chart records
 * @param {string} candidate - a name off the page
 * @returns {{brandId:string, chartId:string, matchedName:string}|null}
 */
function matchChartBrandByName(charts, candidate) {
  const normalized = normalizeBrandText(unwrapBrandLabel(candidate));
  if (!normalized || !Array.isArray(charts)) return null;
  for (const chart of charts) {
    if (!chart || !chart.brand_id || !Array.isArray(chart.names)) continue;
    if (chart.names.some((name) => normalizeBrandText(name) === normalized)) return { brandId: chart.brand_id, chartId: chart.chart_id, matchedName: normalized };
  }
  return null;
}

/** The parsed brands.json with publishedBrandEntries() applied; anything else as it is. */
function publishedBrandData(data) {
  return (data && Array.isArray(data.brands)) ? { ...data, brands: publishedBrandEntries(data.brands) } : data;
}

/**
 * Phase 431 (Dan's decision 5 at the merge of Phase 428): a host selling
 * several labels, each product's own vendor naming which (montelleintimates.com,
 * siteAdapters.js `brandFromVendor`). The vendor is compared as any brand
 * field is (normalizeBrandText()): one the rule names is that entry; any other
 * is a label that isn't the host's brand (`otherVendor`); none read is null,
 * and the host's own list decides as before.
 *
 * @param {{vendors:Object<string,string>}} rule
 * @param {string|null} vendor - the product's own vendor (its JSON-LD brand)
 * @returns {{brandId:string, vendor:string}|{otherVendor:string}|null}
 */
function brandFromVendorName(rule, vendor) {
  if (!rule || !rule.vendors || typeof vendor !== 'string' || !vendor.trim()) return null;
  const read = normalizeBrandText(vendor);
  if (!read) return null;
  const hit = Object.keys(rule.vendors).find((name) => normalizeBrandText(name) === read);
  return hit ? { brandId: rule.vendors[hit], vendor: vendor.trim() } : { otherVendor: vendor.trim() };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    brandFromVendorName,
    brandFromTitleText,
    brandFromBreadcrumbPaths,
    unmatchedBrandCandidate,
    brandNameFromPageData,
    normalizeBrandText,
    unwrapBrandLabel,
    isTitleSafeAlias,
    brandNameForms,
    matchBrandByName,
    matchBrandByTitlePrefix,
    identifyBrandFromPage,
    productNameBrandOver,
    brandFieldSetAside,
    routeByName,
    isAwaitingBustReader,
    publishedBrandEntries,
    publishedBrandData,
    isApparelOnly,
    apparelBrandEntries,
    shippedBrandData,
    matchChartBrandByName,
  };
}
