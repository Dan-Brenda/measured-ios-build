// Phase 502 (UX-3+4; RULEBOOK 497.3; Dan's decision after Mac runs 1 and 2, ANSWERS_502_RUN3.md: "go with A"): "Find your
// store", the app's own search, opened full screen from the bar along the bottom of the Shop home (ShopHomeView). One
// implementation on every iPhone and iPad, iOS 18 and iOS 26: SwiftUI's .searchable put the field at the top on its own
// (run 1), and iOS 26's bottom-bar search drew under the tab bar (run 2).
//
// - A real text field, focused as it opens, the keyboard's key "go" (.submitLabel(.go)), so "Type the store's web address
//   and tap Go." is true: go opens an address, or the one store found, as ShopModel.go does.
// - Nothing typed: the Browse tiles, each naming its stores, each opening its list (round 3, Dan's addition).
// - Typing filters at once: "Stores" first, then brands ("Wacoal isn't a store on the list. / Your size at Wacoal / Opens My
//   sizes at Wacoal."), or the approved no-match line (ShopDirectory.search, src/storeDirectory.js's words).
// - iOS's own Cancel (the cancellation action) closes it.

import SwiftUI

struct ShopSearchView: View {
    @ObservedObject var model: ShopModel
    @ObservedObject var places: ShopPlaces
    /// Cancel.
    var close: () -> Void
    /// A store from the results or a tile's list.
    var openStore: (ShopStore) -> Void
    /// "Your size at [Brand]".
    var openBrand: (String) -> Void
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @FocusState private var focused: Bool
    /// A tile's list, pushed on the search's own stack.
    @State private var openTile: ShopTile?

