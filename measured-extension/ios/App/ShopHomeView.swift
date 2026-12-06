// Phase 502 (UX-3+4 of the 1.1.0 redesign; Dan's round 3, approved in MERGE_497.md; RULEBOOK 497.2 to 497.4, 497.7,
// 497.8 and 501): the Shop home, option B.
//
// - "Where it works", one band in rose on the fixed gradient (Theme.band): Dan's seven names from stores.json's
//   headline, "and many more.", and "See all", which goes to the A to Z list. "Open any bra; your size shows at the
//   bottom of the page." leaves the top; the first-time hints keep it.
// - "In a store? Scan a tag" (Phase 485), then her stores (the shelf, StoreShelf), then Browse: a tile for each kind of
//   store, naming three, each opening its list; then "All stores, A to Z", one store a row with its line, and an index.
// - "Find your store": the app's own bar along the bottom of the Shop home, always above the tab bar (Dan's decision
//   after Mac runs 1 and 2, ANSWERS_502_RUN3.md: iOS 26 put SwiftUI's .searchable at the top on its own, and its bottom-bar
//   search under the tab bar). Tapped, the search opens full screen (ShopSearchView): a field, focused, with the keyboard's
//   go key; with nothing typed the Browse tiles; typing filters at once, stores first, then brands ("Your size at
//   Wacoal"); go opens an address, or the one store found (ShopModel.go); iOS's Cancel closes it. No second pop-out.
//   Inside a store there is no bar and no field.
// - iPad: two columns, the top of Shop on the left, the A to Z list on the right. The largest text: one tile a row, no
//   index, the band's first three names.
//
// Every name, line and count comes from ShopDirectory (stores.json and the calculator's brands); no store is typed here.
// The privacy line and the Safari card are Phase 412's and 415's, at the end as before.

import SwiftUI
import UIKit

struct ShopHomeView: View {
    @ObservedObject var model: ShopModel
    @ObservedObject var places: ShopPlaces
    var openGuide: () -> Void
    /// "Your size at [Brand]": My sizes, at that brand (its id).
    var openBrand: (String) -> Void
    /// "Find your store": the search, full screen (ShopSearchView, presented by ShopView, which a store opening never removes).
    var openSearch: () -> Void
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    /// A tile's list, pushed on the Shop tab's stack.
    @State private var openTile: ShopTile?

    static let aToZID = "shopAToZTop"

    private var regular: Bool { sizeClass == .regular }
    private var large: Bool { typeSize.isAccessibilitySize }
    private var showsSafariCard: Bool { !places.safariCardDismissed && model.extensionState != .on }
    private var tileColumns: [GridItem] {
        [GridItem(.adaptive(minimum: large ? 300 : (regular ? 200 : 150)), spacing: 10, alignment: .top)]
    }
    private var tiles: [ShopTile] { ShopDirectory.tiles() }

