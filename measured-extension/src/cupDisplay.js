/**
 * Measured — a brand's own cup letters, for DISPLAY ONLY
 *
 * Roadmap item 3a, Phase 134 (Knix). Phase 140 added Hanro and Montelle, and
 * recorded why Leonisa and Honey Birdette need nothing here.
 *
 * Every size this project computes is in its own letters (CUP_LETTERS), and it
 * has to stay that way: getSisterSizes() indexes CUP_LETTERS and throws on a
 * letter it does not know, the style cup-shift audit does its arithmetic on
 * CUP_LETTERS, and sizeAvailability.js steps the same ladder. Phase 129 said so
 * when it declined to return Knix's own letter from calculateBrandSize().
 *
 * So nothing here feeds back into a calculation. It takes a finished size and
 * returns a STRING, the label as the brand itself prints it, and popup.js
 * calls it only when writing text to the screen. No module in the engine
 * requires this file, and cupDisplay.test.js checks that by reading their
 * source.
 *
 * WHY THIS IS NOT cupLadder.js. That module reads `cup_ladder`, and a
 * `cup_ladder` declaration changes more than display: brandFormula.test.js's
 * misfit record and styleAdjustment.test.js's cup-shift audit both hold a
 * declaring brand out, or read its `cup_range` through it. Declaring one on
 * Knix would move both. This reads its own key, `cup_display`, which nothing
 * else reads.
 *
 * WHY A LOOKUP AND NOT AN OFFSET. Knix's A is our AA, so it looks like a
 * one-letter offset, but it is not one. Knix sells E/DDD and F where this
 * project goes straight from DDD to G, so the two ladders meet again at G and
 * H. An offset of one would show our G as Knix's F, which is a smaller cup.
 *
 * A SUBSTITUTION IS THE SAME LOOKUP, WITH NOTHING TO ADAPT (Phase 140). Hanro
 * and Montelle print our A, B, C, D, G and H unchanged and swap in a bare E
 * for our DD and a bare F for our DDD. Pairing by position covers that with
 * no new code: a letter both ladders share is paired with itself. What had to
 * be decided was only how far each brand's pairing reaches, and that is each
 * brand's own live catalogue, not cupLadder.js's shared key (see below).
 *
 * WHY LEONISA AND HONEY BIRDETTE DECLARE NOTHING. They sell `DD/E` and
 * `DDD/F`: our letter first, then the other reading. Every letter this module
 * would show for them is already the first reading of exactly one real option
 * and of no other, so the shopper finds it as printed. Pinned against their
 * live options in cupDisplay.test.js, and recorded in each entry's
 * `cup_display_not_needed`.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as src/*.js.
 */

/**
 * Paired by position: `theirs[i]` is how the brand prints `ours[i]`.
 *
 * KNIX. `theirs` is Knix's cup list exactly as its size guide and its real
 * WingWoman Contour Bra variants print it (28A through 48H, read 2026-09-12).
 * `ours` is what this project's calculateCupSize() gives for each of those
 * cups' published busts at every band from 28 to 42. cupDisplay.test.js
 * re-derives both from brands.json rather than trusting this copy.
 *
 * Knix's `DDD` is not a letter on its own. It only appears inside `E/DDD`, and
 * that cup is our DD. The `DDD` of this project is Knix's `F`.
 *
 * HANRO. Its live catalogue (shop.hanrousa.com, 169 bras, read 2026-09-12)
 * sells A, B, C, D and a bare E, and nothing past E: no DD, no F. So the
 * pairing stops at E. cupLadder.js's shared `e_f_for_dd_ddd` key reaches H
 * because Montelle and Simone Perele evidence it, but a Hanro F would be a
 * name Hanro never printed, and our DDD stays DDD rather than being given one.
 *
 * MONTELLE. Its live catalogue (montelleintimates.com, 229 bras, read
 * 2026-09-12) sells A, B, C, D, E, F, G and H, and no DD or DDD anywhere. Its
 * own Cup Conversion table puts its E and F in the US DD and DDD rows, and
 * its G and H in the US G and H rows.
 *
 * TORRID (Phase 143). An INSERTION, not a substitution: Torrid prints B to DDD
 * as ours, then an F between DDD and G, so its F, G and H are our G, H and I.
 * This is Torrid's cup_ladder (`f_between_ddd_and_g`, Phase 134) turned round,
 * and cupDisplay.test.js pins the two as the same pairing. Its bra size chart
 * and two live PDPs (read 2026-09-12) print B, C, D, DD, DDD, F, G and H glued
 * to the band ("40F"), and nothing past H. So our I is shown as Torrid's H,
 * and our J and above stay in our letters. Before this, a Torrid shopper at
 * our 40G read "40G", which on Torrid's own options is the next cup up.
 *
 * CACIQUE / LANE BRYANT (Phase 144). An insertion, not a substitution: B to
 * DDD are ours unchanged, then Cacique prints an F between DDD and G, so from
 * our G upward every Cacique letter is one BEFORE ours, and its K is our L.
 * Derived from its own `cup_ladder` (f_between_ddd_and_g_through_k), whose
 * pairing is read off an inch value per letter in Cacique's calculator source
 * (2=B ... 12=K). cupDisplay.test.js pins this table to that key and to the
 * calculator table in brands.json, and runs every in-range size through it.
 * It stops at both ends of what Cacique sells: our AA and A have no Cacique
 * name (Cacique starts at B), and our M, N and O none past its K.
 */
