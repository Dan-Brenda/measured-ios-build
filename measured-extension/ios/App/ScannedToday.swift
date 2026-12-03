// Phase 485 (Phase 481's build plan; Dan's answer 6: cleared at midnight): "Scanned today", the tags she scanned
// on this visit, newest first, so she can compare them without scanning again.
//
// Kept on this phone only: a small file in the app's own folder (Application Support), never the App Group, so
// Safari's extension never sees it. It is encrypted while the phone is locked (complete file protection) and left
// out of backups, as Saved bras are. At most 20; it is cleared at midnight (the first time it is read on another
// day, and at midnight while the scanner is open), by "Clear", and by "Delete my saved data" here or in Safari
// (ShopStorage.didClear). Nothing in it leaves the phone. A tag she saves with the heart goes to Saved bras, where
// it stays.

import Foundation

/// One tag, as "Scanned today" lists it: the brand, the size on the tag, and the answer shown.
struct ScannedTag: Codable, Equatable, Identifiable {
    let id: String
    let brand: String
    let tag: String
    /// The answer, in the row's words ("Not your size. Look for 32DDD").
    let row: String
    let badge: String?
    let tone: String?
    /// When she scanned it, in milliseconds since 1970.
    let at: Double
    /// The entry the heart saves to Saved bras (src/savedBras.js's shape, no web address), as JSON text.
    let saved: String?
}

@MainActor
final class ScannedToday: ObservableObject {
    static let shared = ScannedToday(file: AppTestLaunch.keepsNothing ? nil : ScannedToday.defaultFile, now: { ScannedToday.clock() })
    static let limit = 20
    static let fileName = "scanned-today.json"

    /// The app's own folder, never the App Group.
    static var defaultFile: URL? {
        guard let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent(fileName)
    }

    /// The phone's clock, or a UI test's (-scanClock, Debug only).
    static func clock() -> Double {
        #if DEBUG
        if let fixed = AppTestLaunch.scanClock { return fixed }
        #endif
        return Date().timeIntervalSince1970 * 1000
    }

    @Published private(set) var tags: [ScannedTag] = []

    private let file: URL?
    private let now: @MainActor () -> Double
    private var day: String = ""
    private var observer: NSObjectProtocol?

    init(file: URL?, now: @escaping @MainActor () -> Double) {
        self.file = file
        self.now = now
        load()
        // "Delete my saved data", here or in Safari: cleared at once.
        observer = NotificationCenter.default.addObserver(forName: ShopStorage.didClear, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.clear() }
        }
    }

    /// The day a time falls on, on this phone's calendar.
    static func dayOf(_ milliseconds: Double) -> String {
        let parts = Calendar.current.dateComponents([.year, .month, .day], from: Date(timeIntervalSince1970: milliseconds / 1000))
        return "\(parts.year ?? 0)-\(parts.month ?? 0)-\(parts.day ?? 0)"
    }

    /// Midnight came: a list from another day is cleared.
    func clearIfNewDay() {
        let today = Self.dayOf(now())
        guard today != day else { return }
        day = today
        if !tags.isEmpty { tags = [] }
        write()
    }

    /// A new tag, newest first; the oldest goes past 20. The same brand and tag again replaces the older row.
    func add(_ tag: ScannedTag) {
        clearIfNewDay()
        var list = tags.filter { !($0.brand == tag.brand && $0.tag == tag.tag) }
        list.insert(tag, at: 0)
        tags = Array(list.prefix(Self.limit))
        write()
    }

    func clear() {
        tags = []
        day = Self.dayOf(now())
        guard let file else { return }
        try? FileManager.default.removeItem(at: file)
    }

    private struct Stored: Codable {
        let day: String
        let tags: [ScannedTag]
    }

    private func load() {
        day = Self.dayOf(now())
        guard let file, let data = try? Data(contentsOf: file), let stored = try? JSONDecoder().decode(Stored.self, from: data) else { return }
        if stored.day == day {
            tags = Array(stored.tags.prefix(Self.limit))
        } else {
            try? FileManager.default.removeItem(at: file)
        }
    }

    private func write() {
        guard var file else { return }
        guard !tags.isEmpty else {
            try? FileManager.default.removeItem(at: file)
            return
        }
        guard let data = try? JSONEncoder().encode(Stored(day: day, tags: tags)) else { return }
        do {
            try data.write(to: file, options: [.atomic, .completeFileProtection])
        } catch {
            return
        }
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? file.setResourceValues(values)
    }
}
