// Phase 412: what the Shop tab remembers about stores (Dan's brief: her
// recent and favourite stores at the top of the Shop home, "kept on the phone
// only", and the app opening on the last store she was in).
//
// Only stores from the Shop home's own list are remembered, by the list's id
// ("target"), never a page's address: which stores she opened most recently
// (up to six), the ones she starred, the store she was in when she left the
// app, and whether she closed the "Also use Measured Size in Safari" card.
// One small file the app writes, encrypted by iOS while the phone is locked
// and left out of backups, as ShopStorage keeps her measurements. Nothing is
// sent anywhere. "Delete my saved data" deletes it too (ShopStorage.didClear).
//
// Phase 415: the same file also remembers whether she has seen the welcome
// screen, and which of the three first-time hints she has seen ("measure",
// "shop", "size"), so each shows once. Words only, never what she typed.
//
// Phase 455 (Dan, build 96: ThirdLove's banner couldn't be closed): the stores
// whose "works best in Safari" banner she closed, by the flag list's own domain
// (ios/shop/flags.json, "thirdlove.com"), never a page's address.
//
// Phase 460 (Dan's brief, app features, item 3, and the addendum of 2026-10-24):
// the re-measure reminder's setting (off unless she turns it on; 3, 6 or 12
// months), when she dismissed Home's "Measured in ..." row, and when this version
// first opened (the time counted from for measurements saved with none). Numbers
// only; "Delete my saved data" deletes them with the rest.
//
// Phase 476 (Dan's brief, Apple's rating prompt, and his answers of 2026-11-09): two numbers more for the
// prompt (RatingPrompt.swift), beside the first-open date it reuses: how many listings and brands have given
// her a size, counted up to 3 and no higher (a number, never which ones), and the version the app last asked
// iOS for the prompt in. "Delete my saved data" deletes them with the rest.

import Combine
import Foundation

@MainActor
final class ShopPlaces: ObservableObject {
    struct Saved: Codable, Equatable {
        var recent: [String] = []
        var favourites: [String] = []
        var last: String? = nil
        var safariCardDismissed = false
        /// Phase 415: the welcome screen has been shown (saved or skipped).
        var welcomed = false
        /// Phase 415: the first-time hints she has seen or closed.
        var hints: [String] = []
        /// Phase 455: the stores whose banner she closed, by the flag list's domain.
        var bannersClosed: [String] = []
        /// Phase 459 (Dan's brief, item 13): she has opened a store, so the Shop home's
        /// welcome banner is one line from then on.
        var shopped = false
        /// Phase 460: the re-measure reminder, every this many months; nil when off (the default).
        var reminderMonths: Int? = nil
        /// Phase 460: when she dismissed Home's "Measured in ..." row (milliseconds); it stays away six months.
        var ageLineDismissedAt: Double? = nil
        /// Phase 460 (the addendum, item 8): when this version first opened, the time counted from for
        /// measurements saved before anyone kept one (milliseconds).
        var firstLaunchAt: Double? = nil
        /// Phase 476: listings and brands that gave her a size, counted up to RatingRule.sizesNeeded and no higher.
        var sizedCount = 0
        /// Phase 476: the version (CFBundleShortVersionString) the app last asked iOS for Apple's rating prompt in.
        var ratingAskedVersion: String? = nil
        /// Phase 485: she has opened the in-store scanner, so Home's button has no NEW badge from then on.
        var scannerOpened = false
        /// Phase 513 (SU-10; Dan's home-sizes.png): the tab of Home's size card she picked last ("bra", "swim",
        /// "underwear"), with the swimUnderwear flag on; nil, the bra's.
        var homeSizeTab: String? = nil
        /// Phase 533 (Dan's answer 3, 2026-11-29): My sizes' view ("cards" or "list") and the List's sort ("popular", "size",
        /// "az", "rating") she chose last, kept on the device; nil, Cards and Popular. The List's chips are never kept.
        var mySizesView: String? = nil
        var mySizesSort: String? = nil

        enum CodingKeys: String, CodingKey {
            case recent, favourites, last, safariCardDismissed, welcomed, hints, bannersClosed, shopped, reminderMonths, ageLineDismissedAt, firstLaunchAt, sizedCount, ratingAskedVersion
            case scannerOpened
            case homeSizeTab
            case mySizesView, mySizesSort
        }

        init() {}

