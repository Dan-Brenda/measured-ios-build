// Phase 410: the My sizes tab's engine. No sizing in Swift: it runs, in one
// JavaScriptCore context, the calculator's two built files exactly as the
// Calculator tab ships them (the extension's own engine and its brand data),
// then MySizes/my-sizes.js (the fit API's answers and the tab's own,
// ios/mysizes/answers.js, staged by ios/scripts/stage.js). ios/mySizes.test.js
// loads the same three files the same way and checks every brand's answer
// against the fit API's.
//
// JavaScriptCore runs on the phone with no connection: nothing here can reach
// the network, and nothing is written anywhere.

import Foundation
import JavaScriptCore

/// One size on a row: the size in the brand's own label, her size as she
/// knows it where the label differs, the badge, and the card's reason.
struct MySizesCell: Codable, Hashable {
    let title: String?
    let size: String?
    let own: String?
    let connection: String?
    let badge: String?
    let tone: String
    let rating: String?
    let refused: Bool
    let varies: Bool?
    let headline: String?
    let why: String
    /// The card's fit check tip, in a brand's detail.
    let tip: String?
    /// Phase 430 (Dan's decision 5): the short reason a row shows beside its
    /// badge ("Runs true to size"), the card's own words under its badge; the
    /// full "Why" stays in the brand's detail. Absent: the row shows the "Why".
    var reason: String? = nil

    /// What the row shows in large type: the size, or what stands in for one.
    var shown: String { size ?? headline ?? badge ?? "" }
}

struct MySizesRow: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let search: String
    let bandCup: MySizesCell?
    let letters: MySizesCell?
    let accessibility: String
    /// Phase 459 (Dan's brief, item 4): whether the brand makes her size; the rest fold
    /// away under "Not made in your size", each with one short line (`short`).
    var made: Bool? = nil
    var short: String? = nil

    var cells: [MySizesCell] { [bandCup, letters].compactMap { $0 } }
    var isMade: Bool { made ?? true }
}

struct MySizesYour: Codable, Hashable {
    let size: String
    let note: String?
}

struct MySizesList: Codable {
    let ok: Bool
    let your: MySizesYour?
    let measured: String?
    let general: String?
    let count: String?
    /// Phase 459: "Not made in your size (25)".
    var notMadeTitle: String? = nil
    let brands: [MySizesRow]?
    /// Phase 523, Stage 2 (D): the same brands grouped by the size each gives her (answers.js myBraGroups()).
    var groups: MySizesGroups? = nil
}

// MARK: Phase 523, Stage 2 (UX-7, D; Dan's pick of 2026-11-27): My sizes grouped by size

/// The brands in a card that share one badge: the badge once, then each brand.
struct MySizesGroupBadge: Codable, Hashable {
    let badge: String?
    let tone: String
    let ids: [String]
}

/// One size and every brand that gives it to her (more than two): the size, "[n] brands", the brands under their badges.
struct MySizesGroupCard: Codable, Hashable, Identifiable {
    let key: String
    let size: String?
    /// "Read on each listing", or what a piece asks for, where there is no size.
    let headline: String?
    let count: Int
    let brandsLine: String
    let badges: [MySizesGroupBadge]
    var id: String { key }
    var shown: String { size ?? headline ?? "" }
}

/// One brand's own row: under "Other sizes" (a size one or two brands give), or in the refusals.
struct MySizesGroupRow: Codable, Hashable {
    let id: String
    let name: String
    let piece: String?
    let size: String?
    let own: String?
    let headline: String?
    let badge: String?
    let tone: String
    let reason: String?
}

struct MySizesGroupSection: Codable, Hashable, Identifiable {
    let key: String
    let heading: String
    let cards: [MySizesGroupCard]
    let others: [MySizesGroupRow]
    var id: String { key }
}

/// A tab grouped: its sections, "Other sizes", and every refusal under "Brands without your size ([n])".
struct MySizesGroups: Codable, Hashable {
    let sections: [MySizesGroupSection]
    let othersTitle: String
    let refused: [MySizesGroupRow]
    let refusedTitle: String?
    /// Each brand's name, by its id, for the chips.
    let names: [String: String]
}

/// Swim's and Underwear's groups (the garments engine's _mgGroups()).
struct MySizesGarmentGroups: Codable, Hashable {
    let swim: MySizesGroups?
    let underwear: MySizesGroups?
}