var CUP_DISPLAY_VOCABULARIES = {
  knix: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E/DDD', 'F', 'G', 'H'],
  },
  hanro: {
    ours:   ['A', 'B', 'C', 'D', 'DD'],
    theirs: ['A', 'B', 'C', 'D', 'E'],
  },
  montelle: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  torrid: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
    theirs: ['B', 'C', 'D', 'DD', 'DDD', 'F', 'G', 'H'],
  },
  cacique_lane_bryant: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L'],
    theirs: ['B', 'C', 'D', 'DD', 'DDD', 'F', 'G', 'H', 'I', 'J', 'K'],
  },
  // CURVY KATE (Phase 187). UK letters, cupLadder.js's `uk` key read from D, where
  // Curvy Kate starts. Its two stores (curvykate.com, 100 own-label bras, and
  // us.curvykate.com, 97, read 2026-09-13) print D, DD, E, F, FF, G, GG, H, HH, J,
  // JJ and K glued to the band ("30FF"), and nothing past K. So a Curvy Kate K is
  // our O, the top of CUP_LETTERS. Our B and C, which it does not sell, stay ours.
  curvy_kate: {
    ours:   ['D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
  },
  // BRAVISSIMO (Phase 187). The same UK pairing from D to K. Its US store
  // (bravissimo.com/us/, 41 own-label bras, read 2026-09-13) also sells KK and L,
  // which are our P and Q, past the end of CUP_LETTERS. Neither gets shown, since
  // no size this project computes reaches them. But a glued "30L" parses as OUR L,
  // three cups smaller, so both are listed as `unread`: the stock check refuses
  // them rather than reading them as ours.
  bravissimo: {
    ours:   ['D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
    unread: ['KK', 'L'],
  },
  // POUR MOI (Phase 187), for its UK-lettered listings (pour_moi, reached by name
  // on Bare Necessities and pourmoi.co.uk). The `uk` pairing from B to J, and an A
  // the brand's own US store table puts on US A, which `uk` does not carry. Bare
  // Necessities' 16 Pour Moi bras (read 2026-09-13) print A to J as a separate Cup
  // Size option, and nothing past J. pour_moi_us_store prints our letters and
  // declares nothing here.
  pour_moi: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J'],
  },
  // FLEUR DU MAL (Phase 187). Its `us_f_for_ddd` pairing, with the A it also
  // sells. fleurdumal.com's 185 bras (read 2026-09-13) print A, B, C, D, DD, F and
  // G, glued and mostly lower case ("34dd"), and no DDD, E or H. Its F is our DDD;
  // its G is our G. Our H and above stay ours.
  fleur_du_mal: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'F', 'G'],
  },
  // SIMONE PERELE, CUUP AND NATURANA (Phase 187). Each is the shared
  // `e_f_for_dd_ddd` substitution, reaching only what that brand's own catalogue
  // prints, as Hanro's and Montelle's keys do (Phase 140). Read 2026-09-13:
  // us.simone-perele.com, 648 bras with a Cup option, A to H with bare E and F and
  // no DD or DDD; shopcuup.com, all 17 wired bras A to H, the same; naturana.com,
  // 162 bras, A to G, no DD or H. Naturana's own table and this key part at EU H
  // (the entry's known_divergence_outside_the_sold_range), which is why its key
  // stops at G.
  simone_perele: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  cuup: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  naturana: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  },
  // JOURNELLE (Phase 236). The same shared substitution, reaching what its own
  // label sells. Read 2026-09-14: www.journelle.com, the 118 band/cup products of
  // vendor Journelle, bands 30-42 with cups A to H, bare E and F and no DD or DDD.
  journelle: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  // LE MYSTÈRE (Phase 353). The same substitution as Journelle's, carried on to
  // its I and J. Every letter is the brand's own statement: its size modal's
  // DIFFERENCE | SIZE table prints 5 as "DD/E", 6 as "DDD/F", then 8, 9 and 10
  // as H, I and J, and its older options print "E / DD", "F / DDD" and
  // "G / DDDD" (brands.json le_mystere.cup_rule, Phase 218). Its band is this
  // project's own (162 bodies replayed, 0 differences), so these letters name
  // the same body. Read 2026-09-22: lemystere.com, 70 band/cup bra listings with
  // an E or F option in stock or not, 426 of those sizes in stock, all dropped
  // from the grid before this. `alsoReads` is its older joined spelling, which
  // is read and never shown: what is shown is the plain letter its current
  // options print.
  le_mystere: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
    alsoReads: { 'E/DD': 'DD', 'F/DDD': 'DDD', 'G/DDDD': 'G' },
  },
  // AGENT PROVOCATEUR (Phase 187). Its `uk_through_f` key, which stops at F on
  // purpose. Its US store (15 bras, read 2026-09-13) prints A to G glued, G on two.
  // Nothing the brand prints converts its G (our H or our I), so G is not shown for
  // any size and is `unread` on the stock check, never read as our G.
  agent_provocateur: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E', 'F'],
    unread: ['G'],
  },
  // SCULPTRESSE (Phase 198), for its UK-lettered listings (sculptresse, reached by
  // name on Bare Necessities). The `uk` pairing from D, where it starts. Bare
  // Necessities' 13 Sculptresse bras (read 2026-09-13) print D to K as a separate Cup
  // Size option, so its K is our O. One bra, the Dream Comfort, also prints L and N at
  // band 36: US letters for UK HH and JJ (brands.json sculptresse.off_ladder_letters),
  // so they are neither listed nor refused, and read as printed. Panache's own US store
  // opens in our letters and reaches `panache` by host, which declares nothing here.
  sculptresse: {
    ours:   ['D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
  },
  // HONEYLOVE WITH ITS SIZING MENU ON UK (Phase 210). Declared by no brand entry:
  // siteAdapters.js's sizeSystemToggle names it for Honeylove's own store while the
  // page's Sizing <select> shows UK. The pairing is Honeylove's own cup table in its
  // storefront bundle (l10n, case "UK"): A to DD as ours, DDD to E, G to F, H to FF,
  // I to G. It is cupLadder.js's `uk` pairing, and the store's UK page (read
  // 2026-09-13) prints A B C D DD E F for the US A B C D DD(E) DDD(F) G. Our letters
  // H, J and K, which a UK ladder also prints for other cups, are past that table,
  // so they are refused rather than read as ours.
  honeylove_uk: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G'],
    unread: ['H', 'J', 'K'],
  },
  // THIRDLOVE (Phase 283), READ-SIDE ONLY, AND DECLARED BY NO BRAND ENTRY:
  // siteAdapters.js's variantFeedCupVocabulary names it for ThirdLove's own two
  // hosts, and only while reading that store's Shopify variant list for which
  // band and cup combinations are in stock. brands.json's thirdlove entry is not
  // touched, so the popup still shows a ThirdLove shopper this project's own
  // letters, which ThirdLove's selector prints beside its own ("E (DD)").
  //
  // The pairing is ThirdLove's own, stated on its product pages and recorded in
  // brands.json under alpha_size_table.cup_letter_note and
  // _cup_letter_flag_retracted: its cup selector prints "E (DD)", "F (DDD)",
  // "G (DDDD)" and "H (DDDDD)", so its E and F are our DD and DDD and its G and
  // H are ours. Read live again 2026-09-20 on the Smooth Lace Wireless Minimizer
  // and the 24/7 Classic Uplift Plunge: the same labels, and the variant list's
  // own Size option uses the bare letters ("32E", "34H").
  //
  // WHY THIS IS NOT THE cup_ladder THE ENTRY DELIBERATELY DOES NOT DECLARE.
  // brands.json's _cup_ladder_considered_not_declared refuses a ThirdLove ladder
  // because ThirdLove sells half cups (A½ to E½) as real, separately stocked
  // sizes, and a ladder that cannot name them would half-answer for a brand
  // whose neighbours it answers for. That objection is about naming every size
  // ThirdLove sells. This table is asked a narrower question: which of the sizes
  // THIS PROJECT CAN COMPUTE are in stock. CUP_LETTERS has no half steps at all,
  // so no calculated size is ever a half cup, and a half-cup variant is skipped
  // rather than left unnamed (src/shopifyVariantFeed.js). Nothing here is read
  // by the display layer, the cup-shift audit or the misfit record.
  //
  // It stops at H, the top of the entry's own cup_range and of the 204-product
  // catalogue sweep recorded there. The entry's note says ThirdLove labels cups
  // AA to I; an I is left out rather than assumed, so a listing that ever prints
  // one refuses the read (below) instead of being guessed at.
  thirdlove: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  // SKIMS (Phase 338). Its `cup_ladder` (us_f_for_ddd_aa_through_h) turned
  // round, and cupDisplay.test.js pins the two as the same pairing. One letter
  // differs from ours: SKIMS prints F where this project prints DDD, and
  // everything else is ours meaning ours.
  //
  // The letters are exactly the ones SKIMS's own live catalogue prints. Read
  // 2026-09-22 across every bra listing in its sitemap: of 215 SKIMS-own
  // band/cup listings, 213 sell AA, A, B, C, D, DD, F, G and H and nothing
  // past H. AA is on 17 of them and H on 68, which is why the pairing reaches
  // both ends rather than stopping where the shared us_f_for_ddd key does.
  //
  // WHAT THIS COSTS ON THE OTHER TWO, measured rather than smoothed. Those two
  // listings are a retired label vintage printing DDD and DDDD where the rest
  // print F and G (same SKUs; no listing prints both vintages). Their DDD is
  // not in `theirs`, so it is left exactly as printed and reads as our DDD --
  // which is right, since both vintages ship -DDD. Their DDDD needs no entry
  // here either: sizeDataExtractor.js's _sdeCupSynonyms has spelled the
  // four-D cup G since Phase 283, project-wide, so their cup ROW already reads
  // A, B, C, D, DD, DDD, G, H -- every letter right. Confirmed live on
  // 2026-09-22: the page's own controls are A B C D DD DDD DDDD H and the grid
  // built from them carries G.
  //
  // What those two do lose is the STOCK read, and by a different route: the
  // variant readers parse a band and at most three cup letters, so "32 DDDD"
  // in the ProductGroup is refused, and one unread size refuses the whole
  // listing rather than answering with a hole in it. So they keep exactly the
  // answer they had before this phase. That asymmetry -- one parser knows the
  // four-D cup and the other does not -- is older than this phase and is
  // recorded in the entry rather than widened here, since the shared parser
  // serves five other stores.
  //
  // What does change on them is the NAME SHOWN: a shopper at our DDD is told
  // "32F" on a page printing "32DDD". Both were out of stock in every size on
  // 2026-09-22. Fixing that needs a per-listing vintage read, which no other
  // brand in this file has needed.
  //
  // Run over SKIMS's whole live catalogue on 2026-09-22, this pairing reads
  // 221 of its 223 band/cup listings (9,368 sizes, 6,822 of them in stock) and
  // refuses those two. Without it, every one of the 223 refuses on its F.
  skims: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H'],
  },
  // GLAMORISE (Phase 364). cupLadder.js's us_f_for_ddd_a_through_k, reaching
  // what its own chart prints, A to K: its F is this project's DDD, and every
  // other letter is ours. Its catalogue sells B to K; the chart prints A. Read
  // on 2026-09-26 on glamorise.com's size chart, fit guide, calculator data and
  // products.json (brands.json glamorise.cup_display). Nordstrom and Amazon print
  // the same letters. JCPenney prints Glamorise's F as DDD, one for one, and is
  // declared a host printing this project's letters (siteAdapters.js), so this
  // key is not read there.
  glamorise: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H', 'I', 'J', 'K'],
  },
  // CHANTELLE (Phase 367). Its own cup_letter_mapping (Phase 121, from the
  // brand's own shipped renderer, "E (DD)", "F (DDD)", "G (DDDD)", its category
  // facet and its calculator): E is this project's DD, F our DDD, G our G (the
  // four-D cup), and A to D and H to J ours unchanged. Its stock runs A to J.
  // Phase 121 declined the shared e_f_for_dd_ddd key because it stops at H and
  // Chantelle sells I and J; this key runs to J. Nordstrom prints Chantelle's
  // bare letters ("34 E", "34 F"), which nothing read before (Phase 366's five
  // Nordstrom Chantelle cases). Chantelle's own store prints "E (DD)", whose
  // bracket is read first, as before (readSelectorLabel()).
  chantelle: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
  },
  // HARPER WILDE (Phase 367). Its letters are this project's, position for
  // position (its fit quiz's ladder AA A B C D E F G H I J reads E as DD and F
  // as DDD, brands.json harper_wilde.sizing_systems.vocabulary_note), so a size
  // is shown as it is. What this adds is reading: its own store prints "DD/E"
  // and "DDD/F", and Nordstrom prints its DD as "32 E" on 8126393, none of which
  // read before. Declared once Phase 361's review test found its labels
  // ordinary (verdict (a), 2,127 fit ratings, 77.1% true to size): the band was
  // why it was left unresolved, not the letters.
  harper_wilde: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J'],
    alsoReads: { E: 'DD', F: 'DDD', 'DD/E': 'DD', 'DDD/F': 'DDD', 'E/DD': 'DD', 'F/DDD': 'DDD' },
  },
  // BROOKS (Phase 364). cupLadder.js's `uk` pairing, reaching what Brooks
  // prints: its own calculator runs A, B, C, D, DD, E, F, FF, G as consecutive
  // one-inch steps (brands.json brooks.calculator_sweep), so with Brooks's band
  // labels taken as ordinary (Dan's rule; its reviews pass Phase 361's test,
  // (a)) its E is our DDD, F our G, FF our H and G our I: reading 1 of Phase
  // 147. `uk` itself starts at B; Brooks's A is our A, as B to DD are. Its
  // grouped cups (AB, CD, DDE, FFF) are declared beside the vocabulary in the
  // entry and read by readSelectorCupGroup().
  //
  // Phase 521 (Fix E, the 1.1.0 audit's F1.7, the coordinator's decision under Dan's go-ahead of
  // 2026-11-24: never US letters at a brand whose own letters differ): past its G (our I), the
  // declared `uk` ladder's own letters, GG for our J and on to K for our O, so a size, its sister
  // sizes and a tag read back are in Brooks's letters (it showed "34J" beside "36G, your 36I").
  // Its record already rates a cup past DD Good Match at most (cup_letters_unresolved).
  brooks: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
    // The first of ours named by the ladder rather than Brooks's own published sequence (the scanner
    // never reads a tag in these letters as her US label: Brooks's J is our M).
    ladderFrom: 'J',
  },
  // LISE CHARMEL, HUIT AND PASSIONATA (Phase 364). cupLadder.js's
  // e_f_for_dd_ddd, each reaching what the brand sells: Lise Charmel D to H
  // (its chart's own "CUP DD = CUP E", "CUP DDD = CUP F"), Huit A to F,
  // Passionata A to G. Each was held back only because its band sat above this
  // project's, which Dan's rule settles (brands.json, each entry's cup_ladder).
  lise_charmel: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  huit: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F'],
  },
  passionata: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  },
  // AUBADE (Phase 368). cupLadder.js's e_f_for_dd_ddd, A to H, every letter its
  // US store sells (12,984 variants, 2026-09-27): its own PDP size guide prints
  // one bust grid under FR and US columns, E beside US DD and F beside US DDD,
  // G and H the same (brands.json aubade.cup_ladder).
  aubade: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
  },
  // KINDRED BRAVELY (Phase 426). Its own Fit Guide's letters, one per inch,
  // B to K, its E our DD and its F our DDD (brands.json
  // kindred_bravely.cup_display). Read only on its Fit option's cups.
  kindred_bravely: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'],
    theirs: ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'],
  },
  // SWEATY BETTY (Phase 370). Its US store prints this project's letters with
  // the UK letter beside two of them, "32DD/E" and "32DDD/F", then "32G", and
  // its UK store (the same host, no /us in the path) prints the same garments
  // "32DD", "32E" and "32F". Its own "International Cup Conversion Chart"
  // (/us/size-guide, read 2026-09-27) pairs them: UK DD = US DD/E, UK E = US
  // DDD/F, UK F = US G. So a bare E is our DDD and a bare F our G, on either
  // path. A to D are the same in every system. Shown in our letters, the
  // Leonisa and Honey Birdette reasoning: each of our letters is the first
  // reading of exactly one of its US labels ("34DD" of "34DD/E"), so she finds
  // it as printed; what this adds is reading its spellings.
  sweaty_betty: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    alsoReads: { 'DD/E': 'DD', 'DDD/F': 'DDD', E: 'DDD', F: 'G' },
  },
  // DITA VON TEESE (Phase 370). Its letters are this project's, A to I: its
  // store prints "32DD/E" and "32DDD" (1,826 band/cup variants, Phase 269), and
  // its own size guide's data prints DD_E and DDD_F under its US heading and,
  // over the same columns, E and F under France and Europe (the modal's
  // cupFREUR list), so its E is our DD and its F our DDD. Nordstrom prints the
  // brand's DD as "E" and its DDD as "F" and says so on every size ("40E US,
  // 40DD US & UK"; "38F US, 38DDD US", read 2026-09-27). Shown as ours.
  dita_von_teese: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
    alsoReads: { 'DD/E': 'DD', E: 'DD', 'DDD/F': 'DDD', F: 'DDD' },
  },
  // CORTLAND INTIMATES (Phase 377), reading only, the Dita Von Teese handling.
  // Its letters are this project's, A to H (ragoshapewear.com, 58 band/cup
  // pages, read 2026-09-28), and it spells its DD and DDD its own way: labels
  // "36DD/E" and "36DDD/F" on three styles and in Amazon's titles, copy "Sizes
  // 34C to 46F" on a bra sold to 46DDD, every SKU coding DD as E and DDD as F.
  // Shown as ours.
  cortland_intimates: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
    alsoReads: { 'DD/E': 'DD', E: 'DD', 'DDD/F': 'DDD', F: 'DDD' },
  },
  // DOMINIQUE INTIMATES (Phase 433, the final audit's M-1), reading and display
  // only. Its letters run A, B, C, D, DD/E, F, G, H, I with no DDD (Phase 275's
  // record, from its store, its Amazon chart and Nordstrom's labels), so its E
  // and DD/E are our DD and its F our DDD; our DDD is shown as its F, the label
  // on its listings. Kohl's prints DD, E, F, G, H and I in one cup row.
  dominique_intimates: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H', 'I'],
    alsoReads: { 'DD/E': 'DD', E: 'DD' },
  },
  // COSABELLA (Phase 504), reading and display, the Dominique handling. Its US
  // letters run A, B, C, D, DD/E, F, G, H, I with no DDD: its own Bra Size Chart
  // prints USA DD/E over UK DD, USA F over UK E, USA G over UK F, USA H over UK FF
  // and USA I over UK G, and its own calculator steps D, DD/E, F, G, H, I an inch
  // apart (brands.json cosabella.cup_display). So its DD/E (TJ Maxx and Marshalls
  // print it 'E') is our DD and its F our DDD; our DDD is shown as its F.
  cosabella: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H', 'I'],
    alsoReads: { 'DD/E': 'DD', E: 'DD' },
  },
  // MARIE JO (Phase 370). Its US store sells A to DDD in this project's
  // letters. Every one of its 8,792 SKUs prints four sizes (EU, UK, FR, US), and
  // on all of them EU and UK E is US DD and F is US DDD (1,541 and 372 SKUs),
  // the pairing its store's own conversion map states too. Amazon prints its
  // EU letters on inch bands ("32E", "38F"), so those are read as ours.
  marie_jo: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'DDD'],
    alsoReads: { E: 'DD', F: 'DDD' },
  },
  // MARLIES DEKKERS (Phase 374). Its own conversion chart (HTML, its US size
  // guide, read 2026-09-28) pairs EU E, F, G with US DD, "DDD/E", F and UK DD,
  // E, F; through the EU letters (international_cup_conversion) those are our
  // DD, DDD and G, and its /en-us buttons print exactly that ("32DDD/E" on
  // 70F, "32F" on 70G). Our G is shown as its F, the label on its page; our
  // DDD as "DDD", the first reading of its "DDD/E" (the Sweaty Betty
  // handling). A bare E (its UK path) is our DDD. A bare G is unread: its 2025
  // chart made US G its EU G, today's makes it EU H, and it sells neither.
  marlies_dekkers: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'DDD', 'F'],
    alsoReads: { 'DDD/E': 'DDD', E: 'DDD' },
    unread: ['G'],
  },
  // BOUX AVENUE (Phase 371, Dan's decision). cupLadder.js's `uk` pairing, the
  // project's international_cup_conversion, reaching what Boux sells: A B C D
  // DD E F FF G GG H in every market (www.bouxavenue.com, 118 band/cup bras,
  // read 2026-09-27), and no DDD. `uk` itself starts at B; Boux's A is our A,
  // as B to DD are. Its E is our DDD and its H our K.
  boux_avenue: {
    ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'],
    theirs: ['A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H'],
  },
  // THE THREE WACOAL EUROPE STOREFRONTS AND PANACHE'S UK STORE (Phase 341),
  // READ-SIDE ONLY, AND DECLARED BY NO BRAND ENTRY: siteAdapters.js's
  // sizeSystemToggle names one of these for each host, and only while the page
  // is actually showing UK letters. In US letters these brands print this
  // project's own, which is what their entries were built for and what they
  // still read as. Nothing here changes what the popup shows.
  //
  // WHY A DISPLAY VOCABULARY AND NOT A cup_ladder. A `cup_ladder` is fixed for
  // the brand, and these four print BOTH systems for the same garment
  // depending on a state the page carries. Only the read side may follow that,
  // which is exactly what Phase 205 built this route for.
  //
  // THE PAIRING IS NOT NEW AND WAS NOT INFERRED. Each PDP on the three Wacoal
  // Europe stores serves both arrays inline and positionally paired, as
  // ACC.productAvailableSizesUS and ...UK. Read live 2026-09-22 across 39 bra
  // PDPs (11 Freya, 14 Fantasie, 14 Elomi), every one of the 14 distinct pairs
  // agrees with cupLadder.js's `uk` key letter for letter, on every PDP, with
  // zero disagreements:
  //
  //   B->B  C->C  D->D  DD->DD  E->DDD  F->G  FF->H  G->I
  //   GG->J  H->K  HH->L  J->M  JJ->N  K->O
  //
  // That is the same pairing curvy_kate, bravissimo, sculptresse and pour_moi
  // already read by, now sourced a fifth, sixth and seventh time from the
  // brands' own product data rather than from a chart.
  //
  // WHY FOUR KEYS AND NOT ONE. The standing non-inheritance rule: each reaches
  // only what that brand's own live catalogue prints, the way Hanro's and
  // Montelle's keys do (Phase 140) and curvy_kate's and bravissimo's (Phase
  // 187). They differ, and flattening them would state a pairing for letters a
  // brand never prints, or hide the one place a brand runs past our ladder.
  //
  // FREYA. Its whole US storefront catalogue, 122 of 232 bra PDPs read (the
  // rest 404 on /us/, being UK-only or discontinued): UK B to K, US B to O.
  // Nothing past K, so nothing is unread.
  freya_uk: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
  },
  // FANTASIE. 145 of 167 bra PDPs read: UK B to JJ, US B to N. It sells no K
  // at all, so this key stops at JJ rather than being given Freya's last pair.
  fantasie_uk: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'],
    theirs: ['B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ'],
  },
  // ELOMI, AND THE ONE THAT RUNS OFF THE END. 141 of 162 bra PDPs read: UK B to
  // K as above, and then KK, L and LL, which Elomi's own US array pairs with
  // P, Q and R. CUP_LETTERS stops at O, so this project has no name for any of
  // the three and they are `unread`: refused, the way Bravissimo's KK and L
  // are, rather than read as our own KK, L and LL.
  //
  // That last one is the whole reason this cannot be left to a vocabulary
  // lookup alone. A UK "36L" read as printed is our 36L; it is Elomi's own US
  // 36Q, FIVE cups larger, and it comes back `exact [Good match]`. Reproduced
  // against the shipped build on the Morgan UW Bra (el4111blk), whose arrays
  // run US DD..R against UK DD..LL. KK, L and LL appear on 7, 5 and 5 PDPs.
  //
  // Elomi also prints five paired cups (DD/E, F/FF, G/GG, H/HH, J/JJ) on 7
  // PDPs, and Freya three (D/DD, E/F, FF/G) on 1. Those are ranges, not two
  // names for one cup, so they are left exactly as they are read today: no
  // parser reads them, and they are dropped rather than guessed at.
  elomi_uk: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
    unread: ['KK', 'L', 'LL'],
  },
  // PANACHE'S UK STORE, www.panache-lingerie.com. A different platform from the
  // three above and from Panache's own us. host, and it carries no US | UK
  // toggle at all: its cup row, which renders once a band is chosen, is in UK
  // letters on every page. Read live 2026-09-22 on the Tango Plunge Bra
  // (C D DD E F FF G GG H HH) and the Dream Comfort Full Cup Bra.
  //
  // The pairing is the store's own, not this file's: its served theme settings
  // carry sizeConversionMatrix.us.cup, which states
  // E->DDD, F->G, FF->H, G->I, GG->J, H->K, HH->L, J->M, JJ->N, K->O with
  // AA, A, B, C, D and DD unchanged. That is the same matrix Phase 198 read on
  // the us. host, served on this one too, and it is the `uk` pairing. The
  // store's own theme-wide size list (sizes.cup) is B to K, which this key
  // covers exactly, so nothing is unread.
  //
  // us.panache-lingerie.com is NOT this key: it opens in our letters and
  // already routes to `sculptresse` through its own toggle (Phase 205).
  panache_uk: {
    ours:   ['B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
  },
  // PHASE 363, Part 2: three letterings a LISTING's own set of letters selects,
  // for a brand declaring none (src/cupLetterSequence.js
  // readListingCupLettering()). No brands.json entry declares these: content.js
  // hands a copy of the entry carrying one to the stock reader, and popup.js
  // one to the screen, only for the listing whose letters chose it. Each is a
  // shared src/cupLadder.js pairing (cupDisplay.test.js pins that), carried to
  // both ends of the benchmark's own ladder of the same shape
  // (benchmark/lib/scoring.js LADDERS), so AA and A, which every system shares,
  // are read too.
  //   - listing_uk: cupLadder's `uk`, the benchmark's UK ladder. Chosen only by
  //     the listing's own letters (FF, GG, HH, JJ, KK or LL, and no DDD).
  //   - listing_e_f_for_dd_ddd: cupLadder's `e_f_for_dd_ddd`, the benchmark's
  //     EU_IN ladder. Chosen by the benchmark's evidence, for a listing that
  //     prints E and neither DD nor DDD.
  //   - listing_f_for_ddd: cupLadder's `us_f_for_ddd`, the benchmark's US_F
  //     ladder. Chosen by the benchmark's evidence, for a listing that prints
  //     DD and F and neither E nor DDD.
  listing_uk: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
  },
  // PHASE 414: `listing_uk` for a UK listing that prints DDD on one or two of
  // its labels (Macy's Elomi Morgan, "42DDD" among E to JJ;
  // src/cupLetterSequence.js readListingCupLettering()). DDD is a letter only US
  // sizing prints, the US DDD, which is the UK E, so it is read as that.
  listing_uk_stray_ddd: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'],
    alsoReads: { DDD: 'DDD' },
  },
  listing_e_f_for_dd_ddd: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'],
  },
  listing_f_for_ddd: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'DD', 'F', 'G', 'H', 'I', 'J', 'K'],
  },
  // Phase 470 (Dan's batch 8): E where this project prints DD, and DDD as DDD: one next (US)
  // style, where E sits between D and DDD on every band and next's size guide has the row UK DD,
  // EU E, US DD (siteAdapters.js `printsEForDD`).
  listing_e_for_dd: {
    ours:   ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    theirs: ['AA', 'A', 'B', 'C', 'D', 'E', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
  },
};

