// Phase 460 (Dan's brief, app features, item 2, 2026-10-22, and the addendum of
// 2026-10-24, items 5 and 6): Share my sizes. From My sizes, she picks the brands
// (her favorite stores' brands picked already, or the first five of My sizes'
// order with none; no limit), sees the text, and only then opens the iPhone's own
// share sheet. The text is her size at each brand in its own labels with its
// rating word, a brand she picked that doesn't make her size "not made in my
// size", ending "Find your size at measuredsize.com" (ios/mysizes/answers.js
// mySizesShareText()): sizes only, never her measurements, the size she wears now
// or any date. Measured Size sends nothing; she chooses where it goes. Text only
// in 1.0.5: no image card.

import SwiftUI

struct MySizesShareView: View {
    @ObservedObject var model: MySizesModel
    /// The brands she can share: those with a size for her (canShare).
    let rows: [MySizesRow]
    @State private var chosen: Set<String>
    @State private var query = ""
    @State private var text: String?
    @Environment(\.dismiss) private var dismiss

    static let intro = "Choose the brands to share. Only your sizes go in, never your measurements, and you choose where they go."

    init(model: MySizesModel, rows: [MySizesRow], preselected: Set<String>) {
        self.model = model
        // My sizes' order: the brands that make her size first, then the rest.
        self.rows = rows.filter(\.isMade) + rows.filter { !$0.isMade }
        _chosen = State(initialValue: preselected.intersection(rows.map(\.id)))
    }

    /// A brand she can pick: one with a size for her, in its band and cup or its letters, or one that
    /// doesn't make her size (shared as "not made in my size"). A brand whose letter is read on each
    /// listing, with no band and cup size, has nothing to share.
    static func canShare(_ row: MySizesRow) -> Bool {
        !row.isMade || row.cells.contains { $0.size != nil }
    }

    /// Picked to start with (the addendum, item 6): the brands of her favorite stores (a brand's own
    /// store, by its name), or, with none, the first five that make her size, in My sizes' order.
    @MainActor static func favouriteBrands(_ rows: [MySizesRow]) -> Set<String> {
        let names = Set(ShopPlaces.shared.favourites.map { $0.name.lowercased() })
        let favourites = Set(rows.filter { names.contains($0.name.lowercased()) }.map(\.id))
        if !favourites.isEmpty { return favourites }
        return Set(rows.filter { $0.isMade && canShare($0) }.prefix(5).map(\.id))
    }

    private var shown: [MySizesRow] {
        let wanted = query.trimmingCharacters(in: .whitespaces).lowercased()
        return wanted.isEmpty ? rows : rows.filter { $0.search.contains(wanted) }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text(Self.intro)
                        .foregroundStyle(Theme.soft)
                        .fixedSize(horizontal: false, vertical: true)
                    if let text, !chosen.isEmpty {
                        Text(text)
                            .font(.callout)
                            .foregroundStyle(Theme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                            .textSelection(.enabled)
                            .accessibilityIdentifier("shareText")
                    } else {
                        Text("Choose at least one brand.")
                            .foregroundStyle(Theme.soft)
                            .accessibilityIdentifier("shareNoneChosen")
                    }
                } header: {
                    Text("What you'll share")
                }
                Section {
                    ForEach(shown) { row in
                        brandRow(row)
                    }
                } header: {
                    Text("Brands")
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Theme.page)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Find a brand")
            .navigationTitle("Share my sizes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    ShareLink(item: text ?? "") {
                        Text("Share")
                            .fontWeight(.semibold)
                    }
                    .disabled(text == nil || chosen.isEmpty)
                    .accessibilityIdentifier("shareSend")
                }
            }
            .task(id: chosen) {
                guard let saved = model.saved, !chosen.isEmpty else {
                    text = nil
                    return
                }
                let made = await MySizesEngine.shared.shareText(saved: saved, ids: Array(chosen))
                text = made?.isEmpty == false ? made : nil
            }
        }
        .accessibilityIdentifier("shareSheet")
    }

    /// A brand's sizes with their rating words, "32DDD (Strong Match); 34DD (Good Match)", or that none is made.
    /// Phase 461: spelled out step by step, so the compiler's type checker never has to guess (first compile).
    private static func sizesText(_ row: MySizesRow) -> String {
        guard row.isMade else { return "Not made in your size" }
        var parts: [String] = []
        for cell in row.cells {
            guard let size = cell.size else { continue }
            let badge: String = cell.badge ?? ""
            parts.append("\(size) (\(badge))")
        }
        return parts.joined(separator: "; ")
    }

    /// A brand to tick: its name, and its sizes with their rating words.
    private func brandRow(_ row: MySizesRow) -> some View {
        let on = chosen.contains(row.id)
        let sizes = Self.sizesText(row)
        return Button {
            if on { chosen.remove(row.id) } else { chosen.insert(row.id) }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: on ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(on ? Theme.rose : Theme.muted)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.name)
                        .font(.headline)
                        .foregroundStyle(Theme.ink)
                    Text(sizes)
                        .font(.subheadline)
                        .foregroundStyle(Theme.soft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(row.name), \(sizes)")
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
        .accessibilityIdentifier("shareBrand-\(row.id)")
    }
}