        // A file from an older or newer app reads as far as it can.
        init(from decoder: Decoder) throws {
            let values = try decoder.container(keyedBy: CodingKeys.self)
            let recentIDs: [String]? = try? values.decodeIfPresent([String].self, forKey: .recent)
            let favouriteIDs: [String]? = try? values.decodeIfPresent([String].self, forKey: .favourites)
            let lastID: String? = try? values.decodeIfPresent(String.self, forKey: .last)
            let dismissed: Bool? = try? values.decodeIfPresent(Bool.self, forKey: .safariCardDismissed)
            let welcomedBefore: Bool? = try? values.decodeIfPresent(Bool.self, forKey: .welcomed)
            let hintsSeen: [String]? = try? values.decodeIfPresent([String].self, forKey: .hints)
            let closed: [String]? = try? values.decodeIfPresent([String].self, forKey: .bannersClosed)
            let shoppedBefore: Bool? = try? values.decodeIfPresent(Bool.self, forKey: .shopped)
            let months: Int? = try? values.decodeIfPresent(Int.self, forKey: .reminderMonths)
            let dismissedAt: Double? = try? values.decodeIfPresent(Double.self, forKey: .ageLineDismissedAt)
            let firstLaunch: Double? = try? values.decodeIfPresent(Double.self, forKey: .firstLaunchAt)
            let sized: Int? = try? values.decodeIfPresent(Int.self, forKey: .sizedCount)
            let askedIn: String? = try? values.decodeIfPresent(String.self, forKey: .ratingAskedVersion)
            let scanned: Bool? = try? values.decodeIfPresent(Bool.self, forKey: .scannerOpened)
            let sizeTab: String? = try? values.decodeIfPresent(String.self, forKey: .homeSizeTab)
            let listView: String? = try? values.decodeIfPresent(String.self, forKey: .mySizesView)
            let listSort: String? = try? values.decodeIfPresent(String.self, forKey: .mySizesSort)
            recent = recentIDs ?? []
            favourites = favouriteIDs ?? []
            last = lastID
            safariCardDismissed = dismissed ?? false
            welcomed = welcomedBefore ?? false
            hints = hintsSeen ?? []
            bannersClosed = closed ?? []
            // A file from before Phase 459: a store in it was opened.
            shopped = shoppedBefore ?? !(recentIDs ?? []).isEmpty
            reminderMonths = months.flatMap { MeasureReminder.choices.contains($0) ? $0 : nil }
            ageLineDismissedAt = dismissedAt
            firstLaunchAt = firstLaunch
            sizedCount = min(max(sized ?? 0, 0), RatingRule.sizesNeeded)
            ratingAskedVersion = askedIn
            scannerOpened = scanned ?? false
            homeSizeTab = sizeTab.flatMap { ["bra", "swim", "underwear"].contains($0) ? $0 : nil }
            // Literals, as homeSizeTab's: this decoder is nonisolated, ShopPlaces' statics are the main actor's (the pre-run review).
            mySizesView = listView.flatMap { ["cards", "list"].contains($0) ? $0 : nil }
            mySizesSort = listSort.flatMap { ["popular", "size", "az", "rating"].contains($0) ? $0 : nil }
        }
    }

    static let recentLimit = 6

    /// The app's one record. A UI test launch (Debug only) keeps nothing on
    /// disk, and may start from a record of its own (AppTestLaunch).
    static let shared = ShopPlaces(file: AppTestLaunch.keepsNothing ? nil : defaultFile, seed: AppTestLaunch.placesSeed)

    @Published private(set) var saved = Saved()
    private let file: URL?
    private var cleared: NSObjectProtocol?