/**
 * PHASE 363: a copy of the brand entry (or, for a seller Measured does not
 * recognise, a bare stand-in) that reads and shows sizes in the lettering this
 * listing's own letters chose, for a brand declaring none. The entry handed in
 * is never changed, and one that declares its own lettering is returned as it
 * is: a brand's own declaration always outranks a listing's letters.
 *
 * PHASE 367, Part 3: except where the listing's lettering only adds to the
 * brand's own. A retailer can print a brand's size in a letter the brand itself
 * never prints: Nordstrom's SKIMS listing 8062152 sells A, B, C, D, E, F and no
 * DD, printing SKIMS's DD as E, and SKIMS's own letters (F is our DDD) have no
 * E, so its DD sizes were read as letters Measured can't read (Phase 366's two
 * SKIMS cases). The listing's lettering is taken there when, over every letter
 * past DD the listing prints, the brand's letters and the listing's agree on
 * each letter both read (at least one: here F, DDD in both), the listing's
 * reads every letter the brand's does, it reads at least one the brand's does
 * not (here E), and none of those is a letter the brand's record says is not
 * to be read. Anything else and the brand's own declaration stands, as before.
 *
 * @param {object|null} brandEntry
 * @param {{vocabulary:string, pastDD?:string[]}|null} lettering - cupLetterSequence.js readListingCupLettering()'s answer
 * @returns {object|null}
 */
