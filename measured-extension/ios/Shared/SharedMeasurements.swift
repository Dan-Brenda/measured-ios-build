// Phase 419: her measurements, entered once for the app and the Safari
// extension (Dan's decision at the Phase 410 merge). Built into both the app
// and the extension (the Xcode project's "Shared" folder belongs to both).
//
// The two share one small record in an App Group, a folder on the phone that
// only the app and its extension can reach (group.com.measuredsize.ios): her
// measurements, in the extension's saved shape, or that she deleted her saved
// data, and when. The most recent save wins: a write older than the record
// there is refused. Nothing here sends anything; the record never leaves the
// phone, and is left out of its backups as the app's own files are.
//
// The extension's popup reaches it through its native handler
// (SafariWebExtensionHandler.swift answers with SharedMessages.answer()); the
// app reads it as it opens and each time it comes back to the front, and
// writes it whenever she saves or deletes in the app (ShopStorage, in
// App/ShopBridge.swift). See src/browserCompat.js measuredSyncWithApp() for the
// popup's half, and PHASE419_MEASUREMENT_SHARING_FINDINGS.md.

import Foundation

/// The shared record: her measurements (the extension's JSON), or nil when she deleted her saved data.
struct SharedRecord: Equatable {
    /// When it was saved, in milliseconds since 1970, as the popup's Date.now(). 0 for measurements saved before
    /// Phase 419, which have no time.
    var savedAt: Double
    var measurements: String?
    /// "app" or "safari": where it was saved.
    var from: String

    var deleted: Bool { measurements == nil }
}

/// The App Group's record, read and written whole.
final class SharedMeasurements {
    static let groupID = "group.com.measuredsize.ios"
    static let fileName = "shared-measurements.json"

    /// The phone's record, in the App Group's folder; nil where the build has no App Group (a simulator build made
    /// without signing, as the pull requests' runs are), and then each side keeps its own, as before Phase 419.
    static func phone() -> SharedMeasurements? {
        guard let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupID) else { return nil }
        return SharedMeasurements(file: folder.appendingPathComponent(fileName))
    }

    /// A record kept in memory only, for a UI test launch (App/MySizesProbe.swift), so no test meets another's.
    static func inMemory() -> SharedMeasurements { SharedMeasurements(file: nil) }

    private let file: URL?
    private var memory: SharedRecord?

    private init(file: URL?) {
        self.file = file
    }

    /// Now, in the popup's units.
    static var now: Double { (Date().timeIntervalSince1970 * 1000).rounded() }

    func read() -> SharedRecord? {
        guard let file else { return memory }
        guard let data = try? Data(contentsOf: file),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let savedAt = (object["savedAt"] as? NSNumber)?.doubleValue, savedAt >= 0 else { return nil }
        let measurements = object["measurements"] as? String
        if measurements == nil && (object["deleted"] as? Bool) != true { return nil }
        if let measurements, SharedMessages.clean(json: measurements) == nil { return nil }
        return SharedRecord(savedAt: savedAt, measurements: measurements, from: object["from"] as? String ?? "")
    }

    /// Writes the record unless the one there is newer. True when written.
    @discardableResult
    func write(_ record: SharedRecord) -> Bool {
        if let current = read(), current.savedAt > record.savedAt { return false }
        guard let file else {
            memory = record
            return true
        }
        var object: [String: Any] = ["savedAt": record.savedAt, "from": record.from]
        if let measurements = record.measurements { object["measurements"] = measurements } else { object["deleted"] = true }
        guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { return false }
        do {
            try data.write(to: file, options: [.atomic, .completeFileProtection])
        } catch {
            return false
        }
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var marked = file
        try? marked.setResourceValues(values)
        return true
    }
}

