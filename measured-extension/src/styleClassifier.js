/**
 * Measured — style keyword classifier (independent attribute axes)
 *
 * Guesses a product's bra style from its name/description text. Counts
 * every occurrence of each style's keywords (not just whether a keyword
 * appears at all) — a product whose copy repeats "Push-Up" three times
 * and mentions "Underwire" once should classify as push-up, not
 * underwire. This is a real case, confirmed against live Victoria's
 * Secret product copy, not a hypothetical.
 *
 * ---------------------------------------------------------------------
 * THIS PHASE'S FIX 1: keywords are grouped into INDEPENDENT AXES.
 * ---------------------------------------------------------------------
 *
 * Every keyword used to sit in one flat pool and compete against every
 * other keyword for a single winner. That is wrong whenever two matched
 * words are not rival guesses but simultaneously-true facts about one
 * garment. "Wicked Unlined Lace Balconette Bra" is unlined AND a
 * balconette; both are true, neither is evidence against the other. In
 * the flat pool they tied 1-1 (or, once the description repeated
 * "unlined", the LINING word outright won) and balconette's real,
 * researched cup adjustment was silently discarded.
 *
 * A prior phase had already hit this once and patched exactly one pair,
 * by excluding 'underwire'/'wireless' from the tie-break. That fixed
 * that pair and nothing else. This is the general version.
 *
 * The rule for what shares an axis is deliberately concrete, so future
 * keywords can be placed without re-litigating taxonomy:
 *
 *   Two keywords belong on the SAME axis exactly when they cannot both
 *   be true of one garment.
 *
 * A bra cannot be both wireless and underwire; it cannot be both a
 * bralette and a push-up. Those are rival claims and must compete. But
 * a bra absolutely can be underwire AND demi AND lightly lined AND
 * racerback: four different questions, four independent answers, no
 * competition between them.
 *
 * Words compete only within their own axis. Across axes, everything
 * that resolved is reported — one primary key (the axis whose rule
 * drives the actual size adjustment) plus the rest as real, named,
 * non-competing attributes (see `styleAttributes` in the return value,
 * which styleAdjustment.js surfaces in its explanation).
 *
 * ---------------------------------------------------------------------
 * Measured scope of the bug this fixes
 * ---------------------------------------------------------------------
 * Against 14 realistic Victoria's Secret product names (a lining or
 * construction descriptor combined with a genuine cut word is that
 * retailer's dominant naming convention), the old flat pool silently
 * discarded a real cut-shape signal on 10 of them, including every
 * single name containing both a lining word and a cut word. Only names
 * with NO lining descriptor at all ("Icon Push-Up Bra") classified
 * correctly. That is the mechanism behind live results landing on the
 * unchanged base size across most of a retailer's catalog.
 *
 * ---------------------------------------------------------------------
 * Axis priority, and why a lower axis may not quietly take over
 * ---------------------------------------------------------------------
 * Axes are declared below in priority order: the FIRST axis that
 * matched anything decides the outcome.
 *
 *   - If it resolved, its key is the primary styleKey.
 *   - If it matched but could not resolve (a genuine rival tie), the
 *     whole classification is unresolved, and a lower axis does NOT get
 *     promoted into its place.
 *
 * That second rule matters. "Lightly Lined Plunge Demi Bra" has a tied
 * cut axis. Letting 'lightlyLined' win by default would print a
 * confident "light lining runs close to your calculated size" while
 * silently hiding that a real cut signal was detected and not
 * understood — the same class of wrong-confident answer this phase
 * exists to remove, just relocated to a different keyword. Lower axes
 * are still reported as attributes; they just cannot become the primary
 * style.
 *
 * Known accepted edge case: bare 'demi' can in principle substring-
 * match inside an unrelated word (e.g. "academic"). Kept anyway because
 * Victoria's Secret genuinely ships bare "Demi Bra" product copy with
 * no "cup" qualifier.
 */

/**
 * `equivalence` (see resolveAxis below): two keys sharing a non-null
 * tag prescribe the SAME adjustment, so a tie between them is resolved
 * to the first-declared key (still flagged ambiguous) rather than
 * hedged. Three groups exist: notBandCupSized, alphaSizedPullover and
 * shallowHalfCup (plunge, demi, balconette). Those three each have
 * their own `note` in styleModifiers.json and carry cupShift 0, as
 * every style does today, so which one wins moves no size.
 * styleClassifier.test.js asserts each group's shared cupShift and
 * usesOwnSizingTable directly against styleModifiers.json, so the tag
 * cannot silently drift away from the data it claims to describe.
 *
 * Every other key is left untagged and therefore never resolves a tie:
 * a tie between two keys that prescribe DIFFERENT adjustments or
 * different copy is a real ambiguity and still hedges honestly.
 */
