// Phase 502 (UX-3+4 of the 1.1.0 redesign, Dan's brief docs/archive/PHASE_NEXT_UX34_SHOP_HOME.md): the store directory
// the Shop tab, Home, the welcome and About show, worked out from Phase 501's data, never typed in a view:
// ios/shop/stores.json (headline, bigStores, tiles, each store's line and brand) and the calculator's brand list
// (Calculator/bra-size-calculator-data.js, the brands in My sizes).
//
// The words are src/storeDirectory.js's, the extension's and the site's, word for word (RULEBOOK 497 and 501):
// ios/scripts/shop-directory-expected.js writes what that module says into UITests/ShopDirectoryExpected.json, and
// ShopUITests.testTheDirectorySaysWhatTheExtensionSays compares the app's words to it on the Mac (the probe below,
// Debug only), so the two can't drift apart. Nothing here is sizing; nothing is sent anywhere.

import Foundation
import SwiftUI

/// A tile as stores.json keeps it (RULEBOOK 501.1).
struct ShopTileData: Decodable, Hashable {
    let id: String
    let name: String
    /// "shoppingFor" (Bras, Swim, Underwear) or "browse".
    let section: String
    /// "swimUnderwear" for the Shopping for tiles, shown only with that flag on.
    var flag: String? = nil
    let stores: [String]
    /// Phase 523 (Dan, 2026-11-27): the stores a Shopping for tile names, by id; else its first three.
    var examples: [String]? = nil
}

/// A tile as the Shop tab shows it: its stores, its three example names and whether it holds more than it names.
struct ShopTile: Identifiable, Hashable {
    let id: String
    let name: String
    let section: String
    let stores: [ShopStore]
    let examples: [String]
    /// "and more" only when it's true (RULEBOOK 501.8): more stores than it names.
    let more: Bool
    /// What VoiceOver reads (RULEBOOK 497.4, 501.8).
    let label: String
    /// The Plus size list's line (RULEBOOK 497.4); nil on every other tile.
    let subtitle: String?

    /// The tile's second line: its names, as drawn (round 3).
    var namesLine: String { examples.joined(separator: ", ") }
}

/// A letter of "All stores, A to Z" and its stores, in order.
struct ShopLetterSection: Identifiable, Hashable {
    let letter: String
    var stores: [ShopStore]
    var id: String { letter }
}

/// A brand in My sizes that her search matched and that is not a store on the list (RULEBOOK 497.3).
struct ShopBrandRow: Identifiable, Hashable {
    let id: String
    let name: String
    let note: String
    let title: String
    let hint: String
}

/// What her search found: stores first, then brands; the no-match line where neither.
struct ShopSearchResult {
    let stores: [ShopStore]
    let brands: [ShopBrandRow]
    let noMatch: String?
}

/// Phase 502: the swim and underwear flag. Phase 508 (SU-2): one source of truth, src/featureFlags.js, read from the
/// copy inside the Safari extension the app carries (ExtensionFiles, as the manifest is read): the very file Safari's
/// extension and the Shop tab's card run. Its flags' line is JSON. A Debug build may turn a flag on or off with a launch
/// argument (`-swimUnderwear on`); a Release build has no such argument and reads the file alone, where
/// src/featureFlags.test.js keeps every flag off before 1.1.0. (No store is marked for the Shopping for tiles until
/// SU-10, so they still don't show.)
enum AppFlags {
    /// The flags as src/featureFlags.js sets them; none where the file can't be read (every flag off).
    static let source: [String: Bool] = flags(in: ExtensionFiles.text("src/featureFlags.js"))

    /// The flags' line of src/featureFlags.js: "const MEASURED_FEATURE_FLAGS = Object.freeze({...});", its object JSON.
    static func flags(in text: String?) -> [String: Bool] {
        guard let text,
              let line = text.split(whereSeparator: { $0.isNewline }).first(where: { $0.hasPrefix("const MEASURED_FEATURE_FLAGS = Object.freeze(") }),
              let open = line.firstIndex(of: "{"), let close = line.lastIndex(of: "}"), open < close,
              let object = try? JSONSerialization.jsonObject(with: Data(line[open...close].utf8)) as? [String: Any] else { return [:] }
        return object.compactMapValues { $0 as? Bool }
    }

    static var swimUnderwear: Bool {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let at = args.firstIndex(of: "-swimUnderwear"), at + 1 < args.count { return args[at + 1] == "on" }
        #endif
        return source["swimUnderwear"] == true
    }