function entryForListingCupLetters(brandEntry, lettering) {
  if (!lettering || !Object.prototype.hasOwnProperty.call(CUP_DISPLAY_VOCABULARIES, lettering.vocabulary || '')) return brandEntry;
  if (_cdDeclaresVocabulary(brandEntry)) {
    return listingLettersExtendBrandLetters(brandEntry, lettering)
      ? { ...brandEntry, cup_display: { vocabulary: lettering.vocabulary } }
      : brandEntry;
  }
  return { ...(brandEntry || {}), cup_display: { vocabulary: lettering.vocabulary } };
}

/**
 * PHASE 367, Part 3: whether a listing's lettering only adds letters to the
 * ones its brand declares (entryForListingCupLetters() above), and which. Only
 * a brand declaring a cup_display vocabulary can be extended; a dual_label
 * brand prints both readings on the option and has nothing to add.
 *
 * @param {object|null} brandEntry
 * @param {{vocabulary:string, pastDD?:string[]}|null} lettering
 * @returns {{added:Array<{printed:string, ours:string}>}|null} the letters only the listing's lettering reads, or null
 */
function listingLettersExtendBrandLetters(brandEntry, lettering) {
  const own = resolveCupDisplay(brandEntry);
  const listing = lettering && CUP_DISPLAY_VOCABULARIES[lettering.vocabulary];
  const letters = (lettering && Array.isArray(lettering.pastDD)) ? lettering.pastDD : [];
  if (!own || !listing || !letters.length) return null;
  const readBy = (vocab, letter) => {
    const at = vocab.theirs.indexOf(letter);
    if (at !== -1) return vocab.ours[at];
    return (vocab.alsoReads && vocab.alsoReads[letter]) || null;
  };
  let shared = 0;
  const added = [];
  for (const raw of letters) {
    const letter = String(raw).trim().toUpperCase();
    const brandReads = readBy(own, letter);
    const listingReads = readBy(listing, letter);
    if (brandReads && !listingReads) return null;
    if (brandReads && listingReads !== brandReads) return null;
    if (brandReads) shared += 1;
    else if (listingReads) {
      if (_cdIsUnreadCup(letter, brandEntry)) return null;
      added.push({ printed: letter, ours: listingReads });
    }
  }
  return (shared > 0 && added.length) ? { added } : null;
}

/**
 * The display vocabulary a brand entry declares, or null.
 *
 * Declared, never inferred. Knix is recognised by `cup_display.vocabulary`,
 * not by its id and not by the presence of a cup chart.
 *
 * @param {object|null} brandEntry
 * @returns {{ours:string[], theirs:string[]}|null}
 */
function resolveCupDisplay(brandEntry) {
  const declared = brandEntry && brandEntry.cup_display;
  if (!declared || typeof declared.vocabulary !== 'string') return null;
  return CUP_DISPLAY_VOCABULARIES[declared.vocabulary] || null;
}

/**
 * This project's cup letter, as the brand prints it.
 *
 * @param {string} cup - a letter from CUP_LETTERS
 * @param {object|null} brandEntry
 * @returns {string|null} the brand's letter; the same letter when the brand
 *   declares nothing; null when it declares a vocabulary with no letter for
 *   this cup (Knix stops at H, and this project's ladder goes on to O)
 */
function displayCup(cup, brandEntry) {
  const vocab = resolveCupDisplay(brandEntry);
  if (!vocab) return cup;
  const at = vocab.ours.indexOf(cup);
  return at === -1 ? null : vocab.theirs[at];
}

/**
 * The label to put on screen for a size.
 *
 * Only the two label shapes this project writes from a band and a cup are
 * converted: `${band}${cup}`, and item 3b's `${band}${cup}+`. Everything else
 * comes back exactly as given:
 * - an alpha size (no band), which has no cup letter to convert;
 * - item 5g's band-only `≤30` and `54+`, which print no cup;
 * - a cup the brand's vocabulary does not reach. Knix publishes nothing past
 *   H, so our I stays I rather than being given a Knix name Knix never used.
 *
 * @param {{band?:number|null, cup?:string|null, label:string}} size
 * @param {object|null} brandEntry
 * @returns {string}
 */
function displaySizeLabel(size, brandEntry) {
  if (!size) return size;
  const label = size.label;
  if (!resolveCupDisplay(brandEntry)) return label;
  if (typeof size.band !== 'number' || typeof size.cup !== 'string') return label;
  const theirs = displayCup(size.cup, brandEntry);
  if (!theirs) return label;
  const plain = `${size.band}${size.cup}`;
  if (label === plain) return `${size.band}${theirs}`;
  if (label === `${plain}+`) return `${size.band}${theirs}+`;
  // Phase 363: a half cup, "32DD½", is the brand's "32E½" on ThirdLove.
  if (label === `${plain}½`) return `${size.band}${theirs}½`;
  return label;
}

// ---------------------------------------------------------------------------
// PHASE 142: the same pairing, run the other way, for READING a listing
// ---------------------------------------------------------------------------
//
// Everything above turns our letter into the brand's, for the screen. The
// stock check needs the opposite. content.js reads a listing's size selector,
// and sizeDataExtractor.js's parsers know only this project's letters, so a
// Montelle "E" or a Honey Birdette "DD/E" was dropped from the grid as unknown,
// and a shopper whose size was on sale was "substituted" away from it.
// Checked live on 2026-09-12; see sizeDataExtractor.test.js, Phase 142.
//
// So content.js hands the harvested option labels through here BEFORE the
// parsers, and only then builds the grid. Still nothing here touches a
// calculation: this renames strings a page printed, and findAvailableSize
// then compares our letters with our letters, as it always assumed it did.
//
// Two declarations are honoured, and nothing is inferred:
// - `cup_display` (Knix, Hanro, Montelle): its own pairing, reversed. Montelle's
//   E and F read as our DD and DDD. Knix's A reads as our AA.
// - `cup_ladder` declaring the `dual_label` vocabulary (Honey Birdette,
//   Leonisa): the brand prints our letter first and its other reading second,
//   and Phase 140 pinned that the first reading is ours on every live option.
//   So "DD/E" reads as DD. A slash label on any other brand is left alone:
//   Montelle's bralette "D/E" is a RANGE of two cups, not two names for one.
//
// Only a whole cup-only label ("E") or a band and a cup ("34E") is renamed.
// Phase 362: the label is read by src/sizeLabelReader.js, so Hanro's "34 E",
// with a space, is a band and a cup like "34E" and is renamed the same way.
// Until then no parser read it.

var _cdFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
var _cdCupLetters = _cdFitEngine ? _cdFitEngine.CUP_LETTERS : CUP_LETTERS;
var _cdLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _cdReadSizeLabel = _cdLabelReader ? _cdLabelReader.readSizeLabel : readSizeLabel;
// Phase 362: typography around a size that says nothing about it ("(32) 32B").
var _cdOnlySpelling = _cdLabelReader ? _cdLabelReader.sizeLabelOnlySpelling : sizeLabelOnlySpelling;