// MARK: Phase 533, Stage 2 (Dan's answers of 2026-11-29): My sizes' List (answers.js mySizesListView())

/// What she picked on the List: the rating chips, "Has your size" or "Without your size", Swim's piece, her sizes. They
/// reset each visit (MySizesModel.clearFilters()).
struct MySizesPicked: Codable, Hashable {
    var ratings: [String] = []
    var has: String? = nil
    var piece: String? = nil
    var sizes: [String] = []

    var isEmpty: Bool { ratings.isEmpty && has == nil && piece == nil && sizes.isEmpty }
}

/// One chip: its group ("piece", "rating", "has", "size"), its key, its word, whether it is picked.
struct MySizesListChip: Codable, Hashable {
    let group: String
    let key: String
    let label: String
    let on: Bool
    let count: Int
}

struct MySizesListChips: Codable, Hashable {
    let pieces: [MySizesListChip]
    let ratings: [MySizesListChip]
    let has: [MySizesListChip]
    let sizes: [MySizesListChip]
}

struct MySizesListSort: Codable, Hashable {
    let key: String
    let label: String
    let on: Bool
}

/// One size on a List row: the piece where it names one, the size (or what stands in for one), her own, the badge.
struct MySizesListLine: Codable, Hashable {
    let piece: String?
    let size: String?
    let own: String?
    let headline: String?
    let badge: String?
    let tone: String
}

/// One brand on the List: its sizes as drawn, the line under its name, whether it opens a page (Bras), what VoiceOver reads.
struct MySizesListRow: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let opens: Bool
    let lines: [MySizesListLine]
    let sub: String?
    let accessibility: String
}

/// "No brands match"; with a chip picked, "Try fewer filters." and the button "Clear filters" too.
struct MySizesListEmpty: Codable, Hashable {
    let title: String
    let line: String?
    let button: String?
}

/// The List for one tab: the chips, the sort, the brands that pass, the count line, or "No brands match".
struct MySizesListAnswer: Codable {
    let ok: Bool
    let tab: String?
    let picked: MySizesPicked?
    let chips: MySizesListChips?
    let sort: String?
    let sortButton: String?
    let sorts: [MySizesListSort]?
    let filtered: Bool?
    let count: String?
    let clear: String?
    let rows: [MySizesListRow]?
    let empty: MySizesListEmpty?
}

struct MySizesSister: Codable, Hashable {
    let size: String
    let own: String?
    let place: String
    let reason: String
    let carried: Bool
    let note: String?

    enum CodingKeys: String, CodingKey {
        case size, own, reason, carried, note
        case place = "where"
    }
}

struct MySizesSection: Codable, Hashable {
    let kind: String
    let title: String
    let cell: MySizesCell?
    let tip: String?
    let sisters: [MySizesSister]?
    let summary: MySizesCell?
    let styles: [MySizesCell]?
}

struct MySizesBrand: Codable {
    let ok: Bool
    let id: String?
    let name: String?
    let your: String?
    let row: MySizesRow?
    let sections: [MySizesSection]?
    /// Phase 459 (Dan's brief, item 2): the fit check tip, once, at the page's end.
    var tip: String? = nil
}

/// What the form gives back: the measurements to save, in the extension's
/// shape (JSON text), or the extension's own message.
struct MySizesEntry {
    let saved: String?
    let message: String?
}

/// The form's boxes for saved measurements.
struct MySizesEntryFields: Codable {
    let unit: String
    let underbust: String
    let bust: String
    /// Phase 508 (SU-2): the optional measurements saved with them, by key, as their boxes show them; nil where none is
    /// (my-sizes.js gives them as "optional").
    let optionalBoxes: [String: String]?

    enum CodingKeys: String, CodingKey {
        case unit, underbust, bust
        case optionalBoxes = "optional"
    }
}

/// Phase 508 (SU-2, RULEBOOK 497.11): the form's optional group, from the declared list (my-sizes.js
/// mySizesOptionalFields(), src/measurementValidation.js OPTIONAL_MEASUREMENTS), and whether any is saved with hers.
struct MySizesOptional: Codable, Equatable {
    struct Field: Codable, Equatable {
        let key: String
        let label: String
        let hint: String
        let exampleIn: String
        let exampleCm: String
    }

    let heading: String
    let fields: [Field]
    let anySaved: Bool
}

