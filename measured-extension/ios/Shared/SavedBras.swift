// Phase 469 (Dan, 2026-11-04): Saved bras, one list for the app and the Safari
// extension (his answer 6). Built into both (the Xcode project's "Shared" folder
// belongs to both targets).
//
// The list is one small file in the App Group (Phase 419's folder), the only copy:
// the app reads and changes it here, and Safari's popup does through its own messages to
// the extension's handler (SafariWebExtensionHandler.swift). It is changed one bra at a
// time, so neither side's save can overwrite the other's; "the newest save wins", right
// for her one measurements record, could silently lose a bra here. The app and Safari
// don't change it at the same moment in any way a person can (at most one is in front, or
// two on an iPad's Split View, at human speed), and each write is atomic.
//
// What a bra holds is what the card showed the day she saved it, dated: never a new
// answer. It is encrypted while the phone is locked and left out of backups, as the shared
// record is, and it never leaves the phone. "Delete my saved data" in either place deletes
// it at once (SharedMessages' "delete", ShopStorage.clear()). The popup's half, with the
// same fields and rules, is src/savedBras.js; src/savedBras.test.js and ios/ios.test.js hold
// the two together.

import Foundation

/// One saved bra, in the extension's shape; `init?` is src/savedBras.js savedCleanEntry().
struct SavedBra: Identifiable, Equatable {
    static let textMax = 300
    static let addressMax = 2048
    static let tones: Set<String> = ["great", "good", "sister", "likely", "uncertain", "neutral", "warn"]
    /// Phase 485: a tag the in-store scanner read (ScanView): no web address, its id "scan:" and the time she saved it,
    /// and this in place of a store (src/savedBras.js SAVED_SCANNED_STORE, the same).
    static let scannedStore = "Scanned in a store"

    let id: String
    let address: String
    let store: String
    let brand: String
    let style: String
    let photo: String
    let colour: String
    let caption: String
    let size: String
    let struck: Bool
    let yours: String
    let herNote: String
    let badge: String
    let tone: String
    let reason: String
    let stock: String
    /// When she saved it, in milliseconds since 1970, as the popup's Date.now().
    let savedAt: Double
    /// Phase 513 (SU-10, RULEBOOK 497.11): what it is, where it isn't a bra ("swim_top", "swim_bottom", "one_piece",
    /// "swim_set", "underwear"); nil for a bra, so a bra's entry is the old one exactly (src/savedBras.js SAVED_KINDS).
    let kind: String?
    static let kinds: Set<String> = ["swim_top", "swim_bottom", "one_piece", "swim_set", "underwear"]

    init?(_ value: Any?) {
        guard let object = value as? [String: Any] else { return nil }
        func text(_ key: String) -> String { String((object[key] as? String ?? "").prefix(Self.textMax)) }
        let given = object["address"] as? String ?? ""
        // Phase 485: a scanned tag has no address; its id is its own (src/savedBras.js savedCleanEntry(), the same rule).
        let scanned = given.isEmpty && Self.isScanID(object["id"] as? String)
        if !scanned {
            guard given.count <= Self.addressMax, let url = URL(string: given), url.scheme == "https" || url.scheme == "http" else { return nil }
        }
        guard let at = object["savedAt"] as? NSNumber, CFGetTypeID(at) != CFBooleanGetTypeID(),
              at.doubleValue.isFinite, at.doubleValue > 0 else { return nil }
        let address = scanned ? "" : given
        let id = object["id"] as? String ?? address
        guard !id.isEmpty, id.count <= Self.addressMax, !text("size").isEmpty else { return nil }
        self.id = id
        self.address = address
        store = scanned ? Self.scannedStore : text("store")
        brand = text("brand")
        style = text("style")
        let photo = object["photo"] as? String ?? ""
        self.photo = photo.lowercased().hasPrefix("https://") && photo.count <= Self.addressMax ? photo : ""
        colour = text("colour")
        caption = text("caption")
        size = text("size")
        struck = (object["struck"] as? Bool) == true
        yours = text("yours")
        herNote = text("herNote")
        badge = text("badge")
        let tone = object["tone"] as? String ?? ""
        self.tone = Self.tones.contains(tone) ? tone : "uncertain"
        reason = text("reason")
        stock = text("stock")
        savedAt = at.doubleValue
        let kind = object["kind"] as? String ?? ""
        self.kind = Self.kinds.contains(kind) ? kind : nil
    }

