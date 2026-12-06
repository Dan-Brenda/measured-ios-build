// Phase 452 (Dan, 2026-10-20): developer mode, and the pages saved for testing.
// Built into both the app and the Safari extension (the "Shared" folder).
//
// Developer mode is off unless Dan turns it on: on About, the version number
// tapped seven times (AboutView.swift); the same again turns it off. It is a
// small empty file in the folder the app and its extension share (the App
// Group, group.com.measuredsize.ios; the app's own Application Support where a
// build has none), so Safari's extension sees it too: the popup's developer
// tools follow it (src/browserCompat.js, measuredSyncWithApp()), and the Shop
// tab's card reads it as measuredDevMode (ShopStorage.get, ShopBridge.swift).
//
// A page saved for testing ("Save page for testing" in the Shop tab's "…" menu
// or the card's developer tools, or a self-check that fired) arrives already
// scrubbed (src/pageCapture.js) and is kept as one file in that folder's
// Captures/, with a small record beside it (the store, the road, and which
// check fired), listed under About, "Saved for testing", for Dan to send with
// the share sheet. Nothing is sent anywhere; nothing here makes a request.
// The files are left out of the phone's backups. Turning developer mode off
// keeps them until he deletes them there.

import Foundation

/// The developer switch.
enum DeveloperMode {
    static let flagName = "developer-mode"
    /// The key the extension's files read it by (popup.js DEV_MODE_KEY, content.js).
    static let storageKey = "measuredDevMode"
    static let didChange = Notification.Name("MeasuredDeveloperModeChanged")
    /// Taps on the version number that turn it on or off.
    static let taps = 7

    /// The folder the app and its Safari extension share, or the app's own where the build has no App Group.
    static func folder() -> URL? {
        if let group = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: SharedMeasurements.groupID) {
            return group
        }
        return try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    }

    /// Phase 520 (the 1.1.0 audit, F6.13; Dan, 2026-11-23, RULEBOOK words S8): Debug builds only, for the UI tests. A Release
    /// build (TestFlight, the App Store) has no developer mode, whatever a flag file an earlier build left says.
    static var isOn: Bool {
        #if DEBUG
        guard let flag = folder()?.appendingPathComponent(flagName) else { return false }
        return FileManager.default.fileExists(atPath: flag.path)
        #else
        return false
        #endif
    }

    /// Turns it on or off; true when it is now as asked. Phase 520 (F6.13): a Release build can't turn it on.
    @discardableResult
    static func set(_ on: Bool) -> Bool {
        #if DEBUG
        guard let flag = folder()?.appendingPathComponent(flagName) else { return false }
        if on {
            guard (try? Data().write(to: flag, options: [.atomic])) != nil else { return false }
        } else if FileManager.default.fileExists(atPath: flag.path) {
            guard (try? FileManager.default.removeItem(at: flag)) != nil else { return false }
        }
        NotificationCenter.default.post(name: didChange, object: nil)
        return true
        #else
        return !on
        #endif
    }
}

/// One page saved for testing.
struct SavedCapture: Identifiable, Equatable {
    var id: String { name }
    let name: String
    let file: URL
    let host: String
    let title: String
    let road: String
    /// The self-check that saved it, or nil when saved by hand.
    let check: String?
    let savedAt: Date
    let bytes: Int

    /// What the check that fired means, in a line.
    var reason: String {
        switch check {
        case "own-size-with-size-buttons": return "Fell back to \"Your size, from your measurements\" on a page with size buttons"
        case "headline-changed-on-size-tap": return "The headline changed when another size was picked"
        case "check-stock-on-marked-size": return "Said \"Check stock\" for a size marked sold out"
        case "still-waiting-after-sizes-shown": return "Still waiting for sizes the page showed"
        case "reader-refused-or-threw": return "The reader refused or threw"
        case .some(let other): return other
        case .none: return "Saved by hand"
        }
    }
}

/// The folder of pages saved for testing.
final class CaptureStore {
    static let folderName = "Captures"
    /// At most this many a self-check keeps per store, and one per check per listing (src/selfChecks.js).
    static let perStore = 3
    /// At most this many kept in all; the oldest goes first.
    static let kept = 40

    let folder: URL

    init(folder: URL) {
        self.folder = folder
    }