var STYLE_AXES = [
  {
    // "Is this even sized the way bras are sized?" Above everything,
    // including specialty, because it is a question about whether the
    // rest of this file applies at all. A stick-on bra has no band and
    // is sold by cup letter alone; a camisole with a built-in shelf is
    // sold in S/M/L as a top. Both used to classify as nothing at all
    // and fall through to "No style detected", which quietly showed a
    // confident band-and-cup recommendation for a garment that has no
    // band. Saying so outright is the point: these keys resolve to a
    // real, deliberate out-of-scope answer (styleModifiers.json's
    // `outOfScope`), not to silence.
    //
    // Both keys carry an equivalence tag because they prescribe the
    // same outcome. A "stick-on cami bra" naming both is not an
    // ambiguity worth hedging over: whichever one it is, the answer is
    // the same.
    axis: 'scope',
    keys: {
      // Every keyword here is deliberately more than one word. This axis
      // outranks everything, so a false positive declares a real,
      // ordinary bra unsizable, which is a worse failure than the
      // silence this replaces. Bare 'adhesive' was considered and
      // rejected for exactly that reason: strapless bras routinely
      // describe silicone adhesive strips that hold a band in place,
      // and they are ordinary band/cup garments.
      //
      // Phase 440: not wordsInABraNameCountInItsHead (see braAccessory). A
      // stick-on word describes the garment the name's head calls a bra:
      // "Women's Reusable Silicone Cleavage Creator Strapless Backless Bra,
      // Adhesive Stick on Bra Cup Size A-D" (Walmart) and "CAKES Body®
      // Adhesive Strapless Bra - Reusable Cakes™ Sticky Bra ..." (Amazon, in
      // the retailer benchmark) are stick-on bras with the word past the head.
      // Of 1,065 marketplace bra titles read 2026-10-18, those two are the
      // only stick-on answers the head rule would release, and no real band/cup
      // bra is answered stickOn by a word in its tail.
      stickOn: {
        label: 'stick-on',
        keywords: ['adhesive bra', 'adhesive bralette', 'adhesive cup', 'adhesive wing', 'reusable adhesive', 'backless adhesive', 'stick-on bra', 'stick on bra', 'sticky bra', 'silicone bra'],
        equivalence: 'notBandCupSized',
      },
      builtInBraTop: {
        label: 'built-in bra top',
        keywords: ['built-in bra', 'built in bra', 'built-in shelf', 'built in shelf', 'shelf camisole', 'camisole with shelf', 'shelf-bra cami', 'shelf bra cami'],
        equivalence: 'notBandCupSized',
        // Phase 304: in the name only when the name's own garment is a bra.
        // Pepper's Supima Cotton Cami Bra (type "Bra", sold XXS-XL off the
        // same PEPPER BRA SIZE row as its other bras, "We recommend your
        // usual bra size") says "features a built-in shelf bra" in its
        // description, and was answered "Not a bra size" on all four
        // colourways; NikeSKIMS' Matte Double Strap Scoop Bra ("a built-in
        // shelf-bra give this light-support bra a layered look") likewise.
        // A top that has a bra in it is named for the top ("Built-In Bra
        // Tank", "Shelf-Bra Cami", "Butter Tank with Shelf Bra"), so its
        // description still counts. See nameIsForABra() below.
        keywordsInNameOnlyWhenNamedBra: true,
        // Phase 440: and in that name, in its head only (see braAccessory). A
        // bra named "... Sports Bra, Built-In Shelf Support" is the bra its
        // head names; a built-in-bra word past the head describes it.
        wordsInABraNameCountInItsHead: true,
      },
      // Phase 220. Worn with a bra or instead of one: push-up pads,
      // inserts, nipple covers, petals and breast tape. Phase 336 adds
      // extenders, pasties, nursing and bra pads, concealers, spare straps
      // and strap converters. Before this they
      // resolved to pushUp, strapless, unlined or nothing, and every one of
      // those hands the shopper a band/cup answer.
      //
      // Matched in the product NAME only (nameKeywords, never keywords),
      // and that is measured rather than cautious. "push-up pad" and
      // "push-up insert" appear in the DESCRIPTIONS of real band/cup bras
      // at Bare Necessities, bras describing their own removable pads, and
      // this axis outranks every cut word, so a description match would
      // tell those shoppers their real bra is not sized like one. Across
      // Bare Necessities' 2,143 products and Fashion Forms' 71, read
      // 2026-09-14, none of these phrases is in the name of a listing that
      // sells a band/cup size.
      // Phase 336 widens the same list, from the same kind of evidence.
      // Phase 220's own README said what it had not reached: "Accessories
      // with no sizes to read and no telling word in the name, such as
      // Fashion Forms' strap converter, are unchanged." A bra extender is
      // exactly that shape, and Phases 325 and 329 both recorded Fashion
      // Forms' "4 Hook Bra Extenders" headlining "Recommended size 32D".
      // An extender is sold in one size, so readListingSizeScope() below
      // returns null for it (one size says nothing about how a garment is
      // sized), and the name was the only lever left.
      //
      // Every word added here was measured against 23,374 products, read
      // 2026-09-22 from the /products.json feed of every brands.json host
      // that serves one (49 of 102) plus lovenood.com and shopbrabar.com,
      // Phase 220's own two extra stores. 1,544 of those listings sell
      // band/cup sizes. Not one of them has any of these words in its
      // name. The hits are extenders (15), petals and pasties (34),
      // nursing, breast, bra and shoulder pads (9), concealers (2), a
      // strap converter, a spare pair of bra straps, silicone breast
      // enhancers, and two listings a store names "Accessories ...".
      //
      // 'petal' SINGULAR was measured and rejected, for the reason bare
      // 'adhesive' is rejected above: it is a colour. 75 names carry it,
      // among them Fleur du Mal's Petal Embroidery Demi Bra (30B-38DD) and
      // every Simone Perele bra in Petal Powder. The plural is a product.
      braAccessory: {
        label: 'bra accessory',
        keywords: [],
        nameKeywords: ['push up pad', 'push-up pad', 'pushup pad', 'push up insert', 'push-up insert', 'bra insert', 'breast insert', 'nipple cover', 'nip cover', 'breast petal', 'gel petal', 'breast tape', 'boob tape', 'lift tape',
          // Phase 336. 'extender' bare, not 'bra extender': Montelle names
          // its listing "Extenders" and nothing else. All 15 names with it
          // are bra or band extenders.
          'extender',
          'petals', 'pastie',
          'bra pad', 'nursing pad', 'breast pad', 'shoulder pad',
          'breast enhancer', 'concealer',
          'strap converter', 'bra straps',
          // A listing a store itself files as an accessory: Bravado's
          // "Clip and Pump™ Hands-Free Nursing Bra Accessory", Curvy Kate's
          // "Curvy Kate Accessories Clear Multiway Strapping Clear".
          'accessory', 'accessories'],
        // Phase 352: as whole words (a plural counts), never the start of a
        // longer one. "bra pad" matched "Bra Padded" and "push up pad" matched
        // "Push Up Padded", so two padded Amazon bras were told they were not
        // sized like a bra. See isWholeWordAt() below.
        nameKeywordsWholeWord: true,
        // Phase 352: and only before " with ", which names what comes in the
        // box beside the garment. Three Amazon nursing bras sold S to 3XL are
        // "... Wireless Bralette with Extra Bra Extender", "... Bralette S-XXL
        // with Extra Bra Extenders & Clips" and "... Breastfeeding with
        // Extenders". No accessory in 44,849 store-feed names needs the part
        // after it: "Momcozy Hot and Cold Breast Pads with 2 Soft Covers"
        // names its pads first.
        nameKeywordsBeforeWith: true,
        // Phase 440: in a name whose head names a bra (nameIsForABra()'s head,
        // the part before " with ", " w/ ", " - ", "|" or a comma), these words
        // count in that head only. Walmart's Hanes wireless bra is "Hanes Womens
        // Wireless Bra, Smooth Comfort Full Coverage Bra, Foam Cups, Convertible
        // Bra Straps, Sizes S-L+", and "bra straps" in its feature list answered
        // it "Not a bra size" (read live by Dan, 2026-10-18). Marketplace titles
        // list features after the head; the store feed names Phase 336 measured
        // these words on almost never do. Of 1,065 Walmart, Amazon and Target
        // bra titles read 2026-10-18, six real bras were answered this way, all
        // released ("...Bandeau Bra,Clear Bra Straps Included", "...Pumping
        // Bra, ..., 2 Nursing Pads Included"). A word in the head counts as
        // before ("Clear Bra Straps", "4 Hook Bra Extenders", "Bra Extenders, 3
        // Hook"), and so does every word of a name whose head names no garment
        // or another one ("Silicone Nipple Covers, Reusable"); those names are
        // what nameKeywordsBeforeWith still covers. What the head says is the
        // garment; the rest lists what it has or comes with.
        wordsInABraNameCountInItsHead: true,
        // Phase 446: and inside that head, its first bra noun decides
        // (_scHeadNamesTheBra()): "Nursing Bras for ... Bra Extender" and
        // "Extender Bra for Women" are bras; "Bra Extenders" stays an extender.
        firstBraNounDecides: true,
        equivalence: 'notBandCupSized',
      },
      // Phase 220. No keywords of either kind: text never sets this. Only
      // applyListingSizeScope() below does, when the listing's own size
      // options show it sells no band/cup size. Declared on this axis so it
      // is a real key with a styleModifiers.json rule, not a string made up
      // at the call site.
      listingNotBandCup: {
        label: 'not sold in band and cup sizes',
        keywords: [],
        equivalence: 'notBandCupSized',
      },
      // Phase 222. Set the same way, never by text, when every size the
      // listing sells is a letter size (S to 2XL). Not out of scope: a
      // wireless bra sold S-XL is a bra, sized in letters, so
      // styleModifiers.json sends it down the letter-size path bralettes
      // already take. No equivalence tag, since it prescribes a different
      // answer from every other key here.
      listingLetterSized: {
        label: 'sold in letter sizes',
        keywords: [],
      },
      // Phase 260. Set the same way, never by text, when a brand whose
      // brands.json entry declares listing_brand_size_chart (Fruit of the
      // Loom) sells this listing in bare numbers that look like bands but
      // are its own brand sizes. styleModifiers.json answers it only from
      // this listing's own "Brand Size" chart.
      listingBrandSized: {
        label: "sold in the brand's own numbered sizes",
        keywords: [],
      },
      // Phase 261. The mirror of listingLetterSized, and set the same way,
      // never by text: a brand whose brands.json entry declares
      // band_cup_selector_overrides_letter_style (Fruit of the Loom) sells
      // this listing in real band/cup sizes, while its words named a style
      // styleModifiers.json sizes in letters. The sizes on the selector are
      // what is ordered, so the letter path does not run.
      listingBandCupSized: {
        label: 'sold in band and cup sizes',
        keywords: [],
      },
      // Phase 507 (Dan's answers, ANSWERS_507.md and ANSWERS_507_GIRLS.md). Set
      // the same way, never by text: readGirlsListing() below, from the store's
      // category, the address or the title, when the listing is a girls' bra.
      // Nordstrom Rack sells Dreamwear's girls' packs (Laura Ashley, Nautica,
      // Roxy, Juicy Couture) beside women's bras, and Measured Size sizes
      // women's bras, so the answer is an honest refusal, not a size. No
      // equivalence tag: its words differ from every other key's.
      girlsSizes: {
        label: "sold in girls' sizes",
        keywords: [],
      },
    },
  },
  {
    // "Is this a specialty/medical garment?" Highest priority among the
    // band/cup styles because its guidance (defer to a certified
    // fitter) is the single most important thing to surface for such a
    // product, and must never be overwritten by an incidental cut word
    // in the same name.
    axis: 'specialty',
    keys: {
      // Phase 224. Post-surgery bras often never say "mastectomy": Amoena's
      // Leyla, Pamela, Sina, Sarah and Theraport, Fleur du Mal's Lily,
      // ThirdLove's Monica in Sand, and most of Amoena's everyday bras, whose
      // pockets hold a breast form. So the pockets and the name count too.
      //
      // Each phrase describes THIS garment, and bare words were measured and
      // rejected. "breast form" and "post-surgery" sit in Amoena's size guide on
      // every product page ("For breast forms and post-surgery styles, ask your
      // fitter"), which content.js reads; Leading Lady's everyday comfort bras
      // are "Sleep, lounge, nursing, or post-surgery ready"; AnaOno's implant
      // bralette warns of "more surgery". Post-surgery words therefore count in
      // the NAME only (nameKeywords), and so does "pocketed", which AnaOno's
      // descriptions also use to say a bra is "NOT pocketed".
      //
      // nameRequires: those name words count only in a name that also says bra
      // or bralette. Leonisa sells a "Firm Compression Post Surgical Panty".
      //
      // negatable: an occurrence straight after "not", "no" or "without" (up to
      // two words between) is not counted. Wear Ease writes "This garment is not
      // pocketed for breast forms" and "No cups or pockets for prostheses".
      mastectomy: {
        label: 'mastectomy',
        keywords: ['mastectomy', 'post-mastectomy', 'pocketed bra', 'bilateral pocket', 'hold a breast form', 'holds a breast form', 'hold breast forms', 'holds breast forms', 'pocketed for breast', 'pockets for breast', 'pockets for prosthes'],
        nameKeywords: ['post surgery', 'post-surgery', 'post surgical', 'post-surgical', 'pocketed'],
        nameRequires: /\b(bra|bras|bralette|bralettes)\b/,
        negatable: true,
      },
    },
  },
  {
    // "How much shaping padding does the cup add?"
    //
    // Live-confirmed bug (SKIMS "Wireless Form Push-Up Plunge Bra"):
    // pushUp used to sit on the cut axis, so it competed with plunge as
    // though the two were rival claims. They are not. Push-up describes
    // PADDING; plunge describes the neckline and coverage. A push-up
    // plunge is a real, common, entirely coherent garment, and by this
    // file's own placement rule ("same axis only when they cannot both
    // be true of one garment") pushUp was simply misfiled. The tie it
    // produced was unresolvable, because +1 and -0.5 genuinely
    // disagree, so a very ordinary product got no style at all.
    //
    // Placed ABOVE cut, and that ordering is the whole point rather
    // than an accident. The lining axis below sits UNDER cut because
    // every rule on it carries cupShift 0, so deferring to a cut costs
    // nothing. Push-up carries a real +1, and a padded cup physically
    // occupies room whatever the neckline does, so deferring to a cut
    // word would silently discard the single largest and best-evidenced
    // adjustment in styleModifiers.json every time a push-up product
    // also named its cut. That is a fixed, declared priority, using the
    // same first-matched-axis-wins mechanism every other axis already
    // uses. Nothing here compares shift magnitudes at runtime.
    //
    // Kept separate from the lining axis rather than merged into it.
    // Semantically they answer the same question and could share an
    // axis, but they cannot share a PRIORITY: putting lightlyLined and
    // unlined above cut would strip plunge, demi and balconette of
    // their adjustments on every "Lightly Lined Plunge" style name.
    axis: 'padding',
    keys: {
      // Phase 382 (S9): "boost" only as a whole word in the product's own
      // name (Curvy Kate's Boost line). Anywhere in the text it outranked the
      // cut: "Lace Bralette ... gives a natural boost" was read as a push-up,
      // so a bralette left the letter path (Soma's table refused, 32D at
      // Limited Data where the bralette reads S).
      pushUp: { label: 'push-up', keywords: ['push-up', 'push up', 'pushup', 'adds a cup size'], nameKeywords: ['boost'], nameKeywordsWholeWord: true },
    },
  },
  {
    // "What silhouette is this, and how much does it cover?" These are
    // mutually exclusive claims: a bra is not both a bralette and a
    // minimizer, not both a compression and an encapsulation sports
    // bra. This is the axis that carries most real cup adjustments,
    // which is why losing it to a lining word was so costly.
    axis: 'cut',
    keys: {
      bralette: { label: 'bralette', keywords: ['bralette', 'pullover bra', 'wireless bralette'], equivalence: 'alphaSizedPullover' },
      // A bandeau is a straight band of fabric with no separate cups
      // and no straps, supported by the band alone. It shares an
      // equivalence tag with bralette because "bandeau bralette" is a
      // real and common product name (live-confirmed), the two are not
      // rival claims about one garment, and both prescribe the same
      // thing: this is sold in letter sizes, not band and cup. Without
      // the tag that name ties and resolves to no style at all.
      bandeau: { label: 'bandeau', keywords: ['bandeau', 'tube top bra', 'tube bra'], equivalence: 'alphaSizedPullover' },
      // Deliberately NOT tagged as equivalent to openCup, though an
      // earlier draft did exactly that. A live survey of real listings
      // found "shelf" carrying three incompatible meanings: a shelf sewn
      // into a camisole (the dominant one in mainstream retail, and the
      // reason the scope axis above outranks this one), a quarter-cup
      // open style, and a plain synonym for a demi or balconette half
      // cup ("1/2 Cup Lace Balconette Mesh Underwired Demi Shelf Bra" is
      // a real title). Those last two sit in two different equivalence
      // groups, so claiming this one belongs to either would be picking
      // a meaning the word does not actually have. Untagged, a tie with
      // openCup or demi stays honestly unresolved, and the entry's own
      // note says the term is used for several constructions.
      shelfBra: { label: 'shelf', keywords: ['shelf bra'] },
      openCup: { label: 'open cup', keywords: ['open cup', 'open-cup'] },
      // Boned, structured, and longline-adjacent, but a distinct
      // silhouette rather than a band length, which is why it sits here
      // and `longline` sits on its own axis: "Longline Bustier Bra" is
      // a real name and the two must not tie.
      bustier: { label: 'bustier', keywords: ['bustier', 'corset bra', 'corselet'] },
      plunge: { label: 'plunge', keywords: ['plunge'], equivalence: 'shallowHalfCup' },
      demi: { label: 'demi', keywords: ['demi', 'demi cup', 'demi-cup'], equivalence: 'shallowHalfCup' },
      balconette: { label: 'balconette', keywords: ['balconette', 'balcony bra'], equivalence: 'shallowHalfCup' },
      minimizer: { label: 'minimizer', keywords: ['minimizer', 'minimizing'] },
      // Phase 249. Both count in the product NAME only, and that is
      // measured. In descriptions the two words do not say how a bra is
      // built: of Bare Necessities' 42 band/cup sports bras (12 brands,
      // read 2026-09-19), 11 use both in one description, as in
      // "Encapsulated cups for support; compression for holding", and Old
      // Navy's High Support PowerSoft Sports Bra, sold 32C to 46D, opens
      // "Light compression meets a peachy-smooth fabric". Counted in text,
      // 11 of those 42 resolved to sportsCompression, whose note
      // says S/M/L. No name among them, or at Old Navy, Athleta, Gap,
      // lululemon or Nike, carries either word.
      sportsCompression: { label: 'compression', keywords: [], nameKeywords: ['compression'] },
      sportsEncapsulation: { label: 'encapsulation', keywords: [], nameKeywords: ['encapsulation'] },
      // Phase 249. A sports bra that names no construction. It makes no
      // claim about one, or about which sizing system it is sold in: the
      // listing's own sizes answer that (readListingSizeScope below, and
      // brands.json's calia and body_up, which sell sports bras in both).
      //
      // `fallback`: counted only when no other key on this axis matched.
      // "sports bra" is not a rival of plunge, bralette or compression; it
      // is true of all of them, and the specific word says more. So a
      // compression or bralette name keeps exactly its old result, and
      // this key fills only a cut axis that would otherwise be empty.
      //
      // "sports bra" counts anywhere, because Nike's h1 is only "Nike
      // Swoosh" and the words reach the text through its description. Of
      // 550 Bare Necessities bras that are not sports bras, only one
      // bikini top's description says it ("can be worn as a swim top or
      // sports bra"), and bralette outranks this key there. Support and
      // impact levels count in the name only: 13 of those 550 describe
      // everyday bras with "light support", "firm support" or "a
      // high-support underwire bra", and none has one in its name. Every
      // level below was seen in a real name (high, medium, mid, light and
      // low support; high, medium, mid and low impact), each spelled both
      // spaced and hyphenated, since names use both ("High-Impact",
      // "Mid-Support", "High Impact"). No firm, maximum or extreme: those
      // were seen only in descriptions, of everyday bras too. nameExcludes: Old
      // Navy's "Maternity Medium Support CloudComfy Pumping Bra" is not a
      // sports bra; its "Nursing Sports Bra" says so outright and still
      // counts.
      sportsBra: {
        label: 'sports bra',
        keywords: ['sports bra', 'sport bra', 'sports-bra'],
        nameKeywords: ['high support', 'high-support', 'medium support', 'medium-support', 'mid support', 'mid-support', 'light support', 'light-support', 'low support', 'low-support', 'high impact', 'high-impact', 'medium impact', 'medium-impact', 'mid impact', 'mid-impact', 'low impact', 'low-impact'],
        nameRequires: /\b(bra|bras|bralette|bralettes)\b/,
        nameExcludes: /\b(nursing|pumping)\b/,
        fallback: true,
      },
      fullCoverage: { label: 'full coverage', keywords: ['full coverage', 'full-coverage', 'full cup'] },
    },
  },
  {
    // "How far down the torso does the band run?" Its own axis, and
    // that placement is evidence-driven rather than tidy-minded:
    // "Longline Plunge Bra" classifies correctly as a plunge today, and
    // putting longline on the cut axis would tie those two and destroy
    // a working result. A longline band can coexist with any cut, which
    // is this file's own test for needing a separate axis.
    axis: 'band',
    keys: {
      longline: { label: 'longline', keywords: ['longline', 'long-line', 'long line bra'] },
    },
  },
  {
    // "What is built into the cup itself?" Same reasoning as the band
    // axis: "Full Coverage Side Support Bra" resolves to fullCoverage
    // today, and a side sling is a panel inside the cup that can be
    // present under any cut, so it must not compete with one.
    axis: 'cupConstruction',
    keys: {
      sideSupport: { label: 'side support', keywords: ['side support', 'side-support', 'side sling', 'sling panel'] },
    },
  },
  {
    // "Is there a wire?" The pair a prior phase patched by hand. They
    // are genuine rivals to each other and to nothing else: virtually
    // every underwire bra's feature list says "underwire" regardless of
    // its actual cut, which is exactly why this belongs on its own axis.
    axis: 'construction',
    keys: {
      // 'wire free' (Phase 54) is the unhyphenated spelling Amazon's own
      // attribute values use, e.g. "Underwire type: Wire Free". It is listed
      // only now that field labels are dropped before classification: while
      // the label "Underwire type" was still being scanned as prose, adding
      // this spelling would have produced one hit on each side of the axis
      // and a tie, which is why it was never the fix on its own.
      wireless: { label: 'wireless', keywords: ['wireless', 'wire-free', 'wire free', 'no wire', 'no-wire'] },
      underwire: { label: 'underwire', keywords: ['underwire', 'under-wire', 'under wire'] },
    },
  },
  {
    // "How much padding, and what is the cup surface like?" The axis
    // this phase was reported for. 't-shirt bra' lives here rather than
    // on the cut axis because it describes a smooth, molded, typically
    // lightly-lined cup surface, not how much of the breast is covered:
    // "Lightly Lined Demi T-Shirt Bra" is a real, coherent product name,
    // so t-shirt cannot be a rival of demi.
    axis: 'lining',
    keys: {
      tShirt: { label: 't-shirt', keywords: ['t-shirt bra', 't shirt bra', 'tshirt bra', 'seamless cup'] },
      lightlyLined: { label: 'lightly lined', keywords: ['lightly lined', 'lightly-lined', 'light lining'] },
      unlined: { label: 'unlined', keywords: ['unlined', 'un-lined', 'no padding'] },
    },
  },
  {
    // "How do the straps and back work?" Both entries' own
    // styleModifiers.json notes already say outright that they describe
    // strap/back configuration and do not change cup volume, so they
    // were never really cut-shape signals. Lowest priority: a real cut
    // or lining word should always outrank them.
    axis: 'strap',
    keys: {
      racerback: { label: 'racerback', keywords: ['racerback', 'racer-back', 'racer back', 'y-back'] },
      strapless: { label: 'strapless', keywords: ['strapless'] },
    },
  },
];