    /// "scan:" and up to 16 digits (src/savedBras.js SAVED_SCAN_ID).
    static func isScanID(_ id: String?) -> Bool {
        guard let id, id.hasPrefix("scan:") else { return false }
        let digits = id.dropFirst(5)
        return !digits.isEmpty && digits.count <= 16 && digits.allSatisfy { ("0"..."9").contains($0) }
    }

    /// Phase 485: a tag scanned in a store, with no listing to open.
    var isScanned: Bool { address.isEmpty && Self.isScanID(id) }

    var object: [String: Any] {
        var out: [String: Any] = ["id": id, "address": address, "store": store, "brand": brand, "style": style, "photo": photo, "colour": colour,
         "caption": caption, "size": size, "struck": struck, "yours": yours, "herNote": herNote, "badge": badge,
         "tone": tone, "reason": reason, "stock": stock, "savedAt": savedAt]
        if let kind { out["kind"] = kind }
        return out
    }

    /// What two names are compared by: any case, with or without an apostrophe or an accent.
    private static func savedComparable(_ text: String) -> String {
        text.decomposedStringWithCanonicalMapping
            .folding(options: .diacriticInsensitive, locale: Locale(identifier: "en_US_POSIX"))
            .replacingOccurrences(of: "'", with: "")
            .replacingOccurrences(of: "\u{2019}", with: "")
            .lowercased()
    }

    /// Whether a name holds these words whole: Gap is in "Gap Lace Bra", not in "Gapless Bra".
    private static func nameHolds(_ name: String, _ words: String) -> Bool {
        var from = name.startIndex
        while from < name.endIndex, let found = name.range(of: words, range: from..<name.endIndex) {
            let before: Character = found.lowerBound > name.startIndex ? name[name.index(before: found.lowerBound)] : " "
            let after: Character = found.upperBound < name.endIndex ? name[found.upperBound] : " "
            if !(before.isLetter || before.isNumber) && !(after.isLetter || after.isNumber) { return true }
            from = name.index(after: found.lowerBound)
        }
        return false
    }

    /// The entry's name (Dan's Chrome check, merge prompt, answer 6): the listing's own name alone where it already
    /// contains the brand's name, else the brand in front. "Auden (Target)" is named Auden, its brackets say where it
    /// is sold; "Lane Bryant / Cacique" has two names (src/savedBras.js savedTitle(), the same).
    var title: String {
        let maker = self.brand.trimmingCharacters(in: .whitespaces)
        let name = self.style.trimmingCharacters(in: .whitespaces)
        if maker.isEmpty { return name }
        let listing = Self.savedComparable(name)
        let named = maker.replacingOccurrences(of: "\\s*\\(.*\\)\\s*$", with: "", options: .regularExpression)
            .components(separatedBy: " / ")
            .map(Self.savedComparable)
            .filter { !$0.isEmpty }
        return named.contains { Self.nameHolds(listing, $0) } ? name : "\(maker) \(name)".trimmingCharacters(in: .whitespaces)
    }

    private static let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    private static let lowered: Set<String> = ["In", "Out", "Sold", "Not", "No", "Only", "Low", "Limited", "Check", "Availability",
                                               "Available", "Unavailable", "Closest", "Your", "Back", "Backordered", "Ships", "Product", "Size",
                                               "This", "The", "You're"]

    /// "Nov 4", with the year if it's another (src/savedBras.js savedDayWords()).
    func dayWords(now: Date = Date()) -> String {
        let calendar = Calendar(identifier: .gregorian)
        let at = Date(timeIntervalSince1970: savedAt / 1000)
        let parts = calendar.dateComponents([.year, .month, .day], from: at)
        let thisYear = calendar.component(.year, from: now)
        let year = parts.year == thisYear ? "" : ", \(parts.year ?? thisYear)"
        return "\(Self.months[(parts.month ?? 1) - 1]) \(parts.day ?? 1)\(year)"
    }

    /// "Saved Nov 4: in stock", the one way a stock line is ever shown in the list: never without its date
    /// (src/savedBras.js savedDateLine(), the same words).
    func dateLine(now: Date = Date()) -> String {
        let date = "Saved \(dayWords(now: now))"
        let words = stock.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let first = words.split(separator: " ").first else { return date }
        var said = words
        if Self.lowered.contains(String(first)) { said = words.prefix(1).lowercased() + String(words.dropFirst()) }
        return "\(date): \(said)"
    }