    /// Phase 508: what the popup the app runs (the Shop tab's card, the UI tests' stand-in for Safari) is told, in the
    /// bridge's setup line (src/featureFlags.js measuredFlagAppSetup()): a Debug build's launch argument only. A Release
    /// build tells it nothing, so the popup reads the file alone, as Safari's own extension does.
    static var popupSetup: String {
        #if DEBUG
        // Phase 520: either way, so a Debug launch with -swimUnderwear off is off in the card too (src/featureFlags.js
        // measuredFlagOn() takes the app's answer first); with no argument, the bundled file's answer.
        return swimUnderwear ? ", flags: { swimUnderwear: true }" : ", flags: { swimUnderwear: false }"
        #else
        return ""
        #endif
    }
}

/// The brands in My sizes, as the calculator lists them (the same file My sizes runs): each one's id and name, and how
/// many lead the list.
struct ShopBrandList {
    static let shared = ShopBrandList(text: ShopBrandList.calculatorText())

    let brands: [(id: String, name: String)]
    let leading: Int

    init(text: String?) {
        var brands: [(id: String, name: String)] = []
        var leading = 0
        // The file is "const MEASURED_CALCULATOR_DATA = {...};": the object between its first "{" and its last "}", as
        // src/storeDirectory.test.js and audits/ux-plan-mockup.js read it.
        if let text, let first = text.firstIndex(of: "{"), let last = text.lastIndex(of: "}"), first < last,
           let object = try? JSONSerialization.jsonObject(with: Data(text[first...last].utf8)) as? [String: Any] {
            leading = (object["leading"] as? NSNumber)?.intValue ?? 0
            let list = ((object["brandData"] as? [String: Any])?["brands"] as? [[String: Any]]) ?? []
            for brand in list {
                guard let id = brand["id"] as? String, let name = brand["display_name"] as? String else { continue }
                brands.append((id: id, name: name))
            }
        }
        self.brands = brands
        self.leading = leading
    }

    private static func calculatorText() -> String? {
        let folder = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        return try? String(contentsOf: folder.appendingPathComponent("Calculator/bra-size-calculator-data.js"), encoding: .utf8)
    }

    /// Home's third card: the first three of the calculator's leading brands whose names carry no store in brackets
    /// ("Auden (Target)"), as the approved mock-up reads them.
    var homeExamples: [String] {
        Array(brands.prefix(leading).map { $0.name }.filter { !$0.contains("(") }.prefix(3))
    }
}

/// The directory's words and what they are worked out from.
enum ShopDirectory {
    // RULEBOOK 497 and 501, word for word (src/storeDirectory.js STORE_DIRECTORY_WORDS).
    static let whereItWorks = "Where it works"
    static let seeAll = "See all"
    static let plusList = "Stores that carry bras in larger bands."
    static let noMatch = "Not on the list. On other stores, Measured Size reads what it can and says when it can't. Type the store's web address and tap Go."
    static let searchPrompt = "Find your store"
    static let searchHint = "Type a store's name. To open any other store, type its web address."
    static let browse = "Browse"
    static let shoppingFor = "Shopping for"
    static let allStores = "All stores, A to Z"
    static let yourStores = "Your stores"

    private static var list: ShopStoreList { ShopStoreList.shared }

    /// "A, B and C"
    static func listWords(_ names: [String]) -> String {
        guard names.count >= 2 else { return names.joined() }
        return "\(names.dropLast().joined(separator: ", ")) and \(names[names.count - 1])"
    }

    /// The text her search is matched on (src/storeDirectory.js storeDirectoryFold, ShopStore.folded).
    static func fold(_ text: String) -> String {
        ShopStore.folded(text).lowercased()
    }

    // MARK: The band (RULEBOOK 497.2)

    /// Dan's seven, by id, in his order.
    static var bandStores: [ShopStore] { list.headline.compactMap { list.store(id: $0) } }
    /// "Amazon, Walmart, Target, Macy's, Kohl's, Nordstrom, TJ Maxx and many more."
    static var bandText: String { "\(bandStores.map(\.name).joined(separator: ", ")) and many more." }
    /// "Where it works: [the seven names] and many more. See all stores."
    static var bandLabel: String { "\(whereItWorks): \(bandText) See all stores." }
    /// The first three of Dan's names (Home's first card, the welcome).
    static var firstThree: String { bandStores.prefix(3).map(\.name).joined(separator: ", ") }

    // MARK: Home and the welcome (RULEBOOK 497.5, 497.6)