/**
 * PHASE 362: a selector label as one cup, alone or after a band, in the form a
 * vocabulary lists it ("E", "E/DDD", "DD/E", "DDD(F)"), or null for a label
 * that is not one cup: a range, a half, two letter sizes ("M/L"), a size
 * printed with a second reading or marked with its own system. Read by
 * src/sizeLabelReader.js; which brand's letters it is in is still this file's
 * question, answered below.
 *
 * @param {string} label
 * @returns {{band:(number|null), cup:string}|null}
 */
function _cdSplitLabel(label) {
  const read = _cdReadSizeLabel(label);
  if (!_cdOnlySpelling(read)) return null;
  if (read.cupHalf || read.cupAlsoHalf || read.cupRange || read.labelSystem || read.alsoSize || read.also) return null;
  let cup = null;
  if (read.system === 'letter') cup = read.letterIsCupName ? read.letter : null;
  else if (read.system === 'cup' || read.system === 'band_cup') {
    if (read.cupJoin === 'bracket') cup = `${read.cup}(${read.cupAlso})`;
    else if (read.cupJoin === 'slash') cup = `${read.cup}/${read.cupAlso}`;
    else cup = read.cup;
  }
  if (!cup) return null;
  if (read.system !== 'band_cup') return { band: null, cup };
  if (read.cupFirst || read.band < 10 || read.band > 99) return null;
  return { band: read.band, cup };
}

// PHASE 187: a letter the brand really prints that has no name on this
// project's ladder, or none its own evidence settles. Left as printed, a "30L"
// from Bravissimo (UK L, past our O) would parse as our 30L, so it is refused
// instead: readSelectorClusters() marks the option unavailable, the way a sold-out
// option is excluded. Only letters a vocabulary lists in `unread` are refused, so
// every brand declaring none reads exactly as before.
//
// PHASE 356: or letters the brand entry itself lists in `cup_letters_unread`, for
// a brand whose ladder is too unresolved to declare a vocabulary at all. Brooks
// prints G, which parsed as our G, and under both of its recorded readings and
// its own calculator it is not (brands.json brooks.cup_letters_unread).
function _cdIsUnreadCup(theirs, brandEntry) {
  const vocab = resolveCupDisplay(brandEntry);
  const listed = brandEntry && brandEntry.cup_letters_unread && brandEntry.cup_letters_unread.letters;
  const cup = theirs.toUpperCase();
  return !!((vocab && Array.isArray(vocab.unread) && vocab.unread.includes(cup))
    || (Array.isArray(listed) && listed.includes(cup)));
}

// PHASE 187: a declared vocabulary is looked up without regard to case. Fleur
// du Mal prints its sizes mostly in lower case ("34dd", "34f"), and the parsers
// already upper-case a cup, so an unconverted "34f" was dropped as an F this
// project does not have. The dual_label rule below is unchanged.
function _cdReadCup(theirs, brandEntry) {
  const vocab = resolveCupDisplay(brandEntry);
  if (vocab) {
    const at = vocab.theirs.indexOf(theirs.toUpperCase());
    if (at !== -1) return vocab.ours[at];
    // Phase 353: a second spelling the brand itself prints (Le Mystère's
    // "E / DD"), read and never shown. Spaces around the slash vary.
    const also = vocab.alsoReads && vocab.alsoReads[theirs.toUpperCase().replace(/\s+/g, '')];
    return also || null;
  }
  const ladder = brandEntry && brandEntry.cup_ladder;
  if (ladder && ladder.kind === 'vocabulary' && ladder.system === 'dual_label') {
    const joined = /^([A-Z]{1,3})\/[A-Z]{1,3}$/.exec(theirs);
    return joined && _cdCupLetters.includes(joined[1]) ? joined[1] : null;
  }
  return null;
}

// PHASE 199: an option that prints a US size beside the brand's own.
//
// Read live on 2026-09-13. Bare Necessities prints "34G (34I US)" on every UK
// brand it sells (Pour Moi 48 of 62 options, Freya 37 of 57), and Curvy Kate's
// own US store prints "34G (USA 34I)" and "34E (USA 34DDD/F)". Both are
// the retailer's own conversion. The bracketed size is in US letters, which
// are this project's letters. The printed one is in the brand's.
//
// So the bracketed size is the reading. It is right for a brand that declares
// nothing: Freya, Elomi, Fantasie and Panache declare no vocabulary, and a
// Freya "34G" read as printed would be our 34G, two cups small. Where a brand
// DOES declare one, the printed size is read through it too, and the two must
// agree or the option is refused. On the live pages they agree on every option:
// Pour Moi 48 of 48, Curvy Kate 52 of 52.
//
// A joined US reading ("DDD/F") takes its first letter, as dual_label does.
// Phase 362: the shape is read by src/sizeLabelReader.js (`alsoSize`), which
// takes any letters inside the store's bracket, as this file's pattern did.

/**
 * PHASE 199: the two sizes in a dual-labelled option, or null.
 *
 * @param {string} label - "34G (34I US)", "34E (USA 34DDD/F)"
 * @returns {{printed:string, us:string, usCup:string}|null}
 */
function parseDualSizeLabel(label) {
  if (typeof label !== 'string') return null;
  // Phase 362: read by src/sizeLabelReader.js, which reads this shape as a band
  // and cup with the US size beside it. Two-digit bands, nothing else around it.
  const read = _cdReadSizeLabel(label);
  const also = read.alsoSize;
  if (!also || read.noise.length || read.band < 10 || read.band > 99 || also.band < 10 || also.band > 99) return null;
  return { printed: `${read.band}${read.cup}`, us: `${also.band}${also.cup}`, usCup: also.cup };
}

// PHASE 202: a cup-only option naming one cup in two systems, our letter first.
//
// Read live on 2026-09-13. Honeylove's own store prints its cup links "DD(E)" and
// "DDD(F)", with no space, and links them ?Cup=E and ?Cup=F. Its own Sizing
// drop-down puts US DD(E) = EU E and US DDD(F) = EU F (brands.json
// honeylove.cup_letter_resolution), so the bracket is the EU letter and the letter
// outside it is ours. sizeDataExtractor.js's parseCupOnlyToken reads a bracket
// first, for ThirdLove's and Chantelle's "E (DD)", so "DD(E)" was read as E, which
// this project does not have, and both cups were dropped.
//
// Only a pair that names ONE cup is read: our letter outside, and inside it that
// letter's EU name. That is cupLadder.js's e_f_for_dd_ddd key, copied here because
// cupLadder.js is not a content script, and pinned to it in
// honeyloveBracketReader.test.js. It differs from ours only at DD (E) and DDD (F),
// so those are the only two labels this reads. A UK reading cannot produce either
// pair: UK DD and UK E are two different cups. "E (DD)" is left alone, since the
// bracket rule already reads it right, and so is any glued band ("38DD(E)"), which on
// Honeylove's page is its model-size picker, not a size on sale.
var _cdEuCupNames = {
  ours:   ['A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H'],
  theirs: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
};


/**
 * PHASE 202: the cup in a cup-only dual label, or null.
 *
 * @param {string} label - "DD(E)", "DDD (F)"
 * @returns {{printed:string, us:string, usCup:string}|null} the same shape as
 *   parseDualSizeLabel(), with no band
 */
function parseDualCupLabel(label) {
  if (typeof label !== 'string') return null;
  // Phase 362: read by src/sizeLabelReader.js: one cup with a second name in
  // brackets, no half.
  const read = _cdReadSizeLabel(label);
  if (read.system !== 'cup' || read.cupJoin !== 'bracket' || read.cupHalf || read.cupAlsoHalf || read.noise.length) return null;
  const ours = read.cup;
  const at = _cdEuCupNames.ours.indexOf(ours);
  if (at === -1 || _cdEuCupNames.theirs[at] === ours || _cdEuCupNames.theirs[at] !== read.cupAlso) return null;
  return { printed: ours, us: ours, usCup: ours };
}

// Either dual shape: a banded US bracket (Phase 199) or a cup-only EU one (Phase 202).
function _cdParseDual(label) {
  return parseDualSizeLabel(label) || parseDualCupLabel(label);
}

function _cdDeclaresVocabulary(brandEntry) {
  if (resolveCupDisplay(brandEntry)) return true;
  const ladder = brandEntry && brandEntry.cup_ladder;
  return !!(ladder && ladder.kind === 'vocabulary' && ladder.system === 'dual_label');
}

// The US reading when it names one of our cups and, for a declaring brand,
// agrees with the printed size read through the brand's own vocabulary.
function _cdReadDualLabel(dual, brandEntry) {
  if (!_cdCupLetters.includes(dual.usCup)) return null;
  if (_cdDeclaresVocabulary(brandEntry) && readSelectorLabel(dual.printed, brandEntry) !== dual.us) return null;
  return dual.us;
}

/**
 * One option label from a listing's size selector, in this project's letters.
 *
 * @param {string} label - as the page prints it: "E", "DD/E", "34E", "34G (34I US)"
 * @param {object|null} brandEntry
 * @returns {string} the label renamed, or exactly as given when this brand
 *   declares nothing, or the label is not a cup it declares
 */
function readSelectorLabel(label, brandEntry) {
  if (typeof label !== 'string') return label;
  const trimmed = label.trim();
  const dual = _cdParseDual(trimmed);
  if (dual) return _cdReadDualLabel(dual, brandEntry) || label;
  // Phase 362: a cup alone or after a band, read by src/sizeLabelReader.js.
  const split = _cdSplitLabel(trimmed);
  if (!split) return label;
  const cup = _cdReadCup(split.cup, brandEntry);
  if (!cup) {
    // Phase 381: a band with a cup printed two ways, "42E/DD", is one size where
    // one letter, read in the letters the listing is read in, is the other in
    // this project's own (walmart-1717618516 prints its continental E as
    // "E/DD" and F as "F/DDD" at bands 42 and 44, and those three were read as
    // no size, so only her band was checked). The same test as a size printed
    // with its US size beside it (_cdReadDualLabel()). Letters naming two
    // cups are a range, or two ladders, and stay unread.
    const slash = split.band != null && /^([A-Z]+)\/([A-Z]+)$/.exec(split.cup);
    if (slash) {
      const [a, b] = [slash[1], slash[2]];
      const ra = _cdReadCup(a, brandEntry);
      const rb = _cdReadCup(b, brandEntry);
      const one = (ra && (ra === b || ra === rb)) ? ra : ((rb && rb === a) ? rb : null);
      if (one && _cdCupLetters.includes(one)) return `${split.band}${one}`;
    }
    return label;
  }
  return split.band == null ? cup : `${split.band}${cup}`;
}