    /// Phase 470 (Dan's answers, 2026-11-04): "Bought it? Tell us how it fit.", the approved email, word for word
    /// (src/wrongSizeReport.js buildHowItFitReport()): this bra, its measurements only if she ticks the box, and nothing
    /// sent until she sends it from her own mail app.
    func howItFitMail(browser: String, measurements: String?, version: String, now: Date = Date()) -> URL? {
        let listing = Self.addressForReport(address)
        let host = URLComponents(string: listing)?.host?.replacingOccurrences(of: "^www\\.", with: "", options: .regularExpression) ?? ""
        let shown = size.trimmingCharacters(in: .whitespacesAndNewlines)
        let rating = badge.trimmingCharacters(in: .whitespacesAndNewlines)
        let subject = "How it fit: \(shown)\(host.isEmpty ? "" : " on \(host)")"
        // Phase 520 (the 1.1.0 audit; RULEBOOK words N7): a saved swim or underwear item (its kind) says "something" and
        // "Item", as the extension's buildHowItFitReport(); a bra's email is as before.
        var lines = [
            kind == nil ? "I bought a bra I saved in Measured Size. Here's how it fit." : "I bought something I saved in Measured Size. Here's how it fit.",
            "",
            "\(kind == nil ? "Bra" : "Item"): \(title)",
            "Store: \(store)",
            "Listing: \(listing.isEmpty ? "(not a web page)" : listing)",
            "Size shown: \(shown)\(rating.isEmpty ? "" : " (\(rating))")",
            "Saved: \(dayWords(now: now))",
            "Browser: \(browser)",
        ]
        if let measurements { lines.append("My measurements: \(measurements)") }
        lines += ["", "How it fit (for example, the size you bought and how the band and cups feel):", "", "", "Measured Size \(version)"]
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.!~*'()")
        guard let to = subject.addingPercentEncoding(withAllowedCharacters: allowed),
              let body = lines.joined(separator: "\n").addingPercentEncoding(withAllowedCharacters: allowed) else { return nil }
        return URL(string: "mailto:support@measuredsize.com?subject=\(to)&body=\(body)")
    }

    /// The address trimmed to what names the listing, as every report trims it (src/wrongSizeReport.js listingAddressForReport()).
    static func addressForReport(_ address: String) -> String {
        guard var parts = URLComponents(string: address), let scheme = parts.scheme, scheme == "http" || scheme == "https" else { return "" }
        let kept: Set<String> = ["variant", "preselect", "color", "colour", "size", "sku", "skuid", "pid", "id", "itemid", "productid", "style", "selectedsize", "selectedcolor"]
        let items = (parts.queryItems ?? []).filter { kept.contains($0.name.lowercased()) }
        parts.queryItems = items.isEmpty ? nil : items
        parts.fragment = nil
        return parts.string ?? ""
    }

    /// Her measurements as she entered them (src/wrongSizeReport.js measurementsForReport()).
    /// Phase 520 (the 1.1.0 audit; RULEBOOK words N22): and her waist and hips, each only where saved, for a swim or
    /// underwear item (withWaistHips), as the extension's measurementsForReport(m, item).
    static func reportWords(_ object: [String: Any], withWaistHips: Bool = false) -> String? {
        func number(_ key: String) -> String? {
            guard let n = (object[key] as? NSNumber)?.doubleValue else { return nil }
            let rounded = (n * 100).rounded() / 100
            return rounded == rounded.rounded() ? String(Int(rounded)) : String(rounded)
        }
        var parts: [String]
        let cm = object["unit"] as? String == "cm" && number("underbustCm") != nil && number("bustCm") != nil
        if cm, let under = number("underbustCm"), let bust = number("bustCm") {
            parts = ["underbust \(under) cm", "bust \(bust) cm"]
        } else {
            guard let under = number("underbust"), let bust = number("bust") else { return nil }
            parts = ["underbust \(under)\"", "bust \(bust)\""]
        }
        if withWaistHips {
            for key in ["waist", "hips"] {
                if cm, let value = number("\(key)Cm") {
                    parts.append("\(key) \(value) cm")
                } else if let value = number(key) {
                    parts.append("\(key) \(value)\"")
                }
            }
        }
        return parts.joined(separator: ", ")
    }

    /// The added line (Dan's answer 8): saved before her latest measurements. It recomputes nothing.
    func olderLine(measuredAt: Double?) -> String? {
        guard let measuredAt, savedAt < measuredAt else { return nil }
        return "Saved before you updated your measurements."
    }
}