/**
 * The flat styleKey -> keywords view the rest of the project has always
 * consumed, DERIVED from the axes above rather than maintained beside
 * them, so the two can never drift apart.
 */
var CATEGORY_KEYWORDS = {};
STYLE_AXES.forEach((axisDef) => {
  Object.keys(axisDef.keys).forEach((styleKey) => {
    CATEGORY_KEYWORDS[styleKey] = axisDef.keys[styleKey].keywords;
  });
});

/** styleKey -> which axis it belongs to. Used by the audit test. */
var AXIS_OF_STYLE_KEY = {};
STYLE_AXES.forEach((axisDef) => {
  Object.keys(axisDef.keys).forEach((styleKey) => {
    AXIS_OF_STYLE_KEY[styleKey] = axisDef.axis;
  });
});

// Phase 224: "not pocketed for", "no cups or pockets for", "without pockets
// for". Only a key declaring `negatable` passes it.
var _scNegatedBeforeRe = /\b(not|no|without)\s+(?:[a-z-]+\s+){0,2}$/;

// Phase 304: the garment a product name is FOR is the last garment noun of
// its head, the part before " with ", " w/ ", " - ", "|" or ",": "Cami Bra"
// is a bra, "Shelf-Bra Cami" and "Built-In Bra Tank" are tops, and so are
// "Butter Tank with Shelf Bra" (Commando) and "Vivien One Piece Swimsuit -
// Shelf Bra, ..." (Parfait), whose last noun overall is "bra".
var _scGarmentNounRe = /\b(bras?|bralettes?|tanks?|tops?|cami|camis|camisoles?|tees?|t-shirts?|shirts?|dress(?:es)?|bodysuits?|slips?|rompers?|jumpsuits?|catsuits?|leotards?|unitards?|tube|crop|swimsuits?|one[ -]piece|bikinis?|tankinis?|nightgowns?|chemises?|babydolls?)\b/g;
var _scNameHeadEndRe = /\s+(?:with|w\/)\s+|\s+-\s+|\s*[|,]\s*/;
// Phase 352: the " with " half of that, alone (braAccessory's name words).
var _scNameWithRe = /\s+(?:with|w\/)\s+/;
// Phase 319: where the head names no garment at all, the first later part
// that does. Momcozy puts a collection word first: "Elastic - All-in-One Super
// Flexible Pumping Bra", "Function - U Liquid Spandex Printed Nursing Bra",
// "SMOOTH - Ultra Soft & Seamless Maternity Nursing Bra" (read live
// 2026-09-21), whose heads name nothing, so each was read as not for a bra. A
// head that names a garment is read exactly as before. Only past a " - ": the
// part after " with " or a comma describes the garment rather than naming it
// ("Modest Nightshirt with shelf bra", Montelle; "Recycle, Bra Kit", Harper
// Wilde), and this rule's noun list does not know every garment.
function nameIsForABra(lowerName) {
  const head = _scGarmentHead(lowerName);
  return !!head && head.forABra;
}
// The head nameIsForABra() reads: where it ends in the name, and whether its
// last garment noun is a bra. Null when no head names a garment.
function _scGarmentHead(lowerName) {
  let start = 0;
  for (;;) {
    const rest = lowerName.slice(start);
    const head = rest.split(_scNameHeadEndRe)[0];
    const nouns = head.match(_scGarmentNounRe);
    if (nouns) return { end: start + head.length, forABra: /^bra/.test(nouns[nouns.length - 1]) };
    // Phase 446 (Phase 440's third open title): and past "|", where a brand or a
    // style code comes first ("Felina | Sensational T-Shirt Bra | ...", "Style
    // 2101 | Expandable Cup Wireless Shaper Bra"); never past a comma or " with ".
    const dash = /^(?:\s+-\s+|\s*\|\s*)/.exec(rest.slice(head.length));
    if (!dash) return null;
    start += head.length + dash[0].length;
  }
}