    /// Home's first card, "Shop online".
    static var shopOnlineLine: String {
        AppFlags.swimUnderwear
            ? "Your size on bras, swim and underwear at \(firstThree) and many more stores."
            : "Your size on every bra at \(firstThree) and many more stores."
    }
    /// Home's third card, "Your size at each brand".
    static var eachBrandLine: String {
        "\(ShopBrandList.shared.homeExamples.joined(separator: ", ")) and many more, in their own labels, even with no signal."
    }
    /// The welcome's line.
    static var worksAtLine: String { "Works at \(firstThree) and many more stores." }

    // MARK: The tiles (RULEBOOK 497.4, 501.8)

    /// The tiles in Dan's order; the Shopping for tiles only with the flag on; a tile that holds no store isn't given.
    static func tiles(swimUnderwear: Bool = AppFlags.swimUnderwear) -> [ShopTile] {
        list.tiles
            .filter { $0.flag == nil || ($0.flag == "swimUnderwear" && swimUnderwear) }
            .map { data in
                let stores = data.stores.compactMap { list.store(id: $0) }
                let examples = data.examples.map { ids in ids.compactMap { list.store(id: $0)?.name } } ?? Array(stores.prefix(3).map(\.name))
                let more = stores.count > examples.count
                let label = more ? "\(data.name): \(examples.joined(separator: ", ")) and more." : "\(data.name): \(listWords(examples))."
                return ShopTile(id: data.id, name: data.name, section: data.section, stores: stores, examples: examples, more: more,
                                label: label, subtitle: data.id == "plus" ? plusList : nil)
            }
            .filter { !$0.stores.isEmpty }
    }

    // MARK: All stores, A to Z (RULEBOOK 497.4)

    /// A section per first letter, each store with its line; a name not starting with a letter under "#", last.
    static var aToZ: [ShopLetterSection] {
        let sorted = list.stores.sorted { a, b in
            let (x, y) = (sortKey(a.name), sortKey(b.name))
            return x == y ? a.id < b.id : x.lexicographicallyPrecedes(y)
        }
        var sections: [ShopLetterSection] = []
        for store in sorted {
            let first = fold(store.name).first.map { String($0).uppercased() } ?? "#"
            let letter = first.count == 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZ".contains(first) ? first : "#"
            if let at = sections.firstIndex(where: { $0.letter == letter }) {
                sections[at].stores.append(store)
            } else {
                sections.append(ShopLetterSection(letter: letter, stores: [store]))
            }
        }
        return sections.filter { $0.letter != "#" } + sections.filter { $0.letter == "#" }
    }

    /// The order src/storeDirectory.js gives with localeCompare('en', { sensitivity: 'base' }): no case, no accents, and,
    /// as the Unicode collation's default does, a space before any mark, a mark before any digit, a digit before any
    /// letter ("La Senza" before "Lane Bryant"). Written out rather than left to Foundation's own comparison, which may
    /// pass over spaces and marks and so put Lane Bryant first.
    static func sortKey(_ name: String) -> [UInt32] {
        fold(name).unicodeScalars.map { scalar in
            let value = scalar.value
            if scalar.properties.isWhitespace { return 0x10000 }
            if (0x30...0x39).contains(value) { return 0x30000 + value }
            if (0x61...0x7A).contains(value) { return 0x40000 + value }
            if scalar.properties.isAlphabetic { return 0x50000 + value }
            return 0x20000 + value
        }
    }

    /// A row's words for VoiceOver: "[Store], [its line]".
    static func rowLabel(_ store: ShopStore) -> String {
        guard let line = store.line, !line.isEmpty else { return store.name }
        return "\(store.name), \(line)"
    }

    // MARK: The search (RULEBOOK 497.3)

    /// Stores first, in the list's order, then the brands in My sizes it matches that are not a store on the list; the
    /// no-match line where neither; nothing typed, nothing.
    static func search(_ query: String) -> ShopSearchResult {
        let wanted = fold(query)
        guard !wanted.isEmpty else { return ShopSearchResult(stores: [], brands: [], noMatch: nil) }
        let stores = list.stores.filter { $0.matches(query) }
        let storeBrands = Set(list.stores.compactMap(\.brand))
        let storeNames = Set(list.stores.map { fold($0.name) })
        var seen = Set<String>()
        var brands: [ShopBrandRow] = []
        for brand in ShopBrandList.shared.brands {
            let folded = fold(brand.name)
            if storeBrands.contains(brand.id) || storeNames.contains(folded) || seen.contains(folded) { continue }
            guard folded.contains(wanted) || folded.replacingOccurrences(of: " ", with: "").contains(wanted.replacingOccurrences(of: " ", with: "")) else { continue }
            seen.insert(folded)
            brands.append(ShopBrandRow(id: brand.id, name: brand.name, note: "\(brand.name) isn't a store on the list.",
                                       title: "Your size at \(brand.name)", hint: "Opens My sizes at \(brand.name)."))
        }
        return ShopSearchResult(stores: stores, brands: brands, noMatch: stores.isEmpty && brands.isEmpty ? noMatch : nil)
    }

