/**
 * Measured — per-site size-chart selector config (Tier 2)
 *
 * Pure per-domain SELECTOR DATA only — no logic. content.js reads
 * these selectors to harvest raw table rows from the current page; all
 * parsing/interpretation of what's harvested lives in
 * src/sizeDataExtractor.js. Kept as a separate file from
 * retailerAdapters/victoriasSecret.js on purpose: that file owns a
 * different concern (the live purchasable-stock grid for one specific
 * listing), while this one describes where a brand's *general*,
 * always-published size chart lives on the page — bundling the two
 * would blur "stock for this SKU" with "the brand's published chart."
 *
 * One entry per hostname this extension has verified, scrapable chart
 * selectors for. Adding a new retailer means adding one entry here
 * (still just selector strings, no logic) plus a matching
 * retailerAdapters/ file if that retailer also needs
 * line-detection/stock-grid logic.
 *
 * Selectors below are verified live (2026-09-07) against
 * https://www.victoriassecret.com/us/vs/bras-catalog/5000000070's
 * "Size & Fit" modal:
 *   - chartContainerSelector scopes the search to the modal itself —
 *     necessary because the page has ~80 unrelated <table> elements
 *     outside it (confirmed live).
 *   - Real chart tables all share the header row "US | Alpha Sizes",
 *     one row per combined band+cup string (e.g. "34DDD(F)" ->
 *     "Curvy S") — see sizeDataExtractor.js's parseBandCupRows() for
 *     how a row's key is split.
 *   - brandTabSelector: the VS/PINK toggle inside the modal is two
 *     [role="tab"] buttons whose visible label is image-based (no
 *     usable textContent) — aria-label ("Victoria's Secret" / "Pink")
 *     is the only reliable text signal, confirmed live.
 */