    var body: some View {
        ScrollViewReader { proxy in
            Group {
                if regular && !large {
                    HStack(alignment: .top, spacing: 0) {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 22) {
                                top(proxy)
                                footer
                            }
                            .padding(20)
                            .frame(maxWidth: 560, alignment: .leading)
                            .frame(maxWidth: .infinity)
                        }
                        ScrollView {
                            aToZ(proxy)
                                .padding(20)
                                .frame(maxWidth: 560, alignment: .leading)
                                .frame(maxWidth: .infinity)
                        }
                    }
                } else {
                    ScrollView {
                        page {
                            top(proxy)
                            aToZ(proxy)
                            footer
                        }
                    }
                    // Phase 464 (Dan's brief, item 4): the bar material behind the status bar once the stores scroll under it.
                    .scrollEdgeBar()
                }
            }
        }
        .background(Theme.pageB)
        // Phase 502: the UI tests' probe of the directory's words (Debug only; nothing otherwise).
        .background(alignment: .topLeading) { ShopDirectoryProbe.view }
        .accessibilityElement(children: .contain)
        // The home's name goes on its content only: given after the search it named the search too (run 38114828195).
        .accessibilityIdentifier("shopHome")
        // "Find your store" along the bottom, in reach (Phase 415's decision 7): an inset of the Shop home's own, so it sits
        // above the tab bar and the stores scroll under it; only here, never inside a store.
        .safeAreaInset(edge: .bottom, spacing: 0) { findYourStoreBar }
        .navigationDestination(item: $openTile) { tile in
            ShopTileListView(tile: tile, places: places) { store in
                // The list closes first (its stack pops); then the store opens, so the page comes up on the Shop tab's
                // own screen, not under the list.
                openTile = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { model.open(store.url) }
            }
        }
    }

    /// "Find your store": a field-shaped button, the magnifying glass and the approved words; it opens the search.
    private var findYourStoreBar: some View {
        Button {
            // A fresh search each time: nothing typed, no notice.
            model.address = ""
            model.notice = nil
            openSearch()
        } label: {
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(Theme.softB)
                    .accessibilityHidden(true)
                WholeWords(ShopDirectory.searchPrompt)
                    .foregroundStyle(Theme.softB)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .background(Capsule().fill(Theme.cardB))
            .overlay(Capsule().stroke(Theme.lineB))
            .shadow(color: Color.black.opacity(0.08), radius: 8, y: 2)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(ShopDirectory.searchPrompt)
        .accessibilityHint(ShopDirectory.searchHint)
        .accessibilityIdentifier("shopFindYourStore")
        .frame(maxWidth: 560)
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 8)
        .frame(maxWidth: .infinity)
        .background(Theme.pageB)
    }

    /// The column, at a width that reads well, centred on the iPad.
    private func page<Inside: View>(@ViewBuilder _ inside: () -> Inside) -> some View {
        VStack(alignment: .leading, spacing: 22) { inside() }
            .padding(16)
            .frame(maxWidth: 900, alignment: .leading)
            .frame(maxWidth: .infinity)
    }

    // MARK: The top: the band, the scan row, the hint, her stores, Browse

    @ViewBuilder private func top(_ proxy: ScrollViewProxy) -> some View {
        band(proxy)
        scanRow
        if places.shows(hint: "shop") {
            HintBubble(text: "Tap a store to start.",
                       detail: "Tap the star on a store to keep it at the top, in your favorites. To leave a store, tap Stores at the top left.",
                       close: { places.saw(hint: "shop") })
                .accessibilityIdentifier("hintShop")
        }
        shelf
        browse(id: "shopBrowse")
    }

    /// The band's names: Dan's seven; at the largest text the first three (round 3's largest-text band).
    private var bandWords: String {
        large ? "\(ShopDirectory.firstThree) and many more." : ShopDirectory.bandText
    }

    /// "Where it works": the one rose place on Shop. The whole band goes to the A to Z list ("See all").
    private func band(_ proxy: ScrollViewProxy) -> some View {
        Button {
            withAnimation(.easeInOut(duration: 0.3)) { proxy.scrollTo(Self.aToZID, anchor: .top) }
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text(ShopDirectory.whereItWorks)
                    .font(Theme.heading(large ? 30 : 21))
                    .foregroundStyle(Theme.cream)
                // At the largest text, the first three names (round 3's largest-text band); VoiceOver hears all seven.
                // Whole words (Phase 464), "See all ›" bold after the last name.
                WordFlow {
                    ForEach(Array(WholeWords.words(bandWords).enumerated()), id: \.offset) { _, word in
                        Text(word)
                            .lineLimit(1)
                            .minimumScaleFactor(0.25)
                    }
                    Text(ShopDirectory.seeAll)
                        .fontWeight(.bold)
                        .lineLimit(1)
                    Text("\u{203A}")
                        .fontWeight(.bold)
                }
                .font(.subheadline)
                .foregroundStyle(Theme.cream)
                .accessibilityHidden(true)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Theme.band))
            .contentShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(ShopDirectory.bandLabel)
        .accessibilityIdentifier("shopBand")
    }

    /// Phase 485 (Dan's answer 2 at Phase 481): one row opening the in-store scanner; option B's card, its icon blue.
    private var scanRow: some View {
        Button { ScanLauncher.shared.open = true } label: {
            HStack(spacing: 10) {
                Image(systemName: "camera.viewfinder")
                    .foregroundStyle(Theme.scanTint)
                    .accessibilityHidden(true)
                WholeWords("In a store? Scan a tag")
                    .foregroundStyle(Theme.inkB)
                Spacer(minLength: 4)
                Text("\u{203A}")
                    .foregroundStyle(Theme.softB)
                    .accessibilityHidden(true)
            }
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: 44)
            .cardB(radius: 14)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("In a store? Scan a tag")
        // Phase 513 (SU-11, RULEBOOK 512.9): with the swimUnderwear flag on, the scanner reads swim and underwear tags too.
        .accessibilityHint(AppFlags.swimUnderwear ? ScanBetaWords.homeHint : "Opens the camera to read a bra's tag.")
        .accessibilityIdentifier("shopScanTag")
    }

    /// "Your stores": her favorites as cards, then "Recent: ..." (StoreShelf), only once she has some.
    @ViewBuilder private var shelf: some View {
        let favourites = places.favourites
        let recent = places.recent.filter { !places.isFavourite($0) }
        if !favourites.isEmpty || !recent.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                heading(ShopDirectory.yourStores)
                StoreShelf(favourites: favourites, recent: recent, screen: "shop",
                           open: { store in model.open(store.url) },
                           isFavourite: { places.isFavourite($0) },
                           toggle: { places.toggleFavourite($0) })
            }
        }
    }

    /// Browse (and, with the swim and underwear flag on, Shopping for first, once its tiles hold stores).
    private func browse(id: String) -> some View {
        let shoppingFor = tiles.filter { $0.section == "shoppingFor" }
        let browseTiles = tiles.filter { $0.section == "browse" }
        return VStack(alignment: .leading, spacing: 10) {
            if !shoppingFor.isEmpty {
                heading(ShopDirectory.shoppingFor)
                LazyVGrid(columns: tileColumns, alignment: .leading, spacing: 10) {
                    ForEach(shoppingFor) { tile in ShopTileButton(tile: tile) { openTile = tile } }
                }
            }
            heading(ShopDirectory.browse)
            LazyVGrid(columns: tileColumns, alignment: .leading, spacing: 10) {
                ForEach(browseTiles) { tile in ShopTileButton(tile: tile) { openTile = tile } }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier(id)
    }

    // MARK: All stores, A to Z

    private func aToZ(_ proxy: ScrollViewProxy) -> some View {
        let sections = ShopDirectory.aToZ
        return VStack(alignment: .leading, spacing: 4) {
            heading(ShopDirectory.allStores)
                .id(Self.aToZID)
            HStack(alignment: .top, spacing: 6) {
                // Every row made at once (84 stores): the index and "See all" can reach any letter, and VoiceOver reads the list in order.
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(sections) { section in
                        Text(section.letter)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(Theme.softB)
                            .padding(.top, 12)
                            .padding(.bottom, 2)
                            .accessibilityAddTraits(.isHeader)
                            .id("shopLetter-\(section.letter)")
                        ForEach(section.stores) { store in
                            ShopStoreRow(store: store, places: places) { model.open(store.url) }
                            Divider().overlay(Theme.lineB)
                        }
                    }
                }
                // The index: on every iOS the app runs on, drawn here (SwiftUI's own index needs a List); not at the largest text.
                if !large {
                    VStack(spacing: 0) {
                        ForEach(sections) { section in
                            Button {
                                withAnimation(.easeInOut(duration: 0.2)) { proxy.scrollTo("shopLetter-\(section.letter)", anchor: .top) }
                            } label: {
                                Text(section.letter)
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(Theme.sizeB)
                                    .frame(width: 20, height: 17)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(section.letter)
                            .accessibilityIdentifier("shopIndex-\(section.letter)")
                        }
                    }
                    .padding(.top, 12)
                }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("shopAllStores")
    }

    // MARK: The end: the Safari card and what the browser keeps

    @ViewBuilder private var footer: some View {
        // Phase 415: after the stores (the fresh-eyes check: in the middle of the list it read as setup she had to do first).
        if showsSafariCard { safariCard }
        // Phase 520 (RULEBOOK words P5): the browser's privacy line removed (Dan's rule of 2026-11-17, no privacy lines in
        // features; the privacy policy says what the Shop tab keeps).
    }

    private func heading(_ title: String) -> some View {
        Text(title)
            .font(Theme.heading(20))
            .foregroundStyle(Theme.inkB)
            .accessibilityAddTraits(.isHeader)
    }

    private var safariCard: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "safari")
                .font(.title2)
                .foregroundStyle(Theme.sizeB)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 6) {
                WholeWords("Also use Measured Size in Safari")
                    .font(.headline)
                    .foregroundStyle(Theme.inkB)
                WholeWords("See your size on bra listings in Safari too. Switching it on takes a few steps.")
                    .font(.subheadline)
                    .foregroundStyle(Theme.softB)
                Button("Show me how", action: openGuide)
                    .font(.subheadline.weight(.semibold))
                    .tint(Theme.sizeB)
                    .accessibilityIdentifier("shopSafariCardHow")
            }
            Spacer(minLength: 0)
            Button { places.dismissSafariCard() } label: {
                Image(systemName: "xmark")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.softB)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Close")
            .accessibilityHint("Hides this card. The steps stay under About.")
            .accessibilityIdentifier("shopSafariCardClose")
        }
        .padding(.leading, 14)
        .padding(.vertical, 12)
        .cardB(fill: Theme.grayB, radius: 16)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("shopSafariCard")
    }
}

