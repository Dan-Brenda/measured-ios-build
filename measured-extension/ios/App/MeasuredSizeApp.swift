// Phase 398: the Measured Size app for iPhone. It holds the Safari
// extension (the extension target, built from the Chrome package), a short
// guide to switching it on, the size calculator bundled from the site so it
// works offline, and links to how it works, the privacy policy and support.
//
// Phase 400 added the Shop tab: stores inside the app, read with the
// extension's own files (ShopView.swift).
//
// Phase 410 added My sizes: her size at every brand, from her saved
// measurements, worked out on the phone with no connection (MySizesView.swift).
//
// Phase 412 made the Shop tab the heart of the app: it opens there, with no
// setup first, and her size shows in a bar along the bottom of a listing.
//
// Phase 415 made it welcoming and easy (Dan and Caitlin's first real use): a
// welcome the first time with her two measurements, Home first (her size and
// "Start shopping"), the Shop tab in the brand's colours with a bold "Find my
// size" bar that reads each bra as it loads, never stuck inside a store, the
// new measuring drawing, and the calculator folded into "Update measurements".
//
// It sends nothing and has no account, analytics or ads. What it keeps is the
// measurements she enters in the Shop tab or in My sizes, the same ones, on
// the phone (ShopStorage.shared), and since Phase 412 the Shop home's favourite
// and recent stores and the store she was last in (ShopPlaces.shared).
//
// Phase 419 (Dan's decision at the 410 merge): her measurements are shared with
// the Safari extension, both ways, through an App Group on the phone
// (ios/Shared/SharedMeasurements.swift). The app writes each save and delete
// there, and takes a newer one from Safari as it opens and each time it comes
// back to the front (RootView). Nothing leaves the phone.

import StoreKit
import SwiftUI

// Phase 460 (Dan's brief, app features, for 1.0.5): the size she wears now (Home,
// My sizes, the welcome), Share my sizes (My sizes) and the re-measure reminder
// (About), all on the phone (MeasureReminder.swift, WearNowView.swift,
// MySizesShareView.swift).

// Phase 476 (Dan's brief, Apple's rating prompt, and his answers of 2026-11-09): RootView makes the app's one call
// to Apple's rating prompt, SwiftUI's requestReview, when RatingPrompt says the moment has come (RatingPrompt.swift);
// never from a button. About has the only row that mentions rating, which she taps herself.

@main
struct MeasuredSizeApp: App {
    /// Phase 485: the quick action "Scan a tag" (ScanAppDelegate, ScanView.swift).
    @UIApplicationDelegateAdaptor(ScanAppDelegate.self) private var appDelegate

    init() {
        // Phase 460: the reminder's tap reaches the app from a cold start too, so it is
        // listening (UNUserNotificationCenter's delegate) before the first scene.
        _ = MeasureReminder.shared
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .tint(Theme.rose)
                // Phase 410: the UI tests' screenshots in each appearance (Debug only; nil otherwise).
                .preferredColorScheme(AppTestLaunch.colorScheme)
        }
    }
}

/// The tabs. Phase 412 (Dan's decisions, 2026-10-09): Shop first, and the app
/// opens on it: no tutorial and no setup steps before she can shop. Then My
/// sizes, the calculator and About; the Safari extension's step-by-step guide
/// is under About (and a small card on the Shop home offers it), never a step
/// she must finish. Phase 400 added Shop, Phase 410 My sizes.
///
/// Phase 415 (Dan's decisions, 2026-10-10): **Home, Shop, My sizes, About**,
/// and the app opens on Home. The first time, a welcome over everything takes
/// her two measurements (or "Not now"). The calculator is folded into "Update
/// measurements": her size, sister sizes and her size at each brand are in
/// Home and My sizes, worked out by the same engine. Inside a store the tab
/// bar steps aside (ShopView) and Stores, at the top left, goes back to the stores.
/// (Going back by tapping Shop again was built, then removed before the merge:
/// with the tab bar hidden inside a store it could never be tapped there, and
/// PR #357's run 38114828195 showed SwiftUI writing the tab again when a store's
/// window opened, which sent her back to the stores.)
///
/// Phase 469 (Dan, 2026-11-04, after seeing the list in Chrome): **Home, Shop, Saved, My
/// sizes, About**. Saved is the whole list (SavedBrasView), one list with Safari's extension;
/// a bra tapped there goes to the Shop tab and opens in it. Five tabs fit without iOS's "More".
///
/// A UI test or a screenshot run may open one directly with the launch argument
/// `-tab home|shop|saved|mysizes|about`, or `-tab setup` for the guide (About, with
/// the guide open).
struct RootView: View {
    enum Tab: String { case home, shop, saved, mysizes, about }

    @StateObject private var mySizes = MySizesModel()
    @StateObject private var shop = ShopModel()
    /// Phase 469: the one list, here so the tab's screen reader label is true before it is opened.
    @StateObject private var saved = SavedBrasModel()
    @ObservedObject private var places = ShopPlaces.shared
    /// Phase 476: Apple's rating prompt, at a good moment.
    @ObservedObject private var rating = RatingPrompt.shared
    @Environment(\.requestReview) private var requestReview
    /// Phase 485: the in-store scanner, from Home, the Shop tab or the quick action.
    @ObservedObject private var scanner = ScanLauncher.shared

    private static let launchTab: String? = {
        let args = ProcessInfo.processInfo.arguments
        guard let at = args.firstIndex(of: "-tab"), at + 1 < args.count else { return nil }
        return args[at + 1]
    }()