    /// The phone's, in the shared folder; nil when there is no folder at all.
    static func phone() -> CaptureStore? {
        guard let base = DeveloperMode.folder() else { return nil }
        let folder = base.appendingPathComponent(folderName, isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var marked = folder
        try? marked.setResourceValues(values)
        return CaptureStore(folder: folder)
    }

    /// Every page kept, newest first.
    func list() -> [SavedCapture] {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        return names.filter { $0.hasSuffix(".meta.json") }.compactMap { (metaName: String) -> SavedCapture? in
            guard let data = try? Data(contentsOf: folder.appendingPathComponent(metaName)),
                  let meta = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let name = meta["name"] as? String else { return nil }
            let file = folder.appendingPathComponent(name)
            guard FileManager.default.fileExists(atPath: file.path) else { return nil }
            let at = (meta["savedAt"] as? NSNumber)?.doubleValue ?? 0
            return SavedCapture(name: name, file: file, host: meta["host"] as? String ?? "", title: meta["title"] as? String ?? "",
                                road: meta["road"] as? String ?? "", check: meta["check"] as? String,
                                savedAt: Date(timeIntervalSince1970: at / 1000), bytes: (meta["bytes"] as? NSNumber)?.intValue ?? 0)
        }.sorted { $0.savedAt > $1.savedAt }
    }

    /// Whether a self-check's page may be kept: under perStore for its store, and not already kept for that check and listing.
    func mayKeep(host: String, check: String, address: String) -> Bool {
        let mine = autoRecords().filter { ($0["host"] as? String) == host }
        if mine.count >= Self.perStore { return false }
        return !mine.contains { ($0["check"] as? String) == check && ($0["address"] as? String) == address }
    }

    private func autoRecords() -> [[String: Any]] {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        return names.filter { $0.hasSuffix(".meta.json") }.compactMap { (name: String) -> [String: Any]? in
            guard let data = try? Data(contentsOf: folder.appendingPathComponent(name)),
                  let meta = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  meta["check"] is String else { return nil }
            return meta
        }
    }

    func delete(_ capture: SavedCapture) {
        try? FileManager.default.removeItem(at: capture.file)
        try? FileManager.default.removeItem(at: folder.appendingPathComponent("\(capture.name).meta.json"))
    }

    func deleteAll() {
        list().forEach(delete)
    }

    // MARK: A page arriving in parts (CaptureMessages)

    private func pendingMeta(_ id: String) -> URL { folder.appendingPathComponent("\(id).pending.json") }
    private func pendingData(_ id: String) -> URL { folder.appendingPathComponent("\(id).part") }

    func begin(id: String, meta: [String: Any]) -> Bool {
        try? FileManager.default.removeItem(at: pendingData(id))
        guard FileManager.default.createFile(atPath: pendingData(id).path, contents: nil),
              let data = try? JSONSerialization.data(withJSONObject: meta, options: [.sortedKeys]) else { return false }
        return (try? data.write(to: pendingMeta(id), options: [.atomic])) != nil
    }

    func part(id: String, index: Int, data text: String) -> Bool {
        guard var meta = readPending(id), (meta["received"] as? NSNumber)?.intValue ?? 0 == index else { return false }
        let bytes: Data?
        if meta["encoding"] as? String == "gzip-base64" { bytes = Data(base64Encoded: text) } else { bytes = text.data(using: .utf8) }
        guard let bytes, let handle = try? FileHandle(forWritingTo: pendingData(id)) else { return false }
        defer { try? handle.close() }
        guard (try? handle.seekToEnd()) != nil, (try? handle.write(contentsOf: bytes)) != nil else { return false }
        meta["received"] = index + 1
        guard let json = try? JSONSerialization.data(withJSONObject: meta, options: [.sortedKeys]) else { return false }
        return (try? json.write(to: pendingMeta(id), options: [.atomic])) != nil
    }

    /// The page kept, and whether the card asked for the share sheet; nil when it didn't arrive whole.
    func end(id: String, parts: Int) -> (SavedCapture, Bool)? {
        guard let meta = readPending(id), (meta["received"] as? NSNumber)?.intValue ?? -1 == parts,
              let raw = meta["name"] as? String else { return nil }
        let name = Self.safeName(raw)
        let file = folder.appendingPathComponent(name)
        try? FileManager.default.removeItem(at: file)
        guard (try? FileManager.default.moveItem(at: pendingData(id), to: file)) != nil else { return nil }
        try? FileManager.default.removeItem(at: pendingMeta(id))
        let share = meta["share"] as? Bool ?? false
        var record = meta
        record["name"] = name
        record["savedAt"] = (Date().timeIntervalSince1970 * 1000).rounded()
        record["bytes"] = ((try? FileManager.default.attributesOfItem(atPath: file.path)[.size]) as? NSNumber)?.intValue ?? 0
        record.removeValue(forKey: "received")
        if let json = try? JSONSerialization.data(withJSONObject: record, options: [.sortedKeys]) {
            try? json.write(to: folder.appendingPathComponent("\(name).meta.json"), options: [.atomic])
        }
        // The oldest go once more than `kept` are here.
        list().dropFirst(Self.kept).forEach(delete)
        guard let kept = list().first(where: { $0.name == name }) else { return nil }
        return (kept, share)
    }

    private func readPending(_ id: String) -> [String: Any]? {
        guard let data = try? Data(contentsOf: pendingMeta(id)) else { return nil }
        return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    }

    /// A file name of letters, digits, dots, hyphens and underscores, ending .json.gz or .json.
    static func safeName(_ raw: String) -> String {
        let allowed = Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_")
        var name = String(raw.filter { allowed.contains($0) }.prefix(120))
        if !(name.hasSuffix(".json.gz") || name.hasSuffix(".json")) { name += ".json.gz" }
        if name.hasPrefix(".") { name = "capture\(name)" }
        return name
    }
}

/// The card's messages carrying a page saved for testing (src/browserCompat.js measuredSendCaptureToApp()),
/// answered the same way by the Safari extension's handler and by the Shop tab's bridge:
///
///   { type: "measuredCapture", op: "begin", id, name, encoding, bytes, parts, host, title, road, trigger, address, share } -> { ok }
///   { type: "measuredCapture", op: "part", id, index, data }                                                              -> { ok }
///   { type: "measuredCapture", op: "end", id, parts }                                                                     -> { ok, saved }
///
/// Refused, { ok: false, reason }, while developer mode is off.
enum CaptureMessages {
    static func handles(_ message: Any?) -> Bool {
        (message as? [String: Any])?["type"] as? String == "measuredCapture"
    }

