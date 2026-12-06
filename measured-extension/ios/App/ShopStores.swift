// Phase 400: the Shop tab's start page shortcuts and its list of stores that
// work best in Safari.
//
// The list ships inside the app (ios/shop/flags.json, copied into Shop/) and
// changes only with an app update: nothing is downloaded from Measured Size.
// It comes from the Shop tab measured against the extension on each store
// (PHASE400_IOS_SHOP_TAB_FINDINGS.md has the table and how it was made).
//
// Phase 412: the Shop home's stores, every retailer Measured Size has a reader
// for (ios/shop/stores.json, made by ios/scripts/shop-stores.js from Phase
// 407's live listings): the release's seven first, each at its bra search,
// then the roster's order, then the stores that sell many brands. By name
// only, no logos. It ships inside the app too.

import Foundation

/// Phase 513 (SU-10): a store's pages for the "Shopping for" tiles, by tile ("swim", "underwear").
typealias ShopStorePages = [String: URL]

/// A store on the Shop home.
struct ShopStore: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    /// Its pages: this domain, or any address under it (target.com, www.target.com).
    let domain: String
    let url: URL
    /// "retailer" (the release's seven), "off-price" (Phase 480), "roster" or "many brands".
    let group: String
    /// Phase 459 (Dan's brief, item 14): the quick filters it sits in ("plus", "sports",
    /// "nursing"), from its brand's own record (ios/scripts/shop-stores.js storeTags()).
    var tags: [String]? = nil
    /// Phase 502 (UX-3+4, RULEBOOK 501.1): what she'll find there ("Brand store, plus sizes"), written by
    /// ios/scripts/shop-stores.js from its group and tags; the A to Z list's second line.
    var line: String? = nil
    /// Phase 502: its own brand's record id in brands.json, so the search never lists "Your size at" a store's own brand.
    var brand: String? = nil
    /// Phase 513 (SU-10, RULEBOOK 497.4): what it sells that Measured Size sizes ("bras", "swim", "underwear"), for the
    /// "Shopping for" tiles (the swimUnderwear flag on); and where its swim and underwear tiles open it, where that isn't
    /// its own address (ios/scripts/shop-stores.js).
    var categories: [String]? = nil
    var pages: ShopStorePages? = nil
    /// Phase 523 (Shop option 1): its kind, the Browse tile it belongs to ("big", "department", "offPrice", "plus",
    /// "sports", "nursing", "brands", "more"), whose color tints its letter tile.
    var type: String? = nil

    /// Phase 513: the store, opened at a "Shopping for" tile's page ("swim", "underwear"), or as it is.
    func opened(for tile: String) -> ShopStore {
        guard let page = pages?[tile] else { return self }
        return ShopStore(id: id, name: name, domain: domain, url: page, group: group, tags: tags, line: line, brand: brand, categories: categories, pages: pages, type: type)
    }

    /// Whether a page is this store's.
    func owns(_ host: String) -> Bool {
        let host = host.lowercased()
        return host == domain || host.hasSuffix("." + domain)
    }

    /// What her search matches: the name, with or without its spaces and marks, and the domain.
    func matches(_ query: String) -> Bool {
        let wanted = ShopStore.folded(query)
        guard !wanted.isEmpty else { return true }
        return ShopStore.folded(name).contains(wanted) || ShopStore.folded(name).replacingOccurrences(of: " ", with: "").contains(wanted.replacingOccurrences(of: " ", with: ""))
            || domain.contains(wanted.replacingOccurrences(of: " ", with: ""))
    }

    static func folded(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
            .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
            .replacingOccurrences(of: "\u{2019}", with: "'")
    }
}

final class ShopStoreList {
    static let shared = ShopStoreList(data: ShopFiles.data("stores.json"))

    private struct List: Decodable {
        let stores: [ShopStore]
        /// Phase 502 (UX-3+4): Phase 501's directory, new fields only, each optional.
        var headline: [String]? = nil
        var bigStores: [String]? = nil
        var tiles: [ShopTileData]? = nil
    }
    let stores: [ShopStore]
    /// Phase 502: Dan's seven, by id, in his order (RULEBOOK 501.2).
    let headline: [String]
    /// Phase 502: Amazon, Walmart and Target, by id.
    let bigStores: [String]
    /// Phase 502: the tiles, in Dan's order, each with its stores by id.
    let tiles: [ShopTileData]

    init(data: Data?) {
        let list = data.flatMap { try? JSONDecoder().decode(List.self, from: $0) }
        stores = list?.stores ?? []
        headline = list?.headline ?? []
        bigStores = list?.bigStores ?? []
        tiles = list?.tiles ?? []
    }

    func store(id: String) -> ShopStore? { stores.first { $0.id == id } }

    /// Phase 523: the store that is a brand's own (its record's id in My sizes), where the list has one.
    func store(brand id: String) -> ShopStore? { stores.first { $0.brand == id } }

    /// The store a page belongs to, if it is on the list.
    func store(for url: URL?) -> ShopStore? {
        guard let host = url?.host else { return nil }
        return stores.first { $0.owns(host) }
    }

    /// Phase 415: a store's place in the list (its initials' colour).
    func index(of store: ShopStore) -> Int { stores.firstIndex(of: store) ?? 0 }

    /// The stores her search matches, in the list's order.
    func matching(_ query: String) -> [ShopStore] {
        stores.filter { $0.matches(query) }
    }
}

/// A store on the list.
struct ShopFlag: Decodable, Equatable {
    let host: String
    let reason: String
    let provisional: Bool
}

final class ShopFlags {
    static let extensionID = "com.measuredsize.ios.extension"
    static let shared = ShopFlags(data: ShopFiles.data("flags.json"))

    private struct List: Decodable { let stores: [ShopFlag] }
    let stores: [ShopFlag]
    /// Set by a UI test, to show the banner on a saved page (ShopTestHooks).
    var forceAll = false

    init(data: Data?) {
        stores = data.flatMap { try? JSONDecoder().decode(List.self, from: $0) }?.stores ?? []
    }

    /// The store's entry, matched on the page's host or any domain above it.
    func flag(for url: URL?) -> ShopFlag? {
        guard let host = url?.host?.lowercased() else { return nil }
        if forceAll { return ShopFlag(host: host, reason: "test", provisional: true) }
        return stores.first { host == $0.host || host.hasSuffix("." + $0.host) }
    }
}

/// The banner on a store on the list, in plain words: one or two short
/// sentences, never the reason the store is on the list.
enum ShopBanner {
    static func text(_ state: ExtensionState) -> String {
        switch state {
        case .on: return "This store works best in Safari with Measured Size."
        case .off: return "This store works best in Safari with Measured Size. Turn it on first in Settings, Apps, Safari, Extensions."
        case .unknown: return "This store works best in Safari with Measured Size. If it isn't on yet, set it up first."
        }
    }
}