    @State private var tab: Tab = RootView.launchTab == "setup" ? .about : (RootView.launchTab.flatMap(Tab.init(rawValue:)) ?? .home)
    /// About's stack: "guide" when the Safari setup guide is open on it.
    @State private var aboutPath: [String] = RootView.launchTab == "setup" ? ["guide"] : []
    /// Phase 415: the welcome, the first time (nothing saved, never shown).
    @State private var welcoming = ShopPlaces.shared.needsWelcome && !ShopStorage.shared.hasMeasurements
    @Environment(\.scenePhase) private var scenePhase
    #if DEBUG
    /// Phase 419: the UI tests' stand-in for Safari's own extension (SharingProbe.swift).
    @State private var probing = false
    @StateObject private var sharingProbe = SharingProbe()
    #endif

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack {
                HomeView(mySizes: mySizes, places: places,
                         startShopping: {
                             shop.home()
                             tab = .shop
                         },
                         openStore: { store in
                             shop.open(store)
                             tab = .shop
                         },
                         openMySizes: { tab = .mysizes },
                         // Phase 541 (Dan's mockup 3, option C): the scan card's "Scanned today" row opens Saved.
                         openSaved: { tab = .saved })
            }
                .tabItem { Label("Home", systemImage: "house") }
                .tag(Tab.home)
            NavigationStack {
                ShopView(model: shop, mySizes: mySizes, places: places, openBrand: { id in
                    // Phase 502: "Your size at [Brand]" in Find your store: My sizes, at that brand.
                    mySizes.show(brand: id)
                    tab = .mysizes
                })
            }
                // Phase 502 (RULEBOOK 497.7, Dan's round 3): the storefront, as on Home's "Shop online" (filled when selected,
                // as iOS draws every tab).
                .tabItem { Label("Shop", systemImage: "storefront") }
                .tag(Tab.shop)
            NavigationStack {
                SavedBrasView(model: saved, open: { url in
                    shop.open(url)
                    tab = .shop
                })
            }
                .tabItem { Label("Saved", systemImage: "heart").accessibilityLabel(saved.tabLabel) }
                .tag(Tab.saved)
            NavigationStack { MySizesView(model: mySizes) }
                .tabItem { Label("My sizes", systemImage: "tag") }
                .tag(Tab.mysizes)
            NavigationStack(path: $aboutPath) {
                AboutView(openGuide: { aboutPath = ["guide"] })
                    .navigationDestination(for: String.self) { _ in
                        SetupGuideView(openMySizes: { tab = .mysizes }, openShop: { tab = .shop })
                    }
            }
                .tabItem { Label("About", systemImage: "info.circle") }
                .tag(Tab.about)
        }
        // Phase 485: the in-store scanner, full screen (ScanView.swift); never over the welcome.
        .fullScreenCover(isPresented: Binding(get: { scanner.open && !welcoming }, set: { scanner.open = $0 })) {
            ScanView(mySizes: mySizes)
        }
        .fullScreenCover(isPresented: $welcoming) {
            WelcomeView(mySizes: mySizes) {
                welcoming = false
                tab = .home
            }
        }
        // Phase 419: back from Safari, measurements she saved or deleted there are taken (the newest save wins).
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                // Phase 520 (the 1.1.0 audit, F8.1): a list from another day is cleared, and its file, whenever the app comes
                // to the front; it went only when the scanner next opened.
                ScannedToday.shared.clearIfNewDay()
                ShopStorage.shared.reconcile()
                saved.reload()
            }
        }
        // Phase 476: the moment came (a Best or Strong Match, two seconds on, and she isn't busy): Apple's own prompt,
        // which iOS shows or not. A UI test's launch with the stand-in records the request instead.
        .onChange(of: rating.asks) { _, _ in
            #if DEBUG
            if rating.standIn {
                rating.standInAsked()
                return
            }
            #endif
            requestReview()
        }
        // Phase 476: she changed tab, so a wait for the prompt is dropped.
        .onChange(of: tab) { _, _ in rating.cancel() }
        // Phase 533 (Dan's answer 3, 2026-11-29): leaving My sizes ends a visit, so its List's chips reset (the view and the
        // sort she chose are kept, ShopPlaces).
        .onChange(of: tab) { old, _ in
            if old == .mysizes { mySizes.clearFilters() }
        }
        // Phase 469: and the list, which the Shop tab's card and "Delete my saved data" change too.
        .onReceive(NotificationCenter.default.publisher(for: SavedBrasModel.didChange)) { _ in saved.reload() }
        .onReceive(NotificationCenter.default.publisher(for: ShopStorage.didClear)) { _ in saved.reload() }
        // Phase 460: the re-measure reminder, tapped: Home, where "Update measurements" opens (HomeView).
        .onReceive(MeasureReminder.shared.$opensUpdate) { opens in
            guard opens else { return }
            welcoming = false
            tab = .home
        }
        #if DEBUG
        // The stand-in opens from My sizes' navigation bar (MySizesView). A button laid over the tabs was never hit on
        // iPad: at the top the floating tab bar took the tap, at the bottom the list under it did (PR #363's runs
        // 38149305130 and 38166722768).
        .onReceive(NotificationCenter.default.publisher(for: SharingProbe.openRequest)) { _ in probing = true }
        .sheet(isPresented: $probing, onDismiss: { sharingProbe.closed() }) {
            SharingProbeView(probe: sharingProbe)
        }
        // Phase 476: the stand-in's requests and the three values, for the UI tests (-ratingStandIn only): a label the
        // tests read, behind the tabs, never laid over them (nothing to tap; PR #363's lesson above).
        .background(alignment: .topLeading) {
            if AppTestLaunch.ratingStandIn { RatingProbeLabel(prompt: rating, places: places) }
        }
        #endif
    }
}