    /// `saved` is told of each page kept, and whether the card asked for the share sheet (the Shop tab shows it).
    static func answer(_ message: Any?, store: CaptureStore?, saved: ((SavedCapture, Bool) -> Void)? = nil) -> [String: Any] {
        guard let body = message as? [String: Any], handles(body), let op = body["op"] as? String,
              let rawID = body["id"] as? String else { return ["ok": false] }
        guard DeveloperMode.isOn else { return ["ok": false, "reason": "developer mode is off"] }
        guard let store else { return ["ok": false, "reason": "no folder to keep it in"] }
        let id = String(rawID.filter { $0.isLetter || $0.isNumber }.prefix(40))
        guard !id.isEmpty else { return ["ok": false] }
        switch op {
        case "begin":
            let trigger = body["trigger"] as? [String: Any] ?? [:]
            let check = trigger["kind"] as? String == "self-check" ? trigger["check"] as? String : nil
            let host = body["host"] as? String ?? ""
            let address = body["address"] as? String ?? ""
            if let check, !store.mayKeep(host: host, check: check, address: address) {
                return ["ok": false, "reason": "kept enough for this store"]
            }
            var meta: [String: Any] = [
                "name": body["name"] as? String ?? "measured-capture.json.gz",
                "encoding": body["encoding"] as? String == "gzip-base64" ? "gzip-base64" : "json",
                "host": host, "title": String((body["title"] as? String ?? "").prefix(160)), "road": body["road"] as? String ?? "",
                "address": address, "share": body["share"] as? Bool ?? false, "received": 0,
            ]
            if let check { meta["check"] = check }
            return ["ok": store.begin(id: id, meta: meta)]
        case "part":
            guard let index = (body["index"] as? NSNumber)?.intValue, let data = body["data"] as? String else { return ["ok": false] }
            return ["ok": store.part(id: id, index: index, data: data)]
        case "end":
            guard let parts = (body["parts"] as? NSNumber)?.intValue else { return ["ok": false] }
            guard let result = store.end(id: id, parts: parts) else { return ["ok": false, "reason": "the page didn't arrive whole"] }
            saved?(result.0, result.1)
            return ["ok": true, "saved": result.0.name]
        default:
            return ["ok": false]
        }
    }
}