var SITE_ADAPTERS = {
  // Phase 41. A true marketplace can never be claimed by a brand's `hosts`
  // list, because it sells hundreds of brands on one domain, so the brand has
  // to be read off each listing. `brandNameSelectors` points at the element
  // whose whole job on THIS host is to name the product's brand.
  //
  // Verified live 2026-09-10 against a real Bali listing
  // (amazon.com/dp/B00550R2I8). That page has NO JSON-LD at all, no
  // og:brand and no [itemprop=brand], so the byline is the structured
  // statement of the brand this host is configured around, and it reads
  // "Visit the Bali Store" (src/brandMatcher.js's unwrapBrandLabel handles
  // that wrapping as a text shape, not as a site rule).
  //
  // CORRECTED in Phase 51: this comment used to add "and no table row
  // labelled Brand", which was wrong and was written from a probe that only
  // tested the exact label "Brand". Every Amazon listing checked does carry
  // one, labelled "Brand Name", and the generic reader was missing it on all
  // of them. See isBrandRowLabel() in content.js.
  //
  // Phase 47: the product name and a BOUNDED description region.
  //
  // readPage() otherwise takes document.querySelector('h1'). Amazon has ten
  // h1 elements and the first is an accessibility widget, so every Amazon
  // diagnostic in this project's history recorded the product name as
  // "Product summary presents key product information Keyboard shortcut
  // shift + alt + opt + D". That string is what the shopper saw, and it is
  // what style classification ran against. #productTitle carries the real
  // name and was present on all four products checked live 2026-09-10.
  //
  // descriptionSelectors replace the generic accordion walk on this host.
  // That walk collected 67,833 characters across 14 blocks on one Bali
  // listing, because Amazon builds most of its page out of aria-expanded
  // disclosure widgets that have nothing to do with the product. Style
  // classification counting keywords across that blob landed correctly so
  // far by luck.
  //
  // Which regions are real was checked rather than assumed, across four live
  // products. #feature-bullets and #productOverview_feature_div, the classic
  // "About this item" containers, were absent on ALL FOUR: current apparel
  // pages use the three below instead. They are kept in the list anyway
  // because other Amazon categories still render them and an absent selector
  // costs nothing. No single region is universal, so whichever exist are
  // concatenated: Bali had all three, Nike had only #aplus.
  'www.amazon.com': {
    // Phase 240: the class this host marks a size it can't sell in the chosen
    // colour with, on the button span INSIDE each size swatch, read by
    // content.js's isElementDisabled() (Phase 157's per-host pattern, matched
    // on the option's descendants). Verified live 2026-09-15 on Bali Double
    // Support DF0044 (dp/B07DGQ7TDX): sizes now render as LI.swatch-list-item-text
    // > SPAN.a-button, not Phase 199's native select, and a size Amazon can't
    // sell in that colour is SPAN.a-button.a-button-unavailable, the LI's own
    // class unchanged. Black: 36C, 38B, 38D, 40DDD, 42C marked; Cinnamon Butter:
    // 34D, 36DD, 38DD, 40DDD, 42B marked, and 36C unmarked there, "In Stock".
    // Choosing marked 34D moved the page to Black, where it is sold.
    //
    // Not the LI's data-initiallyunavailable="true", which marks the same sizes
    // on load but is stale after a colour change without a reload: switched to
    // Black in place, it still named Cinnamon Butter's set while the span class
    // named Black's. Scoped to the host like Torrid's and Panache's.
    soldOutOptionInnerClasses: ['a-button-unavailable'],
    // Phase 397: and Amazon's PHONE page, which Safari on an iPhone is sent,
    // marks the same sizes differently. Read 2026-10-08 on Wacoal's Basic
    // Beauty (dp/B00DS4V7HU) as a phone: each size is still an
    // LI.swatch-list-item-text in #inline-twister-row-size_name, but its button
    // span is a plain a-button-toggle and the only mark is on the swatch's own
    // <input role="radio" aria-disabled="true"> (34DD, 38D and 40D there, the
    // three sizes the desktop page marks a-button-unavailable). Unread, the
    // phone page called all three in stock. Matched inside the option, as the
    // class above is; desktop's swatches never carry it on a size they sell.
    soldOutOptionInnerSelectors: ['input[aria-disabled="true"]'],
    // Phase 371, Part 2.2: the size swatches that carry a price or a stock line
    // inside their own button (span.text-swatch-button-with-slots), read by
    // content.js readSizeSelectorCandidates(). Found on Aubade's Melodie D'Ete
    // (amazon-B01N120NB7, captured 2026-09-27): each LI.swatch-list-item-text in
    // the inline twister's size row prints its size in span.swatch-title-text,
    // then "$89.95" or "Currently unavailable." in div.dimension-slot-info, and
    // the row shows only the selected swatch until expanded. The benchmark's
    // own truth reader (benchmark/lib/truth.js, Phase 368) reads the same.
    slottedSizeSwatches: {
      row: '#inline-twister-row-size_name',
      option: 'li.swatch-list-item-text',
      button: '.text-swatch-button-with-slots',
      label: '.swatch-title-text',
      unavailableText: 'currently unavailable',
    },
    // Phase 51: TWO selectors, because Amazon serves two PDP templates and
    // they are mutually exclusive on this element. Verified live 2026-09-10
    // across four real listings: Bali, Hanes and Maidenform all have
    // #bylineInfo and NOT #visitStoreDesktopUrl; the Chantelle listing
    // (dp/B083NFHSHC) has #visitStoreDesktopUrl and NOT #bylineInfo. Its
    // byline reads "Visit the Chantelle Store" and is plainly visible, so
    // this was never a page without a brand signal, it was a template this
    // project had not seen.
    brandNameSelectors: ['#bylineInfo', '#visitStoreDesktopUrl'],
    // Phase 52: the retailer's own stock line, in prose, next to the buy box.
    // Verified live 2026-09-10 across three listings: #availability reads
    // "Currently unavailable. We don't know when or if this item will be back
    // in stock." (dp/B00VW2N64W, which also has NO add-to-cart button at
    // all), "Only 3 left in stock - order soon." (dp/B00N4R7T6O) and
    // "In Stock" (dp/B076J42M4H).
    //
    // SCOPED ON PURPOSE, and the scope is the whole point. The Naturana page
    // also carries "Only 1 left in stock" twice in recommendation carousels
    // (p13n-sc-* classes), about OTHER products. A page-wide text search for
    // that phrase reports another item's stock as this one's.
    availabilityTextSelectors: ['#availability', '#outOfStock'],
    // Phase 54: the LABEL half of this host's attribute rows, so it can be
    // dropped before the description is classified.
    //
    // A real Bravado Designs nursing bra (dp/B00N4R7T6O) resolved to
    // styleKey 'underwire' while its own spec row says "Underwire type: Wire
    // Free", the exact opposite of what the page states. The rows are not a
    // <table> at all, they are div grids, so innerText flattens each pair
    // into prose: "Underwire type Wire Free". The classifier then counted
    // "underwire" from the FIELD NAME, which is a question, not an answer
    // about this garment.
    //
    // Verified live on that page: these four elements are exactly the four
    // field names ("Fabric type", "Care instructions", "Origin", "Underwire
    // type"). Dropping them removes the word "underwire" from the region
    // entirely and leaves "Wire Free" intact. Nothing but the labels is lost.
    //
    // The selector deliberately names .product-facts-detail rather than
    // .a-col-left alone: a-col-left is Amazon's generic two-column grid class
    // and appears all over the page, so the bare form would delete content
    // that is not a field name at all.
    attributeLabelSelectors: [
      '.product-facts-detail .a-col-left',
      // Phase 397: the same field names on Amazon's PHONE page (what Safari on
      // an iPhone is sent), where each row of #productFacts_T1_feature_div is a
      // [role="listitem"] whose first column holds the name ("Fabric type",
      // "Care instructions", read 2026-10-08 on dp/B00DS4V7HU as a phone).
      '#productFacts_T1_feature_div [role="listitem"] > .a-column:first-child',
    ],
    // Phase 397: and #title on the phone page, which has no #productTitle; the
    // generic path there took the accessibility h1 ("Product summary presents
    // key product information") as the name, Phase 47's bug, on the phone.
    // Tried in order, so desktop's #productTitle still answers first.
    productNameSelector: ['#productTitle', '#title'],
    // Phase 538 (the store sweep's Stage 2b, fix 2): Amazon's own variation rows for other dimensions than size
    // (pack count, colour, style), skipped by the swim and underwear size reader only (content.js
    // readSizeSelectorCandidates({ garment: true })). Read 2026-11-30 on Calvin Klein's Invisibles hipsters, computer and
    // phone: #inline-twister-row-number_of_items ("3", "5") beside #inline-twister-row-size_name.
    otherDimensionRows: '[id^="inline-twister-row-"]:not([id$="-size_name"]), [id^="variation_"]:not([id="variation_size_name"])',
    // Phase 407: the size chart on Amazon's PHONE page prints every value
    // twice, once per unit, under one size heading: each size is a column
    // (#fit-sizechartv2-0.fit-sizechartv2-2units), its inches in a
    // td.fit-sizechartv2-table-val-def and its centimetres in the next cell, a
    // td.fit-sizechartv2-table-val-alt, which the chart's IN/CM toggle hides
    // until CM is chosen. Read 2026-10-09 in WebKit as an iPhone on OEAK's Jelly
    // Bra (dp/B0DZ6DVL76): 7 size headings over 14 value cells, so read as a
    // grid every size from Medium on took the cells one to its left (Medium got
    // Small's "27 - 29 in" and "32B,32C,32D,34B", Large got Small's centimetres),
    // and a 30/35 shopper was told S, Limited Data, where the computer page's
    // chart (one row per size, inches only, no -alt cell) gives M, Best Match.
    // The cells of the unit the toggle hides are left out: the -alt cells, or
    // the -def cells once CM is chosen. None of the 61 computer pages with a
    // chart in the retailer benchmark has an -alt cell.
    chartUnitCells: {
      def: 'fit-sizechartv2-table-val-def',
      alt: 'fit-sizechartv2-table-val-alt',
      altChosen: '#sizeChartV2-toggle-cm-radio-button input[aria-checked="true"]',
    },
    descriptionSelectors: [
      '#productFactsDesktopExpander',
      // Phase 397: the phone page's "About this item", its facts and its
      // description together (desktop has no element with this id).
      '#productFacts_T1_feature_div',
      '#productDescription',
      '#aplus',
      '#feature-bullets',
      '#productOverview_feature_div',
    ],
    // Phase 446 (Phase 445's group I): the A+ modules are the listing's own words,
    // drawn or not. The phone page draws them collapsed, and the computer page can hold
    // them in a carousel slide not on screen, so one form read B0DZ6DVL76's "fits S-4XL
    // (B-DD cups)" and capped its card at Good Match (430.9) while the other didn't.
    // Read with their undrawn text on both, so both read the same words.
    descriptionUndrawnText: { selectors: ['#aplus'] },
    // Phase 352: this host serves no JSON-LD, so the description starts with
    // its meta description, which it writes as "Buy <title> and other
    // <category> at Amazon.com. Our wide selection is elegible for free
    // shipping and free returns." The category is Amazon's, not the
    // listing's: DELIMIRA's Inbarely Lift Wireless Full Coverage Bra
    // (dp/B0FMY692F7, sold 36C to 48E) says "and other Adhesive Bras" while
    // its own breadcrumb ends in Everyday Bras, and "adhesive bra" is a
    // stick-on word, so it was answered "Not a bra size". Read by content.js
    // readPage(), which drops the part this matches.
    metaDescriptionDrop: /\s+and other [^.]*? at Amazon\.com\b.*$/i,
    // Phase 417: the brand's A+ comparison tables, inside #aplus, set this
    // listing beside the brand's OTHER products. Read on the phone page of
    // OEAK's jelly bra (dp/B0GPW8SZ4M, 2026-10-10): its
    // premium-module-9-comparison-table-carousel names "Strapless Adhesive
    // Bra" and "Strapless Sticky Bra", which made the listing a stick-on
    // ("Not a bra size") there while the computer page, whose layout keeps the
    // table out of view, sized it. Every class Amazon gives one carries
    // "comparison-table" (43 of the benchmark's 75 Amazon pages hold one:
    // aplus-comparison-table, premium-module-N-comparison-table-carousel and
    // -scroller, compare-N comparison-table). Cut out of the declared regions
    // by content.js readDescriptionRegionText(); nothing else is read there.
    excludeDescriptionWithin: ['[class*="comparison-table"]'],
  },
  'amazon.com': {
    // Phase 240: as www.amazon.com above.
    soldOutOptionInnerClasses: ['a-button-unavailable'],
    // Phase 397: as www.amazon.com above.
    soldOutOptionInnerSelectors: ['input[aria-disabled="true"]'],
    // Phase 371: as www.amazon.com above.
    slottedSizeSwatches: {
      row: '#inline-twister-row-size_name',
      option: 'li.swatch-list-item-text',
      button: '.text-swatch-button-with-slots',
      label: '.swatch-title-text',
      unavailableText: 'currently unavailable',
    },
    // Phase 51: TWO selectors, because Amazon serves two PDP templates and
    // they are mutually exclusive on this element. Verified live 2026-09-10
    // across four real listings: Bali, Hanes and Maidenform all have
    // #bylineInfo and NOT #visitStoreDesktopUrl; the Chantelle listing
    // (dp/B083NFHSHC) has #visitStoreDesktopUrl and NOT #bylineInfo. Its
    // byline reads "Visit the Chantelle Store" and is plainly visible, so
    // this was never a page without a brand signal, it was a template this
    // project had not seen.
    brandNameSelectors: ['#bylineInfo', '#visitStoreDesktopUrl'],
    // Phase 52: the retailer's own stock line, in prose, next to the buy box.
    // Verified live 2026-09-10 across three listings: #availability reads
    // "Currently unavailable. We don't know when or if this item will be back
    // in stock." (dp/B00VW2N64W, which also has NO add-to-cart button at
    // all), "Only 3 left in stock - order soon." (dp/B00N4R7T6O) and
    // "In Stock" (dp/B076J42M4H).
    //
    // SCOPED ON PURPOSE, and the scope is the whole point. The Naturana page
    // also carries "Only 1 left in stock" twice in recommendation carousels
    // (p13n-sc-* classes), about OTHER products. A page-wide text search for
    // that phrase reports another item's stock as this one's.
    availabilityTextSelectors: ['#availability', '#outOfStock'],
    // Phase 54: the LABEL half of this host's attribute rows, so it can be
    // dropped before the description is classified.
    //
    // A real Bravado Designs nursing bra (dp/B00N4R7T6O) resolved to
    // styleKey 'underwire' while its own spec row says "Underwire type: Wire
    // Free", the exact opposite of what the page states. The rows are not a
    // <table> at all, they are div grids, so innerText flattens each pair
    // into prose: "Underwire type Wire Free". The classifier then counted
    // "underwire" from the FIELD NAME, which is a question, not an answer
    // about this garment.
    //
    // Verified live on that page: these four elements are exactly the four
    // field names ("Fabric type", "Care instructions", "Origin", "Underwire
    // type"). Dropping them removes the word "underwire" from the region
    // entirely and leaves "Wire Free" intact. Nothing but the labels is lost.
    //
    // The selector deliberately names .product-facts-detail rather than
    // .a-col-left alone: a-col-left is Amazon's generic two-column grid class
    // and appears all over the page, so the bare form would delete content
    // that is not a field name at all.
    attributeLabelSelectors: [
      '.product-facts-detail .a-col-left',
      // Phase 397: as www.amazon.com above.
      '#productFacts_T1_feature_div [role="listitem"] > .a-column:first-child',
    ],
    // Phase 397: as www.amazon.com above.
    productNameSelector: ['#productTitle', '#title'],
    // Phase 538 (the store sweep's Stage 2b, fix 2): Amazon's own variation rows for other dimensions than size
    // (pack count, colour, style), skipped by the swim and underwear size reader only (content.js
    // readSizeSelectorCandidates({ garment: true })). Read 2026-11-30 on Calvin Klein's Invisibles hipsters, computer and
    // phone: #inline-twister-row-number_of_items ("3", "5") beside #inline-twister-row-size_name.
    otherDimensionRows: '[id^="inline-twister-row-"]:not([id$="-size_name"]), [id^="variation_"]:not([id="variation_size_name"])',
    // Phase 407: as www.amazon.com above.
    chartUnitCells: {
      def: 'fit-sizechartv2-table-val-def',
      alt: 'fit-sizechartv2-table-val-alt',
      altChosen: '#sizeChartV2-toggle-cm-radio-button input[aria-checked="true"]',
    },
    descriptionSelectors: [
      '#productFactsDesktopExpander',
      '#productFacts_T1_feature_div',
      '#productDescription',
      '#aplus',
      '#feature-bullets',
      '#productOverview_feature_div',
    ],
    // Phase 446 (Phase 445's group I): the A+ modules are the listing's own words,
    // drawn or not. The phone page draws them collapsed, and the computer page can hold
    // them in a carousel slide not on screen, so one form read B0DZ6DVL76's "fits S-4XL
    // (B-DD cups)" and capped its card at Good Match (430.9) while the other didn't.
    // Read with their undrawn text on both, so both read the same words.
    descriptionUndrawnText: { selectors: ['#aplus'] },
    // Phase 352: as www.amazon.com above.
    metaDescriptionDrop: /\s+and other [^.]*? at Amazon\.com\b.*$/i,
    // Phase 417: as www.amazon.com above.
    excludeDescriptionWithin: ['[class*="comparison-table"]'],
  },

  // Phase 35: no chart selectors yet, but this hostname needs a brand
  // identity in the CONTENT SCRIPT so its verified size-label aliases
  // can be looked up in brands.json. Without a registered adapter there
  // was nothing linking thirdlove.com to the brand record describing its
  // own 'Precise Size' vocabulary.
  //
  // Phase 242: size controls on this host that are NOT this listing's own,
  // read by content.js's readSizeSelectorCandidates(), and only on this host.
  // Read live 2026-09-15 on seven PDPs. Every listing carries a
  // complete-the-look block of OTHER products, each with its own "Select
  // Band" / "Select Cup" or "Select Size" <select>. The wireless listings
  // (24/7 Classic Wireless, Form 360, Seamless Cloud Cotton) also carry the
  // Precise Size calculator, a visible "Band" / "Cup" select pair that
  // converts a bra size into an alpha size and says nothing about stock.
  // Phase 199's select harvest read both as band/cup selectors: on the
  // wireless listings the calculator's pair became the stock grid in place of
  // the listing's own alpha buttons, and on the Smooth Lace Wireless Minimizer
  // (own cups B to H) a complete-the-look T-Shirt Bra's cup select won the
  // cup row, so a 36A shopper read "This size is in stock" for a bra sold in
  // no A cup (its Shopify variants start at 38B). The listing's own size rows
  // sit outside both containers on every page read, and neither container
  // holds a size button.
  //
  // Phase 283, scope item 3f: which band and cup COMBINATIONS a listing sells.
  // Phase 242 left this open and it is still live -- read 2026-09-20 in the
  // extension installed unpacked, the Smooth Lace Wireless Minimizer told a
  // 33"/37" shopper "34B, This size is in stock" on a listing whose band 34
  // starts at D, and the 24/7 Classic Uplift Plunge told a 34"/44" shopper
  // "38G, This size is in stock" for a size its own list has sold out. The two
  // rows state which bands and which cups exist and nothing about their
  // combinations, so sizeAvailability.js takes every band with every cup.
  //
  // ThirdLove marks the cups it has no stock for only once a band is CHOSEN,
  // which would mean clicking a size on the shopper's own page. Its Shopify
  // list answers the same question without touching the page, and this store
  // is on it: every PDP carries script#shopify-features, its URL is
  // /products/<handle>, and the handle names the colour on screen (clicking a
  // swatch rewrites the path, checked live), so one colour's stock is what the
  // list describes and variantsPerSize is 1. So, the same three keys Montelle
  // has had since Phase 258, plus the two this brand needs:
  //
  //   variantFeedStockPairs   take the in-stock combinations from that list.
  //   variantFeedCupVocabulary  read its Size option through ThirdLove's own
  //     cup letters (src/cupDisplay.js), which the list prints bare ("32E").
  //   stockPairsRequired      and when the list cannot supply them, say
  //     nothing about stock rather than fall back to every band with every
  //     cup, which is how both false answers above were produced. Deliberately
  //     a key of its own and not folded into variantFeedStockPairs: Montelle
  //     declares that one and the owner's Phase 258 decision was Montelle's
  //     alone, so its behaviour is byte-identical to before this phase.
  //     (Phase 289: the owner has since decided Montelle should declare it
  //     too, and it does, below. The two keys stay separate anyway -- they are
  //     genuinely two questions, and a store that publishes a readable list
  //     AND has rows that can state their own combinations would want the
  //     first without the second.)
  'www.thirdlove.com': { brandId: 'thirdlove', excludeSizeControlsWithin: ['component-fitform-calculator', '.complete-the-look-container'], variantFeedStockPairs: true, variantFeedCupVocabulary: 'thirdlove', stockPairsRequired: true, cupRowFollowsBand: true },
  'thirdlove.com': { brandId: 'thirdlove', excludeSizeControlsWithin: ['component-fitform-calculator', '.complete-the-look-container'], variantFeedStockPairs: true, variantFeedCupVocabulary: 'thirdlove', stockPairsRequired: true, cupRowFollowsBand: true },

  // Phase 253: a container whose text is NOT this listing's own, skipped by
  // content.js's extractAccordionText(), and only on this host.
  //
  // Read live 2026-09-19. Every PDP carries a hidden "details" modal,
  // #app-pdp-details-modal-<hash>-root, whose hydration data is placeholder
  // content for one product ("title": "What are you doing?", "subtitle": "How
  // are you?", "product_title": "The Absolute Minimizer"): a minimizer
  // description and "Minimize bustline up to 1 inch in this underwire bra".
  // Identical on all 14 PDPs fetched across eight product types. The generic
  // walk reads its hidden headings' panels, and their three counts of
  // "minimizer" outranked the listing's own copy: Anita Air Control, a sports
  // bra, read as minimizer, and replayed over the store's feed 562 of 605 bras
  // did (28 without the modal). The listing's own description sits outside it
  // in div[id^="product_hero_description-"] and matches its JSON-LD.
  //
  // Excluded rather than replaced by descriptionSelectors: buildFullText()
  // drops only exact duplicates, and that region differs from the JSON-LD by
  // its hidden headings, so naming it would count every description word
  // twice against the name. Matched by prefix, so a different hash suffix
  // still matches; the prefix was the same on every page read.
  'www.barenecessities.com': { excludeDescriptionWithin: ['[id^="app-pdp-details-modal"]'] },
  'barenecessities.com': { excludeDescriptionWithin: ['[id^="app-pdp-details-modal"]'] },

  // Phase 157: the class names THIS host uses to mark a size option sold
  // out, read by content.js's isElementDisabled() on top of its generic
  // signals, and only on this host.
  //
  // Verified live 2026-09-12 (Phase 150) on two Torrid bras: a sold-out
  // option is LI.emptyswatch.unselectable, with no disabled property, no
  // aria-disabled, no text-decoration, and only an A::after slash drawn by
  // CSS. Selecting slashed 38B printed "Out of stock." and greyed Add to
  // Bag; in-stock 40DD enabled it.
  //
  // Scoped to the host ON PURPOSE. 'unselectable' is also a common
  // user-select utility class; added to the generic pattern, a retailer
  // with it on every size button would read wholly sold out. No brandId:
  // Torrid is already matched by its own hosts list in brands.json.
  //
  // Phase 429 (Dan's iPhone, 2026-10-12): and its size list is a closed
  // dropdown until a tap on "Size:" opens it, so the harvest read no size on
  // the page as it loads; the list is read open or closed
  // (src/retailerProductData.js readTorridSizeOptions()).
  'www.torrid.com': { soldOutOptionClasses: ['unselectable'], retailerProductData: 'torrid' },
  'torrid.com': { soldOutOptionClasses: ['unselectable'], retailerProductData: 'torrid' },

  // Phase 294: the same mechanism, for Blush, and the same shape of gap.
  //
  // Verified live 2026-09-20 on the No-Show Lightly Lined Wireless Bra and the
  // Tempt 1/4 Cup Bra: a sold-out size is LABEL.size._no, carrying
  // data-low-text=" - sold out", with no disabled property on its own radio,
  // no aria-disabled, no text-decoration and no strikethrough anywhere, so not
  // one of the generic signals reads it. Every size on every Blush listing was
  // therefore read as in stock: the No-Show said "34D, This size is in stock"
  // with 34D sold out in the store's own variant list, and Tempt said the same
  // of S+. A low-stock size carries data-low-text=" - low stock" and no class,
  // and is deliberately not read here: it is still buyable.
  //
  // Scoped to the host ON PURPOSE, exactly as Torrid's is: "_no" is far too
  // generic a token to put in the shared pattern. No brandId: Blush is already
  // matched by its own hosts list in brands.json.
  'www.blushlingerie.com': { soldOutOptionClasses: ['_no'] },
  'blushlingerie.com': { soldOutOptionClasses: ['_no'] },

  // Phase 258: this store's in-stock sizes come from its own variant list
  // (src/shopifyVariantFeed.js applyVariantFeedStockPairs()), because its two
  // swatch rows, Size then Dimension, mark nothing sold out on load. Read with
  // band and cup independent, the Wire-Free T-Shirt Bra in Fudge told a 36DDD
  // shopper "This size is in stock" while the store's own list had its 36F
  // sold out. Read live 2026-09-19: the first 250 products of
  // /products.json all have exactly Size and Dimension options and one variant
  // per size (one colour per product handle). The project owner's decision was
  // Montelle's alone: ThirdLove's split rows, also a Shopify store, are not
  // declared. No brandId: montelle's own hosts list already matches.
  //
  // Phase 289, and the owner's decision again: `stockPairsRequired`, the key
  // Phase 283 added above for ThirdLove. Phase 258 gave Montelle the good
  // path -- when the list reads, the grid takes its real pairs -- and left the
  // FAILING path alone. A timeout, a 404, a second colour under one handle or
  // a list with nothing in stock all fell back to the grid as read, which on
  // this store means every band with every cup: exactly the premise Phase 258
  // established is false here, since its two swatch rows mark nothing sold out
  // on load. So the one case Phase 258 fixed was the case where the list
  // arrived, and the shopper who lost the network got the wrong answer Phase
  // 258 exists to stop -- "36DDD, This size is in stock" for a size the store
  // has sold out. Phase 283 closed the identical gap for ThirdLove and
  // recorded this one rather than extending itself into Montelle, because the
  // Phase 258 decision was the owner's. It is now the owner's again, the same
  // way and in the same words: when the list cannot supply the combinations,
  // say nothing about stock rather than claim all of them.
  //
  // Nothing about the reading changes. The good path is byte-identical -- this
  // key is read only by applyVariantFeedStockPairs()'s `withoutPairs` helper,
  // which is reached only after a refusal -- and its Phase 258 assertions are
  // unchanged. What changes is which of the two false answers a failure gives:
  // "Availability not tracked" instead of a stock claim resting on an untrue
  // premise. Phase 289 makes that line visible, popup-wide, which is what
  // makes this a refusal the shopper can see rather than a silent absence.
  //
  // Phase 431 (Dan's decision 5 at the merge of Phase 428): the store sells four
  // labels, each product's own vendor its JSON-LD brand (read live 2026-10-13):
  // "Montelle Boutique" (Montelle's own), "Fleur't", "Miel Seamless" and "Rya".
  // Its letter bras are Fleur't's (44) and Miel's (46), each opening its own size
  // guide (/pages/fleurt-size-guide, /pages/miel-size-guide), and were read as
  // Montelle, which has no letter chart. A vendor named here is that entry; Rya,
  // with no entry, is no longer Montelle's (src/brandMatcher.js
  // brandFromVendorName()); a page whose vendor isn't read stays Montelle's.
  'montelleintimates.com': { variantFeedStockPairs: true, stockPairsRequired: true, brandFromVendor: { vendors: { "Montelle Boutique": 'montelle', "Fleur't": 'fleurt', 'Miel Seamless': 'miel_seamless' } } },
  'www.montelleintimates.com': { variantFeedStockPairs: true, stockPairsRequired: true, brandFromVendor: { vendors: { "Montelle Boutique": 'montelle', "Fleur't": 'fleurt', 'Miel Seamless': 'miel_seamless' } } },

  // Phase 292: SKIMS declares `stockPairsRequired` and nothing else, the
  // first host to declare it alone, which is why src/shopifyVariantFeed.js
  // now reads it on its own rather than only after `variantFeedStockPairs`.
  //
  // Phase 289 read this store live at 33"/36" and recorded the Phase 258 and
  // Phase 283 finding on a third host: a split band and cup selector, no pairs
  // at all, "34B, This size is in stock". It left the fix here because nothing
  // had established whether SKIMS publishes a readable list. It does not, and
  // that was checked rather than assumed, live on 2026-09-20 on the Ultimate
  // Teardrop Push-Up Bra in Clay:
  //
  //   - No `script#shopify-features` on the page, so content.js never asks for
  //     a variant list at all, and `/products/<handle>.js`, the same path with
  //     `.json`, and `/products.json` all answer 404 with the store's own
  //     HTML. Its products ARE Shopify products (the page names
  //     gid://shopify/ProductVariant/...), but this is a headless storefront
  //     and the list Phase 258's reader needs is not served from it.
  //   - The two rows really do state nothing about combinations. The grid this
  //     project reads off that listing is bands 30 to 42 against cups A, B, C,
  //     D and DD, 35 combinations, every one of which the popup called in
  //     stock. Clicked through band by band, the store's own selector has 19
  //     of them in stock: 5 are never made in that band (30DD, 38A, 40A, 42A,
  //     42B) and 11 more are waitlisted. SIXTEEN OF THIRTY-FIVE CLAIMS WERE
  //     FALSE, and 5 of the 7 cases in audits/skims-stock-signal-live-check.js
  //     contradicted the store before this key.
  //   - The combinations ARE on the page, but only after a click. Choosing
  //     band 30 rewrites the cup row to A, B, C and D and marks A, B and C
  //     "Status: Waitlist" in their aria-labels. That is ThirdLove's shape
  //     exactly, and clicking a size on the shopper's own page is what this
  //     project has declined to do since Phase 283.
  //
  // So the honest answer on this store is no stock answer. What that costs is
  // not hidden: every SKIMS listing loses its stock line, including the 19
  // claims of 35 that happened to be right, because none of the 35 was ever
  // checked against anything. The alternative is keeping a line that is wrong
  // on nearly half of them, which is the trade Phase 258 and Phase 283 already
  // made twice.
  //
  // No `variantFeedStockPairs`: there is no list to take pairs from, and
  // declaring one would make the popup say the list failed to arrive when
  // there was never a list to ask for. No brandId: skims's own hosts list
  // already matches both of these.
  //
  // PHASE 338: THERE IS A LIST, AND IT IS NOT AT ANY OF THE PATHS PHASE 292
  // TRIED. Every one of those 404s was real and re-checked here; what Phase
  // 292 could not see is that the same store puts the same facts in the page.
  // Each SKIMS listing carries one schema.org ProductGroup naming every size
  // the style is made in with that size's own `offers.availability`, and
  // content.js readListingGroupStockForPage() reads it with no request at all.
  //
  // Read live 2026-09-22 across every bra listing in SKIMS's own sitemap: one
  // ProductGroup per page, one colour per handle, one variant per size, and
  // availability InStock or OutOfStock and nothing else. On the Ultimate
  // Teardrop Push-Up Bra in Clay that day it was 37 sizes, 25 of them in
  // stock, where the two rows claimed every band with every cup and Phase 292
  // counted 19 by clicking the store's own selector band by band. Stock moves,
  // so those two counts are a reading on a date; what does not move is that
  // the list states the combinations and the rows never did.
  //
  // So `variantFeedStockPairs` is now declared, and it says exactly what it
  // has always said: this store's in-stock pairs come from its own list. The
  // list simply arrives from the page rather than from a fetch, which
  // applyVariantFeedStockPairs() neither knows nor needs to. `pairsListDeclared`
  // becomes true with it, which is now the true thing to tell a shopper on a
  // listing this refuses: the list exists and was not readable this time.
  'skims.com': { stockPairsRequired: true, variantFeedStockPairs: true, listingGroupStock: true, cupRowFollowsBand: true },
  'www.skims.com': { stockPairsRequired: true, variantFeedStockPairs: true, listingGroupStock: true, cupRowFollowsBand: true },

  // Phase 297: Pepper, the fourth host with the split-row defect, and the
  // first where the rows had to be made readable before it could even appear.
  //
  // Until this phase nothing on a Pepper listing was read: its own labels
  // print the size followed by a screen-reader note, and content.js measured
  // them at thirty-three characters and dropped every one (readVisibleText(),
  // content.js). Phase 294 had closed the leak that hid this, so both Pepper
  // listings said nothing about stock at all. Making the labels readable gives
  // the Signature Unlined Demi Bra a band row of 30 to 42 and a cup row of AA,
  // A and B — and read as band and cup independently that is 21 combinations
  // where the store's own list has 18, which is the Phase 258 defect again.
  //
  // Read live 2026-09-20 on /products/signature-unlined-demi-bra-blush-trim:
  //
  //   - The rows state nothing about combinations ON LOAD. The server HTML
  //     renders every option as `class="option"` with nothing marked, on both
  //     of Pepper's listings, so a first-visit read has all 7 bands and all 3
  //     cups available: 21 claims, and the store has 8 sizes in stock.
  //   - What marking appears later is CONDITIONAL on the current selection,
  //     which is ThirdLove's and SKIMS's shape. With cup A showing, bands 34,
  //     40 and 42 mark disabled — true of 34A, 40A and 42A, and nothing about
  //     34B or 40AA. Choosing band 38 rewrites the cup row to mark B, which is
  //     38B sold out. Clicking through the rows on the shopper's own page is
  //     what this project has declined to do since Phase 283.
  //   - Unlike SKIMS, Pepper DOES publish the list. `script#shopify-features`
  //     is on the page and /products/<handle>.js answers 200 with all 18
  //     variants and one variant per size (Pepper sells each colour as its own
  //     handle). src/shopifyVariantFeed.js reads it today, unchanged, and
  //     returns the store's 8 in-stock pairs: 30A 32A 34B 36A 36AA 38A 38AA
  //     40AA. So this host declares BOTH keys, Montelle's pair rather than
  //     SKIMS's single one.
  //
  // 38B is the case that names the cost of getting this wrong. Before Phase
  // 294 this listing told a shopper "38B, This size is in stock" off a
  // carousel of other products, and the store's own list has 38B sold out.
  // Making the rows readable without this key would have said it again, from
  // the listing's own control this time. No brandId: pepper's own hosts list
  // in brands.json already matches both of these.
  'wearpepper.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.wearpepper.com': { variantFeedStockPairs: true, stockPairsRequired: true },

  // Phase 297: On Gossamer, which this phase's own generic change is what
  // exposes — and is therefore this phase's to answer rather than to record.
  //
  // On Gossamer prints its options the same way Pepper does, so before this
  // phase its band and cup rows were dropped on every listing and no stock was
  // claimed from them. readVisibleText() makes them readable, and the rows it
  // makes readable have the Phase 258 defect. Measured live 2026-09-20 on
  // /products/cabana-cotton-wire-free-push-up-champagne-g9465, both sides read
  // in the same page at the same moment: the rows give bands 30 and 36 against
  // cups C and D, which is four combinations, and the store's own list has
  // THREE in stock — 30C, 30D and 36D of the 18 it makes. The fourth, 36C, is
  // sold out, so one claim in four would have been false, and false in the
  // direction this project has twice called the worst one: telling a shopper a
  // size is there when the store says it is not.
  //
  // Like Pepper and unlike SKIMS, the list exists and reads today with no
  // change: /products/<handle>.js answers 200, its options are "Band Size" and
  // "Cup Size", one variant per size, and src/shopifyVariantFeed.js returns
  // exactly those three in-stock pairs. So both keys, Montelle's pair again.
  //
  // This is the whole cost of making the labels generic, and it is declared
  // rather than left standing: of 41 live listings across the roster's Shopify
  // stores, On Gossamer's is the only one where a newly readable row formed a
  // split grid whose pairs the store contradicts. No brandId: on_gossamer's
  // own hosts list already matches.
  //
  // ONE spelling, unlike every other entry here, because one is all there is:
  // brands.json's on_gossamer entry claims `ongossamer.com` alone, and
  // www.ongossamer.com answers 301 to it (checked 2026-09-20), so a shopper's
  // location.hostname is never the www form. Adding it would declare a host
  // this project does not claim.
  'ongossamer.com': { variantFeedStockPairs: true, stockPairsRequired: true },

  // Phase 371, Part 2.1: La Senza, Montelle's pair of keys again, for the same
  // defect in a different shape. Its variant list sells one combined option
  // ("Size": 32B; 3,238 of its 3,240 products in the catalogue read 2026-09-27,
  // one colour per handle), but its page prints that option as two rows, a band
  // row and a cup row, which mark nothing about their combinations. Read
  // independently they claim every band with every cup: Phase 367 found it
  // live on 2026-09-27, the Exotic Nights push-up telling a 36B shopper "This
  // size is in stock" where the store's own list has 36B sold out, on main as
  // on its branch. Read over the catalogue (audits/split-row-stock-survey.js
  // --any), 113 of its band/cup listings would claim a pair their list denies,
  // 448 pairs in all. So the in-stock pairs come from the list, and when the
  // list cannot supply them nothing is claimed. No brandId: la_senza's own
  // hosts list already matches, and both spellings are claimed there.
  'lasenza.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.lasenza.com': { variantFeedStockPairs: true, stockPairsRequired: true },

  // Phase 371, Part 2.1: and every other brand store with La Senza's shape,
  // found by checking rather than assumed. audits/split-row-stock-survey.js
  // --any listed each brand store where two independent rows would claim a
  // pair its own list denies; audits/split-row-stock-live-check.js then opened
  // one such listing per undeclared store, 23 of them, with main and this
  // branch installed side by side, took each build's own stock grid from its
  // content script, and read the store's own list in the same tab (2026-09-27).
  // On main these seven, with La Senza, read their page as split rows with no
  // pairs, and claimed pairs their own list has sold out or never made:
  //   Natori (natori.com), 1 of 15 claimed (38DDD, sold out);
  //   Le Mystere (lemystere.com), 6 of 20 (32B, 32D, 32DD, 36G ...);
  //   Honey Birdette (us.honeybirdette.com), 6 of 48, sizes never made;
  //   Amoena (amoena.us), 3 of 60 (42DD, 44D, 46C);
  //   Felina (felina.com), 10 of 49;
  //   Harper Wilde (harperwilde.com), 2 of 25;
  //   Araks (araks.com), 4 of 25.
  // Each list reads with one colour per product, except Felina's: 37 of its 49
  // band/cup products carry several colours under one handle, where which is on
  // screen cannot be told from the list, so `stockPairsRequired` claims nothing
  // there ("Availability not tracked"), the owner's Phase 289 rule, rather than
  // every band with every cup. Only the hosts checked, in the spellings each
  // brand claims (Honey Birdette's other host, honeybirdette.com, was not
  // checked and is not declared).
  'natori.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.natori.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'lemystere.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.lemystere.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'us.honeybirdette.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'amoena.us': { variantFeedStockPairs: true, stockPairsRequired: true },
  'felina.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.felina.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'harperwilde.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'araks.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.araks.com': { variantFeedStockPairs: true, stockPairsRequired: true },

  // Phase 373, Part 4.2: three more, found once their pages were read at all.
  // Phase 371's check read no size on Simone Perele's, Huit's and Champion's
  // listings: each prints its band and cup as two rows of options, each option
  // in a wrapper of its own, which content.js now reads (a lifted wrapper).
  // Read, the rows are La Senza's shape, two rows that say nothing of which
  // combinations exist (read live 2026-09-28 on the Molded Full Cup Bra in
  // Blackberry, the Camille Padded Balconette and the Spot Comfort High-Impact
  // Sports Bra), so the pairs come from each store's own variant list, and
  // where it cannot give them nothing about stock is claimed.
  'us.simone-perele.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'simone-perele.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  // Phase 463: Huit's cup row is crossed for the band checked (its frozen
  // Organic Cotton Underwire, band 30 checked: B crossed, which its own product
  // data makes in bands 32 to 38, never at 30), so a mark names that pair only
  // (`splitMarksNameThePair`; the checked radio is read in its wrapper). Its
  // open chips state nothing (`stockPairsRequired`): the list decides.
  'huit.com': { variantFeedStockPairs: true, stockPairsRequired: true, splitMarksNameThePair: true },
  'www.huit.com': { variantFeedStockPairs: true, stockPairsRequired: true, splitMarksNameThePair: true },
  'champion.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'www.champion.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  // Phase 373, Part 2: and Naturana's own store, claimed this phase, whose EU
  // band row and cup row are the same two independent rows (read live
  // 2026-09-28 on the Understatement Underwired Plunge Bra); its list's EU
  // bands are read through its own table as the page's are.
  'www.naturana.com': { variantFeedStockPairs: true, stockPairsRequired: true },
  'naturana.com': { variantFeedStockPairs: true, stockPairsRequired: true },

  // Phase 205: the US | UK toggle on Panache's US store, which relabels the
  // same size buttons without a reload (Phase 198,
  // sculptresse.channel_split_finding.not_fixed_uk_mode). No brandId: the host
  // is already panache's own, and both Panache's and Sculptresse's pages reach
  // panache by it.
  //
  // Verified live 2026-09-13 on the Envy Full Cup Bra (Panache) and the Estel
  // Full Cup Bra, Noir (Sculptresse). Two <button>s named by aria-label; the
  // one showing carries class cta--reverse, and the class moved on each switch,
  // US to UK and back, with no reload. At band 36, US shows D DD DDD G H I J K
  // L M N O (Envy) and DDD G H I J K L M N O (Estel), which are ours; UK shows
  // D DD E F FF G GG H HH J JJ K and E F FF G GG H HH J JJ K, which read through
  // the `sculptresse` vocabulary (cupLadder.js's uk pairing from D, and
  // Panache's own sizeConversionMatrix) are the US labels position for
  // position. src/cupDisplay.js readerEntryForSizeToggle() does the routing.
  // www.panache-lingerie.com, the UK store, showed no such buttons.
  //
  // Phase 208: and the class this host marks a sold-out size with, Phase 157's
  // soldOutOptionClasses. Verified live 2026-09-13 on seven PDPs, Panache's Dream
  // Comfort, Envy Full Cup, Allure Full Cup and Tango Balcony, and Sculptresse's
  // Estel, Sophia and Bliss: a sold-out band or cup is label.size-option with
  // class size-option--no-stock, its input not disabled, no aria-disabled, no
  // text-decoration, and no class the generic pattern reads. Bliss Noir 34DD,
  // marked, printed "Out of stock" and a Notify button; 34H, unmarked, "Add to
  // basket". The class stays on the same label when the toggle relabels it (Dream
  // Comfort band 32: I-O under US, G-K under UK, all marked). Scoped to the host
  // like Torrid's, though this token is unlikely to mean anything else.
  'us.panache-lingerie.com': {
    soldOutOptionClasses: ['size-option--no-stock'],
    sizeSystemToggle: {
      buttonSelector: 'button[aria-label^="Switch to "]',
      nameAttribute: 'aria-label',
      showingClass: 'cta--reverse',
      states: {
        'Switch to US sizing': null,
        'Switch to UK sizing': 'sculptresse',
      },
    },
  },

  // Phase 210: Honeylove's own store. Its product form carries a Sizing <select>
  // (US UK EU FR IT AU RU JP) that relabels the band and cup links in place, read
  // live 2026-09-13 on the SoftForm Pullover, CloudEmbrace, CrossOver and
  // Silhouette bras. US prints A B C D DD(E) DDD(F) G (Phase 202, read as printed);
  // UK prints A B C D DD E F for the same links (?Cup=A to ?Cup=G), read through
  // cupDisplay.js's honeylove_uk; AU and IT print the UK letters against bands 8-22
  // and 0-7, and EU, FR, RU and JP print E F G against bands 65-115. Those six are
  // not declared, so while one shows no declared state is selected and the reading
  // is refused. The select's value is the state: the option shown is `selected`,
  // and the three hidden copies in the size dialog move with it. The storefront
  // opens in the system for the shopper's country (GB is UK, EU countries EU, and
  // US and everywhere else US) and stores a shopper's own choice in localStorage
  // (hl-user-interface-preferences), which then holds on every product and reload.
  // Both spellings, as brands.json honeylove.hosts lists them.
  'www.honeylove.com': {
    sizeSystemToggle: {
      selectSelector: 'select',
      states: { US: null, UK: 'honeylove_uk' },
    },
  },
  'honeylove.com': {
    sizeSystemToggle: {
      selectSelector: 'select',
      states: { US: null, UK: 'honeylove_uk' },
    },
  },

  // Phase 341: the three Wacoal Europe storefronts, Freya, Fantasie and Elomi.
  // One platform, one template, and the same bug on all three: their entries
  // were written from a /us/ page opening in US letters, and the stores serve
  // UK letters in two situations neither the entry nor Phase 205's toggle rule
  // could follow.
  //
  // 1. THE TOGGLE IS A STORED PREFERENCE, NOT A VIEW STATE. Unlike Panache's
  //    us. host above, whose switch is not stored, these POST {size:'UK'} to
  //    <context>/preference/size/ and the server remembers it for the session
  //    (setSizingCookieValue in responsive-legacy.bundle.js, read live). Driven
  //    live 2026-09-22: one UK click on the Spot-light plunge bra, then a
  //    FRESH LOAD of a different product (the Deco moulded plunge) at a /us/
  //    URL opened in UK letters, with ACC.sizingUKPreselected true. It is held
  //    server-side — neither document.cookie nor localStorage carries it — so
  //    nothing but the rendered page can be read for it. Per host: with UK set
  //    on freyalingerie.com, elomilingerie.com and fantasie.com still opened
  //    in US.
  //
  // 2. /uk/ AND /row/ CARRY NO TOGGLE AT ALL. Same hostname, same product,
  //    UK letters, and no toggle and no indicator anywhere in the DOM. Those
  //    pages reach these entries today and are read as our letters.
  //
  // WHAT IS READ. label.size-format on a product page, label.sizing-switch on a
  // listing page's size facets: both print their own name ("US" / "UK") and
  // both mark the one showing with class `active`. The class is correct in
  // every state checked, including straight after a click; the page's own
  // `.size-indicator` span is NOT, because it is server-rendered and still read
  // "(US)" with UK letters showing, so it is not read.
  //
  // WHY NOT A brands.json cup_ladder: the same garment is sold under both
  // systems at the same URL, so only the read side may follow it. The
  // vocabularies are in src/cupDisplay.js, one per brand, each reaching only
  // what that brand's own catalogue prints (Elomi runs three cups past the end
  // of CUP_LETTERS and refuses them; Fantasie stops a cup short of Freya).
  //
  // Both spellings of each host, as each brands.json entry's `hosts` lists
  // them. No brandId on any: each host is already its own brand's.
  'freyalingerie.com': {
    availableSizesScript: true,
    sizeSystemToggle: {
      buttonSelector: 'label.size-format, label.sizing-switch',
      nameFromText: true,
      showingClass: 'active',
      states: { US: null, UK: 'freya_uk' },
      whenNoToggle: [{ pathPrefix: '/uk/', state: 'UK' }, { pathPrefix: '/row/', state: 'UK' }],
    },
  },
  'www.freyalingerie.com': {
    availableSizesScript: true,
    sizeSystemToggle: {
      buttonSelector: 'label.size-format, label.sizing-switch',
      nameFromText: true,
      showingClass: 'active',
      states: { US: null, UK: 'freya_uk' },
      whenNoToggle: [{ pathPrefix: '/uk/', state: 'UK' }, { pathPrefix: '/row/', state: 'UK' }],
    },
  },
  'fantasie.com': {
    availableSizesScript: true,
    sizeSystemToggle: {
      buttonSelector: 'label.size-format, label.sizing-switch',
      nameFromText: true,
      showingClass: 'active',
      states: { US: null, UK: 'fantasie_uk' },
      whenNoToggle: [{ pathPrefix: '/uk/', state: 'UK' }, { pathPrefix: '/row/', state: 'UK' }],
    },
  },
  'www.fantasie.com': {
    availableSizesScript: true,
    sizeSystemToggle: {
      buttonSelector: 'label.size-format, label.sizing-switch',
      nameFromText: true,
      showingClass: 'active',
      states: { US: null, UK: 'fantasie_uk' },
      whenNoToggle: [{ pathPrefix: '/uk/', state: 'UK' }, { pathPrefix: '/row/', state: 'UK' }],
    },
  },
  'elomilingerie.com': {
    availableSizesScript: true,
    sizeSystemToggle: {
      buttonSelector: 'label.size-format, label.sizing-switch',
      nameFromText: true,
      showingClass: 'active',
      states: { US: null, UK: 'elomi_uk' },
      whenNoToggle: [{ pathPrefix: '/uk/', state: 'UK' }, { pathPrefix: '/row/', state: 'UK' }],
    },
  },
  'www.elomilingerie.com': {
    availableSizesScript: true,
    sizeSystemToggle: {
      buttonSelector: 'label.size-format, label.sizing-switch',
      nameFromText: true,
      showingClass: 'active',
      states: { US: null, UK: 'elomi_uk' },
      whenNoToggle: [{ pathPrefix: '/uk/', state: 'UK' }, { pathPrefix: '/row/', state: 'UK' }],
    },
  },

  // Phase 341: Panache's UK store, the other host on the `panache` entry.
  // us.panache-lingerie.com above opens in our letters and relabels behind its
  // own toggle; this one has no toggle at all and prints UK letters on every
  // page. Read live 2026-09-22 on the Tango Plunge Bra: the band row renders
  // first and choosing a band renders "Cup size: C D DD E F FF G GG H HH".
  // Same on the Dream Comfort Full Cup Bra. No button[aria-label^="Switch to "]
  // anywhere, on either.
  //
  // So there is no state to read and no path that is ever US: whenNoToggle
  // names '/' and the states map carries only the one state the store can be
  // in. Its own theme settings serve the conversion this reads by; see
  // src/cupDisplay.js panache_uk.
  //
  // Phase 437 (the live sweep, read live 2026-10-17 on the Tango Plunge Bra and
  // the Dream Comfort Full Cup Bra): still the band row alone ("Band size: 28
  // 30 32 34 36 38") until a band is chosen, the cup row drawn only then. So the
  // band row is never the band-only listing Phase 383 reads (which would offer
  // her band "in stock" with no cup at all): `cupRowAfterBandChoice`, and the
  // page's sizes are left unread, her size shown with its stock to check.
  'panache-lingerie.com': {
    sizeSystemToggle: {
      states: { UK: 'panache_uk' },
      whenNoToggle: [{ pathPrefix: '/', state: 'UK' }],
    },
    cupRowAfterBandChoice: true,
  },
  'www.panache-lingerie.com': {
    sizeSystemToggle: {
      states: { UK: 'panache_uk' },
      whenNoToggle: [{ pathPrefix: '/', state: 'UK' }],
    },
    cupRowAfterBandChoice: true,
  },

  // Phase 221. Fabletics and YITTY share this host, and every product page's
  // JSON-LD brand is "fabletics" for both, so a YITTY bra resolved to the
  // brands.json fabletics entry. The store's own product record says which
  // label it is: membershipBrandId, 2 for YITTY and 1 for Fabletics (its
  // bundle's {FABLETICS:1,YITTY:2}; 12 bra PDPs read 2026-09-14, 10 at 2, each
  // serving the "YITTY COLLECTION" callout, and 2 at 1, serving none). Only 2
  // is named. A 1 adds nothing, so a Fabletics page still reaches fabletics
  // through its JSON-LD brand as before, and page data left over from a move
  // inside the store is ignored (src/brandMatcher.js brandNameFromPageData).
  // No brandId: it would claim both labels, the collision the fabletics and
  // yitty entries' empty hosts avoid. fabletics.com without www 301s here.
  'www.fabletics.com': {
    pageDataBrand: {
      scriptId: '__NEXT_DATA__',
      identifierPath: ['query', 'identifier'],
      pathPrefix: '/products/',
      recordsPath: ['props', 'initialProps', 'apolloState', 'data'],
      idField: 'membershipBrandId',
      names: { 2: 'YITTY' },
    },
  },

  // Phase 368: shapermint.com sells Shapermint Essentials, Shapermint,
  // Truekind, Bali, Wacoal and Curveez on one host (its bras collection, read
  // 2026-09-27: Truekind 24, Wacoal 11, Bali 10, Shapermint Essentials 9,
  // Shapermint 2, Curveez 1), and its JSON-LD names every product the store,
  // "Shapermint", Bali's and Wacoal's included. The product's own label is its
  // Next.js page data's `props.pageProps.product.vendor`, for the product whose
  // slug the address names (src/brandMatcher.js brandNameFromPageData). No
  // brandId and no host claim: either would give Bali's bras Shapermint's
  // letters. www.shapermint.com and store.shapermint.com 301 here.
  'shapermint.com': {
    pageDataBrand: {
      scriptId: '__NEXT_DATA__',
      identifierPath: ['props', 'pageProps', 'product', 'slug'],
      pathPrefix: '/products/',
      namePath: ['props', 'pageProps', 'product', 'vendor'],
    },
  },

  // Phase 312: Bluebella. Read live 2026-09-21 on www.bluebella.us. No brandId:
  // bluebella's own hosts list already matches both of these.
  //
  //   sizeOptionSelectors   its size options are <div>s, not buttons, in
  //     rows of their own (class "back", "cup", or "none-bra" for letter
  //     sizes), so content.js's harvest never saw one. Scoped to the product's
  //     own form: a set page's pieces grow their own rows when clicked.
  //   soldOutOptionClasses  a sold-out size is marked `out-of-stock`, which the
  //     shared pattern does not read. A letter-size row marks it at load, and
  //     it matched the store's own variant list exactly on the Sorento thong
  //     (six of seven sizes sold out). The band/cup rows mark nothing until a
  //     band is clicked.
  //   stockPairsRequired  so those two rows are never read as every band with
  //     every cup in stock. They also print DD/E and DDD/F, which the split
  //     reader drops without a word, leaving A, B, C, D, G.
  //   bandCupStockDeferred  and band/cup stock is not checked at all, and the
  //     popup says why. Bluebella's list names every combination and is right
  //     (40 of 40 on the Marseille bra, never-made sizes included), but its
  //     bands sit about 4 inches above this project's (Phase 181: its 32 is a
  //     28 inch under bust), so its stock for the size shown would be stock for
  //     a different fit. It waits for the owner's decision on that offset.
  //     PHASE 364: decided, and removed. Dan's rule (a brand's labels are
  //     ordinary unless real-fit evidence says otherwise) and Bluebella's reviews,
  //     (a) (262 fit ratings, 88.5% true to size), settle the offset: none. Its
  //     cup letters are declared (brands.json bluebella.cup_ladder, dual_label),
  //     so its DD/E and DDD/F read, and its band/cup stock is checked.
  //   variantFeedStockPairs  PHASE 364: from that list, its /products/<handle>.js,
  //     which Phase 312 read right and left undeclared only for the offset.
  //     Lifting the deferral alone left the rows with no pairs to take, so the
  //     popup still claimed nothing (found live on the Marseille bra).
  //   productSetPieces  its 207 "Set" listings have no cart form and no size of
  //     their own; each piece is listed with a link to its own page, and
  //     `window.sizeGuides` gives each piece's guide ("bra" for band/cup). The
  //     gate still refuses a set; the popup names the piece to open instead.
  'www.bluebella.us': {
    sizeOptionSelectors: ['form.main-product .product-form__sizes--option'],
    soldOutOptionClasses: ['out-of-stock'],
    stockPairsRequired: true,
    variantFeedStockPairs: true,
    productSetPieces: { piece: '.product-set-form__set-product', name: '.product-set-form__product--details > p', link: 'a.product-set-form__product-link', guideMap: 'sizeGuides' },
  },
  'bluebella.us': {
    sizeOptionSelectors: ['form.main-product .product-form__sizes--option'],
    soldOutOptionClasses: ['out-of-stock'],
    stockPairsRequired: true,
    variantFeedStockPairs: true,
    productSetPieces: { piece: '.product-set-form__set-product', name: '.product-set-form__product--details > p', link: 'a.product-set-form__product-link', guideMap: 'sizeGuides' },
  },

  // Phase 355: Nike. Read live 2026-09-23 on www.nike.com. No brandId: nike's
  // own hosts list already matches both of these.
  //
  //   sizeOptionSelectors  each size is an <input> and <label> in a <div> of
  //     its own (data-testid "pdp-grid-selector-item"), so no two options
  //     share a parent and content.js's harvest found no selector on any
  //     Nike listing, plain letter sizes included. Scoped to the product's own
  //     size grid: the page carries other grids of the same class (47 grid
  //     items on the Rival page, 32 of them sizes). A sold-out size's <div> is
  //     classed "disabled" and its label struck through, both of which the
  //     shared sold-out test already reads: on the Rival, Alate Minimalist and
  //     Alate High Support pages the marks matched the page's own product data
  //     size for size (10, 8 and 27 in stock).
  'www.nike.com': {
    sizeOptionSelectors: ['[data-testid="pdp-grid-selector-grid"] > [data-testid="pdp-grid-selector-item"]'],
  },
  'nike.com': {
    sizeOptionSelectors: ['[data-testid="pdp-grid-selector-grid"] > [data-testid="pdp-grid-selector-item"]'],
  },

  // Phase 358: Brooks. Read live 2026-09-23 on the sale Underwire Sports Bra
  // (350078, Black) and the Convertible 2.0 (350089). No brandId: brooks's own
  // hosts list already matches both of these.
  //
  //   soldOutOptionInnerClasses  each size is an <li> holding one <button>, and
  //     the sold-out mark, m-buy-box-grid__btn--sold-out, is on the button. The
  //     harvest groups by parent, so the <li> row is the one read, and an
  //     <li>'s own class says nothing: every band and cup read in stock. On
  //     the Underwire that told a 34"/41" shopper 34DD was in stock and named
  //     E, F, G and FF as in stock, where the store has one size, 34D (Phase
  //     356). Amazon's Phase 240 key, for the same shape.
  //   stockPairsRequired  the marks, once read, still cannot state which
  //     combinations exist. The Underwire marks band 40 in stock with nothing
  //     orderable at 40, so 40D would read in stock; the Convertible marks
  //     every band and cup in stock and 32F is not.
  //   variantFeedStockPairs, bandVariationStockPairs  the pairs come from the
  //     store's own answer to choosing each band: the request in each band
  //     button's data-url, whose cup values are `selectable` exactly where the
  //     size is orderable in the colour on screen (content.js
  //     readBandVariationStockForPage(), src/shopifyVariantFeed.js
  //     readBandVariationStock()). If that answer does not arrive, nothing is
  //     claimed about stock.
  //     Phase 360: `cupButtons`, the cup buttons' own requests, asked instead
  //     where the page prints fewer cups this project reads than bands (3 or
  //     4 against 5 to 7): fewer requests, chosen by the page, never by her
  //     size, so Brooks cannot infer it from them (the owner's decision).
  'www.brooksrunning.com': {
    soldOutOptionInnerClasses: ['m-buy-box-grid__btn--sold-out'],
    stockPairsRequired: true,
    variantFeedStockPairs: true,
    bandVariationStockPairs: { bandButtons: 'button[data-attr="bandSize"][data-url]', cupButtons: 'button[data-attr="cupSize"][data-url]', bandAttribute: 'bandSize', cupAttribute: 'cupSize' },
  },
  'brooksrunning.com': {
    soldOutOptionInnerClasses: ['m-buy-box-grid__btn--sold-out'],
    stockPairsRequired: true,
    variantFeedStockPairs: true,
    bandVariationStockPairs: { bandButtons: 'button[data-attr="bandSize"][data-url]', cupButtons: 'button[data-attr="cupSize"][data-url]', bandAttribute: 'bandSize', cupAttribute: 'cupSize' },
  },

  // Phase 358: CUUP's wireless bras. Read live 2026-09-23 on The Wireless
  // Plunge - Mesh (1088077). No brandId: cuup's own hosts list already matches
  // both of these.
  //
  //   excludeSizeControlsWithin  the page shows Band (30 to 42) and Cup (A to
  //     G) rows, and they are CUUP's own size finder: choosing 32 and F prints
  //     "Your Size: SF-G". What the listing sells is 18 letter sizes crossed
  //     with a cup group. The split reader took the finder for the listing's
  //     own sizes, so a 32"/38" shopper was told "32F, This size is in stock"
  //     (CUUP's F, this project's 32DDD) on a listing that sells no 32F
  //     (Phase 355). Evelyn & Bobbie's Phase 319 case. The rows are the same
  //     markup as a wired bra's real band and cup options, so they are set
  //     aside only on a page carrying the finder's "Your Size" line,
  //     #size-selector-variant, which the wired bras do not.
  //   listingSizeLabelsJson  where the product's own JSON names what it sells
  //     (content.js readDeclaredListingSizeLabels()): only when that JSON says
  //     isSizeSelectorPDP, the same finder.
  //   listingLetterSizeLabels  and those 18 sizes are letter sizes, so the
  //     listing takes the letter-size path. CUUP's table for them is recorded
  //     and not wired (brands.json cuup, `_wireless_alpha_chart_observed_not_for_wiring`),
  //     so that path answers Limited Data with no stock line.
  //   listedSizesJson  Phase 364: the same JSON maps every band and cup to the
  //     size it sells ("4483324|32|C" to SA-C, "This size fits 32C / 34A /
  //     34B"), with that size's stock (availabilityStatus), per colour: CUUP's
  //     own cup-group table, read 2026-09-26 on The Wireless Plunge - Mesh and
  //     equal cell for cell to the one brands.json records. content.js
  //     readListedSizesJsonForPage() gives the letter grid from it, so her
  //     size is answered by the size it lists her in (popup.js, Phase 364,
  //     Part 3's listed sizes) with its stock, and not Limited Data with none.
  //
  // Phase 360: CUUP's wired bras. Read live 2026-09-26 on The Plunge - Mesh
  // (1088069).
  //
  //   stockPairsRequired  the rows mark no sold-out size
  //     (`data-has-orderable-variant` is a static "false" on every option), so
  //     they read every band with every cup in stock: 34B, 36B, 40A and more
  //     read "in stock" in Taupe, where CUUP sells none of them (Phase 358).
  //   variantFeedStockPairs, listingStockPairsJson  the pairs come from the
  //     page's own product JSON, `mapping.allAttributesKeyData`, keyed
  //     "colour|band|cup" for every orderable size (content.js
  //     readListingStockPairsJsonForPage(), src/shopifyVariantFeed.js
  //     readKeyedVariantStock()). In Taupe it named 62 of the 88 combinations,
  //     exactly the 62 CUUP's own per-band answer called selectable. The JSON
  //     keeps the colour the page loaded with, so the colour is the selected
  //     swatch's. Not on the wireless pages, whose JSON says isSizeSelectorPDP
  //     and whose rows are set aside above.
  'www.shopcuup.com': {
    excludeSizeControlsWithin: ['body:has(#size-selector-variant) [data-attr="braBandSize"]', 'body:has(#size-selector-variant) [data-attr="braCupSize"]'],
    listingSizeLabelsJson: { selector: 'input[name="optimizedBase"]', onlyWhen: 'isSizeSelectorPDP', records: 'sizeSelectorAllAttributesKeyData', field: 'size' },
    stockPairsRequired: true,
    variantFeedStockPairs: true,
    listingStockPairsJson: { selector: 'input[name="optimizedBase"]', unlessTrue: 'isSizeSelectorPDP', records: ['mapping', 'allAttributesKeyData'], colours: ['mapping', 'colorMapping'], colourButton: '[data-attr="color"] button.selected[data-attr-value]' },
    listingLetterSizeLabels: ['XSA-C', 'XSD-E', 'XSF-G', 'SA-C', 'SD-E', 'SF-G', 'MA-C', 'MD-E', 'MF-G', 'LA-C', 'LD-E', 'LF-G', 'XLA-C', 'XLD-E', 'XLF-G', '1XA-C', '1XD-E', '1XF-G'],
    listedSizesJson: { selector: 'input[name="optimizedBase"]', onlyWhen: 'isSizeSelectorPDP', records: ['sizeSelectorAllAttributesKeyData'], colours: ['mapping', 'colorMapping'], colourButton: '[data-attr="color"] button.selected[data-attr-value]', fields: { size: 'size', band: 'braBandSize', cup: 'braCupSize', stock: 'availabilityStatus', inStock: 'IN_STOCK' } },
  },
  'shopcuup.com': {
    excludeSizeControlsWithin: ['body:has(#size-selector-variant) [data-attr="braBandSize"]', 'body:has(#size-selector-variant) [data-attr="braCupSize"]'],
    listingSizeLabelsJson: { selector: 'input[name="optimizedBase"]', onlyWhen: 'isSizeSelectorPDP', records: 'sizeSelectorAllAttributesKeyData', field: 'size' },
    stockPairsRequired: true,
    variantFeedStockPairs: true,
    listingStockPairsJson: { selector: 'input[name="optimizedBase"]', unlessTrue: 'isSizeSelectorPDP', records: ['mapping', 'allAttributesKeyData'], colours: ['mapping', 'colorMapping'], colourButton: '[data-attr="color"] button.selected[data-attr-value]' },
    listingLetterSizeLabels: ['XSA-C', 'XSD-E', 'XSF-G', 'SA-C', 'SD-E', 'SF-G', 'MA-C', 'MD-E', 'MF-G', 'LA-C', 'LD-E', 'LF-G', 'XLA-C', 'XLD-E', 'XLF-G', '1XA-C', '1XD-E', '1XF-G'],
    listedSizesJson: { selector: 'input[name="optimizedBase"]', onlyWhen: 'isSizeSelectorPDP', records: ['sizeSelectorAllAttributesKeyData'], colours: ['mapping', 'colorMapping'], colourButton: '[data-attr="color"] button.selected[data-attr-value]', fields: { size: 'size', band: 'braBandSize', cup: 'braCupSize', stock: 'availabilityStatus', inStock: 'IN_STOCK' } },
  },

  // Phase 319: three stores whose bras sold in letter sizes were answered a
  // band/cup size. Read live 2026-09-21. No brandId: each brand's own hosts
  // list already matches these.
  //
  //   excludeSizeControlsWithin  (Evelyn & Bobbie) its product form carries
  //     the brand's own size finder, two <select>s of Band (26 to 36) and Cup
  //     (A to K) that convert a bra size into Evelyn & Bobbie's letters. The
  //     split band and cup reader took them for the listing's own sizes, so a
  //     Starlette Plunge Bra sold XS to 3XL was read as a band/cup grid and
  //     answered 32D. The same finder sits in two modals. Phase 242's
  //     ThirdLove calculator is the same case.
  //   listingLetterSizeLabels  letter sizes with a cup depth after them, as
  //     each store's own variants print them (products.json, read the same
  //     day), so a listing sold only in these is letter-sized. Read by
  //     readListingSizeScope() alone, beside the brand's own size_label_aliases;
  //     nothing else reads them. Knix: its alpha ladder with + and ++
  //     (brands.json knix, sizing_systems). Evelyn & Bobbie: The Busty Bra, sold
  //     S+, M+ and L+. Momcozy: its Elastic pumping bra's "M plus" and "2XL
  //     plus", whose meaning the store does not state; they are read only as
  //     letter sizes, not as any particular size.
  'www.evelynbobbie.com': {
    excludeSizeControlsWithin: ['.eb-size-finder', '.eb-size-quiz', '.retheme-modal__calculator'],
    listingLetterSizeLabels: ['S+', 'M+', 'L+'],
  },
  'evelynbobbie.com': {
    excludeSizeControlsWithin: ['.eb-size-finder', '.eb-size-quiz', '.retheme-modal__calculator'],
    listingLetterSizeLabels: ['S+', 'M+', 'L+'],
  },
  'www.knix.com': {
    listingLetterSizeLabels: ['XXS+', 'XXS++', 'XS+', 'XS++', 'S+', 'S++', 'M+', 'M++', 'L+', 'L++', 'XL+', 'XL++', 'XXL+', 'XXL++', 'XXXL+', 'XXXL++', 'XXXXL+', 'XXXXL++'],
  },
  'knix.com': {
    listingLetterSizeLabels: ['XXS+', 'XXS++', 'XS+', 'XS++', 'S+', 'S++', 'M+', 'M++', 'L+', 'L++', 'XL+', 'XL++', 'XXL+', 'XXL++', 'XXXL+', 'XXXL++', 'XXXXL+', 'XXXXL++'],
  },
  // Phase 437 (the live sweep, read live 2026-10-17): and its Seamless & Wireless
  // All-Day Bra's "S Plus" to "3XL Plus" beside S to 3XL, read the same way, so
  // a listing sold in nothing else is letter-sized (it was shown her band and
  // cup size, "32DDD", on a listing printing no band at all). Matched without
  // regard to case, so written as Phase 319 wrote its two.
  'momcozy.com': { listingLetterSizeLabels: ['M plus', '2XL plus', 'S plus', 'L plus', 'XL plus', '3XL plus'] },
  'www.momcozy.com': { listingLetterSizeLabels: ['M plus', '2XL plus', 'S plus', 'L plus', 'XL plus', '3XL plus'] },

  'www.victoriassecret.com': {
    chartContainerSelector: 'section.dialog-container, [class*="dialog-container"]',
    chartTableSelector: 'table',
    brandTabSelector: '[role="tab"][aria-label]',
    // Phase 21 Part 2 (real gap found by direct live inspection): this
    // site's chart lives behind a CLICK. Freshly loaded, a real VS
    // product page has ZERO <table> elements anywhere in the DOM
    // (verified live) — the modal's tables don't exist until its
    // trigger is pressed. content.js's chart harvesting was a passive
    // querySelector that never pressed anything, so this site's whole
    // Tier-2 path silently found nothing on every normal page load.
    //
    // It went unnoticed for so long precisely because the static
    // fallback it degraded into is Victoria's Secret's OWN chart (see
    // styleModifiers.json) — so VS specifically kept producing correct
    // numbers by coincidence, while every other retailer inherited
    // VS's sizing. That coincidence is what Part 2 unwinds.
    //
    // Selector live-verified this phase: [data-testid="SizeAndFit"],
    // a "Size Chart" button that really does open the modal (its click
    // handler fires and a dialog container is created).
    chartTriggerSelector: '[data-testid="SizeAndFit"]',
    // Phase 457 (the readers phase; Dan's answer 3 at the merge of Phase 456):
    // a page served "basic" (its clientProps block holds no product data, Dan's
    // Shop-tab page of 2026-10-22 and the frozen iPhone pages since Phase 413)
    // is re-read once at its own address, same origin, no cookies, and only
    // that page's clientProps block is kept (content.js
    // readServedPageDataForPage(), retailerAdapters/victoriasSecret.js
    // readSizeList()).
    servedPageDataWhenStale: { script: 'clientProps', when: 'no product data' },
  },

  // Phase 350: Next's US store relabels every brand's cup letters into US
  // letters, which are this project's. Read 2026-09-22, one style on both of
  // Next's stores: Pour Moi's Viva Luxe Side Support Bra (su752704) prints
  // DD E F FF G GG H HH J on next.co.uk and DD DDD G H I J K L M on next.us,
  // and Phase 272 found the same relabelling on Seraphine's two band/cup
  // styles. Pour Moi's other band/cup listings read on next.us (two bras, a
  // basque and a body) and one Panache bra print the same US letters. The brand is identified there by name ("Pour Moi" in the
  // listing's JSON-LD), and pour_moi's cup_display, which is right for its own
  // UK store and for next.co.uk, was read over the US labels: the page's 32G
  // became our 32I, and the real popup showed a shopper at our 32I "32G",
  // "This size is in stock", which on next.us is two cups smaller. Pour Moi is
  // the only brand with a cup_display that next.us sells (all sixteen were
  // looked up). next.co.uk is NOT declared: it prints Pour Moi and Curvy Kate
  // in UK letters, which their own vocabularies already read.
  // src/cupDisplay.js entryForHostCupLetters() reads this key.
  // Phase 456 (Dan's batch 2): and its sizes and stock, from the page's JSON-LD
  // (src/retailerProductData.js readNextSizeOptions()).
  // Phase 470 (Dan's batch 8): `printsEForDD`, a style printing E beside DDD with no DD reads E as
  // DD (src/cupLetterSequence.js readListingCupLettering()). On st722970/992961 E sits between D
  // and DDD on all six bands, 13 other saved styles print DD in that place and none prints both,
  // and next's size guide has the row UK DD, EU E, US DD.
  'www.next.us': {
    printsThisProjectsCupLetters: true,
    printsEForDD: true,
    retailerProductData: 'next',
  },
  'next.us': {
    printsThisProjectsCupLetters: true,
    printsEForDD: true,
    retailerProductData: 'next',
  },

  // Phase 364: JCPenney prints Glamorise's F as DDD, one for one. Read
  // 2026-09-26: its Magic Lift Posture Back 1265 lists 36 B, C, D, DD, DDD, G,
  // H, I, J, K where glamorise.com sells the same style in B, C, D, DD, F, G,
  // H, I, J, K, and its MagicLift Original 1000 (the benchmark's
  // jcpenney-ppr5008478004) lists DDD and no F. Declaring glamorise's
  // cup_display (brands.json, Phase 364) would otherwise show a shopper at our
  // DDD "36F" on a page selling "36 DDD". Every one of the benchmark's 23
  // JCPenney listings prints US letters only (no E, F, FF anywhere), Elila's
  // included. Glamorise is the only brand with a cup_display the benchmark
  // finds sold there; this is recorded as evidence from that one brand, the
  // way next.us rests on Pour Moi and Seraphine.
  'www.jcpenney.com': {
    printsThisProjectsCupLetters: true,
  },

  // Phase 364, Part 5: Target. Its band and cup chips are two rows that cannot
  // say which combinations exist, so read as independent they claimed sizes
  // the listing does not make: 40DDD "in stock" on an Auden bra made at band 40
  // only in C and D (Phase 359's benchmark, target-53897836). Its page data
  // (__NEXT_DATA__) carries the whole variation tree, Color then "Band Size"
  // then "Cup Size", each leaf a child item: the tree the benchmark's own truth
  // reader reads. content.js readMadePairsJsonForPage() keeps only the
  // combinations it names, for the colour on screen (the leaf whose item number
  // is the page's own, in its URL). Stock is still the chips' own marks.
  // Phase 366, Part 6: Target's split band and cup chips mark a chip "Out of
  // Stock" for the combination with the chip selected in the other row
  // ("Cup Size, DDD  - Out of Stock" with "Band Size, 34, selected": 34DDD,
  // not every DDD), and its band row can carry whole sizes ("Band Size, 40G  -
  // Out of Stock"). Read as pairs (src/sizeDataExtractor.js
  // selectSplitBandCupSelectorGrid(), splitMarksNameThePair).
  // Phase 373, Part 4.3: and each chip's item's stock as the page's own stock
  // answer gives it (`pageChildStock`, read by content.js readPageChildStock()
  // from what src/pageChildStock.js copies off the page's own request). Target
  // marks only an item it flags sold out, so a Target Plus size out of stock
  // for shipping kept a plain chip (Avidlove's white XL, target-1010249470).
  // Phase 417: the brand, from the page's own "Shop all <brand>" link
  // (a[data-test="shopAllBrandLink"], to /b/<brand>/), on all 30 of the
  // benchmark's Target pages; Target serves no JSON-LD and its spec list has
  // no Brand row, so ThirdLove's own listings there ("Sold & shipped by
  // Thirdlove"), Bali's, Natori's and the others were read as nobody's.
  // brandMatcher.js unwrapBrandLabel() takes "Shop all" off. Target's
  // adapter's own fragment paths (Auden, Vanity Fair, Playtex) still decide
  // first.
  // Phase 436: `cupRowFollowsBand`, here and on ThirdLove and SKIMS: the cup
  // row is rewritten to the selected band's cups (Phase 380 read Target's 36 as
  // B to DD and 34 as A to D; Phase 333 read SKIMS's band 30 as A to D and
  // ThirdLove's band 44 as D and DD), so a cup missing from it may still be made
  // in her band and is never read as not made (sizeAvailability.js rowsLeaveOut()).
  // Phase 444: `chosenItemParam`, the item on screen after a colour or size is
  // chosen in place (?preselect=<item>; the path keeps the first item's).
  // Phase 450: `partnerSellerSelector`, a partner's listing (Target Plus,
  // "Sold & shipped by ..."), whose unmarked size chips state no stock until the
  // page's own stock answer arrives (content.js unmarkedChipsStateNothing()).
  'www.target.com': {
    madePairsJson: { selector: 'script#__NEXT_DATA__', key: 'variation_hierarchy', pageIdPattern: 'A-(\\d+)', chosenItemParam: 'preselect' },
    splitMarksNameThePair: true,
    cupRowFollowsBand: true,
    pageChildStock: { nodeId: 'measured-page-child-stock' },
    partnerSellerSelector: '[data-test="targetPlusExtraInfoSection"]',
    brandNameSelectors: ['a[data-test="shopAllBrandLink"]'],
  },
  'target.com': {
    madePairsJson: { selector: 'script#__NEXT_DATA__', key: 'variation_hierarchy', pageIdPattern: 'A-(\\d+)', chosenItemParam: 'preselect' },
    splitMarksNameThePair: true,
    cupRowFollowsBand: true,
    pageChildStock: { nodeId: 'measured-page-child-stock' },
    partnerSellerSelector: '[data-test="targetPlusExtraInfoSection"]',
    brandNameSelectors: ['a[data-test="shopAllBrandLink"]'],
  },
  // Phase 429 (Dan's iPhone, 2026-10-12, the app's Shop tab): an FP Movement
  // bra on freepeople.com ("Don't Let Go Halter Sports Bra", "Shop All FP
  // Movement" on its page) answered "Brand sizing not yet confirmed": the page
  // wasn't matched to FP Movement, whose only signal there was the JSON-LD
  // brand. The product's own information names its label in a link to the
  // label's shop ("Shop All FP Movement", to /brands/fp-movement/), drawn with
  // the product on every page of the product, however it was reached;
  // brandMatcher.js unwrapBrandLabel() takes "Shop All" off. A Free People
  // product carries no such link. No host is claimed for either label
  // (fp_movement's _hosts_note).
  'www.freepeople.com': {
    brandNameSelectors: ['.c-pwa-product-info-partner a.c-pwa-product-partner-url__link'],
  },
  'jcpenney.com': {
    printsThisProjectsCupLetters: true,
  },

  // Phase 365: Walmart, Macy's and Nordstrom. Each page names its size options,
  // with their stock, in its own product data, and prints none the generic
  // harvest reads (Phase 359's benchmark: no size read on any of 83 listings).
  // content.js readRetailerSizeOptionsForPage() reads the data through
  // src/retailerProductData.js, whose header says what each retailer's is and
  // when it is refused. Only the hosts the product pages are served from:
  // walmart.com, macys.com and nordstrom.com without www redirect to these.
  'www.walmart.com': {
    retailerProductData: 'walmart',
  },
  'www.macys.com': {
    retailerProductData: 'macys',
    // Phase 380, Stage 4, item 3 (Dan's decision at the merge of 377-379): where
    // Macy's own product data is missing, its band and cup tiles are read, and
    // a tile greyed because a cup is selected is sold out only with that cup,
    // not as a band: macys-430718's band-32 tile, greyed with cup C selected, is
    // 32C sold out, not band 32 (her own 32DDD is in stock by Macy's data).
    // Target's rule for its chips (selectSplitBandCupSelectorGrid()).
    splitMarksNameThePair: true,
    // Phase 414 (rule C): the store's own fit tip, a "Fit Tip:" sentence in the
    // listing's features list (macys-2901607, Natori: "Fit Tip: Go up a size
    // for full tissue containment."). A line on the card only, never a size
    // change (content.js readStoreFitNote()).
    storeFitField: { kind: 'fitTip', within: 'li > span[data-testid="other-type"]', store: "Macy's" },
  },
  'www.nordstrom.com': {
    retailerProductData: 'nordstrom',
    // Phase 466 (Dan's batch 7, 2026-10-27): reached from its own search, its phone
    // page now draws band and cup as two rows of radios named for the address's
    // product ("sizeDimension1-3865966", "sizeDimension2-3865966"), and a row of
    // size types ("sizeType-8295030", Regular and Plus) on some bras (content.js
    // readSizeSelectorCandidates()). The cup marks are the selected band's: Pure
    // Luxe crosses B to DD with band 36 checked and only DD with band 32 (463.1).
    drawnSizeRows: { band: 'sizeDimension1', cup: 'sizeDimension2', sizeType: 'sizeType' },
    splitMarksNameThePair: true,
    // Phase 414 (rule C): the "Size info" list in the product details, the
    // store's own words ("Cup runs small; order one cup size up.", "Our fit
    // experts say this runs small"). Never the review summary beside the size
    // picker ("Customers say the fit runs true to size") or the reviews' fit
    // bar, which this never reads.
    storeFitField: { kind: 'headingList', heading: 'Size info', store: 'Nordstrom' },
  },
  // Phase 480 (Dan's brief, the off-price stores, 2026-11-11): Nordstrom Rack, Nordstrom's own off-price
  // store, on Nordstrom's front end. Read live 2026-11-11: its product pages carry the same inline
  // window.__INITIAL_CONFIG__ (productDisplay.productDisplaysById.entities[<id>], per colour every item's
  // size and its SKU's availability, the brand as labelDisplayName) at the same /s/<name>/<id> addresses
  // (Natori's Pure Luxe is 3865966 at both stores). So Nordstrom's reader, unchanged. The brand comes from the
  // listing's own data, never from the store: the Rack sells 47 brands' bras (381 listings read).
  'www.nordstromrack.com': {
    retailerProductData: 'nordstrom',
    // Its colour radios are named for the product ("color-product-page-3865966"), where Nordstrom's are "color".
    colourRadiosNamedForProduct: true,
    drawnSizeRows: { band: 'sizeDimension1', cup: 'sizeDimension2', sizeType: 'sizeType' },
    splitMarksNameThePair: true,
    storeFitField: { kind: 'headingList', heading: 'Size info', store: 'Nordstrom Rack' },
  },
  // Phase 480 (Dan's brief, the off-price stores): TJ Maxx and Marshalls, TJX's one platform. Each product
  // page names its SKUs, each with its quantity, in its own inline TJXdata.productData, and draws only the
  // sizes still sold (src/retailerProductData.js readTjxSizeOptions()). The brand is the page's own
  // h1.product-brand ("WACOAL", "B. TEMPT'D BY WACOAL"): read from the listing, never assumed from the store,
  // which sells dozens of brands. Where a store's listings hide the brand ("reveal designer"), the product's
  // own page still prints it there (TJ Maxx's New Balance sports bra, 1001225346, read live). The page's h1 is the
  // brand, so the product's name is its h2.product-title ("Full Figure Perfect Primer Underwire Bra").
  // `listsOnlySizesLeft`: these stores list and draw only the sizes still sold (a sold-out size is neither
  // listed nor drawn), so a size missing from the list is never read as one the bra isn't made in
  // (decideAnswer.js gridSaysNotMade()). Sierra lists its sizes the same way.
  'tjmaxx.tjx.com': {
    listsOnlySizesLeft: true,
    retailerProductData: 'tjx',
    brandNameSelectors: ['h1.product-brand'],
    productNameSelector: 'h2.product-title',
  },
  'www.marshalls.com': {
    listsOnlySizesLeft: true,
    retailerProductData: 'tjx',
    brandNameSelectors: ['h1.product-brand'],
    productNameSelector: 'h2.product-title',
  },
  // Their phone sites (a phone is sent to m.tjmaxx.tjx.com/m/jump/product/... and m.marshalls.com/us/m/jump/product/...,
  // read live 2026-11-11 as an iPhone): the same TJXdata.productData and colour swatches; the brand is h1.brand-name.
  'm.tjmaxx.tjx.com': {
    listsOnlySizesLeft: true,
    retailerProductData: 'tjx',
    brandNameSelectors: ['h1.brand-name'],
    productNameSelector: 'h2.product-title',
  },
  'm.marshalls.com': {
    listsOnlySizesLeft: true,
    retailerProductData: 'tjx',
    brandNameSelectors: ['h1.brand-name'],
    productNameSelector: 'h2.product-title',
  },
  // Phase 480: Sierra, TJX's outdoor and activewear store (mostly sports bras: 45 of its 56 bras, read live
  // 2026-11-11). Each product page names its SKUs in its own `new TAFFY([...])` list (src/retailerProductData.js
  // readSierraSizeOptions()); the brand is the link that opens its title (h1.productTitle, "Brooks" to
  // /brooks~b~2275/).
  'www.sierra.com': {
    listsOnlySizesLeft: true,
    retailerProductData: 'sierra',
    brandNameSelectors: ['h1.productTitle > a[href*="~b~"]'],
    // Phase 490 (Dan's answer, 2026-11-13): Sierra draws a colour picked in place (no load, the address stays) by
    // setting this select, whose name the page fingerprint's colour test doesn't know; named here, a pick is a
    // change and the open card reads that colour's sizes and stock (content.js pageOptionsFingerprint()).
    colourSelectIds: ['selectedProperty1'],
  },
  // Phase 368: Boux Avenue's own store, the only place the brand sells. Its
  // bra pages print band and cup as two rows of buttons with no stock the
  // harvest reads; each band button names the cups in stock, and the "Size out
  // of stock?" control the sold-out sizes (src/retailerProductData.js
  // readBouxAvenueSizeOptions()). bouxavenue.com and www.bouxavenue.co.uk
  // redirect here, and every market (/us/, /au/, /ie/, the UK default) is this
  // one host.
  'www.bouxavenue.com': {
    retailerProductData: 'bouxavenue',
  },
  // Phase 368: Aubade's own store. Its size choice is a dropdown that renders
  // nothing until opened, so the harvest read no size on any Aubade page; the
  // product's own dropdown is read whether open or not (src/retailerProductData.js
  // readAubadeSizeOptions()). www.aubade.com 301s here.
  'aubade.com': {
    retailerProductData: 'aubade',
  },
  // Phase 370: Sweaty Betty's own store. Its bra pages print sizes as buttons
  // the harvest read none of (band/cup or letters), and its band/cup bras
  // choose band and cup apart; the page's own data names every made size of
  // the colour on screen with its stock (src/retailerProductData.js
  // readSweatyBettySizeOptions()). sweatybetty.com and .co.uk 301 here; the
  // US, UK and EU stores are paths of this one host.
  'www.sweatybetty.com': {
    retailerProductData: 'sweatybetty',
  },
  // Phase 370: Marie Jo's own store. Its size tiles are drawn by scripts after
  // load; the page's own data names every SKU of the colour on screen with its
  // US size and stock (src/retailerProductData.js readMarieJoSizeOptions()).
  'www.mariejo.com': {
    retailerProductData: 'mariejo',
    // Phase 440: a colour reached in-site keeps the first colour's
    // __NEXT_DATA__; the page served at the address carries its own
    // (content.js readServedPageDataForPage()).
    servedPageDataWhenStale: { script: '__NEXT_DATA__' },
  },
  // Phase 375: Halara's own US store (brands.json halara claims the host). Read
  // live 2026-09-28: its size tiles print the letter with its US dress size
  // ("XS(2/4)"), which no reader reads, so no stock was read. The page's JSON-LD
  // ProductGroup carries every colour's sizes with their availability, on both
  // of its front ends, and the colour on screen is the name beside "Color"
  // (src/retailerProductData.js readHalaraSizeOptions()).
  'www.halara.com': {
    retailerProductData: 'halara',
  },
  // Phase 368: Beyond Yoga's own store. Read live 2026-09-27 on the glowzone
  // Medium Impact Bra: each size is an <input> and <label> in a <div> of its
  // own (product-swatch__group), so no two options shared a parent and the
  // harvest read no size. Scoped to the Size fieldset. A sold-out size's label
  // is classed sold-out-variant, which matched the store's own feed (XXS and
  // XXL sold out, the rest in stock). beyondyoga.com is its only host.
  'beyondyoga.com': {
    sizeOptionSelectors: ['fieldset.product-swatch__fieldset:has(input[name^="swatch-Size"]) .product-swatch__group'],
    soldOutOptionInnerClasses: ['sold-out-variant'],
  },
  // Phase 372: Medela's own store (Medela LLC, nopCommerce; brands.json medela
  // claims the host). Read live 2026-09-27: every bra page's size is a <select>
  // named product_attribute_<n>, first option "Please select", beside a <dt>
  // "Sizes", with the colour in another beside "Color"; its options print
  // Small to Extra Extra Large and no stock (the store sets stock by AJAX after
  // a size is chosen). content.js readDeclaredListingSizeSelect() reads the
  // labels for the listing's size scope only, so its letter sizes are answered
  // from Medela's chart and no stock is claimed. breastfeedingsupply.com
  // redirects to /en/ on this host; there is no www host.
  'breastfeedingsupply.com': {
    listingSizeLabelsSelect: { selector: 'dd[id^="product_attribute_input_"] > select[name^="product_attribute_"]', fieldLabel: '^sizes?$', placeholderValue: '0' },
  },
  // Phase 372: ASICS's own US store (www.asics.com/us/en-us, Salesforce
  // Composable Storefront). Read live 2026-09-27 on the ROAD COMBINATION BRA
  // (30B-40D) and ROAD COMPRESSION BRA (XS-2XL): each size is a
  // <button data-test="size-button"> in a <div> of its own inside the grid
  // [data-test="pdp-size-selector-grid"], so no two options shared a parent and
  // the harvest read no size ("Availability not tracked" on every page). A
  // sold-out size's button carries data-instock="false" and the class
  // td_line-through (with c_foreground.disabled and bg-c_background.disabled),
  // none of which an in-stock button carries; read on 20 buttons, 4 sold out.
  // No brandId: the host serves every ASICS market (brands.json asics).
  'www.asics.com': {
    sizeOptionSelectors: ['[data-test="pdp-size-selector-grid"] div:has(> button[data-test="size-button"])'],
    soldOutOptionInnerClasses: ['td_line-through'],
  },
  // Phase 374: Ingrid & Isabel's own store (Shopify). Read live 2026-09-28 on
  // its five bras: each size is an <input> and <label> in a
  // <div class="variant-input"> of its own inside fieldset[data-handle="size"],
  // so no two options shared a parent and the harvest read no size ("its size
  // options hadn't loaded" on every page). A size sold out in the colour on
  // screen has its input and label classed `disabled` (set by the theme once
  // the page runs); on the Seamless Padded Racerback that was XS, as in the
  // store's own variant data. The host is not claimed (brands.json
  // ingrid_isabel): each page's JSON-LD names the brand.
  'www.ingridandisabel.com': {
    sizeOptionSelectors: ['fieldset[data-handle="size"] > .variant-input'],
    soldOutOptionInnerClasses: ['disabled'],
  },
  // Phase 374: Marlies Dekkers' own store, one Shopify host for every market.
  // Its size grid prints each size twice in one option, so the harvest read
  // none; src/retailerProductData.js readMarliesDekkersSizeOptions() reads the
  // printed label ("32DDD/E" on /en-us) and the radio's data-available.
  // Continental labels ("70E", its other markets, and band 65 on /en-us) read
  // no band here, as before.
  'www.marliesdekkers.com': {
    retailerProductData: 'marliesdekkers',
  },
  // Phase 366, Part 3: Cacique's only store. The host is NOT Cacique's (Phase
  // 124: it sells Lane Bryant's clothing, LIVI Active and other brands, and
  // cacique.lanebryant.com is a path on it), so no brandId here. A page is
  // Cacique's where its own breadcrumb links under the Cacique bra category,
  // read live 2026-09-27: Home > Cacique Intimates > Bras
  // (/cacique-intimates/bras). src/brandMatcher.js brandFromBreadcrumbPaths().
  // Phase 436 (Dan's iPhone, 2026-10-14): and its sold-out mark, as Torrid's
  // (Phase 157): a crossed-out band or cup is class `unselectable` on the button
  // (its label span "unselectable disabled"), which no generic signal reads. Read
  // on the frozen Cacique "Unlined Full Coverage No-Wire Bra With Lace" in Black
  // (p436-lanebryant-2-*): every band but 46 and every cup but C so marked. The
  // two rows still state no combination, so no stock is claimed from them
  // (sizeAvailability.js splitRowsWithoutPairs()).
  // Phase 463 (Dan's batch 4, build 100's Shop tab, 2026-10-25): with a band
  // selected (class `selected` on its button), the cup row is crossed for that
  // band only: Cotton Scoop crosses B C D F G H I at 36 and only I at 42; with
  // nothing selected, a cup crossed is crossed at every band. So a mark names the
  // pair with the chip selected in the other row, as Target's and Macy's do
  // (`splitMarksNameThePair`): a crossed cup is the selected band's size sold
  // out, an open one that size in stock, and nothing about another band.
  'www.lanebryant.com': {
    soldOutOptionClasses: ['unselectable'],
    splitMarksNameThePair: true,
    selectedOptionClasses: ['selected'],
    brandFromBreadcrumb: {
      brandId: 'cacique_lane_bryant',
      selector: 'ol.breadcrumb li.breadcrumb-item a[href]',
      pathPrefixes: ['/cacique-intimates/bras'],
    },
  },
  // Phase 426 (Phase 424's question 5, Dan's answer: before the release): the
  // Cotton On Group's store, which sells Cotton On Body beside Cotton On Women,
  // Rubi, Cotton On Men and Kids on one host, every country as a path (Phase
  // 225: brands.json cotton_on_body._hosts_note, so no brandId and no hosts
  // claim). Its breadcrumb names the department ("Women > Lingerie"), not the
  // label; its page title does: "Women's Black Branded Cotton Cross Over
  // Bralette | Cotton On Body United States", read live 2026-10-12, where every
  // one of the 400 bra tiles on its US bra listing names the label "Body" in its
  // analytics. US paths only: the entry's sizes were read on the US store, and
  // its AU store prints AU bands (Phase 225). src/brandMatcher.js brandFromTitleText().
  // Phase 426 (Phase 423's maternity readers, Dan's answer at 424's merge:
  // before the release): Cake Maternity's own store (PrestaShop; brands.json
  // cake_maternity claims the host). Its letter bras sell their sizes through a
  // hidden <select class="select-attribute-size"> (id group_2) that the page
  // shows as a row of <div class="productsizebox productsizebox-size"> boxes,
  // "XS" to "4XL", read live 2026-10-12 on Popping Candy and Tiramisu. Neither is
  // a button, label or visible select, so no size was read. The boxes are the
  // listing's options, harvested as Bluebella's divs are (Phase 312).
  // The boxes carry no sold-out mark (each colour's swatch lists its own
  // unavailable sizes in data attributes, not read here), so no stock is claimed
  // from them: `sizeOptionsShowNoStock`. Each letter bra's own grid, "SIZE | E |
  // F | G ... K" by band, is a hidden table in the page, read as the listing's
  // chart (src/listingSizeChart.js), in Cake's US letters: its fitting room's
  // US/CA column prints DD/E and DDD/F in those positions, and G on are ours
  // (brands.json cake_maternity._cup_ladder_flagged_not_declared, Phase 181;
  // Phase 423's survey), so `pageChartCupLetters` reads its E as our DD and its
  // F as our DDD there. Its band/cup listings are read as before.
  'www.cakematernity.com': {
    sizeOptionSelectors: ['.productsizebox.productsizebox-size'],
    sizeOptionsShowNoStock: true,
    pageChartCupLetters: { E: 'DD', F: 'DDD' },
  },
  'cakematernity.com': {
    sizeOptionSelectors: ['.productsizebox.productsizebox-size'],
    sizeOptionsShowNoStock: true,
    pageChartCupLetters: { E: 'DD', F: 'DDD' },
  },
  // Phase 426 (the maternity readers): Hotmilk's own US store (Shopify; no brand
  // entry). Its FlexFit bras are sold one fit per listing, "S Regular" to "XXL
  // Regular" or "XS Busty" to "3XL Busty", with a fit button naming the
  // listing's cups ("Regular (A–DD Cup)") on some and none on others (My
  // Everyday Busty's reads "Busty"); every one's product title names them:
  // "Bamboo Nursing Bra A–DD | Caress FlexFit Black", "Wirefree Nursing Bra G–M
  // | My Everyday FlexFit Black" (read live 2026-10-12). Its US store prints US
  // letters (32DDD, 32G on its band/cup bras). `fitCupsInTitle`: the title's
  // range is the listing's cups where its fit button gives none.
  'www.hotmilklingerie.com': {
    fitCupsInTitle: true,
  },
  'hotmilklingerie.com': {
    fitCupsInTitle: true,
  },
  'cottonon.com': {
    brandFromTitle: { brandId: 'cotton_on_body', titleLabel: 'Cotton On Body', pathPrefixes: ['/US/'] },
  },
  'www.cottonon.com': {
    brandFromTitle: { brandId: 'cotton_on_body', titleLabel: 'Cotton On Body', pathPrefixes: ['/US/'] },
  },
  // Phase 427: Livy's own store (Shopify; brands.json livy claims the host).
  // Its JSON-LD carries no description; its words are the product header's
  // description and its "Details and care" block ("Underwired balcony bra",
  // the composition, the care). On a phone the block is an accordion the
  // generic walk reads; on a computer the same block is marked
  // hide-on-desktop and x-ignore, so its script never runs, it has no
  // aria-expanded, and the walk read nothing: Livy's balcony bra was a
  // balconette on its phone page and no style on its computer page (Phase 426's
  // 11 phone cards). Both blocks are in both pages' markup, so naming them gives
  // both pages the same words, and drops the delivery and returns text the
  // walk took on a phone.
  'www.li-vy.com': {
    descriptionSelectors: ['.product-header__description-v2', '.details-and-maintenance'],
  },
  'li-vy.com': {
    descriptionSelectors: ['.product-header__description-v2', '.details-and-maintenance'],
  },
  // Phase 377: SHEFIT's own store (Shopify; brands.json shefit claims the
  // host). Read live 2026-09-28: every bra page carries SHEFIT's two size
  // calculators beside the product, visible, each a pair of <select>s:
  // form#size-chart-form (#ribsize "Band" 28 to 50 and #cupsize "Cup" A to I)
  // and form#bust-rib-size-chart-form (#bustsize, #ribcagesize). The split
  // band and cup reader took the first for the listing's own sizes, so an
  // Ultimate Sports Bra sold XSmall to 6Luxe was read as a band/cup grid and
  // "34G, This size is in stock" was said on main (the Evelyn & Bobbie case,
  // Phase 319). The product's own sizes are its "SELECT A SIZE" select and
  // size radios. listingLetterSizeLabels: its own sizes past Medium, Luxe and
  // 1Luxe to 6Luxe (brands.json shefit.size_label_aliases), so a listing sold
  // in them is letter-sized.
  'shefit.com': {
    excludeSizeControlsWithin: ['#size-chart-form', '#bust-rib-size-chart-form'],
    listingLetterSizeLabels: ['Luxe', '1Luxe', '2Luxe', '3Luxe', '4Luxe', '5Luxe', '6Luxe'],
  },
  // Phase 377: Zara's store (one host for every market by path; brands.json
  // zara claims no host, since /us/ also sells Massimo Dutti and Zara Home).
  // Read live 2026-09-28: main read its labels ("34C (US 34C)", "M") but no
  // stock, though its Lace Triangle Bra had XS and L sold out. Its JSON-LD
  // ProductGroup carries every colour's sizes and stock
  // (src/retailerProductData.js readZaraSizeOptions()).
  'www.zara.com': {
    retailerProductData: 'zara',
  },
  // Phase 457 (the readers phase, item 4): Savage X Fenty's own store. Its band
  // and cup rows draw no stock; its page's own data names every colour's every
  // SKU with its quantity (src/retailerProductData.js readSavageXSizeOptions()).
  'www.savagex.com': { retailerProductData: 'savagex' },
  'savagex.com': { retailerProductData: 'savagex' },
  // Phase 446 (Phase 445's group E): Soma's own store. Its band and cup rows say
  // nothing of their combinations (Phase 436), but its product record, in the
  // page's own data, names every colour/band/cup SKU with its inventory, and
  // its checked colour radio names the colour on screen (read live 2026-10-19
  // on the Wireless Unlined Full Coverage Bra, Red My Mind: the rows disable
  // exactly the band and cups with no SKU in stock). content.js
  // readOptionDefsSkuStockForPage(). Both spellings, as brands.json soma.hosts.
  // Phase 457 (the readers phase; Dan's answer 3 at the merge of Phase 456): a
  // product page holding no product record (Dan's two pages reached from Soma's
  // search, 2026-10-22) is re-read once, same origin, no cookies, at the
  // listing's own address its canonical link names (the address on screen keeps
  // the search's query, and Soma serves that with no record either: read live
  // 2026-10-22), and only that page's one product record is kept (content.js
  // readServedPageDataForPage(), servedPageAddress()).
  // Phase 463 (Dan's batch 4): a selected size is the class `selectedSize` on its
  // button (`id="selectSize"`), and with a band selected the cup row is crossed
  // for that band only, exactly as its product record has that band's stock
  // (Awareness Seamless at 32: D, DD and G open, the record's 32D, 32DD and 32G;
  // at 34: C to DDD and G). A mark names the pair with the selected chip, as
  // Lane Bryant's do; the record, where it is read, still decides.
  'www.soma.com': { optionDefsSkuStock: true, knownStore: false, servedPageDataWhenStale: { productRecord: true, when: 'no product record', address: 'canonical' }, splitMarksNameThePair: true, selectedOptionClasses: ['selectedSize'] },
  'soma.com': { optionDefsSkuStock: true, knownStore: false, servedPageDataWhenStale: { productRecord: true, when: 'no product record', address: 'canonical' }, splitMarksNameThePair: true, selectedOptionClasses: ['selectedSize'] },
  // Phase 446 (Phase 445's group E): Aerie's own store. Its size choice is a
  // dropdown closed until tapped, every size of the colour on screen in it with
  // its stock (src/retailerProductData.js readAerieSizeOptions()). One host for
  // American Eagle and Aerie; no brandId and no host claimed (brands.json's aerie
  // entry claims none): the brand is read from the page as before. `knownStore:
  // false` (both entries): declaring a reader doesn't make either a store Measured
  // knows (content.js storeIsKnown()), so where its sizes go unread the card says so.
  'www.ae.com': { retailerProductData: 'aerie', knownStore: false },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SITE_ADAPTERS;
}
