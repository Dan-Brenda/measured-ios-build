// Phase 410: what the UI tests drive in the My sizes tab. Debug builds only:
// in a Release build (TestFlight, the App Store) every hook is off, and the
// app's one store (ShopStorage.shared) is the file on the phone.
//
// Launch arguments (Debug):
//   -myBody <u/b>        her measurements, in inches, in memory only (e.g. 32/38)
//   -myNoData            nothing saved, in memory only
//   -appearance light|dark   the app in that appearance, for the screenshots
//   -firstRun            Phase 412: the app as a fresh install finds it, nothing
//                        saved and nothing remembered, in memory only. Phase 415:
//                        with the welcome screen and the first-time hints, which
//                        no other test launch shows
//   -welcomed            Phase 415: with -firstRun, the welcome already seen (the
//                        hints still to come)
//   -sharingProbe        Phase 419: a "Safari" button over the app that opens
//                        the stand-in for Safari's own extension (SharingProbe.swift);
//                        the record shared with it is in memory too
//   -myWearNow <34C>     Phase 460: with -myBody, the size she wears now
//   -myMeasuredDaysAgo <n>   Phase 460: with -myBody, her measurements saved n days ago
//   -scanStandIn <name>  Phase 485: the in-store scanner reads a saved tag's lines (ios/scan/stand-in-tags.json) in
//                        place of the camera, which the simulator lacks
//   -scanClock <ms>      Phase 485: the scanner's clock, for "Scanned today"
//
// A launch with any of these, or any of the Shop tab's (ShopProbe.swift),
// keeps nothing on disk, so a test never meets measurements another test
// saved, and never leaves any behind. Phase 412: the same goes for the Shop
// home's remembered stores (ShopPlaces).

import SwiftUI

@MainActor
enum AppTestLaunch {
    #if DEBUG
    private static let memoryOnlyFlags = ["-myBody", "-myNoData", "-shopFixture", "-shopBody", "-shopFlagged", "-shopExtensionState", "-shopSurvey",
                                          "-firstRun", "-shopAutoRead", "-shopOffline", "-shopPlaces",
                                          "-shopPopup", "-shopHoldRead", "-welcomed", "-savedSeed", "-shapeSeed", "-ratingStandIn",
                                          "-scanStandIn", "-scanClock", "-sharingProbe"]

    private static func value(_ name: String) -> String? {
        let args = ProcessInfo.processInfo.arguments
        guard let at = args.firstIndex(of: name), at + 1 < args.count else { return nil }
        return args[at + 1]
    }
    #endif

    /// Whether this launch keeps nothing on disk.
    static var keepsNothing: Bool {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        return memoryOnlyFlags.contains { args.contains($0) }
        #else
        return false
        #endif
    }

    /// Phase 415: whether the welcome screen and the first-time hints may show.
    /// Always in a real launch (each once, ShopPlaces); in a UI test launch only
    /// with -firstRun, so no other test meets them.
    static var showsFirstTime: Bool {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        // A launch that opens a tab directly (-tab, the UI tests and the picture
        // probes) is a test too, even with nothing else: PR #357's run 38114828195
        // met the welcome over the guide, About and the iPad's tabs.
        if args.contains("-firstRun") { return true }
        return !keepsNothing && !args.contains("-tab")
        #else
        return true
        #endif
    }