/// The engine, on a queue of its own: JavaScriptCore asks that one context is
/// used from one thread at a time.
final class MySizesEngine: @unchecked Sendable {
    static let shared = MySizesEngine()
    /// The scripts, in the order the app runs them (ios/scripts/stage.js MY_SIZES_LOAD_ORDER).
    static let scripts = ["Calculator/bra-size-calculator-data.js", "Calculator/bra-size-calculator.js", "MySizes/my-sizes.js"]
    /// Phase 513 (SU-10 and SU-11): with the swimUnderwear flag on, and only then, the swim and underwear sizes after
    /// my-sizes.js (Home's tab card, My sizes' Swim and Underwear, the scanner's Beta); with it off nothing loads it.
    static var loadOrder: [String] { scripts + (AppFlags.swimUnderwear ? ["MySizes/garments.js"] : []) }

    private let queue = DispatchQueue(label: "com.measuredsize.ios.mysizes")
    private var context: JSContext?
    private var loadError: String?

    /// Loads the scripts once, on the engine's queue.
    private func ready() -> JSContext? {
        if let context { return context }
        if loadError != nil { return nil }
        guard let made = JSContext() else {
            loadError = "no JavaScript context"
            return nil
        }
        // A script that throws leaves its exception on the context, as JavaScriptCore does by default.
        made.exceptionHandler = { context, value in context?.exception = value }
        let folder = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        for name in Self.loadOrder {
            guard let source = try? String(contentsOf: folder.appendingPathComponent(name), encoding: .utf8) else {
                loadError = "\(name) is missing"
                return nil
            }
            _ = made.evaluateScript(source, withSourceURL: URL(string: "measuredsize-app://app/\(name)"))
            if let thrown = made.exception {
                loadError = "\(name): \(thrown.toString() ?? "an error")"
                return nil
            }
        }
        context = made
        return made
    }

    /// Calls one of my-sizes.js's functions with text arguments; its answer is text.
    private func call(_ function: String, _ arguments: [String]) -> String? {
        guard let context = ready(), let fn = context.objectForKeyedSubscript(function), !fn.isUndefined else { return nil }
        let result = fn.call(withArguments: arguments)
        if context.exception != nil {
            context.exception = nil
            return nil
        }
        guard let value = result, value.isString else { return nil }
        return value.toString()
    }

    private func decode<T: Decodable>(_ type: T.Type, _ text: String?) -> T? {
        guard let text else { return nil }
        return try? JSONDecoder().decode(type, from: Data(text.utf8))
    }

    private func run<T>(_ work: @escaping @Sendable () -> T) async -> T {
        await withCheckedContinuation { done in
            queue.async { done.resume(returning: work()) }
        }
    }

    /// Every brand, for her saved measurements (the extension's JSON).
    func list(saved: String) async -> MySizesList? {
        await run { self.decode(MySizesList.self, self.call("mySizesList", [saved])) }
    }

    /// Phase 533: My sizes' List for one tab ("bras", "swim", "underwear"), with what she picked, the sort and her search.
    func listView(saved: String, tab: String, picked: MySizesPicked, sort: String, query: String) async -> MySizesListAnswer? {
        var object: [String: Any] = ["ratings": picked.ratings, "sizes": picked.sizes, "sort": sort, "query": query]
        if let has = picked.has { object["has"] = has }
        if let piece = picked.piece { object["piece"] = piece }
        let pickedText = Self.json(object)
        return await run { self.decode(MySizesListAnswer.self, self.call("mySizesListView", [saved, tab, pickedText])) }
    }

    /// One brand, tapped.
    func brand(saved: String, id: String) async -> MySizesBrand? {
        await run { self.decode(MySizesBrand.self, self.call("mySizesBrand", [saved, id])) }
    }

    /// What she typed, checked as the extension's form checks it. Phase 508: `optionalBoxes`, with the swimUnderwear flag on,
    /// what the optional boxes hold, by key; nil, as before.
    func entry(underbust: String, bust: String, unit: String, optionalBoxes: [String: String]? = nil) async -> MySizesEntry {
        let optionalText: String? = optionalBoxes.flatMap { boxes in
            (try? JSONSerialization.data(withJSONObject: boxes, options: [.sortedKeys])).flatMap { String(data: $0, encoding: .utf8) }
        }
        let arguments = [underbust, bust, unit] + (optionalText.map { [$0] } ?? [])
        return await run { () -> MySizesEntry in
            guard let text = self.call("mySizesEntry", arguments),
                  let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else {
                return MySizesEntry(saved: nil, message: "Your sizes couldn't be worked out. Close the app and open it again.")
            }
            if (object["ok"] as? Bool) == true, let saved = object["saved"],
               let data = try? JSONSerialization.data(withJSONObject: saved, options: [.sortedKeys]) {
                return MySizesEntry(saved: String(data: data, encoding: .utf8), message: nil)
            }
            return MySizesEntry(saved: nil, message: object["message"] as? String ?? "Please enter both measurements as numbers.")
        }
    }

