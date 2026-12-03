// Phase 502 (UX-3+4, RULEBOOK 497.4 and 497.5, round 3): "Your stores", the same shelf on Home and the Shop home. Her
// favorites as larger cards, two to a row (a row that scrolled sideways read as cut off, Phase 415), each its name, its
// line and the star; then her recent stores as one line, "Recent: [store] · [store]", each name a link. A favorite is
// never repeated in Recent (Phase 459). The UI tests find each piece by its identifier, named by the screen it is on.

import SwiftUI

struct StoreShelf: View {
    let favourites: [ShopStore]
    let recent: [ShopStore]
    /// "home" or "shop": the identifiers' first word.
    let screen: String
    let open: (ShopStore) -> Void
    let isFavourite: (ShopStore) -> Bool
    let toggle: (ShopStore) -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    /// Home names a store by its id ("homeStore-target"), the Shop tab by its name ("shopStore-Target"), as before.
    private func storeID(_ store: ShopStore) -> String { screen == "home" ? "homeStore-\(store.id)" : "shopStore-\(store.name)" }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !favourites.isEmpty {
                // Two to a row (one at the accessibility sizes), every card made at once: a handful at most.
                let perRow = typeSize.isAccessibilitySize ? 1 : 2
                let rows = stride(from: 0, to: favourites.count, by: perRow).map { Array(favourites[$0 ..< min($0 + perRow, favourites.count)]) }
                Grid(alignment: .topLeading, horizontalSpacing: 10, verticalSpacing: 10) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                        GridRow(alignment: .top) {
                            ForEach(row) { store in card(store) }
                            if row.count < perRow {
                                Color.clear
                                    .gridCellUnsizedAxes([.horizontal, .vertical])
                                    .accessibilityHidden(true)
                            }
                        }
                    }
                }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("\(screen)Favourites")
            }
            if !recent.isEmpty {
                WordFlow {
                    Image(systemName: "clock")
                        .foregroundStyle(Theme.softB)
                        .accessibilityHidden(true)
                    Text("Recent:")
                        .foregroundStyle(Theme.softB)
                    ForEach(Array(recent.enumerated()), id: \.element.id) { at, store in
                        if at > 0 {
                            Text("\u{00B7}")
                                .foregroundStyle(Theme.softB)
                                .accessibilityHidden(true)
                        }
                        Button { open(store) } label: {
                            Text(store.name)
                                .fontWeight(.semibold)
                                .foregroundStyle(Theme.sizeB)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(store.name)
                        .accessibilityHint("Opens the store.")
                        .accessibilityIdentifier(storeID(store))
                    }
                }
                .font(.subheadline)
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("\(screen)Recent")
            }
        }
    }

    /// A favorite: its name, its line, the star; a top edge in the star's color.
    private func card(_ store: ShopStore) -> some View {
        HStack(alignment: .top, spacing: 0) {
            Button { open(store) } label: {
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
                .frame(maxWidth: .infinity, minHeight: 50, alignment: .topLeading)
                .padding(.leading, 12)
                .padding(.vertical, 10)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(ShopDirectory.rowLabel(store))
            .accessibilityHint("Opens the store.")
            .accessibilityIdentifier(storeID(store))
            Button { toggle(store) } label: {
                Image(systemName: isFavourite(store) ? "star.fill" : "star")
                    .font(.subheadline)
                    .foregroundStyle(Theme.starB)
                    .frame(width: 40, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(isFavourite(store) ? "Remove \(store.name) from favorites" : "Add \(store.name) to favorites")
            .accessibilityIdentifier("\(screen)Favourite-\(store.id)")
        }
        .overlay(alignment: .top) {
            Rectangle()
                .fill(Theme.starB)
                .frame(height: 3)
                .accessibilityHidden(true)
        }
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .cardB(radius: 14)
    }
}