    init(file: URL?, seed: Saved? = nil) {
        self.file = file
        if let seed {
            saved = seed
        } else if let file, let data = try? Data(contentsOf: file), let read = try? JSONDecoder().decode(Saved.self, from: data) {
            saved = read
        }
        if AppTestLaunch.welcomedAlready { saved.welcomed = true }
        cleared = NotificationCenter.default.addObserver(forName: ShopStorage.didClear, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.clear() }
        }
        // Phase 460 (the addendum, item 8): the first launch of this version, kept once.
        if saved.firstLaunchAt == nil {
            var next = saved
            next.firstLaunchAt = SharedMeasurements.now
            update(next)
        }
    }

    /// Application Support/shop-stores.json, made on the first save.
    static var defaultFile: URL? {
        try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("shop-stores.json")
    }

    var recent: [ShopStore] { saved.recent.compactMap { ShopStoreList.shared.store(id: $0) } }
    var favourites: [ShopStore] { saved.favourites.compactMap { ShopStoreList.shared.store(id: $0) } }
    var lastStore: ShopStore? { saved.last.flatMap { ShopStoreList.shared.store(id: $0) } }
    var safariCardDismissed: Bool { saved.safariCardDismissed }
    /// Phase 459: whether she has opened a store (the Shop home's banner is one line once she has).
    var shopped: Bool { saved.shopped }

    func isFavourite(_ store: ShopStore) -> Bool { saved.favourites.contains(store.id) }

    /// She is in this store: first among the recent ones, and the one the app opens on.
    func visited(_ store: ShopStore) {
        var next = saved
        next.recent = Array(([store.id] + saved.recent.filter { $0 != store.id }).prefix(Self.recentLimit))
        next.last = store.id
        next.shopped = true
        update(next)
    }

    /// Phase 459 (Dan's brief, item 13): she opened a store, on the list or typed in.
    func openedAStore() {
        guard !saved.shopped else { return }
        var next = saved
        next.shopped = true
        update(next)
    }

    /// She went back to the Shop home: the app opens there next time.
    func leftStores() {
        guard saved.last != nil else { return }
        var next = saved
        next.last = nil
        update(next)
    }

    func toggleFavourite(_ store: ShopStore) {
        var next = saved
        if next.favourites.contains(store.id) {
            next.favourites.removeAll { $0 == store.id }
        } else {
            next.favourites.append(store.id)
        }
        update(next)
    }

    // MARK: Phase 415: the welcome and the hints, shown once

    /// Whether the welcome screen is still to be shown: a first open, with no
    /// measurements saved. A UI test sees it only with -firstRun (AppTestLaunch).
    var needsWelcome: Bool { !saved.welcomed && AppTestLaunch.showsFirstTime }

    func finishedWelcome() {
        var next = saved
        next.welcomed = true
        update(next)
    }

    /// Whether a hint ("measure", "shop", "size") is still to be shown.
    func shows(hint: String) -> Bool { AppTestLaunch.showsFirstTime && !saved.hints.contains(hint) }

    func saw(hint: String) {
        guard !saved.hints.contains(hint) else { return }
        var next = saved
        next.hints.append(hint)
        update(next)
    }

    // MARK: Phase 455: the "works best in Safari" banner, closed per store

    func bannerClosed(_ flag: ShopFlag) -> Bool { saved.bannersClosed.contains(flag.host) }

    func closeBanner(_ flag: ShopFlag) {
        guard !saved.bannersClosed.contains(flag.host) else { return }
        var next = saved
        next.bannersClosed.append(flag.host)
        update(next)
    }

    // MARK: Phase 460: the re-measure reminder's setting, and Home's quiet line dismissed

    var reminderMonths: Int? { saved.reminderMonths }
    var ageLineDismissedAt: Double? { saved.ageLineDismissedAt }
    var firstLaunchAt: Double? { saved.firstLaunchAt }

    func setReminder(months: Int?) {
        var next = saved
        next.reminderMonths = months
        update(next)
    }

    /// She closed Home's "Measured in ..." row: away six months, or until she updates.
    func dismissAgeLine() {
        var next = saved
        next.ageLineDismissedAt = SharedMeasurements.now
        update(next)
    }

    // MARK: Phase 476: Apple's rating prompt, at most once a version

    var sizedCount: Int { saved.sizedCount }
    var ratingAskedVersion: String? { saved.ratingAskedVersion }

    /// A listing or brand gave her a size (RatingPrompt counts each once a session): one more, up to the rule's 3.
    func countSized() {
        guard saved.sizedCount < RatingRule.sizesNeeded else { return }
        var next = saved
        next.sizedCount += 1
        update(next)
    }

    /// The app asked iOS for the prompt in this version: it doesn't ask again until the next.
    func askedForRating(version: String) {
        var next = saved
        next.ratingAskedVersion = version
        update(next)
    }

    func dismissSafariCard() {
        var next = saved
        next.safariCardDismissed = true
        update(next)
    }

    /// Phase 485: Home's NEW badge on "Scan a tag in a store", until she first opens the scanner.
    var scannerIsNew: Bool { !saved.scannerOpened }

    func openedScanner() {
        var next = saved
        next.scannerOpened = true
        update(next)
    }

    /// Phase 513: Home's size card, the tab she picked last ("bra" where none is kept).
    var homeSizeTab: String { saved.homeSizeTab ?? "bra" }

    func pickHomeSizeTab(_ tab: String) {
        guard ["bra", "swim", "underwear"].contains(tab) else { return }
        var next = saved
        next.homeSizeTab = tab
        update(next)
    }

    // MARK: Phase 533 (Dan's answer 3, 2026-11-29): My sizes' view and the List's sort, kept on the device

    static let mySizesViews = ["cards", "list"]
    static let mySizesSorts = ["popular", "size", "az", "rating"]

    /// Cards, today's grouped view, until she picks the List.
    var mySizesView: String { saved.mySizesView ?? "cards" }
    /// Popular, today's order, until she picks another sort.
    var mySizesSort: String { saved.mySizesSort ?? "popular" }

    func pickMySizesView(_ view: String) {
        guard ShopPlaces.mySizesViews.contains(view) else { return }
        var next = saved
        next.mySizesView = view
        update(next)
    }

    func pickMySizesSort(_ sort: String) {
        guard ShopPlaces.mySizesSorts.contains(sort) else { return }
        var next = saved
        next.mySizesSort = sort
        update(next)
    }

    /// "Delete my saved data": nothing remembered, and no file.
    func clear() {
        saved = Saved()
        if let file { try? FileManager.default.removeItem(at: file) }
    }

    private func update(_ next: Saved) {
        guard next != saved else { return }
        saved = next
        guard var file else { return }
        guard let data = try? JSONEncoder().encode(next) else { return }
        try? data.write(to: file, options: [.atomic, .completeFileProtection])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? file.setResourceValues(values)
    }
}