    // MARK: About (RULEBOOK 497.1, 501.3): the only place counts appear

    static var aboutLine: String {
        "Measured Size reads \(list.stores.count) stores and knows the sizes of \(ShopBrandList.shared.brands.count) brands. The stores are in the Shop tab; the brands in My sizes."
    }

    // MARK: The UI tests' probe (Debug only)

    /// Everything above, for ShopUITests to compare with ShopDirectoryExpected.json (src/storeDirectory.js's words): the
    /// band, the tiles, the A to Z sections, the searches it is given, Home's lines, the welcome's and About's, by key.
    static func probe(queries: [String]) -> [String: Any] {
        let tileList = tiles(swimUnderwear: false).map { tile -> [String: Any] in
            var out: [String: Any] = ["id": tile.id, "name": tile.name, "examples": tile.examples, "more": tile.more, "label": tile.label,
                                      "stores": tile.stores.map(\.id)]
            if let subtitle = tile.subtitle { out["subtitle"] = subtitle }
            return out
        }
        let sections = aToZ.map { section -> [String: Any] in
            ["letter": section.letter, "stores": section.stores.map { ["name": $0.name, "line": $0.line ?? ""] }]
        }
        var searches: [String: Any] = [:]
        for query in queries {
            let found = search(query)
            let entry: [String: Any] = ["stores": found.stores.map(\.id), "brands": found.brands.map { [$0.note, $0.title, $0.hint] },
                                        "noMatch": found.noMatch.map { $0 as Any } ?? NSNull()]
            searches[query] = entry
        }
        // Phase 523 (Dan, 2026-11-27): the Shopping for tiles (the flag on), and each store's garment icons and type.
        let shoppingFor = tiles(swimUnderwear: true).filter { $0.section == "shoppingFor" }
            .map { tile -> [String: Any] in ["id": tile.id, "examples": tile.examples, "label": tile.label] }
        var garments: [String: Any] = [:]
        for store in list.stores {
            garments[store.id] = ["lit": ShopGarmentWords.garments.filter { (store.categories ?? []).contains($0) },
                                  "label": ShopGarmentWords.label(store), "type": store.type ?? ""] as [String: Any]
        }
        let object: [String: Any] = [
            "band": ["title": whereItWorks, "text": bandText, "seeAll": seeAll, "label": bandLabel],
            "shoppingFor": shoppingFor,
            "garments": garments,
            "tiles": tileList,
            "aToZ": sections,
            "searches": searches,
            "home": ["shopOnline": shopOnlineLine, "eachBrand": eachBrandLine],
            "welcome": worksAtLine,
            "about": ["title": whereItWorks, "text": aboutLine],
        ]
        return object
    }

    /// One key of the probe as JSON, {"v": its value}, a short label for each.
    static func probeJSON(_ value: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: ["v": value], options: [.sortedKeys]) else { return "{}" }
        return String(decoding: data, as: UTF8.self)
    }

    static let probeKeys = ["band", "tiles", "aToZ", "searches", "home", "welcome", "about", "shoppingFor", "garments"]
}

/// Phase 502: the probe ShopUITests reads (Debug only, `-shopDirectoryProbe "wal|nord|..."`): a tiny clear text whose
/// VoiceOver label is ShopDirectory.probe(queries:), the directory as the app works it out. Nothing in a Release build.
@MainActor
enum ShopDirectoryProbe {
    static var view: AnyView {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        guard let at = args.firstIndex(of: "-shopDirectoryProbe"), at + 1 < args.count else { return AnyView(EmptyView()) }
        let queries = args[at + 1].split(separator: "|").map(String.init)
        let object = ShopDirectory.probe(queries: queries)
        return AnyView(
            VStack(spacing: 0) {
                ForEach(ShopDirectory.probeKeys, id: \.self) { key in
                    Text("directory")
                        .font(.system(size: 2))
                        .foregroundStyle(.clear)
                        .frame(width: 4, height: 4)
                        .accessibilityElement()
                        .accessibilityLabel(ShopDirectory.probeJSON(object[key].map { $0 } ?? NSNull()))
                        .accessibilityIdentifier("shopDirectoryProbe-\(key)")
                }
            }
        )
        #else
        return AnyView(EmptyView())
        #endif
    }
}