/**
 * Whether a selector label is a cup the brand declares it prints but that this
 * project cannot name (a vocabulary's `unread` list, Phase 187), whole ("L") or
 * against a band ("30L").
 *
 * @param {string} label
 * @param {object|null} brandEntry
 * @returns {boolean}
 */
function isUnreadSelectorLabel(label, brandEntry) {
  if (typeof label !== 'string') return false;
  const trimmed = label.trim();
  // PHASE 199: a dual-labelled option is refused only for a brand declaring a
  // vocabulary, when its printed size is a letter that vocabulary refuses or
  // does not read as the bracketed US size. With nothing declared, the
  // bracketed size is simply the reading.
  const dual = _cdParseDual(trimmed);
  if (dual) {
    if (!_cdDeclaresVocabulary(brandEntry)) return false;
    return isUnreadSelectorLabel(dual.printed, brandEntry) || readSelectorLabel(dual.printed, brandEntry) !== dual.us;
  }
  // Phase 362: the same reading as readSelectorLabel()'s, so a label renamed
  // there ("30 L", spaced) is refused here in the same spelling.
  const split = _cdSplitLabel(trimmed);
  return !!(split && _cdIsUnreadCup(split.cup, brandEntry));
}

// PHASE 199: a plain label printing a cup this project's ladder does not have.
// E and F are not our letters, and FF, GG, HH, JJ and KK exist only in UK sizing.
// A list printing any of them is in some other ladder, so its G, H and J are
// not ours either.
// Phase 362: read by src/sizeLabelReader.js (_cdSplitLabel()), alone or after a
// band, as before.
var _cdForeignPlainCups = ['E', 'F', 'FF', 'GG', 'HH', 'JJ', 'KK'];
function _cdPrintsForeignPlainCup(label) {
  const split = _cdSplitLabel(label);
  return !!split && _cdForeignPlainCups.includes(split.cup);
}

// PHASE 199: a size list read from a native <select>, from a brand declaring no
// vocabulary, that prints foreign letters. Before this phase no <select> was
// read at all, so leaving it unread is exactly what that page showed before.
// Read live on 2026-09-13: Amazon's Freya Idol lists "28E", "28FF" and "28G"
// with no US size beside them, and `freya` declares nothing, so its "28G" would
// otherwise be our 28G where it is our 28I.
//
// Phase 365: and a size list read from a page's own product data
// (src/retailerProductData.js, Walmart, Macy's and Nordstrom), which is every
// size the listing makes, where it prints a UK double (FF, GG, HH, JJ, KK), the
// one mark that its G and H are not ours. Read 2026-09-26: Macy's two Elomi
// listings print one "42DDD" among E, F, FF, GG and HH, so Phase 363's reading
// of the letters cannot tell UK from US, and `elomi` declares nothing; read as
// printed, Elomi's UK 38H would be our 38H, three cups small. A list printing E
// or F with no double is read as a row of buttons is, E and F left unread:
// Glamorise's (DD, F, G, H) and Harper Wilde's (DDD, E) G, H and DDD are ours,
// and refusing those lists whole cost 33 right, in-stock answers on the
// benchmark. Where the listing's letters decide (UK doubles, no DDD), the reader
// entry declares that lettering and nothing is refused.
//
// Phase 381: and a <select> list the same way where it also prints DD or DDD,
// this project's own US letters: its E and F are left unread, one by one, and
// the rest read (Phase 373's rule for a listing whose own letters decide). Four
// Amazon listings' size selects (32A to 42F, DD, E and F printed, sellers
// Measured does not recognise) and a Kohl's Dominique list (DD to I) were
// refused whole, so none of their sizes was read and each shopper was shown
// her own size as if the listing sold it: 45 of the benchmark's 114 cards the
// own-size promise found. A select printing E or F with neither DD nor DDD, or
// a UK double, is refused whole as before: its G and H may not be ours (Amazon's
// Freya Idol, "28E", "28FF", "28G").
var _cdUkDoubleCups = ['FF', 'GG', 'HH', 'JJ', 'KK'];
function _cdIsForeignSelectList(cluster, brandEntry) {
  if (_cdDeclaresVocabulary(brandEntry)) return false;
  // Phase 373: nor where the letters to leave unread are named for this
  // listing (content.js, a brand whose listings' letters decide): those are
  // refused one by one, and the rest of the list is read.
  if (brandEntry && brandEntry.cup_letters_unread && Array.isArray(brandEntry.cup_letters_unread.letters)) return false;
  const cupOf = (item) => {
    if (!item || typeof item.label !== 'string' || parseDualSizeLabel(item.label)) return null;
    const split = _cdSplitLabel(item.label.trim());
    return split ? split.cup : null;
  };
  const selectCups = cluster.filter((item) => item && item.fromSelect).map(cupOf).filter(Boolean);
  const selectUsMarked = selectCups.some((cup) => cup === 'DD' || cup === 'DDD');
  return cluster.some((item) => {
    const cup = cupOf(item);
    if (!cup) return false;
    if (item.fromSelect) return selectUsMarked ? _cdUkDoubleCups.includes(cup) : _cdForeignPlainCups.includes(cup);
    if (!item.fromProductData) return false;
    return _cdUkDoubleCups.includes(cup);
  });
}

// ---------------------------------------------------------------------------
// PHASE 209: one listing whose store lists some sizes twice, once in US letters
// ---------------------------------------------------------------------------
//
// Phase 207 recorded it and left it unfixed. Bare Necessities sells the
// Sculptresse Dream Comfort in Cameo Rose with 26 of its 69 options in US
// letters under UK labels: "36G (36I US)" is the barcode of UK 36F, which is our
// 36G, and the store has converted the US G a second time into "36I US". Read
// live again on 2026-09-13 through the page's own JSON-LD: G, H and J carry
// UK F's, FF's and GG's barcodes at every band each is sold, L and N at band 36
// carry HH's and JJ's, and K (bands 34 to 40) carries UK H's barcode with no H
// option beside it. Black, the same product's other colour, is clean, so no
// brands.json declaration can tell the two apart.
//
// The page says which is which, per listing: two sizes of one colour sharing
// one barcode are one bra. When the brand's own reading of one of them (UK F,
// our G) is exactly the other as printed (G), the other is that bra relisted in
// US letters, and both are read as the first one's size. That is the
// double-conversion signature.
//
// What it cannot prove is refused, never guessed:
// - two sizes sharing a barcode that no single reading explains, when they read
//   as different sizes: both refused;
// - in a colour the signature was found on, a size printing a letter that is
//   also the US name of a different letter this brand prints (K, the US name
//   of UK H) and not itself proven by a pair: refused, since that store may
//   have listed it in either system. Cameo Rose's K is this;
// - with more than one colour and none known to be showing: every size the
//   signature touched in any colour is refused rather than re-read.
//
// A barcode counts only if it is a valid GTIN (8, 12, 13 or 14 digits with its
// check digit): a store carrying a style number as every variant's sku, or an
// empty sku on combinations it does not sell (Bare Necessities, 22 per colour
// here), shares nothing.