    private var query: String { model.address.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var large: Bool { typeSize.isAccessibilitySize }
    private var tileColumns: [GridItem] {
        [GridItem(.adaptive(minimum: large ? 300 : (sizeClass == .regular ? 200 : 150)), spacing: 10, alignment: .top)]
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                field
                ScrollView {
                    VStack(alignment: .leading, spacing: 22) {
                        // "Type a store's address, like target.com." (ShopModel.go), where go found neither.
                        if let notice = model.notice {
                            WholeWords(notice)
                                .font(.footnote)
                                .foregroundStyle(Theme.softB)
                                .accessibilityIdentifier("shopNotice")
                        }
                        if query.isEmpty {
                            categories
                        } else {
                            results
                        }
                    }
                    .padding(16)
                    .frame(maxWidth: 900, alignment: .leading)
                    .frame(maxWidth: .infinity)
                }
                .scrollDismissesKeyboard(.immediately)
            }
            .background(Theme.pageB)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                // iOS's standard Cancel, the cancellation action.
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", action: close)
                        .accessibilityIdentifier("shopSearchCancel")
                }
            }
            .navigationDestination(item: $openTile) { tile in
                ShopTileListView(tile: tile, places: places) { store in openStore(store) }
            }
        }
        .tint(Theme.sizeB)
        // The field is focused once the cover is up: asked a few times as it settles (a focus asked while it slides in can
        // be dropped); asking again when it has it changes nothing; not once a tile's list is open.
        .task {
            for wait in [350, 450, 700, 1000] {
                try? await Task.sleep(for: .milliseconds(wait))
                if openTile != nil { return }
                focused = true
            }
        }
        .accessibilityIdentifier("shopSearch")
    }

    /// The field: the magnifying glass, the words, the clear button once she has typed.
    private var field: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(Theme.softB)
                .accessibilityHidden(true)
            TextField(ShopDirectory.searchPrompt, text: $model.address)
                .keyboardType(.webSearch)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.go)
                .focused($focused)
                .onSubmit(submit)
                .accessibilityHint(ShopDirectory.searchHint)
                .accessibilityIdentifier("shopSearchField")
            if !model.address.isEmpty {
                Button {
                    model.address = ""
                    model.notice = nil
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(Theme.softB)
                        .frame(minWidth: 30, minHeight: 30)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Clear the search")
                .accessibilityIdentifier("shopSearchClear")
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(minHeight: 48)
        .background(Capsule().fill(Theme.cardB))
        .overlay(Capsule().stroke(focused ? Theme.sizeB : Theme.lineB, lineWidth: focused ? 2 : 1))
        .frame(maxWidth: 560)
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 4)
        .frame(maxWidth: .infinity)
    }

    /// Go: an address opens it; the one store found opens it; otherwise ShopModel says to type an address.
    private func submit() {
        model.go(model.address)
        if !model.showStart { close() }
    }

    /// Nothing typed: the Browse tiles (and, with the swim and underwear flag on, Shopping for first, once they hold stores).
    private var categories: some View {
        let tiles = ShopDirectory.tiles()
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
        .accessibilityIdentifier("shopSearchCategories")
    }

    /// Typed: the stores it matches first, then the brands that aren't stores; the no-match line where neither.
    @ViewBuilder private var results: some View {
        let found = ShopDirectory.search(query)
        VStack(alignment: .leading, spacing: 12) {
            if !found.stores.isEmpty {
                heading("Stores")
                VStack(spacing: 0) {
                    ForEach(found.stores) { store in
                        ShopStoreRow(store: store, places: places) { openStore(store) }
                        Divider().overlay(Theme.lineB)
                    }
                }
            }
            ForEach(found.brands) { brand in brandRow(brand) }
            if let none = found.noMatch {
                WholeWords(none)
                    .foregroundStyle(Theme.softB)
                    .accessibilityIdentifier("shopNoStore")
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("shopResults")
    }

    /// "[Brand] isn't a store on the list. / Your size at [Brand] / Opens My sizes at [Brand]." (RULEBOOK 497.3)
    private func brandRow(_ brand: ShopBrandRow) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            WholeWords(brand.note)
                .foregroundStyle(Theme.softB)
            Button { openBrand(brand.id) } label: {
                HStack(spacing: 12) {
                    Image(systemName: "tag")
                        .foregroundStyle(Theme.brandTint)
                        .frame(width: 36, height: 36)
                        .background(Circle().fill(Theme.brandTint.opacity(0.14)))
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        WholeWords(brand.title)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(Theme.inkB)
                        WholeWords(brand.hint)
                            .font(.footnote)
                            .foregroundStyle(Theme.softB)
                    }
                    Spacer(minLength: 4)
                    Text("\u{203A}")
                        .foregroundStyle(Theme.softB)
                        .accessibilityHidden(true)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .cardB(radius: 14)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(brand.title)
            .accessibilityHint(brand.hint)
            .accessibilityIdentifier("shopBrand-\(brand.id)")
        }
    }

    private func heading(_ title: String) -> some View {
        Text(title)
            .font(Theme.heading(20))
            .foregroundStyle(Theme.inkB)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A Browse tile: its name and three of its stores; it opens its list. VoiceOver: "[Tile]: [names] and more." only when
/// true (RULEBOOK 501.8). The same on the Shop home and in the search.
struct ShopTileButton: View {
    let tile: ShopTile
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            VStack(alignment: .leading, spacing: 3) {
                // Phase 523 (Shop option 1, Dan's pick of 2026-11-27; the swimUnderwear flag on): a Browse tile shows its
                // kind's icon in its color; a Shopping for tile its garment.
                if AppFlags.swimUnderwear {
                    if tile.section == "shoppingFor" {
                        ShopGarmentIcon(garment: tile.id, size: 26)
                            .padding(.bottom, 4)
                    } else {
                        ShopTypeIcon(type: tile.id, size: 32)
                            .padding(.bottom, 4)
                    }
                }
                WholeWords(tile.name)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(Theme.inkB)
                WholeWords(tile.namesLine)
                    .font(.footnote)
                    .foregroundStyle(Theme.softB)
            }
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 64, alignment: .topLeading)
            .cardB(radius: 14)
            .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tile.label)
        .accessibilityIdentifier("shopTile-\(tile.id)")
    }
}