/// The list, read and changed one bra at a time.
final class SavedBras {
    static let limit = 100
    static let fileName = "saved-bras.json"

    /// The phone's list, in the App Group's folder; nil where the build has no App Group (a simulator build made
    /// without signing, as the pull requests' runs are).
    static func phone() -> SavedBras? {
        guard let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: SharedMeasurements.groupID) else { return nil }
        return SavedBras(file: folder.appendingPathComponent(fileName))
    }

    /// A list in a file of its own (the app, with no App Group), or in memory only (a UI test launch).
    static func at(_ file: URL?) -> SavedBras { SavedBras(file: file) }

    private let file: URL?
    private var memory: [SavedBra] = []

    private init(file: URL?) {
        self.file = file
    }

    /// Newest first.
    func entries() -> [SavedBra] {
        guard let file else { return memory.sorted { $0.savedAt > $1.savedAt } }
        guard let data = try? Data(contentsOf: file),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let raw = object["entries"] as? [Any] else { return [] }
        return raw.compactMap { SavedBra($0) }.sorted { $0.savedAt > $1.savedAt }
    }

    enum Added { case saved, atLimit, failed }

    /// Saves a bra, or saves it again with the newer card. At 100 nothing changes unless she said yes to
    /// removing the oldest: a bra is never dropped silently.
    func add(_ bra: SavedBra, removeOldest: Bool = false) -> Added {
        var others = entries().filter { $0.id != bra.id }
        if others.count >= Self.limit {
            guard removeOldest else { return .atLimit }
            others.removeLast()
        }
        return write([bra] + others) ? .saved : .failed
    }

    @discardableResult
    func remove(id: String) -> Bool {
        write(entries().filter { $0.id != id })
    }

    @discardableResult
    func clear() -> Bool {
        guard let file else {
            memory = []
            return true
        }
        guard FileManager.default.fileExists(atPath: file.path) else { return true }
        return (try? FileManager.default.removeItem(at: file)) != nil
    }

    private func write(_ list: [SavedBra]) -> Bool {
        guard var file else {
            memory = list
            return true
        }
        let object: [String: Any] = ["version": 1, "entries": list.map(\.object)]
        guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { return false }
        do {
            try data.write(to: file, options: [.atomic, .completeFileProtection])
        } catch {
            return false
        }
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? file.setResourceValues(values)
        return true
    }
}

/// The card's messages about the list (src/savedBras.js savedStoreFor()), answered the same way by the Safari
/// extension's handler, by the Shop tab's bridge and, in a UI test, by the app's stand-in for Safari:
///
///   { type: "measuredSaved", op: "list" }                          -> { ok, entries, measuredAt? }
///   { type: "measuredSaved", op: "add", entry, removeOldest }      -> { ok, entries, measuredAt? } or { ok: false, limit: true }
///   { type: "measuredSaved", op: "remove", id }                    -> { ok, entries, measuredAt? }
///   { type: "measuredSaved", op: "clear" }                         -> { ok, entries, measuredAt? }
///
/// `measuredAt` is when she last saved her measurements, for the card's "Saved before you updated your
/// measurements."
enum SavedMessages {
    static func handles(_ message: Any?) -> Bool {
        (message as? [String: Any])?["type"] as? String == "measuredSaved"
    }

    static func answer(_ message: Any?, list: SavedBras?, measuredAt: Double?) -> [String: Any] {
        guard let body = message as? [String: Any], handles(message), let op = body["op"] as? String,
              let list else { return ["ok": false] }
        func answered() -> [String: Any] {
            var out: [String: Any] = ["ok": true, "entries": list.entries().map(\.object)]
            if let measuredAt { out["measuredAt"] = measuredAt }
            return out
        }
        switch op {
        case "list":
            return answered()
        case "add":
            guard let bra = SavedBra(body["entry"]) else { return ["ok": false] }
            switch list.add(bra, removeOldest: (body["removeOldest"] as? Bool) == true) {
            case .saved: return answered()
            case .atLimit: return ["ok": false, "limit": true]
            case .failed: return ["ok": false]
            }
        case "remove":
            guard let id = body["id"] as? String else { return ["ok": false] }
            return list.remove(id: id) ? answered() : ["ok": false]
        case "clear":
            return list.clear() ? answered() : ["ok": false]
        default:
            return ["ok": false]
        }
    }
}