function _cdIsGtin(code) {
  if (typeof code !== 'string' || !/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((total, d, i) => total + d * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// Phase 362: one band and one cup, read by src/sizeLabelReader.js.
var _cdNormalSize = (size) => {
  const read = _cdReadSizeLabel(String(size == null ? '' : size));
  if (read.system !== 'band_cup' || read.cupFirst || read.cupJoin || read.cupHalf || read.cupRange || read.labelSystem
    || read.alsoSize || read.noise.length || read.band < 10 || read.band > 99 || read.cup.length > 3) return null;
  return `${read.band}${read.cup}`;
};

/**
 * PHASE 209: a listing's sizes relisted under a second letter system, found from
 * its own variants' barcodes.
 *
 * @param {Array<{color:string, size:string, code:string}>} variants - every
 *   variant the page lists: its colour, its printed size ("36HH"), its barcode
 * @param {string|null} colour - the colour the size options on the page are for,
 *   or null when it cannot be told
 * @param {object|null} brandEntry - the entry the options are read through
 * @returns {{colour:(string|null), read:Object<string,string>, refused:string[],
 *   proven:string[], ambiguousCups:string[]}|null} printed size to its reading,
 *   printed sizes refused, the sizes pairs proved genuine, and letters refused
 *   unless proven; null when nothing on the listing is relabelled or unexplained
 */
function findRelabelledSizes(variants, colour, brandEntry) {
  const usable = (variants || [])
    .map((v) => ({ color: String((v && v.color) || ''), size: _cdNormalSize(v && v.size), code: String((v && v.code) || '') }))
    .filter((v) => v.size && _cdIsGtin(v.code));
  const colours = [...new Set(usable.map((v) => v.color))];
  const known = colours.includes(colour) ? colour : (colours.length === 1 ? colours[0] : null);

  const vocab = resolveCupDisplay(brandEntry);
  // Letters this brand prints that are also the US name of a different letter it prints.
  const ambiguousCups = vocab
    ? vocab.theirs.filter((cup) => { const at = vocab.ours.indexOf(cup); return at !== -1 && vocab.theirs[at] !== cup; })
    : [];

  const read = {};
  const refused = new Set();
  const proven = new Set();
  let signature = false;
  (known === null ? colours : [known]).forEach((c) => {
    const byCode = new Map();
    usable.filter((v) => v.color === c).forEach((v) => {
      if (!byCode.has(v.code)) byCode.set(v.code, []);
      if (!byCode.get(v.code).includes(v.size)) byCode.get(v.code).push(v.size);
    });
    byCode.forEach((sizes) => {
      if (sizes.length < 2) return;
      const genuine = sizes.filter((g) => sizes.every((s) => s === g || s === readSelectorLabel(g, brandEntry)));
      if (genuine.length === 1) {
        signature = true;
        proven.add(genuine[0]);
        sizes.forEach((s) => { if (s !== genuine[0]) read[s] = readSelectorLabel(genuine[0], brandEntry); });
      } else if (new Set(sizes.map((s) => readSelectorLabel(s, brandEntry))).size > 1) {
        sizes.forEach((s) => refused.add(s));
      }
    });
  });

  if (!signature && !refused.size) return null;
  // With the colour unknown, a reading proven on one colour may be a real size on another.
  if (known === null) Object.keys(read).forEach((s) => { refused.add(s); delete read[s]; });
  return {
    colour: known,
    read,
    refused: [...refused],
    proven: [...proven],
    ambiguousCups: signature ? ambiguousCups : [],
  };
}

// PHASE 209: an option's printed size, the part the store's variants carry:
// "36G" from "36G (36I US)", or the label itself.
function _cdPrintedSize(label) {
  if (typeof label !== 'string') return null;
  const dual = parseDualSizeLabel(label);
  return _cdNormalSize(dual ? dual.printed : label);
}

/**
 * Every harvested cluster, with its labels read through readSelectorLabel().
 * A new array of new items: the clusters handed in are not changed, and each
 * option's `disabled` mark travels with it.
 *
 * PHASE 187: an option isUnreadSelectorLabel() refuses keeps its label and is
 * marked `disabled` and `unreadCup`. It still counts toward the cluster's shape,
 * so the selector is still recognised, and it is never offered as a size.
 *
 * PHASE 199: a refused dual-labelled option takes its bracketed US size as its
 * label instead, so it counts toward the shape the same way. And a list read
 * from a <select> that _cdIsForeignSelectList() refuses comes back empty.
 *
 * PHASE 209: given findRelabelledSizes()'s result for the listing, an option it
 * reads takes that reading (and `relabelledFrom`, its label as printed), and one
 * it refuses is refused the same way as above, marked `relabelRefused` too.
 *
 * @param {Array<Array<{label:string, disabled:boolean, fromSelect?:true}>>} clusters
 * @param {object|null} brandEntry
 * @param {object|null} [relabels] - findRelabelledSizes()'s result
 * @returns {Array<Array<{label:string, disabled:boolean, unreadCup?:true}>>}
 */
// PHASE 364, Part 2: a brand's cup GROUPS, one option naming two cups. Brooks's
// Scoopback 2.0 prints AB, CD, DDE and FFF (read 2026-09-26 on
// brooksrunning.com), each one garment made for both of its cups. Declared by
// the entry (`cup_display.cup_groups`, in the brand's own letters), never
// inferred from the spelling: "DDD" is one US cup and "FFF" is no cup in any
// system. Each member is read through the brand's own vocabulary, so Brooks's
// FFF is its F and FF, this project's G and H. Null for anything else.
function readSelectorCupGroup(label, brandEntry) {
  const groups = brandEntry && brandEntry.cup_display && brandEntry.cup_display.cup_groups;
  if (!groups || typeof label !== 'string') return null;
  const members = groups[label.trim().toUpperCase()];
  if (!Array.isArray(members) || !members.length) return null;
  const ours = members.map((member) => _cdReadCup(String(member), brandEntry));
  return ours.every((cup) => cup && _cdCupLetters.includes(cup)) ? ours : null;
}

// PHASE 364, Part 3: the lettering to read a listing's listed option sizes in
// ("XS (30A-E, 32A-C)"), for src/alphaSizeAvailability.js listedSizeFor(),
// which does not read this display layer itself: the brand's own display
// vocabulary where it declares one, else the lettering content.js read from
// the letters the lists print (Phase 363's rule), else null, this project's
// own letters. Null lettering is read as printed.
function listedCupLetters(brandEntry, alphaGrid) {
  const own = resolveCupDisplay(brandEntry || null);
  if (own) return { vocabulary: own, decidedBy: null, reading: null, pastDD: [] };
  const lettering = alphaGrid && alphaGrid.listedLettering;
  if (lettering && Object.prototype.hasOwnProperty.call(CUP_DISPLAY_VOCABULARIES, lettering.vocabulary || '')) {
    return { vocabulary: CUP_DISPLAY_VOCABULARIES[lettering.vocabulary], decidedBy: lettering.decidedBy || null, reading: lettering.reading || null, pastDD: lettering.pastDD || [] };
  }
  return null;
}

/**
 * Phase 425: every lettering an option's listed cups could be printed in, for
 * the one question that needs them all (src/alphaSizeAvailability.js
 * listedSizesLeaveOut(): does any reading list her size?). A brand that
 * declares its own letters: that alone. Otherwise the lettering
 * listedCupLetters() reads (null: this project's letters), then the three
 * listing letterings Phase 363's rule chooses among (UK, E and F for DD and
 * DDD, F for DDD), so a listing whose printed set that rule can't decide
 * (Kat the Label's DD, E and F together) is still judged, by the readings
 * that read every cup it prints.
 *
 * @returns {Array<object|null>} listedCupLetters()-shaped answers, the first the one an answer is read through
 */
function listedCupLetterReadings(brandEntry, alphaGrid) {
  const first = listedCupLetters(brandEntry, alphaGrid);
  if (resolveCupDisplay(brandEntry || null)) return [first];
  return [first, ...['listing_uk', 'listing_e_f_for_dd_ddd', 'listing_f_for_ddd']
    .map((key) => ({ vocabulary: CUP_DISPLAY_VOCABULARIES[key], decidedBy: null, reading: key, pastDD: [] }))];
}

// PHASE 383 (Dan's decision at the merge of Phases 381 and 382): a band with a
// cup range, "36 B/C" (Honeylove at Nordstrom), read by its shape, not its brand:
// one option covering each cup it lists, 36B and 36C. Each letter is read as it
// would be alone after that band (readSelectorLabel(), the listing's own
// lettering), and only where every one of them reads as a cup on this project's
// ladder: "36 F/G" or "40 E/F", whose F or E is not this project's letter here,
// or "42 DD/E", stay unread, as before. A slash naming one cup twice ("42E/DD"
// where the listing's E is our DD) is one size, read by readSelectorLabel()
// first. Returns the sizes it covers, as labels, or null.
function readSelectorCupRange(label, brandEntry) {
  if (typeof label !== 'string') return null;
  const split = _cdSplitLabel(label.trim());
  if (!split || split.band == null) return null;
  const slash = /^([A-Z]+)\/([A-Z]+)$/.exec(split.cup);
  if (!slash) return null;
  const sizes = [slash[1], slash[2]].map((letter) => {
    const alone = `${split.band}${letter}`;
    if (isUnreadSelectorLabel(alone, brandEntry)) return null;
    const read = _cdSplitLabel(readSelectorLabel(alone, brandEntry));
    return (read && read.band === split.band && _cdCupLetters.includes(read.cup)) ? `${split.band}${read.cup}` : null;
  });
  if (sizes.some((size) => !size)) return _cdNeighbourCupRange(split.band, slash[1], slash[2], brandEntry);
  const covered = [...new Set(sizes)];
  return covered.length === 2 ? covered : null;
}

// PHASE 433 (the final audit's S-7): a band with two neighbouring cups whose
// letters this project's ladder doesn't read, "34 F/G" and "40 E/F" (Honeylove's
// Liftwear Crossover at Nordstrom, nordstrom-7965216, beside "34 D/DD" and
// "36 B/C"), for a brand declaring no letters of its own. Read by its shape: the
// option names two cups next to each other, and the one lettering in which
// every such pair is two neighbouring cups of this project's ladder is the
// continental one, E our DD and F our DDD (listing_e_f_for_dd_ddd; under UK
// letters F and G have FF between them). Nordstrom's own size finder files
// "34 F/G" as "34F US, 34DDD US ; 34G US" and "40 E/F" as "40E US, 40DD US ;
// 40F US, 40DDD US" (brands.json honeylove.cup_letter_resolution.nordstrom).
// Only where both letters are neighbours as printed AND as read, so "36 E/G"
// or "36 DD/F" stay unread. Each option is both of its sizes, with
// `combinedCupPairs` (Strong Match at most: an option made for two cups).
function _cdNeighbourCupRange(band, first, second, brandEntry) {
  if (_cdDeclaresVocabulary(brandEntry)) return null;
  const vocab = CUP_DISPLAY_VOCABULARIES.listing_e_f_for_dd_ddd;
  const at = [first, second].map((letter) => vocab.theirs.indexOf(String(letter).toUpperCase()));
  if (at.some((i) => i === -1) || at[1] !== at[0] + 1) return null;
  const ours = at.map((i) => vocab.ours[i]);
  if (!ours.every((cup) => _cdCupLetters.includes(cup)) || _cdCupLetters.indexOf(ours[1]) !== _cdCupLetters.indexOf(ours[0]) + 1) return null;
  if (ours[0] === String(first).toUpperCase() && ours[1] === String(second).toUpperCase()) return null;
  return ours.map((cup) => `${band}${cup}`);
}

function readSelectorClusters(clusters, brandEntry, relabels) {
  return (clusters || []).map((cluster) => {
    const items = cluster || [];
    if (_cdIsForeignSelectList(items, brandEntry)) return [];
    return items.flatMap((item) => {
      // Phase 364: a cup group is both of its cups, each with the option's stock.
      const group = readSelectorCupGroup(item.label, brandEntry);
      if (group) return group.map((cup) => ({ ...item, label: cup, groupedFrom: item.label }));
      const printed = relabels ? _cdPrintedSize(item.label) : null;
      if (printed) {
        if (Object.prototype.hasOwnProperty.call(relabels.read, printed)) {
          return { ...item, label: relabels.read[printed], relabelledFrom: item.label };
        }
        if (relabels.refused.includes(printed)
          || (relabels.ambiguousCups.includes(printed.slice(2)) && !relabels.proven.includes(printed))) {
          const dual = _cdParseDual(item.label);
          return { ...item, label: dual ? dual.us : item.label, disabled: true, unreadCup: true, relabelRefused: true, printedDisabled: !!item.disabled };
        }
      }
      if (!isUnreadSelectorLabel(item.label, brandEntry)) {
        const read = readSelectorLabel(item.label, brandEntry);
        // Phase 383: a band with a cup range is each cup it lists, each with the option's stock.
        const range = read === item.label ? readSelectorCupRange(item.label, brandEntry) : null;
        if (range) return range.map((label) => ({ ...item, label, cupRangeFrom: item.label }));
        return { ...item, label: read };
      }
      const dual = _cdParseDual(item.label);
      // Phase 353: printedDisabled keeps what the page itself said, so a refused
      // letter the page offers in stock can still be told from a sold-out one.
      return { ...item, label: dual ? dual.us : item.label, disabled: true, unreadCup: true, printedDisabled: !!item.disabled };
    });
  });
}

// ---------------------------------------------------------------------------
// PHASE 205: a store whose own toggle changes the letters within a visit
// ---------------------------------------------------------------------------
//
// Phase 198 recorded it and left it unfixed. Panache's US store
// (us.panache-lingerie.com) opens in US letters on every load, which `panache`
// reads as printed, but its US | UK toggle relabels the same size buttons in UK
// letters without a reload, and the switch is not stored. A brands.json
// declaration is fixed for the page, so it cannot follow that.
//
// Read live on 2026-09-13, on the Envy (Panache) and the Estel (Sculptresse):
// the toggle is two buttons named by aria-label, "Switch to US sizing" and
// "Switch to UK sizing", and the one showing carries class cta--reverse. The
// class moves when the shopper switches, both ways. siteAdapters.js declares
// that, and content.js reads the buttons and hands them here.
//
// So the reading follows what the page shows at the moment of extraction:
// - no toggle declared for the host: the brand entry, exactly as before;
// - declared but no declared button on the page: `whenNoToggle` below, and
//   with none declared the brand entry, as before (the state the store opens
//   in, which the entry was built for);
// - exactly one declared button marked showing: its state. `null` reads with the
//   brand entry unchanged; a vocabulary key reads the labels through that
//   CUP_DISPLAY_VOCABULARIES pairing for this read only;
// - declared buttons on the page but not exactly one marked showing, or a state
//   naming a vocabulary this file does not have: refused. The band/cup readers
//   then get no options, so there is no stock reading rather than a wrong one.
//
// The entry handed back is a copy. Nothing is written to the brand entry, and
// what the popup shows is still read from the real one.
//
// ---------------------------------------------------------------------------
// PHASE 341: a storefront whose letters a toggle does not announce
// ---------------------------------------------------------------------------
//
// Phase 205's rule above reads "no toggle on the page" as "the state the store
// opens in", which was right for the one host that had a toggle everywhere.
// It is wrong for a store that serves a whole storefront in the other system
// and prints no toggle there at all.
//
// Read live 2026-09-22 on freyalingerie.com, fantasie.com and
// elomilingerie.com, one product and one listing across three contexts:
//
//   context  toggle on the page   cups served
//   /us/     yes (US | UK)        C D DD DDD G H I J   (this project's)
//   /uk/     NONE                 C D DD E F FF G GG   (UK)
//   /row/    NONE                 C D DD E F FF G GG   (UK)
//
// There is no other signal. The `.size-indicator` span the /us/ pages print is
// absent on /uk/ and /row/, and on /us/ it is server-rendered and goes STALE
// after a click (checked: it still read "(US)" with the UK letters showing and
// the UK label marked active), so it is not read at all. The storefront path
// is the only thing on those pages that says which letters they are in.
//
// `whenNoToggle` declares that, per path prefix, and only for a host that says
// so. A host declaring none keeps Phase 205's behaviour exactly.

/**
 * PHASE 341: the reading for a page that renders no declared toggle button.
 *
 * With no `whenNoToggle` declared, or no prefix matching this path, the brand
 * entry unchanged — Phase 205's behaviour. The first matching prefix wins, so a
 * host lists its more specific paths first.
 *
 * A declared state that names a vocabulary this file does not have is REFUSED,
 * not read as printed: the host has said these letters are not ours, and
 * reading them as ours is the failure this whole route exists to stop.
 *
 * @param {object|null} brandEntry
 * @param {{states:Object<string,(string|null)>, whenNoToggle?:Array<{pathPrefix:string, state:string}>}} toggle
 * @param {string} [pathname]
 * @returns {{entry:(object|null), state:(string|null), refused:boolean}}
 */
function _cdNoToggleReading(brandEntry, toggle, pathname) {
  const rules = Array.isArray(toggle.whenNoToggle) ? toggle.whenNoToggle : [];
  const path = typeof pathname === 'string' ? pathname : '';
  const rule = rules.find((r) => r && typeof r.pathPrefix === 'string' && path.startsWith(r.pathPrefix));
  if (!rule) return { entry: brandEntry, state: 'no toggle on the page', refused: false };
  const state = `no toggle on the page, and ${rule.pathPrefix} serves ${rule.state}`;
  const vocabulary = toggle.states[rule.state];
  if (vocabulary === null) return { entry: brandEntry, state, refused: false };
  if (!Object.prototype.hasOwnProperty.call(CUP_DISPLAY_VOCABULARIES, vocabulary || '')) {
    return { entry: brandEntry, state, refused: true };
  }
  return { entry: { ...(brandEntry || {}), cup_display: { vocabulary } }, state, refused: false };
}

/**
 * PHASE 205: the brand entry the stock-check reader should read a listing's
 * size labels through, given the state of the page's own letter toggle.
 *
 * @param {object|null} brandEntry
 * @param {{states:Object<string,(string|null)>, whenNoToggle?:Array<{pathPrefix:string, state:string}>}|null} toggle
 *   - siteAdapters.js's sizeSystemToggle
 * @param {Array<{name:string, active:boolean}>|null} buttons - the toggle buttons on the page
 * @param {string} [pathname] - PHASE 341: location.pathname, for `whenNoToggle`
 * @returns {{entry:(object|null), state:(string|null), refused:boolean}}
 */
function readerEntryForSizeToggle(brandEntry, toggle, buttons, pathname) {
  if (!toggle || !toggle.states || typeof toggle.states !== 'object') {
    return { entry: brandEntry, state: null, refused: false };
  }
  const declared = (buttons || []).filter((b) => b && Object.prototype.hasOwnProperty.call(toggle.states, b.name));
  if (!declared.length) return _cdNoToggleReading(brandEntry, toggle, pathname);
  const showing = declared.filter((b) => b.active);
  if (showing.length !== 1) {
    return { entry: brandEntry, state: `${showing.length} of ${declared.length} toggle buttons marked showing`, refused: true };
  }
  const name = showing[0].name;
  const vocabulary = toggle.states[name];
  if (vocabulary === null) return { entry: brandEntry, state: name, refused: false };
  if (!Object.prototype.hasOwnProperty.call(CUP_DISPLAY_VOCABULARIES, vocabulary)) {
    return { entry: brandEntry, state: name, refused: true };
  }
  return { entry: { ...(brandEntry || {}), cup_display: { vocabulary } }, state: name, refused: false };
}

/**
 * PHASE 350: the brand entry to read and show a listing's cup letters through,
 * given the host it is sold on.
 *
 * A `cup_display` vocabulary says how the BRAND prints its letters, and it is
 * applied wherever the brand is identified, by name as well as by host. That is
 * wrong on a store that relabels every brand it sells into its own system. Next's
 * US store is one: it prints Pour Moi's UK E, F, FF and G as DDD, G, H and I
 * (the same style, su752704, read on both of Next's stores on 2026-09-22), which
 * are this project's letters. Read through pour_moi's `uk` vocabulary, the page's
 * 32G became our 32I, and a shopper at our 32I was shown "32G", in stock: US G,
 * two cups smaller. A host declaring `printsThisProjectsCupLetters` in
 * siteAdapters.js has its labels read, and sizes shown, exactly as printed.
 *
 * @param {object|null} brandEntry
 * @param {{printsThisProjectsCupLetters?: boolean}|null} hostConfig - siteAdapters.js's entry for the host
 * @returns {object|null} brandEntry, or a copy without its `cup_display` on such a host
 */
/**
 * PHASE 433 (the final audit's S-5): her size as a listing printing European
 * band numbers would label it, for a size it doesn't print (a refusal's struck
 * size). Maison Lejaby's store prints French labels in every market ("85F",
 * "100G", read through its own table, src/europeanBandLabels.js); a 40H body was
 * shown "40H, Not available here" where its own label is 105H. Derived only from
 * the listing's own printed labels (grid.printedLabels: this project's pair to
 * the label as printed): every printed band European (60 and up) and one-to-one,
 * a band it doesn't print by the 5-step those bands take per 2 inches, her cup
 * as a printed label spells it, else, from G up (where the European letters and
 * this project's run together), the same letter. Null otherwise.
 *
 * @param {string} pair - this project's band/cup, "40H"
 * @param {Object<string,string>|null} printedLabels
 * @returns {string|null}
 */
function europeanPrintedLabelFor(pair, printedLabels) {
  const own = /^(\d{2})([A-Z]+)$/.exec(String(pair || ''));
  if (!own || !printedLabels) return null;
  const rows = Object.keys(printedLabels).map((ours) => [/^(\d{2})([A-Z]+)$/.exec(ours), /^(\d{2,3})\s*([A-Z]+)$/.exec(String(printedLabels[ours]).trim().toUpperCase())])
    .filter(([ours, printed]) => ours && printed);
  if (!rows.length) return null;
  const bands = {};
  const cups = {};
  for (const [ours, printed] of rows) {
    if (Number(printed[1]) < 60) return null;
    if ((bands[ours[1]] && bands[ours[1]] !== printed[1]) || (cups[ours[2]] && cups[ours[2]] !== printed[2])) return null;
    bands[ours[1]] = printed[1];
    cups[ours[2]] = printed[2];
  }
  const known = Object.keys(bands).map(Number).sort((a, b) => a - b);
  const steps = known.slice(1).every((b, i) => (Number(bands[b]) - Number(bands[known[i]])) * 2 === (b - known[i]) * 5);
  if (!steps) return null;
  const band = bands[own[1]] || String(Number(bands[known[0]]) + ((Number(own[1]) - known[0]) / 2) * 5);
  const pastDDD = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
  const cup = cups[own[2]] || (pastDDD.includes(own[2]) ? own[2] : null);
  return cup ? `${band}${cup}` : null;
}

function entryForHostCupLetters(brandEntry, hostConfig) {
  if (!brandEntry || !brandEntry.cup_display) return brandEntry;
  if (!hostConfig || hostConfig.printsThisProjectsCupLetters !== true) return brandEntry;
  const { cup_display: _ignored, ...rest } = brandEntry;
  return rest;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    europeanPrintedLabelFor,
    entryForHostCupLetters,
    entryForListingCupLetters,
    listingLettersExtendBrandLetters,
    CUP_DISPLAY_VOCABULARIES,
    resolveCupDisplay,
    displayCup,
    displaySizeLabel,
    readSelectorLabel,
    isUnreadSelectorLabel,
    readSelectorClusters,
    readSelectorCupGroup,
    listedCupLetters,
    listedCupLetterReadings,
    findRelabelledSizes,
    parseDualSizeLabel,
    parseDualCupLabel,
    readerEntryForSizeToggle,
  };
}