    /// Phase 419: -sharingProbe, the stand-in for Safari's own extension.
    static var sharingProbe: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-sharingProbe")
        #else
        return false
        #endif
    }

    /// Phase 476: -ratingStandIn, the stand-in for Apple's rating prompt (RatingPrompt.swift): the request is counted on
    /// screen for the UI tests, never sent to iOS, and About's links say where they would go instead of opening.
    static var ratingStandIn: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-ratingStandIn")
        #else
        return false
        #endif
    }

    /// Phase 485: -scanStandIn <name>, the stand-in for the camera (Phase 476's rule): the scanner reads a saved tag's
    /// lines (ShopTest/scan-tags.json, staged in Debug builds only) in place of the camera, as the simulator has none.
    /// A Release build has no stand-in: nil.
    static var scanStandIn: String? {
        #if DEBUG
        return value("-scanStandIn")
        #else
        return nil
        #endif
    }

    /// Phase 485: -scanClock <milliseconds>, the scanner's clock in a UI test ("Scanned today" clearing at midnight).
    /// A Release build reads the phone's own clock: nil.
    static var scanClock: Double? {
        #if DEBUG
        return value("-scanClock").flatMap(Double.init)
        #else
        return nil
        #endif
    }

    /// Phase 415: -welcomed, the welcome already seen in a -firstRun test.
    static var welcomedAlready: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-welcomed")
        #else
        return false
        #endif
    }

    /// Puts the test's measurements in the store, in the extension's shape.
    static func prepare(_ storage: ShopStorage) {
        #if DEBUG
        seedSavedBras(storage.savedBras)
        guard let body = value("-myBody") else { return }
        let parts = body.split(separator: "/").compactMap { Double($0) }
        // Phase 508 (SU-2): "32/38/29/40.5" adds a demo waist and hips, as the form saves them (inches after the unit).
        guard parts.count == 2 || parts.count == 4 else { return }
        let extras = parts.count == 4 ? ",\"waist\":\(parts[2]),\"hips\":\(parts[3])" : ""
        let measurements = "{\"bust\":\(parts[1]),\"underbust\":\(parts[0]),\"unit\":\"in\"\(extras)}"
        // Phase 460: her measurements saved this many days ago, and the size she wears now ("34C").
        if let days = value("-myMeasuredDaysAgo").flatMap(Double.init) {
            storage.seed(measurements: measurements, daysAgo: days)
        } else {
            storage.set("local", ["measurements": measurements])
        }
        if let worn = value("-myWearNow"), let band = Int(worn.prefix(2)), WearNow.cups.contains(String(worn.dropFirst(2))) {
            storage.set("local", [ShopStorage.wearNowKey: "{\"band\":\(band),\"cup\":\"\(worn.dropFirst(2))\"}"])
        }
        #endif
    }

    /// Phase 469: whether a test's Saved bras ask for their photos (-savedPhotos); no test reaches a real store.
    static var loadsSavedPhotos: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-savedPhotos")
        #else
        return true
        #endif
    }

    /// Phase 470 (Dan's addendum): the UI tests' shape (-shapeSeed close), as if she had chosen it.
    static func seedShape(_ shape: SharedShape?) {
        #if DEBUG
        guard let shape, let id = value("-shapeSeed") else { return }
        _ = shape.write(SharedShapeRecord(shape: id, savedAt: SharedMeasurements.now))
        #endif
    }

    /// Phase 469: the UI tests' Saved bras: this many demo bras (-savedSeed 3), newest first, a day apart, the second
    /// sold out and with a sister size, with no real store's address and photos that can't load.
    static func seedSavedBras(_ list: SavedBras?) {
        #if DEBUG
        guard let list, let count = value("-savedSeed").flatMap(Int.init), count > 0 else { return }
        let now = SharedMeasurements.now
        let args = ProcessInfo.processInfo.arguments
        for index in stride(from: count - 1, through: 0, by: -1) {
            let sister = index == 1
            let fields: [String: Any] = [
                "address": "https://measuredsize.invalid/demo-bra-\(index)", "store": "Demo Store", "brand": "Demo", "style": "Bra \(index)",
                "photo": "https://measuredsize.invalid/photo-\(index).jpg", "colour": "Black", "caption": "Recommended size", "size": sister ? "36D" : "34DD",
                "struck": false, "yours": "", "herNote": "", "badge": sister ? "Good Match" : "Best Match", "tone": sister ? "sister" : "great",
                "reason": sister ? "Your sister size, a close fit" : "Your size, on this listing", "stock": sister ? "Sold out" : "In stock",
                "savedAt": now - Double(index) * 86_400_000,
            ]
            if let bra = SavedBra(fields) { _ = list.add(bra) }
        }
        // Phase 513 (SU-10): -savedKinds, one demo item of each kind after them (a swim top, a swim set saved with both
        // sizes, underwear), for Saved's kinds with the swimUnderwear flag on. Demo items, no real store.
        guard args.contains("-savedKinds") else { return }
        let kinds: [(String, String, String)] = [("swim_top", "Swim Top", "M"), ("swim_set", "Bikini Set", "Top L \u{00B7} Bottom M"), ("underwear", "Hipster", "L")]
        for (offset, (kind, style, size)) in kinds.enumerated() {
            let fields: [String: Any] = [
                "address": "https://measuredsize.invalid/demo-\(kind)", "store": "Demo Store", "brand": "Demo", "style": style,
                "photo": "", "colour": "", "caption": "Recommended size", "size": size, "struck": false, "yours": "", "herNote": "",
                "badge": "Good Match", "tone": "likely", "reason": "Sized piece by piece", "stock": "", "kind": kind,
                "savedAt": now + Double(offset + 1) * 60_000,
            ]
            if let item = SavedBra(fields) { _ = list.add(item) }
        }
        #endif
    }

    /// Phase 412: the stores a test starts with remembered (-shopPlaces), or nil.
    static var placesSeed: ShopPlaces.Saved? {
        #if DEBUG
        guard let text = value("-shopPlaces") else { return nil }
        return try? JSONDecoder().decode(ShopPlaces.Saved.self, from: Data(text.utf8))
        #else
        return nil
        #endif
    }

    /// The appearance a screenshot asks for, or nil for the phone's own.
    static var colorScheme: ColorScheme? {
        #if DEBUG
        switch value("-appearance") {
        case "dark": return .dark
        case "light": return .light
        default: return nil
        }
        #else
        return nil
        #endif
    }
}