// Phase 446 (Phase 440's two open titles): inside a head that names a bra, the
// head's first bra noun (not one after "for": "Pads for Bras") says what the
// product is. An accessory word starting at it or in the two words after it
// names the accessory ("Bra Extenders", "Bra Strap Extender", "Silicone Bra
// Inserts", "Clear Bra Straps"); with none there, the product is the bra and the
// accessory words further on are its features: Walmart's "3 Pack Nursing Bras
// for Breastfeeding ... Pregnancy Bralette Bra Extender" and "Extender Bra for
// Women with Adjustable Straps" (the word before the noun describes it).
function _scHeadNamesTheBra(head, accessoryWords) {
  const nounRe = /\b(?:bras?|bralettes?)\b/g;
  let m;
  while ((m = nounRe.exec(head))) {
    if (/\bfor\s+(?:[a-z'’]+\s+){0,2}$/.test(head.slice(0, m.index))) continue;
    const from = head.slice(m.index);
    const next = head.slice(m.index + m[0].length).trim().split(/\s+/).slice(0, 2);
    const startsWithWord = (text) => accessoryWords.some((w) => text.startsWith(w) && isWholeWordAt(text, 0, w));
    if (startsWithWord(from)) return false;
    for (let i = 0; i < next.length; i += 1) {
      if (startsWithWord(next.slice(i).join(' '))) return false;
    }
    return true;
  }
  return false;
}

// Phase 352: a whole word or phrase, or its plural, and not the start of a
// longer word. "bra pad" is in "V Neck Bra Padded Seamless ... Bralettes" and
// "push up pad" in every "Push Up Padded Bra"; both were answered "Not a bra
// size". Only a key declaring nameKeywordsWholeWord asks for it.
var _scWordCharRe = /[a-z0-9]/;
var _scWholeWordEndRe = /^(?:e?s)?(?![a-z0-9])/;
function isWholeWordAt(haystack, index, needle) {
  if (index > 0 && _scWordCharRe.test(haystack[index - 1])) return false;
  return _scWholeWordEndRe.test(haystack.slice(index + needle.length, index + needle.length + 3));
}

function countOccurrences(haystack, needle, negatable, wholeWord) {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    if (wholeWord && !isWholeWordAt(haystack, index, needle)) {
      index = haystack.indexOf(needle, index + 1);
      continue;
    }
    if (!negatable || !_scNegatedBeforeRe.test(haystack.slice(Math.max(0, index - 40), index))) count++;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/**
 * Resolves ONE axis independently of every other axis.
 *
 * A tie means the text doesn't actually favor one of this axis's
 * answers over another. Picking a winner anyway would silently commit
 * to that style's own specific copy (bralette's construction claims,
 * mastectomy's medical guidance) based on nothing but which key happens
 * to be declared first. This matters concretely: real page noise (nav
 * megamenus, "you may also like" carousels naming other products) can
 * introduce a stray single-count match that ties a product's own
 * genuine match.
 *
 * The one exception is a tie among keys sharing an `equivalence` tag,
 * which by definition prescribe the same adjustment and interchangeable
 * copy — hedging there would withhold an adjustment that BOTH tied
 * candidates agree on, which is strictly worse for the user and not
 * more honest. Such a result is still flagged `ambiguous: true`, so
 * getConfidence() scores it below a clean, unambiguous detection.
 *
 * @returns {{axis:string, matched:boolean, styleKey:string|null,
 *   label:string|null, ambiguous:boolean, tiedBetween:string[]}}
 */
function resolveAxis(axisDef, lowerText, lowerName) {
  // Phase 440: wordsInABraNameCountInItsHead (braAccessory, builtInBraTop).
  // For such a key a name whose head names a bra is read as that head. Both
  // keys read only the name once it names a bra, so the text is not consulted.
  const garmentHead = _scGarmentHead(lowerName);
  const braHead = garmentHead && garmentHead.forABra ? lowerName.slice(0, garmentHead.end) : null;
  let matches = Object.keys(axisDef.keys)
    .map((styleKey) => {
      const def = axisDef.keys[styleKey];
      // Phase 446: and where that head's first bra noun names the bra itself
      // (_scHeadNamesTheBra()), its accessory words are features, not the product.
      const headIsTheBra = !!(braHead && def.firstBraNounDecides && _scHeadNamesTheBra(braHead, def.nameKeywords || []));
      const name = headIsTheBra ? '' : (braHead && def.wordsInABraNameCountInItsHead ? braHead : lowerName);
      return {
        styleKey,
        label: def.label,
        equivalence: def.equivalence || null,
        fallback: !!def.fallback,
        // Phase 220: nameKeywords count in the product name alone.
        // Phase 249: nameExcludes, a name those words do not count in.
        // Phase 304: keywordsInNameOnlyWhenNamedBra, see builtInBraTop.
        count: def.keywords.reduce((sum, word) => sum + countOccurrences(
          (def.keywordsInNameOnlyWhenNamedBra && nameIsForABra(name)) ? name : lowerText, word, def.negatable), 0)
          + (((def.nameRequires && !def.nameRequires.test(name)) || (def.nameExcludes && def.nameExcludes.test(name))) ? 0
            // Phase 352: nameKeywordsBeforeWith, see braAccessory.
            : (def.nameKeywords || []).reduce((sum, word) => sum + countOccurrences(
              def.nameKeywordsBeforeWith ? name.split(_scNameWithRe)[0] : name, word, def.negatable, def.nameKeywordsWholeWord), 0)),
      };
    })
    .filter((match) => match.count > 0);

  // Phase 249: a `fallback` key speaks only when nothing more specific on
  // its axis did (see sportsBra above), so it never ties with one.
  const specific = matches.filter((match) => !match.fallback);
  if (specific.length) matches = specific;

  const empty = { axis: axisDef.axis, matched: false, styleKey: null, label: null, ambiguous: false, tiedBetween: [] };
  if (!matches.length) return empty;

  matches.sort((a, b) => b.count - a.count);
  const topCount = matches[0].count;
  const tiedAtTop = matches.filter((match) => match.count === topCount);

  if (tiedAtTop.length === 1) {
    return { axis: axisDef.axis, matched: true, styleKey: matches[0].styleKey, label: matches[0].label, ambiguous: false, tiedBetween: [] };
  }

  const tiedBetween = tiedAtTop.map((match) => match.styleKey);
  const tag = tiedAtTop[0].equivalence;
  const allAgree = !!tag && tiedAtTop.every((match) => match.equivalence === tag);

  if (allAgree) {
    return { axis: axisDef.axis, matched: true, styleKey: tiedAtTop[0].styleKey, label: tiedAtTop[0].label, ambiguous: true, tiedBetween };
  }
  return { axis: axisDef.axis, matched: true, styleKey: null, label: null, ambiguous: true, tiedBetween };
}

/**
 * The full, multi-axis classification. Every axis is resolved on its
 * own; nothing competes across axes.
 *
 * @param {string} text - product name + description, any case
 * @param {{name?:string}} [options] - Phase 220: the product name on its
 *   own, which is all a key's nameKeywords are matched against. Without it
 *   no nameKeywords match, and every result is what it was before.
 * @returns {{
 *   styleKey: string|null,
 *   ambiguous: boolean,
 *   primaryAxis: string|null,
 *   unresolvedAxis: string|null,
 *   tiedBetween: string[],
 *   styleAttributes: Array<{axis:string, styleKey:string, label:string}>,
 *   axes: object
 * }}
 */
function classifyStyleAxes(text, options) {
  const lowerText = (text || '').toLowerCase();
  const lowerName = ((options && options.name) || '').toLowerCase();
  const results = STYLE_AXES.map((axisDef) => resolveAxis(axisDef, lowerText, lowerName));

  const axes = {};
  results.forEach((result) => { axes[result.axis] = result; });

  const matchedAxes = results.filter((result) => result.matched);
  const leading = matchedAxes[0] || null;
  const primary = leading && leading.styleKey ? leading : null;

  // Every OTHER axis that resolved: real, simultaneously-true facts
  // about this same garment, reported rather than discarded. An axis
  // that matched but tied contributes nothing here, correctly — we
  // genuinely don't know which of its answers is true.
  const styleAttributes = matchedAxes
    .filter((result) => result !== leading && result.styleKey)
    .map((result) => ({ axis: result.axis, styleKey: result.styleKey, label: result.label }));

  return {
    styleKey: primary ? primary.styleKey : null,
    ambiguous: primary ? primary.ambiguous : true,
    primaryAxis: primary ? primary.axis : null,
    unresolvedAxis: leading && !leading.styleKey ? leading.axis : null,
    tiedBetween: leading && !leading.styleKey ? leading.tiedBetween : [],
    styleAttributes,
    axes,
  };
}

/**
 * The long-standing minimal contract: just the primary key and whether
 * the detection was ambiguous. Kept as its own function (a projection
 * of classifyStyleAxes) because most callers genuinely only need this,
 * and because keeping its return shape unchanged means every existing
 * caller and test keeps working untouched.
 *
 * @param {string} text - product name + description, any case
 * @returns {{styleKey: string|null, ambiguous: boolean}}
 */
function classifyStyle(text) {
  const { styleKey, ambiguous } = classifyStyleAxes(text);
  return { styleKey, ambiguous };
}

/**
 * Phase 220: does THIS listing's own list of sizes show that it sells no
 * band/cup size at all?
 *
 * Everything above reads words, and words were the whole problem. The
 * Natural's U Plunge Bra is called a plunge bra and sold in sizes 2 to 7
 * (Bare Necessities, read 2026-09-14); NOOD's push-up pads sell A, B, C, D.
 * Neither says so in its name, both got a band/cup style, and so both got a
 * band/cup answer. The listing's own sizes settle the question the text
 * cannot, so they are read, and they win.
 *
 * Only POSITIVE evidence counts. Null, which changes nothing, unless all of
 * these hold:
 *   - no band/cup grid was read from the page;
 *   - the listing's sizes are known, and every one of them is cup letters on
 *     their own ("A", "DD", "A/B"), a number from 0 to 25 ("2", "14",
 *     "1 (A-B cups)"; one digit only before Phase 251) or a measurement
 *     ("3in");
 *   - none is band/cup-shaped ("34C") or a bare band ("34");
 *   - no selector cluster anywhere on the page shows two or more band-shaped
 *     labels, so a real band/cup bra whose band row simply failed to read is
 *     never declared out of scope. That is the louder failure.
 *
 * Phase 222: a listing whose every size is a letter size ("S", "2XL") is
 * answered too, under the same guards, with `letterSized: true`. Phase 220
 * left these alone because "not sized like a bra" would be false for a bra
 * sold S to XL, and that is still why they are not out of scope. But left
 * alone they kept their band/cup style, and 16 such bras at Bare Necessities
 * showed a band/cup size as the answer. Letter sizes mixed with any other
 * vocabulary ("S", "M", "D", "DD") still return null, and so does a listing
 * sold only in one size, which says nothing about letter sizing.
 *
 * @param {string[]} listingSizeLabels - the listing's own sizes, from its
 *   structured data (content.js readListingSizeLabels())
 * @param {Array<Array<{label:string}>>} pageClusters - every selector cluster
 *   read from the page
 * @param {boolean} bandCupGridFound
 * @returns {{sellsBandCupSizes:false, letterSized?:true, vocabularies:string[], labels:string[]}|null}
 */
// Phase 362: a band and cup ANYWHERE in a longer label ("L (32DD, 34D, 36C)"
// is band-shaped). This one stays a pattern: it searches inside text, and
// src/sizeLabelReader.js reads whole labels. Every whole-label test below is
// the reader's.
var _scBandCupShapedRe = /(^|[^0-9])(2[6-9]|[3-5][0-9])\s*[A-O]/i;
var _scLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _scReadSizeLabel = _scLabelReader ? _scLabelReader.readSizeLabel : readSizeLabel;
// A band alone, 26 to 59.
function _scIsBareBand(label) {
  const read = _scReadSizeLabel(label);
  return read.system === 'number' && !read.noise.length && !read.also && /^\d{2}$/.test(read.text)
    && read.number >= 26 && read.number <= 59;
}
// Phase 255: XXS/XS joins the paired sizes. lululemon's FlexyFlex bras are
// sold XXS/XS, S/M and L/XL (read live 2026-09-19), and the one unknown pair
// returned null for the listing. Only X and S, so no cup-letter reading.
// Phase 311: XS/S joins them, on the same footing. Bluebella sells five of its
// letter-sized bras XS/S and M/L (products.json, read 2026-09-21), and the one
// unknown pair returned null for each of them.
// Phase 319: XXXXL joins them. Knix spells its 4XL out (products.json, read
// 2026-09-21: "XS" to "XXXXL" on the On The Go Cotton Scoop Bralette and more),
// and the one unknown label returned null for each of those listings.
//
// Phase 362: read by src/sizeLabelReader.js, and the same labels as before: the
// abbreviated letters, SM, MD and LG, these five pairs, and these one-size
// spellings. The reader recognises more (Med, S/M/L, TU); this scope reads only
// what it read before.
var _scLetterFamilyRe = /^(XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[0-9]X|[0-9]XL)$/;
var _scLetterShortWords = ['SM', 'MD', 'LG'];
var _scLetterPairs = ['XXS/XS', 'XS/S', 'S/M', 'M/L', 'L/XL'];
var _scOneSizeSpellings = ['ONE SIZE', 'OS', 'O/S'];
function _scIsOneSize(label) {
  const read = _scReadSizeLabel(label);
  return read.system === 'one_size' && !read.noise.length && _scOneSizeSpellings.includes(read.text);
}
function _scIsLetterSize(label) {
  const read = _scReadSizeLabel(label);
  if (read.noise.length || read.also) return false;
  if (read.system === 'letter' && !read.letterModifier) {
    if (read.letterSpelling === 'abbreviation') return _scLetterFamilyRe.test(read.letter);
    return read.letterSpelling === 'short' && _scLetterShortWords.includes(read.text);
  }
  if (read.system === 'letter_pair') return _scLetterPairs.includes(read.text);
  return _scIsOneSize(label);
}
// Phase 222: text styles styleModifiers.json already sizes in letters
// (usesOwnSizingTable). A letter-sized listing leaves these as they are,
// since "bralette" says more than "sold in letter sizes" and takes the same
// path. styleClassifier.test.js checks this list against styleModifiers.json.
var _scLetterSizedTextStyles = ['sportsCompression', 'bralette', 'bandeau'];
// Phase 261: one band/cup size the way a selector prints it, e.g. "34DD".
// Deliberately stricter than _scBandCupShapedRe above, which matches a band
// and cup ANYWHERE in a longer label: this one has to be the whole label,
// because readListingBandCupScope() below reads it as the size ordered.
//
// Phase 362: read by src/sizeLabelReader.js, written exactly as before (no
// space, nothing around it), since the band and cup are then split off the
// text below.
function _scIsWholeBandCup(label, cupRe) {
  const read = _scReadSizeLabel(label);
  return read.system === 'band_cup' && !read.noise.length && !read.bandSpaced && !read.cupFirst && !read.cupJoin
    && !read.cupHalf && !read.cupRange && !read.labelSystem && !read.alsoSize
    && read.band >= 26 && read.band <= 59 && cupRe.test(read.cup);
}
var _scWholeBandCupCups = /^(A{1,3}|D{1,3}|[B-CE-O])$/;
var _scNotBandCupVocabularies = [
  { name: 'cup letters only', test: (label) => /^[A-O]{1,4}(\s*[/&-]\s*[A-O]{1,4})?$/i.test(label) },
  // Phase 251: 0 to 25 and 00, not one digit. lululemon sells bras in 2 to 14
  // (read live 2026-09-19), and a listing with a 10 in it used to return null.
  // 26 to 59 never reach this: isBandShaped() returns null first. It stops at
  // 25, not 99, so a bare continental band (70, 75, 80) is never read as one.
  { name: 'numbered sizes', test: (label) => /^(00|[0-9]|1[0-9]|2[0-5])(\s*\([^)]*\))?$/.test(label) },
  { name: 'measurements', test: (label) => /^[0-9]+(\.[0-9]+)?\s*(in|inch|inches|")$/i.test(label) },
];

function readListingSizeScope(listingSizeLabels, pageClusters, bandCupGridFound, sizeLabelAliases) {
  if (bandCupGridFound) return null;
  const labels = [...new Set((listingSizeLabels || []).map((label) => String(label || '').trim()).filter(Boolean))];
  if (!labels.length) return null;
  const isBandShaped = (label) => _scBandCupShapedRe.test(label) || _scIsBareBand(label);
  if (labels.some(isBandShaped)) return null;

  // Phase 294: plus the letter sizes THIS brand declares as its own, from its
  // brands.json size_label_aliases — the same verified-brand-data vocabulary
  // Phase 35 and Phase 42 built for the availability reader
  // (sizeDataExtractor.js parseAlphaSizeToken), read here for the separate
  // question of whether the listing is letter-sized at all.
  //
  // Blush sells its alpha bras XS, S, S+, M, M+, L, XL, XXL. S+ and M+ are
  // real, separately stocked variants and its entry has declared them since
  // Phase 42, but the pattern below does not know them, so "every label is a
  // letter size" was false and the alpha-only Delphine 1/4 Cup Bra kept a
  // band/cup style and was answered 34D. Only labels a brand has declared are
  // read; nothing is pattern-matched into the family.
  const declared = new Set();
  if (sizeLabelAliases) {
    Object.keys(sizeLabelAliases.canonical || {}).forEach((label) => declared.add(label.toUpperCase()));
    [...(sizeLabelAliases.recognized_sizes || []), ...(sizeLabelAliases.recognized_unmapped || [])]
      .forEach((label) => declared.add(String(label || '').trim().toUpperCase()));
  }
  const isLetterSize = (label) => _scIsLetterSize(label) || declared.has(label.toUpperCase());

  let scope;
  if (labels.every(isLetterSize)) {
    if (labels.every((label) => _scIsOneSize(label))) return null;
    scope = { sellsBandCupSizes: false, letterSized: true, vocabularies: ['letter sizes'], labels };
  } else {
    if (labels.some(isLetterSize)) return null;
    const vocabularies = [];
    for (const label of labels) {
      const vocabulary = _scNotBandCupVocabularies.find((candidate) => candidate.test(label));
      if (!vocabulary) return null;
      if (!vocabularies.includes(vocabulary.name)) vocabularies.push(vocabulary.name);
    }
    scope = { sellsBandCupSizes: false, vocabularies, labels };
  }

  const bandRowOnPage = (pageClusters || []).some((cluster) => (cluster || [])
    .filter((item) => isBandShaped(String((item && item.label) || '').trim())).length >= 2);
  if (bandRowOnPage) return null;

  return scope;
}

/**
 * Phase 319: could this option value be a size at all? For content.js
 * readListingMetaSizeLabels(), which reads a Shopify listing's variant titles
 * ("Black / XS") and must tell the size option from a colour option, since
 * the titles carry no option names.
 *
 * A letter size, with or without a cup-depth "+" or "++" after it (Knix's
 * "XS+", Evelyn & Bobbie's "S+"), a band/cup size, a bare band, a numbered
 * size or a measurement. Deliberately NOT cup letters alone: a colour can be
 * spelled in A to O ("Aloe" on Evelyn & Bobbie's Defy Bra, read 2026-09-21).
 * This says only which option to read, never what a size is: the labels it
 * lets through still go to readListingSizeScope() above, which decides alone.
 *
 * @param {string} value
 * @returns {boolean}
 */
function looksLikeSizeOptionValue(value) {
  const text = String(value || '').trim();
  if (!text) return false;
  return _scIsLetterSize(text.replace(/\s*\+{1,2}$/, ''))
    || _scBandCupShapedRe.test(text) || _scIsBareBand(text)
    || _scNotBandCupVocabularies.some((vocabulary) => vocabulary.name !== 'cup letters only' && vocabulary.test(text));
}

/**
 * Phase 261: the mirror of readListingSizeScope() above. That one reads a
 * listing whose words said band/cup and whose sizes say otherwise. This one
 * reads the opposite case: the words named a style styleModifiers.json sizes
 * in letters (bralette, bandeau, compression) and the listing's own selector
 * sells real band/cup sizes.
 *
 * Reproduced live 2026-09-19 on Fruit of the Loom's Wirefree Bralette 2 Pack
 * (amazon.com/dp/B07L3NDNTM and its colour siblings): the selector offers
 * 34A to 42DD beside six letter sizes, 34DD is in stock, and the title says
 * "Bralette". readListingSizeScope() returns null there, correctly — the
 * labels are band-shaped, so the listing is not letter-sized — and the text
 * style stood, sending a 34DD shopper down the letter path to a number out of
 * the brand's alpha_size_table.
 *
 * Gated on the brand's own entry at the call site (content.js,
 * band_cup_selector_overrides_letter_style), not applied to every retailer:
 * whether a band/cup selector should overrule "bralette" in general is a real
 * question about every brand that sells one, and this phase measured one.
 *
 * The bar is deliberately more than a single pair. Two bands and two cups
 * mean a real band/cup selector rather than one stray label in a cluster of
 * letters, and every label has to be a whole band/cup size, so a page mixing
 * letters and bands in one list is left alone.
 *
 * @param {string[]} soldPairs - the band/cup sizes this listing's live
 *   selector offers (content.js's grid.availablePairs)
 * @param {string|null} textStyleKey - the style the listing's words named
 * @returns {{sellsBandCupSizes:true, bandCupSized:true, vocabularies:string[], labels:string[]}|null}
 */
function readListingBandCupScope(soldPairs, textStyleKey) {
  if (!_scLetterSizedTextStyles.includes(textStyleKey)) return null;
  const labels = [...new Set((soldPairs || []).map((pair) => String(pair || '').trim().toUpperCase()).filter(Boolean))];
  if (labels.length < 2) return null;
  if (!labels.every((label) => _scIsWholeBandCup(label, _scWholeBandCupCups))) return null;
  const bands = new Set(labels.map((label) => label.match(/^[0-9]+/)[0]));
  const cups = new Set(labels.map((label) => label.replace(/^[0-9]+/, '')));
  if (bands.size < 2 || cups.size < 2) return null;
  return { sellsBandCupSizes: true, bandCupSized: true, vocabularies: ['band and cup sizes'], labels };
}

// Phase 307: scope-axis styles whose only claim is that the garment is sold
// in clothing sizes (styleModifiers.json: "Garments like this are sold in
// clothing sizes"). The listing's own band/cup sizes contradict that claim
// outright, so they replace it. stickOn and braAccessory were left out: their
// notes are about the garment having no band, which its sizes do not change.
//
// Phase 352 adds them, because a listing sold in two bands and two cups does
// have a band. Of 433 Amazon bras read 2026-09-23, every stickOn or
// braAccessory answer on such a listing was a real bra: Hansca's Deep Plunge
// Bra (32C-40D) and SHENHE's multiway Wings Bra (32B-38D), whose descriptions
// name "adhesive bra" and "silicone bra", and DELIMIRA's full-coverage bra
// (36C-48E). Across 44,849 store-feed products, none of the 187 answered
// stickOn or braAccessory sells band/cup sizes, so none moves. A stick-on sold A34 to D34 on one band, like
// Hunkemoller's Adhesive Bra 104197, stays under the two-band bar.
var _scClothingSizedScopeStyles = ['builtInBraTop', 'stickOn', 'braAccessory'];
// One band/cup pair, any cup this project's ladders spell: Curvy Kate sells
// FF, GG, HH and JJ, which _scWholeBandCupRe above does not read.
// Phase 362: read by src/sizeLabelReader.js (_scIsWholeBandCup()); any cup name
// of up to four letters.
var _scBandCupPairCups = /^[A-O]{1,4}$/;

/**
 * Phase 307: a garment with a bra built in, sold in band/cup sizes.
 *
 * builtInBraTop answers "Not a bra size: garments like this are sold in
 * clothing sizes". Read live 2026-09-21, two are not: Fleur du Mal's Jersey
 * Built-In Bra Cami is made 32A to 38D, and Curvy Kate's Scantilly Mirage
 * Wired Plunge Slip Dress 30E to 40J. A band/cup size is exactly what those
 * shoppers order, so the listing's own sizes decide, the same way Phase 261's
 * readListingBandCupScope() above lets them decide over "bralette".
 *
 * Not gated on the brand: the style's own note is the claim being tested, and
 * it is false for any listing this returns non-null for. The bar is Phase
 * 261's, two bands and two cups, every label a whole band/cup size.
 *
 * Phase 304's rule for when builtInBraTop is named is not touched: this runs
 * after classification, on the style it produced.
 *
 * @param {string[]} soldPairs - the band/cup sizes this listing is made in
 *   (the store's own variant list, or the live selector's pairs)
 * @param {string|null} textStyleKey - the style the listing's words named
 * @returns {{sellsBandCupSizes:true, bandCupSized:true, vocabularies:string[], labels:string[]}|null}
 */
function readClothingSizedStyleBandCupScope(soldPairs, textStyleKey) {
  if (!_scClothingSizedScopeStyles.includes(textStyleKey)) return null;
  const labels = [...new Set((soldPairs || []).map((pair) => String(pair || '').trim().toUpperCase()).filter(Boolean))];
  if (labels.length < 2) return null;
  if (!labels.every((label) => _scIsWholeBandCup(label, _scBandCupPairCups))) return null;
  const bands = new Set(labels.map((label) => label.match(/^[0-9]+/)[0]));
  const cups = new Set(labels.map((label) => label.replace(/^[0-9]+/, '')));
  if (bands.size < 2 || cups.size < 2) return null;
  return { sellsBandCupSizes: true, bandCupSized: true, vocabularies: ['band and cup sizes'], labels };
}

/**
 * Phase 220: a classification with the listing's own sizes applied.
 *
 * When readListingSizeScope() found the listing sells no band/cup size, the
 * primary style becomes `listingNotBandCup`, which styleModifiers.json marks
 * out of scope. The style the words named is kept as the first attribute,
 * so a report still shows what the text said.
 *
 * A style already on the scope axis is left as it is: "stick-on" or "bra
 * accessory" says more than "not sold in band and cup sizes", and both end
 * in the same out-of-scope answer.
 *
 * Phase 222: when the scope is `letterSized`, the primary style becomes
 * `listingLetterSized` instead, which styleModifiers.json sends down the
 * letter-size path. A text style already sized in letters (bralette,
 * bandeau, compression) is left as it is, for the reason above. So is a
 * listing whose words named no style at all: letter sizes say nothing about
 * whether a product is a bra, and fashionforms.com's letter-sized no-style
 * listings (read 2026-09-14) are concealers, petals, straps, a cami and a
 * panty, which "this bra is sold in letter sizes" would misdescribe. The band/cup
 * style the words named is the evidence that this is a bra.
 *
 * Phase 311: except a listing whose own name says it is a bra
 * (nameIsForABra(), Phase 304's rule: the last garment noun before " with ",
 * " - " or a comma). The name is the same evidence the style would have
 * been. Read live 2026-09-21 on Bluebella: most of its bras sold only in
 * letter sizes name no style in their words ("Latex Bra", "Pearl Bra",
 * "Salome Open Heart Bra"), and were answered 32D. Fashion Forms' no-style
 * listings above are named for a concealer, a petal, a strap, a cami and a
 * panty, so they are still left alone.
 *
 * Takes and returns the {styleKey, ambiguous, styleAttributes} shape the
 * sizing cache stores, so a cached classification is handled like a fresh one.
 *
 * @param {object} classification
 * @param {object|null} scope
 * @param {{productName?:string}} [options] - the listing's own product name
 */
function applyListingSizeScope(classification, scope, options) {
  if (!scope || !classification) return classification;
  // Phase 307: except a builtInBraTop listing sold in band/cup sizes
  // (readClothingSizedStyleBandCupScope() above), whose style claimed only
  // that it was sold in clothing sizes.
  const clothingSizedClaimContradicted = !!scope.bandCupSized
    && _scClothingSizedScopeStyles.includes(classification.styleKey);
  if (AXIS_OF_STYLE_KEY[classification.styleKey] === 'scope' && !clothingSizedClaimContradicted) return classification;
  if (scope.letterSized && _scLetterSizedTextStyles.includes(classification.styleKey)) return classification;
  // Phase 426: or whose own category names it a bra (its Shopify record's tags
  // or type, src/pageGate.js categoryNamesABra(): Livy's "TRIANGLE PALM
  // FICTION", tagged "soutien-gorge"), the same evidence again.
  if (scope.letterSized && !classification.styleKey
    && !nameIsForABra(String((options && options.productName) || '').toLowerCase())
    && !(options && options.categoryIsABra === true)) return classification;
  // Phase 260: content.js builds a brandSized scope only for a listing sold
  // in bare numbers by a brand that declares its numbers are its own brand
  // sizes, so it replaces any text style, including none: the numbers, not
  // the words, say what is ordered.
  // Phase 261: a bandCupSized scope is built only for a letter-sized text
  // style (readListingBandCupScope() above checks that itself), so it always
  // has one to replace, and the word the listing used stays as the first
  // attribute the same way every other scope keeps it.
  const scopeStyleKey = scope.bandCupSized ? 'listingBandCupSized'
    : (scope.brandSized ? 'listingBrandSized' : (scope.letterSized ? 'listingLetterSized' : 'listingNotBandCup'));
  const textStyle = [];
  if (classification.styleKey) {
    const axis = AXIS_OF_STYLE_KEY[classification.styleKey];
    const axisDef = STYLE_AXES.find((candidate) => candidate.axis === axis);
    textStyle.push({ axis, styleKey: classification.styleKey, label: axisDef ? axisDef.keys[classification.styleKey].label : null });
  }
  return {
    ...classification,
    styleKey: scopeStyleKey,
    ambiguous: false,
    primaryAxis: 'scope',
    unresolvedAxis: null,
    tiedBetween: [],
    styleAttributes: textStyle.concat(classification.styleAttributes || []),
    listingSizeScope: scope,
  };
}

// Phase 507: "girls", "girls'", "girl's" as a whole word. Not "girl" alone, and
// never inside a longer word ("Skinnygirl", "Girlfriend Collective").
var _scGirlsWord = /(^|[^a-z])(girls|girl['\u2019]s|girls['\u2019])(?![a-z])/i;
// "Kids", "kids'", "kid's": counted in a bra's title only.
var _scKidsWord = /(^|[^a-z])(kids|kid['\u2019]s|kids['\u2019])(?![a-z])/i;
// Phase 521 (Fix E, the 1.1.0 audit's F4.11, the coordinator's decision under Dan's go-ahead of 2026-11-24): Kids, Toddler,
// Baby, Infant, Little Kids or Big Kids, in a level of the product's own category or a word of its title, is a girls' bra
// listing (507's refusal, no new words). "Baby" naming a colour ("Baby Pink"), a doll or a bump is not a child; "Teen" and
// "Juniors" stay out (507.5); the address and a store's menu count for nothing (507.4).
var _scChildrenWord = /(^|[^a-z])(kids|kid['\u2019]s|kids['\u2019]|toddlers?|toddlers['\u2019]|toddler['\u2019]s|infants?|infants['\u2019]|infant['\u2019]s|little kids|big kids)(?![a-z])/i;
var _scBabyWord = /(^|[^a-z])(baby|babies|babies['\u2019]|baby['\u2019]s)(?![a-z])/i;
var _scBabyNotChild = /(^|[^a-z])baby[\s-]+(blue|pink|yellow|green|purple|lilac|lavender|peach|rose|coral|mint|sage|grey|gray|white|beige|brown|doll|dolls|bump|breath|powder)(?![a-z])/gi;
// In a title "Baby" is a word of many colour names ("Sugar Baby", Felina's, on the retailer benchmark's walmart-957753602):
// there it counts only as the title's first word or just before a children's word ("Baby Girls' Bralette").
var _scBabyInTitle = /^\s*(baby|babies|baby['\u2019]s)(?![a-z])|(^|[^a-z])(baby|babies|baby['\u2019]s)[\s-]+(girls?|girls['\u2019]|girl['\u2019]s|boys?|boys['\u2019]|boy['\u2019]s|training)(?![a-z])/i;
function _scNamesChildren(text, inTitle) {
  const t = String(text || '').replace(_scBabyNotChild, ' ');
  return _scChildrenWord.test(t) || (inTitle ? _scBabyInTitle.test(t) : _scBabyWord.test(t));
}
// An address names girls in one of its own words, split on / - _ . and
// spaces ("/s/laura-ashley-ls-girls-bra/9012602", "/s/roxy-rx-girls/9059449").
function _scPathSaysGirls(pathText) {
  return String(pathText || '').toLowerCase().split(/[\/\-_.\s%,+]+/).some((word) => word === 'girls' || word === 'girl');
}

/**
 * Phase 507 (Dan's answers, docs/archive/ANSWERS_507.md and ANSWERS_507_GIRLS.md,
 * 2026-11-15): is this listing a girls' bra? The first that says girls decides:
 *   1. the store's category (its breadcrumb, a JSON-LD BreadcrumbList, its
 *      product type or tags): Nordstrom Rack files Dreamwear's girls' packs
 *      under "Home > Kids > Girls' Clothing > Underwear, Socks & Bras > Bras";
 *   2. the address ("/s/laura-ashley-ls-girls-bra/9012602");
 *   3. the title, where "girls" alone is enough and "Kids'" in a bra's title
 *      counts as girls' (Rack titles them "Laura Ashley Kids' 3-Pack Lace Trim Bras").
 * Phase 521 (F4.11): and Kids, Toddler, Baby, Infant, Little Kids or Big Kids in
 * the category or the title (not "Baby Pink"). The address and a store's menu
 * still count for nothing, and neither does "juniors" or "teen": SO (Kohl's) and
 * Arizona Body (JCPenney) are juniors' labels
 * sized as women's. content.js asks this only of a page the gate already read
 * as a bra page, so "a bra's title" is the product's own name.
 *
 * @param {{categoryText?:string, path?:string, title?:string}|null} signals
 * @returns {{by:'category'|'address'|'title'}|null}
 */
function readGirlsListing(signals) {
  if (!signals) return null;
  const { categoryText, path, title } = signals;
  if (_scGirlsWord.test(String(categoryText || '')) || _scNamesChildren(categoryText)) return { by: 'category' };
  if (_scPathSaysGirls(path)) return { by: 'address' };
  const name = String(title || '');
  if (_scGirlsWord.test(name) || _scNamesChildren(name, true)) return { by: 'title' };
  return null;
}

/**
 * Phase 507: a girls' listing's style is girlsSizes, whatever its words said
 * (styleModifiers.json answers it out of scope, with Dan's words). The words'
 * own style stays as the first attribute, as applyListingSizeScope() keeps it.
 */
function applyGirlsListing(classification) {
  const base = classification || {};
  const textStyle = [];
  if (base.styleKey && base.styleKey !== 'girlsSizes') {
    const axis = AXIS_OF_STYLE_KEY[base.styleKey];
    const axisDef = STYLE_AXES.find((candidate) => candidate.axis === axis);
    textStyle.push({ axis, styleKey: base.styleKey, label: axisDef ? axisDef.keys[base.styleKey].label : null });
  }
  return {
    ...base,
    styleKey: 'girlsSizes',
    ambiguous: false,
    primaryAxis: 'scope',
    unresolvedAxis: null,
    tiedBetween: [],
    styleAttributes: textStyle.concat(base.styleAttributes || []),
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { classifyStyle, classifyStyleAxes, readListingSizeScope, looksLikeSizeOptionValue, readListingBandCupScope, readClothingSizedStyleBandCupScope, applyListingSizeScope, readGirlsListing, applyGirlsListing, CATEGORY_KEYWORDS, STYLE_AXES, AXIS_OF_STYLE_KEY };
}