/// One store in a list (All stores, A to Z; a tile's list; the search): its name and its line, which open it, and the
/// star for her favorites. VoiceOver: "[Store], [its line]", "Opens the store."
struct ShopStoreRow: View {
    let store: ShopStore
    @ObservedObject var places: ShopPlaces
    let open: () -> Void

    @Environment(\.dynamicTypeSize) private var typeSize

    /// Phase 523 (Shop option 1, Dan's pick of 2026-11-27): with the swimUnderwear flag on, the store's letter tile tinted
    /// by its type, its three garment icons and her star in rose; off, the row as before.
    private var designed: Bool { AppFlags.swimUnderwear }

    var body: some View {
        let favourite = places.isFavourite(store)
        let large = typeSize.isAccessibilitySize
        VStack(alignment: .leading, spacing: 0) {
        HStack(spacing: 0) {
            Button(action: open) {
                HStack(spacing: 10) {
                    if designed && !large {
                        ShopTypeTile(store: store, size: 34)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        WholeWords(store.name)
                            .font(.body.weight(.semibold))
                            .foregroundStyle(Theme.inkB)
                        if let line = store.line, !line.isEmpty {
                            WholeWords(line)
                                .font(.footnote)
                                .foregroundStyle(Theme.softB)
                        }
                    }
                }
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(ShopDirectory.rowLabel(store))
            .accessibilityHint("Opens the store.")
            .accessibilityIdentifier("shopStore-\(store.name)")
            if designed && !large {
                ShopGarmentIcons(store: store, size: 18)
                    .padding(.horizontal, 4)
            }
            Button { places.toggleFavourite(store) } label: {
                Image(systemName: favourite ? "star.fill" : "star")
                    .font(.subheadline)
                    .foregroundStyle(designed ? (favourite ? Theme.sizeB : Theme.softB) : Theme.starB)
                    .frame(width: 44, height: 52)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(favourite ? "Remove \(store.name) from favorites" : "Add \(store.name) to favorites")
            .accessibilityIdentifier("shopFavourite-\(store.id)")
        }
        // At the accessibility sizes the icons go under the row, beside nothing, as the drawings go above their boxes; an
        // element of their own, outside the row's button, so VoiceOver reads them.
        if designed && large {
            ShopGarmentIcons(store: store, size: 40)
                .padding(.bottom, 10)
        }
        }
    }
}

/// A tile's list: every store it holds, in the list's order, under its name (the Plus size list with its line).
struct ShopTileListView: View {
    let tile: ShopTile
    @ObservedObject var places: ShopPlaces
    let open: (ShopStore) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let subtitle = tile.subtitle {
                    WholeWords(subtitle)
                        .foregroundStyle(Theme.softB)
                        .padding(.bottom, 8)
                        .accessibilityIdentifier("shopTileListLine")
                }
                ForEach(tile.stores) { store in
                    // Phase 513 (SU-10): the Swim and Underwear tiles open each store at its swim or underwear page.
                    ShopStoreRow(store: store, places: places) { open(store.opened(for: tile.id)) }
                    Divider().overlay(Theme.lineB)
                }
            }
            .padding(16)
            .frame(maxWidth: 720, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.pageB)
        .navigationTitle(tile.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("shopTileList")
    }
}
