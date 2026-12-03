// Phase 476 (Dan's brief, "Apple's rating prompt in the app, at a good moment", and his answers of 2026-11-09):
// Apple's own rating prompt, asked for at most once a version, two seconds after a size she can trust.
//
// Two moments tell it a size was shown: the Shop tab's size bar answering for a listing (ShopModel.apply) and a
// brand's own page in My sizes (MySizesBrandView). Each listing or brand that gave her a size is counted once a
// session, remembered here in memory only; ShopPlaces keeps only the count, up to 3. When RatingRule says the
// moment has come (a Best or Strong Match on her own size, in stock; the third listing or brand; three days after
// the first open; not yet asked in this version), it waits two seconds, drops the wait if the bar starts over, the
// card opens, she changes tab or leaves the brand's page, then asks the rule again with what she is doing then.
// If she isn't busy, it keeps the version and RootView makes the one call, SwiftUI's requestReview. Apple decides
// whether the prompt shows; the app never learns. Nothing here is sent anywhere or written anywhere but ShopPlaces.

import SwiftUI
import UIKit

@MainActor
final class RatingPrompt: ObservableObject {
    static let shared = RatingPrompt(places: .shared)

    /// How many times the moment has come: RootView asks iOS each time it goes up.
    @Published private(set) var asks = 0
    #if DEBUG
    /// The UI tests' stand-in (-ratingStandIn, Debug only): the requests it received in place of Apple's call.
    @Published private(set) var standInRequests = 0
    #endif
    /// The Shop tab's page: while it loads she is busy (ShopModel sets it).
    weak var shop: ShopModel?

    /// Two seconds after the size shows.
    static let wait: UInt64 = 2_000_000_000

    private let places: ShopPlaces
    /// The listings (host and path) and brands counted this session, in memory only, never kept.
    private var counted: Set<String> = []
    private var waiting: Task<Void, Never>?
    private var waitingFor: String?
    private var keyboardUp = false
    private var observers: [NSObjectProtocol] = []

    init(places: ShopPlaces) {
        self.places = places
        let center = NotificationCenter.default
        observers = [
            center.addObserver(forName: UIResponder.keyboardDidShowNotification, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.keyboardUp = true }
            },
            center.addObserver(forName: UIResponder.keyboardDidHideNotification, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.keyboardUp = false }
            },
        ]
    }

    #if DEBUG
    /// A UI test's launch with the stand-in: the request is recorded, never sent to iOS. Debug only, so a Release
    /// build has no stand-in and RootView always calls Apple's requestReview.
    var standIn: Bool { AppTestLaunch.ratingStandIn }
    #endif

    /// The version running, as the App Store shows it.
    var version: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "" }

    /// Days since the app first opened (ShopPlaces.firstLaunchAt, in milliseconds); nil with none kept.
    private var daysSinceFirstOpen: Double? {
        places.firstLaunchAt.map { (SharedMeasurements.now - $0) / 86_400_000 }
    }

    /// The Shop tab's size bar answered for a listing (its host and path, ShopModel.pageKey).
    func shown(listing: String?, badge: String, sizeShown: Bool, soldOut: Bool, suggested: Bool) {
        guard let listing else { return }
        shown("listing:" + listing, badge: badge, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested)
    }

    /// A brand's own page in My sizes has its answer. My sizes checks no stock and never suggests a size.
    func shown(brand id: String, sections: [MySizesSection]) {
        let cells = sections.compactMap { $0.cell ?? $0.summary }
        guard let cell = cells.first(where: { !($0.size ?? "").isEmpty && !$0.refused }) else { return }
        shown("brand:" + id, badge: cell.badge ?? "", sizeShown: true, soldOut: false, suggested: false)
    }

    /// She left a brand's page: its wait is dropped.
    func left(brand id: String) {
        if waitingFor == "brand:" + id { cancel() }
    }

    /// The bar started over, the card opened, or she changed tab: any wait is dropped.
    func cancel() {
        waiting?.cancel()
        waiting = nil
        waitingFor = nil
    }

    #if DEBUG
    /// RootView, in place of Apple's call, in a UI test's launch with the stand-in.
    func standInAsked() {
        standInRequests += 1
    }
    #endif

    private func shown(_ place: String, badge: String, sizeShown: Bool, soldOut: Bool, suggested: Bool) {
        if RatingRule.gaveASize(rating: badge, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested), !counted.contains(place) {
            counted.insert(place)
            places.countSized()
        }
        cancel()
        guard RatingRule.shouldAsk(rating: badge, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested, sizedCount: places.sizedCount,
                                   daysSinceFirstOpen: daysSinceFirstOpen, lastAskedVersion: places.ratingAskedVersion, version: version, busy: false) else { return }
        waitingFor = place
        waiting = Task { [weak self] in
            try? await Task.sleep(nanoseconds: Self.wait)
            guard !Task.isCancelled else { return }
            self?.due(place, badge: badge, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested)
        }
    }

    /// Two seconds on: asked again, with what she is doing now.
    private func due(_ place: String, badge: String, sizeShown: Bool, soldOut: Bool, suggested: Bool) {
        guard waitingFor == place else { return }
        waiting = nil
        waitingFor = nil
        guard RatingRule.shouldAsk(rating: badge, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested, sizedCount: places.sizedCount,
                                   daysSinceFirstOpen: daysSinceFirstOpen, lastAskedVersion: places.ratingAskedVersion, version: version, busy: busy) else { return }
        places.askedForRating(version: version)
        asks += 1
    }

    /// She is busy: Mail, Safari or another app in front (or the app switcher), the keyboard up, any sheet,
    /// popover or full-screen cover on screen (the welcome is one, as are the card and "Update measurements"),
    /// or the Shop tab's page loading.
    private var busy: Bool {
        UIApplication.shared.applicationState != .active || keyboardUp || presenting || shop?.isLoading == true
    }

    private var presenting: Bool {
        UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
            .contains { $0.rootViewController?.presentedViewController != nil }
    }
}

#if DEBUG
/// Phase 476: what the UI tests read, in a launch with the stand-in only: the requests it received, whether there is a
/// first-open date, the count and the version last asked in.
struct RatingProbeLabel: View {
    @ObservedObject var prompt: RatingPrompt
    @ObservedObject var places: ShopPlaces

    var body: some View {
        Text("rating")
            .font(.system(size: 2))
            .foregroundStyle(.clear)
            .frame(width: 4, height: 4)
            .accessibilityElement()
            .accessibilityLabel("requests:\(prompt.standInRequests) first:\(places.firstLaunchAt == nil ? "none" : "set") sized:\(places.sizedCount) asked:\(places.ratingAskedVersion ?? "none")")
            .accessibilityIdentifier("ratingProbe")
    }
}
#endif