/// The extension's messages (src/browserCompat.js), answered the same way by the Safari extension's handler and,
/// in a UI test, by the app's stand-in for Safari (App/SharingProbe.swift):
///
///   { type: "measuredShared", op: "get" }                                   -> { ok, record? }
///   { type: "measuredShared", op: "save", measurements: {...}, savedAt }    -> { ok, kept }
///   { type: "measuredShared", op: "delete", savedAt }                       -> { ok, kept }
///
/// A record is { savedAt, measurements: {...} } or { savedAt, deleted: true }.
enum SharedMessages {
    /// Phase 469: `saved` is the Saved bras list: a delete kept here deletes it at once (Dan's answer 7).
    /// Phase 470: `shape` is the Breast shape guide's choice, by the same route: `shapeGet` answers its record, `shapeSave`
    /// keeps a newer one, and a delete kept here clears it. Only one of the eight, or none, ever crosses.
    static func answer(_ message: Any?, store: SharedMeasurements?, saved: SavedBras? = nil, shape: SharedShape? = nil) -> [String: Any] {
        guard let body = message as? [String: Any], body["type"] as? String == "measuredShared",
              let op = body["op"] as? String else { return ["ok": false] }
        guard let store else { return ["ok": false, "reason": "no shared store"] }
        switch op {
        case "shapeGet", "shapeSave":
            return shapeAnswer(body, shape: shape)
        case "get":
            // Phase 452: with the app's developer switch, which the popup's developer tools follow (DeveloperCaptures.swift).
            let developer = DeveloperMode.isOn
            guard let record = store.read() else { return ["ok": true, "developer": developer] }
            guard let measurements = record.measurements else {
                return ["ok": true, "developer": developer, "record": ["savedAt": record.savedAt, "deleted": true]]
            }
            // Measurements that aren't her measurements' shape are no record at all, never a delete.
            guard let object = clean(json: measurements) else { return ["ok": true, "developer": developer] }
            return ["ok": true, "developer": developer, "record": ["savedAt": record.savedAt, "measurements": object]]
        case "save":
            guard let savedAt = time(body["savedAt"]), let object = clean(body["measurements"]),
                  let json = json(object) else { return ["ok": false] }
            return ["ok": true, "kept": store.write(SharedRecord(savedAt: savedAt, measurements: json, from: "safari"))]
        case "delete":
            guard let savedAt = time(body["savedAt"]) else { return ["ok": false] }
            let kept = store.write(SharedRecord(savedAt: savedAt, measurements: nil, from: "safari"))
            if kept {
                saved?.clear()
                shape?.clear(at: savedAt)
            }
            return ["ok": true, "kept": kept]
        default:
            return ["ok": false]
        }
    }

    /// Phase 470 (Dan's addendum): `shapeGet` and `shapeSave`, from Safari's extension or the Shop tab's card.
    static func shapeAnswer(_ message: Any?, shape: SharedShape?) -> [String: Any] {
        guard let body = message as? [String: Any], let shape else { return ["ok": false] }
        switch body["op"] as? String {
        case "shapeGet":
            guard let record = shape.read() else { return ["ok": true] }
            return ["ok": true, "record": ["savedAt": record.savedAt, "shape": record.shape as Any? ?? NSNull()]]
        case "shapeSave":
            guard let savedAt = time(body["savedAt"]) else { return ["ok": false] }
            let chosen = body["shape"] as? String
            if let chosen, !SharedShape.known.contains(chosen) { return ["ok": false] }
            return ["ok": true, "kept": shape.write(SharedShapeRecord(shape: chosen, savedAt: savedAt))]
        default:
            return ["ok": false]
        }
    }

    private static func time(_ value: Any?) -> Double? {
        guard let number = value as? NSNumber else { return nil }
        let time = number.doubleValue
        return time.isFinite && time >= 0 ? time : nil
    }

    /// Phase 508 (SU-2): the optional measurements of src/measurementValidation.js OPTIONAL_MEASUREMENTS, each key and
    /// its centimetre twin, in the list's order; ios/ios.test.js holds this to that list.
    static let optionalKeys: [(key: String, cm: String)] = [("waist", "waistCm"), ("hips", "hipsCm")]

    /// Her measurements in the extension's saved shape (popup.js: underbust and bust in inches, the unit, and the
    /// centimetres she typed; Phase 508: and the optional measurements she gave, kept the same way), and nothing else;
    /// nil for anything that is not that.
    static func clean(_ value: Any?) -> [String: Any]? {
        guard let object = value as? [String: Any] else { return nil }
        func number(_ key: String) -> Double? {
            guard let n = object[key] as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() else { return nil }
            let v = n.doubleValue
            return v.isFinite && v > 0 && v < 200 ? v : nil
        }
        guard let underbust = number("underbust"), let bust = number("bust"),
              let unit = object["unit"] as? String, unit == "in" || unit == "cm" else { return nil }
        var clean: [String: Any] = ["underbust": underbust, "bust": bust, "unit": unit]
        if unit == "cm" {
            if let cm = number("underbustCm") { clean["underbustCm"] = cm }
            if let cm = number("bustCm") { clean["bustCm"] = cm }
        }
        // Phase 508: waist and hips travel with them, by this same route (src/browserCompat.js measuredCleanMeasurements()).
        for field in optionalKeys {
            guard let value = number(field.key) else { continue }
            clean[field.key] = value
            if unit == "cm", let cm = number(field.cm) { clean[field.cm] = cm }
        }
        return clean
    }

    static func clean(json: String) -> [String: Any]? {
        clean(try? JSONSerialization.jsonObject(with: Data(json.utf8)))
    }

    /// The extension's JSON for her measurements, as the app keeps them.
    static func json(_ object: [String: Any]) -> String? {
        guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { return nil }
        return String(data: data, encoding: .utf8)
    }
}