    /// The form's boxes for saved measurements, as she typed them.
    func fields(saved: String) async -> MySizesEntryFields? {
        await run { self.decode(MySizesEntryFields.self, self.call("mySizesEntryFromSaved", [saved])) }
    }

    /// Phase 508: the form's optional group, and whether any of it is saved with these measurements (or none).
    func optionalGroup(saved: String?) async -> MySizesOptional? {
        await run { self.decode(MySizesOptional.self, self.call("mySizesOptionalFields", [saved ?? ""])) }
    }

    // MARK: Phase 460 (Dan's brief, app features)

    /// A line my-sizes.js gives as {"line": ...}, or nil.
    private func line(_ function: String, _ arguments: [String]) -> String? {
        guard let text = call(function, arguments),
              let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return nil }
        return object["line"] as? String
    }

    /// Home's one honest line: the size she wears now beside her size from her measurements.
    func wearNowLine(saved: String, worn: String) async -> String? {
        await run { self.line("mySizesWearNowLine", [saved, worn]) }
    }

    /// Home's quiet line, more than six months after she measured (times in milliseconds); with no month
    /// where `unknown`, the time only standing in for a date no one kept (the 1.0.5 release).
    func ageLine(measuredAt: Double, dismissedFor: Double?, now: Double, unknown: Bool) async -> String? {
        let dismissed = dismissedFor.map { String(format: "%.0f", $0) } ?? ""
        return await run { self.line("mySizesAgeLine", [String(format: "%.0f", measuredAt), dismissed, String(format: "%.0f", now), unknown ? "1" : "0"]) }
    }

    /// Share my sizes: the text for the brands she picked, or nil.
    func shareText(saved: String, ids: [String]) async -> String? {
        guard let data = try? JSONSerialization.data(withJSONObject: ids), let idsText = String(data: data, encoding: .utf8) else { return nil }
        return await run { () -> String? in
            guard let text = self.call("mySizesShareText", [saved, idsText]),
                  let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                  (object["ok"] as? Bool) == true else { return nil }
            return object["text"] as? String
        }
    }

    // MARK: Phase 485, the in-store scanner

    /// The scanner's script (ios/scan/answers.js behind the translator's brand list and labels), loaded into this same
    /// context the first time the scanner asks, after the three scripts above, so its answers are My sizes' own.
    static let scanScript = "MySizes/scan.js"
    private var scanLoaded = false

    private func scanReady() -> JSContext? {
        guard let context = ready() else { return nil }
        if scanLoaded { return context }
        let folder = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        guard let source = try? String(contentsOf: folder.appendingPathComponent(Self.scanScript), encoding: .utf8) else { return nil }
        _ = context.evaluateScript(source, withSourceURL: URL(string: "measuredsize-app://app/\(Self.scanScript)"))
        if context.exception != nil {
            context.exception = nil
            return nil
        }
        scanLoaded = true
        return context
    }

    private func scanCall(_ function: String, _ arguments: [String]) -> String? {
        guard scanReady() != nil else { return nil }
        return call(function, arguments)
    }

    private static func json(_ value: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]) else { return "{}" }
        return String(data: data, encoding: .utf8) ?? "{}"
    }

    /// What the camera read so far (each line once, oldest first), with what she has answered.
    func scan(saved: String, lines: [String], choices: ScanChoices, now: Double) async -> ScanResult? {
        let linesText = Self.json(lines)
        let choicesText = Self.json(choices.object)
        return await run { ScanResult(text: self.scanCall("scanTag", [saved, linesText, choicesText, String(format: "%.0f", now)])) }
    }

    /// The typed fallback: a brand from the list (or one that isn't there) and the size as the tag prints it.
    func scanTyped(saved: String, brand: ScanBrand, size: String, choices: ScanChoices, now: Double) async -> ScanResult? {
        let brandText = Self.json(brand.object)
        let choicesText = Self.json(choices.object)
        return await run { ScanResult(text: self.scanCall("scanTyped", [saved, brandText, size, choicesText, String(format: "%.0f", now)])) }
    }

    /// Phase 541: "My brand isn't here" with no size typed: her Measured Size at a brand with no record (Dan's mockup 4),
    /// with her pick under "Change" (`choices.garment`).
    func scanUnknownBrand(saved: String, brand: ScanBrand, choices: ScanChoices, now: Double) async -> ScanResult? {
        let brandText = Self.json(brand.object)
        let choicesText = Self.json(choices.object)
        return await run { ScanResult(text: self.scanCall("scanUnknownBrand", [saved, brandText, "", choicesText, String(format: "%.0f", now)])) }
    }

    /// Phase 541 (Dan's mockup 4): "Ask us to add this brand", her own mail app's address for it (To support, Subject "A
    /// brand to add", today's report lines). The app sends nothing.
    func scanAddBrandMail(answer: String) async -> URL? {
        await run { () -> URL? in
            guard let text = self.scanCall("scanAddBrandMail", [answer]),
                  let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                  let mailto = object["mailto"] as? String else { return nil }
            return URL(string: mailto)
        }
    }

    /// The brands a typed name finds, best first (the translator's way).
    func scanBrands(_ text: String) async -> [ScanBrand] {
        await run { () -> [ScanBrand] in
            guard let out = self.scanCall("scanBrandSuggestions", [text]),
                  let list = try? JSONSerialization.jsonObject(with: Data(out.utf8)) as? [[String: Any]] else { return [] }
            return list.compactMap { item in
                guard let id = item["id"] as? String, let name = item["name"] as? String else { return nil }
                return ScanBrand(id: id, name: name)
            }
        }
    }

    /// Every brand name, for the still-picture reader's custom words.
    func scanBrandNames() async -> [String] {
        await run { () -> [String] in
            guard let out = self.scanCall("scanBrandNames", []),
                  let list = try? JSONSerialization.jsonObject(with: Data(out.utf8)) as? [String] else { return [] }
            return list
        }
    }

    // MARK: Phase 513 (SU-10 and SU-11), with the swimUnderwear flag on

    /// My sizes' Swim and Underwear: her usual sizes and each brand with a chart; nil with the flag off.
    func garments(saved: String) async -> MySizesGarments? {
        guard AppFlags.swimUnderwear else { return nil }
        return await run { self.decode(MySizesGarments.self, self.call("mySizesGarments", [saved])) }
    }

    /// Home's tab card: Bra, Swim and Underwear; nil with the flag off.
    func homeCard(saved: String) async -> HomeTabCard? {
        guard AppFlags.swimUnderwear else { return nil }
        return await run { self.decode(HomeTabCard.self, self.call("mySizesHomeCard", [saved])) }
    }

    /// Saved's kind word for an entry's kind ("Swim top"), or nil.
    func kindWord(_ kind: String) async -> String? {
        guard AppFlags.swimUnderwear else { return nil }
        return await run { self.call("mySizesKindWord", [kind]) }
    }

    /// The scanner's "Report a wrong answer": the mail to open in her own mail app, for the answer shown.
    func scanReport(answer: String, saved: String?, includeMeasurements: Bool) async -> URL? {
        await run { () -> URL? in
            guard let text = self.scanCall("scanReportMail", [answer, saved ?? "", includeMeasurements ? "1" : "0"]),
                  let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                  let mailto = object["mailto"] as? String else { return nil }
            return URL(string: mailto)
        }
    }

    /// The scanner's "Add your hips to size this": her measurements with what she typed, saved as the form saves them,
    /// or the form's message.
    func scanAddMeasurements(saved: String, typed: [String: String], keys: [String]) async -> MySizesEntry {
        let typedText = Self.json(typed)
        let keysText = Self.json(keys)
        return await run { () -> MySizesEntry in
            guard let text = self.scanCall("scanAddMeasurements", [saved, typedText, keysText]),
                  let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else {
                return MySizesEntry(saved: nil, message: nil)
            }
            if (object["ok"] as? Bool) == true, let measurements = object["saved"],
               let data = try? JSONSerialization.data(withJSONObject: measurements, options: [.sortedKeys]) {
                return MySizesEntry(saved: String(data: data, encoding: .utf8), message: nil)
            }
            return MySizesEntry(saved: nil, message: object["message"] as? String)
        }
    }

    /// Why the scripts did not load, for the tab to say plainly.
    func problem() async -> String? {
        await run { () -> String? in
            _ = self.ready()
            return self.loadError
        }
    }
}
