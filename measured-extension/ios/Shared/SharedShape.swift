// Phase 470 (Dan's OK on the mockup, 2026-11-04): the shape chosen in the Breast shape guide, one small
// record in the App Group, for the app and its Safari extension, by the route her measurements take: the
// newest save wins, a save older than the record there is refused, and it never leaves the device. A
// cleared shape ("Not sure", "Delete my saved data") keeps a time with no shape, so an older copy on
// the other side can't come back. Nothing that sizes a bra reads this.

import Foundation

struct SharedShapeRecord: Equatable {
    /// One of the eight (GuideData.swift), or nil for cleared.
    var shape: String?
    /// In milliseconds since 1970, as the popup's Date.now().
    var savedAt: Double
}

final class SharedShape {
    static let fileName = "shared-shape.json"
    /// The eight; ios/ios.test.js keeps them equal to src/shapeGuide.js's.
    static let known: Set<String> = ["round", "bottom", "top", "close", "side", "projected", "closer", "uneven"]

    /// The phone's record; nil where the build has no App Group.
    static func phone() -> SharedShape? {
        guard let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: SharedMeasurements.groupID) else { return nil }
        return SharedShape(file: folder.appendingPathComponent(fileName))
    }

    /// A record kept in memory only, for a UI test launch or a build with no App Group.
    static func inMemory() -> SharedShape { SharedShape(file: nil) }

    private let file: URL?
    private var memory: SharedShapeRecord?

    private init(file: URL?) {
        self.file = file
    }

    func read() -> SharedShapeRecord? {
        guard let file else { return memory }
        guard let data = try? Data(contentsOf: file),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let savedAt = (object["savedAt"] as? NSNumber)?.doubleValue, savedAt >= 0 else { return nil }
        let shape = object["shape"] as? String
        if let shape, !Self.known.contains(shape) { return nil }
        return SharedShapeRecord(shape: shape, savedAt: savedAt)
    }

    /// Writes the record unless the one there is newer. True when written.
    @discardableResult
    func write(_ record: SharedShapeRecord) -> Bool {
        if let shape = record.shape, !Self.known.contains(shape) { return false }
        if let current = read(), current.savedAt > record.savedAt { return false }
        guard let file else {
            memory = record
            return true
        }
        var object: [String: Any] = ["savedAt": record.savedAt]
        if let shape = record.shape { object["shape"] = shape }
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

    /// "Delete my saved data": a time with no shape.
    func clear(at savedAt: Double) {
        write(SharedShapeRecord(shape: nil, savedAt: savedAt))
    }
}
